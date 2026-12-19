"use client";
import { ChevronDown, LoaderCircle } from "lucide-react";
import { forwardRef, useId } from "react";

/**
 * ORBITA control primitives. One radius (control), one height scale (32 / 36 / 40), one easing.
 * Colours come from semantic tokens only, so every control follows the light and dark themes.
 */
type Variant = "primary" | "secondary" | "ghost";
type Size = "sm" | "md";

const VARIANT: Record<Variant, string> = {
  primary: "bg-accent text-on-accent hover:brightness-110 disabled:opacity-50",
  secondary: "border border-line text-fg-2 hover:border-line-strong hover:text-fg disabled:opacity-50",
  ghost: "text-fg-2 hover:bg-raised hover:text-fg disabled:opacity-40",
};
const SIZE: Record<Size, string> = { sm: "h-8 px-2.5 text-xs gap-1.5", md: "h-9 px-3 text-sm gap-1.5" };

export const btn = (variant: Variant = "secondary", size: Size = "md") =>
  `inline-flex shrink-0 items-center justify-center rounded-control whitespace-nowrap transition-[color,background-color,border-color,filter] duration-150 disabled:cursor-not-allowed ${VARIANT[variant]} ${SIZE[size]}`;

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  icon?: React.ReactNode;
  busy?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", icon, busy, className = "", children, ...rest },
  ref,
) {
  return (
    <button ref={ref} type="button" className={`${btn(variant, size)} ${className}`} aria-busy={busy || undefined} {...rest}>
      {busy ? <LoaderCircle size={14} aria-hidden className="animate-spin" /> : icon && <span aria-hidden className="flex">{icon}</span>}
      {children}
    </button>
  );
});

/** Square icon button. `label` is required: it is the accessible name and the tooltip. */
export function IconButton({
  label,
  pressed,
  size = 36,
  className = "",
  children,
  ...rest
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> & { label: string; pressed?: boolean; size?: 32 | 36 | 40 | 44 }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      style={{ width: size, height: size }}
      className={`inline-flex shrink-0 items-center justify-center rounded-control transition-colors duration-150 ${
        pressed ? "bg-accent-soft text-accent" : "text-fg-2 hover:bg-raised hover:text-fg"
      } ${className}`}
      {...rest}
    >
      <span aria-hidden className="flex">
        {children}
      </span>
    </button>
  );
}

/** Native select (accessible on every device) with ORBITA styling and a visible label. */
export function SelectField({
  label,
  hideLabel,
  value,
  onChange,
  options,
  leading,
  className = "",
}: {
  label: string;
  hideLabel?: boolean;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  leading?: React.ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "mb-1 block text-xs text-fg-2"}>
        {label}
      </label>
      <div className="relative flex h-9 items-center gap-2 rounded-control border border-line bg-raised pl-2.5 transition-colors focus-within:border-accent hover:border-line-strong">
        {leading}
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-full w-full min-w-0 cursor-pointer appearance-none bg-transparent pr-8 text-sm text-fg focus:outline-none"
        >
          {options.map((o) => (
            <option key={o.value} value={o.value} className="bg-surface text-fg">
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown size={14} aria-hidden className="pointer-events-none absolute right-2.5 text-muted" />
      </div>
    </div>
  );
}

/** Segmented control: a set of mutually exclusive toggle buttons (aria-pressed). */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
  size = "md",
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; title?: string; lang?: string; disabled?: boolean }[];
  size?: Size;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-control border border-line bg-raised p-0.5">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            title={o.title}
            lang={o.lang}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={`rounded-[6px] font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-35 ${
              size === "sm" ? "h-7 px-2 text-xs" : "h-8 px-3 text-sm"
            } ${on ? "bg-surface text-fg shadow-sm" : "text-fg-2 hover:text-fg"}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Small eyebrow heading used to name a section inside a panel. */
export function Eyebrow({ children, as: Tag = "h3", id }: { children: React.ReactNode; as?: "h2" | "h3" | "p"; id?: string }) {
  return (
    <Tag id={id} className="text-xs font-medium text-fg-2">
      {children}
    </Tag>
  );
}

export function StatusNote({ tone = "neutral", children, role }: { tone?: "neutral" | "ok" | "alert"; children: React.ReactNode; role?: "status" | "alert" }) {
  const color = tone === "ok" ? "text-ok border-ok/30" : tone === "alert" ? "text-alert border-alert/35" : "text-fg-2 border-line";
  return (
    <p role={role} className={`rounded-control border px-3 py-2 text-sm leading-relaxed ${color}`}>
      {children}
    </p>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-sm text-fg-2">
      <LoaderCircle size={15} aria-hidden className="animate-spin" />
      {label}
    </span>
  );
}
