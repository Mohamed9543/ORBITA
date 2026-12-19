import { BODY_BY_ID, type BodyId } from "./bodies";

/** "du Soleil", "de la Terre", "d'Uranus", "de Mars" — French contraction of "de" + body name. */
export function de(id: BodyId) {
  if (id === "sun") return "du Soleil";
  if (id === "earth") return "de la Terre";
  const name = BODY_BY_ID[id].name;
  return /^[AEIOUÉ]/i.test(name) ? `d'${name}` : `de ${name}`;
}

/** "le Soleil", "la Terre", "Mars" — name as subject. */
export function subject(id: BodyId) {
  if (id === "sun") return "le Soleil";
  if (id === "earth") return "la Terre";
  return BODY_BY_ID[id].name;
}
