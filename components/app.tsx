"use client";

import Alert from "@cloudscape-design/components/alert";
import Link from "@cloudscape-design/components/link";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import ApiKeyButton from "@/components/api-key-button";
import ApiKeyDialog, { type DialogReason } from "@/components/api-key-dialog";
import CodeSidePanel from "@/components/code-side-panel";
import DiagramCanvas from "@/components/diagram-canvas";
import DrawioCanvas from "@/components/drawio-canvas";
import Logs from "@/components/logs";
import StatusBar, { SessionStatus } from "@/components/status-bar";
import ToastHost from "@/components/toast-host";
import { useEffect, useRef, useState, useCallback } from "react";
import Select from "@cloudscape-design/components/select";
import {
  getGeminiModel,
  getProvider,
  getStoredKey,
  keyStores,
  saveGeminiModel,
  saveProvider,
  useStoredKey,
  type Provider,
} from "@/lib/api-key";
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODELS,
  GeminiSessionError,
  runGeminiSession,
} from "@/lib/gemini-live";
import { buildInstructions, TOOLS, VOICE, VOICE_LANGUAGE } from "@/lib/config";
import {
  MODEL,
  REALTIME_CALLS_URL,
  REALTIME_CLIENT_SECRETS_URL,
} from "@/lib/constants";
import {
  diagramStore,
  drawioStore,
  opmStore,
  usesDrawio,
  getEngine,
  saveEngine,
  useDiagramCode,
  type Engine,
} from "@/lib/diagram-store";
import {
  DRAWIO_TOOLS,
  dispatchDrawioTool,
  drawioInstructions,
} from "@/lib/drawio-tools";
import { dispatchDiagramTool } from "@/lib/diagram-tools";
import { OPM_TOOLS, dispatchOpmTool, opmInstructions } from "@/lib/opm-tools";
import { SessionError } from "@/lib/session-error";
import { runVoiceSession } from "@/lib/voice-session";
import {
  PANEL_COLLAPSED_WIDTH,
  panelState,
  panelWidthState,
  usePanelResizing,
  usePanelState,
  usePanelWidth,
} from "@/lib/panel-state";
import { useSystemMode } from "@/lib/theme-mode";
import { workspaceStyles } from "@/lib/workspace-styles";

type RealtimeClientSecret = {
  value: string;
  expires_at: number;
  session?: {
    id?: string;
  };
};

