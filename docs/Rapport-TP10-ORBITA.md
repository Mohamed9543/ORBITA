# TP10 – Partie 2 : ORBITA, un observatoire du Système solaire appuyé sur Redis

## 1. Présentation du problème

Les éphémérides de la NASA (positions des planètes dans le temps) sont publiques, mais difficiles à exploiter pour un étudiant : l'API JPL Horizons renvoie du texte brut, limite le débit et répond en plusieurs centaines de millisecondes. Une interface qui anime le Système solaire doit pourtant obtenir, plusieurs fois par seconde, la position de huit planètes pour n'importe quelle date entre 2000 et 2040. Il faut donc un stockage local capable de servir très vite des **fenêtres de temps** et des **fiches de mesures**, et de mettre en cache les appels à la NASA.

## 2. Description de l'application

ORBITA est une application web locale (Next.js, React, three.js) qui propose :

- une **vue 3D** du Soleil et des huit planètes, positionnées à partir des données NASA/JPL, avec sélection d'une planète et déplacement de la caméra ;
- un **explorateur du temps** (date, lecture, vitesse, frise 2000 → 2040) ;
- une **fiche scientifique** par corps (rayon, masse, gravité, période, distance au Soleil et à la Terre à la date choisie) ;
- une **comparaison** de deux corps à la même échelle (ex. : le rayon de Jupiter vaut 10,97 fois celui de la Terre) ;
- des **favoris** et une page **Données & Redis** qui montre en direct les clés, les compteurs et les commandes exécutées.

## 3. Données astronomiques utilisées

- **Positions** : API NASA/JPL Horizons, vecteurs héliocentriques (centre du Soleil), plan de l'écliptique J2000, unités au et au/jour, temps UTC. Un instantané couvrant 1999-09 → 2041-04 (18 224 échantillons, récupéré le 19/12/2026) est versionné dans le projet.
- **Mesures physiques** : fiches planétaires NASA NSSDCA (rayon moyen volumétrique, masse, gravité, période sidérale, demi-grand axe…), avec la date de mise à jour de chaque fiche.
- Entre deux échantillons, la position est **interpolée** (Hermite cubique, positions + vitesses). Un test compare l'interpolation à des positions JPL journalières non utilisées : écart maximal < 10⁻⁵ au (≈ 1 500 km). Aucune position n'est extrapolée hors de la plage.
- **Échelle** : la vue 3D garde la direction réelle mais compresse les distances (racine carrée) et agrandit les planètes ; c'est indiqué sous la scène. La page Comparer, elle, dessine les deux corps à la même échelle réelle.

## 4. Justification de Redis

Les accès de l'application sont **simples, très fréquents et connus d'avance** : « les échantillons de Mars entre deux instants », « la fiche de Jupiter », « le champ rayon de la Terre et de Jupiter », « les favoris de ce visiteur ». Redis répond à ces accès en mémoire, en une seule commande, avec des structures qui correspondent directement à chaque besoin :

| Besoin | Redis | Base relationnelle |
|---|---|---|
| Fenêtre de temps triée | `ZRANGEBYSCORE` sur un sorted set, O(log N + M), déjà trié | `SELECT … WHERE t BETWEEN … ORDER BY t` : index B-tree nécessaire, accès disque possible |
| Fiche d'un objet | `HGETALL`, une clé = une fiche | jointure ou ligne large, mapping objet-relationnel |
| Cache d'API avec expiration | `SET … EX 86400`, expiration native | colonne de date + tâche de purge à écrire |
| Ensemble sans doublon par visiteur | `SADD` / `SREM`, unicité native, `EXPIRE` | table d'association + contrainte d'unicité + purge |
| Compteurs | `HINCRBY` atomique | `UPDATE … SET n = n + 1` avec verrou de ligne |

Mesuré dans l'application : une comparaison (4 commandes) prend environ **2 à 5 ms** et une fenêtre de 4 ans pour 8 planètes est lue en **un seul aller-retour** (pipeline). Redis supprime aussi un service : pas de schéma, pas de migrations, un conteneur Docker suffit.

