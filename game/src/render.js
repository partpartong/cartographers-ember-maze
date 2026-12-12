// Canvas rendering: the vault maze, lantern light, HUD readouts and the
// fog-of-war Cartographer's Map that fills in as the player explores.
import { FLARE_RADIUS, LANTERN_RADIUS, PALETTE, SEALS_PER_VAULT, STAMINA_MAX } from "./config.js";
import { cellKey, isOpenCell } from "./maze-gen.js";

export function formatTimer(totalSeconds) {
  const whole = Math.floor(totalSeconds);
  const minutes = Math.floor(whole / 60);
  const seconds = whole % 60;
  const tenths = Math.floor((totalSeconds - whole) * 10);
  return String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0") + "." + tenths;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawWallCell(ctx, px, py, size, seedValue) {
  ctx.fillStyle = PALETTE.wallFace;
  ctx.fillRect(px, py, size, size);
  ctx.fillStyle = PALETTE.wallTop;
  ctx.fillRect(px + 1, py + 1, size - 2, Math.max(3, size * 0.34));
  ctx.strokeStyle = PALETTE.wallEdge;
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, size - 1, size - 1);
  // Deterministic stone speckle so walls read as carved blocks, not flat tiles.
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  const sx = px + ((seedValue * 37) % Math.max(2, size - 6)) + 2;
  const sy = py + ((seedValue * 53) % Math.max(2, size - 6)) + 2;
  ctx.fillRect(sx, sy, 3, 2);
}

function drawFloorCell(ctx, px, py, size, explored, seedValue) {
  ctx.fillStyle = explored ? PALETTE.floorSeen : PALETTE.floorSand;
  if ((seedValue + ((px / size) | 0)) % 3 === 0) ctx.fillStyle = PALETTE.floorSandDark;
  ctx.fillRect(px, py, size, size);
  ctx.strokeStyle = "rgba(40,26,12,0.35)";
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, size - 1, size - 1);
}

