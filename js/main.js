// Bootstrap: menus, HUD, main loop, CPU turns, event wiring.
import { createGame, update, fire, selectWeapon, drainEvents, currentTank, forceSkip, chargePower, flipFacing, PLAYER_COLORS, build, canBuild, getBuildableWeapons } from './game.js';
import { WEAPONS, getWeapon, aimAngleAt } from './weapons.js';
import { chooseShot } from './ai.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { makeWeaponIcon } from './sprites.js';
import { getValidPlacementXs, upgradeSizePx } from './upgrades.js';

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

const el = (id) => document.getElementById(id);
const menuEl = el('menu');
const hudEl = el('hud');
const overEl = el('gameover');

// Register Esc -> main menu first, so it works even if some element is missing.
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') showMenu();
});

// Null-safe event registration.
function on(id, type, fn) {
  const node = el(id);
  if (node) node.addEventListener(type, fn);
}

// Return to the main menu (no reload needed).
function showMenu() {
  state = null;
  window.__game = null;
  charging = false;
  if (hudEl) hudEl.classList.add('hidden');
  if (overEl) overEl.classList.add('hidden');
  if (menuEl) menuEl.classList.remove('hidden');
  buildSlots();
}

let state = null;
let cpuTimer = 0;
let turnTimeLeft = 45;
const TURN_SECONDS = 45;
let charging = false;
let chargeStart = 0;
let buildMode = null; // weaponId when placing an upgrade

// ---------- menu ----------
const slotNames = ['Alpha', 'Bravo', 'Charlie', 'Delta'];

function buildSlots() {
  const n = parseInt(el('sel-players').value, 10);
  const box = el('player-slots');
  box.innerHTML = '';
  for (let i = 0; i < n; i++) {
    const row = document.createElement('div');
    row.className = 'slot';
    row.innerHTML = `
      <span class="swatch" style="background:${PLAYER_COLORS[i]}"></span>
      <input maxlength="10" value="${slotNames[i]}" data-i="${i}" />
      <button data-i="${i}">HUMAN</button>`;
    box.appendChild(row);
  }
  box.querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => {
      b.textContent = b.textContent === 'HUMAN' ? 'CPU' : 'HUMAN';
      audio.ensure(); audio.ui();
    });
  });
}

on('sel-players', 'change', buildSlots);
buildSlots();

on('btn-start', 'click', () => {
  audio.ensure();
  audio.ui();
  audio.startMusic();
  const n = parseInt(el('sel-players').value, 10);
  const configs = [];
  for (let i = 0; i < n; i++) {
    const name = el('player-slots').querySelector(`input[data-i="${i}"]`).value || slotNames[i];
    const isCPU = el('player-slots').querySelector(`button[data-i="${i}"]`).textContent === 'CPU';
    configs.push({ name, color: PLAYER_COLORS[i], isCPU });
  }
  startGame(configs);
});

on('btn-again', 'click', () => location.reload());
on('btn-menu', 'click', () => showMenu());
on('btn-menu-hud', 'click', () => showMenu());
on('btn-mute', 'click', () => {
  const m = audio.toggleMute();
  const b = el('btn-mute');
  if (b) b.textContent = m ? '🔇' : '🔊';
});
on('btn-fire', 'click', () => tryFire());
on('btn-build', 'click', () => {
  if (!state || state.phase !== 'aim') return;
  if (!canBuild(state)) { audio.ui(); return; }
  const buildable = getBuildableWeapons(state);
  if (buildable.length === 0) return;
  const idx = buildable.findIndex(w => w.id === (buildMode || ''));
  const next = buildable[(idx + 1) % buildable.length];
  buildMode = next.id;
  audio.ui();
  refreshHud();
});

// weapon bar
(function buildWeaponBar() {
  const bar = el('weapon-bar');
  WEAPONS.forEach((w, i) => {
    const b = document.createElement('button');
    b.className = 'wbtn';
    b.dataset.weapon = w.id;
    const icon = makeWeaponIcon(w.id);
    icon.style.cssText = 'width:14px;height:14px;image-rendering:pixelated;vertical-align:middle';
    b.appendChild(icon);
    b.appendChild(document.createTextNode(` ${i + 1 < 10 ? i + 1 : 0} ${w.name}`));
    const ammo = document.createElement('span');
    ammo.className = 'ammo';
    b.appendChild(ammo);
    b.title = w.desc;
    b.addEventListener('click', () => {
      if (selectWeapon(state, w.id)) { audio.ui(); refreshHud(); }
    });
    bar.appendChild(b);
  });
})();

