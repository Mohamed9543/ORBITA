"use client";
import { DownloadCloud, RefreshCw, Terminal } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { BODY_BY_ID, PLANET_IDS, type PlanetId } from "@/lib/bodies";
import { fmtNumber } from "@/lib/format";

type KeyInfo = { key: string; type: string; ttl: number; size: number };
type Status = {
  redis?: "up" | "down";
  pingMs?: number;
  keys?: KeyInfo[];
  stats?: Record<string, string>;
  log?: { at: string; type: string; detail: string }[];
  meta?: Record<string, string>;
  memory?: string;
  recent: { at: string; cmd: string }[];
};
type Refresh = { data: { body: PlanetId; cached: boolean; ttl: number; samples: number; key: string; window: string }; redisMs: number; commands: string[] };

/** What each key family is for: the TP's "role of each structure", shown next to the live data. */
const ROLES: { match: RegExp; type: string; role: string; life: string }[] = [
  { match: /^orbita:eph:/, type: "Sorted set", role: "Éphémérides JPL : score = instant (ms), membre = position + vitesse. Lecture d'une fenêtre de temps par ZRANGEBYSCORE.", life: "Persistant" },
  { match: /^orbita:body:/, type: "Hash", role: "Profil scientifique d'un corps, un champ par mesure. HGETALL pour le profil, HMGET pour la comparaison.", life: "Persistant" },
  { match: /^orbita:fav:/, type: "Set", role: "Corps enregistrés par un visiteur (cookie anonyme). SADD / SREM / SMEMBERS.", life: "90 j glissants" },
  { match: /^orbita:cache:horizons:/, type: "String", role: "Réponse brute de JPL Horizons (cache-aside) : évite de rappeler l'API pour la même fenêtre.", life: "24 h (TTL)" },
  { match: /^orbita:log$/, type: "List", role: "Journal d'activité : LPUSH + LTRIM, 100 entrées au plus.", life: "Plafonné" },
  { match: /^orbita:stats$/, type: "Hash", role: "Compteurs (appels API, cache hit/miss) incrémentés par HINCRBY.", life: "Persistant" },
  { match: /^orbita:meta$/, type: "Hash", role: "Provenance du jeu de données (version, source, date de récupération).", life: "Persistant" },
];

const TYPE_FR: Record<string, string> = { zset: "Sorted set", hash: "Hash", set: "Set", string: "String", list: "List" };

async function fetchStatus() {
  const r = await fetch("/api/redis/status").catch(() => null);
  const raw = r ? await r.json().catch(() => null) : null;
  // The route answers with the standard envelope: inventory under `data`, command ring under `recent`.
  const json: Status | null = raw ? { ...raw.data, redis: raw.redis, recent: raw.recent ?? [] } : null;
  return { ok: !!r?.ok, json };
}

