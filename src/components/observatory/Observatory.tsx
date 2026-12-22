"use client";
import dynamic from "next/dynamic";
import { Compass, List, Minus, Plus, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { BodyId } from "@/lib/bodies";
import { useEphemerisStatus, useFavorites } from "@/lib/client/hooks";
import { useRecentBodies } from "@/lib/client/use-recent-bodies";
import { useRedisData } from "@/components/providers/RedisData";
import { timeStore } from "@/lib/client/time-store";
import { useI18n } from "@/components/providers/Preferences";
import { Header } from "@/components/ui/Header";
import { sceneApi, type Insets } from "@/components/scene/scene-state";
import { Explorer } from "./Explorer";
import { Inspector } from "./Inspector";
import { OrbitMap2D } from "./OrbitMap2D";
import { TimeBar } from "./TimeBar";

const SolarScene = dynamic(() => import("@/components/scene/SolarScene"), { ssr: false, loading: () => <ScenePreparing /> });

function ScenePreparing() {
  const { t } = useI18n();
  return <p className="absolute inset-0 grid place-items-center text-sm text-space-fg/70">{t.scene.preparing}</p>;
}

const DESKTOP = 1024;
const isDesktop = () => window.innerWidth >= DESKTOP;

export default function Observatory() {
  const { t } = useI18n();
  const [selected, setSelected] = useState<BodyId | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [explorerOpen, setExplorerOpen] = useState(isDesktop); // client-only component
  const [sheetCollapsed, setSheetCollapsed] = useState(false);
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
  const { profiles, bodiesById } = useRedisData();
  const fav = useFavorites();
  const recent = useRecentBodies();
  const recordRecent = recent.record;
  const status = useEphemerisStatus();
  const openButton = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    timeStore.setTime(timeStore.get().t); // loads the first ephemeris window
  }, []);

  const { mainRef, stageRef, value: stageInsets } = useStageInsets();
  const profile = useMemo(() => profiles.find((p) => p.id === selected) ?? null, [profiles, selected]);

  const select = useCallback((id: BodyId) => {
    setSelected(id);
    recordRecent(id);
    setSheetCollapsed(false);
    // On small screens the explorer is a drawer: close it so the planet and its profile are visible.
    if (!isDesktop()) setExplorerOpen(false);
  }, [recordRecent]);

  const closeExplorer = useCallback(() => {
    setExplorerOpen(false);
    if (!isDesktop()) openButton.current?.focus();
  }, []);

  // Escape closes the topmost surface: the explorer drawer on small screens, then the profile.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || (e.target as HTMLElement).closest("input, select, textarea")) return;
      if (explorerOpen && !isDesktop()) closeExplorer();
      else if (selected) setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [explorerOpen, selected, closeExplorer]);

  // Move focus into the drawer when it opens on a small screen.
  useEffect(() => {
    if (explorerOpen && !isDesktop()) drawer.current?.querySelector<HTMLElement>("input, button")?.focus();
  }, [explorerOpen]);

  const sourceLabel = status.source === "redis" ? t.scene.sourceRedis : status.source === "snapshot" ? t.scene.sourceSnapshot : "…";

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden">
      <Header />
      <main id="main" ref={mainRef} className="relative min-h-0 flex-1 bg-space">
        <div className="absolute inset-0" role="region" aria-label={t.scene.region}>
          {webgl ? (
            <SolarScene selected={selected} onSelect={select} resetSignal={resetSignal} reducedMotion={reducedMotion} insets={stageInsets} bodiesById={bodiesById} />
          ) : (
            <div className="absolute" style={stageInsets}>
              <OrbitMap2D selected={selected} onSelect={select} />
            </div>
          )}
        </div>

        <div className="obs-grid pointer-events-none absolute inset-2.5 z-10 lg:inset-3">
          {explorerOpen && (
            <>
              <div aria-hidden className="pointer-events-auto absolute -inset-2.5 z-30 bg-overlay lg:hidden" onClick={closeExplorer} />
              <div ref={drawer} className="obs-explorer pointer-events-auto z-40 flex min-h-0 w-[288px] max-w-[85vw] flex-col max-lg:absolute max-lg:inset-y-0 max-lg:left-0">
                <Explorer
                  selected={selected}
                  onSelect={select}
                  favorites={fav.ids}
                  onToggleFavorite={fav.toggle}
                  favoritesUnavailable={fav.unavailable}
                  recent={recent.ids}
                  recentUnavailable={recent.unavailable}
                  onClearRecent={recent.clear}
                  onClose={closeExplorer}
                />
              </div>
            </>
          )}

          <div className="obs-toolbar pointer-events-auto flex flex-wrap items-center gap-2 self-start">
            {!explorerOpen && (
              <ToolbarButton ref={openButton} onClick={() => setExplorerOpen(true)} label={t.scene.openExplorerLabel} icon={<List size={16} />}>
                {t.scene.openExplorer}
              </ToolbarButton>
            )}
            <ToolbarButton
              onClick={() => {
                setSelected(null);
                setResetSignal((n) => n + 1);
              }}
              label={t.scene.overviewLabel}
              icon={<RotateCcw size={15} />}
            >
              {t.scene.overview}
            </ToolbarButton>
            {webgl && (
              <div className="panel flex h-9 items-center overflow-hidden !rounded-control">
                <button type="button" onClick={() => sceneApi.zoom(1 / 1.35)} aria-label={t.scene.zoomIn} title={t.scene.zoomIn} className="flex h-full w-9 items-center justify-center text-fg-2 transition-colors hover:bg-raised hover:text-fg">
                  <Plus size={16} aria-hidden />
                </button>
                <span aria-hidden className="h-5 w-px bg-line" />
                <button type="button" onClick={() => sceneApi.zoom(1.35)} aria-label={t.scene.zoomOut} title={t.scene.zoomOut} className="flex h-full w-9 items-center justify-center text-fg-2 transition-colors hover:bg-raised hover:text-fg">
                  <Minus size={16} aria-hidden />
                </button>
              </div>
            )}
            {status.redis === "down" && (
              <p role="status" className="panel flex h-9 items-center !rounded-control border-alert/40 px-3 text-xs text-alert">
                {t.scene.redisDown}
              </p>
            )}
            {!selected && (
              <p className="hidden h-9 items-center rounded-control px-2 text-xs text-space-fg/70 [text-shadow:0_1px_3px_#000] xl:flex">{t.scene.hint}</p>
            )}
          </div>

          <div ref={stageRef} aria-hidden className="obs-stage" />

          {selected && (
            <div className="obs-inspector pointer-events-auto flex min-h-0 flex-col max-lg:max-h-[38dvh] lg:w-[360px]">
              <Inspector
                profile={profile}
                source="redis"
                saved={fav.ids.includes(selected)}
                onToggleFavorite={() => fav.toggle(selected)}
                onFocus={() => setResetSignal((n) => n + 1)}
                onClose={() => setSelected(null)}
                collapsed={sheetCollapsed}
                onToggleCollapsed={() => setSheetCollapsed((c) => !c)}
              />
            </div>
          )}

          <div className="obs-dock pointer-events-auto">
            <TimeBar
              footer={
                <p className="mt-1 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
                  <Compass size={12} aria-hidden className="mt-[2px] shrink-0" />
                  <span>
                    {t.scene.caption(sourceLabel)}.<span className="max-sm:hidden"> {t.scene.scaleNote}.</span>
                    {!webgl && ` ${t.scene.webglOff}.`} {t.scene.textureCredit}{" "}
                    <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-fg-2">
                      Solar System Scope
                    </a>
                    , CC BY 4.0{webgl && <>
                      {" · "}
                      <a href="https://science.nasa.gov/svs/deep-star-maps-2020/" target="_blank" rel="noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-fg-2">
                        NASA SVS
                      </a>
                    </>}
                  </span>
                </p>
              }
            />
          </div>
        </div>
      </main>
    </div>
  );
}

