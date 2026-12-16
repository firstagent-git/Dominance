// Weapon roster and firing rules. Pure module (no DOM).
// Aiming happens in the tank's local frame on the planet surface: 90 deg = straight
// "up" (radially away from the planet center), 0/180 deg = along the surface tangent.
// A weapon's `fire` returns a list of "launched" effects consumed by game.js:
//   { kind: 'projectile', p: {...} }  — ballistic entity
//   { kind: 'skip' }                   — end turn immediately
//   { kind: 'shield', tank }           — defensive buff until the owner's next turn

import { planetGeometry, isSolid, WORLD_W, WORLD_H } from './terrain.js';
import { TANK_HALF_H } from './physics.js';
import { WEAPON_CONFIG } from './config/weapons.config.js';

export const WEAPONS = WEAPON_CONFIG.map((w) => ({
  id: w.id,
  name: w.name,
  ammo: w.ammo,
  power: w.power,
  flightSpeed: w.flightSpeed,
  desc: w.desc,
  startsUnlocked: w.startsUnlocked,
  buildable: w.buildable,
  buildTurns: w.buildTurns,
  sprite: w.sprite,
}));

export function getWeapon(id) {
  return WEAPONS.find((w) => w.id === id) || WEAPONS[0];
}

const MAX_SPEED = 620; // px/s at power 100

// Outward radial unit vector ("local up") of a tank on the planet surface.
export function tankUp(tank, planet) {
  const dx = tank.x - planet.cx;
  const dy = tank.y - planet.cy;
  const d = Math.hypot(dx, dy) || 1;
  return { x: dx / d, y: dy / d };
}

// Unit launch direction for an aim angle in the tank's local frame:
// 0 = along the surface to the right, 90 = straight up (radially outward),
// 180 = along the surface to the left.
export function launchDirection(tank, angleDeg, planet) {
  const up = tankUp(tank, planet);
  const right = { x: -up.y, y: up.x }; // local tangent pointing "right"
  const a = (angleDeg * Math.PI) / 180;
  return {
    x: right.x * Math.cos(a) + up.x * Math.sin(a),
    y: right.y * Math.cos(a) + up.y * Math.sin(a),
  };
}

// Convert a world-space target point into a local aim angle (0..180 deg) for a tank.
export function aimAngleAt(tank, tx, ty, planet) {
  const up = tankUp(tank, planet);
  const right = { x: -up.y, y: up.x };
  const dx = tx - tank.x;
  const dy = ty - (tank.y - 10);
  const ang = Math.atan2(dx * up.x + dy * up.y, dx * right.x + dy * right.y);
  return Math.max(0, Math.min(180, (ang * 180) / Math.PI));
}

// Muzzle position: at the tip of the barrel, which is mounted on top of the hull
// (TANK_HALF_H * 2 - 1 along local up) and 24px long along the aim direction — the
// same spot the renderer draws the barrel at. On steep slopes the fixed offset
// can end up inside the ground, so when terrain data is provided the muzzle is
// walked outward along the barrel until it is in free space (a shell must never
// start buried in the hillside).
export function muzzlePosition(tank, angleDeg, planet = planetGeometry(WORLD_W, WORLD_H), heights = null, width = WORLD_W) {
  const up = tankUp(tank, planet);
  const dir = launchDirection(tank, angleDeg, planet);
  let mx = tank.x + up.x * (TANK_HALF_H * 2 - 1) + dir.x * 24;
  let my = tank.y + up.y * (TANK_HALF_H * 2 - 1) + dir.y * 24;
  if (heights) {
    for (let i = 0; i < 20 && isSolid(heights, width, mx, my); i++) {
      mx += dir.x * 2;
      my += dir.y * 2;
    }
  }
  return { x: mx, y: my };
}

// facing is derived from the aim angle (used for sprite mirroring)
export function facingForAngle(angleDeg) {
  return angleDeg <= 90 ? 1 : -1;
}

// Fire a weapon from a tank. angleDeg: 0 = right along the surface, 90 = straight
// up, 180 = left. Returns { effects, events }.
export function fireWeapon(weapon, tank, angleDeg, power, planet = planetGeometry(WORLD_W, WORLD_H), heights = null, width = WORLD_W) {
  const effects = [];
  const events = [{ type: 'shot', weapon: weapon.id, x: tank.x, y: tank.y - 12 }];
  const speed = (power / 100) * MAX_SPEED * weapon.power;
  const from = muzzlePosition(tank, angleDeg, planet, heights, width);

  const baseProjectile = (over = {}) => {
    const dir = launchDirection(tank, angleDeg, planet);
    return {
      kind: 'projectile',
      p: {
        x: from.x, y: from.y, vx: dir.x * speed, vy: dir.y * speed, age: 0,
        weapon: weapon.id, owner: tank.index, flightSpeed: weapon.flightSpeed, flightDistance: 0, parked: false,
        radius: over.radius ?? 32,
        maxDamage: over.maxDamage ?? 48,
        type: over.type ?? 'shell',
        bounces: over.bounces ?? 0,
        accel: over.accel ?? 0,
        drill: over.drill ?? 0,
        napalm: over.napalm ?? 0,
      },
    };
  };

  switch (weapon.id) {
    case 'shell':
      effects.push(baseProjectile());
      break;
    case 'grenade':
      effects.push(baseProjectile({ type: 'grenade', bounces: 3, radius: 26, maxDamage: 45 }));
      break;
    case 'shotgun': {
      for (let i = -1; i <= 1; i++) {
        const dir = launchDirection(tank, angleDeg + i * 3.44, planet);
        const sp = speed * (0.92 + 0.08 * (i + 1));
        effects.push({
          kind: 'projectile',
          p: {
            x: from.x, y: from.y,
            vx: dir.x * sp,
            vy: dir.y * sp,
            age: 0, weapon: 'shotgun', owner: tank.index, flightSpeed: null, flightDistance: 0, parked: false, radius: 12, maxDamage: 18, type: 'shell', bounces: 0,
          },
        });
      }
      break;
    }
    case 'missile':
      effects.push(baseProjectile({ type: 'missile', accel: 260, radius: 24, maxDamage: 48 }));
      break;
    case 'bunker':
      effects.push(baseProjectile({ type: 'bunker', drill: 46, radius: 30, maxDamage: 60 }));
      break;
    case 'napalm':
      effects.push(baseProjectile({ type: 'napalm', napalm: 5, radius: 18, maxDamage: 12 }));
      break;
    case 'shield':
      effects.push({ kind: 'shield', tank });
      break;
    case 'skip':
      effects.push({ kind: 'skip' });
      break;
    default:
      effects.push(baseProjectile());
  }
  return { effects, events };
}
