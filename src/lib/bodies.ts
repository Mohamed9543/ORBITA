/**
 * Curated physical parameters of the Sun and the eight planets.
 *
 * Source: NASA NSSDCA planetary fact sheets, https://nssdc.gsfc.nasa.gov/planetary/factsheet/
 * (one page per body; its "Last Updated" date is kept in `sourceUpdated`). Retrieved 2026-12-19.
 *
 * Definitions are kept consistent across bodies:
 * - radiusKm: volumetric mean radius (km).
 * - massKg: mass (kg).
 * - gravityMs2: mean surface gravity; for the giant planets NASA gives it at the 1-bar level,
 *   for the Sun at the equator of the photosphere (see `gravityNote`).
 * - orbitalPeriodDays: sidereal orbit period (days); semimajorAxisKm: semimajor axis (km).
 * - rotationHours: sidereal rotation period, negative = retrograde.
 */
export type BodyId =
  | "sun"
  | "mercury"
  | "venus"
  | "earth"
  | "mars"
  | "jupiter"
  | "saturn"
  | "uranus"
  | "neptune";

export type PlanetId = Exclude<BodyId, "sun">;

export type Body = {
  id: BodyId;
  name: string;
  classification: string;
  horizonsId: string;
  radiusKm: number;
  massKg: number;
  gravityMs2: number;
  gravityNote?: string;
  escapeVelocityKms: number;
  densityKgM3: number;
  rotationHours: number;
  rotationNote?: string;
  orbitalPeriodDays: number | null;
  semimajorAxisKm: number | null;
  eccentricity: number | null;
  inclinationDeg: number | null;
  obliquityDeg: number | null;
  meanTemperatureC: number;
  temperatureNote: string;
  moons: number | null;
  atmosphere: string;
  description: string;
  sourceUrl: string;
  sourceUpdated: string;
  /** Visual-only data (never used in calculations). */
  texture: string;
  tint: string;
};

const FACT = "https://nssdc.gsfc.nasa.gov/planetary/factsheet/";

