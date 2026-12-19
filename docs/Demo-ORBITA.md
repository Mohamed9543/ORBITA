# Script de démonstration ORBITA (≈ 4 min 30)

## Avant la séance

```powershell
docker compose up -d redis
npm run dev
```

- Ouvrir http://localhost:3000 dans un onglet et http://localhost:3000/donnees dans un second. L'interface s'ouvre en anglais : cliquer **FR** dans l'en-tête (le choix est mémorisé).
- Dans un terminal : `docker exec -it orbita-redis redis-cli`.
- Sans réseau le jour J : mettre `HORIZONS_LIVE=0` dans `.env.local` (l'étape 7 montrera alors le HIT seulement si le MISS a été fait avant, avec réseau).
- Le cache JPL expire au bout de 24 h : le premier clic de l'étape 7 le jour J sera bien un MISS.

## Déroulé

| # | Durée | Action | À dire |
|---|---|---|---|
| 1 | 20 s | Page d'accueil, vue d'ensemble | « Les positions sont celles de la NASA/JPL pour aujourd'hui, lues dans Redis. Les distances sont compressées pour que Neptune tienne à l'écran, c'est écrit sous la scène. » |
| 2 | 30 s | Explorateur → **Saturne** | La caméra se déplace, la fiche s'ouvre. « Ces mesures viennent du hash `orbita:body:saturn` : une clé par planète, un champ par mesure. » Montrer *Satellites connus : 274* et la source NASA. |
| 3 | 20 s | Ouvrir *Propriétés physiques*, puis le bouton ⓘ de *Masse* | La définition et l'unité s'affichent. |
| 4 | 40 s | Date : **27/08/2003**, sélectionner **Mars** | La Terre et Mars sont alignées. Distance à la Terre : **0,3727 au** (55,76 millions de km), la plus faible depuis 60 000 ans. « Ce chiffre vient des vecteurs JPL interpolés, pas d'une animation. » |
| 5 | 30 s | Espace (lecture), vitesse *1 mois / s*, puis pause | Les planètes intérieures tournent plus vite. « Le navigateur charge des fenêtres de 4 ans avec `ZRANGEBYSCORE`, puis interpole localement : aucune requête par image. » |
| 6 | 40 s | *Comparer* → **Terre / Jupiter** | Rapport **10,97 ×**, volume **≈ 1 321 Terres**. Onglet *Gravité* : 2,64 ×. Montrer sous le rapport les commandes `HMGET` et le temps Redis (quelques ms). |
| 7 | 50 s | *Données & Redis* → Mars → **Rafraîchir** deux fois | 1ᵉʳ clic : **Cache MISS**, appel JPL, écriture `SET … EX 86400` + `ZADD`. 2ᵉ clic : **Cache HIT**. Les compteurs et le taux de hit changent. Montrer le tableau des structures (sorted set, hash, set, string avec TTL, list). |
| 8 | 30 s | Terminal redis-cli | `ZCARD orbita:eph:mars` → 1903 · `HGET orbita:body:jupiter radius_km` → 69911 · `KEYS orbita:cache:*` puis `TTL <clé>` · après avoir mis une étoile : `KEYS orbita:fav:*` puis `SMEMBERS <clé>`. |
| 9 | 20 s | Sur une planète sélectionnée : **EN/FR** puis le bouton de thème | La langue et le thème changent sans perdre la planète, la date ni la lecture. La scène reste sombre dans les deux thèmes. « Les textes traduits ne touchent pas Redis : seules les mesures y sont stockées. » |
| 10 | 20 s | (Option) `docker stop orbita-redis`, recharger | Bandeau « Redis indisponible : instantané JPL local », l'observatoire continue. `docker start orbita-redis` pour revenir. |

## Questions probables

- **Pourquoi pas SQL ?** Accès par clé et par intervalle de temps uniquement, données en mémoire (~5 Mo), expiration native pour le cache et les favoris, compteurs atomiques. SQL serait préférable pour des analyses croisées ou des volumes supérieurs à la mémoire.
- **Les données sont-elles exactes ?** Positions JPL Horizons (DE441) ; interpolation testée < 10⁻⁵ au contre des positions JPL journalières.
- **Que se passe-t-il si Redis tombe ?** Étape 10.
