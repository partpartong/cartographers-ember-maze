// Cartographer's Ember — game state, loop, movement, wisps, tools and screens.
// You are a lantern cartographer in a sunken vault: chart the maze on your map,
// gather 3 Survey Seals to unlock the EXIT gate, and beat your own timer.
import {
  FLARES_PER_VAULT,
  FLARE_DURATION_SECONDS,
  FLARE_MAP_RADIUS,
  PLAYER_STEP_SECONDS,
  SEALS_PER_VAULT,
  SEAL_SCORE,
  SPRINT_STEP_SECONDS,
  STAMINA_DRAIN_PER_SECOND,
  STAMINA_MAX,
  STAMINA_REGEN_PER_SECOND,
  THORN_SLOW_SECONDS,
  THORN_TIME_PENALTY_SECONDS,
  WISP_TIME_PENALTY_SECONDS,
} from "./config.js";
import { cellKey, generateVault, isOpenCell, shortestPath } from "./maze-gen.js";
import { seedFromUrl } from "./random.js";
import {
  drawCartographersMap,
  drawHudReadouts,
  drawStaminaAndTools,
  drawVault,
  formatTimer,
} from "./render.js";
import { createInputController } from "./input.js";
import {
  ensureAudioStarted,
  playChalkSound,
  playFlareSound,
  playFootstepSound,
  playLockedExitSound,
  playSealSound,
  playThornSound,
  playWinSound,
  playWispHitSound,
} from "./audio.js";
import { shotModeFromUrl, stageShotScene } from "./shots.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const CANVAS_WIDTH = 1280;
const CANVAS_HEIGHT = 800;
canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

const baseSeed = seedFromUrl(window.location.search);
const shotMode = shotModeFromUrl(window.location.search);

let state = createRunState(1, baseSeed, 0);
let input = null;

function createRunState(level, seed, carriedScore) {
  const vault = generateVault(level, seed);
  const fresh = {
    screen: "start",
    level,
    seed,
    vault,
    player: {
      x: vault.start.x,
      y: vault.start.y,
      renderX: vault.start.x,
      renderY: vault.start.y,
      fromX: vault.start.x,
      fromY: vault.start.y,
      moveProgress: 1,
      moveDuration: PLAYER_STEP_SECONDS,
      facing: { x: 1, y: 0 },
      lastSafeCell: { ...vault.start },
      slowSecondsLeft: 0,
      invulnerableSeconds: 0,
    },
    explored: new Set(),
    chalkMarks: new Set(),
    sealsCollected: 0,
    steps: 0,
    score: carriedScore,
    elapsedSeconds: 0,
    stamina: STAMINA_MAX,
    flaresLeft: FLARES_PER_VAULT,
    flareSecondsLeft: 0,
    message: "Find 3 Survey Seals ✦ to unlock the EXIT gate.",
    pulse: 0,
    shakeSeconds: 0,
    queuedDirection: null,
    clickPath: [],
    winSummary: null,
  };
  chartAroundPlayer(fresh, 2);
  return fresh;
}

function chartAroundCell(targetState, centerX, centerY, radius) {
  for (let y = centerY - radius; y <= centerY + radius; y++) {
    for (let x = centerX - radius; x <= centerX + radius; x++) {
      if (Math.hypot(x - centerX, y - centerY) <= radius + 0.4) {
        if (x >= 0 && y >= 0 && x < targetState.vault.width && y < targetState.vault.height) {
          targetState.explored.add(cellKey(x, y));
        }
      }
    }
  }
}

function chartAroundPlayer(targetState, radius) {
  chartAroundCell(targetState, targetState.player.x, targetState.player.y, radius);
}

function layoutView() {
  const hud = { x: 18, y: 14, width: CANVAS_WIDTH - 36, height: 62 };
  const sideX = 892;
  const sideWidth = CANVAS_WIDTH - sideX - 18;
  const mapBox = { x: sideX, y: 88, width: sideWidth, height: 402 };
  const toolsBox = { x: sideX, y: 502, width: sideWidth, height: 196 };
  const vaultArea = { x: 18, y: 88, width: sideX - 36, height: CANVAS_HEIGHT - 88 - 18 };
  const cellSize = Math.floor(Math.min(vaultArea.width / state.vault.width, vaultArea.height / state.vault.height));
  const originX = vaultArea.x + (vaultArea.width - cellSize * state.vault.width) / 2;
  const originY = vaultArea.y + (vaultArea.height - cellSize * state.vault.height) / 2;
  return { hud, mapBox, toolsBox, cellSize, originX, originY, canvasWidth: CANVAS_WIDTH, canvasHeight: CANVAS_HEIGHT };
}

