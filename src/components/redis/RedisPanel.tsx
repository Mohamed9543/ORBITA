"use client";
import { ChevronDown, DownloadCloud, RefreshCw, Terminal } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { PLANET_IDS, isBodyId, type PlanetId } from "@/lib/bodies";
import { useI18n } from "@/components/providers/Preferences";
import { BodyThumb } from "@/components/ui/BodyThumb";
import { Button, SelectField, StatusNote } from "@/components/ui/controls";
import { BODY_BY_ID } from "@/lib/bodies";
import type { Messages } from "@/i18n";

type KeyInfo = { key: string; type: string; ttl: number; size: number };
type LogEntry = { at: string; type: string; detail: string; data?: Record<string, string | number> };
type Status = {
  redis?: "up" | "down";
  pingMs?: number;
  keys?: KeyInfo[];
  stats?: Record<string, string>;
  log?: LogEntry[];
  meta?: Record<string, string>;
  memory?: string;
  recent: { at: string; cmd: string }[];
};
type Refresh = { data: { body: PlanetId; cached: boolean; ttl: number; samples: number; key: string; window: string }; redisMs: number; commands: string[] };

/** Key families and their role: the TP's "role of each structure", shown next to the live data. */
const FAMILIES = [
  { match: /^orbita:eph:/, pattern: "orbita:eph:{planet}", type: "Sorted set", role: "eph", life: "persistent" },
  { match: /^orbita:body:/, pattern: "orbita:body:{id}", type: "Hash", role: "body", life: "persistent" },
  { match: /^orbita:fav:/, pattern: "orbita:fav:{visitor}", type: "Set", role: "fav", life: "fav" },
  { match: /^orbita:cache:horizons:/, pattern: "orbita:cache:horizons:{…}", type: "String", role: "cache", life: "cache" },
  { match: /^orbita:log$/, pattern: "orbita:log", type: "List", role: "log", life: "capped" },
  { match: /^orbita:stats$/, pattern: "orbita:stats", type: "Hash", role: "stats", life: "persistent" },
  { match: /^orbita:meta$/, pattern: "orbita:meta", type: "Hash", role: "meta", life: "persistent" },
] as const;

const TYPE_NAME: Record<string, string> = { zset: "Sorted set", hash: "Hash", set: "Set", string: "String", list: "List" };

async function fetchStatus() {
  const r = await fetch("/api/redis/status").catch(() => null);
  const raw = r ? await r.json().catch(() => null) : null;
  // Standard envelope: inventory under `data`, command ring under `recent`.
  const json: Status | null = raw ? { ...raw.data, redis: raw.redis, recent: raw.recent ?? [] } : null;
  return { ok: !!r?.ok, json };
}

