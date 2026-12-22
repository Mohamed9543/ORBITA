"use client";

import { Activity, ArrowRight, ChevronDown, Database, DownloadCloud, Orbit, RefreshCw, Telescope, Terminal } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AstroBanner } from "@/components/ui/AstroBackdrop";
import { BodyThumb } from "@/components/ui/BodyThumb";
import { Button, SelectField, StatusNote } from "@/components/ui/controls";
import { useI18n } from "@/components/providers/Preferences";
import { PLANET_IDS, isBodyId, type PlanetId } from "@/lib/body-ids";
import { BODY_VISUALS } from "@/lib/body-visuals";
import type { Messages } from "@/i18n";

type KeyInfo = { key: string; type: string; ttl: number; size: number };
type LogEntry = { at: string; type: string; detail: string; data?: Record<string, string | number> };
type Status = {
  pingMs?: number;
  keys?: KeyInfo[];
  stats?: Record<string, string>;
  log?: LogEntry[];
  meta?: Record<string, string>;
  memory?: string;
  recent: { at: string; cmd: string }[];
};
type Refresh = { data: { body: PlanetId; cached: boolean; ttl: number; samples: number; key: string; window: string }; commands: string[] };

const FAMILIES = [
  { match: /^orbita:eph:/, pattern: "orbita:eph:{planet}", kind: "zset", role: "eph", life: "persistent", ops: "ZRANGEBYSCORE · ZCARD" },
  { match: /^orbita:body:/, pattern: "orbita:body:{id}", kind: "hash", role: "body", life: "persistent", ops: "HGETALL · HMGET" },
  { match: /^orbita:fav:/, pattern: "orbita:fav:{visitor}", kind: "set", role: "fav", life: "fav", ops: "SADD · SREM · SMEMBERS" },
  { match: /^orbita:comparisons:/, pattern: "orbita:comparisons:{visitor}", kind: "zset", role: "savedCompare", life: "fav", ops: "ZADD · ZREVRANGE · ZREM" },
  { match: /^orbita:recent:/, pattern: "orbita:recent:{visitor}", kind: "zset", role: "recentBodies", life: "fav", ops: "ZADD · ZREVRANGE · ZREMRANGEBYRANK" },
  { match: /^orbita:cache:horizons:/, pattern: "orbita:cache:horizons:{…}", kind: "string", role: "cache", life: "cache", ops: "GET · SET" },
  { match: /^orbita:cache:compare:/, pattern: "orbita:cache:compare:{a}:{b}:{metric}", kind: "string", role: "compare", life: "cache", ops: "GET · SET" },
  { match: /^orbita:log$/, pattern: "orbita:log", kind: "list", role: "log", life: "capped", ops: "LPUSH · LRANGE · LTRIM" },
  { match: /^orbita:stats$/, pattern: "orbita:stats", kind: "hash", role: "stats", life: "persistent", ops: "HGETALL · HINCRBY" },
  { match: /^orbita:meta$/, pattern: "orbita:meta", kind: "hash", role: "meta", life: "persistent", ops: "HGETALL · HSET" },
] as const;

async function fetchStatus(): Promise<Status | null> {
  try {
    const response = await fetch("/api/redis/status");
    if (!response.ok) return null;
    const raw = await response.json();
    return raw.data ? { ...raw.data, recent: raw.recent ?? [] } : null;
  } catch {
    return null;
  }
}