function cellAtCanvasPoint(px, py) {
  const view = layoutView();
  const x = Math.floor((px - view.originX) / view.cellSize);
  const y = Math.floor((py - view.originY) / view.cellSize);
  if (x < 0 || y < 0 || x >= state.vault.width || y >= state.vault.height) return null;
  return { x, y };
}

function setMessage(text) {
  state.message = text;
}

function tryStartStep(direction) {
  const player = state.player;
  if (player.moveProgress < 1) {
    state.queuedDirection = direction;
    return false;
  }
  const nextX = player.x + direction.x;
  const nextY = player.y + direction.y;
  player.facing = { x: direction.x, y: direction.y };
  if (!isOpenCell(state.vault, nextX, nextY)) return false;
  const sprinting = input && input.isSprintHeld() && state.stamina > 1 && player.slowSecondsLeft <= 0;
  player.fromX = player.x;
  player.fromY = player.y;
  player.x = nextX;
  player.y = nextY;
  player.moveProgress = 0;
  player.moveDuration = sprinting ? SPRINT_STEP_SECONDS : PLAYER_STEP_SECONDS;
  if (player.slowSecondsLeft > 0) player.moveDuration *= 1.9;
  state.steps++;
  playFootstepSound();
  return true;
}

function onArriveAtCell() {
  const player = state.player;
  chartAroundPlayer(state, state.flareSecondsLeft > 0 ? FLARE_MAP_RADIUS : 2);
  const key = cellKey(player.x, player.y);
  const onThorn = state.vault.thorns.some((t) => t.x === player.x && t.y === player.y);
  if (onThorn && player.slowSecondsLeft <= 0) {
    state.elapsedSeconds += THORN_TIME_PENALTY_SECONDS;
    player.slowSecondsLeft = THORN_SLOW_SECONDS;
    playThornSound();
    setMessage(`Thorn snare! +${THORN_TIME_PENALTY_SECONDS}s and you limp for a moment. Mark dead ends with chalk ✕.`);
  } else if (!onThorn) {
    player.lastSafeCell = { x: player.x, y: player.y };
  }
  for (const seal of state.vault.seals) {
    if (!seal.taken && seal.x === player.x && seal.y === player.y) {
      seal.taken = true;
      state.sealsCollected++;
      state.score += SEAL_SCORE;
      playSealSound();
      if (state.sealsCollected >= SEALS_PER_VAULT) {
        setMessage("All 3 Survey Seals! The EXIT gate is OPEN — follow your map to the green gate!");
      } else {
        setMessage(`Survey Seal ${state.sealsCollected}/${SEALS_PER_VAULT} banked (+${SEAL_SCORE}). The EXIT stays locked.`);
      }
    }
  }
  if (player.x === state.vault.exit.x && player.y === state.vault.exit.y) {
    if (state.sealsCollected >= SEALS_PER_VAULT) completeVault(state);
    else {
      playLockedExitSound();
      setMessage(`The EXIT gate is locked 🔒 — ${SEALS_PER_VAULT - state.sealsCollected} Survey Seal(s) still hidden in the vault.`);
    }
  }
  void key;
}

function completeVault(targetState, options = {}) {
  const timeBonus = Math.max(100, 900 - Math.floor(targetState.elapsedSeconds) * 4);
  const stepBonus = Math.max(0, 300 - targetState.steps);
  targetState.score += timeBonus + stepBonus;
  const parSeconds = 55 + targetState.level * 35;
  const stars = targetState.elapsedSeconds <= parSeconds ? 3 : targetState.elapsedSeconds <= parSeconds * 1.7 ? 2 : 1;
  targetState.winSummary = {
    time: targetState.elapsedSeconds,
    steps: targetState.steps,
    score: targetState.score,
    stars,
    timeBonus,
    stepBonus,
    level: targetState.level,
  };
  targetState.screen = "won";
  if (!options.staged) playWinSound();
}

