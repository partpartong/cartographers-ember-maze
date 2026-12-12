// Cartographer's Ember — shared tuning constants for the sunken vault.
export const GAME_TITLE = "Cartographer's Ember";
export const SEALS_PER_VAULT = 3;
export const SEAL_SCORE = 250;
export const WISP_TIME_PENALTY_SECONDS = 5;
export const THORN_TIME_PENALTY_SECONDS = 3;
export const FLARES_PER_VAULT = 3;
export const FLARE_DURATION_SECONDS = 4;
export const FLARE_MAP_RADIUS = 5;
export const LANTERN_RADIUS = 2.6;
export const FLARE_RADIUS = 6.5;
export const PLAYER_STEP_SECONDS = 0.16;
export const SPRINT_STEP_SECONDS = 0.09;
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN_PER_SECOND = 34;
export const STAMINA_REGEN_PER_SECOND = 22;
export const THORN_SLOW_SECONDS = 1.1;

// Vault dimensions grow with depth; odd sizes keep a clean cell lattice.
export function vaultSizeForLevel(level) {
  const width = Math.min(31, 17 + (level - 1) * 4);
  const height = Math.min(23, 13 + (level - 1) * 3);
  return { width: width % 2 ? width : width + 1, height: height % 2 ? height : height + 1 };
}

export function wispCountForLevel(level) {
  return Math.min(6, 1 + level);
}

export function thornCountForLevel(level, openCells) {
  return Math.min(Math.floor(openCells * 0.07), 8 + level * 4);
}

export const PALETTE = {
  deepWater: "#071826",
  wallTop: "#2f8a9c",
  wallFace: "#1a5468",
  wallEdge: "#45a8ba",
  floorSand: "#8a6b48",
  floorSandDark: "#755737",
  floorSeen: "#a17c52",
  ember: "#ff9b3d",
  emberCore: "#ffe3a3",
  sealGold: "#ffd34d",
  exitGreen: "#43e08a",
  exitLocked: "#7a8b7f",
  wisp: "#b9a7ff",
  thorn: "#d95d6a",
  ink: "#eaf6f4",
  muted: "#9fc3c6",
  panel: "rgba(6, 24, 36, 0.92)",
};
