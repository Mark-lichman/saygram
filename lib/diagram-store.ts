"use client";

import { useSyncExternalStore } from "react";
import { toast } from "@/lib/toast";

type Listener = () => void;

export type Engine = "mermaid" | "drawio" | "opm";

/** The engines that draw on the draw.io canvas. */
export function usesDrawio(engine: Engine) {
  return engine === "drawio" || engine === "opm";
}

function safeGetItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemoveItem(key: string): boolean {
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function getEngine(): Engine {
  const stored = safeGetItem("ui:engine");
  if (stored === "drawio" || stored === "mermaid") return stored;
  return "opm";
}

export function saveEngine(engine: Engine) {
  safeSetItem("ui:engine", engine);
}

function createStore(key: string) {
  let currentCode = "";
  const listeners = new Set<Listener>();
  let hydrated = false;

  function notify() {
    listeners.forEach((l) => l());
  }

  return {
    hydrate(): void {
      if (hydrated || typeof window === "undefined") return;
      const stored = safeGetItem(key);
      if (stored) {
        currentCode = stored;
      }
      hydrated = true;
      notify();
    },

    getCurrent(): string {
      return currentCode;
    },

    commit(newCode: string): { persisted: boolean } {
      currentCode = newCode;
      let persisted = true;
      if (typeof window !== "undefined") {
        if (newCode === "") {
          persisted = safeRemoveItem(key);
        } else {
          persisted = safeSetItem(key, newCode);
        }
        if (!persisted) {
          toast.emit(
            "Couldn't save the diagram to local storage — it'll stay in this session only.",
            "warning",
          );
        }
      }
      notify();
      return { persisted };
    },

    subscribe(listener: Listener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const diagramStore = createStore("mermaid:last");
export const drawioStore = createStore("drawio:last");
export const opmStore = createStore("opm:last");

export type DiagramStore = typeof drawioStore;

function getServerSnapshot(): string {
  return "";
}

export function useDiagramCode(store = diagramStore): string {
  return useSyncExternalStore(
    store.subscribe,
    store.getCurrent,
    getServerSnapshot,
  );
}
