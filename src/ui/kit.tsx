import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "../utils/cn";

/* --------------------------------------------------------------- buttons */

type Variant = "solid" | "outline" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  solid: "bg-accent text-[#050505] shadow-industrial hover:bg-accent2 hover:text-[#050505]",
  outline: "border-2 border-edge2 bg-transparent text-ink hover:bg-[#0a0a0a] hover:text-accent",
  ghost: "border-2 border-edge bg-transparent text-muted hover:bg-[#0a0a0a] hover:text-ink hover:border-edge2",
  danger: "bg-danger text-ink border-2 border-danger shadow-industrial hover:bg-[#b91c1c]",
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
        "focus-ring inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-none border-2 border-edge bg-transparent px-3 text-[11px] font-mono uppercase tracking-tighter whitespace-nowrap disabled:pointer-events-none disabled:text-dim disabled:border-edge",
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
        "focus-ring grid h-8 w-8 shrink-0 place-items-center rounded-none border-2 border-edge bg-transparent text-muted shadow-industrial hover:bg-[#0a0a0a] hover:text-ink disabled:pointer-events-none disabled:text-dim",
        active && "bg-accent text-[#050505] border-accent shadow-industrial",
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
        "flex h-8 min-w-0 items-center gap-1.5 rounded-none border-2 border-edge bg-bg px-2 focus-within:border-accent disabled:text-dim disabled:border-edge",
        className,
      )}
      title={title}
    >
      {label && <span className="shrink-0 text-[11px] font-mono uppercase text-dim">{label}</span>}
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
        className="h-full w-full min-w-0 bg-transparent text-right text-[11px] font-mono tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      {suffix && <span className="shrink-0 text-[10px] font-mono uppercase text-dim">{suffix}</span>}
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
        "h-8 w-full min-w-0 rounded-none border-2 border-edge bg-bg px-2 text-[11px] font-mono outline-none placeholder:text-dim focus:border-accent",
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
    <div className={cn("flex gap-0.5 border-2 border-edge bg-bg", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-7 flex-1 rounded-none border-2 border-edge px-2 text-[11px] font-mono uppercase whitespace-nowrap transition-colors",
            value === o.value
              ? "bg-accent text-[#050505] border-accent shadow-industrial"
              : "text-muted hover:bg-[#0a0a0a] hover:text-ink hover:border-edge2",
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
      className={cn("flex h-8 items-center gap-2 rounded-none px-1.5 text-[11px] font-mono uppercase text-ink", className)}
    >
      <span
        className={cn(
          "relative h-4 w-8 shrink-0 rounded-none border-2 border-edge2 transition-colors",
          checked ? "border-accent bg-accent" : "bg-transparent",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 h-3 w-3 rounded-none bg-[#050505] transition-transform",
            checked ? "translate-x-4" : "translate-x-0",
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
    <section className={cn("space-y-3 border-2 border-edge bg-panel p-3", className)}>
      {title && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-ink tracking-tighter">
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
    <div className={cn("text-[11px] font-mono uppercase text-dim tracking-tighter", className)}>
      {children}
    </div>
  );
}

export function Hint({ children, tone = "info", className }: { children: ReactNode; tone?: "info" | "warn"; className?: string }) {
  return (
    <div
      className={cn(
        "flex gap-3 border-2 border-edge bg-panel2 p-3 text-[11px] leading-relaxed text-muted",
        tone === "warn" ? "border-accent text-accent bg-[#0d0a00]" : null,
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded-none border-2 border-edge bg-[#0a0a0a] px-1 font-mono text-[11px] text-dim uppercase">
      {children}
    </kbd>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn("h-[2px] w-full bg-edge", className)} />;
}
