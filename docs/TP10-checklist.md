# TP10 partie 2 — exigences et implémentation

| Exigence (PDF, §4) | Implémentation | Vérification |
|---|---|---|
| 4.1 Application réelle utilisant Redis | Observatoire du Système solaire sur données NASA/JPL ; Redis sert positions, fiches, favoris, cache | Pages `/`, `/comparer`, `/donnees` |
| 4.2 Pourquoi Redis plutôt qu'une base relationnelle | Rapport §4 (tableau comparatif + cas où SQL est préférable) | `docs/Rapport-TP10-ORBITA.md` |
| 4.3 Au moins deux structures, rôle expliqué | Sorted set (éphémérides), Hash (fiches, stats, meta), Set (favoris), String + TTL (cache JPL), List (journal) | `tests/redis.test.ts` (4 tests), page `/donnees` |
| 4.4 Interface graphique, exécution locale | Next.js + Redis dans Docker, aucune dépendance en ligne obligatoire (`HORIZONS_LIVE=0`) | `npm run dev`, `npm run build` |
| 4.5 Rapport 1 à 3 pages | Rapport en français, 7 sections | `docs/Rapport-TP10-ORBITA.md` |
| 4.5 Code clair | Science (`src/lib`) / Redis (`src/server`) / API / UI séparés ; typecheck, lint, 12 tests | `npm run typecheck`, `npm run lint`, `npm test` |
| 4.5 Démonstration | Script de 4 min avec dates réelles, MISS → HIT en direct, redis-cli | `docs/Demo-ORBITA.md` |

Test d'acceptation (consigne §26) : deux structures ou plus utilisées par des fonctions réelles (oui : sorted set pour le temps, hash pour les fiches et la comparaison, set pour les favoris), Redis inspectable pendant la démo (page `/donnees` et redis-cli), exécution locale, rapport conforme au code.
