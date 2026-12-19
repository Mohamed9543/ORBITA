"use client";
import { Search, Star, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { BODIES, type BodyId } from "@/lib/bodies";
import { BodyThumb } from "@/components/ui/BodyThumb";

const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

type Props = {
  selected: BodyId | null;
  onSelect: (id: BodyId) => void;
  favorites: BodyId[];
  onToggleFavorite: (id: BodyId) => void;
  favoritesUnavailable: boolean;
  onClose?: () => void;
};

/** Planet Explorer: the accessible mirror of the 3D scene. Everything the canvas does is reachable here. */
export function Explorer({ selected, onSelect, favorites, onToggleFavorite, favoritesUnavailable, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [onlySaved, setOnlySaved] = useState(false);
  const searchId = useId();
  const list = useMemo(() => {
    const q = norm(query.trim());
    return BODIES.filter(
      (b) => (!q || norm(b.name).includes(q) || norm(b.classification).includes(q)) && (!onlySaved || favorites.includes(b.id)),
    );
  }, [query, onlySaved, favorites]);

  return (
    <section aria-labelledby="explorer-title" className="panel flex max-h-full min-h-0 flex-col">
      <div className="flex items-center justify-between px-4 pb-2 pt-3">
        <h2 id="explorer-title" className="text-sm font-medium text-star">
          Explorateur
        </h2>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Fermer l'explorateur" className="rounded-full p-1.5 text-haze hover:text-star">
            <X size={16} />
          </button>
        )}
      </div>
      <div className="px-3">
        <label htmlFor={searchId} className="sr-only">
          Rechercher un corps céleste
        </label>
        <div className="flex items-center gap-2 rounded-control border border-rule bg-dome-2 px-2.5 focus-within:border-rule-strong">
          <Search size={14} className="text-dim" aria-hidden />
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher…"
            className="h-9 w-full bg-transparent text-sm text-star placeholder:text-dim focus:outline-none"
          />
        </div>
        <div className="mt-2 flex gap-1 text-xs" role="group" aria-label="Filtre">
          {[
            { v: false, label: "Tous" },
            { v: true, label: `Favoris (${favorites.length})` },
          ].map((f) => (
            <button
              key={f.label}
              type="button"
              aria-pressed={onlySaved === f.v}
              onClick={() => setOnlySaved(f.v)}
              className={`rounded-control px-2.5 py-1 transition-colors ${onlySaved === f.v ? "bg-dome-2 text-star" : "text-haze hover:text-star"}`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <ul className="scroll-quiet mt-2 min-h-0 flex-1 overflow-y-auto px-2 pb-2" aria-label="Corps célestes">
        {list.map((b) => {
          const active = b.id === selected;
          const saved = favorites.includes(b.id);
          return (
            <li key={b.id} className="relative">
              <button
                type="button"
                onClick={() => onSelect(b.id)}
                aria-current={active ? "true" : undefined}
                className={`flex w-full items-center gap-3 rounded-control py-2 pl-2 pr-10 text-left transition-colors ${
                  active ? "bg-veille-soft" : "hover:bg-dome-2"
                }`}
              >
                <BodyThumb body={b} size={b.id === "sun" ? 30 : 26} />
                <span className="min-w-0">
                  <span className={`block font-serif text-base leading-tight ${active ? "text-veille" : "text-star"}`}>{b.name}</span>
                  <span className="block truncate text-xs text-haze">{b.classification}</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => onToggleFavorite(b.id)}
                disabled={favoritesUnavailable && !saved}
                aria-pressed={saved}
                aria-label={saved ? `Retirer ${b.name} des favoris` : `Ajouter ${b.name} aux favoris`}
                title={favoritesUnavailable ? "Favoris indisponibles : Redis est hors ligne" : undefined}
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-dim transition-colors hover:text-star disabled:opacity-40"
              >
                <Star size={15} className={saved ? "fill-veille text-veille" : ""} />
              </button>
            </li>
          );
        })}
        {list.length === 0 && (
          <li className="px-2 py-6 text-center text-sm text-haze">
            {onlySaved ? "Aucun favori : utilisez l'étoile pour en enregistrer." : `Aucun corps ne correspond à « ${query} ».`}
          </li>
        )}
      </ul>
      {favoritesUnavailable && <p className="border-t border-rule px-4 py-2 text-xs text-alert">Favoris indisponibles : Redis est hors ligne.</p>}
    </section>
  );
}
