// Canvas renderer for the game world. Visual only — all rules live in game.js.
import { surfaceY, WORLD_W, WORLD_H } from './terrain.js';
import { TANK_HALF_H } from './physics.js';
import { muzzlePosition } from './weapons.js';
import { makeTankSprite, makeGroundTile, makeCloud } from './sprites.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const tankSprites = new Map();
  const groundTile = makeGroundTile(7);
  const cloud = makeCloud();
  const clouds = Array.from({ length: 5 }, (_, i) => ({
    x: (i * 260 + 40) % WORLD_W, y: 30 + (i * 37) % 90, s: 0.7 + (i % 3) * 0.25,
  }));

  let terrainCanvas = document.createElement('canvas');
  terrainCanvas.width = WORLD_W;
  terrainCanvas.height = WORLD_H;
  let terrainDirty = true;

  function getTankSprite(color) {
    if (!tankSprites.has(color)) tankSprites.set(color, makeTankSprite(color));
    return tankSprites.get(color);
  }

  function redrawTerrain(heights) {
    const g = terrainCanvas.getContext('2d');
    g.clearRect(0, 0, WORLD_W, WORLD_H);
    const pattern = g.createPattern(groundTile, 'repeat');
    for (let x = 0; x < WORLD_W; x++) {
      const y = heights[x];
      g.fillStyle = pattern;
      g.fillRect(x, y, 1, WORLD_H - y);
    }
    // darker outline along the surface for definition
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (let x = 0; x < WORLD_W; x++) {
      g.fillRect(x, heights[x], 1, 1);
    }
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

  function updateParticles(dt) {
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 300 * dt;
      p.life -= dt;
    }
    for (let i = particles.length - 1; i >= 0; i--) if (particles[i].life <= 0) particles.splice(i, 1);
    shake = Math.max(0, shake - dt * 30);
  }

  function drawSky(t) {
    const grad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    grad.addColorStop(0, '#5aa7e8');
    grad.addColorStop(0.6, '#9fd0f5');
    grad.addColorStop(1, '#cfe9fb');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    // sun
    ctx.fillStyle = '#fff7d6';
    ctx.fillRect(WORLD_W - 120, 50, 34, 34);
    ctx.fillStyle = '#ffeeaa';
    ctx.fillRect(WORLD_W - 114, 56, 22, 22);
    // parallax hills
    ctx.fillStyle = 'rgba(90,140,190,0.5)';
    for (let x = 0; x < WORLD_W; x += 4) {
      const y = WORLD_H * 0.55 + Math.sin(x * 0.008 + 1.7) * 40 + Math.sin(x * 0.021) * 18;
      ctx.fillRect(x, y, 4, WORLD_H - y);
    }
    // clouds
    for (const cl of clouds) {
      const cx = ((cl.x + t * 6 * cl.s) % (WORLD_W + 80)) - 40;
      ctx.drawImage(cloud, Math.round(cx), cl.y, 48 * cl.s, 20 * cl.s);
    }
  }

  function drawTank(t) {
    const sprite = getTankSprite(t.player.color);
    const w = sprite.width, h = sprite.height;
    ctx.save();
    ctx.translate(Math.round(t.x), Math.round(t.y - h));
    if (t.facing < 0) {
      ctx.scale(-1, 1);
      ctx.drawImage(sprite, -w, 0);
    } else {
      ctx.drawImage(sprite, 0, 0);
    }
    ctx.restore();
    // hp bar
    const bw = 26;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(Math.round(t.x - bw / 2), Math.round(t.y - h - 8), bw, 4);
    ctx.fillStyle = t.hp > 50 ? '#69f0ae' : t.hp > 25 ? '#ffd54a' : '#ff5252';
    ctx.fillRect(Math.round(t.x - bw / 2) + 1, Math.round(t.y - h - 7), Math.max(0, (bw - 2) * (t.hp / 100)), 2);
    // shield bubble
    if (t.shield) {
      ctx.strokeStyle = 'rgba(79,195,247,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(Math.round(t.x), Math.round(t.y - TANK_HALF_H - 2), 18, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Aim indicator: only shows the direction the barrel is pointing (no trajectory
  // preview, no landing marker). A short line with an arrowhead from the muzzle.
  function drawAimGuide(state) {
    const tank = state.tanks[state.current];
    if (!tank || !tank.alive || state.phase !== 'aim') return;
    const a = (state.aim.angle * Math.PI) / 180;
    const dir = tank.facing;
    const m = muzzlePosition(tank, state.aim.angle);
    const len = 30;
    const ex = m.x + Math.cos(a) * len * dir;
    const ey = m.y - Math.sin(a) * len;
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

  function draw(state, t, dt) {
    updateParticles(dt);
    if (terrainDirty) redrawTerrain(state.heights);
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    drawSky(t);
    ctx.drawImage(terrainCanvas, 0, 0);

    // fires (napalm)
    for (const f of state.fires) {
      const flick = 2 + Math.sin(t * 20 + f.x) * 2;
      ctx.fillStyle = '#ff8f00';
      ctx.fillRect(Math.round(f.x - 5), Math.round(f.y - 8 - flick), 10, 8 + flick);
      ctx.fillStyle = '#ffd54a';
      ctx.fillRect(Math.round(f.x - 3), Math.round(f.y - 5 - flick * 0.5), 6, 5);
    }

    // mines
    for (const m of state.mines) {
      ctx.fillStyle = '#37474f';
      ctx.fillRect(Math.round(m.x - 4), Math.round(m.y - 4), 8, 4);
      ctx.fillStyle = m.armed ? '#ff5252' : '#9e9e9e';
      ctx.fillRect(Math.round(m.x - 1), Math.round(m.y - 7), 2, 3);
      if (m.armed && Math.sin(t * 8) > 0) {
        ctx.fillStyle = '#ff5252';
        ctx.fillRect(Math.round(m.x - 1), Math.round(m.y - 9), 2, 2);
      }
    }

    // tanks
    for (const tank of state.tanks) if (tank.alive) drawTank(tank);

    // projectiles
    for (const p of state.projectiles) {
      ctx.fillStyle = p.type === 'napalm' ? '#ff8f00' : p.type === 'missile' ? '#eceff1' : '#263238';
      ctx.fillRect(Math.round(p.x - 2), Math.round(p.y - 2), 4, 4);
      if (p.type === 'missile') {
        ctx.fillStyle = '#ffd54a';
        ctx.fillRect(Math.round(p.x - 5), Math.round(p.y), 3, 1);
      }
    }

    drawAimGuide(state);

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
