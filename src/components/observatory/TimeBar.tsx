"use client";
import { CalendarClock, FastForward, Pause, Play, Rewind } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { RANGE_END, RANGE_START } from "@/lib/ephemeris";
import { isoDate } from "@/lib/format";
import { SPEEDS, timeStore, useTime } from "@/lib/client/time-store";
import { useEphemerisStatus } from "@/lib/client/hooks";
import { useI18n } from "@/components/providers/Preferences";
import { Button, IconButton, SelectField } from "@/components/ui/controls";

const YEARS = Array.from({ length: 2040 - 2000 + 1 }, (_, i) => 2000 + i);
const span = RANGE_END - RANGE_START;
const pct = (t: number) => ((t - RANGE_START) / span) * 100;

/** Time controls: the observatory's playback console. Dates are UTC; the range is the JPL snapshot's. */
export function TimeBar({ footer }: { footer?: React.ReactNode }) {
  const { t: tr, fmt } = useI18n();
  const t = useTime((s) => s.t);
  const playing = useTime((s) => s.playing);
  const speed = useTime((s) => s.speed);
  const dir = useTime((s) => s.dir);
  const waiting = useTime((s) => s.waiting);
  const status = useEphemerisStatus();
  const dateId = useId();

  // Space toggles playback, except while typing or operating another control.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.code !== "Space" || e.repeat || el.closest("input, textarea, select, button, a, summary, [contenteditable]")) return;
      e.preventDefault();
      timeStore.toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const atEnd = t >= RANGE_END;
  const atStart = t <= RANGE_START;
  const state = playing
    ? waiting
      ? { text: tr.time.status.loading, tone: "text-fg-2", dot: "bg-muted animate-pulse" }
      : { text: tr.time.status.playing(tr.time.speeds[speed], dir < 0), tone: "text-accent", dot: "bg-accent" }
    : atEnd
      ? { text: tr.time.status.end, tone: "text-fg-2", dot: "bg-muted" }
      : atStart
        ? { text: tr.time.status.start, tone: "text-fg-2", dot: "bg-muted" }
        : { text: tr.time.status.paused, tone: "text-fg-2", dot: "bg-line-strong" };

  return (
    <section aria-label={tr.time.region} className="panel px-3 pb-2 pt-2.5 sm:px-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-1">
          <IconButton label={dir < 0 ? tr.time.forward : tr.time.backward} pressed={dir < 0} onClick={() => timeStore.setDir(dir > 0 ? -1 : 1)} size={40}>
            {dir < 0 ? <Rewind size={17} /> : <FastForward size={17} />}
          </IconButton>
          <button
            type="button"
            onClick={() => timeStore.toggle()}
            aria-label={playing ? tr.time.pause : tr.time.play}
            title={`${playing ? tr.time.pause : tr.time.play} (Space)`}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-on-accent transition-[transform,filter] hover:brightness-110 active:scale-95"
          >
            {playing ? <Pause size={18} fill="currentColor" aria-hidden /> : <Play size={18} fill="currentColor" aria-hidden className="translate-x-[1px]" />}
          </button>
        </div>

        <div className="min-w-0">
          <p className="num font-serif text-xl leading-tight text-fg sm:text-2xl">{fmt.date(t)}</p>
          <p className="num flex items-center gap-2 text-xs text-fg-2">
            <span>{fmt.time(t)} UTC</span>
            <span aria-hidden className="text-line-strong">·</span>
            <span role="status" className={`inline-flex items-center gap-1.5 ${state.tone}`}>
              <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${state.dot}`} />
              {state.text}
            </span>
          </p>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label htmlFor={dateId} className="sr-only">
            {tr.time.date}
          </label>
          <div className="relative">
            <CalendarClock size={14} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              id={dateId}
              type="date"
              min="2000-01-01"
              max="2040-12-31"
              value={isoDate(t)}
              onChange={(e) => {
                const v = Date.parse(`${e.target.value}T00:00:00Z`);
                if (Number.isFinite(v)) timeStore.setTime(v);
              }}
              className="num h-9 rounded-control border border-line bg-raised pl-8 pr-2 text-sm text-fg transition-colors hover:border-line-strong focus:border-accent focus:outline-none"
            />
          </div>
          <SelectField
            hideLabel
            label={tr.time.speed}
            value={String(speed)}
            onChange={(v) => timeStore.setSpeed(Number(v))}
            options={SPEEDS.map((_, i) => ({ value: String(i), label: tr.time.speeds[i] }))}
            className="w-32 sm:w-36"
          />
          <Button onClick={() => timeStore.now()}>{tr.time.today}</Button>
        </div>
      </div>

      <Ribbon t={t} />

      {status.error && (
        <p role="alert" className="mt-1 text-xs text-alert">
          {tr.time.error(status.error)}
        </p>
      )}
      {footer}
    </section>
  );
}

/** Graduated strip 2000 → 2040: one tick per year, labels every 5 years (every 10 on narrow screens). */
function Ribbon({ t }: { t: number }) {
  const { t: tr, fmt } = useI18n();
  const [today] = useState(() => Date.now());
  return (
    <div className="relative mt-1 select-none">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-9">
        <span className="absolute inset-x-0 top-[17px] h-px bg-line" />
        <span className="absolute left-0 top-[16px] h-[3px] rounded-full bg-accent/60" style={{ width: `${pct(t)}%` }} />
        {YEARS.map((y) => {
          const x = pct(Date.UTC(y, 0, 1));
          const major = y % 5 === 0;
          return (
            <span key={y} className="absolute top-0 h-full" style={{ left: `${x}%` }}>
              <span className={`absolute block w-px ${major ? "top-[11px] h-[13px] bg-line-strong" : "top-[14px] h-[7px] bg-line"}`} />
              {major && <span className={`num absolute top-[24px] -translate-x-1/2 text-[11px] text-muted ${y % 10 ? "max-sm:hidden" : ""}`}>{y}</span>}
            </span>
          );
        })}
        {today >= RANGE_START && today <= RANGE_END && (
          <span className="absolute top-[5px] h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-fg-2" style={{ left: `${pct(today)}%` }} title={tr.time.todayMark} />
        )}
      </div>
      <input
        type="range"
        className="ribbon relative"
        min={RANGE_START}
        max={RANGE_END}
        step={86_400_000}
        value={t}
        aria-label={tr.time.scrub}
        aria-valuetext={`${fmt.date(t)}, ${fmt.time(t)} UTC`}
        onChange={(e) => timeStore.setTime(Number(e.target.value))}
      />
    </div>
  );
}
