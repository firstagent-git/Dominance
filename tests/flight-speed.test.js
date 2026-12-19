import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, fire, update, selectWeapon, forceSkip, drainEvents } from '../js/game.js';
import { WEAPONS, getWeapon } from '../js/weapons.js';

const configs = [{ name: 'A' }, { name: 'B' }];
function tickUntil(state, predicate, limit = 3000) {
  for (let i = 0; i < limit && !predicate(); i++) update(state, 1 / 60);
  assert.ok(predicate(), 'expected game state reached');
}

test('shell parks after at most 35% of screen width and ends the turn', () => {
  const state = createGame({ playerConfigs: configs, seed: 812 });
  fire(state, { angle: 90, power: 100 });
  tickUntil(state, () => state.phase === 'aim');
  const p = state.projectiles[0];
  assert.ok(p?.parked, 'shell remains in flight, parked');
  assert.ok(p.flightDistance <= 0.35 * state.width + 1e-6);
  assert.ok(p.flightDistance > 0.34 * state.width);
  assert.equal(state.current, 1, 'turn passes after shell parks');
});

test('parked shell stays still on opponent turn, then resumes when owner fires', () => {
  const state = createGame({ playerConfigs: configs, seed: 812 });
  fire(state, { angle: 90, power: 100 });
  tickUntil(state, () => state.phase === 'aim');
  const p = state.projectiles[0];
  const before = { x: p.x, y: p.y, distance: p.flightDistance };
  for (let i = 0; i < 60; i++) update(state, 1 / 60);
  assert.deepEqual({ x: p.x, y: p.y, distance: p.flightDistance }, before);
  forceSkip(state);
  assert.equal(state.current, 0);
  fire(state, { angle: 90, power: 100 });
  assert.equal(p.parked, false);
  assert.equal(p.flightDistance, 0);
  update(state, 1 / 60);
  assert.ok(p.y !== before.y || p.x !== before.x, 'projectile moves after owner shot');
});

test('shotgun pellets have unlimited distance budgets and resolve without parking', () => {
  const state = createGame({ playerConfigs: configs, seed: 42 });
  selectWeapon(state, 'shotgun');
  fire(state, { angle: 90, power: 100 });
  assert.equal(state.projectiles.length, 3);
  assert.ok(state.projectiles.every((p) => p.flightSpeed === null));
  tickUntil(state, () => state.current === 1 && state.phase === 'aim');
  assert.equal(state.projectiles.length, 0);
});

test('weapon flight-speed table matches design', () => {
  const expected = { shell: 0.35, grenade: 0.25, shotgun: null, missile: 0.60,
    bunker: 0.25, napalm: 0.25, shield: null, skip: null };
  assert.deepEqual(Object.fromEntries(WEAPONS.map((w) => [w.id, w.flightSpeed])), expected);
});

test('napalm plane parks at the per-turn limit and releases only at the power-selected distance', () => {
  const state = createGame({ playerConfigs: configs, seed: 812 });
  const t = state.tanks[0];
  t.unlocked.push('napalm');
  t.ammo.napalm = 2;
  selectWeapon(state, 'napalm');
  fire(state, { angle: 90, power: 100 });
  const plane = state.projectiles[0];
  const budget = getWeapon('napalm').flightSpeed * state.width;
  assert.equal(plane.type, 'napalm_plane');
  assert.equal(plane.targetDist, state.width);
  let releases = 0;
  const resolveTurn = () => {
    for (let i = 0; i < 3000 && state.phase === 'resolving'; i++) {
      update(state, 1 / 60);
      for (const e of drainEvents(state)) if (e.type === 'napalm_release') releases++;
    }
    assert.equal(state.phase, 'aim', 'turn resolved');
  };

  resolveTurn();
  assert.equal(releases, 0, 'no payload when the first turn budget is spent');
  assert.ok(plane.parked, 'plane parks instead of dropping at the per-turn limit');
  assert.ok(plane.flightDistance <= budget + 1e-6);
  assert.ok(plane.flownDist < plane.targetDist);
  const before = { x: plane.x, y: plane.y, flown: plane.flownDist };
  for (let i = 0; i < 60; i++) update(state, 1 / 60);
  assert.deepEqual({ x: plane.x, y: plane.y, flown: plane.flownDist }, before, 'plane stays parked on the opponent turn');

  for (let turn = 0; turn < 5 && releases === 0; turn++) {
    if (state.current !== 0) forceSkip(state);
    assert.equal(state.current, 0);
    forceSkip(state);
    assert.equal(plane.parked, false, 'owner action resumes the plane');
    assert.equal(plane.flightDistance, 0, 'owner action grants a fresh per-turn budget');
    resolveTurn();
  }
  assert.ok(releases > 0, 'payload is released after flying the power-selected distance over multiple turns');
  assert.ok(plane.flownDist >= plane.targetDist);
});
