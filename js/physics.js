// Pure physics & damage model. No DOM — unit-testable in Node.
import { surfaceY, isSolid, carveCircle, clampX } from './terrain.js';

export const GRAVITY = 340; // px/s^2
export const TANK_HALF_W = 13;
export const TANK_HALF_H = 9;

// Step a projectile by dt. Returns {hit, x, y} — hit=true when it touched solid terrain
// or left the world. Mutates p.x/p.y/p.vx/p.vy.
export function stepProjectile(p, heights, width, height, wind, dt) {
  p.vy += GRAVITY * dt;
  p.vx += wind * dt * 6; // wind acceleration, scaled down
  if (p.accel) {
    const len = Math.hypot(p.vx, p.vy) || 1;
    p.vx += (p.vx / len) * p.accel * dt;
    p.vy += (p.vy / len) * p.accel * dt;
  }
  // sub-step to avoid tunneling through thin terrain
  const steps = Math.max(1, Math.ceil((Math.hypot(p.vx, p.vy) * dt) / 4));
  const sdt = dt / steps;
  for (let i = 0; i < steps; i++) {
    p.x += p.vx * sdt;
    p.y += p.vy * sdt;
    p.age += sdt;
    if (p.x < 0 || p.x >= width || p.y >= height + 60) {
      return { hit: true, x: p.x, y: p.y, out: true };
    }
    if (isSolid(heights, width, p.x, p.y)) {
      return { hit: true, x: p.x, y: p.y, out: false };
    }
  }
  return { hit: false, x: p.x, y: p.y };
}

// Bounce a projectile off the terrain surface (for grenades). Returns true if still alive.
export function bounceProjectile(p, heights, width, restitution = 0.45) {
  const ny = surfaceY(heights, p.x, width);
  if (p.y < ny) return true;
  p.y = ny - 1;
  p.vy = -Math.abs(p.vy) * restitution;
  p.vx = p.vx * 0.7;
  if (Math.abs(p.vy) < 30) p.vy = -60; // keep it lively
  return Math.abs(p.vy) > 12 || Math.abs(p.vx) > 12;
}

// Explosion: carve a crater (bigger than the damage radius, scaled by weapon size)
// and damage tanks with linear falloff. Returns list of damage events.
export function explode(state, cx, cy, radius, maxDamage, { carve = true } = {}) {
  const events = [];
  if (carve) carveCircle(state.heights, state.width, cx, cy, radius * 1.35);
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

// Let tanks fall/settle onto the (possibly carved) terrain. A tank always rests ON
// the surface: it is placed on the highest ground point under its footprint and a
// small pad is raised beneath it, so it can never end up below ground.
// Returns true if any tank moved (or terrain was adjusted).
export function settleTanks(state, maxFall = 400) {
  let moved = false;
  for (const t of state.tanks) {
    if (!t.alive) continue;
    const x0 = clampX(t.x - TANK_HALF_W, state.width);
    const x1 = clampX(t.x + TANK_HALF_W, state.width);
    let restY = -Infinity;
    for (let x = x0; x <= x1; x++) restY = Math.max(restY, state.heights[x]);
    if (t.y < restY - 0.5) {
      t.y = Math.min(restY, t.y + maxFall);
      moved = true;
    } else if (t.y > restY) {
      t.y = restY; // snap up — never below the surface
      moved = true;
    }
    // raise a flat pad under the tank so the whole footprint is at the tank's base
    for (let x = x0; x <= x1; x++) {
      if (state.heights[x] < t.y) {
        state.heights[x] = t.y;
        state.terrainChanged = true;
        moved = true;
      }
    }
    // keep inside world horizontally
    t.x = Math.max(TANK_HALF_W, Math.min(state.width - TANK_HALF_W, t.x));
  }
  return moved;
}

// A tank is destroyed if it fell out of the world.
export function checkFallout(state) {
  const events = [];
  for (const t of state.tanks) {
    if (t.alive && t.y > state.height + 40) {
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
