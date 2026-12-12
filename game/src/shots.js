// Screenshot staging: ?shot=cover|map|flare|win&seed=7 poses a real mid-run
// moment (charted map, seals, timer, steps) so store images show true gameplay.
import { cellKey, shortestPath } from "./maze-gen.js";

export function shotModeFromUrl(search) {
  const mode = new URLSearchParams(search || "").get("shot");
  return ["cover", "map", "flare", "win"].includes(mode) ? mode : null;
}

// Walk the solution route in simulation: chart cells along the way, collect
// seals the route passes, and stop part-way so the map is honestly half-drawn.
export function stageShotScene(state, mode, helpers) {
  const { vault } = state;
  const route = [];
  let cursor = { ...vault.start };
  for (const seal of vault.seals) {
    route.push(...shortestPath(vault, cursor, seal).slice(1));
    cursor = { x: seal.x, y: seal.y };
  }
  route.push(...shortestPath(vault, cursor, vault.exit).slice(1));

  const fraction = mode === "map" ? 0.45 : mode === "flare" ? 0.62 : 0.78;
  const stopAt = Math.max(6, Math.floor(route.length * fraction));
  let steps = 0;
  for (let i = 0; i < stopAt && i < route.length; i++) {
    const cell = route[i];
    state.player.x = cell.x;
    state.player.y = cell.y;
    state.player.renderX = cell.x;
    state.player.renderY = cell.y;
    steps++;
    helpers.chartAroundPlayer(state, 2);
    for (const seal of vault.seals) {
      if (!seal.taken && seal.x === cell.x && seal.y === cell.y) {
        seal.taken = true;
        state.sealsCollected++;
        state.score += 250;
      }
    }
  }
  // Cover shot: guarantee two seals banked and the exit charted, so the locked
  // gate, gold seals and green EXIT all read at a glance.
  if (mode === "cover" || mode === "win") {
    while (state.sealsCollected < 2) {
      const seal = vault.seals.find((s) => !s.taken);
      if (!seal) break;
      seal.taken = true;
      state.sealsCollected++;
      state.score += 250;
    }
    helpers.chartAroundCell(state, vault.exit.x, vault.exit.y, 2);
    const remaining = vault.seals.find((s) => !s.taken);
    if (remaining) helpers.chartAroundCell(state, remaining.x, remaining.y, 1);
  }
  state.steps = steps + 14;
  state.elapsedSeconds = mode === "win" ? 96.4 : 74.6;
  state.score += 120;
  state.stamina = 72;
  state.flaresLeft = mode === "flare" ? 2 : 3;
  if (mode === "flare") {
    state.flareSecondsLeft = 3.4;
    helpers.chartAroundPlayer(state, 5);
    state.message = "Flare lit! The vault and your map flood with ember light.";
  } else if (mode === "map") {
    state.message = "Your map fills in as you walk — charted corridors stay drawn.";
  } else if (mode === "cover") {
    state.message = "Two seals banked. One more, then the EXIT gate opens.";
  }
  state.player.lastSafeCell = { x: state.player.x, y: state.player.y };
  state.explored.add(cellKey(state.player.x, state.player.y));
  if (mode === "win") {
    // A won run means every seal was banked and the gate stands open.
    for (const seal of vault.seals) seal.taken = true;
    state.sealsCollected = vault.seals.length;
    state.score = vault.seals.length * 250;
    helpers.completeVault(state, { staged: true });
  }
  state.screen = mode === "win" ? "won" : "playing";
  return state;
}
