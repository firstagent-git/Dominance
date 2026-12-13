// Procedural hilly terrain as a heightmap. Pure module (no DOM) so it can be unit-tested in Node.
//
// The world is `width` x `height` pixels. `heights[x]` is the y coordinate of the
// terrain surface at column x (larger y = lower on screen). Everything at y >= heights[x]
// is solid ground.

export const WORLD_W = 960;
export const WORLD_H = 540;

// Deterministic RNG (mulberry32) so a seed fully reproduces a map.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 1D value noise with smooth interpolation, seeded.
function makeNoise1D(seed, cellSize) {
  const rng = makeRng(seed);
  const values = new Map();
  const at = (i) => {
    if (!values.has(i)) values.set(i, rng());
    return values.get(i);
  };
  return (x) => {
    const p = x / cellSize;
    const i = Math.floor(p);
    const f = p - i;
    const u = f * f * (3 - 2 * f);
    return at(i) * (1 - u) + at(i + 1) * u;
  };
}

// Generate a hilly heightmap. `baseline` is the average surface depth from the top.
export function generateTerrain(seed, width = WORLD_W, height = WORLD_H) {
  const rng = makeRng(seed);
  const n1 = makeNoise1D(seed ^ 0x9e3779b9, 220); // big hills
  const n2 = makeNoise1D(seed ^ 0x85ebca6b, 90); // medium bumps
  const n3 = makeNoise1D(seed ^ 0xc2b2ae35, 34); // small detail
  const base = height * 0.62;
  const amp = height * 0.26;
  const heights = new Array(width);
  const phase1 = rng() * 1000;
  const phase2 = rng() * 1000;
  for (let x = 0; x < width; x++) {
    const h =
      base +
      (n1(x + phase1) - 0.5) * amp +
      (n2(x + phase2) - 0.5) * amp * 0.45 +
      (n3(x) - 0.5) * amp * 0.18;
    // Keep the very edges a bit higher so tanks don't spawn half off-screen.
    const edge = Math.min(x, width - 1 - x);
    const edgeLift = edge < 24 ? (24 - edge) * 6 : 0;
    heights[x] = Math.max(40, Math.min(height - 8, h - edgeLift));
  }
  return heights;
}

export function clampX(x, width) {
  return Math.max(0, Math.min(width - 1, Math.round(x)));
}

export function surfaceY(heights, x, width) {
  return heights[clampX(x, width)];
}

export function isSolid(heights, width, x, y) {
  if (x < 0 || x >= width) return false;
  return y >= heights[Math.round(x)];
}

// Remove all terrain inside a circle (explosion carving). Returns true if anything changed.
export function carveCircle(heights, width, cx, cy, r) {
  let changed = false;
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(width - 1, Math.ceil(cx + r));
  for (let x = x0; x <= x1; x++) {
    const dx = x - cx;
    const dy = Math.sqrt(Math.max(0, r * r - dx * dx));
    const bottom = cy + dy;
    if (bottom > heights[x]) {
      heights[x] = Math.min(bottom, heights[x] + r * 2 + 40);
      changed = true;
    }
  }
  return changed;
}

// Add terrain back inside a circle (kept for future fill mechanics).
export function fillCircle(heights, width, height, cx, cy, r) {
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(width - 1, Math.ceil(cx + r));
  for (let x = x0; x <= x1; x++) {
    const dx = x - cx;
    const dy = Math.sqrt(Math.max(0, r * r - dx * dx));
    const top = cy - dy;
    if (top < heights[x]) heights[x] = Math.max(20, top);
  }
}

// Find a spawn point: random x with enough room and away from edges.
export function findSpawn(heights, width, height, rng, margin = 40, tankWidth = 26) {
  for (let tries = 0; tries < 200; tries++) {
    const x = margin + tankWidth + Math.floor(rng() * (width - 2 * (margin + tankWidth)));
    const y = heights[x];
    // require some clearance above ground
    if (y > 60 && y < height - 20) return { x, y };
  }
  // Fallback: scan for the flattest spot.
  let best = margin;
  let bestScore = Infinity;
  for (let x = margin; x < width - margin; x += 4) {
    let score = 0;
    for (let d = -tankWidth; d <= tankWidth; d += 4) score += Math.abs(heights[x] - heights[clampX(x + d, width)]);
    if (score < bestScore) {
      bestScore = score;
      best = x;
    }
  }
  return { x: best, y: heights[best] };
}

// Find a spawn point that is at least `minDist` (horizontal px) away from every
// already-placed tank. Returns null if no valid point was found in the tries.
export function findSpawnApart(heights, width, height, rng, placed, minDist, margin = 40, tankWidth = 26) {
  for (let tries = 0; tries < 300; tries++) {
    const x = margin + tankWidth + Math.floor(rng() * (width - 2 * (margin + tankWidth)));
    const y = heights[x];
    if (y > 60 && y < height - 20 && placed.every((p) => Math.abs(p.x - x) >= minDist)) return { x, y };
  }
  return null;
}

// Place `count` spawn points, each at least `minDist` apart. Retries the whole
// placement if a random pass gets stuck; falls back to evenly spaced anchors
// at (i + 0.5) * width / count, which are exactly width/count apart.
export function placeSpawns(heights, width, height, rng, count, minDist) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const placed = [];
    let ok = true;
    for (let i = 0; i < count; i++) {
      const spot = findSpawnApart(heights, width, height, rng, placed, minDist);
      if (!spot) { ok = false; break; }
      placed.push(spot);
    }
    if (ok) return placed;
  }
  return Array.from({ length: count }, (_, i) => {
    const x = Math.round((i + 0.5) * (width / count));
    return { x, y: heights[x] };
  });
}

// Check a rectangle (tank footprint) is free of other tanks and inside the world.
export function isAreaFree(tanks, x, y, halfW, halfH, ignoreIndex = -1) {
  for (let i = 0; i < tanks.length; i++) {
    if (i === ignoreIndex) continue;
    const t = tanks[i];
    if (!t.alive) continue;
    if (Math.abs(t.x - x) < halfW + 13 && Math.abs(t.y - y) < halfH + 10) return false;
  }
  return true;
}
