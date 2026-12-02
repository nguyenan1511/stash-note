"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertCircle } from "lucide-react";

type Toast = { id: number; message: string; tone: "ok" | "error" };
const Ctx = createContext<(message: string, tone?: Toast["tone"]) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((message: string, tone: Toast["tone"] = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2600);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[100] flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="glass-strong animate-pop flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium text-fg"
          >
            {t.tone === "ok" ? <CheckCircle2 size={16} className="text-emerald-500" /> : <AlertCircle size={16} className="text-danger" />}
            {t.message}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);

export function useCopy() {
  const toast = useToast();
  return useCallback(
    async (value: string, what = "Copied") => {
      try {
        await navigator.clipboard.writeText(value);
        toast(what);
      } catch {
        toast("Couldn't copy", "error");
      }
    },
    [toast],
  );
}
