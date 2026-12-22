"use client";
import { ArrowUpRight, ChevronDown, Crosshair, Info, Minus, Plus, Scale, Star, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AU_KM, type BodyId, type PlanetId } from "@/lib/body-ids";
import type { Vec3 } from "@/lib/ephemeris";
import type { BodyProfile } from "@/lib/profile";
import { ephemeris } from "@/lib/client/ephemeris-client";
import { useTime } from "@/lib/client/time-store";
import { useI18n } from "@/components/providers/Preferences";
import { Button, IconButton, btn } from "@/components/ui/controls";

type Props = {
  profile: BodyProfile | null;
  source: "redis" | "snapshot" | null;
  saved: boolean;
  onToggleFavorite: () => void;
  onFocus: () => void;
  onClose: () => void;
  /** Mobile sheet only: show the header alone so the scene and the timeline stay visible. */
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
};

type Row = { key: string; label: string; value: string; definition: string };

const LIGHT_KMS = 299_792.458;

/**
 * Scientific profile. Numbers come from the Redis hash orbita:body:{id} (canonical, language-free);
 * words come from the localization layer. Static properties and values computed for the simulated
 * date are kept in separate, labelled sections.
 */
export function Inspector({ profile, source, saved, onToggleFavorite, onFocus, onClose, collapsed, onToggleCollapsed }: Props) {
  const { t, fmt, bodies } = useI18n();
  if (!profile) {
    return (
      <section className="panel p-5 text-sm text-fg-2" aria-live="polite">
        {t.inspector.loading}
      </section>
    );
  }
  const p = profile;
  const text = bodies[p.id as BodyId];
  const m = t.measures;
  const physical: Row[] = [
    { key: "radius", label: m.radius.label, value: `${fmt.num(p.radiusKm, 6)} km`, definition: m.radius.def },
    { key: "earthRatio", label: m.earthRatio.label, value: `${fmt.num(p.radiusKm / 6371, 4)} ${t.inspector.earthRadii}`, definition: m.earthRatio.def },
    { key: "mass", label: m.mass.label, value: `${fmt.sci(p.massKg)} kg`, definition: m.mass.def },
    { key: "density", label: m.density.label, value: `${fmt.num(p.densityKgM3, 4)} kg/m³`, definition: m.density.def },
    { key: "gravity", label: m.gravity.label, value: `${fmt.num(p.gravityMs2, 4)} m/s²`, definition: m.gravity.def(text.gravityNote) },
    { key: "escape", label: m.escape.label, value: `${fmt.num(p.escapeVelocityKms, 4)} km/s`, definition: m.escape.def },
    { key: "temp", label: m.temperature.label, value: `${fmt.num(p.meanTemperatureC, 4)} °C`, definition: m.temperature.def(text.temperatureNote) },
    ...(p.moons != null ? [{ key: "moons", label: m.moons.label, value: String(p.moons), definition: m.moons.def(fmt.day(p.sourceUpdated)) }] : []),
  ];
  const orbit: Row[] = [
    ...(p.semimajorAxisKm
      ? [{ key: "a", label: m.semimajor.label, value: `${fmt.num(p.semimajorAxisKm / AU_KM, 4)} au`, definition: m.semimajor.def(fmt.num(p.semimajorAxisKm / 1e6, 5)) }]
      : []),
    ...(p.orbitalPeriodDays ? [{ key: "period", label: m.period.label, value: fmt.period(p.orbitalPeriodDays), definition: m.period.def }] : []),
    ...(p.eccentricity != null ? [{ key: "e", label: m.eccentricity.label, value: fmt.num(p.eccentricity, 4), definition: m.eccentricity.def }] : []),
    ...(p.inclinationDeg != null ? [{ key: "i", label: m.inclination.label, value: `${fmt.num(p.inclinationDeg, 4)}°`, definition: m.inclination.def }] : []),
    {
      key: "rotation",
      label: m.rotation.label,
      value: fmt.duration(p.rotationHours) + (p.rotationHours < 0 ? ` (${t.inspector.retrograde})` : ""),
      definition: m.rotation.def(text.rotationNote),
    },
    ...(p.obliquityDeg != null ? [{ key: "obliquity", label: m.obliquity.label, value: `${fmt.num(p.obliquityDeg, 4)}°`, definition: m.obliquity.def }] : []),
  ];
  const key: { label: string; value: string; sub?: string }[] = [
    { label: m.radius.label, value: `${fmt.num(p.radiusKm, 5)} km`, sub: `${fmt.num(p.radiusKm / 6371, 4)} ${t.inspector.earthRadii}` },
    { label: m.gravity.label, value: `${fmt.num(p.gravityMs2, 3)} m/s²` },
    { label: m.mass.label, value: `${fmt.sci(p.massKg, 3)} kg` },
    p.orbitalPeriodDays
      ? { label: m.period.label, value: fmt.period(p.orbitalPeriodDays) }
      : { label: m.rotation.label, value: fmt.duration(p.rotationHours) },
  ];

  return (
    <section aria-labelledby="inspector-title" aria-label={t.inspector.region} className="panel flex max-h-full min-h-0 flex-col">
      <header className="flex items-start gap-2 px-5 pb-3 pt-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-fg-2">{text.classification}</p>
          <h2 id="inspector-title" className="font-serif text-4xl leading-[1.05] text-fg">
            {text.name}
          </h2>
        </div>
        {onToggleCollapsed && (
          <IconButton label={collapsed ? t.inspector.expand : t.inspector.collapse} onClick={onToggleCollapsed} size={32} className="lg:hidden">
            {collapsed ? <Plus size={16} /> : <Minus size={16} />}
          </IconButton>
        )}
        <IconButton label={t.inspector.close} onClick={onClose} size={32}>
          <X size={16} />
        </IconButton>
      </header>

      <div className={`scroll-quiet min-h-0 flex-1 overflow-y-auto px-5 pb-5 ${collapsed ? "max-lg:hidden" : ""}`}>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon={<Crosshair size={14} />} onClick={onFocus}>
            {t.inspector.focus}
          </Button>
          <Button
            size="sm"
            onClick={onToggleFavorite}
            aria-pressed={saved}
            icon={<Star size={14} className={saved ? "fill-accent text-accent" : ""} />}
            className={saved ? "border-accent/40 text-fg" : ""}
          >
            {saved ? t.inspector.saved : t.inspector.save}
          </Button>
          {p.id !== "earth" && (
            <Link href={`/compare?a=earth&b=${p.id}&metric=radius`} className={btn("secondary", "sm")}>
              <Scale size={14} aria-hidden />
              {t.inspector.compareEarth}
            </Link>
          )}
        </div>

        <p className="mt-4 max-w-[60ch] text-pretty font-serif text-base leading-relaxed text-fg/90">{text.description}</p>

        <h3 className="sr-only">{t.inspector.keyFigures}</h3>
        <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-control border border-line bg-line">
          {key.map((k) => (
            <div key={k.label} className="bg-surface px-3 py-2.5">
              <dt className="text-xs text-fg-2">{k.label}</dt>
              <dd className="num mt-0.5 text-base text-fg">{k.value}</dd>
              {k.sub && <dd className="num text-xs text-muted">{k.sub}</dd>}
            </div>
          ))}
        </dl>

        {p.id !== "sun" && <LivePosition id={p.id as PlanetId} />}

        <Section title={t.inspector.physical} rows={physical} defaultOpen={false} />
        <Section title={t.inspector.orbit} rows={orbit} defaultOpen={false} />

        <details className="group mt-1 border-b border-line">
          <summary className="flex cursor-pointer list-none items-center justify-between py-3 text-sm font-medium text-fg">
            {t.inspector.atmosphere}
            <ChevronDown size={15} aria-hidden className="text-muted transition-transform group-open:rotate-180" />
          </summary>
          <p className="pb-3 text-sm leading-relaxed text-fg-2">{text.atmosphere}</p>
        </details>

        <div className="mt-4 space-y-1.5 text-xs leading-relaxed text-fg-2">
          <p className="font-medium text-fg">{t.inspector.sources}</p>
          <p>
            <a href={p.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline decoration-line-strong underline-offset-2 hover:text-fg">
              {t.inspector.sourceLine(text.name)}
              <ArrowUpRight size={11} aria-hidden />
            </a>{" "}
            · {t.inspector.updated(fmt.day(p.sourceUpdated))}
          </p>
          <p>
            {source === "snapshot" ? (
              <span className="text-alert">{t.inspector.snapshotLine}</span>
            ) : (
              <>
                {t.inspector.redisLine} <code className="font-mono text-fg">orbita:body:{p.id}</code>
              </>
            )}
          </p>
          <p className="text-muted">{t.inspector.textNote}</p>
        </div>
      </div>
    </section>
  );
}

function Section({ title, rows, defaultOpen }: { title: string; rows: Row[]; defaultOpen: boolean }) {
  return (
    <details className="group mt-4 border-b border-line first-of-type:mt-4" open={defaultOpen}>
      <summary className="flex cursor-pointer list-none items-center justify-between border-t border-line py-3 text-sm font-medium text-fg">
        {title}
        <ChevronDown size={15} aria-hidden className="text-muted transition-transform group-open:rotate-180" />
      </summary>
      <dl className="pb-2">
        {rows.map((r) => (
          <MeasureRow key={r.key} row={r} />
        ))}
      </dl>
    </details>
  );
}

/** A measurement with its definition one click away (keyboard: Enter / Space on the info button). */
function MeasureRow({ row }: { row: Row }) {
  const [open, setOpen] = useState(false);
  const { t } = useI18n();
  return (
    <div className="border-t border-line/60 first:border-t-0">
      <div className="flex items-center gap-2 py-1.5">
        <dt className="flex min-w-0 flex-1 items-center gap-1 text-sm text-fg-2">
          {row.label}
          <button
            type="button"
            aria-expanded={open}
            aria-label={t.inspector.about(row.label)}
            onClick={() => setOpen((o) => !o)}
            className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${open ? "text-accent" : "text-muted hover:text-fg"}`}
          >
            <Info size={13} aria-hidden />
          </button>
        </dt>
        <dd className="num text-right text-sm text-fg">{row.value}</dd>
      </div>
      {open && <p className="pb-2 pr-2 text-xs leading-relaxed text-fg-2">{row.definition}</p>}
    </div>
  );
}

const pos: Vec3 = [0, 0, 0];
const earth: Vec3 = [0, 0, 0];

/** Values computed for the simulated date from the interpolated JPL vectors (au). */
function LivePosition({ id }: { id: PlanetId }) {
  const { t, fmt } = useI18n();
  // Re-render once per simulated hour at most: enough for 4 significant figures, cheap during playback.
  const hour = useTime((s) => Math.floor(s.t / 3_600_000));
  const tMs = hour * 3_600_000;
  const p = ephemeris.position(id, tMs, pos);
  const e = id === "earth" ? null : ephemeris.position("earth", tMs, earth);
  if (!p) return null;
  const rSun = Math.hypot(...p);
  const rEarth = e ? Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]) : null;
  const lightMin = (au: number) => fmt.minutes((au * AU_KM) / LIGHT_KMS / 60);
  return (
    <section aria-labelledby="live-title" className="mt-4 rounded-control border border-dashed border-line-strong px-3 py-2.5">
      <h3 id="live-title" className="text-xs font-medium text-fg-2">
        {t.inspector.position}
      </h3>
      <dl className="mt-1.5 grid grid-cols-2 gap-3">
        <div>
          <dt className="text-xs text-fg-2">{t.inspector.distSun}</dt>
          <dd className="num text-base text-fg">{fmt.num(rSun, 4)} au</dd>
          <dd className="num text-xs text-muted">{fmt.num((rSun * AU_KM) / 1e6, 4)} M km</dd>
        </div>
        {rEarth != null ? (
          <div>
            <dt className="text-xs text-fg-2">{t.inspector.distEarth}</dt>
            <dd className="num text-base text-fg">{fmt.num(rEarth, 4)} au</dd>
            <dd className="num text-xs text-muted">{t.inspector.lightTime(lightMin(rEarth))}</dd>
          </div>
        ) : (
          <div>
            <dt className="text-xs text-fg-2">{t.inspector.sunlight}</dt>
            <dd className="num text-base text-fg">{lightMin(rSun)}</dd>
            <dd className="text-xs text-muted">{t.inspector.sunlightSub}</dd>
          </div>
        )}
      </dl>
      <p className="mt-2 text-xs leading-relaxed text-muted">{t.inspector.positionNote(`${fmt.date(tMs)}, ${fmt.time(tMs)}`)}</p>
    </section>
  );
}