export function RedisPanel() {
  const { t, fmt, bodies } = useI18n();
  const g = t.redis.guide;
  const [status, setStatus] = useState<Status | null>(null);
  const [down, setDown] = useState(false);
  const [updated, setUpdated] = useState<number | null>(null);
  const [planet, setPlanet] = useState<PlanetId>("mars");
  const [busy, setBusy] = useState<"refresh" | "seed" | null>(null);
  const [last, setLast] = useState<Refresh | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "alert"; text: string } | null>(null);

  const load = useCallback(async () => {
    const next = await fetchStatus();
    setDown(!next);
    if (next) {
      setStatus(next);
      setUpdated(Date.now());
    }
  }, []);

  useEffect(() => {
    const initial = setTimeout(() => void load(), 0);
    const timer = setInterval(() => void load(), 5000);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, [load]);

  const errorText = (code?: string) => t.errors[(code && code in t.errors ? code : "network") as keyof Messages["errors"]];

  async function refresh() {
    setBusy("refresh");
    setMessage(null);
    const response = await fetch("/api/horizons/refresh", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ body: planet }),
    }).catch(() => null);
    const json = response ? await response.json().catch(() => null) : null;
    if (response?.ok && json) {
      setLast(json);
      setMessage({ tone: "ok", text: json.data.cached ? t.redis.hit(fmt.ttl(json.data.ttl)) : t.redis.miss(json.data.samples) });
    } else {
      setMessage({ tone: "alert", text: errorText(json?.error) });
    }
    setBusy(null);
    void load();
  }

  async function reseed() {
    setBusy("seed");
    setMessage(null);
    const response = await fetch("/api/redis/seed", { method: "POST" }).catch(() => null);
    const json = response ? await response.json().catch(() => null) : null;
    setMessage(response?.ok ? { tone: "ok", text: t.redis.reseedOk } : { tone: "alert", text: errorText(json?.error) });
    setBusy(null);
    void load();
  }

  const logText = (entry: LogEntry) => {
    const data = entry.data;
    if (!data || !(entry.type in t.log)) return entry.detail;
    const body = typeof data.body === "string" && isBodyId(data.body) ? bodies[data.body].name : data.body;
    return t.log[entry.type as keyof Messages["log"]]({ ...data, body } as never);
  };
  const stats = status?.stats ?? {};
  const hits = Number(stats.cache_hit ?? 0);
  const misses = Number(stats.cache_miss ?? 0);
  const keys = status?.keys ?? [];
  const groups = FAMILIES.map((family) => ({ ...family, keys: keys.filter((key) => family.match.test(key.key)) }));
  const otherKeys = keys.filter((key) => !FAMILIES.some((family) => family.match.test(key.key)));
  const counts = [
    { key: "calls" as const, value: stats.api_calls ?? "0" },
    { key: "hits" as const, value: stats.cache_hit ?? "0" },
    { key: "misses" as const, value: stats.cache_miss ?? "0" },
    { key: "rate" as const, value: hits + misses ? fmt.num((hits / (hits + misses)) * 100, 3) + " %" : "—" },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 lg:pt-10">
      <AstroBanner title={t.redis.title}>{t.redis.intro}</AstroBanner>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface px-4 py-3">
        <p className="flex items-center gap-2 text-base font-medium text-fg">
          <span aria-hidden className={"h-2.5 w-2.5 rounded-full " + (down ? "bg-alert" : status ? "bg-ok" : "bg-muted")} />
          {down ? t.redis.down : status ? g.live : t.redis.connecting}
        </p>
        <p className="num text-sm text-fg-2">
          {updated ? g.updated(fmt.time(updated)) : g.waiting}
          {status?.pingMs != null && " · " + t.redis.ping(fmt.num(status.pingMs, 2), status.memory ?? "—")}
        </p>
      </div>
      {down && (
        <div className="mt-3">
          <StatusNote tone="alert" role="alert">
            {t.redis.downHelp} <code className="font-mono">docker compose up -d redis</code>.
            {status && " " + g.stale}
          </StatusNote>
        </div>
      )}
      {message && (
        <div className="mt-3">
          <StatusNote tone={message.tone} role="status">{message.text}</StatusNote>
        </div>
      )}

      <section className="mt-8" aria-labelledby="flow-title">
        <h2 id="flow-title" className="font-serif text-2xl text-fg">{g.flowTitle}</h2>
        <ol className="mt-3 grid overflow-hidden rounded-panel border border-line bg-surface md:grid-cols-3">
          {([
            ["source", Telescope],
            ["store", Database],
            ["app", Orbit],
          ] as const).map(([key, Icon], index) => (
            <li key={key} className="relative border-b border-line p-4 last:border-b-0 md:border-b-0 md:border-r md:last:border-r-0">
              <div className="flex items-center gap-2.5 text-fg">
                <Icon size={19} aria-hidden className="text-accent" />
                <h3 className="font-medium">{g.flow[key].title}</h3>
              </div>
              <p className="mt-1.5 text-base leading-relaxed text-fg-2">{g.flow[key].detail}</p>
              {index < 2 && <ArrowRight size={15} aria-hidden className="absolute right-3 top-4 hidden text-muted md:block" />}
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-8" aria-labelledby="counters-title">
        <h2 id="counters-title" className="flex items-center gap-2 font-serif text-2xl text-fg">
          <Activity size={20} aria-hidden className="text-accent" /> {t.redis.sections.activity}
        </h2>
        <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-line bg-line lg:grid-cols-4">
          {counts.map(({ key, value }) => (
            <div key={key} className="bg-surface px-4 py-3">
              <dt className="text-base font-medium text-fg-2">{t.redis.counters[key]}</dt>
              <dd className="num mt-1 font-mono text-2xl text-fg">{status ? value : "—"}</dd>
              <dd className="mt-1 text-sm leading-relaxed text-fg-2">{g.counterHelp[key]}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="mt-9 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="keys-title">
          <h2 id="keys-title" className="font-serif text-2xl text-fg">{t.redis.sections.structures}</h2>
          <p className="mt-1 text-base leading-relaxed text-fg-2">{g.inventory}</p>
          <div className="mt-3 rounded-control bg-raised px-3 py-2 text-base leading-relaxed text-fg-2">
            <p>{g.sizeHelp}</p>
            <p className="mt-1">{g.ttlHelp}</p>
          </div>
          <div className="mt-4 divide-y divide-line overflow-hidden rounded-panel border border-line bg-surface">
            {groups.map((group) => (
              <article key={group.role} className="px-4 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-medium text-fg">{g.families[group.role]}</h3>
                  <span className="rounded-full border border-line px-2 py-0.5 text-sm text-fg-2">{g.types[group.kind]}</span>
                </div>
                <code className="mt-1 block break-all font-mono text-sm text-accent">{group.pattern}</code>
                <p className="mt-2 text-base leading-relaxed text-fg-2">{g.roles[group.role]}</p>
                <p className="mt-1 text-sm text-fg-2">{g.lifecycle} · {t.redis.life[group.life]}</p>
                <details className="group mt-2">
                  <summary className="flex cursor-pointer list-none items-center gap-2 rounded-control py-1 text-base text-fg-2 hover:text-fg">
                    <ChevronDown size={15} aria-hidden className="transition-transform group-open:rotate-180" />
                    {g.viewKeys}
                    <span className="num ml-auto text-sm">{status ? t.redis.keys(group.keys.length) : "—"}</span>
                  </summary>
                  <p className="mt-2 text-sm text-fg-2">{g.operations} · <code className="font-mono">{group.ops}</code></p>
                  <KeyTable keys={group.keys} ready={!!status} />
                </details>
              </article>
            ))}
            {otherKeys.length > 0 && (
              <article className="px-4 py-4">
                <h3 className="font-medium text-fg">{g.other}</h3>
                <KeyTable keys={otherKeys} ready />
              </article>
            )}
          </div>
        </section>

        <div className="flex flex-col gap-6">
          <section aria-labelledby="refresh-title" className="rounded-panel border border-line bg-surface p-4">
            <h2 id="refresh-title" className="font-serif text-xl text-fg">{t.redis.sections.refresh}</h2>
            <p className="mt-1 text-base leading-relaxed text-fg-2">{t.redis.refreshIntro}</p>
            <div className="mt-3 flex items-end gap-2">
              <SelectField label={t.redis.planet} value={planet} onChange={(v) => setPlanet(v as PlanetId)}
                options={PLANET_IDS.map((p) => ({ value: p, label: bodies[p].name, icon: <BodyThumb body={BODY_VISUALS[p]} size={18} /> }))}
                leading={<BodyThumb body={BODY_VISUALS[planet]} size={18} />} className="min-w-0 flex-1" />
              <Button variant="primary" onClick={refresh} disabled={busy !== null || down} busy={busy === "refresh"} icon={<DownloadCloud size={14} />}>
                {busy === "refresh" ? t.redis.busy : t.redis.refresh}
              </Button>
            </div>
            {last && (
              <details className="mt-3 text-base text-fg-2">
                <summary className="cursor-pointer">{g.operations}</summary>
                <ul className="mt-2 space-y-1 break-all font-mono text-sm">
                  {last.commands.map((command, i) => <li key={i}>{command}</li>)}
                </ul>
              </details>
            )}
          </section>

          <section aria-labelledby="recent-title">
            <h2 id="recent-title" className="font-serif text-xl text-fg">{t.redis.sections.recent}</h2>
            <p className="mt-1 text-base leading-relaxed text-fg-2">{g.recent}</p>
            <ol className="scroll-quiet mt-2 max-h-56 space-y-1 overflow-y-auto rounded-control border border-line bg-surface p-3 font-mono text-sm text-fg-2">
              {(status?.recent ?? []).slice(0, 30).map((command, i) => (
                <li key={i} className="flex gap-2 break-all">
                  <time className="shrink-0 text-muted" dateTime={command.at}>{command.at.slice(11, 19)}</time>
                  <span>{command.cmd}</span>
                </li>
              ))}
              {status && status.recent.length === 0 && <li className="font-sans">{t.redis.noRecent}</li>}
            </ol>
          </section>

          <section aria-labelledby="cli-title">
            <h2 id="cli-title" className="flex items-center gap-2 font-serif text-xl text-fg">
              <Terminal size={17} aria-hidden className="text-accent" /> {t.redis.sections.cli}
            </h2>
            <p className="mt-1 text-base leading-relaxed text-fg-2">{g.cli}</p>
            <pre className="mt-2 overflow-x-auto rounded-control border border-line bg-surface px-3 py-2 font-mono text-sm leading-relaxed text-fg-2">
              {["docker exec -it orbita-redis redis-cli", "ZCARD orbita:eph:mars", "ZRANGEBYSCORE orbita:eph:mars 1767225600000 1769904000000", "HGETALL orbita:body:jupiter", "LRANGE orbita:log 0 4"].join("\n")}
            </pre>
          </section>
        </div>
      </div>

      <div className="mt-9 grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="log-title">
          <h2 id="log-title" className="font-serif text-2xl text-fg">{t.redis.sections.log}</h2>
          <p className="mt-1 text-base leading-relaxed text-fg-2">{g.log}</p>
          <ol className="mt-3 divide-y divide-line rounded-panel border border-line bg-surface px-4 text-base">
            {(status?.log ?? []).map((entry, i) => (
              <li key={i} className="flex gap-3 py-3">
                <time className="num shrink-0 font-mono text-sm text-muted" dateTime={entry.at}>{fmt.stamp(entry.at)}</time>
                <span className="text-fg-2">{logText(entry)}</span>
              </li>
            ))}
            {status?.log?.length === 0 && <li className="py-3 text-fg-2">{t.redis.logEmpty}</li>}
          </ol>
        </section>
        <section aria-labelledby="meta-title">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="meta-title" className="font-serif text-2xl text-fg">{t.redis.sections.meta}</h2>
            <Button size="sm" onClick={reseed} disabled={busy !== null || down} icon={<RefreshCw size={13} className={busy === "seed" ? "animate-spin" : ""} />}>
              {t.redis.reseed}
            </Button>
          </div>
          <p className="mt-1 text-base leading-relaxed text-fg-2">{g.meta}</p>
          <dl className="mt-3 divide-y divide-line rounded-panel border border-line bg-surface px-4">
            {Object.entries(status?.meta ?? {}).map(([key, value]) => (
              <div key={key} className="grid gap-1 py-2 sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] sm:gap-3">
                <dt className="text-base text-fg">
                  {key in g.metaNames ? g.metaNames[key as keyof typeof g.metaNames] : key}
                  <code className="block break-all font-mono text-sm text-muted">{key}</code>
                </dt>
                <dd className="break-words font-mono text-sm leading-relaxed text-fg-2">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}

function KeyTable({ keys, ready }: { keys: KeyInfo[]; ready: boolean }) {
  const { t, fmt } = useI18n();
  const g = t.redis.guide;
  if (!ready) return <p className="mt-2 text-base text-fg-2">{g.waiting}</p>;
  if (!keys.length) return <p className="mt-2 text-base text-fg-2">{g.noKeys}</p>;
  return (
    <div className="scroll-quiet mt-2 overflow-x-auto">
      <table className="w-full min-w-[380px] text-left text-sm">
        <thead className="text-fg-2">
          <tr>
            <th scope="col" className="pb-1 font-medium">{t.redis.table.key}</th>
            <th scope="col" className="pb-1 font-medium">{t.redis.table.type}</th>
            <th scope="col" className="pb-1 text-right font-medium">{t.redis.table.size}</th>
            <th scope="col" className="pb-1 text-right font-medium">{t.redis.table.ttl}</th>
          </tr>
        </thead>
        <tbody className="num">
          {keys.map((key) => (
            <tr key={key.key} className="border-t border-line">
              <td className="max-w-[250px] break-all py-2 pr-2 font-mono text-fg">{key.key}</td>
              <td className="py-2 pr-2 text-fg-2">{key.type in g.types ? g.types[key.type as keyof typeof g.types] : key.type}</td>
              <td className="py-2 pl-2 text-right font-mono text-fg-2">{fmt.num(key.size, 6)}</td>
              <td className="py-2 pl-2 text-right text-fg-2">{key.ttl === -1 ? g.persistent : key.ttl === -2 ? g.expired : fmt.ttl(key.ttl)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
