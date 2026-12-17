// Procedural planet terrain as a heightmap. Pure module (no DOM) so it can be unit-tested in Node.
//
// The world is `width` x `height` pixels. The landscape is the top ~1/3 of a sphere
// (a 120-degree arc spanning the full world width): the planet center sits below the
// screen and the arc endpoints land on the bottom-left/right screen corners, so the
// surface curves down toward the edges just like a horizon.
// `heights[x]` is the y coordinate of the terrain surface at column x (larger y =
// lower on screen). Everything at y >= heights[x] is solid ground (inside the planet).

export const WORLD_W = 960;
export const WORLD_H = 540;

// The visible landscape covers one third of the full sphere.
export const PLANET_ARC = (2 * Math.PI) / 3; // 120 degrees

// Geometry of the planet for a given world size: the 120-degree arc spans exactly
// the world width and its endpoints land on the bottom-left/right screen corners,
// so the center sits at (width/2, height + R/2), below the screen.
export function planetGeometry(width = WORLD_W, height = WORLD_H) {
  const R = width / (2 * Math.sin(PLANET_ARC / 2));
  const cy = height + R / 2;
  return { cx: width / 2, cy, R, topY: cy - R, arc: PLANET_ARC };
}

// Angle (from the vertical axis through the center, 0 = top of the planet) of a
// world column on the base sphere.
export function columnAngle(x, g) {
  return Math.asin(Math.max(-1, Math.min(1, (x - g.cx) / g.R)));
}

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

// 1D value noise with smootherstep interpolation, seeded.
// Smootherstep (6f^5 - 15f^4 + 10f^3) has continuous first and second derivatives,
// giving softer transitions than classic smoothstep.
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
    const u = f * f * f * (f * (f * 6 - 15) + 10); // smootherstep
    return at(i) * (1 - u) + at(i + 1) * u;
  };
}

// Ridged variant of the value noise: folds smooth noise into crests, so the
// terrain reads as mountain ridges instead of rounded hills. A power curve
// softens the sharp peaks produced by the raw absolute-value fold.
function makeRidgedNoise1D(seed, cellSize, sharpness = 1.4) {
  const n = makeNoise1D(seed, cellSize);
  return (x) => {
    const v = n(x);
    const r = 1 - Math.abs(2 * v - 1);
    return Math.pow(r, sharpness);
  };
}

// Generate the planet surface: the base sphere arc plus seeded mountain ranges
// added radially on top of it (positive elevation = outward = mountain).
// Only the largest octave uses ridged noise for defined ridgelines; smaller
// octaves use smooth noise so foothills and fine detail stay rounded rather
// than spiky. A light smoothing pass removes any remaining single-pixel jaggies.
export function generateTerrain(seed, width = WORLD_W, height = WORLD_H) {
  const rng = makeRng(seed);
  const g = planetGeometry(width, height);
  const n1 = makeRidgedNoise1D(seed ^ 0x9e3779b9, 220, 1.35); // big ridges (softened)
  const n2 = makeNoise1D(seed ^ 0x85ebca6b, 90);               // medium hills (smooth)
  const n3 = makeNoise1D(seed ^ 0xc2b2ae35, 34);               // crags (smooth)
  const n4 = makeNoise1D(seed ^ 0x27d4eb2f, 14);               // fine detail (smooth)
  const amp = height * 0.31; // mountain amplitude on top of the base arc
  const heights = new Array(width);
  const phase1 = rng() * 1000;
  const phase2 = rng() * 1000;
  for (let x = 0; x < width; x++) {
    const phi = columnAngle(x, g);
    const e =
      (n1(x + phase1) - 0.5) * amp +
      (n2(x + phase2) - 0.5) * amp * 0.40 +
      (n3(x) - 0.5) * amp * 0.10 +
      (n4(x) - 0.5) * amp * 0.03;
    const r = g.R + e; // surface radius at this angle
    const y = g.cy - r * Math.cos(phi);
    heights[x] = Math.max(40, Math.min(height, y)); // edges may reach the bottom corners
  }
  // Light 3-tap smoothing pass to remove single-pixel jaggies while
  // preserving the overall mountain shapes.
  const smoothed = new Array(width);
  for (let x = 0; x < width; x++) {
    const prev = heights[Math.max(0, x - 1)];
    const next = heights[Math.min(width - 1, x + 1)];
    smoothed[x] = (prev + heights[x] * 2 + next) / 4;
  }
  return smoothed;
}