function drawExitGate(ctx, px, py, size, unlocked, pulse) {
  const cx = px + size / 2;
  const cy = py + size / 2;
  const glow = unlocked ? 0.55 + Math.sin(pulse * 4) * 0.2 : 0.16;
  const gradient = ctx.createRadialGradient(cx, cy, 2, cx, cy, size * 1.15);
  gradient.addColorStop(0, unlocked ? `rgba(67,224,138,${glow})` : `rgba(150,170,155,${glow})`);
  gradient.addColorStop(1, "rgba(67,224,138,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(px - size * 0.6, py - size * 0.6, size * 2.2, size * 2.2);
  ctx.fillStyle = unlocked ? PALETTE.exitGreen : "#9db8a4";
  roundRect(ctx, px + size * 0.1, py + size * 0.04, size * 0.8, size * 0.92, size * 0.3);
  ctx.fill();
  ctx.strokeStyle = PALETTE.exitGreen;
  ctx.lineWidth = Math.max(2, size * 0.06);
  ctx.stroke();
  ctx.fillStyle = "#06281a";
  roundRect(ctx, px + size * 0.24, py + size * 0.18, size * 0.52, size * 0.78, size * 0.22);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = `bold ${Math.max(10, size * 0.36)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(unlocked ? "EXIT" : "🔒", cx, cy - size * 0.04);
  // Bold EXIT pill under the gate so the goal reads even while locked.
  const pillW = size * 1.05;
  const pillH = Math.max(14, size * 0.34);
  ctx.fillStyle = unlocked ? PALETTE.exitGreen : "#14532d";
  roundRect(ctx, cx - pillW / 2, py + size * 1.02, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = `bold ${Math.max(9, size * 0.26)}px system-ui, sans-serif`;
  ctx.fillText("EXIT →", cx, py + size * 1.02 + pillH / 2 + 1);
  ctx.textBaseline = "alphabetic";
}

function drawSeal(ctx, px, py, size, pulse) {
  const cx = px + size / 2;
  const cy = py + size / 2 + Math.sin(pulse * 3 + px) * size * 0.05;
  const radius = size * 0.3;
  const gradient = ctx.createRadialGradient(cx, cy, 1, cx, cy, size * 0.85);
  gradient.addColorStop(0, "rgba(255,211,77,0.75)");
  gradient.addColorStop(1, "rgba(255,211,77,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(px - size * 0.4, py - size * 0.4, size * 1.8, size * 1.8);
  ctx.fillStyle = PALETTE.sealGold;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#9a6b00";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#7a5200";
  ctx.font = `bold ${size * 0.42}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("✦", cx, cy + 1);
}

function drawThorns(ctx, px, py, size) {
  ctx.strokeStyle = PALETTE.thorn;
  ctx.lineWidth = Math.max(2, size * 0.07);
  ctx.lineCap = "round";
  const spikes = [[0.25, 0.8, 0.4, 0.3], [0.5, 0.85, 0.55, 0.2], [0.75, 0.8, 0.68, 0.32], [0.35, 0.85, 0.25, 0.45]];
  for (const [x1, y1, x2, y2] of spikes) {
    ctx.beginPath();
    ctx.moveTo(px + x1 * size, py + y1 * size);
    ctx.lineTo(px + x2 * size, py + y2 * size);
    ctx.stroke();
  }
}

function drawChalkMark(ctx, px, py, size) {
  ctx.strokeStyle = "rgba(255,255,255,0.92)";
  ctx.lineWidth = Math.max(2, size * 0.09);
  ctx.lineCap = "round";
  const pad = size * 0.28;
  ctx.beginPath();
  ctx.moveTo(px + pad, py + pad);
  ctx.lineTo(px + size - pad, py + size - pad);
  ctx.moveTo(px + size - pad, py + pad);
  ctx.lineTo(px + pad, py + size - pad);
  ctx.stroke();
}

function drawWisp(ctx, cx, cy, size, pulse, id) {
  const bob = Math.sin(pulse * 5 + id * 1.7) * size * 0.07;
  const gradient = ctx.createRadialGradient(cx, cy + bob, 1, cx, cy + bob, size * 0.8);
  gradient.addColorStop(0, "rgba(200,180,255,0.9)");
  gradient.addColorStop(1, "rgba(150,120,255,0)");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(cx, cy + bob, size * 0.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.wisp;
  ctx.beginPath();
  ctx.arc(cx, cy + bob, size * 0.27, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#241547";
  ctx.beginPath();
  ctx.arc(cx - size * 0.1, cy + bob - size * 0.03, size * 0.055, 0, Math.PI * 2);
  ctx.arc(cx + size * 0.1, cy + bob - size * 0.03, size * 0.055, 0, Math.PI * 2);
  ctx.fill();
}

function drawCartographer(ctx, cx, cy, size, facing, pulse) {
  // Lantern halo first: the ember light is the player's signature.
  const flicker = 1 + Math.sin(pulse * 9) * 0.05;
  const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, size * 1.5 * flicker);
  halo.addColorStop(0, "rgba(255,170,70,0.85)");
  halo.addColorStop(0.45, "rgba(255,130,40,0.32)");
  halo.addColorStop(1, "rgba(255,120,30,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 1.5 * flicker, 0, Math.PI * 2);
  ctx.fill();
  // Cloaked body.
  ctx.fillStyle = "#7a3b1e";
  ctx.beginPath();
  ctx.arc(cx, cy + size * 0.08, size * 0.34, Math.PI, 0);
  ctx.lineTo(cx + size * 0.34, cy + size * 0.38);
  ctx.lineTo(cx - size * 0.34, cy + size * 0.38);
  ctx.closePath();
  ctx.fill();
  // Hooded head.
  ctx.fillStyle = "#f2c894";
  ctx.beginPath();
  ctx.arc(cx, cy - size * 0.14, size * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#5b2c14";
  ctx.lineWidth = size * 0.09;
  ctx.beginPath();
  ctx.arc(cx, cy - size * 0.14, size * 0.24, Math.PI * 0.95, Math.PI * 2.05);
  ctx.stroke();
  // Eyes look toward movement.
  ctx.fillStyle = "#2b1a0c";
  ctx.beginPath();
  ctx.arc(cx + facing.x * size * 0.07 - size * 0.07, cy - size * 0.13 + facing.y * size * 0.04, size * 0.035, 0, Math.PI * 2);
  ctx.arc(cx + facing.x * size * 0.07 + size * 0.07, cy - size * 0.13 + facing.y * size * 0.04, size * 0.035, 0, Math.PI * 2);
  ctx.fill();
  // Raised lantern.
  const lx = cx + size * 0.42;
  const ly = cy + size * 0.02;
  ctx.fillStyle = PALETTE.ember;
  roundRect(ctx, lx - size * 0.11, ly - size * 0.16, size * 0.22, size * 0.32, 3);
  ctx.fill();
  ctx.fillStyle = PALETTE.emberCore;
  ctx.beginPath();
  ctx.arc(lx, ly, size * 0.075, 0, Math.PI * 2);
  ctx.fill();
}

export function drawVault(ctx, state, view) {
  const { vault } = state;
  const size = view.cellSize;
  const originX = view.originX;
  const originY = view.originY;
  const lightRadius = state.flareSecondsLeft > 0 ? FLARE_RADIUS : LANTERN_RADIUS;
  const playerCx = originX + (state.player.renderX + 0.5) * size;
  const playerCy = originY + (state.player.renderY + 0.5) * size;

  ctx.fillStyle = PALETTE.deepWater;
  ctx.fillRect(0, 0, view.canvasWidth, view.canvasHeight);
  // Submerged stone backdrop around the vault.
  ctx.fillStyle = "#0a2436";
  roundRect(ctx, originX - 10, originY - 10, vault.width * size + 20, vault.height * size + 20, 14);
  ctx.fill();

  const thornSet = new Set(vault.thorns.map((t) => cellKey(t.x, t.y)));
  for (let y = 0; y < vault.height; y++) {
    for (let x = 0; x < vault.width; x++) {
      const px = originX + x * size;
      const py = originY + y * size;
      const explored = state.explored.has(cellKey(x, y));
      const distance = Math.hypot(x - state.player.renderX, y - state.player.renderY);
      const lit = distance <= lightRadius;
      if (!isOpenCell(vault, x, y)) {
        drawWallCell(ctx, px, py, size, x * 31 + y * 17);
      } else {
        drawFloorCell(ctx, px, py, size, explored, x * 13 + y * 7);
        if (thornSet.has(cellKey(x, y))) drawThorns(ctx, px, py, size);
        if (state.chalkMarks.has(cellKey(x, y))) drawChalkMark(ctx, px, py, size);
      }
      // Fog: unexplored and unlit cells sink into dark water, but walls stay readable.
      if (!lit) {
        ctx.fillStyle = explored ? "rgba(4,18,30,0.20)" : "rgba(3,13,24,0.44)";
        ctx.fillRect(px, py, size, size);
      }
    }
  }

  // Start marker: the flooded stair where the cartographer entered.
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = `bold ${Math.max(8, size * 0.3)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("START", originX + (vault.start.x + 0.5) * size, originY + (vault.start.y + 0.92) * size);

  for (const seal of vault.seals) {
    if (seal.taken) continue;
    drawSeal(ctx, originX + seal.x * size, originY + seal.y * size, size, state.pulse);
  }
  drawExitGate(
    ctx,
    originX + vault.exit.x * size,
    originY + vault.exit.y * size,
    size,
    state.sealsCollected >= SEALS_PER_VAULT,
    state.pulse,
  );
  for (const wisp of vault.wisps) {
    drawWisp(ctx, originX + (wisp.renderX + 0.5) * size, originY + (wisp.renderY + 0.5) * size, size, state.pulse, wisp.id);
  }
  drawCartographer(ctx, playerCx, playerCy, size, state.player.facing, state.pulse);

  // Vignette lantern light over the whole scene.
  const light = ctx.createRadialGradient(playerCx, playerCy, size * 0.5, playerCx, playerCy, size * lightRadius);
  light.addColorStop(0, "rgba(255,190,90,0.10)");
  light.addColorStop(0.75, "rgba(0,0,0,0)");
  light.addColorStop(1, "rgba(2,10,18,0.30)");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, view.canvasWidth, view.canvasHeight);
}

export function drawCartographersMap(ctx, state, box) {
  const { vault } = state;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, box.x, box.y, box.width, box.height, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,211,77,0.55)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = PALETTE.sealGold;
  ctx.font = "bold 15px Georgia, serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("CARTOGRAPHER'S MAP", box.x + 14, box.y + 24);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = "11px system-ui, sans-serif";
  const exploredOpen = [...state.explored].filter((key) => {
    const [x, y] = key.split(",").map(Number);
    return isOpenCell(vault, x, y);
  }).length;
  const percent = Math.round((exploredOpen / Math.max(1, vault.openCells)) * 100);
  ctx.fillText(`Vault charted: ${percent}%  ·  fog lifts where you walk`, box.x + 14, box.y + 42);

  const mapX = box.x + 14;
  const mapY = box.y + 52;
  const mapW = box.width - 28;
  const mapH = box.height - 92;
  const cell = Math.min(mapW / vault.width, mapH / vault.height);
  const offsetX = mapX + (mapW - cell * vault.width) / 2;
  const offsetY = mapY + (mapH - cell * vault.height) / 2;
  ctx.fillStyle = "#04121e";
  ctx.fillRect(offsetX - 3, offsetY - 3, cell * vault.width + 6, cell * vault.height + 6);

  for (let y = 0; y < vault.height; y++) {
    for (let x = 0; x < vault.width; x++) {
      const key = cellKey(x, y);
      if (!state.explored.has(key)) continue; // fog-of-war: uncharted stays blank
      ctx.fillStyle = isOpenCell(vault, x, y) ? "#c9a86a" : "#2f8a9c";
      ctx.fillRect(offsetX + x * cell, offsetY + y * cell, Math.max(1, cell - 0.5), Math.max(1, cell - 0.5));
    }
  }
  // Only charted landmarks appear: seals and exit must be seen to be mapped.
  for (const seal of vault.seals) {
    if (seal.taken || !state.explored.has(cellKey(seal.x, seal.y))) continue;
    ctx.fillStyle = PALETTE.sealGold;
    ctx.beginPath();
    ctx.arc(offsetX + (seal.x + 0.5) * cell, offsetY + (seal.y + 0.5) * cell, Math.max(3, cell * 0.42), 0, Math.PI * 2);
    ctx.fill();
  }
  if (state.explored.has(cellKey(vault.exit.x, vault.exit.y))) {
    ctx.fillStyle = PALETTE.exitGreen;
    ctx.fillRect(offsetX + vault.exit.x * cell - 1, offsetY + vault.exit.y * cell - 1, cell + 2, cell + 2);
    ctx.fillStyle = "#ffffff";
    ctx.font = `bold ${Math.max(8, cell * 0.8)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("EXIT", offsetX + (vault.exit.x + 0.5) * cell, offsetY + vault.exit.y * cell - 3);
    ctx.textAlign = "left";
  }
  for (const key of state.chalkMarks) {
    const [x, y] = key.split(",").map(Number);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(offsetX + x * cell + 1, offsetY + y * cell + 1);
    ctx.lineTo(offsetX + (x + 1) * cell - 1, offsetY + (y + 1) * cell - 1);
    ctx.moveTo(offsetX + (x + 1) * cell - 1, offsetY + y * cell + 1);
    ctx.lineTo(offsetX + x * cell + 1, offsetY + (y + 1) * cell - 1);
    ctx.stroke();
  }
  // Player ember dot with a white ring: always findable on your own map.
  const pcx = offsetX + (state.player.renderX + 0.5) * cell;
  const pcy = offsetY + (state.player.renderY + 0.5) * cell;
  ctx.fillStyle = PALETTE.ember;
  ctx.beginPath();
  ctx.arc(pcx, pcy, Math.max(4, cell * 0.5), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = PALETTE.muted;
  ctx.font = "11px system-ui, sans-serif";
  ctx.fillText("● you   ✦ seal (charted)   ■ EXIT (charted)   ✕ chalk", box.x + 14, box.y + box.height - 12);
}

export function drawHudReadouts(ctx, state, box) {
  const stats = [
    { label: "⏱ TIMER", value: formatTimer(state.elapsedSeconds), accent: "#ffffff" },
    { label: "👣 STEPS", value: String(state.steps), accent: "#ffffff" },
    { label: "★ SCORE", value: String(state.score), accent: PALETTE.sealGold },
    { label: "VAULT LEVEL", value: String(state.level), accent: "#ffffff" },
    {
      label: "✦ SEALS",
      value: `${state.sealsCollected} / ${SEALS_PER_VAULT}`,
      accent: state.sealsCollected >= SEALS_PER_VAULT ? PALETTE.exitGreen : PALETTE.sealGold,
    },
    {
      label: "EXIT",
      value: state.sealsCollected >= SEALS_PER_VAULT ? "OPEN →" : "LOCKED 🔒",
      accent: state.sealsCollected >= SEALS_PER_VAULT ? PALETTE.exitGreen : "#ffb3ab",
    },
  ];
  const gap = 8;
  const cardW = (box.width - gap * (stats.length - 1)) / stats.length;
  stats.forEach((stat, i) => {
    const x = box.x + i * (cardW + gap);
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, box.y, cardW, box.height, 10);
    ctx.fill();
    ctx.strokeStyle = "rgba(159,195,198,0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(stat.label, x + cardW / 2, box.y + 18);
    ctx.fillStyle = stat.accent;
    ctx.font = "bold 24px system-ui, sans-serif";
    ctx.fillText(stat.value, x + cardW / 2, box.y + 46);
  });
  ctx.textAlign = "left";
}

export function drawStaminaAndTools(ctx, state, box) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, box.x, box.y, box.width, box.height, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(159,195,198,0.35)";
  ctx.stroke();
  ctx.fillStyle = PALETTE.muted;
  ctx.font = "bold 11px system-ui, sans-serif";
  ctx.fillText("SPRINT STAMINA  (hold Shift)", box.x + 14, box.y + 20);
  ctx.fillStyle = "#12303f";
  roundRect(ctx, box.x + 14, box.y + 28, box.width - 28, 12, 6);
  ctx.fill();
  ctx.fillStyle = state.stamina > 25 ? PALETTE.exitGreen : PALETTE.thorn;
  roundRect(ctx, box.x + 14, box.y + 28, (box.width - 28) * (state.stamina / STAMINA_MAX), 12, 6);
  ctx.fill();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = "13px system-ui, sans-serif";
  ctx.fillText(`🔥 Flares left: ${state.flaresLeft}   (F)`, box.x + 14, box.y + 62);
  ctx.fillText("✕ Chalk: C or right-click a cell", box.x + 14, box.y + 82);
  ctx.fillText("Move: WASD / arrows / click", box.x + 14, box.y + 102);
  if (state.message) {
    ctx.fillStyle = PALETTE.sealGold;
    ctx.font = "bold 13px system-ui, sans-serif";
    const lines = wrapText(ctx, state.message, box.width - 28);
    lines.slice(0, 3).forEach((line, i) => ctx.fillText(line, box.x + 14, box.y + 128 + i * 17));
  }
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines;
}