function updatePlayerMovement(deltaSeconds) {
  const player = state.player;
  if (player.moveProgress < 1) {
    player.moveProgress = Math.min(1, player.moveProgress + deltaSeconds / player.moveDuration);
    const t = player.moveProgress;
    const eased = t * t * (3 - 2 * t);
    player.renderX = player.fromX + (player.x - player.fromX) * eased;
    player.renderY = player.fromY + (player.y - player.fromY) * eased;
    if (player.moveProgress >= 1) {
      player.renderX = player.x;
      player.renderY = player.y;
      onArriveAtCell();
    }
    return;
  }
  const held = input ? input.currentDirection() : null;
  const direction = held || state.queuedDirection;
  state.queuedDirection = null;
  if (direction) {
    state.clickPath = [];
    tryStartStep(direction);
  } else if (state.clickPath.length) {
    const next = state.clickPath.shift();
    tryStartStep({ x: next.x - player.x, y: next.y - player.y });
  }
}

function updateWisps(deltaSeconds) {
  for (const wisp of state.vault.wisps) {
    wisp.stepCooldown -= deltaSeconds;
    // Smooth glide toward the wisp's current cell.
    wisp.renderX += (wisp.x - wisp.renderX) * Math.min(1, deltaSeconds * 7);
    wisp.renderY += (wisp.y - wisp.renderY) * Math.min(1, deltaSeconds * 7);
    if (wisp.stepCooldown > 0) continue;
    wisp.stepCooldown = 1 / wisp.speed;
    if (!wisp.path.length) {
      const target = wisp.patrolTargets[wisp.patrolIndex % wisp.patrolTargets.length];
      wisp.patrolIndex++;
      wisp.path = shortestPath(state.vault, { x: wisp.x, y: wisp.y }, target).slice(1);
    }
    const next = wisp.path.shift();
    if (next) {
      wisp.x = next.x;
      wisp.y = next.y;
    }
    // A wisp that drifts into the cartographer steals time and shoves them back.
    if (
      state.screen === "playing" &&
      wisp.x === state.player.x &&
      wisp.y === state.player.y &&
      state.player.invulnerableSeconds <= 0
    ) {
      state.elapsedSeconds += WISP_TIME_PENALTY_SECONDS;
      state.shakeSeconds = 0.45;
      state.player.invulnerableSeconds = 1.6;
      state.player.x = state.player.lastSafeCell.x;
      state.player.y = state.player.lastSafeCell.y;
      state.player.renderX = state.player.x;
      state.player.renderY = state.player.y;
      state.player.fromX = state.player.x;
      state.player.fromY = state.player.y;
      state.player.moveProgress = 1;
      state.clickPath = [];
      playWispHitSound();
      setMessage(`A patrol wisp caught you! +${WISP_TIME_PENALTY_SECONDS}s penalty — knocked back to your last safe cell.`);
    }
  }
}

function updateTimers(deltaSeconds) {
  if (state.screen !== "playing") return;
  state.elapsedSeconds += deltaSeconds;
  if (state.flareSecondsLeft > 0) {
    state.flareSecondsLeft = Math.max(0, state.flareSecondsLeft - deltaSeconds);
    chartAroundPlayer(state, FLARE_MAP_RADIUS);
  }
  if (state.player.slowSecondsLeft > 0) state.player.slowSecondsLeft -= deltaSeconds;
  if (state.player.invulnerableSeconds > 0) state.player.invulnerableSeconds -= deltaSeconds;
  const sprinting = input && input.isSprintHeld() && state.player.moveProgress < 1;
  if (sprinting) state.stamina = Math.max(0, state.stamina - STAMINA_DRAIN_PER_SECOND * deltaSeconds);
  else state.stamina = Math.min(STAMINA_MAX, state.stamina + STAMINA_REGEN_PER_SECOND * deltaSeconds);
}

function useFlare() {
  ensureAudioStarted();
  if (state.screen !== "playing") return;
  if (state.flaresLeft <= 0) {
    setMessage("No flares left this vault. Your lantern and map must do.");
    return;
  }
  state.flaresLeft--;
  state.flareSecondsLeft = FLARE_DURATION_SECONDS;
  chartAroundPlayer(state, FLARE_MAP_RADIUS);
  playFlareSound();
  setMessage("Flare lit! Ember light floods the corridors and charts your map around you.");
}

function toggleChalkAt(x, y) {
  ensureAudioStarted();
  if (state.screen !== "playing" || !isOpenCell(state.vault, x, y)) return;
  const key = cellKey(x, y);
  if (state.chalkMarks.has(key)) state.chalkMarks.delete(key);
  else state.chalkMarks.add(key);
  playChalkSound();
  setMessage("Chalk ✕ marks a dead end on the floor and on your map. Right-click again to erase.");
}