export function RedisPanel() {
  const { t, fmt, bodies } = useI18n();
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

  const errorText = (code?: string) => t.errors[(code && code in t.errors ? code : "network") as keyof Messages["errors"]];

  async function refresh() {
    setBusy("refresh");
    setMessage(null);
    const r = await fetch("/api/horizons/refresh", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ body: planet }) }).catch(() => null);
    const json = r ? await r.json().catch(() => null) : null;
    if (r?.ok && json) {
      setLast(json);
      setMessage({ tone: "ok", text: json.data.cached ? t.redis.hit(fmt.ttl(json.data.ttl)) : t.redis.miss(json.data.samples) });
    } else setMessage({ tone: "alert", text: errorText(json?.error) });
    setBusy(null);
    load();
  }

  async function reseed() {
    setBusy("seed");
    setMessage(null);
    const r = await fetch("/api/redis/seed", { method: "POST" }).catch(() => null);
    const json = r ? await r.json().catch(() => null) : null;
    setMessage(r?.ok ? { tone: "ok", text: t.redis.reseedOk } : { tone: "alert", text: errorText(json?.error) });
    setBusy(null);
    load();
  }

  /** Activity entries are rendered from their structured data in the current language. */
  const logText = (e: LogEntry) => {
    const d = e.data;
    if (!d || !(e.type in t.log)) return e.detail;
    const body = typeof d.body === "string" && isBodyId(d.body) ? bodies[d.body].name : d.body;
    return t.log[e.type as keyof Messages["log"]]({ ...d, body } as never);
  };

  const stats = status?.stats ?? {};
  const hits = Number(stats.cache_hit ?? 0);
  const misses = Number(stats.cache_miss ?? 0);
  const keys = status?.keys ?? [];
  const groups = FAMILIES.map((g) => ({ ...g, keys: keys.filter((k) => g.match.test(k.key)) }));

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 lg:pt-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-serif text-3xl leading-tight text-fg sm:text-4xl">{t.redis.title}</h1>
          <p className="mt-2 text-pretty leading-relaxed text-fg-2">{t.redis.intro}</p>
        </div>
        <p role="status" className="flex items-center gap-2 rounded-control border border-line bg-surface px-3 py-2 text-sm">
          <span aria-hidden className={`h-2 w-2 rounded-full ${down ? "bg-alert" : status ? "bg-ok" : "bg-muted"}`} />
          <span className="num font-mono text-xs text-fg-2">
            {down ? t.redis.down : status?.pingMs != null ? t.redis.ping(fmt.num(status.pingMs, 2), status.memory ?? "—") : t.redis.connecting}
          </span>
        </p>
      </div>

      {down && (
        <div className="mt-6">
          <StatusNote tone="alert" role="alert">
            {t.redis.downHelp} <code className="font-mono">docker compose up -d redis</code>.
          </StatusNote>
        </div>
      )}

      <SectionTitle n={1} id="counters-title">
        {t.redis.sections.activity}
      </SectionTitle>
      <dl aria-labelledby="counters-title" className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-line bg-line sm:grid-cols-4">
        <Counter label={t.redis.counters.calls} value={stats.api_calls} />
        <Counter label={t.redis.counters.hits} value={stats.cache_hit} />
        <Counter label={t.redis.counters.misses} value={stats.cache_miss} />
        <Counter label={t.redis.counters.rate} value={hits + misses ? `${fmt.num((hits / (hits + misses)) * 100, 3)} %` : "—"} />
      </dl>

      <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_360px]">
        <section aria-labelledby="keys-title">
          <SectionTitle n={2} id="keys-title" flush>
            {t.redis.sections.structures}
          </SectionTitle>
          <div className="mt-3 divide-y divide-line overflow-hidden rounded-panel border border-line bg-surface">
            {groups.map((g) => (
              <details key={g.pattern} className="group px-4 py-3" open={g.keys.length > 0 && g.keys.length <= 3}>
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1">
                  <code className="font-mono text-sm text-accent">{g.pattern}</code>
                  <span className="rounded-[6px] border border-line px-1.5 py-0.5 text-xs text-fg">{g.type}</span>
                  <span className="text-xs text-muted">{t.redis.life[g.life]}</span>
                  <span className="num ml-auto flex items-center gap-2 text-xs text-fg-2">
                    {t.redis.keys(g.keys.length)}
                    <ChevronDown size={14} aria-hidden className="text-muted transition-transform group-open:rotate-180" />
                  </span>
                </summary>
                <p className="mt-1.5 max-w-[70ch] text-sm leading-relaxed text-fg-2">{t.redis.roles[g.role]}</p>
                {g.keys.length > 0 && (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[420px] text-left text-xs">
                      <thead className="text-muted">
                        <tr>
                          <th scope="col" className="pb-1 font-normal">{t.redis.table.key}</th>
                          <th scope="col" className="pb-1 font-normal">{t.redis.table.type}</th>
                          <th scope="col" className="pb-1 text-right font-normal">{t.redis.table.size}</th>
                          <th scope="col" className="pb-1 text-right font-normal">{t.redis.table.ttl}</th>
                        </tr>
                      </thead>
                      <tbody className="num">
                        {g.keys.map((k) => (
                          <tr key={k.key} className="border-t border-line/70">
                            <td className="max-w-[280px] truncate py-1.5 pr-2 font-mono text-fg" title={k.key}>
                              {k.key}
                            </td>
                            <td className="py-1.5 text-fg-2">{TYPE_NAME[k.type] ?? k.type}</td>
                            <td className="py-1.5 text-right font-mono text-fg-2">{fmt.num(k.size, 6)}</td>
                            <td className="py-1.5 text-right font-mono text-fg-2">{k.ttl < 0 ? "—" : fmt.ttl(k.ttl)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </details>
            ))}
          </div>
        </section>

        <div className="flex flex-col gap-8">
          <section aria-labelledby="refresh-title" className="rounded-panel border border-line bg-surface p-4">
            <SectionTitle n={3} id="refresh-title" flush>
              {t.redis.sections.refresh}
            </SectionTitle>
            <p className="mt-1 text-sm leading-relaxed text-fg-2">{t.redis.refreshIntro}</p>
            <div className="mt-3 flex items-end gap-2">
              <SelectField
                label={t.redis.planet}
                hideLabel
                value={planet}
                onChange={(v) => setPlanet(v as PlanetId)}
                options={PLANET_IDS.map((p) => ({ value: p, label: bodies[p].name }))}
                leading={<BodyThumb body={BODY_BY_ID[planet]} size={18} />}
                className="flex-1"
              />
              <Button variant="primary" onClick={refresh} disabled={busy !== null || down} busy={busy === "refresh"} icon={<DownloadCloud size={14} />}>
                {busy === "refresh" ? t.redis.busy : t.redis.refresh}
              </Button>
            </div>
            {message && (
              <div className="mt-3">
                <StatusNote tone={message.tone} role="status">
                  {message.text}
                </StatusNote>
              </div>
            )}
            {last && (
              <ul className="mt-2 space-y-0.5 font-mono text-[11.5px] leading-relaxed text-muted">
                {last.commands.map((c, i) => (
                  <li key={i} className="truncate" title={c}>
                    {c}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="recent-title">
            <SectionTitle n={4} id="recent-title" flush>
              {t.redis.sections.recent}
            </SectionTitle>
            <ol className="scroll-quiet mt-2 max-h-56 space-y-0.5 overflow-y-auto rounded-control border border-line bg-surface p-2 font-mono text-[11.5px] leading-relaxed text-fg-2">
              {(status?.recent ?? []).slice(0, 30).map((c, i) => (
                <li key={i} className="flex gap-2" title={c.cmd}>
                  <time className="shrink-0 text-muted" dateTime={c.at}>
                    {c.at.slice(11, 19)}
                  </time>
                  <span className="truncate">{c.cmd}</span>
                </li>
              ))}
              {status && status.recent.length === 0 && <li className="font-sans text-sm text-muted">{t.redis.noRecent}</li>}
            </ol>
          </section>

          <section aria-labelledby="cli-title" className="text-sm">
            <h2 id="cli-title" className="flex items-center gap-1.5 text-base font-medium text-fg">
              <Terminal size={15} aria-hidden />
              {t.redis.sections.cli}
            </h2>
            <pre className="mt-2 overflow-x-auto rounded-control border border-line bg-surface px-3 py-2 font-mono text-xs leading-relaxed text-fg-2">
              {`docker exec -it orbita-redis redis-cli
ZCARD orbita:eph:mars
ZRANGEBYSCORE orbita:eph:mars 1767225600000 1769904000000
HGETALL orbita:body:jupiter
LRANGE orbita:log 0 4`}
            </pre>
          </section>
        </div>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="log-title">
          <SectionTitle n={5} id="log-title" flush>
            {t.redis.sections.log} <code className="font-mono text-xs font-normal text-muted">orbita:log</code>
          </SectionTitle>
          <ol className="mt-3 divide-y divide-line/70 border-y border-line text-sm">
            {(status?.log ?? []).map((e, i) => (
              <li key={i} className="flex gap-3 py-2">
                <time className="num shrink-0 font-mono text-xs leading-5 text-muted" dateTime={e.at}>
                  {fmt.stamp(e.at)}
                </time>
                <span className="text-fg-2">{logText(e)}</span>
              </li>
            ))}
            {status?.log?.length === 0 && <li className="py-3 text-muted">{t.redis.logEmpty}</li>}
          </ol>
        </section>

        <section aria-labelledby="meta-title">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <SectionTitle n={6} id="meta-title" flush>
              {t.redis.sections.meta} <code className="font-mono text-xs font-normal text-muted">orbita:meta</code>
            </SectionTitle>
            <Button size="sm" onClick={reseed} disabled={busy !== null || down} icon={<RefreshCw size={12} className={busy === "seed" ? "animate-spin" : ""} />}>
              {t.redis.reseed}
            </Button>
          </div>
          <dl className="mt-3 divide-y divide-line/70 border-y border-line text-sm">
            {Object.entries(status?.meta ?? {}).map(([k, v]) => (
              <div key={k} className="flex gap-3 py-2">
                <dt className="w-44 shrink-0 font-mono text-xs leading-5 text-muted">{k}</dt>
                <dd className="min-w-0 break-words font-mono text-xs leading-5 text-fg-2">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}

function SectionTitle({ n, id, children, flush }: { n: number; id: string; children: React.ReactNode; flush?: boolean }) {
  return (
    <h2 id={id} className={`flex items-baseline gap-2.5 text-base font-medium text-fg ${flush ? "" : "mt-10"}`}>
      <span aria-hidden className="num font-mono text-xs text-accent">
        {String(n).padStart(2, "0")}
      </span>
      {children}
    </h2>
  );
}

function Counter({ label, value }: { label: string; value?: string }) {
  return (
    <div className="bg-surface px-4 py-3">
      <dt className="text-xs text-fg-2">{label}</dt>
      <dd className="num mt-1 font-mono text-2xl text-fg">{value ?? "0"}</dd>
    </div>
  );
}