export function clampX(x, width) {
  return Math.max(0, Math.min(width - 1, Math.round(x)));
}

export function surfaceY(heights, x, width) {
  return heights[clampX(x, width)];
}

// For the visible cap (< 180 degrees) the planet interior at column x is exactly
// everything at or below the surface line.
export function isSolid(heights, width, x, y) {
  if (x < 0 || x >= width) return false;
  return y >= heights[Math.round(x)];
}

// Is world point (px, py) removed by a blast disc of radius r at (ix, iy), where
// gravity points to the planet center? The removed region is the disc itself plus
// its radial "shadow" pointing AWAY from the center: any point whose ray from the
// planet center passes through the disc before reaching the point. This makes the
// crater open up along the local gravity direction (toward the sky radially), not
// straight up the screen column.
function inRadialCrater(g, ix, iy, r, px, py) {
  // vectors from the planet center (y flipped so +up)
  const ax = ix - g.cx;
  const ay = g.cy - iy;
  const bx = px - g.cx;
  const by = g.cy - py;
  const rho = Math.hypot(bx, by);
  if (rho === 0) return false;
  // inside the disc itself
  if ((px - ix) * (px - ix) + (py - iy) * (py - iy) <= r * r) return true;
  // unit ray from center toward P
  const ux = bx / rho;
  const uy = by / rho;
  const along = ax * ux + ay * uy; // projection of disc center on the ray
  if (along <= 0) return false;
  const perp2 = ax * ax + ay * ay - along * along; // squared distance from ray to disc center
  if (perp2 >= r * r) return false;
  const rhoIn = along - Math.sqrt(r * r - perp2); // where the ray enters the disc
  return rho >= rhoIn;
}

// Dig a crater: remove the blast disc of radius r around (ix, iy) together with all
// terrain radially outward of it (relative to the planet center, which is the center
// of gravity). Craters are therefore oriented toward the sphere center everywhere,
// including on the tilted slopes near the screen edges. Craters can dig arbitrarily
// deep — there is no artificial inner floor. Returns true if anything changed.
export function carveCircle(heights, width, ix, iy, r, height = WORLD_H) {
  const g = planetGeometry(width, height);
  let changed = false;
  // the radial shadow tilts by at most the planet arc half-angle; widen the scan
  const x0 = Math.max(0, Math.floor(ix - r * 2.5));
  const x1 = Math.min(width - 1, Math.ceil(ix + r * 2.5));
  const yBottom = Math.ceil(iy + r) + 1; // nothing below the disc can be removed
  for (let x = x0; x <= x1; x++) {
    const top = heights[x];
    if (top >= yBottom) continue;
    // find the deepest removed point in this column, scanning up toward the surface
    for (let y = yBottom; y > top; y--) {
      if (inRadialCrater(g, ix, iy, r, x, y)) {
        if (y > heights[x]) {
          heights[x] = y;
          changed = true;
        }
        break;
      }
    }
  }
  return changed;
}

// Add terrain back inside a circle (radially outward, away from the center).
export function fillCircle(heights, width, height, ix, iy, r) {
  const g = planetGeometry(width, height);
  const phi0 = columnAngle(clampX(ix, width), g);
  const impactR = (g.cy - iy) / Math.cos(phi0);
  const x0 = Math.max(0, Math.floor(ix - r * 1.8));
  const x1 = Math.min(width - 1, Math.ceil(ix + r * 1.8));
  for (let x = x0; x <= x1; x++) {
    const phi = columnAngle(x, g);
    const arc = Math.abs(phi - phi0) * g.R;
    if (arc >= r) continue;
    const depth = Math.sqrt(r * r - arc * arc);
    const rNew = impactR + depth; // same radial line, farther from the center
    const ny = g.cy - rNew * Math.cos(phi);
    if (ny < heights[x]) heights[x] = Math.max(20, ny);
  }
}

// Find a spawn point: random x with enough room and away from edges.
export function findSpawn(heights, width, height, rng, margin = 40, tankWidth = 26) {
  for (let tries = 0; tries < 200; tries++) {
    const x = margin + tankWidth + Math.floor(rng() * (width - 2 * (margin + tankWidth)));
    const y = heights[x];
    // require clearance above ground and away from the steep bottom corners,
    // where the muzzle would be buried in the slope and shots are impossible
    if (y > 60 && y < height - 60) return { x, y };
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
    if (y > 60 && y < height - 60 && placed.every((p) => Math.abs(p.x - x) >= minDist)) return { x, y };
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
