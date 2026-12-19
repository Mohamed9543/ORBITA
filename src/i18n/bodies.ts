import type { BodyId } from "@/lib/bodies";
import type { Locale } from "./config";

/**
 * Localized text of each body. Scientific values are language-independent and live in
 * src/lib/bodies.ts (seed) and in the Redis hash orbita:body:{id}; only words are translated here.
 */
export type BodyText = {
  name: string;
  classification: string;
  description: string;
  atmosphere: string;
  temperatureNote: string;
  gravityNote?: string;
  rotationNote?: string;
  /** Grammatical forms used to build natural comparison sentences. */
  subject: string; // "the Sun", "Earth" · "le Soleil", "la Terre"
  of: string; // "the Sun's", "Earth's" · "du Soleil", "de la Terre", "d'Uranus"
};

const EN: Record<BodyId, BodyText> = {
  sun: {
    name: "Sun",
    classification: "Star · G2 V yellow dwarf",
    description:
      "Holds 99.86% of the Solar System's mass. Its radius is 109 times Earth's, and it is the origin of the heliocentric frame used here.",
    atmosphere: "Photosphere: H 90.97%, He 8.89%; traces of O, C, Ne, N",
    temperatureNote: "effective temperature 5,772 K",
    gravityNote: "at the equator of the photosphere",
    rotationNote: "adopted period at 16° latitude (differential rotation)",
    subject: "the Sun",
    of: "the Sun's",
  },
  mercury: {
    name: "Mercury",
    classification: "Terrestrial planet",
    description:
      "The most eccentric planetary orbit (e = 0.206). Three sidereal rotations for every two orbits: one solar day lasts 176 Earth days.",
    atmosphere: "Thin exosphere: sodium, magnesium, oxygen, hydrogen, potassium",
    temperatureNote: "mean; 590–725 K on the day side",
    subject: "Mercury",
    of: "Mercury's",
  },
  venus: {
    name: "Venus",
    classification: "Terrestrial planet",
    description:
      "Almost Earth's size, but an extreme greenhouse effect makes it hotter than Mercury. It spins backwards, once every 243 days.",
    atmosphere: "CO₂ 96.5%, N₂ 3.5%; SO₂ 150 ppm",
    temperatureNote: "at the surface, under 92 bar of pressure",
    rotationNote: "retrograde rotation",
    subject: "Venus",
    of: "Venus's",
  },
  earth: {
    name: "Earth",
    classification: "Terrestrial planet",
    description:
      "The densest terrestrial planet and the reference for every comparison. Its 23.4° axial tilt produces the seasons.",
    atmosphere: "N₂ 78.08%, O₂ 20.95%, Ar 0.93%; CO₂ 420 ppm",
    temperatureNote: "global mean at the surface",
    subject: "Earth",
    of: "Earth's",
  },
  mars: {
    name: "Mars",
    classification: "Terrestrial planet",
    description:
      "Half Earth's size, with an almost identical day (24 h 40 min). Its surface pressure is 0.6% of Earth's.",
    atmosphere: "CO₂ 95.1%, N₂ 2.59%, Ar 1.94%; 6.4 mbar at the surface",
    temperatureNote: "mean, about 214 K",
    subject: "Mars",
    of: "Mars's",
  },
  jupiter: {
    name: "Jupiter",
    classification: "Gas giant",
    description:
      "2.5 times the mass of all the other planets combined. It rotates in under 10 hours, the fastest spin in the Solar System.",
    atmosphere: "H₂ 89.8%, He 10.2%; CH₄ 3,000 ppm, NH₃ 260 ppm",
    temperatureNote: "at the 1-bar level (165 K)",
    gravityNote: "at the 1-bar level",
    subject: "Jupiter",
    of: "Jupiter's",
  },
  saturn: {
    name: "Saturn",
    classification: "Gas giant",
    description:
      "Its mean density (687 kg/m³) is lower than that of water. Its rings, mostly water ice, span more than 270,000 km.",
    atmosphere: "H₂ 96.3%, He 3.25%; CH₄ 4,500 ppm",
    temperatureNote: "at the 1-bar level (134 K)",
    gravityNote: "at the 1-bar level",
    subject: "Saturn",
    of: "Saturn's",
  },
  uranus: {
    name: "Uranus",
    classification: "Ice giant",
    description:
      "Tipped on its side (obliquity 97.8°): each pole gets 42 years of daylight, then 42 years of night. Methane absorbs red light and gives it its colour.",
    atmosphere: "H₂ 82.5%, He 15.2%, CH₄ 2.3%",
    temperatureNote: "at the 1-bar level (76 K)",
    gravityNote: "at the 1-bar level",
    rotationNote: "retrograde rotation",
    subject: "Uranus",
    of: "Uranus's",
  },
  neptune: {
    name: "Neptune",
    classification: "Ice giant",
    description:
      "At 30 times the Earth–Sun distance, it needs 165 years to orbit the Sun: it has completed a single orbit since its discovery in 1846.",
    atmosphere: "H₂ 80.0%, He 19.0%, CH₄ 1.5%",
    temperatureNote: "at the 1-bar level (72 K)",
    gravityNote: "at the 1-bar level",
    subject: "Neptune",
    of: "Neptune's",
  },
};

