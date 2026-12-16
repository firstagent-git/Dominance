import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import {
  resetUpgradeIds,
  surfaceArcDistance,
  isValidPlacement,
  getValidPlacementXs,
  createUpgrade,
  tickOwnerUpgrades,
  countCompleteUpgrades,
  destroyUpgrade,
  removePlayerUpgrades,
  hitTestUpgrade,
  hitTestExplosion,
  hitTestFire,
  upgradeSizePx,
} from '../js/upgrades.js';
import { UPGRADE_CONFIG } from '../js/config/weapons.config.js';
import { TANK_HALF_W } from '../js/physics.js';
import { surfaceY, planetGeometry } from '../js/terrain.js';

function makeState() {
  return createGame({ playerConfigs: [{ name: 'A' }, { name: 'B' }], seed: 42 });
}

test('config: buildTurns values are in range 1-4 and unique ids', () => {
  const ids = new Set();
  for (const w of (await import('../js/config/weapons.config.js')).WEAPON_CONFIG) {
    assert.ok(!ids.has(w.id), `duplicate id ${w.id}`);
    ids.add(w.id);
    if (w.buildable) {
      assert.ok(w.buildTurns >= 1 && w.buildTurns <= 4, `${w.id} buildTurns ${w.buildTurns} in 1-4`);
    }
  }
});

test('config: only shell and skip start unlocked', () => {
  const { WEAPON_CONFIG } = await import('../js/config/weapons.config.js');
  const unlocked = WEAPON_CONFIG.filter((w) => w.startsUnlocked).map((w) => w.id);
  assert.deepEqual(unlocked.sort(), ['shell', 'skip']);
});

test('placement: within range along the surface is valid', () => {
  const state = makeState();
  resetUpgradeIds();
  const tank = state.tanks[0];
  const size = upgradeSizePx();
  // Place close to the tank (within range)
  const rangePx = UPGRADE_CONFIG.placementRangeTanks * (TANK_HALF_W * 2);
  // Find a valid x near the tank
  const validXs = getValidPlacementXs(state, tank, size);
  assert.ok(validXs.length > 0, 'there are valid placement positions');
  for (const x of validXs) {
    const arcDist = surfaceArcDistance(tank.x, x, state.planet);
    assert.ok(arcDist <= rangePx + 1, `x=${x} within range`);
  }
});

test('placement: outside range is invalid', () => {
  const state = makeState();
  const tank = state.tanks[0];
  const size = upgradeSizePx();
  const rangePx = UPGRADE_CONFIG.placementRangeTanks * (TANK_HALF_W * 2);
  const farX = Math.round(tank.x + rangePx + 50);
  if (farX < state.width) {
    assert.equal(isValidPlacement(state, tank, farX, size), false, 'too far');
  }
});

test('placement: overlapping a tank is invalid', () => {
  const state = makeState();
  const tank = state.tanks[0];
  const otherTank = state.tanks[1];
  const size = upgradeSizePx();
  assert.equal(isValidPlacement(state, tank, Math.round(otherTank.x), size), false, 'cannot place on another tank');
});

test('build: createUpgrade starts a build with correct remaining turns', () => {
  const state = makeState();
  resetUpgradeIds();
  const tank = state.tanks[0];
  const size = upgradeSizePx();
  const validXs = getValidPlacementXs(state, tank, size);
  const x = validXs[0];
  const u = createUpgrade(state, 0, 'grenade', x);
  assert.equal(u.owner, 0);
  assert.equal(u.weaponId, 'grenade');
  assert.equal(u.remainingTurns, 2);
  assert.equal(u.complete, false);
  assert.equal(state.upgrades.length, 1);
});

test('countdown: tickOwnerUpgrades decrements and completes', () => {
  const state = makeState();
  resetUpgradeIds();
  const tank = state.tanks[0];
  const size = upgradeSizePx();
  const x = getValidPlacementXs(state, tank, size)[0];
  const u = createUpgrade(state, 0, 'grenade', x);
  
  let events = tickOwnerUpgrades(state, 0);
  assert.equal(u.remainingTurns, 1);
  assert.equal(u.complete, false);
  assert.equal(events.length, 0);
  
  events = tickOwnerUpgrades(state, 0);
  assert.equal(u.remainingTurns, 0);
  assert.equal(u.complete, true);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'upgrade_complete');
  assert.equal(events[0].weaponId, 'grenade');
});

test('countdown: only ticks the owner upgrades', () => {
  const state = makeState();
  resetUpgradeIds();
  const tank = state.tanks[0];
  const size = upgradeSizePx();
  const x = getValidPlacementXs(state, tank, size)[0];
  const u = createUpgrade(state, 0, 'grenade', x);
  
  // Tick for player 1 (not the owner) — should not affect it
  const events = tickOwnerUpgrades(state, 1);
  assert.equal(u.remainingTurns, 2);
  assert.equal(events.length, 0);
});

