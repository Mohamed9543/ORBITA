"use client";
import { ArrowLeftRight, Database } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { AU_KM, BODIES, BODY_BY_ID, type BodyId } from "@/lib/bodies";
import { de, subject } from "@/lib/french";
import { fmtNumber, fmtPeriod, fmtRatio, fmtSci } from "@/lib/format";
import { METRIC_IDS, METRICS, type MetricId } from "@/lib/metrics";
import { BodyThumb } from "@/components/ui/BodyThumb";

type Side = { id: BodyId; name: string; value: number | null };
type CompareRes = { data: { metric: MetricId; unit: string; a: Side; b: Side }; ratio?: number; source: "redis" | "snapshot"; redisMs: number; commands: string[]; message?: string };

const PRESETS: [BodyId, BodyId][] = [
  ["earth", "jupiter"],
  ["earth", "saturn"],
  ["earth", "mars"],
  ["sun", "jupiter"],
];

/** Sun has no heliocentric orbit: these metrics do not apply to it. */
const ORBITAL: MetricId[] = ["period", "distance"];

export function Compare({ initialA, initialB, initialMetric }: { initialA: BodyId; initialB: BodyId; initialMetric: MetricId }) {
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
        if (!r.ok) throw new Error(json.message ?? "Comparaison impossible.");
        setRes(json);
        setError(null);
      })
      .catch((e: Error) => e.name !== "AbortError" && setError(e.message));
    return () => ctrl.abort();
  }, [a, b, m]);

  const current = res && res.data.a.id === a && res.data.b.id === b && res.data.metric === m ? res : null;
  const ratio = current?.ratio ?? null;

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 lg:pt-12">
      <div className="max-w-2xl">
        <h1 className="font-serif text-3xl leading-tight text-star sm:text-4xl">Comparer deux corps</h1>
        <p className="mt-2 text-haze">
          Choisissez une référence et une mesure. Les tailles sont dessinées à la même échelle ; le rapport est calculé à partir des valeurs NASA stockées dans Redis.
        </p>
      </div>

      <div className="mt-8 flex flex-wrap items-end gap-3">
        <BodySelect label="Référence" value={a} onChange={(v) => (v === b ? (setB(a), setA(v)) : setA(v))} />
        <button
          type="button"
          onClick={() => {
            setA(b);
            setB(a);
          }}
          aria-label="Inverser les deux corps"
          title="Inverser"
          className="flex h-10 w-10 items-center justify-center rounded-control border border-rule text-haze transition-colors hover:border-rule-strong hover:text-star"
        >
          <ArrowLeftRight size={16} />
        </button>
        <BodySelect label="Comparé à" value={b} onChange={(v) => (v === a ? (setA(b), setB(v)) : setB(v))} />
        <div className="flex flex-wrap gap-1 sm:ml-auto" aria-label="Exemples">
          {PRESETS.map(([pa, pb]) => (
            <button
              key={pa + pb}
              type="button"
              onClick={() => {
                setA(pa);
                setB(pb);
              }}
              aria-pressed={a === pa && b === pb}
              className={`h-8 rounded-control px-2.5 text-sm transition-colors ${a === pa && b === pb ? "bg-dome-2 text-star" : "text-haze hover:text-star"}`}
            >
              {BODY_BY_ID[pa].name} / {BODY_BY_ID[pb].name}
            </button>
          ))}
        </div>
      </div>

      <div role="radiogroup" aria-label="Mesure comparée" className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-b border-rule">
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
              title={disabled ? "Ne s'applique pas au Soleil" : undefined}
              onClick={() => setMetric(id)}
              className={`-mb-px border-b-2 pb-2.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
                active ? "border-veille text-star" : "border-transparent text-haze hover:text-star"
              }`}
            >
              {METRICS[id].label}
            </button>
          );
        })}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <section aria-label="Représentation à l'échelle" className="panel relative min-h-[340px] overflow-hidden">
          {m === "radius" ? <DiscStage a={a} b={b} /> : <BarStage a={a} b={b} metric={m} res={current} />}
        </section>

        <aside className="flex flex-col gap-5" aria-live="polite">
          <div>
            <p className="text-sm text-haze">Rapport</p>
            <p className="num font-serif text-[3.4rem] leading-none text-veille">{ratio != null ? `${fmtRatio(ratio)} ×` : "…"}</p>
            {ratio != null && <p className="mt-3 leading-relaxed text-star">{sentence(m, a, b, ratio)}</p>}
            {ratio != null && m === "radius" && ratio > 1 && (
              <p className="mt-2 text-sm leading-relaxed text-haze">
                En volume, {subject(b)} pourrait contenir environ <span className="num text-star">{fmtNumber(ratio ** 3, 4)}</span> fois {subject(a)}.
              </p>
            )}
            {ratio != null && m === "gravity" && (
              <p className="mt-2 text-sm leading-relaxed text-haze">
                Une personne de 70 kg y pèserait autant que <span className="num text-star">{fmtNumber(70 * ratio, 3)} kg</span> sur {subject(a)}.
              </p>
            )}
            {ratio != null && ratio < 1 && (
              <p className="mt-2 text-sm text-haze">
                Inversement : {subject(a)} vaut <span className="num text-star">{fmtRatio(1 / ratio)} ×</span> {subject(b)}.
              </p>
            )}
            {error && (
              <p role="alert" className="mt-3 text-sm text-alert">
                {error}
              </p>
            )}
          </div>

          <div className="border-t border-rule pt-4 text-sm">
            <p className="text-haze">Définition</p>
            <p className="mt-1 leading-relaxed text-star">{METRICS[m].definition}</p>
            <p className="mt-2 text-xs text-dim">Source : fiches planétaires NASA NSSDCA. Rapport = valeur comparée ÷ valeur de référence.</p>
          </div>

          {current && (
            <div className="border-t border-rule pt-4">
              <p className="flex items-center gap-1.5 text-sm text-haze">
                <Database size={13} aria-hidden />
                {current.source === "redis" ? `Lu dans Redis en ${fmtNumber(current.redisMs, 2)} ms` : "Redis indisponible : valeurs de la copie locale"}
              </p>
              {current.commands.length > 0 && (
                <ul className="mt-2 space-y-0.5 font-mono text-[11.5px] leading-relaxed text-dim">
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

function sentence(m: MetricId, a: BodyId, b: BodyId, r: number) {
  const n = fmtRatio(r);
  switch (m) {
    case "radius":
      return `Le rayon ${de(b)} vaut ${n} fois celui ${de(a)}.`;
    case "mass":
      return `La masse ${de(b)} vaut ${n} fois celle ${de(a)}.`;
    case "gravity":
      return `La gravité de surface ${de(b)} vaut ${n} fois celle ${de(a)}.`;
    case "period":
      return `Une année ${de(b)} dure ${n} fois celle ${de(a)}.`;
    case "distance":
      return `La distance moyenne ${de(b)} au Soleil vaut ${n} fois celle ${de(a)}.`;
  }
}

function BodySelect({ label, value, onChange }: { label: string; value: BodyId; onChange: (v: BodyId) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-xs text-haze">
        {label}
      </label>
      <div className="mt-1 flex h-10 items-center gap-2 rounded-control border border-rule bg-dome-2 pl-2 pr-1 focus-within:border-rule-strong">
        <BodyThumb body={BODY_BY_ID[value]} size={22} />
        <select id={id} value={value} onChange={(e) => onChange(e.target.value as BodyId)} className="h-full bg-transparent pr-2 font-serif text-base text-star focus:outline-none">
          {BODIES.map((x) => (
            <option key={x.id} value={x.id} className="bg-dome font-sans">
              {x.name}
            </option>
          ))}
        </select>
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
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const ra = BODY_BY_ID[a].radiusKm;
  const rb = BODY_BY_ID[b].radiusKm;
  const big = Math.max(ra, rb);
  // Saturn's rings reach 2.27 radii: leave room for them.
  const ringRoom = a === "saturn" || b === "saturn" ? 2.27 : 1.15;
  const maxD = Math.max(0, Math.min(h * 0.72, (w * 0.82) / (1 + ringRoom)));
  const da = (ra / big) * maxD;
  const db = (rb / big) * maxD;
  const tiny = Math.min(da, db) < 6;
  return (
    <div ref={ref} className="absolute inset-0 flex flex-col">
      <div className="flex flex-1 items-center justify-center gap-[6%] px-6">
        {[
          { id: a, d: da, r: ra },
          { id: b, d: db, r: rb },
        ].map((x) => (
          <figure key={x.id} className="flex flex-col items-center">
            <div className="relative flex items-center justify-center" style={{ minHeight: maxD }}>
              <BodyThumb body={BODY_BY_ID[x.id]} size={x.d} animated />
              {x.d < 6 && <span aria-hidden className="absolute h-6 w-6 rounded-full border border-dashed border-veille/70" />}
            </div>
            <figcaption className="mt-4 text-center">
              <span className="block font-serif text-lg text-star">{BODY_BY_ID[x.id].name}</span>
              <span className="num block text-sm text-haze">{fmtNumber(x.r, 6)} km</span>
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="border-t border-rule/70 px-4 py-2 text-xs text-dim">
        Échelle réelle : les deux disques partagent la même échelle.
        {tiny && " Le plus petit fait moins de 6 pixels ; il est repéré par un cercle pointillé, sans être agrandi."}
      </p>
    </div>
  );
}

function fmtValue(m: MetricId, v: number) {
  switch (m) {
    case "mass":
      return `${fmtSci(v)} kg`;
    case "gravity":
      return `${fmtNumber(v, 4)} m/s²`;
    case "period":
      return fmtPeriod(v);
    case "distance":
      return `${fmtNumber(v / AU_KM, 4)} au · ${fmtNumber(v / 1e6, 4)} M km`;
    default:
      return `${fmtNumber(v, 6)} km`;
  }
}

/** Linear bars on a shared axis: lengths are directly proportional to the values. */
function BarStage({ a, b, metric, res }: { a: BodyId; b: BodyId; metric: MetricId; res: CompareRes | null }) {
  const va = res?.data.a.value ?? null;
  const vb = res?.data.b.value ?? null;
  const max = Math.max(va ?? 0, vb ?? 0) || 1;
  return (
    <div className="flex h-full min-h-[340px] flex-col">
      <div className="flex flex-1 flex-col justify-center gap-8 px-6 py-8">
        {[
          { id: a, v: va },
          { id: b, v: vb },
        ].map((x) => (
          <div key={x.id}>
            <div className="mb-2 flex items-baseline justify-between gap-4">
              <span className="flex items-center gap-2 font-serif text-lg text-star">
                <BodyThumb body={BODY_BY_ID[x.id]} size={20} />
                {BODY_BY_ID[x.id].name}
              </span>
              <span className="num text-sm text-haze">{x.v != null ? fmtValue(metric, x.v) : "—"}</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-dome-2">
              <div
                className="h-full w-full origin-left rounded-full transition-transform duration-700 ease-out-quart"
                style={{ transform: `scaleX(${x.v != null ? Math.max(x.v / max, 0.004) : 0})`, background: x.id === b ? "var(--color-veille)" : "var(--color-orbit)" }}
              />
            </div>
          </div>
        ))}
      </div>
      <p className="border-t border-rule/70 px-4 py-2 text-xs text-dim">Échelle linéaire : la longueur des barres est proportionnelle aux valeurs.</p>
    </div>
  );
}
