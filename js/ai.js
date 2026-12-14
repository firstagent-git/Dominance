// Simple CPU opponent: grid-searches angle/power by simulating trajectories and
// picks the shot predicted to land closest to the nearest living enemy.
// Pure module (no DOM).
import { stepProjectile, TANK_HALF_H } from './physics.js';
import { getWeapon } from './weapons.js';

const MAX_SPEED = 620;

// Simulate a shot; returns the minimum distance to `target` along the trajectory.
function simulate(state, x, y, vx, vy, target, wind, maxT = 5) {
  const p = { x, y, vx, vy, age: 0 };
  const dt = 1 / 60;
  let best = Infinity;
  const heights = state.heights;
  for (let t = 0; t < maxT; t += dt) {
    const res = stepProjectile(p, heights, state.width, state.height, wind, dt);
    const d = Math.hypot(p.x - target.x, (p.y) - (target.y - TANK_HALF_H));
    if (d < best) best = d;
    if (res.hit) break;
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

  // aim angle spans 0..180 so the AI can shoot to either side
  let best = null;
  for (let power = 35; power <= 100; power += 8) {
    for (let angle = 15; angle <= 165; angle += 5) {
      const a = (angle * Math.PI) / 180;
      const speed = (power / 100) * MAX_SPEED * weapon.power;
      const vx = Math.cos(a) * speed;
      const vy = -Math.sin(a) * speed;
      const mx = tank.x + Math.cos(a) * 20;
      const my = tank.y - 10 - Math.sin(a) * 20;
      const score = simulate(state, mx, my, vx, vy, target, state.wind);
      if (!best || score < best.score) best = { score, angle, power };
    }
  }
  // add noise; harder CPUs get less noise
  const err = (state.rng() * 2 - 1) * (10 - difficulty * 8);
  const angle = Math.max(5, Math.min(175, best.angle + err));
  tank.facing = angle <= 90 ? 1 : -1;
  return {
    weaponId,
    angle,
    power: Math.max(10, Math.min(100, best.power + err * 0.6)),
  };
}