/** Measures the free "stage" cell of the grid relative to the scene, so the camera can frame inside it. */
function useStageInsets() {
  const mainRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState<Insets>({ top: 0, right: 0, bottom: 0, left: 0 });
  useLayoutEffect(() => {
    const main = mainRef.current;
    const stage = stageRef.current;
    if (!main || !stage) return;
    const measure = () => {
      const m = main.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      const next = {
        top: Math.round(s.top - m.top),
        right: Math.round(m.right - s.right),
        bottom: Math.round(m.bottom - s.bottom),
        left: Math.round(s.left - m.left),
      };
      setValue((cur) => (cur.top === next.top && cur.right === next.right && cur.bottom === next.bottom && cur.left === next.left ? cur : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(main);
    ro.observe(stage);
    return () => ro.disconnect();
  }, []);
  return { mainRef, stageRef, value };
}

function ToolbarButton({
  ref,
  onClick,
  label,
  icon,
  children,
}: {
  ref?: React.Ref<HTMLButtonElement>;
  onClick: () => void;
  label: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="panel flex h-9 items-center gap-2 !rounded-control px-3 text-sm text-fg-2 transition-colors hover:text-fg"
    >
      <span aria-hidden className="flex">
        {icon}
      </span>
      {children}
    </button>
  );
}
