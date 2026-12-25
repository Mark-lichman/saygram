"use client";

// A browser client for the Gemini Live API over a raw WebSocket.
// Microphone audio goes up as 16 kHz PCM16, the model's voice comes back as
// 24 kHz PCM16, and tool calls run in the page. Two settings keep a free-tier
// session cheap and long: context window compression (a sliding window, so a
// session can run past 15 minutes) and session resumption (a dropped or
// expiring connection carries on with the same conversation).

const LIVE_URL =
  "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent";

export const GEMINI_MODELS = [
  { id: "gemini-4-live", label: "Gemini 4 Live" },
  { id: "gemini-live-1", label: "Gemini Live 1" },
] as const;
export const DEFAULT_GEMINI_MODEL = GEMINI_MODELS[0].id;

const MAX_RESUMES = 5;
const INPUT_RATE = 16000;
const OUTPUT_RATE = 24000;
// 100 ms of microphone audio per message.
const FRAME_SAMPLES = INPUT_RATE / 10;

export class GeminiSessionError extends Error {
  constructor(
    message: string,
    readonly invalidKey = false,
  ) {
    super(message);
  }
}

type Tool = { name: string; description: string; parameters: unknown };

export type GeminiSessionOptions = {
  apiKey: string;
  model: string;
  instructions: string;
  tools: Tool[];
  signal: AbortSignal;
  /** False while the user muted the microphone or the model speaks. */
  isMicOpen(): boolean;
  isSpeakerMuted(): boolean;
  onReady(track: MediaStreamTrack): void;
  onSpeaking(speaking: boolean): void;
  onToolCall(name: string, args: string): unknown | Promise<unknown>;
};

// Gemini takes an OpenAPI subset: upper-case types, no additionalProperties.
function toGeminiSchema(schema: any): any {
  if (Array.isArray(schema)) return schema.map(toGeminiSchema);
  if (!schema || typeof schema !== "object") return schema;
  const out: any = {};
  for (const [key, value] of Object.entries(schema)) {
    if (key === "additionalProperties") continue;
    if (key === "type" && typeof value === "string") out.type = value.toUpperCase();
    else if (key === "properties") {
      out.properties = Object.fromEntries(
        Object.entries(value as object).map(([name, s]) => [name, toGeminiSchema(s)]),
      );
    } else if (key === "items") out.items = toGeminiSchema(value);
    else out[key] = value;
  }
  return out;
}

function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(data: string) {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// Posts each 128-sample render quantum of the microphone to the page.
const CAPTURE_WORKLET = `
class Capture extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) this.port.postMessage(channel.slice(0));
    return true;
  }
}
registerProcessor("saygram-capture", Capture);
`;

async function startMicrophone(signal: AbortSignal) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
  });
  const stop = () => stream.getTracks().forEach((track) => track.stop());
  if (signal.aborted) {
    stop();
    throw new DOMException("Aborted", "AbortError");
  }
  const context = new AudioContext({ sampleRate: INPUT_RATE });
  const url = URL.createObjectURL(
    new Blob([CAPTURE_WORKLET], { type: "application/javascript" }),
  );
  await context.audioWorklet.addModule(url);
  URL.revokeObjectURL(url);
  const source = context.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(context, "saygram-capture");
  source.connect(node);
  signal.addEventListener(
    "abort",
    () => {
      node.port.onmessage = null;
      source.disconnect();
      void context.close();
      stop();
    },
    { once: true },
  );
  return { track: stream.getAudioTracks()[0], port: node.port };
}

function createSpeaker(
  signal: AbortSignal,
  isMuted: () => boolean,
  onSpeaking: (speaking: boolean) => void,
) {
  const context = new AudioContext({ sampleRate: OUTPUT_RATE });
  const gain = context.createGain();
  gain.connect(context.destination);
  const playing = new Set<AudioBufferSourceNode>();
  let nextTime = 0;

  function settle() {
    if (playing.size === 0) onSpeaking(false);
  }
  signal.addEventListener("abort", () => void context.close(), { once: true });
  return {
    play(data: string) {
      const bytes = fromBase64(data);
      const pcm = new Int16Array(bytes.buffer, 0, bytes.byteLength >> 1);
      if (!pcm.length) return;
      const buffer = context.createBuffer(1, pcm.length, OUTPUT_RATE);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < pcm.length; i++) samples[i] = pcm[i] / 0x8000;
      gain.gain.value = isMuted() ? 0 : 1;
      void context.resume();
      const node = context.createBufferSource();
      node.buffer = buffer;
      node.connect(gain);
      nextTime = Math.max(nextTime, context.currentTime);
      node.start(nextTime);
      nextTime += buffer.duration;
      playing.add(node);
      onSpeaking(true);
      node.onended = () => {
        playing.delete(node);
        settle();
      };
    },
    // The user talked over the model: drop what is still queued.
    clear() {
      for (const node of playing) {
        node.onended = null;
        node.stop();
      }
      playing.clear();
      nextTime = 0;
      settle();
    },
  };
}