export function RedisPanel() {
  const [status, setStatus] = useState<Status | null>(null);
  const [down, setDown] = useState(false);
  const [planet, setPlanet] = useState<PlanetId>("mars");
  const [busy, setBusy] = useState<string | null>(null);
  const [last, setLast] = useState<Refresh | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "alert"; text: string } | null>(null);

  const load = useCallback(
    () =>
      fetchStatus().then(({ ok, json }) => {
        setDown(!ok);
        if (json) setStatus(json);
      }),
    [],
  );

  useEffect(() => {
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [load]);

  async function refresh() {
    setBusy("refresh");
    setMessage(null);
    const r = await fetch("/api/horizons/refresh", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ body: planet }) }).catch(() => null);
    const json = r ? await r.json().catch(() => null) : null;
    if (r?.ok && json) {
      setLast(json);
      setMessage({
        tone: "ok",
        text: json.data.cached
          ? `Cache HIT : réponse JPL servie par Redis (expire dans ${fmtTtl(json.data.ttl)}).`
          : `Cache MISS : ${json.data.samples} échantillons téléchargés depuis JPL Horizons et écrits dans Redis.`,
      });
    } else setMessage({ tone: "alert", text: json?.message ?? "Le serveur ne répond pas." });
    setBusy(null);
    load();
  }

  async function reseed() {
    setBusy("seed");
    setMessage(null);
    const r = await fetch("/api/redis/seed", { method: "POST" }).catch(() => null);
    const json = r ? await r.json().catch(() => null) : null;
    setMessage(r?.ok ? { tone: "ok", text: "Instantané JPL et profils NASA rechargés dans Redis." } : { tone: "alert", text: json?.message ?? "Rechargement impossible." });
    setBusy(null);
    load();
  }

  const stats = status?.stats ?? {};
  const hits = Number(stats.cache_hit ?? 0);
  const misses = Number(stats.cache_miss ?? 0);
  const keys = status?.keys ?? [];
  const groups = ROLES.map((g) => ({ ...g, keys: keys.filter((k) => g.match.test(k.key)) }));

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 lg:pt-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-serif text-3xl leading-tight text-star sm:text-4xl">Données & Redis</h1>
          <p className="mt-2 text-haze">
            Ce qu&apos;ORBITA garde en mémoire, en direct : les clés Redis, leur structure, leur durée de vie et les dernières commandes exécutées par l&apos;application.
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span aria-hidden className={`h-2 w-2 rounded-full ${down ? "bg-alert" : status ? "bg-ok" : "bg-dim"}`} />
          <span className="text-haze">
            {down ? "Redis hors ligne" : status?.pingMs != null ? `PING ${fmtNumber(status.pingMs, 2)} ms · mémoire ${status.memory}` : "Connexion…"}
          </span>
        </div>
      </div>

      {down && (
        <p role="alert" className="mt-6 rounded-control border border-alert/40 px-4 py-3 text-sm text-alert">
          Redis ne répond pas. L&apos;observatoire continue avec l&apos;instantané JPL local ; les favoris et le cache sont suspendus. Démarrez Redis avec <code>docker compose up -d redis</code>.
        </p>
      )}

      <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-rule bg-rule sm:grid-cols-4">
        <Counter label="Appels API servis" value={stats.api_calls} />
        <Counter label="Cache JPL : hits" value={stats.cache_hit} />
        <Counter label="Cache JPL : misses" value={stats.cache_miss} />
        <Counter label="Taux de hit" value={hits + misses ? `${fmtNumber((hits / (hits + misses)) * 100, 3)} %` : "—"} />
      </dl>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px]">
        <section aria-labelledby="keys-title">
          <h2 id="keys-title" className="text-lg text-star">
            Structures utilisées
          </h2>
          <div className="mt-3 divide-y divide-rule rounded-panel border border-rule">
            {groups.map((g) => (
              <details key={g.match.source} className="group px-4 py-3" open={g.keys.length > 0 && g.keys.length <= 3}>
                <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-3 gap-y-1">
                  <code className="text-sm text-veille">{g.match.source.replace(/[\^$\\]/g, "").replace(/:$/, ":{id}")}</code>
                  <span className="text-sm text-star">{g.type}</span>
                  <span className="text-xs text-dim">{g.life}</span>
                  <span className="num ml-auto text-xs text-haze">{g.keys.length} clé{g.keys.length > 1 ? "s" : ""}</span>
                </summary>
                <p className="mt-1.5 max-w-[70ch] text-sm leading-relaxed text-haze">{g.role}</p>
                {g.keys.length > 0 && (
                  <table className="mt-3 w-full text-left text-xs">
                    <thead className="text-dim">
                      <tr>
                        <th className="pb-1 font-normal">Clé</th>
                        <th className="pb-1 font-normal">Type</th>
                        <th className="pb-1 text-right font-normal">Taille</th>
                        <th className="pb-1 text-right font-normal">TTL</th>
                      </tr>
                    </thead>
                    <tbody className="num">
                      {g.keys.map((k) => (
                        <tr key={k.key} className="border-t border-rule/60">
                          <td className="max-w-[260px] truncate py-1 pr-2 font-mono text-star" title={k.key}>
                            {k.key}
                          </td>
                          <td className="py-1 text-haze">{TYPE_FR[k.type] ?? k.type}</td>
                          <td className="py-1 text-right text-haze">{fmtNumber(k.size, 6)}</td>
                          <td className="py-1 text-right text-haze">{k.ttl < 0 ? "—" : fmtTtl(k.ttl)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </details>
            ))}
          </div>
        </section>

        <div className="flex flex-col gap-6">
          <section aria-labelledby="refresh-title" className="panel p-4">
            <h2 id="refresh-title" className="text-lg text-star">
              Rafraîchir depuis NASA/JPL
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-haze">
              Télécharge la fenêtre « aujourd&apos;hui ± 30 jours » depuis Horizons. Le premier appel est un MISS ; le second est servi par le cache Redis.
            </p>
            <div className="mt-3 flex gap-2">
              <label htmlFor="refresh-planet" className="sr-only">
                Planète
              </label>
              <select
                id="refresh-planet"
                value={planet}
                onChange={(e) => setPlanet(e.target.value as PlanetId)}
                className="h-9 flex-1 rounded-control border border-rule bg-dome-2 px-2 text-sm text-star"
              >
                {PLANET_IDS.map((p) => (
                  <option key={p} value={p}>
                    {BODY_BY_ID[p].name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={refresh}
                disabled={busy !== null || down}
                className="flex h-9 items-center gap-1.5 rounded-control bg-veille px-3 text-sm font-medium text-sky transition-opacity disabled:opacity-50"
              >
                <DownloadCloud size={14} aria-hidden />
                {busy === "refresh" ? "Requête…" : "Rafraîchir"}
              </button>
            </div>
            {message && (
              <p role="status" className={`mt-3 text-sm leading-relaxed ${message.tone === "ok" ? "text-ok" : "text-alert"}`}>
                {message.text}
              </p>
            )}
            {last && (
              <ul className="mt-2 space-y-0.5 font-mono text-[11.5px] leading-relaxed text-dim">
                {last.commands.map((c, i) => (
                  <li key={i} className="truncate" title={c}>
                    {c}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="recent-title">
            <h2 id="recent-title" className="text-lg text-star">
              Dernières commandes
            </h2>
            <ol className="mt-2 max-h-56 space-y-0.5 overflow-y-auto font-mono text-[11.5px] leading-relaxed text-haze scroll-quiet">
              {(status?.recent ?? []).slice(0, 30).map((c, i) => (
                <li key={i} className="flex gap-2" title={c.cmd}>
                  <time className="shrink-0 text-dim" dateTime={c.at}>
                    {c.at.slice(11, 19)}
                  </time>
                  <span className="truncate">{c.cmd}</span>
                </li>
              ))}
              {status && status.recent.length === 0 && <li className="font-sans text-sm text-dim">Aucune commande depuis le démarrage du serveur.</li>}
            </ol>
          </section>

          <section aria-labelledby="cli-title" className="text-sm">
            <h2 id="cli-title" className="flex items-center gap-1.5 text-lg text-star">
              <Terminal size={15} aria-hidden />
              Vérifier dans redis-cli
            </h2>
            <pre className="mt-2 overflow-x-auto rounded-control border border-rule bg-dome px-3 py-2 text-xs leading-relaxed text-haze">
              {`docker exec -it orbita-redis redis-cli
ZCARD orbita:eph:mars
ZRANGEBYSCORE orbita:eph:mars 1767225600000 1769904000000
HGETALL orbita:body:jupiter
LRANGE orbita:log 0 4`}
            </pre>
          </section>
        </div>
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="log-title">
          <h2 id="log-title" className="text-lg text-star">
            Journal d&apos;activité <span className="text-sm text-dim">(orbita:log)</span>
          </h2>
          <ol className="mt-3 divide-y divide-rule/70 border-y border-rule/70 text-sm">
            {(status?.log ?? []).map((e, i) => (
              <li key={i} className="flex gap-3 py-2">
                <time className="num shrink-0 text-xs text-dim" dateTime={e.at}>
                  {new Date(e.at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "medium", timeZone: "UTC" })}
                </time>
                <span className="text-haze">{e.detail}</span>
              </li>
            ))}
            {status?.log?.length === 0 && <li className="py-3 text-dim">Journal vide.</li>}
          </ol>
        </section>

        <section aria-labelledby="meta-title">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="meta-title" className="text-lg text-star">
              Provenance <span className="text-sm text-dim">(orbita:meta)</span>
            </h2>
            <button
              type="button"
              onClick={reseed}
              disabled={busy !== null || down}
              className="flex h-8 items-center gap-1.5 rounded-control border border-rule px-2.5 text-xs text-haze transition-colors hover:border-rule-strong hover:text-star disabled:opacity-50"
            >
              <RefreshCw size={12} aria-hidden className={busy === "seed" ? "animate-spin" : ""} />
              Recharger l&apos;instantané
            </button>
          </div>
          <dl className="mt-3 divide-y divide-rule/70 border-y border-rule/70 text-sm">
            {Object.entries(status?.meta ?? {}).map(([k, v]) => (
              <div key={k} className="flex gap-3 py-2">
                <dt className="w-44 shrink-0 font-mono text-xs leading-5 text-dim">{k}</dt>
                <dd className="min-w-0 break-words text-haze">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}

function Counter({ label, value }: { label: string; value?: string }) {
  return (
    <div className="bg-dome px-4 py-3">
      <dt className="text-xs text-haze">{label}</dt>
      <dd className="num mt-1 font-serif text-2xl text-star">{value ?? "0"}</dd>
    </div>
  );
}

function fmtTtl(s: number) {
  if (s >= 86400) return `${fmtNumber(s / 86400, 3)} j`;
  if (s >= 3600) return `${fmtNumber(s / 3600, 3)} h`;
  return `${s} s`;
}
