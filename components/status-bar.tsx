"use client";

import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Button from "@cloudscape-design/components/button";
import IconButton from "@/components/icon-button";
export type SessionStatus =
  "disconnected" | "connecting" | "listening" | "model_speaking" | "error";

interface StatusBarProps {
  status: SessionStatus;
  isListening: boolean;
  speakerMuted: boolean;
  onSpeakerToggleClick: () => void;
  onStartStopClick: () => void;
  onMicToggleClick: () => void;
}

const STATUS_LABEL: Record<SessionStatus, string> = {
  disconnected: "Disconnected",
  connecting: "Connecting…",
  listening: "Listening",
  model_speaking: "Model speaking",
  error: "Error",
};

const STATUS_TYPE = {
  disconnected: "stopped",
  connecting: "loading",
  listening: "success",
  model_speaking: "in-progress",
  error: "error",
} as const;

export default function StatusBar({
  status,
  isListening,
  speakerMuted,
  onSpeakerToggleClick,
  onStartStopClick,
  onMicToggleClick,
}: StatusBarProps) {
  const isConnected = status === "listening" || status === "model_speaking";
  const isStartable = status === "disconnected" || status === "error";
  const label = isStartable ? "Start session" : "Stop session";
  return (
    <div className="flex items-center gap-2">
      <div role="status">
        <StatusIndicator type={STATUS_TYPE[status]}>
          {STATUS_LABEL[status]}
        </StatusIndicator>
      </div>
      <Button
        variant="primary"
        iconName={isStartable ? "play" : "stop-circle"}
        ariaLabel={label}
        onClick={onStartStopClick}
      >
        {isStartable ? "Start" : "Stop"}
      </Button>
      <IconButton
        icon={isListening ? "microphone" : "microphone-off"}
        label={isListening ? "Mute microphone" : "Unmute microphone"}
        disabled={!isConnected}
        onClick={onMicToggleClick}
      />
      {isConnected && (
        <IconButton
          icon={speakerMuted ? "audio-off" : "audio-full"}
          label={speakerMuted ? "Unmute speaker" : "Mute speaker"}
          onClick={onSpeakerToggleClick}
        />
      )}
    </div>
  );
}