/** Runs one voice session until the signal aborts or the server ends it. */
export async function runGeminiSession(options: GeminiSessionOptions) {
  const { signal } = options;
  const microphone = await startMicrophone(signal);
  const speaker = createSpeaker(signal, options.isSpeakerMuted, options.onSpeaking);
  options.onReady(microphone.track);

  const setupBase = {
    model: `models/${options.model}`,
    generationConfig: { responseModalities: ["AUDIO"] },
    systemInstruction: { parts: [{ text: options.instructions }] },
    tools: [
      {
        functionDeclarations: options.tools.map((tool) => ({
          name: tool.name,
          description: tool.description,
          parameters: toGeminiSchema(tool.parameters),
          behavior: "BLOCKING",
        })),
      },
    ],
    contextWindowCompression: { slidingWindow: {} },
  };

  let handle: string | undefined;
  let resumes = 0;

  // One WebSocket connection. Resolves with true when the session can resume.
  function connect(): Promise<boolean> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(
        `${LIVE_URL}?key=${encodeURIComponent(options.apiKey)}`,
      );
      let ready = false;
      let goingAway = false;
      let pending = new Int16Array(FRAME_SAMPLES);
      let filled = 0;
      let streaming = false;
      const send = (message: unknown) => {
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
      };
      const abort = () => socket.close(1000);
      signal.addEventListener("abort", abort, { once: true });

      microphone.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
        if (!ready) return;
        if (!options.isMicOpen()) {
          // Muted: send nothing, so silence costs no tokens.
          if (streaming) send({ realtimeInput: { audioStreamEnd: true } });
          streaming = false;
          filled = 0;
          return;
        }
        streaming = true;
        for (let i = 0; i < data.length; i++) {
          const s = Math.max(-1, Math.min(1, data[i]));
          pending[filled++] = s < 0 ? s * 0x8000 : s * 0x7fff;
          if (filled === FRAME_SAMPLES) {
            send({
              realtimeInput: {
                audio: {
                  data: toBase64(new Uint8Array(pending.buffer)),
                  mimeType: `audio/pcm;rate=${INPUT_RATE}`,
                },
              },
            });
            pending = new Int16Array(FRAME_SAMPLES);
            filled = 0;
          }
        }
      };

      socket.onopen = () => {
        send({
          setup: {
            ...setupBase,
            sessionResumption: handle ? { handle } : {},
          },
        });
      };

      socket.onmessage = async (event) => {
        const text =
          typeof event.data === "string" ? event.data : await event.data.text();
        const message = JSON.parse(text);
        if (message.setupComplete) {
          ready = true;
          return;
        }
        if (message.sessionResumptionUpdate) {
          const update = message.sessionResumptionUpdate;
          if (update.resumable && update.newHandle) handle = update.newHandle;
        }
        if (message.goAway) goingAway = true;
        const content = message.serverContent;
        if (content?.interrupted) speaker.clear();
        for (const part of content?.modelTurn?.parts ?? []) {
          if (part.inlineData?.data) speaker.play(part.inlineData.data);
        }
        const calls = message.toolCall?.functionCalls ?? [];
        if (calls.length) {
          const functionResponses = [];
          for (const call of calls) {
            const args =
              typeof call.args === "string" ? call.args : JSON.stringify(call.args ?? {});
            const result = await options.onToolCall(call.name, args);
            functionResponses.push({
              id: call.id,
              name: call.name,
              response: { result },
            });
          }
          send({ toolResponse: { functionResponses } });
        }
        if (message.usageMetadata) {
          console.log("Gemini usage:", message.usageMetadata);
        }
      };

      socket.onclose = (event) => {
        signal.removeEventListener("abort", abort);
        microphone.port.onmessage = null;
        if (signal.aborted) return resolve(false);
        if (!ready) {
          const reason = event.reason || `connection closed (${event.code})`;
          return reject(
            new GeminiSessionError(
              `Gemini refused the session: ${reason}`,
              event.code === 1008 && /key|auth|permission/i.test(reason),
            ),
          );
        }
        // A normal end, or the server asked us to move: resume when we can.
        resolve(Boolean(handle) && (goingAway || event.code !== 1000));
      };
    });
  }

  while (!signal.aborted) {
    const resume = await connect();
    if (!resume || ++resumes > MAX_RESUMES) break;
    console.log(`Resuming the Gemini session (${resumes}/${MAX_RESUMES})`);
  }
}
