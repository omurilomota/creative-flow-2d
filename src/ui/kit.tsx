import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "../utils/cn";

/* --------------------------------------------------------------- buttons */

type Variant = "ghost" | "soft" | "solid" | "outline" | "danger";

const VARIANTS: Record<Variant, string> = {
  ghost: "text-muted hover:bg-panel2 hover:text-ink",
  soft: "bg-panel3 text-ink hover:bg-edge2",
  solid: "bg-accent font-semibold text-[#0a0c11] hover:bg-[#91a7ec]",
  outline: "border border-edge2 bg-transparent text-ink hover:bg-panel2",
  danger: "bg-danger/10 text-danger hover:bg-danger/20",
};

export function Btn({
  variant = "ghost",
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        "focus-ring inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 text-[12px] whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-40",
        VARIANTS[variant],
        className,
      )}
    >
      {children}
    </button>
  );
}

export function IconBtn({
  className,
  children,
  active,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        "focus-ring grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-panel3 hover:text-ink disabled:pointer-events-none disabled:opacity-35",
        active && "bg-accent/15 text-accent hover:bg-accent/20 hover:text-accent",
        className,
      )}
    >
      {children}
    </button>
  );
}

/* ---------------------------------------------------------------- fields */

function fmtNum(v: number, digits: number): string {
  if (!Number.isFinite(v)) return "0";
  const p = 10 ** digits;
  return String(Math.round(v * p) / p);
}

export function NumField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  digits = 0,
  suffix,
  className,
  disabled,
  title,
}: {
  label?: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  digits?: number;
  suffix?: string;
  className?: string;
  disabled?: boolean;
  title?: string;
}) {
  const [text, setText] = useState(() => fmtNum(value, digits));
  useEffect(() => {
    setText(fmtNum(value, digits));
  }, [value, digits]);
  return (
    <label
      className={cn(
        "flex h-9 min-w-0 items-center gap-1.5 rounded-xl border border-edge bg-surface px-3 focus-within:border-accent/60",
        disabled && "opacity-50",
        className,
      )}
      title={title}
    >
      {label && <span className="shrink-0 text-[11px] text-dim">{label}</span>}
      <input
        type="number"
        inputMode="decimal"
        value={text}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(e) => {
          const v = e.target.value;
          setText(v);
          const n = Number(v.replace(",", "."));
          if (v.trim() !== "" && Number.isFinite(n)) onChange(n);
        }}
        onBlur={() => setText(fmtNum(value, digits))}
        onKeyDown={(e) => {
          // Enter commits and releases the field so keyboard shortcuts (arrows,
          // space, tool keys) work again right away.
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        className="h-full w-full min-w-0 bg-transparent text-right text-[12px] tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      {suffix && <span className="shrink-0 text-[10.5px] text-dim">{suffix}</span>}
    </label>
  );
}

export function TextField({
  value,
  onChange,
  placeholder,
  className,
  title,
  onBlur,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  title?: string;
  onBlur?: () => void;
  autoFocus?: boolean;
}) {
  return (
    <input
      type="text"
      value={value}
      placeholder={placeholder}
      title={title}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      className={cn(
        "h-9 w-full min-w-0 rounded-xl border border-edge bg-surface px-3 text-[12px] outline-none placeholder:text-dim focus:border-accent/60",
        className,
      )}
    />
  );
}

/* ------------------------------------------------------------- controls */

export function Seg<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex gap-0.5 rounded-lg border border-edge bg-void p-0.5", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-7 flex-1 rounded-lg px-2.5 text-[12px] whitespace-nowrap transition-colors",
            value === o.value ? "bg-panel3 text-ink shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  title,
  className,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: ReactNode;
  title?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={() => onChange(!checked)}
      className={cn("flex h-9 items-center gap-2 rounded-lg px-1.5 text-[12px] text-ink", className)}
    >
      <span
        className={cn(
          "relative h-4 w-7 shrink-0 rounded-full transition-colors",
          checked ? "bg-accent" : "bg-panel3 ring-1 ring-edge2",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-3 w-3 rounded-full bg-ink transition-transform",
            checked ? "translate-x-3.5" : "translate-x-0.5",
          )}
        />
      </span>
      {label && <span className="truncate">{label}</span>}
    </button>
  );
}

/* --------------------------------------------------------------- layout */

export function Panel({
  title,
  icon,
  right,
  children,
  className,
}: {
  title?: string;
  icon?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-3 border-b border-edge p-4 last:border-b-0", className)}>
      {title && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink">
            {icon}
            {title}
          </div>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("text-[10.5px] font-semibold tracking-[0.08em] text-dim uppercase", className)}>
      {children}
    </div>
  );
}

export function Hint({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" }) {
  return (
    <div
      className={cn(
        "flex gap-3 rounded-xl border p-3 text-[12px] leading-relaxed",
        tone === "warn"
          ? "border-warn/35 bg-warn/10 text-warn/95"
          : "border-edge bg-panel2/85 text-muted",
      )}
    >
      {children}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-edge2 bg-void px-1 py-px font-mono text-[10px] text-muted">
      {children}
    </kbd>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn("h-px w-full bg-edge", className)} />;
}
