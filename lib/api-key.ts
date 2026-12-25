"use client";

import { useSyncExternalStore } from "react";

export type Provider = "openai" | "gemini";

const MIN_LEN = 20;
const MAX_LEN = 200;
// Google issues Gemini keys in two formats: the older AIza... and the newer AQ....
const PREFIXES: Record<Provider, string[]> = {
  openai: ["sk-"],
  gemini: ["AIza", "AQ."],
};

type Listener = () => void;

export type SetKeyResult =
  | { ok: true }
  | { ok: false; reason: "wrong_prefix" | "too_short" };

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}
function safeRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

// A key from .env.local, for local use only: Next.js puts NEXT_PUBLIC_ values
// into the page, so never set these for a public deployment.
const LOCAL_KEYS: Record<Provider, string | undefined> = {
  openai: process.env.NEXT_PUBLIC_OPENAI_API_KEY,
  gemini: process.env.NEXT_PUBLIC_GEMINI_API_KEY,
};

// One key per provider, kept in this browser's localStorage. With none saved,
// the .env.local key applies, so every local browser works with no setup.
function createKeyStore(provider: Provider) {
  const storageKey = `${provider}:apiKey`;
  let currentKey: string | null = null;
  let hydrated = false;
  const listeners = new Set<Listener>();
  const notify = () => listeners.forEach((l) => l());
  return {
    hydrate(): void {
      if (hydrated || typeof window === "undefined") return;
      currentKey = safeGet(storageKey) || LOCAL_KEYS[provider]?.trim() || null;
      hydrated = true;
      notify();
    },
    subscribe(listener: Listener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot(): string | null {
      return currentKey;
    },
    set(value: string): SetKeyResult {
      const trimmed = value.trim();
      if (!PREFIXES[provider].some((prefix) => trimmed.startsWith(prefix))) {
        return { ok: false, reason: "wrong_prefix" };
      }
      if (trimmed.length < MIN_LEN || trimmed.length > MAX_LEN) {
        return { ok: false, reason: "too_short" };
      }
      currentKey = trimmed;
      if (typeof window !== "undefined") safeSet(storageKey, trimmed);
      notify();
      return { ok: true };
    },
    clear(): void {
      currentKey = null;
      if (typeof window !== "undefined") safeRemove(storageKey);
      notify();
    },
  };
}

export const keyStores = {
  openai: createKeyStore("openai"),
  gemini: createKeyStore("gemini"),
};

/** The OpenAI key store, under the name the app used before Gemini. */
export const apiKeyStore = keyStores.openai;

export function getStoredKey(provider: Provider = "openai"): string | null {
  return keyStores[provider].getSnapshot();
}

export function setStoredKey(
  value: string,
  provider: Provider = "openai",
): SetKeyResult {
  return keyStores[provider].set(value);
}

export function clearStoredKey(provider: Provider = "openai"): void {
  keyStores[provider].clear();
}

export function maskKey(value: string, provider: Provider = "openai"): string {
  if (!value) return "";
  const prefix = PREFIXES[provider].find((p) => value.startsWith(p)) ?? "";
  return `${prefix}…${value.slice(-4)}`;
}

function getServerSnapshot(): string | null {
  return null;
}

export function useStoredKey(provider: Provider = "openai"): string | null {
  const store = keyStores[provider];
  return useSyncExternalStore(store.subscribe, store.getSnapshot, getServerSnapshot);
}

// The voice provider and Gemini model, remembered between visits.
const PROVIDER_KEY = "ui:voiceProvider";
const GEMINI_MODEL_KEY = "ui:geminiModel";

export function getProvider(): Provider {
  if (typeof window === "undefined") return "openai";
  const saved = safeGet(PROVIDER_KEY);
  if (saved === "gemini" || saved === "openai") return saved;
  // Nothing picked yet: use Gemini when only a local Gemini key exists.
  return LOCAL_KEYS.gemini && !LOCAL_KEYS.openai ? "gemini" : "openai";
}
export function saveProvider(provider: Provider) {
  safeSet(PROVIDER_KEY, provider);
}
export function getGeminiModel(fallback: string): string {
  return (typeof window !== "undefined" && safeGet(GEMINI_MODEL_KEY)) || fallback;
}
export function saveGeminiModel(model: string) {
  safeSet(GEMINI_MODEL_KEY, model);
}
