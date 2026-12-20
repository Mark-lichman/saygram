"use client";

import IconButton from "@/components/icon-button";
import { colorTextStatusError } from "@cloudscape-design/design-tokens";

interface ApiKeyButtonProps {
  showRequiredBadge: boolean;
  onClick: () => void;
}

export default function ApiKeyButton({
  showRequiredBadge,
  onClick,
}: ApiKeyButtonProps) {
  const label = showRequiredBadge
    ? "OpenAI API key (API key required)"
    : "OpenAI API key";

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
