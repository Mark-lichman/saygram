"use client";

import Modal from "@cloudscape-design/components/modal";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Button from "@cloudscape-design/components/button";
import Link from "@cloudscape-design/components/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  clearStoredKey,
  maskKey,
  setStoredKey,
  useStoredKey,
  type Provider,
} from "@/lib/api-key";

export type DialogReason = "manual" | "no_key" | "invalid_key";

interface ApiKeyDialogProps {
  open: boolean;
  reason: DialogReason;
  provider?: Provider;
  onClose: () => void;
}

const PROVIDERS = {
  openai: {
    name: "OpenAI",
    keysUrl: "https://platform.openai.com/api-keys",
    prefix: "sk-",
    note: "sent directly to OpenAI to issue a short-lived client secret when you start a session.",
  },
  gemini: {
    name: "Gemini",
    keysUrl: "https://aistudio.google.com/apikey",
    prefix: "AIza or AQ.",
    note: "sent directly to Google's Gemini Live API when you start a session.",
  },
};

export default function ApiKeyDialog({
  open,
  reason,
  provider = "openai",
  onClose,
}: ApiKeyDialogProps) {
  const info = PROVIDERS[provider];
  const REASON_BANNER: Record<DialogReason, string | null> = {
    manual: null,
    no_key: `Add your ${info.name} API key to start a session.`,
    invalid_key: `${info.name} rejected this key. Check it and try again.`,
  };
  const savedKey = useStoredKey(provider);
  const [draft, setDraft] = useState("");
  const [inlineError, setInlineError] = useState<string | null>(null);

  useEffect(() => {
    setDraft("");
    setInlineError(reason === "invalid_key" ? REASON_BANNER.invalid_key : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reason, provider]);

  if (!open) return null;

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const result = setStoredKey(draft, provider);
    if (!result.ok) {
      if (result.reason === "wrong_prefix") {
        setInlineError(
          `This doesn't look like a ${info.name} API key. They start with ${info.prefix}.`,
        );
      } else {
        setInlineError("That key looks too short to be valid.");
      }
      return;
    }
    setInlineError(null);
    onClose();
  };

  const handleClear = () => {
    clearStoredKey(provider);
    setDraft("");
    setInlineError(null);
  };

  return (
    <Modal
      visible={open}
      onDismiss={onClose}
      closeAriaLabel="Close dialog"
      header={`${info.name} API Key`}
    >
      <form onSubmit={handleSave}>
        <SpaceBetween size="m">
          {reason === "no_key" && <Alert>{REASON_BANNER.no_key}</Alert>}
          {savedKey && <Box>Saved key: {maskKey(savedKey, provider)}</Box>}
          <FormField
            label={savedKey ? "Replace key" : "Enter key"}
            errorText={inlineError}
          >
            <Input
              autoFocus
              type="password"
              autoComplete={false}
              spellcheck={false}
              value={draft}
              placeholder={provider === "gemini" ? "AQ... or AIza..." : "sk-..."}
              onChange={({ detail }) => {
                setDraft(detail.value);
                setInlineError(null);
              }}
            />
          </FormField>
          <Box color="text-body-secondary">
            Your key is stored only in this browser and {info.note}{" "}
            <Link external href={info.keysUrl}>
              Get an API key
            </Link>
            .
          </Box>
          <Box textAlign="right">
            <SpaceBetween direction="horizontal" size="xs">
              {savedKey && (
                <Button formAction="none" onClick={handleClear}>
                  Clear
                </Button>
              )}
              <Button variant="link" formAction="none" onClick={onClose}>
                Cancel
              </Button>
              <Button variant="primary" formAction="submit">
                Save
              </Button>
            </SpaceBetween>
          </Box>
        </SpaceBetween>
      </form>
    </Modal>
  );
}
