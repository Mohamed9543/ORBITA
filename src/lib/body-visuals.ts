import type { BodyId } from "./body-ids";

/** Presentation assets only. Scientific values and descriptions are loaded from Redis. */
export const BODY_VISUALS: Record<BodyId, { id: BodyId; texture: string; tint: string }> = {
  sun: { id: "sun", texture: "/textures/2k_sun.jpg", tint: "#f6b443" },
  mercury: { id: "mercury", texture: "/textures/2k_mercury.jpg", tint: "#9c948c" },
  venus: { id: "venus", texture: "/textures/2k_venus_atmosphere.jpg", tint: "#d9b77c" },
  earth: { id: "earth", texture: "/textures/2k_earth_daymap.jpg", tint: "#4f86c6" },
  mars: { id: "mars", texture: "/textures/2k_mars.jpg", tint: "#c1653f" },
  jupiter: { id: "jupiter", texture: "/textures/2k_jupiter.jpg", tint: "#c9a27e" },
  saturn: { id: "saturn", texture: "/textures/2k_saturn.jpg", tint: "#d8c08a" },
  uranus: { id: "uranus", texture: "/textures/2k_uranus.jpg", tint: "#9fd3d9" },
  neptune: { id: "neptune", texture: "/textures/2k_neptune.jpg", tint: "#4f6fd1" },
};
