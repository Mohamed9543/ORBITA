# ORBITA — Architecture spec (v1)

ORBITA is a local web observatory (Next.js 16 App Router + React Three Fiber + Redis) for exploring the
Sun and the eight planets: where they are at a given date, how they differ physically, and how they compare
in scale. It is the TP10 Part 2 deliverable (NoSQL course): Redis must be central, with at least two data
structures used by real features, and the whole thing must run locally.

## 1. Scope

In scope (v1)
- 3D solar system (Sun + 8 planets), orbits, labels, click/keyboard selection, camera focus/reset.
- Time explorer: UTC date, play/pause, speed, scrubber, "now". Range: 2000-01-01 → 2040-12-31 UTC.
- Scientific profile per body (NASA NSSDCA fact sheets, curated locally with source + retrieval date).
- Compare two bodies on one metric (radius, mass, gravity, orbital period, semimajor axis), true-proportional view.
- Searchable object browser; saved objects ("favoris") per visitor.
- Redis panel ("Données & Redis"): key inventory, cache hit/miss, latest commands, live refresh from JPL.
- Offline demo: everything works from the committed snapshot when JPL is unreachable.

Out of scope (v1): exoplanets, moons, dwarf planets, accounts/auth, deployment.

## 2. Data sources

| Data | Source | How |
|---|---|---|
| Positions | NASA/JPL Horizons API, `EPHEM_TYPE=VECTORS` | `scripts/fetch-ephemerides.mjs` → `data/ephemeris-snapshot.json` (committed) |
| Physical params | NASA NSSDCA planetary fact sheets (per-planet pages, "Last Updated" dates recorded) | hand-curated `src/lib/bodies.ts` |
| Textures | Solar System Scope, CC BY 4.0 (2K) | `public/textures/`, attribution in UI + README |

Horizons query (per planet): `COMMAND='{199..899}'`, `CENTER='500@10'` (Sun body center),
`REF_PLANE='ECLIPTIC'`, `REF_SYSTEM='ICRF'` → frame = ecliptic of J2000.0, `OUT_UNITS='AU-D'`,
`VEC_TABLE='2'` (x,y,z,vx,vy,vz), `VEC_CORR='NONE'` (geometric), `TIME_TYPE='UT'` (time tags in UTC).
Targets are planet *centers* (199…899), never system barycenters (1…9). The Sun is drawn at the origin
(heliocentric frame); its ~0.01 AU motion around the barycenter is therefore not shown — documented.

Sampling step per planet (chosen so cubic Hermite error stays far below display resolution):
Mercury 2 d, Venus 4 d, Earth 4 d, Mars 8 d, Jupiter 30 d, Saturn 60 d, Uranus 90 d, Neptune 90 d.
≈ 17.6 k samples total for 41 years.

## 3. Redis data model (the core of the TP)

Prefix `orbita:`. Server-only access (ioredis), one shared connection per process.

| # | Type | Key | Content | Commands | Lifetime |
|---|---|---|---|---|---|
| 1 | **Sorted set** | `orbita:eph:{body}` | member = `"{t}|x|y|z|vx|vy|vz"` (t = epoch ms UTC), score = t | `ZADD`, `ZRANGEBYSCORE key from to`, `ZCARD`, prev/next sample via `ZREVRANGEBYSCORE … LIMIT 0 1` | persistent (rebuildable from snapshot) |
| 2 | **Hash** | `orbita:body:{body}` | physical profile fields (radius_km, mass_kg, gravity_ms2, …, source, source_date) | `HSET`, `HGETALL` (profile), `HMGET` (comparison: only the needed fields of 2 bodies) | persistent (seeded) |
| 3 | **Set** | `orbita:fav:{visitorId}` | ids of saved bodies | `SADD`, `SREM`, `SMEMBERS`, `SISMEMBER` | persistent, `EXPIRE` 90 d refreshed on write |
| 4 | **String + TTL** | `orbita:cache:horizons:{body}:{start}:{stop}:{step}` | raw normalized JSON of a live Horizons response | `SET … EX 86400`, `GET`, `TTL` | transient, 24 h |
| 5 | **List** (capped) | `orbita:log` | JSON activity events (seed, refresh, cache hit/miss) | `LPUSH`, `LTRIM 0 99`, `LRANGE 0 19` | transient-ish, capped at 100 |
| – | Hash | `orbita:meta` | dataset provenance: source, retrieved_at, range, frame, units, seeded_at | `HSET`, `HGETALL` | persistent |

