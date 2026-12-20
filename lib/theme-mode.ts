import { applyMode, Mode } from "@cloudscape-design/global-styles";
import { useEffect, useState } from "react";

export function useSystemMode() {
  const [mode, setMode] = useState(Mode.Light);
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    const refresh = () => {
      const next = media?.matches === false ? Mode.Light : Mode.Dark;
      document.documentElement.dataset.theme = next;
      applyMode(next);
      setMode(next);
    };
    refresh();
    media?.addEventListener("change", refresh);
    return () => media?.removeEventListener("change", refresh);
  }, []);
  return mode;
}