test('destruction: destroying a complete upgrade marks weapon lost when last', () => {
  const state = makeState();
  resetUpgradeIds();
  const tank = state.tanks[0];
  const size = upgradeSizePx();
  const x = getValidPlacementXs(state, tank, size)[0];
  const u = createUpgrade(state, 0, 'grenade', x);
  u.complete = true;
  
  const event = destroyUpgrade(state, u.id);
  assert.ok(event);
  assert.equal(event.wasComplete, true);
  assert.equal(event.weaponLost, true, 'last complete upgrade destroyed -> weapon lost');
  assert.equal(state.upgrades.length, 0);
});

test('destruction: destroying one of two complete upgrades keeps the weapon', () => {
  const state = makeState();
  resetUpgradeIds();
  const tank = state.tanks[0];
  const size = upgradeSizePx();
  const validXs = getValidPlacementXs(state, tank, size);
  const u1 = createUpgrade(state, 0, 'grenade', validXs[0]);
  const u2 = createUpgrade(state, 0, 'grenade', validXs[Math.min(1, validXs.length - 1)]);
  u1.complete = true;
  u2.complete = true;
  
  const event = destroyUpgrade(state, u1.id);
  assert.equal(event.weaponLost, false, 'one complete upgrade remains');
  assert.equal(countCompleteUpgrades(state, 0, 'grenade'), 1);
});

test('destruction: destroying an upgrade under construction does not affect weapons', () => {
  const state = makeState();
  resetUpgradeIds();
  const tank = state.tanks[0];
  const size = upgradeSizePx();
  const x = getValidPlacementXs(state, tank, size)[0];
  const u = createUpgrade(state, 0, 'grenade', x);
  // Still under construction
  
  const event = destroyUpgrade(state, u.id);
  assert.ok(event);
  assert.equal(event.wasComplete, false);
  assert.equal(event.weaponLost, undefined);
});

test('removePlayerUpgrades: removes all upgrades of a player', () => {
  const state = makeState();
  resetUpgradeIds();
  const tank = state.tanks[0];
  const size = upgradeSizePx();
  const validXs = getValidPlacementXs(state, tank, size);
  createUpgrade(state, 0, 'grenade', validXs[0]);
  createUpgrade(state, 0, 'shield', validXs[Math.min(1, validXs.length - 1)]);
  createUpgrade(state, 1, 'grenade', validXs[0]); // different owner
  
  const removed = removePlayerUpgrades(state, 0);
  assert.equal(removed.length, 2);
  assert.equal(state.upgrades.length, 1);
  assert.equal(state.upgrades[0].owner, 1);
});

test('hit test: projectile hit detects upgrade at point', () => {
  const state = makeState();
  resetUpgradeIds();
  const tank = state.tanks[0];
  const size = upgradeSizePx();
  const x = getValidPlacementXs(state, tank, size)[0];
  const u = createUpgrade(state, 0, 'grenade', x);
  
  const hit = hitTestUpgrade(state, u.x, u.y, 10);
  assert.equal(hit?.id, u.id);
  
  const miss = hitTestUpgrade(state, u.x + 100, u.y, 10);
  assert.equal(miss, null);
});

test('hit test: explosion touching upgrade destroys it', () => {
  const state = makeState();
  resetUpgradeIds();
  const tank = state.tanks[0];
  const size = upgradeSizePx();
  const x = getValidPlacementXs(state, tank, size)[0];
  const u = createUpgrade(state, 0, 'grenade', x);
  
  const hits = hitTestExplosion(state, u.x, u.y, 20);
  assert.ok(hits.some((h) => h.id === u.id));
  
  const farHits = hitTestExplosion(state, u.x + 200, u.y, 20);
  assert.equal(farHits.length, 0);
});

test('hit test: napalm fire touching upgrade destroys it, nearby does not', () => {
  const state = makeState();
  resetUpgradeIds();
  const tank = state.tanks[0];
  const size = upgradeSizePx();
  const x = getValidPlacementXs(state, tank, size)[0];
  const u = createUpgrade(state, 0, 'napalm', x);
  
  // Fire directly on the upgrade
  const touchHits = hitTestFire(state, u.x, u.y - 4, 16);
  assert.ok(touchHits.some((h) => h.id === u.id), 'fire touching upgrade hits');
  
  // Fire far away
  const farHits = hitTestFire(state, u.x + 200, u.y, 16);
  assert.equal(farHits.length, 0, 'fire far away does not hit');
});

test('surfaceArcDistance: measures arc length along planet surface', () => {
  const state = makeState();
  const g = state.planet;
  const d = surfaceArcDistance(100, 200, g);
  assert.ok(d > 0);
  // Symmetric
  assert.ok(Math.abs(surfaceArcDistance(100, 200, g) - surfaceArcDistance(200, 100, g)) < 1e-9);
});
