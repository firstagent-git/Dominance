// Pure physics & damage model for a planet world. No DOM — unit-testable in Node.
// Gravity always points toward the center of the planet sphere, so projectiles
// follow curved ballistic arcs around the planet, not straight-down parabolas.
import { surfaceY, isSolid, carveCircle, clampX, planetGeometry } from './terrain.js';

export const GRAVITY = 340; // px/s^2 at the surface, directed at the planet center
export const TANK_HALF_W = 13;
export const TANK_HALF_H = 9;

// Projectiles that get farther than R * ESCAPE_FACTOR from the planet center (or
// far above the world) are lost in space and count as out of bounds. With
// constant-magnitude radial gravity there is no true escape velocity, so the
// outward-moving rule only fires far beyond any reachable lob (max climb ~v^2/2g);
// out-of-bounds and MAX_AGE are the effective "lost in space" conditions, and
// MAX_AGE caps any (near-)orbital loops so a turn can never stall.
const ESCAPE_FACTOR = 3;
const ESCAPE_ORBIT = 2.5;
const MAX_AGE = 10; // seconds of flight before the shell fizzles out

// Step a projectile by dt. Gravity accelerates it toward the planet center.
// Returns {hit, x, y} — hit=true when it touched solid terrain or left the world.
// Mutates p.x/p.y/p.vx/p.vy.
export function stepProjectile(p, heights, width, height, wind, dt) {
  const g = planetGeometry(width, height);
  p.vx += wind * dt * 6; // wind acceleration, scaled down (screen-horizontal)
  if (p.accel) {
    const len = Math.hypot(p.vx, p.vy) || 1;
    p.vx += (p.vx / len) * p.accel * dt;
    p.vy += (p.vy / len) * p.accel * dt;
  }
  // sub-step to avoid tunneling through thin terrain
  const steps = Math.max(1, Math.ceil((Math.hypot(p.vx, p.vy) * dt) / 4));
  const sdt = dt / steps;
  for (let i = 0; i < steps; i++) {
    // radial gravity: toward the sphere center, magnitude ~GRAVITY at the surface
    const dx = g.cx - p.x;
    const dy = g.cy - p.y;
    const dist = Math.hypot(dx, dy) || 1;
    p.vx += (GRAVITY * dx / dist) * sdt;
    p.vy += (GRAVITY * dy / dist) * sdt;
    p.x += p.vx * sdt;
    p.y += p.vy * sdt;
    p.age += sdt;
    // escaping into space: moving outward and already far above the surface
    const radialV = (p.vx * -dx + p.vy * -dy) / dist; // outward component
    if (p.x < 0 || p.x >= width || p.y >= height + 60 || p.y < -2 * height || dist > g.R * ESCAPE_FACTOR || (radialV > 0 && dist > g.R * ESCAPE_ORBIT) || p.age > MAX_AGE) {
      return { hit: true, x: p.x, y: p.y, out: true };
    }
    if (isSolid(heights, width, p.x, p.y)) {
      return { hit: true, x: p.x, y: p.y, out: false };
    }
  }
  return { hit: false, x: p.x, y: p.y };
}

// Bounce a projectile off the planet surface (for grenades): reflect the velocity
// about the radial surface normal. Returns true if still alive.
export function bounceProjectile(p, heights, width, height = 540, restitution = 0.45) {
  const g = planetGeometry(width, height);
  const sx = clampX(p.x, width);
  const sy = heights[sx];
  if (p.y < sy) return true; // still above the surface
  // push the projectile back out along the radial direction
  const nx = p.x - g.cx;
  const ny = p.y - g.cy;
  const nd = Math.hypot(nx, ny) || 1;
  const ux = nx / nd;
  const uy = ny / nd;
  const surfD = Math.hypot(sx - g.cx, sy - g.cy);
  if (nd < surfD) {
    p.x = g.cx + ux * (surfD + 1);
    p.y = g.cy + uy * (surfD + 1);
  }
  // reflect the inward velocity component about the surface normal
  const vn = p.vx * ux + p.vy * uy;
  if (vn < 0) {
    p.vx -= (1 + restitution) * vn * ux;
    p.vy -= (1 + restitution) * vn * uy;
  }
  p.vx *= 0.7;
  p.vy *= 0.7;
  if (Math.abs(vn) < 30) {
    p.vx += ux * 60; // keep it lively
    p.vy += uy * 60;
  }
  return Math.hypot(p.vx, p.vy) > 12;
}

