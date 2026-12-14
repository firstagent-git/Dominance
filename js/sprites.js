// Sprites. Moving, repeated sprites (tanks, projectiles, fire, mines) are PNG
// files in assets/sprites/ (generate them with `node tools/gen-sprites.mjs`).
// Background/UI pieces are still drawn procedurally below.

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function shadeRGB(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v) => Math.min(255, Math.max(0, Math.round(v * f)));
  return [clamp((n >> 16) & 255), clamp((n >> 8) & 255), clamp(n & 255)];
}

// ---- PNG sprite loading ----
const SPRITE_DIR = new URL('../assets/sprites/', import.meta.url);
const SPRITE_NAMES = [
  'tank_body', 'tank_steel',
  'proj_shell', 'proj_napalm', 'proj_missile',
  'fire_0', 'fire_1', 'fire_2',
  'mine', 'mine_armed', 'mine_armed_blink',
];

export const images = {};
for (const name of SPRITE_NAMES) {
  const img = new Image();
  img.src = new URL(`${name}.png`, SPRITE_DIR).href;
  images[name] = img;
}

// Returns the image if it has finished loading, otherwise null.
export function sprite(name) {
  const img = images[name];
  return img && img.complete && img.naturalWidth > 0 ? img : null;
}

// Marker greys used in tank_body.png (must match tools/gen-sprites.mjs).
const MARK_DARK = 0x46, MARK_BASE = 0x80, MARK_LIGHT = 0xad;

// Tank sprite, facing right. 26x18 px. `base` is the player color.
// Built from the PNGs; returns null until they have loaded.
export function makeTankSprite(base) {
  const body = sprite('tank_body');
  const steel = sprite('tank_steel');
  if (!body || !steel) return null;
  const c = makeCanvas(26, 18);
  const g = c.getContext('2d');
  g.drawImage(body, 0, 0);
  const px = g.getImageData(0, 0, 26, 18);
  const d = px.data;
  const pal = {
    [MARK_DARK]: shadeRGB(base, 0.55),
    [MARK_BASE]: shadeRGB(base, 1),
    [MARK_LIGHT]: shadeRGB(base, 1.35),
  };
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const col = pal[d[i]];
    if (col) { d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; }
  }
  g.clearRect(0, 0, 26, 18);
  g.drawImage(steel, 0, 0);
  const tmp = makeCanvas(26, 18);
  tmp.getContext('2d').putImageData(px, 0, 0);
  g.drawImage(tmp, 0, 0);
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
