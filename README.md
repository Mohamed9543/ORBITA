# ORBITA — observatoire interactif du Système solaire

ORBITA is a local web application for exploring the Solar System in 3D on real NASA/JPL data. Redis stores and serves the ephemerides, the scientific profiles, the saved objects and a cache of the JPL API.

Built for TP10, part 2 (NoSQL course): a real application that uses Redis, with at least two data structures, a graphical interface and local execution. Interface in English (default) and French, with dark and light themes.

## Features

| Feature | What it does | Redis behind it |
|---|---|---|
| 3D Solar System | Sun and 8 planets with textures, Saturn's rings, osculating orbits, labels, camera focus on a planet, overview reset | Sorted sets `orbita:eph:{planet}` |
| Time explorer | Date picker, play / pause / reverse, 5 speeds, 2000 → 2040 ribbon, "Today", UTC time, playing / paused / loading / at-limit states, space bar = play | `ZRANGEBYSCORE` on a time window |
| Scientific profile | Radius, mass, gravity, semi-major axis, period, rotation, obliquity, temperature, moons, atmosphere, NASA source + date; live distance to the Sun and Earth | Hash `orbita:body:{id}` (`HGETALL`) |
| Compare | Two bodies, 5 measurements, presets, swap, deep links, true-scale discs, ratios and saved comparisons | Hash fields read with `HMGET`; result cache and a sorted set for saved comparisons |
| Explorer | Accent-insensitive search in both languages, favourites and recent selections; a drawer on small screens | Set `orbita:fav:{visitor}` and sorted set `orbita:recent:{visitor}` |
| Data & Redis | Live key inventory (type, size, TTL), counters, activity log, recent commands, refresh from JPL (cache MISS → HIT), snapshot reload | All structures |
| Availability | Redis is required for scientific data and saved selections. Without WebGL, a 2D orbit map uses the same Redis data (`?vue=2d` forces it). | Redis required |

## Stack

Next.js 16 (App Router, route handlers) · React 19 · TypeScript · Tailwind CSS 4 · three.js + @react-three/fiber + drei · ioredis · zod · Vitest · Redis 7 (Docker).

## Project structure

```
data/ephemeris-snapshot.json   JPL Horizons vectors 1999-09 → 2041-04 (committed, with provenance)
scripts/fetch-ephemerides.mjs  Re-downloads the snapshot from Horizons
scripts/seed.mjs               Asks the running app to reload the snapshot into Redis
src/lib/                       Pure science: bodies (NASA values), ephemeris (Hermite, orbits), scale, metrics
src/server/                    Server only: redis client, keys, repo (all Redis access), horizons client, API envelope, command trace
src/app/api/                   Route handlers (validated with zod)
src/components/scene/          3D scene (react-three-fiber)
src/components/observatory/    Explorer, Inspector, TimeBar, 2D fallback
src/components/compare/        Comparison page
src/components/redis/          Data & Redis panel
src/components/ui/             Header, shared controls (Button, IconButton, SelectField, Segmented…)
src/components/providers/      Language + theme provider
src/i18n/                      EN/FR messages, localized planet texts, Intl formatters, server locale
tests/                         Vitest: science (parser, interpolation, frames, ratios) + Redis integration (db 15)
docs/                          SPEC, French TP report, demo script, TP10 checklist
```

## Run it locally

Prerequisites: Node.js 20+, npm, Docker Desktop.

```powershell
npm install
copy .env.example .env.local
docker compose up -d redis
npm run dev
```

Open http://localhost:3000. On the first API request the app imports the snapshot and NASA profiles into Redis (a lock prevents double loading). Existing datasets are upgraded with missing translation and sampling fields. To reload on demand, use the reload button on `/data` or `npm run seed` while the app runs. If Redis is unavailable, the app shows a connection screen and retries automatically. The old snapshot fallback is retained in comments and helper functions for reference; runtime requests never serve it.

Optional Redis GUI: `docker compose --profile inspect up -d`, then http://localhost:5540 (host `orbita-redis`, port 6379).

Production build: `npm run build` then `npm start`.

### Environment variables

