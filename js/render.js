// Canvas renderer for the planet world. Visual only — all rules live in game.js.
import { surfaceY, planetGeometry, makeRng, columnAngle, WORLD_W, WORLD_H } from './terrain.js';
import { TANK_HALF_H } from './physics.js';
import { muzzlePosition, launchDirection, tankUp } from './weapons.js';
import { makeTankSprite, makeCloud, STRATA, strataBand, SPRITES, isReady, getUpgradeSprite } from './sprites.js';
import { upgradeSizePx } from './upgrades.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const tankSprites = new Map();
  const cloud = makeCloud();
  const rng = makeRng(1234);
  // fixed star field for the space background
  const stars = Array.from({ length: 110 }, () => ({
    x: rng() * WORLD_W, y: rng() * WORLD_H * 0.85, s: rng() < 0.8 ? 1 : 2, tw: rng() * Math.PI * 2,
  }));
  const clouds = Array.from({ length: 4 }, (_, i) => ({
    x: (i * 280 + 60) % WORLD_W, y: 26 + (i * 31) % 70, s: 0.7 + (i % 3) * 0.25,
  }));

  let terrainCanvas = document.createElement('canvas');
  terrainCanvas.width = WORLD_W;
  terrainCanvas.height = WORLD_H;
  let terrainDirty = true;

  // Returns null until the tank PNGs have loaded; only caches real sprites.
  function getTankSprite(color) {
    if (!tankSprites.has(color)) {
      const s = makeTankSprite(color);
      if (!s) return null;
      tankSprites.set(color, s);
    }
    return tankSprites.get(color);
  }

  function drawSprite(img, x, y) {
    if (isReady(img)) ctx.drawImage(img, Math.round(x), Math.round(y));
  }

  function redrawTerrain(heights, g) {
    const c = terrainCanvas.getContext('2d');
    c.clearRect(0, 0, WORLD_W, WORLD_H);
    // fill each column with interior strata by RADIAL depth below the base sphere
    // (g.R minus distance from the planet center), so the layer boundaries are
    // concentric circles around the planet center like a real cutaway diagram
    for (let x = 0; x < WORLD_W; x++) {
      const y0 = heights[x];
      const dx = x - g.cx;
      let yStart = y0;
      let depth = 0;
      for (const band of STRATA) {
        const rb = g.R - band.max; // inner radius of this band
        const disc = rb > 0 ? rb * rb - dx * dx : -1;
        // y where the circle of radius rb crosses this column (past screen bottom if none)
        const yEnd = disc > 0 ? g.cy - Math.sqrt(disc) : WORLD_H + 1;
        const end = Math.min(WORLD_H, Math.max(yStart, yEnd));
        if (end > yStart) {
          c.fillStyle = band.base;
          c.fillRect(x, Math.round(yStart), 1, Math.round(end - yStart));
          if (depth > 0) { // darker seam at each layer boundary
            c.fillStyle = band.dark;
            c.fillRect(x, Math.round(yStart), 1, 1);
          }
        }
        yStart = Math.max(yStart, yEnd);
        depth = band.max;
        if (yStart >= WORLD_H) break;
      }
    }
    // speckle texture inside the planet body
    const srng = makeRng(7);
    for (let i = 0; i < 2400; i++) {
      const x = Math.floor(srng() * WORLD_W);
      const y = heights[x] + Math.floor(srng() * (WORLD_H - heights[x]));
      const dx = x - g.cx;
      const depth = g.R - Math.hypot(dx, g.cy - y);
      const band = strataBand(depth);
      c.fillStyle = srng() < 0.5 ? band.dark : band.light;
      c.fillRect(x, y, srng() < 0.25 ? 2 : 1, 1);
    }
    // shade the planet body: darker toward the sphere center (downward on screen)
    const shade = c.createLinearGradient(0, 0, 0, WORLD_H);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(10,6,20,0.55)');
    c.fillStyle = shade;
    c.fillRect(0, 0, WORLD_W, WORLD_H);
    // ---- surface skin: grass / rock / snow by radial elevation ----
    // elevation = distance above the base sphere, so it works across the whole curve
    const elev = new Float32Array(WORLD_W);
    let eMin = Infinity, eMax = -Infinity;
    for (let x = 0; x < WORLD_W; x++) {
      elev[x] = Math.hypot(x - g.cx, g.cy - heights[x]) - g.R;
      if (elev[x] < eMin) eMin = elev[x];
      if (elev[x] > eMax) eMax = elev[x];
    }
    const span = Math.max(1, eMax - eMin);
    const SNOW_T = 0.80;  // top 20% of the elevation range is snow
    const ROCK_T = 0.66;  // band of bare rock below the snow line
    const GRASS = ['#5fb53f', '#4fa336', '#3f8f2e', '#357a28']; // low -> high
    const srf = makeRng(99);
    for (let x = 0; x < WORLD_W; x++) {
      const y = heights[x];
      if (y >= WORLD_H) continue;
      const t = (elev[x] - eMin) / span;
      const jitter = (srf() - 0.5) * 0.06;            // dithered zone borders
      const slope = Math.abs((heights[Math.min(WORLD_W - 1, x + 1)] ?? y) - (heights[Math.max(0, x - 1)] ?? y)) / 2;
      const steep = slope > 2.2;                       // cliffs show bare rock
      if (t + jitter > SNOW_T) {
        c.fillStyle = '#f4f7fb';
        c.fillRect(x, y, 1, 4 + Math.round(srf() * 2));
        c.fillStyle = '#c9d6e3';                       // bluish snow shadow
        c.fillRect(x, y + 5, 1, 1);
      } else if (t + jitter > ROCK_T || steep) {
        c.fillStyle = srf() < 0.5 ? '#8d8a86' : '#7b7874';
        c.fillRect(x, y, 1, 3);
        if (t + jitter > SNOW_T - 0.07 && srf() < 0.35) { // frost speckles near snow line
          c.fillStyle = '#e6edf3';
          c.fillRect(x, y, 1, 1);
        }
      } else {
        const gi = Math.min(GRASS.length - 1, Math.floor((t / ROCK_T) * GRASS.length));
        const thick = 4 + Math.round(srf() * 3);
        c.fillStyle = GRASS[gi];
        c.fillRect(x, y, 1, thick);
        c.fillStyle = '#9be36a';                       // sunlit grass tips
        c.fillRect(x, y, 1, 1);
        if (srf() < 0.25) {                            // occasional darker tuft
          c.fillStyle = '#2e6b22';
          c.fillRect(x, y + 1 + Math.floor(srf() * 3), 1, 1);
        }
        c.fillStyle = '#6b4a2b';                       // soil under the turf
        c.fillRect(x, y + thick, 1, 2);
      }
    }
    // soft shadow line under the skin
    c.fillStyle = 'rgba(0,0,0,0.25)';
    for (let x = 0; x < WORLD_W; x++) c.fillRect(x, heights[x] + 8, 1, 1);
    terrainDirty = false;
  }

  const particles = [];
  let shake = 0;

  function spawnExplosion(x, y, radius) {
    const n = Math.min(60, 14 + Math.round(radius));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * (radius * 6);
      particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
        life: 0.5 + Math.random() * 0.7, max: 1.2,
        size: 1 + Math.random() * 3,
        color: ['#ffd54a', '#ff8f00', '#ff5252', '#fff3e0', '#5d4037'][i % 5],
      });
    }
    shake = Math.max(shake, Math.min(14, radius * 0.35));
  }

  function spawnSparks(x, y, color = '#fff3e0', n = 8) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 30 + Math.random() * 90;
      particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.3 + Math.random() * 0.4, max: 0.7, size: 1 + Math.random() * 2, color });
    }
  }

  function updateParticles(dt, g) {
    for (const p of particles) {
      // debris also falls toward the planet center
      const dx = g.cx - p.x;
      const dy = g.cy - p.y;
      const d = Math.hypot(dx, dy) || 1;
      p.vx += (300 * dx / d) * dt;
      p.vy += (300 * dy / d) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    for (let i = particles.length - 1; i >= 0; i--) if (particles[i].life <= 0) particles.splice(i, 1);
    shake = Math.max(0, shake - dt * 30);
  }

  // Space background: dark sky, stars, a distant sun, drifting clouds.
  function drawSky(t) {
    const grad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    grad.addColorStop(0, '#050818');
    grad.addColorStop(0.55, '#0d1440');
    grad.addColorStop(1, '#1b2a55');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    // stars (some twinkle)
    for (const s of stars) {
      const a = 0.5 + 0.5 * Math.sin(t * 2 + s.tw);
      ctx.fillStyle = `rgba(255,255,255,${(0.35 + 0.65 * a).toFixed(3)})`;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), s.s, s.s);
    }
    // distant sun
    ctx.fillStyle = '#fff7d6';
    ctx.fillRect(WORLD_W - 120, 50, 34, 34);
    ctx.fillStyle = '#ffeeaa';
    ctx.fillRect(WORLD_W - 114, 56, 22, 22);
    // clouds
    for (const cl of clouds) {
      const cx = ((cl.x + t * 4 * cl.s) % (WORLD_W + 80)) - 40;
      ctx.globalAlpha = 0.5;
      ctx.drawImage(cloud, Math.round(cx), cl.y, 48 * cl.s, 20 * cl.s);
      ctx.globalAlpha = 1;
    }
  }

  // Tanks stand radially on the curved surface: rotated so their "up" points away
  // from the planet center.
  function drawTank(t, g) {
    const sprite = getTankSprite(t.player.color);
    if (!sprite) return;
    const w = sprite.width, h = sprite.height;
    const up = tankUp(t, g);
    const tilt = columnAngle(t.x, g); // surface angle from vertical (matches the settle pad)
    ctx.save();
    ctx.translate(Math.round(t.x), Math.round(t.y));
    ctx.rotate(tilt);
    if (t.facing < 0) {
      ctx.scale(-1, 1);
      ctx.drawImage(sprite, -w / 2, -h);
    } else {
      ctx.drawImage(sprite, -w / 2, -h);
    }
    ctx.restore();
    // hp bar, offset radially above the tank
    const bw = 26;
    const bx = t.x + up.x * (h + 8) - bw / 2;
    const by = t.y + up.y * (h + 8);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(Math.round(bx), Math.round(by), bw, 4);
    ctx.fillStyle = t.hp > 50 ? '#69f0ae' : t.hp > 25 ? '#ffd54a' : '#ff5252';
    ctx.fillRect(Math.round(bx) + 1, Math.round(by) + 1, Math.max(0, (bw - 2) * (t.hp / 100)), 2);
    // shield bubble
    if (t.shield) {
      ctx.strokeStyle = 'rgba(79,195,247,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(Math.round(t.x + up.x * (TANK_HALF_H + 2)), Math.round(t.y + up.y * (TANK_HALF_H + 2)), 18, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Aim indicator: only shows the barrel direction in the tank's local frame
  // (no trajectory preview, no landing marker). A short line with an arrowhead.
  function drawAimGuide(state, g) {
    const tank = state.tanks[state.current];
    if (!tank || !tank.alive || state.phase !== 'aim') return;
    const m = muzzlePosition(tank, state.aim.angle, g, state.heights, state.width);
    const dir = launchDirection(tank, state.aim.angle, g);
    const len = 30;
    const ex = m.x + dir.x * len;
    const ey = m.y + dir.y * len;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(Math.round(m.x), Math.round(m.y));
    ctx.lineTo(Math.round(ex), Math.round(ey));
    ctx.stroke();
    // arrowhead
    const ha = Math.atan2(ey - m.y, ex - m.x);
    ctx.beginPath();
    ctx.moveTo(Math.round(ex), Math.round(ey));
    ctx.lineTo(Math.round(ex - 8 * Math.cos(ha - 0.5)), Math.round(ey - 8 * Math.sin(ha - 0.5)));
    ctx.moveTo(Math.round(ex), Math.round(ey));
    ctx.lineTo(Math.round(ex - 8 * Math.cos(ha + 0.5)), Math.round(ey - 8 * Math.sin(ha + 0.5)));
    ctx.stroke();
  }

  // Draw upgrades (construction markers + completed)
  function drawUpgrades(state, g, t) {
    if (!state.upgrades) return;
    const size = upgradeSizePx();
    for (const u of state.upgrades) {
      const sprite = getUpgradeSprite(u.weaponId);
      const x = Math.round(u.x - size / 2);
      const y = Math.round(u.y - size);
      if (isReady(sprite)) {
        ctx.drawImage(sprite, x, y, Math.round(size), Math.round(size));
      } else {
        ctx.fillStyle = '#9e9e9e';
        ctx.fillRect(x, y, Math.round(size), Math.round(size));
      }
      if (!u.complete) {
        // Under construction: draw a marker with remaining turns
        ctx.fillStyle = 'rgba(255,213,74,0.9)';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(u.remainingTurns), Math.round(u.x), Math.round(u.y - size - 4));
        ctx.strokeStyle = 'rgba(255,213,74,0.6)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x - 1, y - 1, Math.round(size) + 2, Math.round(size) + 2);
      }
    }
  }

  function draw(state, t, dt) {
    const g = state.planet || planetGeometry(state.width, state.height);
    updateParticles(dt, g);
    if (terrainDirty) redrawTerrain(state.heights, g);
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    drawSky(t);
    ctx.drawImage(terrainCanvas, 0, 0);

    // fires (napalm): 3 flicker frames, 10x12, bottom-anchored
    for (const f of state.fires) {
      const flick = 2 + Math.sin(t * 20 + f.x) * 2; // 0..4
      const frame = SPRITES.fire[Math.round(flick / 2)];
      drawSprite(frame, f.x - 5, f.y - 12);
    }

    // upgrades
    drawUpgrades(state, g, t);

    // tanks
    for (const tank of state.tanks) if (tank.alive) drawTank(tank, g);

    // projectiles
    for (const p of state.projectiles) {
      if (p.type === 'missile') drawSprite(SPRITES.missile, p.x - 5, p.y - 2);
      else drawSprite(p.type === 'napalm' ? SPRITES.napalm : SPRITES.shell, p.x - 2, p.y - 2);
    }

    drawAimGuide(state, g);

    // particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), Math.ceil(p.size), Math.ceil(p.size));
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  return {
    draw,
    spawnExplosion,
    spawnSparks,
    markTerrainDirty() { terrainDirty = true; },
    shakeNow(v) { shake = Math.max(shake, v); },
  };
}
