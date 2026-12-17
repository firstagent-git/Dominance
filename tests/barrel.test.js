import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BARREL_LENGTH, BARREL_MOUNT_OFFSET, TANK_HALF_H } from '../js/physics.js';
import { planetGeometry, WORLD_W, WORLD_H } from '../js/terrain.js';
import { fireWeapon, getWeapon, launchDirection, muzzlePosition, tankUp } from '../js/weapons.js';

function makeTank(planet) {
  return { index: 0, x: planet.cx + 120, y: planet.cy - planet.R + 40 };
}

test('compact barrel keeps the original turret mount', () => {
  assert.equal(BARREL_LENGTH, 15);
  assert.equal(BARREL_MOUNT_OFFSET, TANK_HALF_H * 2 - 1);
});

test('muzzle follows continuous fractional aim angles', () => {
  const planet = planetGeometry(WORLD_W, WORLD_H);
  const tank = makeTank(planet);
  const up = tankUp(tank, planet);
  for (const angle of [0, 17.3, 45, 90, 133.7, 180]) {
    const dir = launchDirection(tank, angle, planet);
    const muzzle = muzzlePosition(tank, angle, planet);
    const expectedX = tank.x + up.x * BARREL_MOUNT_OFFSET + dir.x * BARREL_LENGTH;
    const expectedY = tank.y + up.y * BARREL_MOUNT_OFFSET + dir.y * BARREL_LENGTH;
    assert.ok(Math.abs(muzzle.x - expectedX) < 1e-9);
    assert.ok(Math.abs(muzzle.y - expectedY) < 1e-9);
  }
});

test('projectile starts at the compact muzzle with the unchanged launch direction', () => {
  const planet = planetGeometry(WORLD_W, WORLD_H);
  const tank = makeTank(planet);
  const weapon = getWeapon('shell');
  const angle = 47.3;
  const { effects } = fireWeapon(weapon, tank, angle, 65, planet);
  const projectile = effects[0].p;
  const muzzle = muzzlePosition(tank, angle, planet);
  const dir = launchDirection(tank, angle, planet);
  const speed = Math.hypot(projectile.vx, projectile.vy);
  assert.equal(projectile.x, muzzle.x);
  assert.equal(projectile.y, muzzle.y);
  assert.ok(Math.abs(projectile.vx / speed - dir.x) < 1e-9);
  assert.ok(Math.abs(projectile.vy / speed - dir.y) < 1e-9);
});
