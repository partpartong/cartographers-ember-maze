// Procedural vault generation: recursive backtracker plus a few carved loops,
// then Survey Seals, thorns and wisp patrols placed far from the entrance.
import { createSeededRandom } from "./random.js";
import { SEALS_PER_VAULT, thornCountForLevel, vaultSizeForLevel, wispCountForLevel } from "./config.js";

export const CELL_WALL = 1;
export const CELL_FLOOR = 0;
export const DIRECTIONS = [
  { dx: 1, dy: 0, name: "east" },
  { dx: -1, dy: 0, name: "west" },
  { dx: 0, dy: 1, name: "south" },
  { dx: 0, dy: -1, name: "north" },
];

export function cellKey(x, y) {
  return x + "," + y;
}

export function isInsideVault(vault, x, y) {
  return x >= 0 && y >= 0 && x < vault.width && y < vault.height;
}

export function isOpenCell(vault, x, y) {
  return isInsideVault(vault, x, y) && vault.cells[y][x] === CELL_FLOOR;
}

function carvePerfectMaze(width, height, rng) {
  const cells = Array.from({ length: height }, () => Array(width).fill(CELL_WALL));
  const stack = [{ x: 1, y: 1 }];
  cells[1][1] = CELL_FLOOR;
  while (stack.length) {
    const current = stack[stack.length - 1];
    const neighbours = [];
    for (const dir of DIRECTIONS) {
      const nx = current.x + dir.dx * 2;
      const ny = current.y + dir.dy * 2;
      if (nx > 0 && ny > 0 && nx < width - 1 && ny < height - 1 && cells[ny][nx] === CELL_WALL) {
        neighbours.push({ x: nx, y: ny, wallX: current.x + dir.dx, wallY: current.y + dir.dy });
      }
    }
    if (!neighbours.length) {
      stack.pop();
      continue;
    }
    const next = rng.pick(neighbours);
    cells[next.wallY][next.wallX] = CELL_FLOOR;
    cells[next.y][next.x] = CELL_FLOOR;
    stack.push({ x: next.x, y: next.y });
  }
  return cells;
}

function carveLoops(cells, width, height, rng, loopCount) {
  let carved = 0;
  let guard = 0;
  while (carved < loopCount && guard < loopCount * 40) {
    guard++;
    const x = rng.nextInt(1, width - 2);
    const y = rng.nextInt(1, height - 2);
    if (cells[y][x] !== CELL_WALL) continue;
    const horizontal = cells[y][x - 1] === CELL_FLOOR && cells[y][x + 1] === CELL_FLOOR;
    const vertical = cells[y - 1][x] === CELL_FLOOR && cells[y + 1][x] === CELL_FLOOR;
    if (horizontal || vertical) {
      cells[y][x] = CELL_FLOOR;
      carved++;
    }
  }
}

export function floodDistances(vault, startX, startY) {
  const distances = new Map();
  const queue = [{ x: startX, y: startY, d: 0 }];
  distances.set(cellKey(startX, startY), 0);
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head];
    for (const dir of DIRECTIONS) {
      const nx = node.x + dir.dx;
      const ny = node.y + dir.dy;
      if (!isOpenCell(vault, nx, ny)) continue;
      const key = cellKey(nx, ny);
      if (distances.has(key)) continue;
      distances.set(key, node.d + 1);
      queue.push({ x: nx, y: ny, d: node.d + 1 });
    }
  }
  return distances;
}

export function shortestPath(vault, start, goal) {
  const cameFrom = new Map();
  const queue = [start];
  cameFrom.set(cellKey(start.x, start.y), null);
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head];
    if (node.x === goal.x && node.y === goal.y) break;
    for (const dir of DIRECTIONS) {
      const nx = node.x + dir.dx;
      const ny = node.y + dir.dy;
      if (!isOpenCell(vault, nx, ny)) continue;
      const key = cellKey(nx, ny);
      if (cameFrom.has(key)) continue;
      cameFrom.set(key, node);
      queue.push({ x: nx, y: ny });
    }
  }
  if (!cameFrom.has(cellKey(goal.x, goal.y))) return [];
  const path = [];
  let node = goal;
  while (node) {
    path.push({ x: node.x, y: node.y });
    node = cameFrom.get(cellKey(node.x, node.y));
  }
  return path.reverse();
}

function farthestCells(distances, count, minGap, rng) {
  const sorted = [...distances.entries()]
    .map(([key, d]) => {
      const [x, y] = key.split(",").map(Number);
      return { x, y, d };
    })
    .sort((a, b) => b.d - a.d);
  const chosen = [];
  for (const candidate of sorted) {
    if (chosen.length >= count) break;
    if (chosen.some((c) => Math.abs(c.x - candidate.x) + Math.abs(c.y - candidate.y) < minGap)) continue;
    chosen.push(candidate);
  }
  // Top up from shuffled far cells if the gap rule was too strict.
  if (chosen.length < count) {
    for (const candidate of rng.shuffle(sorted.slice(0, 40))) {
      if (chosen.length >= count) break;
      if (!chosen.some((c) => c.x === candidate.x && c.y === candidate.y)) chosen.push(candidate);
    }
  }
  return chosen;
}

export function generateVault(level, seed) {
  const { width, height } = vaultSizeForLevel(level);
  const rng = createSeededRandom(seed * 100003 + level * 9176 + 11);
  const cells = carvePerfectMaze(width, height, rng);
  carveLoops(cells, width, height, rng, 3 + level * 2);
  const vault = { width, height, cells, level, seed };
  const start = { x: 1, y: 1 };
  const distances = floodDistances(vault, start.x, start.y);
  const openCells = distances.size;

  // Exit: the single farthest reachable cell, so the way out is a real journey.
  const exit = farthestCells(distances, 1, 0, rng)[0];
  // Seals: far from start, spread apart, and not on the exit.
  const sealDistances = new Map(distances);
  sealDistances.delete(cellKey(exit.x, exit.y));
  sealDistances.delete(cellKey(start.x, start.y));
  const seals = farthestCells(sealDistances, SEALS_PER_VAULT, 6, rng)
    .map((s) => ({ x: s.x, y: s.y, taken: false }));

  const reserved = new Set([
    cellKey(start.x, start.y),
    cellKey(exit.x, exit.y),
    ...seals.map((s) => cellKey(s.x, s.y)),
  ]);
  const candidates = [...distances.entries()]
    .filter(([key, d]) => d > 5 && !reserved.has(key))
    .map(([key]) => {
      const [x, y] = key.split(",").map(Number);
      return { x, y };
    });
  const shuffled = rng.shuffle(candidates);
  const thorns = shuffled.slice(0, thornCountForLevel(level, openCells));

  const wispSpawns = shuffled.slice(thorns.length, thorns.length + wispCountForLevel(level) * 3)
    .filter((_, i) => i % 3 === 0)
    .slice(0, wispCountForLevel(level));
  const wisps = wispSpawns.map((spawn, index) => {
    const patrolTargets = rng.shuffle(candidates).slice(0, 3);
    return {
      id: index,
      x: spawn.x,
      y: spawn.y,
      renderX: spawn.x,
      renderY: spawn.y,
      path: [],
      patrolTargets,
      patrolIndex: 0,
      stepCooldown: rng.nextFloat() * 0.4,
      speed: 0.52 + level * 0.045,
    };
  });

  return { ...vault, start, exit: { x: exit.x, y: exit.y }, seals, thorns, wisps, openCells };
}