export default function App() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const [logs, setLogs] = useState<any[]>([]);
  const [engine, setEngine] = useState<Engine>("mermaid");
  const isDrawio = usesDrawio(engine);
  const isOpm = engine === "opm";
  const diagramCode = useDiagramCode();
  const [parseError, setParseError] = useState<string | null>(null);
  const [isSessionStarted, setIsSessionStarted] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [status, setStatus] = useState<SessionStatus>("disconnected");
  const [sessionError, setSessionError] = useState<SessionError | null>(null);

  const [dataChannel, setDataChannel] = useState<RTCDataChannel | null>(null);
  const voiceSession = useRef<AbortController | null>(null);
  const microphone = useRef<MediaStreamTrack | null>(null);
  const speaker = useRef<HTMLAudioElement | null>(null);

  // Keep the user's mute preference separate from temporary echo suppression.
  useEffect(() => {
    const track = microphone.current;
    if (!track) return;
    if (!isListening || (status === "model_speaking" && !speakerMuted)) {
      track.enabled = false;
      return;
    }
    // Let the last audio samples drain before reopening the microphone.
    const timer = window.setTimeout(() => {
      if (microphone.current === track) track.enabled = true;
    }, 200);
    return () => window.clearTimeout(timer);
  }, [isListening, status, speakerMuted]);

  const [provider, setProvider] = useState<Provider>("openai");
  const [geminiModel, setGeminiModel] = useState<string>(DEFAULT_GEMINI_MODEL);
  const storedKey = useStoredKey(provider);
  const [apiKeyDialogOpen, setApiKeyDialogOpen] = useState(false);
  const [apiKeyDialogReason, setApiKeyDialogReason] =
    useState<DialogReason>("manual");

  // Hydrate the diagram, panel, and API key state from localStorage on mount.
  useEffect(() => {
    diagramStore.hydrate();
    drawioStore.hydrate();
    opmStore.hydrate();
    setEngine(getEngine());
    panelState.hydrate();
    panelWidthState.hydrate();
    keyStores.openai.hydrate();
    keyStores.gemini.hydrate();
    setProvider(getProvider());
    setGeminiModel(getGeminiModel(DEFAULT_GEMINI_MODEL));
  }, []);

  // The speaker mute state, read by the Gemini player on every audio chunk.
  const speakerMutedRef = useRef(speakerMuted);
  speakerMutedRef.current = speakerMuted;

  // Runs a model tool call against the active engine's diagram.
  async function dispatchTool(name: string, args: string) {
    const result = isOpm
      ? dispatchOpmTool(name, args)
      : isDrawio
        ? dispatchDrawioTool(name, args)
        : await dispatchDiagramTool(name, args);
    const output = result ?? { ok: false, error: `Unknown tool: ${name}` };
    if (output.ok) setParseError(null);
    else if (output.error) setParseError(output.error);
    return output;
  }

  function sessionInstructions() {
    const diagramInstructions = isOpm
      ? opmInstructions()
      : isDrawio
        ? drawioInstructions()
        : buildInstructions(diagramStore.getCurrent());
    return `${VOICE_LANGUAGE}\n\n${diagramInstructions}`;
  }

  function sessionTools() {
    return isOpm ? OPM_TOOLS : isDrawio ? DRAWIO_TOOLS : TOOLS;
  }

  const mode = useSystemMode();

  const panel = usePanelState();
  const panelCollapsed = panel === "collapsed";
  const panelWidth = usePanelWidth();
  const isPanelResizing = usePanelResizing();

  const stopSession = useCallback(() => {
    voiceSession.current?.abort();
    voiceSession.current = null;
    microphone.current = null;
    setDataChannel(null);
    setIsSessionStarted(false);
    setIsListening(false);
    setStatus("disconnected");
    setSessionError(null);
  }, []);

  useEffect(() => {
    window.addEventListener("pagehide", stopSession);
    return () => {
      window.removeEventListener("pagehide", stopSession);
      stopSession();
    };
  }, [stopSession]);

  async function startGeminiSession(apiKey: string, signal: AbortSignal) {
    await runGeminiSession({
      apiKey,
      model: geminiModel,
      instructions: sessionInstructions(),
      tools: (sessionTools() as any[]).map((tool) => ({
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      })),
      signal,
      isMicOpen: () => microphone.current?.enabled === true,
      isSpeakerMuted: () => speakerMutedRef.current,
      onReady(track) {
        track.enabled = false;
        microphone.current = track;
        setLogs([]);
        setIsListening(true);
        setStatus("listening");
      },
      onSpeaking(speaking) {
        setStatus((prev) =>
          speaking
            ? prev === "listening" ? "model_speaking" : prev
            : prev === "model_speaking" ? "listening" : prev,
        );
      },
      async onToolCall(name, args) {
        console.log("Tool call:", { name, arguments: args });
        return dispatchTool(name, args);
      },
    });
    // The server ended the session and it could not resume.
    if (!signal.aborted) stopSession();
  }

  async function startSession() {
    if (voiceSession.current) return;
    const userKey = getStoredKey(provider);
    if (!userKey) {
      stopSession();
      setApiKeyDialogReason("no_key");
      setApiKeyDialogOpen(true);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    voiceSession.current = controller;
    setSessionError(null);
    setIsSessionStarted(true);
    setStatus("connecting");
    try {
      await runVoiceSession(signal, async () => {
        if (provider === "gemini") return startGeminiSession(userKey, signal);
        const sessionResponse = await fetch(REALTIME_CLIENT_SECRETS_URL, {
          signal,
          method: "POST",
          headers: {
            Authorization: `Bearer ${userKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            expires_after: { anchor: "created_at", seconds: 600 },
            session: {
              type: "realtime",
              model: MODEL,
              instructions: VOICE_LANGUAGE,
              audio: { output: { voice: VOICE } },
            },
          }),
          cache: "no-store",
        });

        if (signal.aborted) return;
        if (sessionResponse.status === 401) {
          stopSession();
          setApiKeyDialogReason("invalid_key");
          setApiKeyDialogOpen(true);
          return;
        }

        if (!sessionResponse.ok) {
          throw await SessionError.fromResponse(sessionResponse);
        }

        const session: RealtimeClientSecret = await sessionResponse.json();
        if (signal.aborted) return;
        const sessionToken = session.value;
        const sessionId = session.session?.id;

        if (!sessionToken) {
          throw new Error(
            "Realtime client secret is missing from OpenAI response",
          );
        }

        if (sessionId) {
          console.log("Session id:", sessionId);
        }

        const activePeerConnection = new RTCPeerConnection();
        const audio = speaker.current!;
        let playbackTrack: MediaStreamTrack | undefined;
        activePeerConnection.ontrack = ({ track }) => {
          if (signal.aborted || track.kind !== "audio") return;
          if (playbackTrack?.readyState === "live") return;
          playbackTrack = track;
          audio.srcObject = new MediaStream([track]);
        };
        signal.addEventListener("abort", () => {
          activePeerConnection.ontrack = null;
          audio.pause();
          audio.srcObject = null;
          playbackTrack?.stop();
          activePeerConnection.close();
        }, { once: true });

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        const releaseMic = () => stream.getTracks().forEach(track => track.stop());
        // getUserMedia can finish after Stop or a page navigation.
        if (signal.aborted) return releaseMic();
        signal.addEventListener("abort", releaseMic, { once: true });
        const [track] = stream.getAudioTracks();
        track.enabled = false;
        microphone.current = track;
        activePeerConnection.addTrack(track, stream);

        // Set up data channel for sending and receiving events
        const dc = activePeerConnection.createDataChannel("oai-events");
        dc.addEventListener("close", () => {
          if (!signal.aborted) stopSession();
        }, { once: true });
        signal.addEventListener("abort", () => dc.close(), { once: true });
        setDataChannel(dc);

        // Start the session using the Session Description Protocol (SDP)
        const offer = await activePeerConnection.createOffer();
        await activePeerConnection.setLocalDescription(offer);

        const sdpResponse = await fetch(REALTIME_CALLS_URL, {
          signal,
          method: "POST",
          body: offer.sdp,
          headers: {
            Authorization: `Bearer ${sessionToken}`,
            "Content-Type": "application/sdp",
          },
        });

        if (!sdpResponse.ok) {
          throw await SessionError.fromResponse(sdpResponse);
        }

        const answer: RTCSessionDescriptionInit = {
          type: "answer",
          sdp: await sdpResponse.text(),
        };
        if (!signal.aborted) await activePeerConnection.setRemoteDescription(answer);
      });
    } catch (error) {
      if (signal.aborted) return;
      stopSession();
      setStatus("error");
      if (error instanceof GeminiSessionError && error.invalidKey) {
        setApiKeyDialogReason("invalid_key");
        setApiKeyDialogOpen(true);
      } else if (error instanceof GeminiSessionError) {
        setSessionError(new SessionError(error.message));
      } else if (error instanceof SessionError) {
        setSessionError(error);
      } else if (
        error instanceof DOMException && error.name === "NotAllowedError"
      ) {
        setSessionError(
          new SessionError("Allow microphone access in your browser, then try again."),
        );
      } else {
        setSessionError(
          new SessionError(
            "Couldn't start the voice session. Check your connection and microphone, then try again.",
          ),
        );
      }
    }
  }

  // Send a message to the model
  const sendClientEvent = useCallback(
    (message: any) => {
      if (dataChannel?.readyState === "open") {
        message.event_id = message.event_id || crypto.randomUUID();
        dataChannel.send(JSON.stringify(message));
      } else {
        console.error(
          "Failed to send message - no data channel available",
          message
        );
      }
    },
    [dataChannel]
  );

  // Attach event listeners to the data channel when a new one is created
  useEffect(() => {
    const signal = voiceSession.current?.signal;
    const handledCalls = new Set<string>();
    let turn = 0;
    let spokeThisTurn = false;
    // Serializing responses prevents the model from playing two overlapping
    // voices (e.g. one response for audio plus one nudged after a tool call).
    let responsesInFlight = 0;
    let responseRequested = false;

    function requestResponse() {
      if (responsesInFlight > 0) {
        responseRequested = true;
        return;
      }
      sendClientEvent({ type: "response.create" });
    }
    async function handleToolCall(output: any) {
      if (handledCalls.has(output.call_id)) return;
      handledCalls.add(output.call_id);
      const requestedTurn = turn;
      console.log("Tool call:", { name: output.name, arguments: output.arguments });

      const toolCallOutput = await dispatchTool(output.name, output.arguments);
      if (signal?.aborted || dataChannel?.readyState !== "open") return;

      sendClientEvent({
        type: "conversation.item.create",
        item: {
          type: "function_call_output",
          call_id: output.call_id,
          output: JSON.stringify(toolCallOutput),
        },
      });

      // Audio and tool results can arrive in different events for one utterance.
      if (requestedTurn === turn && !spokeThisTurn) {
        requestResponse();
      }
    }

    if (dataChannel) {
      const handleMessage = (e: MessageEvent) => {
        if (signal?.aborted) return;
        const event = JSON.parse(e.data);

        if (event.type === "input_audio_buffer.speech_started") {
          turn++;
          spokeThisTurn = false;
          return;
        }

        if (event.type === "response.created") {
          responsesInFlight++;
          responseRequested = false;
          return;
        }

        if (event.type === "response.done") {
          responsesInFlight = Math.max(0, responsesInFlight - 1);
          if (responseRequested && responsesInFlight === 0) {
            responseRequested = false;
            sendClientEvent({ type: "response.create" });
          }
        }

        if (
          event.type === "error" ||
          (event.type === "response.done" && event.response?.status === "failed")
        ) {
          // A failed response doesn't necessarily close the WebRTC session.
          const error = event.error ?? event.response?.status_details?.error;
          setSessionError(SessionError.fromApi(error));
          setStatus((prev) => (prev === "model_speaking" ? "listening" : prev));
          return;
        }

        if (event.type === "output_audio_buffer.started") {
          spokeThisTurn = true;
          setStatus("model_speaking");
          return;
        }

        if (
          event.type === "output_audio_buffer.stopped" ||
          event.type === "output_audio_buffer.cleared"
        ) {
          setStatus((prev) => (prev === "model_speaking" ? "listening" : prev));
          return;
        }

        if (event.type === "response.done") {
          if (event.response?.status === "cancelled") return;
          const outputs = event.response?.output ?? [];
          const functionCall = outputs.find(
            (output: any) => output?.type === "function_call"
          );

          if (outputs.length > 0) {
            setLogs((prev) => [...outputs, ...prev]);
          }

          spokeThisTurn ||= outputs.some((item: any) =>
            item.content?.some((part: any) =>
              part.type === "output_audio" || part.type === "audio"
            )
          );
          if (functionCall) void handleToolCall(functionCall);
        }
      };

      const handleOpen = () => {
        if (signal?.aborted) return;
        setIsListening(true);
        setStatus("listening");
        setLogs([]);

        const sessionUpdate = {
          type: "session.update",
          session: {
            type: "realtime",
            tools: sessionTools(),
            instructions: sessionInstructions(),
          },
        };

        sendClientEvent(sessionUpdate);
        console.log("Session update sent:", sessionUpdate);
      };

      // Append new server events to the list
      dataChannel.addEventListener("message", handleMessage);

      // Set session active when the data channel is opened
      dataChannel.addEventListener("open", handleOpen);

      return () => {
        dataChannel.removeEventListener("message", handleMessage);
        dataChannel.removeEventListener("open", handleOpen);
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataChannel, sendClientEvent, isDrawio, isOpm]);

  const handleConnectClick = () => {
    if (isSessionStarted) {
      stopSession();
    } else {
      void startSession();
    }
  };

  const handleMicToggleClick = () => {
    setIsListening(enabled => !enabled);
  };

  if (!mounted) return null;

  return (
    <div className="workspace" style={workspaceStyles}>
      <audio ref={speaker} autoPlay muted={speakerMuted} />
      <main
        className={`canvas ${
          isPanelResizing ? "" : "transition-[right] duration-200 ease-out"
        }`}
        style={{
          right: isDrawio
            ? 0
            : panelCollapsed
              ? PANEL_COLLAPSED_WIDTH
              : `min(${panelWidth}px, 55%)`,
        }}
      >
        <Logs messages={logs} />
        <div className="engine-picker">
          <span className="sr-only" id="engine-label">Diagram engine</span>
          <SegmentedControl
            ariaLabelledby="engine-label"
            selectedId={engine}
            options={[
              { id: "mermaid", text: "Mermaid" },
              { id: "drawio", text: "draw.io" },
              { id: "opm", text: "OPM" },
            ].map((option) => ({
              ...option,
              disabled: isSessionStarted && option.id !== engine,
              disabledReason: "Stop the voice session before switching engines.",
            }))}
            onChange={({ detail }) => {
              if (isSessionStarted || detail.selectedId === engine) return;
              const next: Engine =
                detail.selectedId === "drawio" || detail.selectedId === "opm"
                  ? detail.selectedId
                  : "mermaid";
              saveEngine(next);
              setEngine(next);
              setParseError(null);
              setSessionError(null);
              setStatus("disconnected");
            }}
          />
        </div>
        {isDrawio ? (
          <DrawioCanvas sessionStarted={isSessionStarted} opm={isOpm} />
        ) : (
          <DiagramCanvas code={diagramCode} parseError={parseError} mode={mode} />
        )}
        {isDrawio && parseError && (
          <div className="absolute bottom-20 inset-x-4 max-w-md mx-auto">
            <Alert type="warning" dismissible dismissAriaLabel="Dismiss drawing error"
              onDismiss={() => setParseError(null)}>
              Couldn&apos;t apply the last edit. The drawing is unchanged.
            </Alert>
          </div>
        )}
        {sessionError && (
          <div className="absolute top-16 inset-x-4 mx-auto max-w-md z-30">
            <Alert
              type="error"
              header="Voice session error"
              dismissible
              dismissAriaLabel="Dismiss session error"
              onDismiss={() => setSessionError(null)}
            >
              {sessionError.message}{" "}
              {sessionError.showBilling && (
                <Link
                  external
                  href="https://platform.openai.com/settings/organization/billing/"
                >
                  Manage OpenAI billing
                </Link>
              )}
            </Alert>
          </div>
        )}
        <div className="absolute top-4 right-4 z-30 flex items-center gap-2">
          <span className="sr-only" id="provider-label">Voice provider</span>
          <SegmentedControl
            ariaLabelledby="provider-label"
            selectedId={provider}
            options={[
              { id: "openai", text: "OpenAI" },
              { id: "gemini", text: "Gemini" },
            ].map((option) => ({
              ...option,
              disabled: isSessionStarted && option.id !== provider,
              disabledReason: "Stop the voice session before switching providers.",
            }))}
            onChange={({ detail }) => {
              if (isSessionStarted) return;
              const next: Provider = detail.selectedId === "gemini" ? "gemini" : "openai";
              saveProvider(next);
              setProvider(next);
              setSessionError(null);
            }}
          />
          {provider === "gemini" && (
            <Select
              ariaLabel="Gemini model"
              disabled={isSessionStarted}
              selectedOption={{
                value: geminiModel,
                label:
                  GEMINI_MODELS.find((m) => m.id === geminiModel)?.label ?? geminiModel,
              }}
              options={GEMINI_MODELS.map((m) => ({ value: m.id, label: m.label }))}
              onChange={({ detail }) => {
                const next = detail.selectedOption.value ?? DEFAULT_GEMINI_MODEL;
                saveGeminiModel(next);
                setGeminiModel(next);
              }}
            />
          )}
          <ApiKeyButton
            providerName={provider === "gemini" ? "Gemini" : "OpenAI"}
            showRequiredBadge={!storedKey}
            onClick={() => {
              setApiKeyDialogReason("manual");
              setApiKeyDialogOpen(true);
            }}
          />
        </div>
        <div className="session-controls toolbar">
          <StatusBar
            status={status}
            isListening={isListening}
            speakerMuted={speakerMuted}
            onSpeakerToggleClick={() => setSpeakerMuted(muted => !muted)}
            onStartStopClick={handleConnectClick}
            onMicToggleClick={handleMicToggleClick}
          />
        </div>
      </main>
      {!isDrawio && (
        <CodeSidePanel
          code={diagramCode}
          collapsed={panelCollapsed}
          onToggle={() => panelState.toggle()}
          onChange={(value) => diagramStore.commit(value)}
        />
      )}
      <ApiKeyDialog
        open={apiKeyDialogOpen}
        reason={apiKeyDialogReason}
        provider={provider}
        onClose={() => setApiKeyDialogOpen(false)}
      />
      <ToastHost />
    </div>
  );
}
