"use client";
import { ArrowUpRight, ChevronDown, Crosshair, Scale, Star, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AU_KM, BODY_BY_ID, type BodyId, type PlanetId } from "@/lib/bodies";
import type { Vec3 } from "@/lib/ephemeris";
import { fmtDuration, fmtNumber, fmtPeriod, fmtSci } from "@/lib/format";
import type { BodyProfile } from "@/lib/profile";
import { ephemeris } from "@/lib/client/ephemeris-client";
import { useTime } from "@/lib/client/time-store";

type Props = {
  profile: BodyProfile | null;
  source: "redis" | "snapshot" | null;
  saved: boolean;
  onToggleFavorite: () => void;
  onFocus: () => void;
  onClose: () => void;
};

type Row = { key: string; label: string; value: string; definition: string };

/** Scientific Profile of the selected body. Values come from the Redis hash orbita:body:{id}. */
export function Inspector({ profile, source, saved, onToggleFavorite, onFocus, onClose }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  if (!profile) {
    return (
      <section className="panel p-5 text-sm text-haze" aria-live="polite">
        Chargement du profil scientifique…
      </section>
    );
  }
  const p = profile;
  const rows: Row[] = [
    { key: "radius", label: "Rayon moyen", value: `${fmtNumber(p.radiusKm, 6)} km`, definition: "Rayon moyen volumétrique : rayon d'une sphère de même volume." },
    { key: "earthRadius", label: "Rapport à la Terre", value: `${fmtNumber(p.radiusKm / 6371, 4)} × rayon terrestre`, definition: "Rayon moyen divisé par celui de la Terre (6 371 km)." },
    { key: "mass", label: "Masse", value: `${fmtSci(p.massKg)} kg`, definition: "Masse totale du corps." },
    {
      key: "gravity",
      label: "Gravité de surface",
      value: `${fmtNumber(p.gravityMs2, 4)} m/s²`,
      definition: `Accélération de la pesanteur moyenne${p.gravityNote ? `, ${p.gravityNote}` : ""}. Terre : 9,82 m/s².`,
    },
    ...(p.semimajorAxisKm
      ? [{ key: "a", label: "Demi-grand axe", value: `${fmtNumber(p.semimajorAxisKm / AU_KM, 4)} au`, definition: `Distance moyenne au Soleil : ${fmtNumber(p.semimajorAxisKm / 1e6, 5)} millions de km. 1 au = 149 597 870,7 km.` }]
      : []),
    ...(p.orbitalPeriodDays
      ? [{ key: "period", label: "Période orbitale", value: fmtPeriod(p.orbitalPeriodDays), definition: "Période sidérale : une révolution complète autour du Soleil, mesurée par rapport aux étoiles." }]
      : []),
    {
      key: "rotation",
      label: "Rotation sidérale",
      value: fmtDuration(p.rotationHours) + (p.rotationHours < 0 ? " (rétrograde)" : ""),
      definition: `Durée d'un tour complet par rapport aux étoiles${p.rotationNote ? ` ; ${p.rotationNote}` : ""}.`,
    },
    ...(p.obliquityDeg != null
      ? [{ key: "obliquity", label: "Inclinaison de l'axe", value: `${fmtNumber(p.obliquityDeg, 4)}°`, definition: "Obliquité : angle entre l'axe de rotation et la perpendiculaire au plan de l'orbite." }]
      : []),
    { key: "temp", label: "Température", value: `${fmtNumber(p.meanTemperatureC, 4)} °C`, definition: p.temperatureNote },
    ...(p.moons != null ? [{ key: "moons", label: "Satellites connus", value: String(p.moons), definition: `Nombre de satellites naturels recensés par la fiche NASA (mise à jour du ${p.sourceUpdated}).` }] : []),
  ];

  return (
    <section aria-labelledby="inspector-title" className="panel flex max-h-full min-h-0 flex-col">
      <header className="flex items-start gap-3 px-5 pb-3 pt-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-haze">{p.classification}</p>
          <h2 id="inspector-title" className="font-serif text-4xl leading-none text-star">
            {p.name}
          </h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Fermer le profil" className="rounded-full p-1.5 text-haze hover:text-star">
          <X size={16} />
        </button>
      </header>

      <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-5 pb-4">
        <p className="max-w-[60ch] font-serif text-base leading-relaxed text-star/85">{p.description}</p>

        {p.id !== "sun" && <LiveDistances id={p.id as PlanetId} />}

        <dl className="mt-4 divide-y divide-rule/70 border-y border-rule/70">
          {rows.map((r) => (
            <div key={r.key}>
              <dt className="sr-only">{r.label}</dt>
              <dd>
                <button
                  type="button"
                  aria-expanded={open === r.key}
                  onClick={() => setOpen(open === r.key ? null : r.key)}
                  className="group flex w-full items-baseline justify-between gap-3 py-2 text-left"
                >
                  <span className="text-sm text-haze group-hover:text-star">{r.label}</span>
                  <span className="num flex items-baseline gap-1.5 text-right text-sm text-star">
                    {r.value}
                    <ChevronDown size={12} aria-hidden className={`shrink-0 text-dim transition-transform ${open === r.key ? "rotate-180" : ""}`} />
                  </span>
                </button>
                {open === r.key && <p className="pb-2.5 text-xs leading-relaxed text-haze">{r.definition}</p>}
              </dd>
            </div>
          ))}
        </dl>

        <div className="mt-4">
          <h3 className="text-xs text-haze">Atmosphère</h3>
          <p className="mt-1 text-sm leading-relaxed text-star">{p.atmosphere}</p>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <ActionButton onClick={onFocus} icon={<Crosshair size={14} />}>
            Centrer la vue
          </ActionButton>
          <ActionButton onClick={onToggleFavorite} icon={<Star size={14} className={saved ? "fill-veille text-veille" : ""} />} pressed={saved}>
            {saved ? "Enregistré" : "Enregistrer"}
          </ActionButton>
          {p.id !== "earth" && (
            <Link
              href={`/comparer?a=earth&b=${p.id}&metric=radius`}
              className="flex h-9 items-center gap-1.5 rounded-control border border-rule px-3 text-sm text-haze transition-colors hover:border-rule-strong hover:text-star"
            >
              <Scale size={14} aria-hidden />
              Comparer avec la Terre
            </Link>
          )}
        </div>

        <p className="mt-5 text-xs leading-relaxed text-dim">
          Source : NASA NSSDCA,{" "}
          <a href={p.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-haze underline decoration-rule-strong underline-offset-2 hover:text-star">
            fiche {BODY_BY_ID[p.id as BodyId].name}
            <ArrowUpRight size={11} aria-hidden />
          </a>{" "}
          (mise à jour le {p.sourceUpdated}). Profil lu dans Redis{source === "snapshot" ? " — indisponible, copie locale affichée" : ""} : <code className="text-haze">orbita:body:{p.id}</code>.
        </p>
      </div>
    </section>
  );
}

const pos: Vec3 = [0, 0, 0];
const earth: Vec3 = [0, 0, 0];

/** Distances at the simulated date, from the interpolated JPL vectors (au). */
function LiveDistances({ id }: { id: PlanetId }) {
  const t = useTime((s) => s.t);
  const p = ephemeris.position(id, t, pos);
  const e = id === "earth" ? null : ephemeris.position("earth", t, earth);
  if (!p) return null;
  const rSun = Math.hypot(...p);
  const rEarth = e ? Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]) : null;
  return (
    <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-control border border-rule bg-rule">
      <Stat label="Distance au Soleil" value={`${fmtNumber(rSun, 4)} au`} sub={`${fmtNumber((rSun * AU_KM) / 1e6, 4)} M km`} />
      {rEarth != null ? (
        <Stat label="Distance à la Terre" value={`${fmtNumber(rEarth, 4)} au`} sub={`lumière : ${fmtNumber((rEarth * AU_KM) / 299_792.458 / 60, 3)} min`} />
      ) : (
        <Stat label="Lumière du Soleil" value={`${fmtNumber((rSun * AU_KM) / 299_792.458 / 60, 3)} min`} sub="temps de trajet" />
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="bg-dome px-3 py-2.5">
      <p className="text-xs text-haze">{label}</p>
      <p className="num mt-0.5 text-lg text-star">{value}</p>
      <p className="num text-xs text-dim">{sub}</p>
    </div>
  );
}

function ActionButton({ onClick, icon, children, pressed }: { onClick: () => void; icon: React.ReactNode; children: React.ReactNode; pressed?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className="flex h-9 items-center gap-1.5 rounded-control border border-rule px-3 text-sm text-haze transition-colors hover:border-rule-strong hover:text-star"
    >
      <span aria-hidden>{icon}</span>
      {children}
    </button>
  );
}
