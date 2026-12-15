// Core game state machine. Pure module (no DOM) — unit-testable in Node.
import { WORLD_W, WORLD_H, generateTerrain, planetGeometry, findSpawn, findSpawnApart, placeSpawns, isAreaFree, makeRng, surfaceY } from './terrain.js';
import { stepProjectile, bounceProjectile, explode, settleTanks, checkFallout, TANK_HALF_H } from './physics.js';
import { WEAPONS, getWeapon, fireWeapon, muzzlePosition, facingForAngle } from './weapons.js';

export const START_LIVES = 3;
export const TANK_HP = 100;

export const PLAYER_COLORS = ['#ff5252', '#4fc3f7', '#9ccc65', '#ffb142'];

export function createGame({ playerConfigs, seed = 1, width = WORLD_W, height = WORLD_H }) {
  const rng = makeRng(seed ^ 0xabcdef);
  const planet = planetGeometry(width, height);
  const heights = generateTerrain(seed, width, height);
  const players = playerConfigs.map((cfg, i) => ({
    index: i,
    name: cfg.name || `Player ${i + 1}`,
    color: cfg.color || PLAYER_COLORS[i % PLAYER_COLORS.length],
    isCPU: !!cfg.isCPU,
    lives: START_LIVES,
    alive: true,
    elims: 0,
  }));
  // Tanks are placed at least width/numPlayers apart: half a screen for 2 players,
  // a third for 3, a quarter for 4.
  const minSpawnDist = width / players.length;
  const spots = placeSpawns(heights, width, height, rng, players.length, minSpawnDist);
  const tanks = players.map((p, i) => {
    const spot = spots[i];
    const ammo = {};
    for (const w of WEAPONS) ammo[w.id] = w.ammo;
    return {
      index: p.index, player: p, x: spot.x, y: spot.y, hp: TANK_HP,
      alive: true, facing: rng() < 0.5 ? -1 : 1, shield: false,
      weapon: 'shell', ammo, counted: false,
    };
  });
  const state = {
    seed, width, height, heights, rng, planet,
    players, tanks,
    phase: 'aim', // 'aim' | 'resolving' | 'gameover'
    current: 0, turn: 1, round: 1,
    wind: 0,
    projectiles: [], mines: [], fires: [],
    events: [],
    aim: { angle: 45, power: 60 },
    winner: null, draw: false,
    lastShot: null,
    terrainChanged: false,
  };
  newWind(state);
  return state;
}

export function newWind(state) {
  state.wind = Math.round((state.rng() * 2 - 1) * 5);
  state.events.push({ type: 'wind', wind: state.wind });
}

export function currentTank(state) {
  const t = state.tanks[state.current];
  return t && t.alive ? t : null;
}

function nextAliveIndex(state, from) {
  const n = state.players.length;
  for (let i = 1; i <= n; i++) {
    const idx = (from + i) % n;
    if (state.players[idx].alive && state.tanks[idx].alive) return idx;
  }
  return -1;
}

// Advance to the next player's turn.
export function advanceTurn(state) {
  const idx = nextAliveIndex(state, state.current);
  if (idx === -1) {
    endGame(state);
    return;
  }
  if (idx <= state.current) state.round++;
  state.current = idx;
  state.turn++;
  // Projectiles whose owners have been eliminated keep flying, one budget per turn.
  for (const p of state.projectiles) {
    if (!state.players[p.owner]?.alive) { p.parked = false; p.flightDistance = 0; }
  }
  const t = state.tanks[idx];
  t.shield = false; // shield lasts until the owner's next turn
  state.phase = 'aim';
  state.aim = { angle: 45, power: 60 };
  newWind(state);
}

export function selectWeapon(state, weaponId) {
  const t = currentTank(state);
  if (!t || state.phase !== 'aim') return false;
  const w = getWeapon(weaponId);
  if (!w) return false;
  if (t.ammo[weaponId] <= 0) return false;
  t.weapon = weaponId;
  return true;
}

function hasActiveProjectiles(state) { return state.projectiles.some((p) => !p.parked); }

function resumeOwnedProjectiles(state, owner) {
  for (const p of state.projectiles) {
    if (p.owner === owner && p.parked) { p.parked = false; p.flightDistance = 0; }
  }
}

