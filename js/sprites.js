// Sprites. Moveable sprites (tanks, projectiles, fire, mines) are PNG files in
// assets/sprites/ (generate them with `node tools/gen-sprites.mjs`).
// Background/UI art (ground, clouds, icons) is still drawn procedurally.

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function loadImage(name) {
  const img = new Image();
  img.src = new URL(`../assets/sprites/${name}.png`, import.meta.url).href;
  return img;
}

export function isReady(img) {
  return !!img && img.complete && img.naturalWidth > 0;
}

export const SPRITES = {
  tankBody: loadImage('tank_body'),
  tankSteel: loadImage('tank_steel'),
  shell: loadImage('proj_shell'),
  napalm: loadImage('proj_napalm'),
  missile: loadImage('proj_missile'),
  fire: [loadImage('fire_0'), loadImage('fire_1'), loadImage('fire_2')],
  mine: loadImage('mine'),
  mineArmed: loadImage('mine_armed'),
  mineArmedBlink: loadImage('mine_armed_blink'),
};

// Grey levels in tank_body.png -> shade factor applied to the player colour.
const SHADE_BY_GREY = { 70: 0.55, 128: 1, 173: 1.35 };

// Tank sprite, facing right, 26x18, tinted with the player colour `base`.
// Returns null until the PNGs have loaded.
export function makeTankSprite(base) {
  const { tankBody, tankSteel } = SPRITES;
  if (!isReady(tankBody) || !isReady(tankSteel)) return null;
  const w = tankBody.naturalWidth, h = tankBody.naturalHeight;
  const body = makeCanvas(w, h);
  const bg = body.getContext('2d');
  bg.drawImage(tankBody, 0, 0);
  const data = bg.getImageData(0, 0, w, h);
  const n = parseInt(base.slice(1), 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  for (let i = 0; i < data.data.length; i += 4) {
    if (data.data[i + 3] === 0) continue;
    const f = SHADE_BY_GREY[data.data[i]] ?? data.data[i] / 128;
    for (let k = 0; k < 3; k++) data.data[i + k] = Math.min(255, Math.max(0, Math.round(rgb[k] * f)));
  }
  bg.putImageData(data, 0, 0);
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  g.drawImage(tankSteel, 0, 0);
  g.drawImage(body, 0, 0);
  return c;
}

// Terrain texture tile (16x16): grass lip on top, dirt below with speckles.
export function makeGroundTile(seed = 1) {
  const c = makeCanvas(16, 16);
  const g = c.getContext('2d');
  let s = seed >>> 0;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  g.fillStyle = '#7a5230';
  g.fillRect(0, 0, 16, 16);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = rnd() < 0.5 ? '#6b4526' : '#8a5f3a';
    g.fillRect(Math.floor(rnd() * 16), 4 + Math.floor(rnd() * 12), 2, 2);
  }
  // grass
  g.fillStyle = '#4caf50';
  g.fillRect(0, 0, 16, 4);
  g.fillStyle = '#66bb6a';
  g.fillRect(0, 0, 16, 2);
  for (let i = 0; i < 10; i++) {
    g.fillStyle = rnd() < 0.5 ? '#388e3c' : '#81c784';
    g.fillRect(Math.floor(rnd() * 15), Math.floor(rnd() * 3), 1, 2);
  }
  return c;
}

// Pixel cloud
export function makeCloud() {
  const c = makeCanvas(48, 20);
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,0.92)';
  const rows = [
    '....XXXXXXXXXXXXXXXX....',
    '..XXXXXXXXXXXXXXXXXXXX..',
    '.XXXXXXXXXXXXXXXXXXXXXX.',
    'XXXXXXXXXXXXXXXXXXXXXXXX',
  ];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === 'X') g.fillRect(x * 2, y * 4 + 2, 2, 4);
    }
  });
  return c;
}

// Weapon icons, 14x14, drawn per weapon id.
export function makeWeaponIcon(id) {
  const c = makeCanvas(14, 14);
  const g = c.getContext('2d');
  g.fillStyle = '#e8ecff';
  switch (id) {
    case 'shell':
      g.fillRect(5, 3, 4, 8); g.fillRect(4, 10, 6, 2);
      break;
    case 'grenade':
      g.fillRect(4, 6, 6, 6); g.fillRect(6, 3, 2, 3); g.fillRect(8, 2, 3, 2);
      break;
    case 'shotgun':
      g.fillRect(6, 2, 2, 10); g.fillRect(3, 9, 8, 3);
      break;
    case 'missile':
      g.fillRect(6, 1, 2, 9); g.fillRect(4, 8, 6, 2); g.fillRect(5, 11, 4, 2);
      break;
    case 'bunker':
      g.fillRect(5, 2, 4, 10); g.fillRect(3, 1, 8, 2); g.fillRect(4, 12, 6, 2);
      break;
    case 'mine':
      g.fillRect(3, 7, 8, 5); g.fillRect(6, 4, 2, 3); g.fillRect(2, 6, 10, 1);
      break;
    case 'napalm':
      g.fillRect(5, 2, 4, 10);
      g.fillStyle = '#ff8f00'; g.fillRect(4, 3, 6, 4); g.fillStyle = '#ffd54a'; g.fillRect(5, 4, 4, 2);
      break;
    case 'teleport':
      g.fillRect(2, 2, 3, 10); g.fillRect(9, 2, 3, 10); g.fillRect(5, 6, 4, 2);
      break;
    case 'shield':
      g.fillRect(3, 2, 8, 2); g.fillRect(2, 4, 10, 7); g.fillRect(3, 11, 8, 2);
      break;
    case 'skip':
      g.fillRect(3, 3, 2, 8); g.fillRect(5, 5, 6, 2);
      break;
    default:
      g.fillRect(4, 4, 6, 6);
  }
  return c;
}

export function makeCrosshair() {
  const c = makeCanvas(20, 20);
  const g = c.getContext('2d');
  g.strokeStyle = '#fff';
  g.lineWidth = 2;
  g.beginPath(); g.arc(10, 10, 7, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#ff5252';
  g.fillRect(9, 9, 2, 2);
  return c;
}

export function makeHeart(full) {
  const c = makeCanvas(12, 11);
  const g = c.getContext('2d');
  g.fillStyle = full ? '#ff5252' : 'rgba(255,255,255,0.25)';
  const px = [
    '.XX.XX.',
    'XXXXXXX',
    'XXXXXXX',
    '.XXXXX.',
    '..XXX..',
    '...X...',
  ];
  px.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === 'X') g.fillRect(x, y, 1, 1);
  });
  return c;
}
