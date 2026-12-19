"use client";
import { Pause, Play, RotateCcw, Rewind, FastForward } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { RANGE_END, RANGE_START } from "@/lib/ephemeris";
import { fmtDate, fmtTime, isoDate } from "@/lib/format";
import { SPEEDS, timeStore, useTime } from "@/lib/client/time-store";
import { useEphemerisStatus } from "@/lib/client/hooks";

const YEARS = Array.from({ length: 2040 - 2000 + 1 }, (_, i) => 2000 + i);
const span = RANGE_END - RANGE_START;
const pct = (t: number) => ((t - RANGE_START) / span) * 100;

/** Time controls: the observatory's instrument strip. */
export function TimeBar() {
  const t = useTime((s) => s.t);
  const playing = useTime((s) => s.playing);
  const speed = useTime((s) => s.speed);
  const dir = useTime((s) => s.dir);
  const waiting = useTime((s) => s.waiting);
  const status = useEphemerisStatus();
  const dateId = useId();
  const speedId = useId();

  // Space toggles playback when focus is not in a text field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.code !== "Space" || el.closest("input, textarea, select, button, [contenteditable]")) return;
      e.preventDefault();
      timeStore.toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <section aria-label="Contrôle du temps" className="panel px-3 pb-2 pt-2.5 sm:px-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-1">
          <IconButton
            label={dir < 0 ? "Lecture vers le futur" : "Lecture vers le passé"}
            pressed={dir < 0}
            onClick={() => timeStore.setDir(dir > 0 ? -1 : 1)}
          >
            {dir < 0 ? <Rewind size={16} /> : <FastForward size={16} />}
          </IconButton>
          <button
            type="button"
            onClick={() => timeStore.toggle()}
            aria-label={playing ? "Mettre en pause" : "Lancer la simulation"}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-veille text-sky transition-transform active:scale-95"
          >
            {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="translate-x-[1px]" />}
          </button>
        </div>

        <div className="min-w-0" aria-live="off">
          <p className="num font-serif text-xl leading-tight text-star sm:text-2xl">{fmtDate(t)}</p>
          <p className="num text-xs text-haze">
            {fmtTime(t)} UTC
            {playing && (
              <span className="ml-2 text-veille">
                {waiting ? "chargement des éphémérides…" : `simulation ${dir < 0 ? "à rebours, " : ""}${SPEEDS[speed].short}`}
              </span>
            )}
          </p>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label htmlFor={dateId} className="sr-only">
            Choisir une date (UTC)
          </label>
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
            className="num h-9 rounded-control border border-rule bg-dome-2 px-2 text-sm text-star [color-scheme:dark]"
          />
          <label htmlFor={speedId} className="sr-only">
            Vitesse de simulation
          </label>
          <select
            id={speedId}
            value={speed}
            onChange={(e) => timeStore.setSpeed(Number(e.target.value))}
            className="h-9 rounded-control border border-rule bg-dome-2 px-2 text-sm text-star"
          >
            {SPEEDS.map((s, i) => (
              <option key={s.short} value={i}>
                {s.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => timeStore.now()}
            className="flex h-9 items-center gap-1.5 rounded-control border border-rule px-3 text-sm text-haze transition-colors hover:border-rule-strong hover:text-star"
          >
            <RotateCcw size={14} aria-hidden />
            Aujourd&apos;hui
          </button>
        </div>
      </div>

      <Ribbon t={t} />

      {status.error && (
        <p role="alert" className="mt-1 text-xs text-alert">
          Éphémérides indisponibles : {status.error}
        </p>
      )}
    </section>
  );
}

/** Graduated strip 2000 → 2040: one tick per year, labels every 5 years. */
function Ribbon({ t }: { t: number }) {
  const [today] = useState(() => Date.now());
  return (
    <div className="relative mt-1 select-none">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-10">
        {YEARS.map((y) => {
          const x = pct(Date.UTC(y, 0, 1));
          const major = y % 5 === 0;
          return (
            <span key={y} className="absolute top-0 h-full" style={{ left: `${x}%` }}>
              <span className={`absolute top-3 block w-px ${major ? "h-4 bg-rule-strong" : "h-2 bg-rule"}`} />
              {major && <span className="num absolute top-[26px] -translate-x-1/2 text-[11px] text-dim">{y}</span>}
            </span>
          );
        })}
        {today >= RANGE_START && today <= RANGE_END && (
          <span className="absolute top-1.5 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-star/70" style={{ left: `${pct(today)}%` }} title="Aujourd'hui" />
        )}
        <span className="absolute left-0 top-[19px] h-px bg-veille/50" style={{ width: `${pct(t)}%` }} />
      </div>
      <input
        type="range"
        className="ribbon relative"
        min={RANGE_START}
        max={RANGE_END}
        step={86_400_000}
        value={t}
        aria-label="Date de la simulation"
        aria-valuetext={`${fmtDate(t)}, ${fmtTime(t)} UTC`}
        onChange={(e) => timeStore.setTime(Number(e.target.value))}
      />
    </div>
  );
}

function IconButton({ label, pressed, onClick, children }: { label: string; pressed?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      onClick={onClick}
      className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
        pressed ? "text-veille" : "text-haze hover:text-star"
      }`}
    >
      {children}
    </button>
  );
}