export const BODIES: Body[] = [
  {
    id: "sun",
    name: "Soleil",
    classification: "Étoile — naine jaune G2 V",
    horizonsId: "10",
    radiusKm: 695_700,
    massKg: 1.9884e30,
    gravityMs2: 274.0,
    gravityNote: "à l'équateur de la photosphère",
    escapeVelocityKms: 617.6,
    densityKgM3: 1408,
    rotationHours: 609.12,
    rotationNote: "période adoptée à 16° de latitude (rotation différentielle)",
    orbitalPeriodDays: null,
    semimajorAxisKm: null,
    eccentricity: null,
    inclinationDeg: null,
    obliquityDeg: null,
    meanTemperatureC: 5499,
    temperatureNote: "température effective 5 772 K",
    moons: null,
    atmosphere: "Photosphère : H 90,97 %, He 8,89 % ; traces d'O, C, Ne, N",
    description:
      "Il concentre 99,86 % de la masse du Système solaire. Son rayon vaut 109 fois celui de la Terre ; c'est l'origine du repère héliocentrique utilisé ici.",
    sourceUrl: `${FACT}sunfact.html`,
    sourceUpdated: "2024-05-09",
    texture: "/textures/2k_sun.jpg",
    tint: "#f6b443",
  },
  {
    id: "mercury",
    name: "Mercure",
    classification: "Planète tellurique",
    horizonsId: "199",
    radiusKm: 2439.7,
    massKg: 0.3301e24,
    gravityMs2: 3.7,
    escapeVelocityKms: 4.3,
    densityKgM3: 5429,
    rotationHours: 1407.6,
    orbitalPeriodDays: 87.969,
    semimajorAxisKm: 57.909e6,
    eccentricity: 0.2056,
    inclinationDeg: 7.004,
    obliquityDeg: 0.034,
    meanTemperatureC: 167,
    temperatureNote: "moyenne ; 590–725 K côté jour",
    moons: 0,
    atmosphere: "Exosphère ténue : sodium, magnésium, oxygène, hydrogène, potassium",
    description:
      "L'orbite la plus excentrique des planètes (e = 0,206). Trois rotations sidérales pour deux révolutions : un jour solaire y dure 176 jours terrestres.",
    sourceUrl: `${FACT}mercuryfact.html`,
    sourceUpdated: "2024-01-11",
    texture: "/textures/2k_mercury.jpg",
    tint: "#9c948c",
  },
  {
    id: "venus",
    name: "Vénus",
    classification: "Planète tellurique",
    horizonsId: "299",
    radiusKm: 6051.8,
    massKg: 4.8673e24,
    gravityMs2: 8.87,
    escapeVelocityKms: 10.36,
    densityKgM3: 5243,
    rotationHours: -5832.6,
    rotationNote: "rotation rétrograde",
    orbitalPeriodDays: 224.701,
    semimajorAxisKm: 108.21e6,
    eccentricity: 0.0068,
    inclinationDeg: 3.395,
    obliquityDeg: 177.36,
    meanTemperatureC: 464,
    temperatureNote: "en surface, pression de 92 bar",
    moons: 0,
    atmosphere: "CO₂ 96,5 %, N₂ 3,5 % ; SO₂ 150 ppm",
    description:
      "Presque la taille de la Terre, mais un effet de serre extrême la rend plus chaude que Mercure. Elle tourne à l'envers, en 243 jours.",
    sourceUrl: `${FACT}venusfact.html`,
    sourceUpdated: "2024-01-11",
    texture: "/textures/2k_venus_atmosphere.jpg",
    tint: "#d9b77c",
  },
  {
    id: "earth",
    name: "Terre",
    classification: "Planète tellurique",
    horizonsId: "399",
    radiusKm: 6371.0,
    massKg: 5.9722e24,
    gravityMs2: 9.82,
    escapeVelocityKms: 11.186,
    densityKgM3: 5513,
    rotationHours: 23.9345,
    orbitalPeriodDays: 365.256,
    semimajorAxisKm: 149.598e6,
    eccentricity: 0.0167,
    inclinationDeg: 0,
    obliquityDeg: 23.44,
    meanTemperatureC: 15,
    temperatureNote: "moyenne globale en surface",
    moons: 1,
    atmosphere: "N₂ 78,08 %, O₂ 20,95 %, Ar 0,93 % ; CO₂ 420 ppm",
    description:
      "La planète tellurique la plus dense et la référence de toutes les comparaisons. Son inclinaison de 23,4° produit les saisons.",
    sourceUrl: `${FACT}earthfact.html`,
    sourceUpdated: "2024-11-15",
    texture: "/textures/2k_earth_daymap.jpg",
    tint: "#4f86c6",
  },
  {
    id: "mars",
    name: "Mars",
    classification: "Planète tellurique",
    horizonsId: "499",
    radiusKm: 3389.5,
    massKg: 0.64169e24,
    gravityMs2: 3.73,
    escapeVelocityKms: 5.03,
    densityKgM3: 3934,
    rotationHours: 24.6229,
    orbitalPeriodDays: 686.98,
    semimajorAxisKm: 227.956e6,
    eccentricity: 0.0935,
    inclinationDeg: 1.848,
    obliquityDeg: 25.19,
    meanTemperatureC: -59,
    temperatureNote: "moyenne, ~214 K",
    moons: 2,
    atmosphere: "CO₂ 95,1 %, N₂ 2,59 %, Ar 1,94 % ; 6,4 mbar en surface",
    description:
      "Deux fois plus petite que la Terre, avec une journée presque identique (24 h 40). Sa pression de surface vaut 0,6 % de celle de la Terre.",
    sourceUrl: `${FACT}marsfact.html`,
    sourceUpdated: "2025-05-19",
    texture: "/textures/2k_mars.jpg",
    tint: "#c1653f",
  },
  {
    id: "jupiter",
    name: "Jupiter",
    classification: "Géante gazeuse",
    horizonsId: "599",
    radiusKm: 69_911,
    massKg: 1898.13e24,
    gravityMs2: 25.92,
    gravityNote: "au niveau 1 bar",
    escapeVelocityKms: 59.5,
    densityKgM3: 1326,
    rotationHours: 9.925,
    orbitalPeriodDays: 4332.589,
    semimajorAxisKm: 778.479e6,
    eccentricity: 0.0487,
    inclinationDeg: 1.304,
    obliquityDeg: 3.13,
    meanTemperatureC: -108,
    temperatureNote: "au niveau 1 bar (165 K)",
    moons: 95,
    atmosphere: "H₂ 89,8 %, He 10,2 % ; CH₄ 3 000 ppm, NH₃ 260 ppm",
    description:
      "2,5 fois la masse de toutes les autres planètes réunies. Sa rotation en moins de 10 heures est la plus rapide du Système solaire.",
    sourceUrl: `${FACT}jupiterfact.html`,
    sourceUpdated: "2024-10-02",
    texture: "/textures/2k_jupiter.jpg",
    tint: "#c9a27e",
  },
  {
    id: "saturn",
    name: "Saturne",
    classification: "Géante gazeuse",
    horizonsId: "699",
    radiusKm: 58_232,
    massKg: 568.32e24,
    gravityMs2: 11.19,
    gravityNote: "au niveau 1 bar",
    escapeVelocityKms: 35.5,
    densityKgM3: 687,
    rotationHours: 10.656,
    orbitalPeriodDays: 10_755.699,
    semimajorAxisKm: 1432.041e6,
    eccentricity: 0.052,
    inclinationDeg: 2.486,
    obliquityDeg: 26.73,
    meanTemperatureC: -139,
    temperatureNote: "au niveau 1 bar (134 K)",
    moons: 274,
    atmosphere: "H₂ 96,3 %, He 3,25 % ; CH₄ 4 500 ppm",
    description:
      "Sa densité moyenne (687 kg/m³) est inférieure à celle de l'eau. Ses anneaux, surtout de glace d'eau, s'étendent sur plus de 270 000 km.",
    sourceUrl: `${FACT}saturnfact.html`,
    sourceUpdated: "2025-03-18",
    texture: "/textures/2k_saturn.jpg",
    tint: "#d8c08a",
  },
  {
    id: "uranus",
    name: "Uranus",
    classification: "Géante de glaces",
    horizonsId: "799",
    radiusKm: 25_362,
    massKg: 86.811e24,
    gravityMs2: 9.01,
    gravityNote: "au niveau 1 bar",
    escapeVelocityKms: 21.3,
    densityKgM3: 1270,
    rotationHours: -17.24,
    rotationNote: "rotation rétrograde",
    orbitalPeriodDays: 30_685.4,
    semimajorAxisKm: 2867.043e6,
    eccentricity: 0.0469,
    inclinationDeg: 0.77,
    obliquityDeg: 97.77,
    meanTemperatureC: -197,
    temperatureNote: "au niveau 1 bar (76 K)",
    moons: 28,
    atmosphere: "H₂ 82,5 %, He 15,2 %, CH₄ 2,3 %",
    description:
      "Couchée sur son orbite (obliquité 97,8°) : chaque pôle connaît 42 ans de jour puis 42 ans de nuit. Le méthane absorbe le rouge et lui donne sa teinte.",
    sourceUrl: `${FACT}uranusfact.html`,
    sourceUpdated: "2024-10-02",
    texture: "/textures/2k_uranus.jpg",
    tint: "#9fd3d9",
  },
  {
    id: "neptune",
    name: "Neptune",
    classification: "Géante de glaces",
    horizonsId: "899",
    radiusKm: 24_622,
    massKg: 102.409e24,
    gravityMs2: 11.27,
    gravityNote: "au niveau 1 bar",
    escapeVelocityKms: 23.5,
    densityKgM3: 1638,
    rotationHours: 16.11,
    orbitalPeriodDays: 60_189.018,
    semimajorAxisKm: 4514.953e6,
    eccentricity: 0.0097,
    inclinationDeg: 1.77,
    obliquityDeg: 28.32,
    meanTemperatureC: -201,
    temperatureNote: "au niveau 1 bar (72 K)",
    moons: 16,
    atmosphere: "H₂ 80,0 %, He 19,0 %, CH₄ 1,5 %",
    description:
      "À 30 fois la distance Terre–Soleil, elle met 165 ans à boucler son orbite : elle n'en a parcouru qu'une seule depuis sa découverte en 1846.",
    sourceUrl: `${FACT}neptunefact.html`,
    sourceUpdated: "2024-10-03",
    texture: "/textures/2k_neptune.jpg",
    tint: "#4f6fd1",
  },
];

export const BODY_BY_ID = Object.fromEntries(BODIES.map((b) => [b.id, b])) as Record<BodyId, Body>;
export const PLANET_IDS = BODIES.filter((b) => b.id !== "sun").map((b) => b.id as PlanetId);
export const isBodyId = (v: unknown): v is BodyId => typeof v === "string" && v in BODY_BY_ID;

export const AU_KM = 149_597_870.7; // IAU 2012 exact definition
