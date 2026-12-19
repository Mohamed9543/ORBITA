"use client";
import dynamic from "next/dynamic";
import { Compass, List, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { BodyId } from "@/lib/bodies";
import { useEphemerisStatus, useFavorites, useProfiles } from "@/lib/client/hooks";
import { timeStore } from "@/lib/client/time-store";
import { Header } from "@/components/ui/Header";
import { Explorer } from "./Explorer";
import { Inspector } from "./Inspector";
import { OrbitMap2D } from "./OrbitMap2D";
import { TimeBar } from "./TimeBar";

const SolarScene = dynamic(() => import("@/components/scene/SolarScene"), {
  ssr: false,
  loading: () => <p className="absolute inset-0 grid place-items-center text-sm text-haze">Préparation de la scène 3D…</p>,
});

export default function Observatory() {
  const [selected, setSelected] = useState<BodyId | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [explorerOpen, setExplorerOpen] = useState(() => window.innerWidth >= 1024); // client-only component
  const [reducedMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  // WebGL fallback: also forced with ?vue=2d to check it.
  const [webgl] = useState(() => {
    if (new URLSearchParams(window.location.search).get("vue") === "2d") return false;
    try {
      const c = document.createElement("canvas");
      return !!(c.getContext("webgl2") ?? c.getContext("webgl"));
    } catch {
      return false;
    }
  });
  const { res: profiles } = useProfiles();
  const fav = useFavorites();
  const status = useEphemerisStatus();

  useEffect(() => {
    timeStore.setTime(timeStore.get().t); // loads the first ephemeris window
  }, []);

  const profile = useMemo(() => profiles?.data.find((p) => p.id === selected) ?? null, [profiles, selected]);
  const select = (id: BodyId) => {
    setSelected(id);
    // Below 1440 px the explorer and the profile would squeeze the scene: keep only the profile.
    if (window.innerWidth < 1440) setExplorerOpen(false);
  };

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden">
      <Header />
      <main className="relative min-h-0 flex-1">
        <div className="absolute inset-0">
          {webgl ? (
            <SolarScene selected={selected} onSelect={select} resetSignal={resetSignal} reducedMotion={reducedMotion} />
          ) : (
            <OrbitMap2D selected={selected} onSelect={select} />
          )}
        </div>


        <div className="pointer-events-none absolute inset-x-3 bottom-3 top-3 z-10 flex gap-3">
          <div className={`pointer-events-auto w-[280px] max-w-[85vw] min-h-0 ${explorerOpen ? "flex" : "hidden"} flex-col max-lg:absolute max-lg:inset-y-0 max-lg:left-0 relative z-20`}>
            <Explorer
              selected={selected}
              onSelect={select}
              favorites={fav.ids}
              onToggleFavorite={fav.toggle}
              favoritesUnavailable={fav.unavailable}
              onClose={() => setExplorerOpen(false)}
            />
          </div>

          <div className="flex min-w-0 flex-1 flex-col justify-between">
            <div className="pointer-events-auto flex gap-2 self-start">
              {!explorerOpen && (
                <SceneButton onClick={() => setExplorerOpen(true)} label="Ouvrir l'explorateur">
                  <List size={16} />
                </SceneButton>
              )}
              <SceneButton
                onClick={() => {
                  setSelected(null);
                  setResetSignal((n) => n + 1);
                }}
                label="Vue d'ensemble"
              >
                <RotateCcw size={16} />
              </SceneButton>
              {status.redis === "down" && (
                <p role="status" className="flex items-center rounded-control border border-alert/40 bg-sky/90 px-3 text-xs text-alert">
                  Redis indisponible : instantané JPL local
                </p>
              )}
            </div>
            <div className="pointer-events-auto">
              <p className="mb-2 flex items-start gap-1.5 text-xs leading-relaxed text-dim">
                <Compass size={12} aria-hidden className="mt-[3px] shrink-0" />
                <span>
                Positions NASA/JPL Horizons interpolées ({status.source === "redis" ? "Redis" : status.source === "snapshot" ? "instantané local" : "…"}). Distances compressées (racine carrée), tailles agrandies{!webgl && " · WebGL indisponible : vue 2D"}. Textures{" "}
                <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noreferrer" className="underline decoration-rule-strong underline-offset-2 hover:text-haze">
                  Solar System Scope
                </a>
                , CC BY 4.0
                </span>
              </p>
              <TimeBar />
            </div>
          </div>

          {selected && (
            <div className="pointer-events-auto w-[340px] max-w-[90vw] min-h-0 flex-col max-lg:absolute max-lg:inset-x-0 max-lg:bottom-0 max-lg:max-h-[60%] max-lg:w-auto lg:flex">
              <Inspector
                profile={profile}
                source={profiles?.source ?? null}
                saved={fav.ids.includes(selected)}
                onToggleFavorite={() => fav.toggle(selected)}
                onFocus={() => setResetSignal((n) => n + 1)}
                onClose={() => setSelected(null)}
              />
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function SceneButton({ onClick, label, children }: { onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="panel flex h-9 items-center gap-2 px-3 text-sm text-haze hover:text-star">
      <span aria-hidden>{children}</span>
      {label}
    </button>
  );
}
