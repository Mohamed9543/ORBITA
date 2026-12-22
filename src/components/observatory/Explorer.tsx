"use client";
import { Search, Star, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import type { BodyId } from "@/lib/body-ids";
import { BODY_VISUALS } from "@/lib/body-visuals";
import { matchesBody } from "@/i18n";
import { useI18n } from "@/components/providers/Preferences";
import { useRedisData } from "@/components/providers/RedisData";
import { BodyThumb } from "@/components/ui/BodyThumb";
import { Button, IconButton, Segmented } from "@/components/ui/controls";

type Props = {
  selected: BodyId | null;
  onSelect: (id: BodyId) => void;
  favorites: BodyId[];
  onToggleFavorite: (id: BodyId) => void;
  favoritesUnavailable: boolean;
  recent: BodyId[];
  recentUnavailable: boolean;
  onClearRecent: () => void;
  onClose?: () => void;
};

/**
 * Planet explorer: the accessible mirror of the 3D scene. Bodies stay in heliocentric order
 * (Sun, then planets by distance); search matches English and French names.
 */
export function Explorer({ selected, onSelect, favorites, onToggleFavorite, favoritesUnavailable, recent, recentUnavailable, onClearRecent, onClose }: Props) {
  const { t, locale, bodies } = useI18n();
  const { profiles } = useRedisData();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "saved" | "recent">("all");
  const searchId = useId();
  const list = useMemo(
    () => {
      const ordered = filter === "recent" ? recent.flatMap((id) => profiles.filter((p) => p.id === id)) : profiles;
      return ordered.filter((p) => matchesBody(p.localized, query, locale) && (filter !== "saved" || favorites.includes(p.id)));
    },
    [query, filter, favorites, recent, locale, profiles],
  );

  return (
    <section aria-labelledby="explorer-title" className="panel flex max-h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3">
        <h2 id="explorer-title" className="font-serif text-xl leading-none text-fg">
          {t.explorer.title}
        </h2>
        {onClose && (
          <IconButton label={t.explorer.close} onClick={onClose} size={32}>
            <X size={16} />
          </IconButton>
        )}
      </div>
      <div className="space-y-2 px-3">
        <label htmlFor={searchId} className="sr-only">
          {t.explorer.searchLabel}
        </label>
        <div className="flex h-9 items-center gap-2 rounded-control border border-line bg-raised px-2.5 transition-colors focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/30">
          <Search size={15} className="shrink-0 text-muted" aria-hidden />
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.explorer.searchPlaceholder}
            autoComplete="off"
            className="h-full w-full min-w-0 bg-transparent text-sm text-fg placeholder:text-muted focus:outline-none"
          />
        </div>
        <Segmented
          size="sm"
          label={t.explorer.filter}
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: t.explorer.all },
            { value: "saved", label: t.explorer.saved(favorites.length) },
            { value: "recent", label: t.explorer.recent },
          ]}
        />
      </div>

      {filter === "recent" && recent.length > 0 && <div className="px-3 pt-2">
        <Button variant="ghost" size="sm" onClick={onClearRecent}>{t.explorer.clearRecent}</Button>
      </div>}

      <ul className="scroll-quiet mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-2" aria-label={t.explorer.list}>
        {list.map((b) => {
          const active = b.id === selected;
          const saved = favorites.includes(b.id);
          const text = bodies[b.id];
          return (
            <li key={b.id} className="group relative">
              <button
                type="button"
                onClick={() => onSelect(b.id)}
                aria-current={active ? "true" : undefined}
                className={`flex min-h-12 w-full items-center gap-3 rounded-control py-1.5 pl-2 pr-12 text-left transition-colors ${
                  active ? "bg-accent-soft" : "hover:bg-raised"
                }`}
              >
                <span aria-hidden className={`absolute inset-y-2 left-0 w-0.5 rounded-full ${active ? "bg-accent" : "bg-transparent"}`} />
                <span className="flex w-8 justify-center">
                  <BodyThumb body={BODY_VISUALS[b.id]} size={b.id === "sun" ? 30 : b.id === "saturn" ? 22 : 26} />
                </span>
                <span className="min-w-0">
                  <span className={`block font-serif text-base leading-tight ${active ? "text-accent" : "text-fg"}`}>{text.name}</span>
                  <span className="block truncate text-xs text-fg-2">{text.classification}</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => onToggleFavorite(b.id)}
                disabled={favoritesUnavailable && !saved}
                aria-pressed={saved}
                aria-label={saved ? t.explorer.remove(text.name) : t.explorer.add(text.name)}
                title={favoritesUnavailable ? t.explorer.unavailable : saved ? t.explorer.remove(text.name) : t.explorer.add(text.name)}
                className={`absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border transition-colors disabled:opacity-40 ${
                  saved ? "border-accent/40 text-accent" : "border-transparent text-muted hover:border-line hover:text-fg"
                }`}
              >
                <Star size={15} aria-hidden className={saved ? "fill-current" : ""} />
              </button>
            </li>
          );
        })}
        {list.length === 0 && (
          <li className="px-3 py-6 text-center text-sm leading-relaxed text-fg-2">
            {filter === "saved" && !query ? t.explorer.emptySaved : filter === "recent" && !query ? t.explorer.emptyRecent : t.explorer.emptySearch(query)}
          </li>
        )}
      </ul>
      {favoritesUnavailable && <p className="border-t border-line px-4 py-2 text-xs text-alert">{t.explorer.unavailable}</p>}
      {filter === "recent" && recentUnavailable && <p role="alert" className="border-t border-line px-4 py-2 text-xs text-alert">{t.explorer.recentUnavailable}</p>}
    </section>
  );
}
