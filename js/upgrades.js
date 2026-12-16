// Upgrade placement, build countdown, hit tests and destruction. Pure module (no DOM).
import { surfaceY, isSolid, clampX, planetGeometry, columnAngle } from './terrain.js';
import { TANK_HALF_W, TANK_HALF_H } from './physics.js';
import { UPGRADE_CONFIG } from './config/weapons.config.js';

let nextUpgradeId = 1;

export function resetUpgradeIds() {
  nextUpgradeId = 1;
}

// Arc-length distance along the planet surface between two x positions.
export function surfaceArcDistance(x1, x2, planet) {
  const phi1 = columnAngle(x1, planet);
  const phi2 = columnAngle(x2, planet);
  return Math.abs(phi2 - phi1) * planet.R;
}

// Check whether a placement at (x, y) is valid: within range of the tank,
// on solid ground, not overlapping a tank or another upgrade.
export function isValidPlacement(state, tank, x, upgradeSize) {
  const g = state.planet;
  const y = surfaceY(state.heights, x, state.width);
  
  // Must be on solid ground (the surface itself)
  if (y >= state.height) return false;
  
  // Range check: within placementRangeTanks * tank width along the surface
  const rangePx = UPGRADE_CONFIG.placementRangeTanks * (TANK_HALF_W * 2);
  const arcDist = surfaceArcDistance(tank.x, x, g);
  if (arcDist > rangePx) return false;
  
  // Must not overlap any living tank
  for (const t of state.tanks) {
    if (!t.alive) continue;
    if (Math.abs(t.x - x) < TANK_HALF_W + upgradeSize / 2) return false;
  }
  
  // Must not overlap any existing upgrade
  if (state.upgrades) {
    for (const u of state.upgrades) {
      if (Math.abs(u.x - x) < upgradeSize) return false;
    }
  }
  
  return true;
}

// Get all valid placement x positions for a tank (sampled along the surface).
export function getValidPlacementXs(state, tank, upgradeSize) {
  const g = state.planet;
  const rangePx = UPGRADE_CONFIG.placementRangeTanks * (TANK_HALF_W * 2);
  const valid = [];
  const step = 2;
  const minX = Math.max(0, tank.x - rangePx);
  const maxX = Math.min(state.width - 1, tank.x + rangePx);
  for (let x = Math.round(minX); x <= maxX; x += step) {
    if (isValidPlacement(state, tank, x, upgradeSize)) {
      valid.push(x);
    }
  }
  return valid;
}

// Create a new upgrade under construction.
export function createUpgrade(state, ownerIndex, weaponId, x) {
  const y = surfaceY(state.heights, x, state.width);
  const weapon = state.weapons.find((w) => w.id === weaponId) || null;
  const buildTurns = weapon ? weapon.buildTurns : 1;
  const upgrade = {
    id: nextUpgradeId++,
    owner: ownerIndex,
    weaponId,
    x,
    y,
    remainingTurns: buildTurns,
    complete: false,
  };
  if (!state.upgrades) state.upgrades = [];
  state.upgrades.push(upgrade);
  return upgrade;
}

// Tick the build countdown for all upgrades owned by the given player.
// Called at the start of the owner's turn. Returns events for completions.
export function tickOwnerUpgrades(state, ownerIndex) {
  const events = [];
  if (!state.upgrades) return events;
  for (const u of state.upgrades) {
    if (u.owner !== ownerIndex || u.complete) continue;
    u.remainingTurns--;
    if (u.remainingTurns <= 0) {
      u.complete = true;
      u.remainingTurns = 0;
      events.push({ type: 'upgrade_complete', upgrade: u, weaponId: u.weaponId, owner: ownerIndex });
    }
  }
  return events;
}

// Count complete upgrades of a weapon owned by a player.
export function countCompleteUpgrades(state, ownerIndex, weaponId) {
  if (!state.upgrades) return 0;
  return state.upgrades.filter((u) => u.owner === ownerIndex && u.weaponId === weaponId && u.complete).length;
}

// Destroy an upgrade. Returns an event describing the destruction.
// If it was the last complete upgrade of a weapon, the weapon is lost.
export function destroyUpgrade(state, upgradeId) {
  if (!state.upgrades) return null;
  const idx = state.upgrades.findIndex((u) => u.id === upgradeId);
  if (idx === -1) return null;
  const u = state.upgrades[idx];
  state.upgrades.splice(idx, 1);
  
  const wasComplete = u.complete;
  const event = {
    type: 'upgrade_destroyed',
    upgrade: u,
    x: u.x,
    y: u.y,
    weaponId: u.weaponId,
    owner: u.owner,
    wasComplete,
  };
  
  // If it was complete, check if it was the last complete upgrade of this weapon
  if (wasComplete) {
    const remaining = countCompleteUpgrades(state, u.owner, u.weaponId);
    if (remaining === 0) {
      event.weaponLost = true;
    }
  }
  
  return event;
}

// Remove all upgrades owned by a player (when the tank is destroyed).
export function removePlayerUpgrades(state, ownerIndex) {
  if (!state.upgrades) return [];
  const removed = [];
  state.upgrades = state.upgrades.filter((u) => {
    if (u.owner === ownerIndex) {
      removed.push(u);
      return false;
    }
    return true;
  });
  return removed;
}

// Hit test: does a point (px, py) hit an upgrade? Uses a circular hit radius.
export function hitTestUpgrade(state, px, py, hitRadius) {
  if (!state.upgrades) return null;
  for (const u of state.upgrades) {
    const r = hitRadius ?? (UPGRADE_CONFIG.spriteScaleOfTank * TANK_HALF_W * 2) / 2;
    const d = Math.hypot(u.x - px, u.y - py);
    if (d <= r) return u;
  }
  return null;
}

// Hit test: does an explosion at (cx, cy) with radius r touch any upgrade?
export function hitTestExplosion(state, cx, cy, radius) {
  if (!state.upgrades) return [];
  const hit = [];
  const upgradeRadius = (UPGRADE_CONFIG.spriteScaleOfTank * TANK_HALF_W * 2) / 2;
  for (const u of state.upgrades) {
    const d = Math.hypot(u.x - cx, u.y - cy);
    if (d <= radius + upgradeRadius) {
      hit.push(u);
    }
  }
  return hit;
}

// Hit test: does a fire patch at (fx, fy) touch an upgrade? (napalm flames)
export function hitTestFire(state, fx, fy, fireRadius = 16) {
  if (!state.upgrades) return [];
  const hit = [];
  const upgradeRadius = (UPGRADE_CONFIG.spriteScaleOfTank * TANK_HALF_W * 2) / 2;
  for (const u of state.upgrades) {
    const d = Math.hypot(u.x - fx, (u.y - 4) - fy);
    if (d <= fireRadius + upgradeRadius) {
      hit.push(u);
    }
  }
  return hit;
}

// Get the upgrade draw size in pixels.
export function upgradeSizePx() {
  return UPGRADE_CONFIG.spriteScaleOfTank * TANK_HALF_W * 2;
}