function handleClickCell(x, y) {
  if (state.screen === "start") {
    startRun();
    return;
  }
  if (state.screen !== "playing") return;
  if (x === state.player.x && y === state.player.y) return;
  const path = shortestPath(state.vault, { x: state.player.x, y: state.player.y }, { x, y }).slice(1);
  if (path.length) state.clickPath = path;
}

function startRun() {
  ensureAudioStarted();
  if (state.screen === "start") state.screen = "playing";
}

function restartVault() {
  const carried = state.screen === "won" ? state.score : 0;
  const level = state.level;
  state = createRunState(level, baseSeed, carried);
  state.screen = "playing";
  setMessage("Vault re-charted from the flooded stair. Find 3 Survey Seals ✦.");
}

function nextVault() {
  const nextLevel = state.level + 1;
  const carried = state.score;
  state = createRunState(nextLevel, baseSeed, carried);
  state.screen = "playing";
  setMessage(`Vault level ${nextLevel}: larger, darker, more wisps. Chart it, seal it, escape.`);
}

function drawTitleBar() {
  ctx.fillStyle = "#ffd34d";
  ctx.font = "bold 21px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("🔥 Cartographer's Ember", 18, 108 - 22);
  ctx.fillStyle = "#9fc3c6";
  ctx.font = "12px system-ui, sans-serif";
  ctx.fillText("Chart the sunken vault · 3 seals unlock EXIT · wisps steal time", 300, 108 - 22);
}

function drawStartOverlay() {
  ctx.fillStyle = "rgba(3,13,24,0.78)";
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const box = { x: 290, y: 120, width: 700, height: 540 };
  ctx.fillStyle = "rgba(6,24,36,0.97)";
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.width, box.height, 20);
  ctx.fill();
  ctx.strokeStyle = "#ffd34d";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd34d";
  ctx.font = "bold 52px Georgia, serif";
  ctx.fillText("Cartographer's Ember", CANVAS_WIDTH / 2, box.y + 84);
  ctx.fillStyle = "#eaf6f4";
  ctx.font = "19px system-ui, sans-serif";
  ctx.fillText("You are the lantern cartographer of a sunken vault.", CANVAS_WIDTH / 2, box.y + 126);
  ctx.font = "17px system-ui, sans-serif";
  ctx.fillStyle = "#cfe6e3";
  const lines = [
    "✎  Your map fills in as you walk — fog lifts where you explore.",
    "✦  Gather 3 Survey Seals to unlock the green EXIT gate.",
    "👻  Patrol wisps steal +5s and knock you back. Thorns cost +3s.",
    "🔥  F = flare (lights + charts a wide radius) · C / right-click = chalk ✕",
    "👣  WASD / arrows / click to move · hold Shift to sprint.",
    "⏱  The timer only rises — finish fast, in few steps, for ★★★.",
  ];
  lines.forEach((line, i) => ctx.fillText(line, CANVAS_WIDTH / 2, box.y + 182 + i * 36));
  drawButton(CANVAS_WIDTH / 2 - 130, box.y + 424, 260, 58, "▶  START MAPPING", "#ff9b3d", "#2b1503");
  ctx.fillStyle = "#9fc3c6";
  ctx.font = "13px system-ui, sans-serif";
  ctx.fillText("Seed " + baseSeed + " · add ?seed=123 to the URL for a different vault", CANVAS_WIDTH / 2, box.y + 516);
  ctx.textAlign = "left";
}

function drawButton(x, y, w, h, label, fill, ink) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.fillStyle = ink;
  ctx.font = "bold 22px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  return { x, y, w, h };
}

let startButtonBox = null;
let nextButtonBox = null;