**Limites honnêtes** : une base relationnelle serait préférable pour des analyses complexes (jointures entre missions, statistiques sur des années de mesures, requêtes ad hoc en SQL), pour des données dont l'intégrité référentielle est critique, ou pour un volume dépassant la mémoire disponible. ORBITA n'a aucun de ces besoins : environ 5 Mo de données, lues par clé ou par intervalle.

## 5. Structures Redis utilisées

| Clé | Type | Contenu | Commandes | Durée de vie |
|---|---|---|---|---|
| `orbita:eph:mars` | **Sorted set** | score = instant (ms), membre = `t\|x\|y\|z\|vx\|vy\|vz` | `ZADD`, `ZRANGEBYSCORE`, `ZREVRANGEBYSCORE … LIMIT 0 1`, `ZREMRANGEBYSCORE`, `RENAME` | persistante |
| `orbita:body:jupiter` | **Hash** | un champ par mesure (`radius_km`, `mass_kg`…) | `HSET`, `HGETALL`, `HMGET` | persistante |
| `orbita:fav:{uuid}` | **Set** | identifiants des corps enregistrés | `SADD`, `SREM`, `SMEMBERS`, `EXPIRE` (dans `MULTI`) | 90 j glissants |
| `orbita:cache:horizons:mars:2026-11-14:2027-01-25:8d` | **String** + TTL | réponse JPL brute | `GET`, `SET … EX 86400`, `TTL` | 24 h |
| `orbita:log` | **List** | journal d'activité | `LPUSH` + `LTRIM 0 99` | 100 entrées max |
| `orbita:stats`, `orbita:meta` | **Hash** | compteurs, provenance du jeu de données | `HINCRBY`, `HGETALL` | persistante |

Le **sorted set** est la structure centrale : le score étant le temps, il donne l'intervalle trié et, avec `LIMIT 0 1`, l'échantillon juste avant et juste après, nécessaires à l'interpolation. Le **hash** évite de lire une fiche entière quand la comparaison n'a besoin que d'un champ (`HMGET`). Le **set** garantit qu'un favori n'apparaît qu'une fois.

## 6. Architecture et fonctionnement

```
Navigateur (React, three.js) ──HTTP──▶ routes API Next.js (validation zod) ──▶ src/server/repo.ts ──▶ Redis 7 (Docker, AOF)
                                                                         └──▶ NASA/JPL Horizons (si cache absent)
```

1. Au premier appel, le serveur charge l'instantané JPL et les fiches NASA dans Redis : écriture dans une clé temporaire puis `RENAME` (atomique), verrou `SET NX EX`, version du jeu de données écrite en dernier.
2. Le navigateur demande des fenêtres de ±2 ans ; le serveur répond par un pipeline de 24 commandes (3 par planète). Entre deux requêtes, l'animation interpole localement : aucune requête par image.
3. « Rafraîchir depuis NASA/JPL » applique le motif **cache-aside** : `GET` sur la clé de cache ; si absente (MISS), appel JPL, puis dans une transaction `MULTI` : `SET EX`, remplacement de la fenêtre dans le sorted set, date dans `orbita:meta`. Le second clic est un HIT.
4. Chaque réponse indique sa source (`redis` ou `snapshot`), le temps Redis et la liste exacte des commandes, affichée dans l'interface.
5. Si Redis est arrêté, l'application continue avec l'instantané local et l'affiche clairement ; les favoris sont suspendus.

Le code sépare la science pure (`src/lib`), l'accès Redis (`src/server`), les routes API et l'interface. L'interface est bilingue (anglais par défaut, français) avec un thème sombre et un thème clair ; les textes traduits sont dans le code (`src/i18n`), Redis ne garde que les mesures et leur provenance. 12 tests automatisés vérifient l'analyse de la réponse JPL, la précision de l'interpolation, le sens de rotation des orbites, les rapports de comparaison et les structures Redis (sur une base de test dédiée).

## 7. Limites et perspectives

- Plage limitée à 2000–2040 ; seuls le Soleil et les huit planètes sont représentés.
- Les favoris sont liés à un cookie anonyme et non à un compte.
- Perspectives : lunes principales et planètes naines (nouveaux sorted sets), explorateur d'exoplanètes (NASA Exoplanet Archive, mis en cache dans Redis), index RediSearch pour filtrer les exoplanètes par rayon ou période.