// Fire the currently selected weapon. Returns true if the shot was taken.
export function fire(state, { angle, power } = {}) {
  const t = currentTank(state);
  if (!t || state.phase !== 'aim') return false;
  const weapon = getWeapon(t.weapon);
  if (t.ammo[weapon.id] <= 0) return false;
  resumeOwnedProjectiles(state, t.index);
  if (angle !== undefined) state.aim.angle = angle;
  if (power !== undefined) state.aim.power = power;
  state.aim.angle = Math.max(0, Math.min(180, state.aim.angle));
  t.facing = facingForAngle(state.aim.angle);
  if (t.ammo[weapon.id] !== Infinity) t.ammo[weapon.id]--;

  const { effects, events } = fireWeapon(weapon, t, state.aim.angle, state.aim.power, state.planet, state.heights, state.width);
  state.events.push(...events);
  state.lastShot = { weapon: weapon.id, angle: state.aim.angle, power: state.aim.power, tank: t.index };

  for (const e of effects) {
    if (e.kind === 'projectile') {
      state.projectiles.push(e.p);
    } else if (e.kind === 'mine') {
      const groundY = surfaceY(state.heights, e.x, state.width);
      state.mines.push({ x: e.x, y: groundY, owner: e.owner, armed: false, age: 0, radius: 30, maxDamage: 60 });
      state.events.push({ type: 'minePlaced', x: e.x, y: groundY });
    } else if (e.kind === 'teleport') {
      teleportTank(state, t);
    } else if (e.kind === 'shield') {
      t.shield = true;
      state.events.push({ type: 'shield', tank: t.index, x: t.x, y: t.y - 20 });
    } else if (e.kind === 'skip') {
      state.events.push({ type: 'skip', tank: t.index });
    }
  }
  if (hasActiveProjectiles(state)) state.phase = 'resolving';
  else endTurn(state);
  return true;
}

export function teleportTank(state, tank) {
  // sample several candidates and beam to the highest one: high ground has the
  // best sightlines on a curved planet, low spots near the bottom corners trap
  let best = null;
  for (let tries = 0; tries < 40; tries++) {
    const x = 40 + state.rng() * (state.width - 80);
    const y = surfaceY(state.heights, x, state.width);
    // keep away from the steep bottom corners where shots are impossible
    if (y > 50 && y < state.height - 60 && isAreaFree(state.tanks, x, y, 20, 12, tank.index)) {
      if (!best || y < best.y) best = { x, y };
    }
  }
  if (best) {
    state.events.push({ type: 'teleportOut', x: tank.x, y: tank.y - 14 });
    tank.x = best.x;
    tank.y = best.y;
    state.events.push({ type: 'teleportIn', x: tank.x, y: tank.y - 14 });
    return true;
  }
  return false;
}

function impactProjectile(state, p) {
  switch (p.type) {
    case 'grenade':
      if (p.bounces > 0) {
        p.bounces--;
        if (bounceProjectile(p, state.heights, state.width, state.height)) {
          state.events.push({ type: 'bounce', x: p.x, y: p.y });
          return true; // still flying after a bounce
        }
      }
      explode(state, p.x, p.y, p.radius, p.maxDamage);
      break;
    case 'bunker':
      if (p.drill > 0) {
        p.drill = 0;
        p.y += 46; // drill into the ground before detonating
      }
      explode(state, p.x, p.y, p.radius, p.maxDamage);
      break;
    case 'napalm': {
      explode(state, p.x, p.y, p.radius, p.maxDamage);
      const n = p.napalm || 5;
      for (let i = 0; i < n; i++) {
        const fx = p.x + (state.rng() * 2 - 1) * 44;
        const fy = surfaceY(state.heights, fx, state.width);
        state.fires.push({ x: fx, y: fy, until: state.turn + 3, dps: 9, owner: p.owner, born: state.turn });
      }
      state.events.push({ type: 'napalm', x: p.x, y: p.y });
      break;
    }
    default: // shell, pellet, missile
      explode(state, p.x, p.y, p.radius, p.maxDamage);
  }
  return false;
}

function updateProjectiles(state, dt) {
  const survivors = [];
  for (const p of state.projectiles) {
    if (p.parked) { survivors.push(p); continue; }
    const remaining = p.flightSpeed == null ? Infinity : Math.max(0, p.flightSpeed * state.width - p.flightDistance);
    const res = stepProjectile(p, state.heights, state.width, state.height, state.wind, dt, remaining);
    p.flightDistance += res.distance || 0;
    if (!res.hit) {
      if (res.budget) p.parked = true;
      survivors.push(p);
    } else if (res.out) {
      state.events.push({ type: 'fizzle', x: Math.max(0, Math.min(state.width - 1, p.x)), y: Math.min(state.height - 1, p.y) });
    } else {
      if (impactProjectile(state, p)) survivors.push(p);
    }
  }
  state.projectiles = survivors;
}

function updateMines(state, dt) {
  const survivors = [];
  for (const m of state.mines) {
    m.age += dt;
    if (!m.armed && m.age > 1.0) {
      m.armed = true;
      state.events.push({ type: 'mineArmed', x: m.x, y: m.y });
    }
    let boom = false;
    if (m.armed) {
      for (const t of state.tanks) {
        if (!t.alive || t.index === m.owner) continue;
        if (Math.hypot(t.x - m.x, t.y - TANK_HALF_H - m.y) < 18) { boom = true; break; }
      }
    }
    if (boom) {
      explode(state, m.x, m.y, m.radius, m.maxDamage);
    } else {
      survivors.push(m);
    }
  }
  state.mines = survivors;
}

function updateFires(state) {
  const survivors = [];
  for (const f of state.fires) {
    if (state.turn > f.until) continue;
    for (const t of state.tanks) {
      if (!t.alive) continue;
      if (Math.hypot(t.x - f.x, t.y - TANK_HALF_H - f.y) < 16) {
        let dmg = Math.round(f.dps);
        if (t.shield) dmg = Math.max(1, Math.round(dmg * 0.3));
        t.hp -= dmg;
        if (t.hp <= 0 && t.alive) {
          t.alive = false;
          state.events.push({ type: 'kill', tank: t, x: t.x, y: t.y - TANK_HALF_H, burn: true });
        }
      }
    }
    survivors.push(f);
  }
  state.fires = survivors;
}

