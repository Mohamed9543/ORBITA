"use client";
import { useSyncExternalStore } from "react";
import { DAY_MS, RANGE_END, RANGE_START, clampToRange } from "@/lib/ephemeris";
import { ephemeris } from "./ephemeris-client";

/** Simulated-time state of the observatory. All times are Unix epoch ms, displayed in UTC. */
export const SPEEDS = [
  { label: "1 heure / s", short: "1 h/s", ms: 3_600_000 },
  { label: "1 jour / s", short: "1 j/s", ms: DAY_MS },
  { label: "1 semaine / s", short: "1 sem/s", ms: 7 * DAY_MS },
  { label: "1 mois / s", short: "1 mois/s", ms: 30.4375 * DAY_MS },
  { label: "1 an / s", short: "1 an/s", ms: 365.25 * DAY_MS },
] as const;

export type TimeState = {
  t: number;
  playing: boolean;
  speed: number; // index in SPEEDS
  dir: 1 | -1;
  /** Playback is holding at the edge of the loaded data while the next window arrives. */
  waiting: boolean;
};

let state: TimeState = { t: clampToRange(Date.now()), playing: false, speed: 2, dir: 1, waiting: false };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function set(patch: Partial<TimeState>) {
  state = { ...state, ...patch };
  emit();
}

export const timeStore = {
  get: () => state,
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  setTime(t: number) {
    const next = clampToRange(t);
    set({ t: next, waiting: false });
    void ephemeris.ensure(next, state.dir);
  },
  now() {
    timeStore.setTime(Date.now());
  },
  setSpeed(speed: number) {
    set({ speed: Math.max(0, Math.min(SPEEDS.length - 1, speed)) });
  },
  setDir(dir: 1 | -1) {
    set({ dir });
  },
  toggle() {
    if (state.playing) return set({ playing: false, waiting: false });
    // Restart from the start/end when the playhead is parked at the limit of the range.
    if (state.dir > 0 && state.t >= RANGE_END) set({ t: RANGE_START });
    if (state.dir < 0 && state.t <= RANGE_START) set({ t: RANGE_END });
    set({ playing: true });
    loop();
  },
  pause() {
    set({ playing: false, waiting: false });
  },
};

let raf = 0;
let last = 0;

function loop() {
  cancelAnimationFrame(raf);
  last = performance.now();
  const step = (now: number) => {
    if (!state.playing) return;
    const dt = Math.min(0.1, (now - last) / 1000); // avoid a jump after a background tab
    last = now;
    const speedMs = SPEEDS[state.speed].ms;
    let t = state.t + state.dir * speedMs * dt;
    void ephemeris.ensure(state.t, state.dir, Math.max(180 * DAY_MS, 3 * speedMs));
    let waiting = false;
    // Never move past the loaded samples: positions are interpolated, never extrapolated.
    const edge = ephemeris.edge(state.dir);
    if ((state.dir > 0 && t > edge) || (state.dir < 0 && t < edge)) {
      t = edge;
      waiting = edge !== RANGE_END && edge !== RANGE_START;
    }
    if (t >= RANGE_END || t <= RANGE_START) {
      set({ t: clampToRange(t), playing: false, waiting: false });
      return;
    }
    set({ t, waiting });
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}

export function useTime<T>(select: (s: TimeState) => T): T {
  return useSyncExternalStore(
    timeStore.subscribe,
    () => select(state),
    () => select(state),
  );
}
