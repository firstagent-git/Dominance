// Full-match simulation: CPU vs CPU games must terminate with a winner or a draw
// within a sane number of turns. Guards against stalemates and engine soft-locks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, update, fire, selectWeapon, currentTank } from '../js/game.js';
import { chooseShot } from '../js/ai.js';

function playMatch(seed, players = 2, maxTurns = 1200) {
  const state = createGame({
    seed,
    playerConfigs: Array.from({ length: players }, (_, i) => ({ name: `CPU${i}`, isCPU: true })),
  });
  let turns = 0;
  while (state.phase !== 'gameover' && turns < maxTurns) {
    if (state.phase === 'aim') {
      const t = currentTank(state);
      if (!t) { update(state, 1 / 60); continue; }
      const shot = chooseShot(state, t, 1);
      selectWeapon(state, shot.weaponId);
      state.aim.angle = shot.angle;
      state.aim.power = shot.power;
      fire(state);
      turns++;
    }
    for (let i = 0; i < 60 * 20 && state.phase === 'resolving'; i++) update(state, 1 / 60);
    for (let i = 0; i < 30 && state.phase === 'aim'; i++) update(state, 1 / 60);
  }
  return { state, turns };
}

test('CPU vs CPU matches terminate with a winner or draw', () => {
  for (const seed of [1, 7, 42]) {
    const { state, turns } = playMatch(seed, 2);
    assert.equal(state.phase, 'gameover', `seed ${seed} game over after ${turns} turns`);
    assert.ok(state.winner !== null || state.draw, `seed ${seed} has a result`);
    assert.ok(turns < 1200, `seed ${seed} finished in ${turns} turns`);
  }
});

test('4-player CPU free-for-all terminates', () => {
  const { state, turns } = playMatch(2024, 4, 1500);
  assert.equal(state.phase, 'gameover', `4p game over after ${turns} turns`);
  const alive = state.players.filter((p) => p.alive && p.lives > 0);
  assert.ok(alive.length <= 1, 'at most one survivor');
});