// ---------- game flow ----------
function startGame(configs) {
  state = createGame({
    playerConfigs: configs,
    seed: (Math.random() * 2 ** 31) | 0,
  });
  window.__game = state; // debug/testing handle
  if (renderer.clearScorches) renderer.clearScorches(); // fresh ground for every new match
  menuEl.classList.add('hidden');
  overEl.classList.add('hidden');
  hudEl.classList.remove('hidden');
  turnTimeLeft = TURN_SECONDS;
  cpuTimer = 0;
  charging = false;
  buildMode = null;
  if (state) state.buildPreview = null;
  buildWeaponBarAmmo();
  refreshHud();
}

function buildWeaponBarAmmo() {
  document.querySelectorAll('.wbtn').forEach((b) => {
    const w = getWeapon(b.dataset.weapon);
    const t = state && currentTank(state);
    const ammoSpan = b.querySelector('.ammo');
    ammoSpan.textContent = w.ammo === Infinity ? '∞' : (t ? t.ammo[w.id] : w.ammo);
    b.classList.toggle('empty', !!t && (!t.unlocked.includes(w.id) || t.ammo[w.id] <= 0));
    b.classList.toggle('active', !!t && t.weapon === w.id);
  });
}

function tryFire() {
  if (!state || state.phase !== 'aim') return;
  if (fire(state)) {
    turnTimeLeft = TURN_SECONDS;
    refreshHud();
  }
}

function refreshHud() {
  if (!state) return;
  const t = currentTank(state);
  const p = t ? t.player : null;
  el('hud-player').textContent = p ? `${p.name} — ${t.hp} HP` : '';
  el('hud-player').style.color = p ? p.color : '#fff';
  const windAbs = Math.abs(state.wind);
  el('hud-wind').textContent = `Wind: ${state.wind === 0 ? '—' : state.wind > 0 ? `→ ${windAbs}` : `← ${windAbs}`}`;
  el('hud-timer').textContent = `⏱ ${Math.ceil(turnTimeLeft)}s`;
  el('hud-aim').textContent = t ? `Angle ${Math.round(state.aim.angle)}° · Power ${Math.round(state.aim.power)}${charging ? ' (charging…)' : ''}` : '';
  const w = t ? getWeapon(t.weapon) : null;
  el('hud-weapon').textContent = buildMode ? `BUILD: ${getWeapon(buildMode).name} (click to place, Esc to cancel)` : (w ? `${w.name} ${w.ammo === Infinity ? '' : `(${t.ammo[w.id]})`}` : '');
  buildWeaponBarAmmo();
}

// ---------- event → AV wiring ----------
// Map a projectile type to the explosion colour theme understood by the renderer.
function explosionKind(type) {
  if (type === 'bunker') return 'bunker';
  if (type === 'napalm') return 'napalm';
  if (type === 'pellet') return 'shotgun';
  return undefined;
}

function handleEvents(events) {
  for (const e of events) {
    switch (e.type) {
      case 'explosion':
        renderer.spawnExplosion(e.x, e.y, e.radius, explosionKind(e.weapon));
        audio.explosion(Math.min(2, 0.6 + e.radius / 25));
        renderer.markTerrainDirty();
        break;
      case 'shot': audio.shoot(); break;
      case 'damage': audio.hit(); renderer.spawnSparks(e.x, e.y, '#ffd54a', 6); break;
      case 'kill': renderer.spawnExplosion(e.x, e.y, 26); break;
      case 'bounce': renderer.spawnSparks(e.x, e.y, '#cfd8dc', 4); break;
      case 'shield': audio.ui(); break;
      case 'build_start': audio.ui(); break;
      case 'upgrade_complete': audio.hit(); break;
      case 'upgrade_destroyed': renderer.spawnSparks(e.x, e.y, '#ff8f00', 10); audio.explosion(0.5); break;
      case 'weapon_lost': audio.explosion(0.3); break;
      case 'gameover': showGameOver(e); break;
    }
  }
}

function showGameOver(e) {
  hudEl.classList.add('hidden');
  overEl.classList.remove('hidden');
  if (e.draw) {
    el('go-title').textContent = 'DRAW!';
    el('go-sub').textContent = 'everyone was destroyed';
  } else {
    const w = state.players[e.winner];
    el('go-title').textContent = `${w.name} WINS!`;
    el('go-title').style.color = w.color;
    el('go-sub').textContent = `last tank force standing · round ${state.round}`;
  }
}

