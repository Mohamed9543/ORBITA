# ORBITA — observatoire interactif du Système solaire

ORBITA is a local web application for exploring the Solar System in 3D on real NASA/JPL data. Redis stores and serves the ephemerides, the scientific profiles, the saved objects and a cache of the JPL API.

Built for TP10, part 2 (NoSQL course): a real application that uses Redis, with at least two data structures, a graphical interface and local execution. Interface in French.

## Features

| Feature | What it does | Redis behind it |
|---|---|---|
| 3D Solar System | Sun and 8 planets with textures, Saturn's rings, osculating orbits, labels, camera focus on a planet, overview reset | Sorted sets `orbita:eph:{planet}` |
| Time explorer | Date picker, play / pause / reverse, 5 speeds, 2000 → 2040 ribbon, "Aujourd'hui", UTC time, space bar = play | `ZRANGEBYSCORE` on a time window |
| Scientific profile | Radius, mass, gravity, semi-major axis, period, rotation, obliquity, temperature, moons, atmosphere, NASA source + date; live distance to the Sun and Earth | Hash `orbita:body:{id}` (`HGETALL`) |
| Compare | Two bodies, 5 measurements, discs at true common scale, linear bars, ratio + sentence + volume / weight example | Hash fields read with `HMGET` |
| Explorer | Accent-insensitive search, selection, favourites (anonymous cookie) | Set `orbita:fav:{visitor}` |
| Données & Redis | Live key inventory (type, size, TTL), counters, activity log, recent commands, refresh from JPL (cache MISS → HIT), snapshot reload | All structures |
| Fallbacks | Redis down → local JPL snapshot, clearly labelled; no WebGL → 2D orbit map (`?vue=2d` forces it) | — |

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
src/components/redis/          Données & Redis panel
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

Open http://localhost:3000. On the first API request the app loads the snapshot and the NASA profiles into Redis by itself (a lock prevents double loading). To reload on demand: the "Recharger l'instantané" button on `/donnees`, or `npm run seed` while the app runs.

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
| `orbita:body:{id}` | Hash | one field per measurement (`radius_km`, `mass_kg`, …) | `HSET`, `HGETALL`, `HMGET` | persistent |
| `orbita:fav:{visitorUUID}` | Set | saved body ids | `SADD`, `SREM`, `SMEMBERS`, `EXPIRE` (in `MULTI`) | 90 days, renewed on each change |
| `orbita:cache:horizons:{planet}:{start}:{stop}:{step}d` | String | raw JPL answer (JSON) | `GET`, `SET … EX 86400`, `TTL` | 24 h |
| `orbita:log` | List | activity events (JSON) | `LPUSH` + `LTRIM 0 99` (in `MULTI`), `LRANGE` | capped at 100 |
| `orbita:stats` | Hash | `api_calls`, `cache_hit`, `cache_miss`, `refresh_ok`, `refresh_fail` | `HINCRBY`, `HGETALL` | persistent |
| `orbita:meta` | Hash | dataset version, source, retrieval date, refresh dates | `HSET`, `HGET` | persistent |
| `orbita:lock:seed` | String | seed lock token | `SET NX EX 60`, Lua compare-and-delete | 60 s |

Persistent data survives a restart (AOF on). Cached data (`orbita:cache:*`) and favourites expire by TTL. Redis is only accessed on the server (`src/server/`, `import "server-only"`). Every API answer carries `source` (`redis` or `snapshot`), the Redis time and the exact commands executed.

## Data sources

- **Positions**: NASA/JPL Horizons API, `EPHEM_TYPE=VECTORS`, `CENTER=500@10` (Sun body centre), `REF_PLANE=ECLIPTIC`, `REF_SYSTEM=ICRF` (ecliptic and mean equinox of J2000.0), `OUT_UNITS=AU-D`, `VEC_CORR=NONE` (geometric), `TIME_TYPE=UT`. Planet centres (199…899), not barycentres. Retrieved 2026-12-19. Steps: Mercury 2 d, Venus and Earth 4 d, Mars 8 d, Jupiter 30 d, Saturn 60 d, Uranus and Neptune 90 d.
- **Physical values**: NASA NSSDCA Planetary Fact Sheets (one link and "last updated" date per body in the profile). Radius = volumetric mean radius; gravity at the 1-bar level for giant planets, at the equator for the Sun.
- **Textures**: Solar System Scope (https://www.solarsystemscope.com/textures/), CC BY 4.0, 2K versions.

ORBITA is an educational project. It is not affiliated with, nor endorsed by, NASA or JPL.

## Scientific assumptions

- **Time**: UTC, stored as Unix milliseconds. Horizons times are UT; the TT−UT difference (~69 s) is negligible at the display scale.
- **Interpolation**: cubic Hermite between two JPL samples, using their positions and velocities. Tested against held-out daily JPL positions of Mercury (the hardest case): error below 1e-5 au (~1 500 km). The app never extrapolates: outside 2000-01-01 → 2040-12-31 no position is drawn, and playback stops at the range ends.
- **Orbits**: the drawn orbit is the osculating Kepler ellipse computed from the JPL state vector at the current date (μ = k²(1 + m/M☉)). It is redrawn every 60 simulated days.
- **Frame mapping**: ecliptic (x, y, z) → scene (x, z, −y), right-handed, planets move counter-clockwise seen from ecliptic north (tested).
- **Rotation and axial tilt** in the 3D view are illustrative (spin is capped during fast playback).

## Visualization scale

A true-scale Solar System is unreadable: Neptune is 30 au away while Earth is 0.00004 au in radius. ORBITA uses two explicit views:

- **Overview (3D)**: true direction, distance compressed as 10·√r (au); planet size enlarged as 0.5·(R/R⊕)^0.45; Sun radius 2.2. The caption under the scene says "Distances compressées (racine carrée), tailles agrandies". All transforms live in `src/lib/scale.ts`; the scientific values are never modified.
- **Compare**: both discs share one true scale. A body smaller than 6 px stays at its true size and is marked by a dashed circle. Other measurements use linear bars.

## Demo

See [docs/Demo-ORBITA.md](docs/Demo-ORBITA.md) (4 minutes, real dates).

## Known limitations

- The ephemerides cover 2000 → 2040; other dates are refused with a message.
- Only the Sun and the 8 planets (no moons, dwarf planets or exoplanets).
- The live JPL refresh covers today ± 30 days; the rest comes from the committed snapshot.
- Favourites are tied to an anonymous browser cookie, not to an account.
- The 3D view needs WebGL; without it a 2D top-down map is shown.