| Variable | Default | Role |
|---|---|---|
| `REDIS_URL` | `redis://localhost:6380` | Redis instance (Docker maps 6380 → 6379 to avoid another local Redis) |
| `HORIZONS_LIVE` | `1` | `0` forbids any call to JPL: refreshes answer only from the Redis cache (offline demo) |

### Checks

```powershell
npm run typecheck
npm run lint
npm test
```

`npm test` runs 12 tests. The Redis integration tests use database 15 of the local Redis (`REDIS_TEST_URL` to override) and empty it before and after; they are skipped if Redis is not running.

## Redis data model

| Key | Type | Content | Commands | Lifetime |
|---|---|---|---|---|
| `orbita:eph:{planet}` | Sorted set | score = time (Unix ms), member = `t\|x\|y\|z\|vx\|vy\|vz` (au, au/day) | `ZADD`, `ZRANGEBYSCORE`, `ZREVRANGEBYSCORE … LIMIT 0 1` (bracket samples), `ZREMRANGEBYSCORE`, `RENAME` | persistent |
| `orbita:body:{id}` | Hash | measurements, English and French descriptions, and sampling metadata | `HSET`, `HGETALL`, `HMGET` | persistent |
| `orbita:fav:{visitorUUID}` | Set | saved body ids | `SADD`, `SREM`, `SMEMBERS`, `EXPIRE` (in `MULTI`) | 90 days, renewed on each change |
| `orbita:comparisons:{visitorUUID}` | Sorted set | 12 most recently saved comparisons, ordered by save time | `ZADD`, `ZREVRANGE`, `ZREM`, `ZREMRANGEBYRANK` | 90 days, renewed on save |
| `orbita:recent:{visitorUUID}` | Sorted set | 8 most recently selected bodies, ordered by selection time | `ZADD`, `ZREVRANGE`, `ZREMRANGEBYRANK` | 90 days, renewed on selection |
| `orbita:cache:compare:{a}:{b}:{metric}` | String | comparison result | `GET`, `SET … EX 900` | 15 min |
| `orbita:cache:horizons:{planet}:{start}:{stop}:{step}d` | String | raw JPL answer (JSON) | `GET`, `SET … EX 86400`, `TTL` | 24 h |
| `orbita:log` | List | activity events (JSON: type, French fallback text, structured `data` the UI renders in the visitor's language) | `LPUSH` + `LTRIM 0 99` (in `MULTI`), `LRANGE` | capped at 100 |
| `orbita:stats` | Hash | `api_calls`, `cache_hit`, `cache_miss`, `refresh_ok`, `refresh_fail` | `HINCRBY`, `HGETALL` | persistent |
| `orbita:meta` | Hash | dataset version, source, retrieval date, refresh dates | `HSET`, `HGET` | persistent |
| `orbita:lock:seed` | String | seed lock token | `SET NX EX 60`, Lua compare-and-delete | 60 s |

Persistent data survives a restart (AOF on). Caches and visitor data expire by TTL. Redis is only accessed on the server (`src/server/`, `import "server-only"`). Data responses include `source: "redis"`, the Redis time and the commands executed. The committed snapshot is an import source for initial setup and explicit reloads, never a runtime substitute for Redis.

## Data sources

- **Positions**: NASA/JPL Horizons API, `EPHEM_TYPE=VECTORS`, `CENTER=500@10` (Sun body centre), `REF_PLANE=ECLIPTIC`, `REF_SYSTEM=ICRF` (ecliptic and mean equinox of J2000.0), `OUT_UNITS=AU-D`, `VEC_CORR=NONE` (geometric), `TIME_TYPE=UT`. Planet centres (199…899), not barycentres. Retrieved 2026-12-19. Steps: Mercury 2 d, Venus and Earth 4 d, Mars 8 d, Jupiter 30 d, Saturn 60 d, Uranus and Neptune 90 d.
- **Physical values**: NASA NSSDCA Planetary Fact Sheets (one link and "last updated" date per body in the profile). Radius = volumetric mean radius; gravity at the 1-bar level for giant planets, at the equator for the Sun.
- **Planet textures**: Solar System Scope (https://www.solarsystemscope.com/textures/), CC BY 4.0, 2K versions.
- **Sky**: [NASA Scientific Visualization Studio, Deep Star Maps 2020](https://science.nasa.gov/svs/deep-star-maps-2020/), visualization by Ernie Wright, using Hipparcos, Tycho and ESA Gaia DR2 catalogs. The celestial map is tone-mapped and compressed to WebP for the viewport. Desktop uses 8K where supported and smaller devices use 4K.

ORBITA is an educational project. It is not affiliated with, nor endorsed by, NASA or JPL.

## Scientific assumptions

- **Time**: UTC, stored as Unix milliseconds. Horizons times are UT; the TT−UT difference (~69 s) is negligible at the display scale.
- **Interpolation**: cubic Hermite between two JPL samples, using their positions and velocities. Tested against held-out daily JPL positions of Mercury (the hardest case): error below 1e-5 au (~1 500 km). The app never extrapolates: outside 2000-01-01 → 2040-12-31 no position is drawn, and playback stops at the range ends.
- **Orbits**: the drawn orbit is the osculating Kepler ellipse computed from the JPL state vector at the current date (μ = k²(1 + m/M☉)). It is redrawn every 60 simulated days.
- **Frame mapping**: ecliptic (x, y, z) → scene (x, z, −y), right-handed, planets move counter-clockwise seen from ecliptic north (tested).
- **Rotation and axial tilt** in the 3D view are illustrative (spin is capped during fast playback).

## Visualization scale

A true-scale Solar System is unreadable: Neptune is 30 au away while Earth is 0.00004 au in radius. ORBITA uses two explicit views:

- **Overview (3D)**: true direction, distance compressed as 10·√r (au); planet size enlarged as 0.5·(R/R⊕)^0.45; Sun radius 2.2. The caption under the scene says so ("Distances compressed (square root), sizes enlarged"). All transforms live in `src/lib/scale.ts`; the scientific values are never modified.
- **Compare**: both discs share one true scale. A body smaller than 6 px stays at its true size and is marked by a dashed circle. Other measurements use linear bars.

## Language and theme

- **Language**: English by default, French with the EN/FR switch in the header. The choice is stored in the `orbita-lang` cookie, read on the server, so the first HTML is already in the right language (`<html lang>`, page titles). Switching keeps the selected planet, the camera, the date and playback.
- **Localized content**: interface strings live in `src/i18n/messages/{en,fr}.ts` (one typed object; French must match the English keys). Planet names, classifications and descriptions are in `src/i18n/bodies.ts`, keyed by body id. Redis keeps the numbers and provenance; the French text fields seeded earlier stay in the hashes untouched, so no reseed was needed. Numbers, dates and units go through `Intl` (`en-GB`, `fr-FR`).
- **Theme**: dark or light with the header toggle. The OS preference applies until the visitor picks one (stored in `localStorage`, key `orbita-theme`). An inline script sets `data-theme` before the first paint, so there is no flash of the wrong theme. Colours are semantic tokens in `src/app/globals.css` (`page`, `surface`, `raised`, `line`, `fg`, `fg-2`, `muted`, `accent`…), redefined for the light theme.

### Design decisions

- The 3D viewport stays dark in both themes: space is dark, and switching never recreates textures or the WebGL context.
- The camera frames the free area between the panels (`setViewOffset` from measured insets), so a selected planet is never hidden behind the profile or the time controls.
- Planet labels never overlap: the selection wins, then the Sun and the planets most visitors look for; hidden labels stay reachable through the explorer.
- On phones the planet list is a drawer and the profile is a collapsible sheet above the time controls.
- Reduced motion turns off camera easing and planet spin.

## Demo

See [docs/Demo-ORBITA.md](docs/Demo-ORBITA.md) (4 minutes, real dates).

## Known limitations

- The ephemerides cover 2000 → 2040; other dates are refused with a message.
- Only the Sun and the 8 planets (no moons, dwarf planets or exoplanets).
- The live JPL refresh covers today ± 30 days; the rest is served from the seeded Redis dataset.
- Favourites, saved comparisons and recent selections are tied to an anonymous browser cookie, not an account.
- The 3D view needs WebGL; without it a 2D top-down map is shown.