// Explosion: carve a crater (bigger than the damage radius, scaled by weapon size)
// and damage tanks with linear falloff. Returns list of damage events.
export function explode(state, cx, cy, radius, maxDamage, { carve = true } = {}) {
  const events = [];
  if (carve) carveCircle(state.heights, state.width, cx, cy, radius * 1.35, state.height);
  for (const t of state.tanks) {
    if (!t.alive) continue;
    const d = Math.hypot(t.x - cx, t.y - TANK_HALF_H - cy);
    if (d <= radius) {
      let dmg = Math.round(maxDamage * (1 - d / radius) + maxDamage * 0.25);
      if (t.shield) dmg = Math.round(dmg * 0.3);
      t.hp -= dmg;
      events.push({ type: 'damage', tank: t, amount: dmg, x: t.x, y: t.y - TANK_HALF_H });
      if (t.hp <= 0) {
        t.alive = false;
        events.push({ type: 'kill', tank: t, x: t.x, y: t.y - TANK_HALF_H });
      }
    }
  }
  events.push({ type: 'explosion', x: cx, y: cy, radius });
  if (state.events) state.events.push(...events); // notify renderer/audio even on ground-only hits
  return events;
}

// Let tanks fall/settle onto the (possibly carved) curved surface. A tank always
// rests ON the surface: it is moved radially (along the line through the planet
// center) until its base touches the ground, so it can never end up inside the
// planet or floating in the air. Returns true if any tank moved.
export function settleTanks(state, maxFall = 400) {
  const g = state.planet || planetGeometry(state.width, state.height);
  let moved = false;
  for (const t of state.tanks) {
    if (!t.alive) continue;
    // surface distance from the center along the tank's own radial line, so the
    // comparison stays consistent while the tank moves radially
    const phi = Math.atan2(t.x - g.cx, g.cy - t.y);
    const xs = clampX(g.cx + g.R * Math.sin(phi), state.width);
    const surfD = Math.hypot(xs - g.cx, state.heights[xs] - g.cy); // ground distance from center
    const dx = t.x - g.cx;
    const dy = t.y - g.cy;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    if (d > surfD + 0.5) {
      // floating above ground: fall toward the planet center
      const fall = Math.min(d - surfD, maxFall);
      t.x -= ux * fall;
      t.y -= uy * fall;
      moved = true;
    } else if (d < surfD - 0.5) {
      // inside the ground: push back out to the surface
      const rise = Math.min(surfD - d, maxFall);
      t.x += ux * rise;
      t.y += uy * rise;
      moved = true;
    }
    // keep inside world horizontally
    t.x = Math.max(TANK_HALF_W, Math.min(state.width - TANK_HALF_W, t.x));
    // keep tanks in the playable band: when craters dig them into the steep bottom
    // corners (where no shot can leave the pocket), slide them along the surface
    // back toward the planet top instead of letting them get trapped down there
    if (t.y > state.height - 60 && Math.abs(t.x - g.cx) > 1) {
      t.x -= Math.sign(t.x - g.cx) * Math.min(6, Math.abs(t.x - g.cx) - 1);
      moved = true;
    }
  }
  return moved;
}

// A tank is destroyed if it fell out of the world.
export function checkFallout(state) {
  const events = [];
  for (const t of state.tanks) {
    if (t.alive && (t.y > state.height + 40 || t.x < 0 || t.x >= state.width)) {
      t.alive = false;
      t.hp = 0;
      events.push({ type: 'kill', tank: t, x: clampX(t.x, state.width), y: state.height - 10, fell: true });
    }
  }
  return events;
}

// Distance-based damage helper for tests/UI.
export function damageAt(d, radius, maxDamage) {
  if (d > radius) return 0;
  return Math.round(maxDamage * (1 - d / radius) + maxDamage * 0.25);
}
