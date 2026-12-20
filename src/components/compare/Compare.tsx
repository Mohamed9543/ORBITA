"use client";
import { ArrowLeftRight, Database } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AU_KM, BODIES, BODY_BY_ID, type BodyId } from "@/lib/bodies";
import { METRIC_IDS, type MetricId } from "@/lib/metrics";
import { useI18n } from "@/components/providers/Preferences";
import { BodyThumb } from "@/components/ui/BodyThumb";
import { AstroBackdrop, AstroBanner } from "@/components/ui/AstroBackdrop";
import { IconButton, SelectField } from "@/components/ui/controls";
import type { Formatter, Messages } from "@/i18n";

type Side = { id: BodyId; name: string; value: number | null };
type CompareRes = { data: { metric: MetricId; unit: string; a: Side; b: Side }; ratio?: number; source: "redis" | "snapshot"; redisMs: number; commands: string[]; error?: string };

const PRESETS: [BodyId, BodyId][] = [
  ["earth", "jupiter"],
  ["earth", "saturn"],
  ["earth", "mars"],
  ["sun", "jupiter"],
];

/** The Sun has no heliocentric orbit: these metrics do not apply to it. */
const ORBITAL: MetricId[] = ["period", "distance"];

/**
 * Compare two bodies. Ratios are computed by the server from the Redis hash fields (HMGET);
 * the page only presents them. The URL always mirrors the selection (deep links).
 */
