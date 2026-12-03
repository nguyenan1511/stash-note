"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertCircle } from "lucide-react";

type Action = { label: string; onClick: () => void };
type Toast = { id: number; message: string; tone: "ok" | "error"; action?: Action };
const Ctx = createContext<(message: string, tone?: Toast["tone"], action?: Action) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((message: string, tone: Toast["tone"] = "ok", action?: Action) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, message, tone, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 5000 : 2600);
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
            {t.action && (
              <button
                onClick={() => {
                  t.action!.onClick();
                  setToasts((all) => all.filter((x) => x.id !== t.id));
                }}
                className="pointer-events-auto -mr-1.5 ml-1 rounded-full bg-fg/[0.08] px-2.5 py-0.5 text-[12.5px] font-semibold hover:bg-fg/[0.14]"
              >
                {t.action.label}
              </button>
            )}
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
