// Deterministic seeded randomness so ?seed= always rebuilds the same vault.
export function hashSeedString(text) {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function createSeededRandom(seed) {
  let state = (typeof seed === "number" ? seed >>> 0 : hashSeedString(String(seed))) || 1;
  function nextFloat() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  }
  function nextInt(minInclusive, maxInclusive) {
    return minInclusive + Math.floor(nextFloat() * (maxInclusive - minInclusive + 1));
  }
  function pick(items) {
    return items[Math.floor(nextFloat() * items.length)];
  }
  function shuffle(items) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(nextFloat() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  return { nextFloat, nextInt, pick, shuffle };
}

export function seedFromUrl(search) {
  const params = new URLSearchParams(search || "");
  const raw = params.get("seed");
  if (raw === null || raw === "") return 7;
  const numeric = Number(raw);
  return Number.isFinite(numeric) ? Math.floor(Math.abs(numeric)) : hashSeedString(raw);
}