export function Compare({ initialA, initialB, initialMetric }: { initialA: BodyId; initialB: BodyId; initialMetric: MetricId }) {
  const { t, fmt, bodies } = useI18n();
  const [a, setA] = useState(initialA);
  const [b, setB] = useState(initialB);
  const [metric, setMetric] = useState<MetricId>(initialMetric);
  const [res, setRes] = useState<CompareRes | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasSun = a === "sun" || b === "sun";
  const m = hasSun && ORBITAL.includes(metric) ? "radius" : metric;

  useEffect(() => {
    window.history.replaceState(null, "", `?a=${a}&b=${b}&metric=${m}`);
    const ctrl = new AbortController();
    fetch(`/api/compare?a=${a}&b=${b}&metric=${m}`, { signal: ctrl.signal })
      .then(async (r) => {
        const json = (await r.json()) as CompareRes;
        if (!r.ok) throw new Error(json.error ?? "internal");
        setRes(json);
        setError(null);
      })
      .catch((e: Error) => e.name !== "AbortError" && setError(e.message in t.errors ? e.message : "network"));
    return () => ctrl.abort();
    // t.errors is only read to validate the code; the request does not depend on the language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a, b, m]);

  const current = res && res.data.a.id === a && res.data.b.id === b && res.data.metric === m ? res : null;
  const ratio = current?.ratio ?? null;
  const A = bodies[a];
  const B = bodies[b];
  const pickA = (v: BodyId) => (v === b ? (setB(a), setA(v)) : setA(v));
  const pickB = (v: BodyId) => (v === a ? (setA(b), setB(v)) : setB(v));
  const bodyOptions = BODIES.map((x) => ({ value: x.id, label: bodies[x.id].name, icon: <BodyThumb body={x} size={20} /> }));

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 lg:pt-12">
      <AstroBanner title={t.compare.title}>{t.compare.intro}</AstroBanner>

      <div className="mt-6 rounded-panel border border-line bg-surface p-4 sm:p-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2 sm:max-w-lg sm:gap-3">
        <SelectField
          label={t.compare.reference}
          value={a}
          onChange={(v) => pickA(v as BodyId)}
          options={bodyOptions}
          leading={<BodyThumb body={BODY_BY_ID[a]} size={20} />}
          className="min-w-0"
        />
        <IconButton
          label={t.compare.swap}
          onClick={() => {
            setA(b);
            setB(a);
          }}
          className="border border-line"
        >
          <ArrowLeftRight size={16} />
        </IconButton>
        <SelectField
          label={t.compare.comparedTo}
          value={b}
          onChange={(v) => pickB(v as BodyId)}
          options={bodyOptions}
          leading={<BodyThumb body={BODY_BY_ID[b]} size={20} />}
          className="min-w-0"
        />
      </div>
        <div role="group" aria-label={t.compare.presets} className="mt-4 flex flex-wrap items-center gap-1">
          <span className="mr-1 text-xs text-muted">{t.compare.presets}</span>
          {PRESETS.map(([pa, pb]) => {
            const on = a === pa && b === pb;
            return (
              <button
                key={pa + pb}
                type="button"
                onClick={() => {
                  setA(pa);
                  setB(pb);
                }}
                aria-pressed={on}
                className={`h-8 rounded-control border px-2.5 text-sm transition-colors ${on ? "border-accent/50 bg-accent-soft text-fg" : "border-transparent text-fg-2 hover:border-line hover:text-fg"}`}
              >
                {bodies[pa].name} / {bodies[pb].name}
              </button>
            );
          })}
        </div>
      </div>

      <p className="mb-3 mt-7 text-sm font-medium text-fg-2">{t.compare.metric}</p>
      <div role="radiogroup" aria-label={t.compare.metric} className="scroll-quiet flex gap-x-6 overflow-x-auto overflow-y-hidden border-b border-line">
        {METRIC_IDS.map((id) => {
          const disabled = hasSun && ORBITAL.includes(id);
          const active = id === m;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              title={disabled ? t.compare.notSun : undefined}
              onClick={() => setMetric(id)}
              className={`-mb-px shrink-0 whitespace-nowrap border-b-2 pb-2.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
                active ? "border-accent text-fg" : "border-transparent text-fg-2 hover:text-fg"
              }`}
            >
              {t.compare.metrics[id].label}
            </button>
          );
        })}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <section aria-label={t.compare.stage} className="relative min-h-[360px] overflow-hidden rounded-panel border border-line bg-space">
          <AstroBackdrop variant="stage" />
          {m === "radius" ? <DiscStage a={a} b={b} /> : <BarStage a={a} b={b} metric={m} res={current} />}
        </section>

        <aside className="flex flex-col gap-5 rounded-panel border border-line bg-surface p-5" aria-live="polite">
          <div>
            <p className="text-sm text-fg-2">
              {t.compare.ratio} · <span className="text-fg">{B.name}</span> ÷ {A.name}
            </p>
            <p className="num mt-1 font-serif text-[3.6rem] leading-none text-accent">{ratio != null ? `${fmt.ratio(ratio)} ×` : "…"}</p>
            {ratio != null && <p className="mt-3 text-pretty leading-relaxed text-fg">{t.compare.sentence(m, A, B, fmt.ratio(ratio))}</p>}
            {ratio != null && m === "radius" && ratio > 1 && <p className="mt-2 text-sm leading-relaxed text-fg-2">{t.compare.volume(A, B, fmt.num(ratio ** 3, 4))}</p>}
            {ratio != null && m === "gravity" && <p className="mt-2 text-sm leading-relaxed text-fg-2">{t.compare.weight(A, B, fmt.num(70 * ratio, 3))}</p>}
            {ratio != null && ratio < 1 && <p className="mt-2 text-sm text-fg-2">{t.compare.inverse(A, B, fmt.ratio(1 / ratio))}</p>}
            {error && (
              <p role="alert" className="mt-3 text-sm text-alert">
                {t.errors[error as keyof Messages["errors"]]}
              </p>
            )}
          </div>

          <div className="border-t border-line pt-4 text-sm">
            <p className="text-fg-2">{t.compare.definition}</p>
            <p className="mt-1 leading-relaxed text-fg">{t.compare.metrics[m].def}</p>
            <p className="mt-2 text-xs leading-relaxed text-muted">{t.compare.sourceNote}</p>
          </div>

          {current && (
            <div className="border-t border-line pt-4">
              <p className="flex items-center gap-1.5 text-sm text-fg-2">
                <Database size={13} aria-hidden />
                {current.source === "redis" ? t.compare.readRedis(fmt.num(current.redisMs, 2)) : t.compare.snapshot}
              </p>
              {current.commands.length > 0 && (
                <ul className="mt-2 space-y-0.5 font-mono text-[11.5px] leading-relaxed text-muted">
                  {current.commands.map((c, i) => (
                    <li key={i} className="truncate" title={c}>
                      {c}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

/** Measures an element so the discs can be drawn at a true common scale. */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** Both bodies at the same scale: the larger one fills the stage, the smaller is a true fraction of it. */
function DiscStage({ a, b }: { a: BodyId; b: BodyId }) {
  const { t, fmt, bodies } = useI18n();
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const ra = BODY_BY_ID[a].radiusKm;
  const rb = BODY_BY_ID[b].radiusKm;
  const big = Math.max(ra, rb);
  // Saturn's rings reach 2.27 radii: leave room for them.
  const ringRoom = a === "saturn" || b === "saturn" ? 2.27 : 1.15;
  const maxD = Math.max(0, Math.min(h * 0.68, (w * 0.82) / (1 + ringRoom)));
  const da = (ra / big) * maxD;
  const db = (rb / big) * maxD;
  const tiny = Math.min(da, db) < 6;
  return (
    <div ref={ref} className="absolute inset-0 z-10 flex flex-col">
      <div className="flex flex-1 items-center justify-center gap-[6%] px-6">
        {[
          { id: a, d: da, r: ra },
          { id: b, d: db, r: rb },
        ].map((x) => (
          <figure key={x.id} className="flex flex-col items-center">
            <div className="relative flex items-center justify-center" style={{ minHeight: maxD }}>
              <BodyThumb body={BODY_BY_ID[x.id]} size={x.d} animated />
              {x.d < 6 && <span aria-hidden className="absolute h-6 w-6 rounded-full border border-dashed border-[#f2b45e]/80" />}
            </div>
            <figcaption className="mt-4 text-center">
              <span className="block font-serif text-lg text-space-fg">{bodies[x.id].name}</span>
              <span className="num block text-sm text-space-fg/65">{fmt.num(x.r, 6)} km</span>
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="border-t border-white/10 px-4 py-2 text-xs text-space-fg/60">
        {t.compare.trueScale}
        {tiny && ` ${t.compare.tiny}`}
      </p>
    </div>
  );
}

function fmtValue(fmt: Formatter, m: MetricId, v: number) {
  switch (m) {
    case "mass":
      return `${fmt.sci(v)} kg`;
    case "gravity":
      return `${fmt.num(v, 4)} m/s²`;
    case "period":
      return fmt.period(v);
    case "distance":
      return `${fmt.num(v / AU_KM, 4)} au · ${fmt.num(v / 1e6, 4)} M km`;
    default:
      return `${fmt.num(v, 6)} km`;
  }
}

/** Linear bars on a shared axis: lengths are directly proportional to the values. */
function BarStage({ a, b, metric, res }: { a: BodyId; b: BodyId; metric: MetricId; res: CompareRes | null }) {
  const { t, fmt, bodies } = useI18n();
  const va = res?.data.a.value ?? null;
  const vb = res?.data.b.value ?? null;
  const max = Math.max(va ?? 0, vb ?? 0) || 1;
  return (
    <div className="relative z-10 flex h-full min-h-[360px] flex-col">
      <div className="flex flex-1 flex-col justify-center gap-8 px-6 py-8">
        {[
          { id: a, v: va },
          { id: b, v: vb },
        ].map((x) => (
          <div key={x.id}>
            <div className="mb-2 flex items-baseline justify-between gap-4">
              <span className="flex items-center gap-2 font-serif text-lg text-space-fg">
                <BodyThumb body={BODY_BY_ID[x.id]} size={20} />
                {bodies[x.id].name}
              </span>
              <span className="num text-sm text-space-fg/70">{x.v != null ? fmtValue(fmt, metric, x.v) : "—"}</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-white/8">
              <div
                className="h-full w-full origin-left rounded-full transition-transform duration-700 ease-out-quart"
                style={{ transform: `scaleX(${x.v != null ? Math.max(x.v / max, 0.004) : 0})`, background: x.id === b ? "#f2b45e" : "#7391cf" }}
              />
            </div>
          </div>
        ))}
      </div>
      <p className="border-t border-white/10 px-4 py-2 text-xs text-space-fg/60">{t.compare.linear}</p>
    </div>
  );
}