// Process destroyed tanks: decrement lives, respawn or eliminate.
function resolveKills(state) {
  for (const t of state.tanks) {
    if (!t.alive && !t.counted) {
      t.counted = true;
      const p = t.player;
      if (t.fellOut) {
        // fell out of the world (no ground left): that loses the game outright,
        // no respawn
        p.lives = 0;
        p.alive = false;
        state.events.push({ type: 'lifeLost', tank: t.index, player: p.index, lives: 0, x: t.x, y: t.y - 20 });
        state.events.push({ type: 'eliminated', player: p.index, fell: true });
      } else {
        p.lives--;
        state.events.push({ type: 'lifeLost', tank: t.index, player: p.index, lives: p.lives, x: t.x, y: t.y - 20 });
        if (p.lives > 0) {
          // respawn at a fresh spot, keeping the same minimum spacing as the initial placement
          const others = state.tanks.filter((o) => o.alive && o.index !== t.index).map((o) => ({ x: o.x }));
          const minDist = state.width / state.players.length;
          const spot = findSpawnApart(state.heights, state.width, state.height, state.rng, others, minDist)
            || findSpawn(state.heights, state.width, state.height, state.rng);
          t.x = spot.x;
          t.y = spot.y;
          t.hp = TANK_HP;
          t.alive = true;
          t.counted = false;
          t.shield = false;
          t.fellOut = false;
          state.events.push({ type: 'respawn', tank: t.index, x: t.x, y: t.y });
        } else {
          p.alive = false;
          state.events.push({ type: 'eliminated', player: p.index });
        }
      }
    }
  }
}

export function checkWin(state) {
  const alivePlayers = state.players.filter((p) => p.alive && p.lives > 0);
  if (alivePlayers.length === 1) {
    state.winner = alivePlayers[0].index;
    state.phase = 'gameover';
    state.events.push({ type: 'gameover', winner: state.winner });
    return true;
  }
  if (alivePlayers.length === 0) {
    state.draw = true;
    state.phase = 'gameover';
    state.events.push({ type: 'gameover', winner: null, draw: true });
    return true;
  }
  return false;
}

function endGame(state) {
  checkWin(state);
}

function endTurn(state) {
  resolveKills(state);
  if (checkWin(state)) return;
  advanceTurn(state);
}

// Main per-frame update. dt in seconds. Mines, fires, settling and fallout tick in
// every phase; projectiles only advance while resolving.
export function update(state, dt) {
  if (state.phase === 'gameover') return;
  updateFires(state);
  updateMines(state, dt);
  // Eliminated players' parked projectiles get their automatic allowance at the
  // start of subsequent turns, including while the live player is aiming.
  if (state.phase === 'resolving' || hasActiveProjectiles(state)) updateProjectiles(state, dt);
  settleTanks(state, 500);
  state.events.push(...checkFallout(state));
  if (state.phase === 'aim') {
    // resolve any pending deaths (mine/burn/fallout or direct kills), then make
    // sure the current player can actually act
    resolveKills(state);
    if (checkWin(state)) return;
    if (!currentTank(state)) advanceTurn(state);
    return;
  }
  if (state.phase === 'resolving' && !hasActiveProjectiles(state)) {
    // Apply a final settle before passing control. Terrain pads can overlap
    // after close-range impacts, in which case settleTanks may keep reporting
    // terrain edits without any tank movement; that must not soft-lock a turn.
    settleTanks(state, 500);
    endTurn(state);
  }
}

// Flip the barrel to the mirrored direction (Tab): 45° <-> 135°, i.e. the other
// side. With the 0..180° aim angle the tank turns around automatically past 90°.
export function flipFacing(state) {
  const t = currentTank(state);
  if (!t || state.phase !== 'aim') return false;
  state.aim.angle = Math.max(0, Math.min(180, 180 - state.aim.angle));
  t.facing = facingForAngle(state.aim.angle);
  return true;
}

// Charge-shot power curve: hold Space to charge, power ping-pongs 5..100..5.
// The shot is released (fired) when Space is let go, at the current power.
export function chargePower(elapsedMs, cycleMs = 2200) {
  const phase = (elapsedMs % (cycleMs * 2)) / cycleMs; // 0..2
  const t = phase <= 1 ? phase : 2 - phase; // ping-pong 0..1..0
  return Math.round(5 + t * 95);
}

// Force-end the current turn without consuming ammo (used by the turn timer).
export function forceSkip(state) {
  if (state.phase !== 'aim') return;
  state.events.push({ type: 'skip', tank: state.current });
  resumeOwnedProjectiles(state, state.current);
  if (hasActiveProjectiles(state)) state.phase = 'resolving';
  else endTurn(state);
}

// Drain queued events (used by renderer/audio).
export function drainEvents(state) {
  const e = state.events;
  state.events = [];
  return e;
}