// ---------- per-frame input handling ----------
function handleHumanInput(dt) {
  const t = currentTank(state);
  if (!t || state.phase !== 'aim' || t.player.isCPU) return;
  const spd = 90;
  const prevAngle = state.aim.angle;
  // mouse aim only on frames where the pointer actually moved, and keyboard
  // input below always wins over the mouse
  if (input.mouse.moved && input.mouse.inside) {
    const dist = Math.hypot(input.mouse.x - t.x, input.mouse.y - (t.y - 12));
    if (dist > 4) {
      // aim in the tank's local frame on the planet: 90° = radially up; aiming
      // past 90° turns the barrel to the other side along the curved surface
      state.aim.angle = Math.max(5, Math.min(175, aimAngleAt(t, input.mouse.x, input.mouse.y, state.planet)));
      t.facing = state.aim.angle <= 90 ? 1 : -1;
    }
    if (!charging) {
      state.aim.power = Math.max(5, Math.min(100, (dist / 500) * 100));
    }
  }
  // arrow keys alone can aim anywhere: 0° = right, 90° = up, 180° = left
  if (input.down('ArrowLeft')) state.aim.angle = Math.min(180, state.aim.angle + spd * dt);
  if (input.down('ArrowRight')) state.aim.angle = Math.max(0, state.aim.angle - spd * dt);
  if (state.aim.angle !== prevAngle) t.facing = state.aim.angle <= 90 ? 1 : -1;
  if (input.down('ArrowUp') && !charging) state.aim.power = Math.min(100, state.aim.power + spd * dt);
  if (input.down('ArrowDown') && !charging) state.aim.power = Math.max(5, state.aim.power - spd * dt);
  if (input.pressedOnce('Tab')) { flipFacing(state); audio.ui(); }
  if (input.down('KeyQ')) selectWeapon(state, prevWeapon(t.weapon));
  if (input.down('KeyE')) selectWeapon(state, nextWeapon(t.weapon));
  WEAPONS.forEach((w, i) => {
    const code = i === 9 ? 'Digit0' : `Digit${i + 1}`;
    if (input.down(code)) selectWeapon(state, w.id);
  });
  // charge shot: hold Space to build power (ping-pong), release to fire
  if (input.pressedOnce('Space')) {
    charging = true;
    chargeStart = performance.now();
  }
  if (charging) state.aim.power = chargePower(performance.now() - chargeStart);
  if (input.releasedOnce('Space') && charging) {
    charging = false;
    tryFire();
  }
  if (input.pressedOnce('KeyB') && canBuild(state)) {
    const buildable = getBuildableWeapons(state);
    if (buildable.length > 0) {
      const idx = buildable.findIndex(w => w.id === (buildMode || ''));
      const next = buildable[(idx + 1) % buildable.length];
      buildMode = next.id;
      audio.ui();
      refreshHud();
    }
  }
  if (state) state.buildPreview = buildMode;
  if (buildMode && input.pressedOnce('Escape')) { buildMode = null; if (state) state.buildPreview = null; refreshHud(); }
  if (input.consumeClick()) {
    charging = false;
    if (buildMode) {
      const t = currentTank(state);
      if (t) {
        // Snap to the nearest valid placement x so a click always lands
        // somewhere legal within range (instead of silently failing).
        const size = upgradeSizePx();
        const validXs = getValidPlacementXs(state, t, size);
        if (validXs.length > 0) {
          const mx = input.mouse.x;
          let best = validXs[0];
          for (const vx of validXs) if (Math.abs(vx - mx) < Math.abs(best - mx)) best = vx;
          if (build(state, buildMode, best)) {
            buildMode = null;
            state.buildPreview = null;
            turnTimeLeft = TURN_SECONDS;
            refreshHud();
          }
        }
      }
    } else {
      tryFire();
    }
  }
  if (input.down('KeyM')) { input.keys.delete('KeyM'); const m = audio.toggleMute(); const b = el('btn-mute'); if (b) b.textContent = m ? '🔇' : '🔊'; }
}

function prevWeapon(id) {
  const i = WEAPONS.findIndex((w) => w.id === id);
  return WEAPONS[(i - 1 + WEAPONS.length) % WEAPONS.length].id;
}
function nextWeapon(id) {
  const i = WEAPONS.findIndex((w) => w.id === id);
  return WEAPONS[(i + 1) % WEAPONS.length].id;
}

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state) {
    handleHumanInput(dt);
    if (state.phase === 'aim' && currentTank(state)?.player.isCPU) {
      cpuTimer += dt;
      if (cpuTimer > 0.8) {
        cpuTimer = 0;
        const t = currentTank(state);
        const shot = chooseShot(state, t, 1);
        selectWeapon(state, shot.weaponId);
        state.aim.angle = shot.angle;
        state.aim.power = shot.power;
        tryFire();
      }
    } else {
      cpuTimer = 0;
    }
    if (state.phase === 'aim') {
      turnTimeLeft -= dt;
      if (turnTimeLeft <= 0) {
        turnTimeLeft = TURN_SECONDS;
        charging = false;
        const t = currentTank(state);
        if (t && !t.player.isCPU) forceSkip(state);
      }
    }
    update(state, dt);
    if (state.terrainChanged) {
      state.terrainChanged = false;
      renderer.markTerrainDirty();
    }
    handleEvents(drainEvents(state));
    refreshHud();
    renderer.draw(state, now / 1000, dt);
  }
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
