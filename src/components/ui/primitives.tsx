"use client";

import { forwardRef, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { Check, X, Loader2 } from "lucide-react";

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "icon";
  loading?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = "secondary", size = "md", loading, className, children, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={clsx(
        "press inline-flex select-none items-center justify-center gap-1.5 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-45",
        size === "sm" && "h-8 rounded-full px-3 text-[13px]",
        size === "md" && "h-10 rounded-full px-5 text-[15px]",
        size === "icon" && "h-8 w-8 shrink-0 rounded-full",
        variant === "primary" && "bg-accent text-on-accent hover:opacity-85",
        variant === "secondary" && "glass text-fg hover:bg-[var(--glass-strong)]",
        variant === "ghost" && "text-muted hover:bg-fg/[0.06] hover:text-fg",
        variant === "danger" && "bg-danger text-white hover:brightness-110",
        className,
      )}
      {...props}
    >
      {loading && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  );
});

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      className={clsx(
        "h-11 w-full rounded-[11px] border border-line bg-panel px-3.5 text-[16px] outline-none backdrop-blur-md transition placeholder:text-faint focus:border-accent focus:ring-4 focus:ring-accent/15 sm:text-[15px]",
        className,
      )}
      {...props}
    />
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        className={clsx(
          "w-full rounded-[11px] border border-line bg-panel px-3.5 py-2.5 text-[16px] outline-none backdrop-blur-md transition placeholder:text-faint focus:border-accent focus:ring-4 focus:ring-accent/15 sm:text-[15px]",
          className,
        )}
        {...props}
      />
    );
  },
);

export function Field({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[13px] font-semibold text-muted">{label}</span>
      {children}
      {hint && <span className="block text-xs text-faint">{hint}</span>}
    </label>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal>
      <div className="animate-fade absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <div
        className={clsx(
          "glass-strong animate-pop relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-[22px]",
          wide ? "sm:max-w-2xl" : "sm:max-w-md",
        )}
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-[19px] font-semibold tracking-[-0.02em]">{title}</h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </Button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Empty({ icon, title, children }: { icon: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="glass flex flex-col items-center justify-center rounded-[18px] px-6 py-14 text-center">
      <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-accent-soft text-accent">{icon}</div>
      <h3 className="text-[19px] font-semibold tracking-[-0.02em]">{title}</h3>
      {children && <div className="mt-1 max-w-sm text-sm text-muted">{children}</div>}
    </div>
  );
}

export const PROJECT_COLOR_CLASSES: Record<string, { dot: string; soft: string; text: string }> = {
  indigo: { dot: "bg-indigo-500", soft: "bg-indigo-500/12", text: "text-indigo-500" },
  violet: { dot: "bg-violet-500", soft: "bg-violet-500/12", text: "text-violet-500" },
  pink: { dot: "bg-pink-500", soft: "bg-pink-500/12", text: "text-pink-500" },
  rose: { dot: "bg-rose-500", soft: "bg-rose-500/12", text: "text-rose-500" },
  orange: { dot: "bg-orange-500", soft: "bg-orange-500/12", text: "text-orange-500" },
  amber: { dot: "bg-amber-500", soft: "bg-amber-500/12", text: "text-amber-500" },
  emerald: { dot: "bg-emerald-500", soft: "bg-emerald-500/12", text: "text-emerald-500" },
  teal: { dot: "bg-teal-500", soft: "bg-teal-500/12", text: "text-teal-500" },
  sky: { dot: "bg-sky-500", soft: "bg-sky-500/12", text: "text-sky-500" },
  slate: { dot: "bg-slate-500", soft: "bg-slate-500/12", text: "text-slate-500" },
};

export function MenuItem({
  icon: Icon,
  children,
  onClick,
  danger,
  checked,
}: {
  icon?: React.ComponentType<{ size?: number }>;
  children: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
  checked?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={clsx(
        "flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-1.5 text-left text-[14px] hover:bg-accent hover:text-on-accent",
        danger && "text-danger",
      )}
    >
      <span className="grid w-4 place-items-center">{checked ? <Check size={14} strokeWidth={2.5} /> : Icon ? <Icon size={15} /> : null}</span>
      {children}
    </button>
  );
}

/**
 * Small popover menu anchored to its trigger (the popover's parent element).
 * Outside clicks are detected on the document — a fixed overlay would be trapped by
 * any ancestor using backdrop-filter (the glass panels).
 */
export function Popover({ open, onClose, children, className }: { open: boolean; onClose: () => void; children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const host = ref.current?.parentElement;
      if (host && !host.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div ref={ref} role="menu" className={clsx("glass-strong animate-pop absolute z-50 w-56 rounded-[12px] p-1 text-fg", className ?? "right-0 top-10")}>
      {children}
    </div>
  );
}

export function Divider() {
  return <div className="my-1 h-px bg-line" />;
}
