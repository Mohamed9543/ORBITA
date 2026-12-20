"use client";

import { Check, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Option = { value: string; label: string; icon?: React.ReactNode };
type Placement = { left: number; top?: number; bottom?: number; width: number; maxHeight: number; side: "top" | "bottom" };

/** A themed listbox with keyboard navigation and a popup that escapes clipped panels. */
export function SelectField({ label, hideLabel, value, onChange, options, leading, className = "" }: {
  label: string;
  hideLabel?: boolean;
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  leading?: React.ReactNode;
  className?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const exitTimer = useRef<number | undefined>(undefined);
  const search = useRef({ text: "", at: 0 });
  const [open, setOpen] = useState(false);
  const [present, setPresent] = useState(false);
  const [active, setActive] = useState(0);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const selected = options.findIndex((option) => option.value === value);
  const positioned = placement !== null;

  const close = useCallback(() => {
    setOpen(false);
    window.clearTimeout(exitTimer.current);
    exitTimer.current = window.setTimeout(() => setPresent(false), 140);
  }, []);

  const show = () => {
    window.clearTimeout(exitTimer.current);
    setActive(Math.max(0, selected));
    setPresent(true);
    setOpen(true);
  };

  const choose = (index: number) => {
    const option = options[index];
    if (option) onChange(option.value);
    close();
  };

  useEffect(() => () => window.clearTimeout(exitTimer.current), []);

  useLayoutEffect(() => {
    if (!open) return;
    const positionMenu = (event?: Event) => {
      if (event?.target instanceof Node && menu.current?.contains(event.target)) return;
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const margin = 8;
      const gap = 6;
      const below = window.innerHeight - rect.bottom - gap - margin;
      const above = rect.top - gap - margin;
      const desired = Math.min(options.length * 36 + 12, 300);
      const side = below < desired && above > below ? "top" : "bottom";
      const width = Math.min(Math.max(rect.width, 144), window.innerWidth - margin * 2);
      setPlacement({
        left: Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin)),
        ...(side === "top" ? { bottom: window.innerHeight - rect.top + gap } : { top: rect.bottom + gap }),
        width,
        maxHeight: Math.max(0, Math.min(desired, side === "top" ? above : below)),
        side,
      });
    };
    positionMenu();
    window.addEventListener("resize", positionMenu);
    window.addEventListener("scroll", positionMenu, true);
    return () => {
      window.removeEventListener("resize", positionMenu);
      window.removeEventListener("scroll", positionMenu, true);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!trigger.current?.contains(target) && !menu.current?.contains(target)) close();
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open, close]);

  useLayoutEffect(() => {
    const list = menu.current;
    const item = list?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    if (!open || !list || !item) return;
    const bounds = list.getBoundingClientRect();
    const itemBounds = item.getBoundingClientRect();
    if (itemBounds.top < bounds.top) list.scrollTop -= bounds.top - itemBounds.top + 5;
    if (itemBounds.bottom > bounds.bottom) list.scrollTop += itemBounds.bottom - bounds.bottom + 5;
  }, [active, open, positioned]);

  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const { key } = event;
    if (key === "Tab") {
      if (open) close();
      return;
    }
    if (key === "Escape" && open) {
      event.preventDefault();
      close();
      return;
    }
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(key) && options.length) {
      event.preventDefault();
      if (!open) {
        show();
        if (key === "Home") setActive(0);
        if (key === "End") setActive(options.length - 1);
      } else {
        setActive((index) => key === "Home" ? 0 : key === "End" ? options.length - 1 :
          (index + (key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
      }
      return;
    }
    if ((key === "Enter" || key === " ") && open) {
      event.preventDefault();
      choose(active);
      return;
    }
    if (key.length === 1 && key !== " " && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const now = Date.now();
      const previous = now - search.current.at < 700 ? search.current.text : "";
      const text = previous + key.toLocaleLowerCase();
      search.current = { text, at: now };
      const query = [...text].every((char) => char === text[0]) ? text[0] : text;
      const start = open ? active : selected;
      for (let step = 1; step <= options.length; step++) {
        const index = (start + step + options.length) % options.length;
        if (options[index].label.toLocaleLowerCase().startsWith(query)) {
          event.preventDefault();
          if (!open) show();
          setActive(index);
          break;
        }
      }
    }
  };

  return (
    <div className={className}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "mb-1 block text-xs text-fg-2"}>{label}</label>
      <button
        ref={trigger}
        id={id}
        type="button"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? `${id}-list` : undefined}
        aria-activedescendant={open ? `${id}-option-${active}` : undefined}
        onClick={() => open ? close() : show()}
        onBlur={() => { if (open) close(); }}
        onKeyDown={onKeyDown}
        className="select-trigger flex h-9 w-full min-w-0 items-center gap-2 rounded-control border border-line bg-raised pl-2.5 pr-2.5 text-left text-sm text-fg"
      >
        {leading && <span aria-hidden className="flex shrink-0">{leading}</span>}
        <span className="min-w-0 flex-1 truncate">{options[selected]?.label ?? ""}</span>
        <ChevronDown size={15} aria-hidden className="select-chevron shrink-0 text-fg-2" data-open={open} />
      </button>
      {present && placement && createPortal(
        <div
          ref={menu}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          aria-hidden={!open}
          className="select-menu scroll-quiet"
          data-state={open ? "open" : "closed"}
          data-side={placement.side}
          style={{ left: placement.left, top: placement.top, bottom: placement.bottom, width: placement.width, maxHeight: placement.maxHeight }}
        >
          {options.map((option, index) => (
            <div
              key={option.value}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={option.value === value}
              data-index={index}
              data-active={active === index}
              className="select-option"
              onPointerMove={(event) => { if (event.pointerType === "mouse") setActive(index); }}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(index)}
            >
              {option.icon && <span aria-hidden className="select-option-icon">{option.icon}</span>}
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
              {option.value === value && <Check size={15} aria-hidden className="shrink-0 text-accent" />}
            </div>
          ))}
        </div>, document.body,
      )}
    </div>
  );
}