function drawWinOverlay() {
  const summary = state.winSummary;
  if (!summary) return;
  ctx.fillStyle = "rgba(3,13,24,0.72)";
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const box = { x: 340, y: 130, width: 600, height: 520 };
  ctx.fillStyle = "rgba(6,24,36,0.97)";
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.width, box.height, 20);
  ctx.fill();
  ctx.strokeStyle = "#43e08a";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#43e08a";
  ctx.font = "bold 46px Georgia, serif";
  ctx.fillText("Vault Charted!", CANVAS_WIDTH / 2, box.y + 78);
  ctx.fillStyle = "#ffd34d";
  ctx.font = "44px system-ui, sans-serif";
  ctx.fillText("★".repeat(summary.stars) + "☆".repeat(3 - summary.stars), CANVAS_WIDTH / 2, box.y + 138);
  ctx.fillStyle = "#eaf6f4";
  ctx.font = "21px system-ui, sans-serif";
  const rows = [
    `⏱ Time:  ${formatTimer(summary.time)}`,
    `👣 Steps:  ${summary.steps}`,
    `✦ Seals:  ${SEALS_PER_VAULT} / ${SEALS_PER_VAULT}`,
    `★ Score:  ${summary.score}   (time bonus +${summary.timeBonus}, step bonus +${summary.stepBonus})`,
    `Vault level ${summary.level} complete — the next vault is larger.`,
  ];
  rows.forEach((row, i) => ctx.fillText(row, CANVAS_WIDTH / 2, box.y + 196 + i * 42));
  nextButtonBox = drawButton(CANVAS_WIDTH / 2 - 150, box.y + 424, 300, 58, "NEXT VAULT →", "#43e08a", "#06281a");
  ctx.textAlign = "left";
}

function drawScene() {
  const view = layoutView();
  ctx.save();
  if (state.shakeSeconds > 0) {
    const magnitude = state.shakeSeconds * 14;
    ctx.translate((Math.random() - 0.5) * magnitude, (Math.random() - 0.5) * magnitude);
  }
  drawVault(ctx, state, view);
  ctx.restore();
  drawHudReadouts(ctx, state, view.hud);
  drawCartographersMap(ctx, state, view.mapBox);
  drawStaminaAndTools(ctx, state, view.toolsBox);
  // Buttons row under the tools panel (DOM buttons mirror these for clicking).
  if (state.screen === "start") {
    startButtonBox = { x: CANVAS_WIDTH / 2 - 130, y: 120 + 424, w: 260, h: 58 };
    drawStartOverlay();
  } else if (state.screen === "won") {
    drawWinOverlay();
  }
}

let lastTimestamp = performance.now();
function gameLoop(timestamp) {
  const deltaSeconds = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  state.pulse += deltaSeconds;
  if (state.shakeSeconds > 0) state.shakeSeconds -= deltaSeconds;
  if (state.screen === "playing") {
    updateTimers(deltaSeconds);
    updatePlayerMovement(deltaSeconds);
    updateWisps(deltaSeconds);
  }
  drawScene();
  requestAnimationFrame(gameLoop);
}

input = createInputController(canvas, {
  onFirstInteraction: () => ensureAudioStarted(),
  onFlare: useFlare,
  onChalkAtPlayer: () => toggleChalkAt(state.player.x, state.player.y),
  onChalkAtCell: toggleChalkAt,
  onRestart: () => {
    if (state.screen !== "start") restartVault();
  },
  onConfirm: () => {
    if (state.screen === "start") startRun();
    else if (state.screen === "won") nextVault();
  },
  onClickCell: (x, y) => {
    // Overlay buttons take priority over maze clicks.
    handleClickCell(x, y);
  },
  cellAtCanvasPoint,
});

// Canvas clicks on overlay buttons (checked in raw canvas coordinates).
canvas.addEventListener("pointerdown", (event) => {
  const rect = canvas.getBoundingClientRect();
  const px = ((event.clientX - rect.left) / rect.width) * CANVAS_WIDTH;
  const py = ((event.clientY - rect.top) / rect.height) * CANVAS_HEIGHT;
  const inside = (box) => box && px >= box.x && px <= box.x + box.w && py >= box.y && py <= box.y + box.h;
  if (state.screen === "start" && inside(startButtonBox)) startRun();
  else if (state.screen === "won" && inside(nextButtonBox)) nextVault();
});

// DOM toolbar buttons (also visible in screenshots as real controls).
document.getElementById("btn-start").addEventListener("click", () => {
  if (state.screen === "start") startRun();
  else if (state.screen === "won") nextVault();
});
document.getElementById("btn-flare").addEventListener("click", useFlare);
document.getElementById("btn-chalk").addEventListener("click", () => toggleChalkAt(state.player.x, state.player.y));
document.getElementById("btn-restart").addEventListener("click", () => {
  if (state.screen !== "start") restartVault();
  else startRun();
});

if (shotMode) {
  stageShotScene(state, shotMode, { chartAroundPlayer, chartAroundCell, completeVault });
} else {
  state.screen = "start";
}
drawScene();
requestAnimationFrame(gameLoop);
