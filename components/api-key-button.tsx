"use client";

import IconButton from "@/components/icon-button";
import { colorTextStatusError } from "@cloudscape-design/design-tokens";

interface ApiKeyButtonProps {
  showRequiredBadge: boolean;
  providerName?: string;
  onClick: () => void;
}

export default function ApiKeyButton({
  showRequiredBadge,
  providerName = "OpenAI",
  onClick,
}: ApiKeyButtonProps) {
  const label = showRequiredBadge
    ? `${providerName} API key (API key required)`
    : `${providerName} API key`;

  return (
    <div className="relative toolbar">
      <IconButton icon="key" label={label} onClick={onClick} />
      {showRequiredBadge && (
        <span
          aria-hidden
          className="absolute top-1 right-1 size-2.5 rounded-full pointer-events-none"
          style={{ background: colorTextStatusError }}
        />
      )}
    </div>
  );
}
