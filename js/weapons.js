// Weapon roster and firing rules. Pure module (no DOM).
// A weapon's `fire` returns a list of "launched" effects consumed by game.js:
//   { kind: 'projectile', p: {...} }  — ballistic entity
//   { kind: 'mine', x, y }             — placed mine
//   { kind: 'teleport', tank, x, y }   — instant reposition (costs the turn)
//   { kind: 'skip' }                   — end turn immediately
//   { kind: 'shield', tank }            — defensive buff until the owner's next turn

export const WEAPONS = [
  { id: 'shell',   name: 'Shell',        ammo: Infinity, power: 1.0, desc: 'Standard explosive shell (unlimited)' },
  { id: 'grenade', name: 'Grenade',      ammo: 5,  power: 0.85, desc: 'Bounces before exploding' },
  { id: 'shotgun', name: 'Shotgun',      ammo: 4,  power: 0.9,  desc: 'Three close-range pellets' },
  { id: 'missile', name: 'Missile',      ammo: 3,  power: 0.7,  desc: 'Accelerates in flight' },
  { id: 'bunker',  name: 'Bunker Buster', ammo: 2, power: 0.8,  desc: 'Drills into the ground, huge crater' },
  { id: 'mine',    name: 'Mine',         ammo: 3,  power: 0,    desc: 'Proximity mine, arms after a turn' },
  { id: 'napalm',  name: 'Napalm',       ammo: 2,  power: 0.75, desc: 'Scatters burning fire' },
  { id: 'teleport', name: 'Teleport',     ammo: 2,  power: 0,    desc: 'Beam to a random safe spot' },
  { id: 'shield',  name: 'Shield',       ammo: 3,  power: 0,    desc: 'Blocks most damage until your next turn' },
  { id: 'skip',    name: 'Skip Turn',    ammo: 5,  power: 0,    desc: 'Pass' },
];

export function getWeapon(id) {
  return WEAPONS.find((w) => w.id === id) || WEAPONS[0];
}

const MAX_SPEED = 620; // px/s at power 100

// Aim angle is 0..180 degrees: 0 = horizontal right, 90 = straight up,
// 180 = horizontal left. No separate facing flag needed for ballistics.
export function muzzlePosition(tank, angleDeg) {
  const a = (angleDeg * Math.PI) / 180;
  const mx = tank.x + Math.cos(a) * 20;
  const my = (tank.y - 10) - Math.sin(a) * 20;
  return { x: mx, y: my };
}

// facing is derived from the aim angle (used for sprite mirroring)
export function facingForAngle(angleDeg) {
  return angleDeg <= 90 ? 1 : -1;
}

// Fire a weapon from a tank. angleDeg: 0 = right, 90 = straight up, 180 = left.
// Returns { effects, events } — events are immediate (sound/visual) markers.
export function fireWeapon(weapon, tank, angleDeg, power) {
  const effects = [];
  const events = [{ type: 'shot', weapon: weapon.id, x: tank.x, y: tank.y - 12 }];
  const a = (angleDeg * Math.PI) / 180;
  const speed = (power / 100) * MAX_SPEED * weapon.power;
  const vx = Math.cos(a) * speed;
  const vy = -Math.sin(a) * speed;
  const from = muzzlePosition(tank, angleDeg);

  const baseProjectile = (over = {}) => ({
    kind: 'projectile',
    p: {
      x: from.x, y: from.y, vx, vy, age: 0,
      weapon: weapon.id,
      radius: over.radius ?? 16,
      maxDamage: over.maxDamage ?? 34,
      type: over.type ?? 'shell',
      bounces: over.bounces ?? 0,
      accel: over.accel ?? 0,
      drill: over.drill ?? 0,
      napalm: over.napalm ?? 0,
    },
  });

  switch (weapon.id) {
    case 'shell':
      effects.push(baseProjectile());
      break;
    case 'grenade':
      effects.push(baseProjectile({ type: 'grenade', bounces: 3, radius: 20, maxDamage: 40 }));
      break;
    case 'shotgun': {
      for (let i = -1; i <= 1; i++) {
        const sp = speed * (0.92 + 0.08 * (i + 1));
        effects.push({
          kind: 'projectile',
          p: {
            x: from.x, y: from.y,
            vx: Math.cos(a + i * 0.06) * sp,
            vy: -Math.sin(a + i * 0.06) * sp,
            age: 0, weapon: 'shotgun', radius: 10, maxDamage: 16, type: 'shell', bounces: 0,
          },
        });
      }
      break;
    }
    case 'missile':
      effects.push(baseProjectile({ type: 'missile', accel: 260, radius: 18, maxDamage: 42 }));
      break;
    case 'bunker':
      effects.push(baseProjectile({ type: 'bunker', drill: 46, radius: 22, maxDamage: 55 }));
      break;
    case 'mine':
      effects.push({ kind: 'mine', x: tank.x + Math.cos((angleDeg * Math.PI) / 180) * 16, y: tank.y - 2, owner: tank.index, armed: false });
      break;
    case 'napalm':
      effects.push(baseProjectile({ type: 'napalm', napalm: 5, radius: 14, maxDamage: 10 }));
      break;
    case 'teleport':
      effects.push({ kind: 'teleport', tank });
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