Why a sorted set for ephemerides: the dominant query is "all samples of body B between t1 and t2", which is
exactly `ZRANGEBYSCORE` (O(log N + M)), ordered by time, no index to maintain. The scrubber asks for a
window of ±18 months around the selected date for all 8 bodies in **one pipeline** (8 commands, 1 round trip).

Visitor identity: random UUID in an httpOnly cookie `orbita_vid` (SameSite=Lax), set by middleware-free logic
in the favorites route. No PII.

## 4. Data flow

1. `npm run seed` (and lazy self-seed on first API call when `orbita:meta` is absent): load snapshot →
   `ZADD` per body (pipelined, chunks of 1000) + `HSET` profiles + `HSET orbita:meta` + log event.
2. `GET /api/ephemeris?from=ISO&to=ISO` → validate (zod, inside 2000–2040, span ≤ 4 y) → pipeline
   `ZRANGEBYSCORE` × 8 → returns `{ bodies: { earth: [[t,x,y,z,vx,vy,vz],…] }, source: "redis"|"snapshot", redisMs }`.
3. Client keeps the current window in a ref (not React state); each frame computes positions by
   **cubic Hermite interpolation** between the two bracketing samples (positions + velocities from JPL),
   time converted to days. When the playhead nears a window edge, the next window is prefetched.
4. `GET /api/bodies` → pipeline `HGETALL` × 9. `GET /api/compare?a=&b=&metric=` → `HMGET` both → ratio
   computed server-side from stored values (no rounding before division).
5. `GET/POST/DELETE /api/favorites` → Set ops on `orbita:fav:{vid}`.
6. `POST /api/horizons/refresh {body}` (Redis panel): cache key check → `GET` hit returns cached;
   miss → fetch Horizons (8 s timeout, validated parse of `$$SOE…$$EOE`) → `SET EX` + `ZADD` new samples
   (same member format, idempotent) → log. `HORIZONS_LIVE=0` disables it.
7. `GET /api/redis/status` → `PING` latency, key inventory (`SCAN MATCH orbita:*` + `TYPE` + `TTL`),
   sizes (`ZCARD`, `SCARD`, `HLEN`, `LLEN`), last 20 log events, dataset meta.

## 5. Failure modes

- Redis down: API routes catch connection errors; ephemeris/bodies fall back to the in-process snapshot
  with `source: "snapshot"` + `redis: "down"`; UI shows a persistent banner "Redis indisponible — données
  de l'instantané local". Favorites return 503 with a clear message; the button is disabled.
- Date outside 2000–2040: client clamps the scrubber; API answers 422; UI states "hors de la plage d'éphémérides".
  Positions are never extrapolated.
- Horizons down / timeout / unexpected format: refresh returns 502 with reason; existing data unaffected.
- WebGL unavailable: 2D top-down SVG orbit view (same interpolated positions) + browser + profiles still work.

## 6. Visualization scale (kept separate from science)

Science layer stores true values (AU, km, kg). Display transforms live in `src/lib/scale.ts` only:
- Overview: distance `d_display = k · d_AU^0.5` (sqrt compression, labelled "distances compressées"), true
  direction preserved; planet radii enlarged with a log mapping (labelled "tailles agrandies").
- Compare mode: **true proportional** radii (Earth vs Jupiter = 1 : 10.97), optional "log" toggle clearly labelled.
- Orbits drawn from the sampled ephemeris itself (one orbital period of real samples), so drawn paths and
  positions use the same transform.

## 7. UI (French)

Header (ORBITA, modes: Système solaire / Comparer / Données & Redis) · full-bleed canvas · left drawer
"Explorateur" (search, list, favoris) · right "Profil scientifique" (collapsible) · bottom "Contrôle du temps".
Mobile: canvas first; explorer and profile become bottom sheets; time bar stays docked.
Accessible list mirrors the canvas: every action available without the canvas.

## 8. Testing

Vitest: Hermite interpolation against held-out JPL samples (error < 1e-5 AU for Mercury), Horizons text
parser on a recorded fixture, ratio calculation, Redis repo integration against the docker Redis (db 15).
Browser: main journey via the built-in browser (select Saturn, change date, play, compare Earth/Jupiter,
favorite, Redis panel), desktop + mobile viewport.
