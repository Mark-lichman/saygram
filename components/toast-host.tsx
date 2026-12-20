"use client";

import Alert from "@cloudscape-design/components/alert";
import { useEffect, useState } from "react";
import { toast, Toast } from "@/lib/toast";

const SHORT_MS = 4000;
const LONG_THRESHOLD_CHARS = 50;
const LONG_MS = 7000;

export default function ToastHost() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    return toast.subscribe((t) => {
      setToasts((prev) => [...prev, t]);
      const dismissMs =
        t.message.length > LONG_THRESHOLD_CHARS ? LONG_MS : SHORT_MS;
      setTimeout(() => {
        setToasts((prev) => prev.filter((x) => x.id !== t.id));
      }, dismissMs);
    });
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 items-end pointer-events-none"
    >
      {toasts.map((t) => (
        <div key={t.id} className="max-w-sm pointer-events-auto">
          <Alert type={t.kind}>{t.message}</Alert>
        </div>
      ))}
    </div>
  );
}
