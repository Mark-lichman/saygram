import { SessionError } from "@/lib/session-error";

// Keep the browser lock for the lifetime of the call, not just the handshake.
export async function runVoiceSession(
  signal: AbortSignal,
  connect: () => Promise<void>,
) {
  if (!navigator.locks) return connect();
  await navigator.locks.request(
    "saygram:voice",
    { ifAvailable: true },
    async (lock) => {
      if (signal.aborted) return;
      if (!lock) {
        throw new SessionError(
          "Another Saygram tab is using voice. Stop that session before starting here.",
        );
      }
      const stopped = new Promise<void>((resolve) => {
        signal.addEventListener("abort", () => resolve(), { once: true });
      });
      // Release even if the browser is still waiting for microphone permission.
      await Promise.race([connect().then(() => stopped), stopped]);
    },
  );
}
