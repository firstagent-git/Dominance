// Simple CPU opponent: grid-searches angle/power by simulating trajectories and
// picks the shot predicted to land closest to the nearest living enemy.
// Pure module (no DOM).
import { stepProjectile, TANK_HALF_H } from './physics.js';
import { getWeapon, launchDirection, muzzlePosition } from './weapons.js';

const MAX_SPEED = 620;

// Simulate a shot with the real planet physics. Returns the distance from the
// IMPACT point to `target` (the number that matters on curved terrain, where a
// shell may pass close mid-flight but land on a mountain in between); shots that
// fizzle out into space are heavily penalized.
function simulate(state, x, y, vx, vy, target, wind, maxT = 8) {
  const p = { x, y, vx, vy, age: 0 };
  const dt = 1 / 60;
  let best = Infinity;
  const heights = state.heights;
  for (let t = 0; t < maxT; t += dt) {
    const res = stepProjectile(p, heights, state.width, state.height, wind, dt);
    const d = Math.hypot(p.x - target.x, p.y - (target.y - TANK_HALF_H));
    if (d < best) best = d;
    if (res.hit) {
      if (res.out) return 1000 + best;
      return d;
    }
  }
  return best;
}

export function chooseShot(state, tank, difficulty = 1) {
  const enemies = state.tanks.filter((t) => t.alive && t.index !== tank.index);
  if (enemies.length === 0) return { weaponId: 'skip', angle: 45, power: 50 };
  // nearest enemy by horizontal distance
  let target = enemies[0];
  for (const e of enemies) {
    if (Math.abs(e.x - tank.x) < Math.abs(target.x - tank.x)) target = e;
  }
  // pick a weapon: mostly shells, sometimes toys when rich in ammo
  const usable = ['shell'];
  if (tank.ammo.grenade > 0 && Math.abs(target.x - tank.x) < 260) usable.push('grenade', 'grenade');
  if (tank.ammo.missile > 0 && Math.abs(target.x - tank.x) > 300) usable.push('missile');
  if (tank.ammo.shotgun > 0 && Math.abs(target.x - tank.x) < 160) usable.push('shotgun');
  const weaponId = usable[Math.floor(state.rng() * usable.length)];
  const weapon = getWeapon(weaponId);

  // aim angle spans 0..180 in the tank's local frame (90 = radially up) so the AI
  // can shoot to either side along the curved surface
  const tryShot = (angle, power) => {
    const speed = (power / 100) * MAX_SPEED * weapon.power;
    const dir = launchDirection(tank, angle, state.planet);
    const m = muzzlePosition(tank, angle, state.planet, state.heights, state.width);
    const score = simulate(state, m.x, m.y, dir.x * speed, dir.y * speed, target, state.wind);
    if (!best || score < best.score) best = { score, angle, power };
  };
  let best = null;
  for (let power = 35; power <= 100; power += 6) {
    for (let angle = 15; angle <= 165; angle += 4) tryShot(angle, power);
  }
  // fine pass around the coarse best: on curved terrain the impact point is very
  // sensitive to angle/power, so refine to land shells right on the target
  if (best) {
    for (let power = Math.max(35, best.power - 6); power <= Math.min(100, best.power + 6); power += 2) {
      for (let angle = Math.max(15, best.angle - 4); angle <= Math.min(165, best.angle + 4); angle += 1) tryShot(angle, power);
    }
  }
  // if no shot can land anywhere near the enemy (e.g. trapped in a bottom-corner
  // pit), beam to a fresh spot instead of wasting the turn
  if (best && best.score > 250 && tank.ammo.teleport > 0) {
    return { weaponId: 'teleport', angle: 90, power: 50 };
  }
  // add noise; harder CPUs get less noise
  const err = (state.rng() * 2 - 1) * Math.max(0, 6 - difficulty * 5);
  const angle = Math.max(5, Math.min(175, best.angle + err));
  tank.facing = angle <= 90 ? 1 : -1;
  return {
    weaponId,
    angle,
    power: Math.max(10, Math.min(100, best.power + err * 0.6)),
  };
}