const FR: Record<BodyId, BodyText> = {
  sun: {
    name: "Soleil",
    classification: "Étoile · naine jaune G2 V",
    description:
      "Il concentre 99,86 % de la masse du Système solaire. Son rayon vaut 109 fois celui de la Terre ; c'est l'origine du repère héliocentrique utilisé ici.",
    atmosphere: "Photosphère : H 90,97 %, He 8,89 % ; traces d'O, C, Ne, N",
    temperatureNote: "température effective 5 772 K",
    gravityNote: "à l'équateur de la photosphère",
    rotationNote: "période adoptée à 16° de latitude (rotation différentielle)",
    subject: "le Soleil",
    of: "du Soleil",
  },
  mercury: {
    name: "Mercure",
    classification: "Planète tellurique",
    description:
      "L'orbite la plus excentrique des planètes (e = 0,206). Trois rotations sidérales pour deux révolutions : un jour solaire y dure 176 jours terrestres.",
    atmosphere: "Exosphère ténue : sodium, magnésium, oxygène, hydrogène, potassium",
    temperatureNote: "moyenne ; 590–725 K côté jour",
    subject: "Mercure",
    of: "de Mercure",
  },
  venus: {
    name: "Vénus",
    classification: "Planète tellurique",
    description:
      "Presque de la taille de la Terre, mais un effet de serre extrême la rend plus chaude que Mercure. Elle tourne à l'envers, en 243 jours.",
    atmosphere: "CO₂ 96,5 %, N₂ 3,5 % ; SO₂ 150 ppm",
    temperatureNote: "en surface, sous une pression de 92 bar",
    rotationNote: "rotation rétrograde",
    subject: "Vénus",
    of: "de Vénus",
  },
  earth: {
    name: "Terre",
    classification: "Planète tellurique",
    description:
      "La planète tellurique la plus dense et la référence de toutes les comparaisons. L'inclinaison de son axe, 23,4°, produit les saisons.",
    atmosphere: "N₂ 78,08 %, O₂ 20,95 %, Ar 0,93 % ; CO₂ 420 ppm",
    temperatureNote: "moyenne globale en surface",
    subject: "la Terre",
    of: "de la Terre",
  },
  mars: {
    name: "Mars",
    classification: "Planète tellurique",
    description:
      "Deux fois plus petite que la Terre, avec une journée presque identique (24 h 40 min). Sa pression de surface vaut 0,6 % de celle de la Terre.",
    atmosphere: "CO₂ 95,1 %, N₂ 2,59 %, Ar 1,94 % ; 6,4 mbar en surface",
    temperatureNote: "moyenne, environ 214 K",
    subject: "Mars",
    of: "de Mars",
  },
  jupiter: {
    name: "Jupiter",
    classification: "Géante gazeuse",
    description:
      "2,5 fois la masse de toutes les autres planètes réunies. Sa rotation, en moins de 10 heures, est la plus rapide du Système solaire.",
    atmosphere: "H₂ 89,8 %, He 10,2 % ; CH₄ 3 000 ppm, NH₃ 260 ppm",
    temperatureNote: "au niveau 1 bar (165 K)",
    gravityNote: "au niveau 1 bar",
    subject: "Jupiter",
    of: "de Jupiter",
  },
  saturn: {
    name: "Saturne",
    classification: "Géante gazeuse",
    description:
      "Sa densité moyenne (687 kg/m³) est inférieure à celle de l'eau. Ses anneaux, surtout faits de glace d'eau, s'étendent sur plus de 270 000 km.",
    atmosphere: "H₂ 96,3 %, He 3,25 % ; CH₄ 4 500 ppm",
    temperatureNote: "au niveau 1 bar (134 K)",
    gravityNote: "au niveau 1 bar",
    subject: "Saturne",
    of: "de Saturne",
  },
  uranus: {
    name: "Uranus",
    classification: "Géante de glaces",
    description:
      "Couchée sur son orbite (obliquité 97,8°) : chaque pôle connaît 42 ans de jour puis 42 ans de nuit. Le méthane absorbe le rouge et lui donne sa teinte.",
    atmosphere: "H₂ 82,5 %, He 15,2 %, CH₄ 2,3 %",
    temperatureNote: "au niveau 1 bar (76 K)",
    gravityNote: "au niveau 1 bar",
    rotationNote: "rotation rétrograde",
    subject: "Uranus",
    of: "d'Uranus",
  },
  neptune: {
    name: "Neptune",
    classification: "Géante de glaces",
    description:
      "À 30 fois la distance Terre–Soleil, elle met 165 ans à boucler son orbite : elle n'en a parcouru qu'une seule depuis sa découverte en 1846.",
    atmosphere: "H₂ 80,0 %, He 19,0 %, CH₄ 1,5 %",
    temperatureNote: "au niveau 1 bar (72 K)",
    gravityNote: "au niveau 1 bar",
    subject: "Neptune",
    of: "de Neptune",
  },
};

export const BODY_TEXT: Record<Locale, Record<BodyId, BodyText>> = { en: EN, fr: FR };

const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Search matches a body's name in either language, so "Terre" finds Earth in the English interface. */
export function matchesBody(id: BodyId, query: string, locale: Locale) {
  const q = norm(query.trim());
  if (!q) return true;
  return [EN[id].name, FR[id].name, BODY_TEXT[locale][id].classification].some((s) => norm(s).includes(q));
}
