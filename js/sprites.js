// Sprites. Moveable sprites (tanks, projectiles, fire) are PNG files in
// assets/sprites/ (generate them with `node tools/gen-sprites.mjs`).
// Background/UI art (ground, clouds, icons) is still drawn procedurally.
import { TANK_SCALE, BARREL_LENGTH } from './physics.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const TANK_BASE_W = 26;
const TANK_BASE_H = 18;
const SPRITE_SIZE = {
  tank_body: { w: Math.round(TANK_BASE_W * TANK_SCALE), h: Math.round(TANK_BASE_H * TANK_SCALE) },
  proj_shell: { w: 4, h: 4 },
  proj_napalm: { w: 4, h: 4 },
  proj_missile: { w: 7, h: 4 },
  fire_0: { w: 10, h: 12 },
  fire_1: { w: 10, h: 12 },
  fire_2: { w: 10, h: 12 },
};

export function fitSprite(img, maxW, maxH) {
  const w = img.naturalWidth, h = img.naturalHeight;
  if (w <= maxW && h <= maxH) return img;
  const c = makeCanvas(maxW, maxH);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0, w, h, 0, 0, maxW, maxH);
  return c;
}

function spriteDims(sprite) {
  return sprite instanceof HTMLCanvasElement
    ? { w: sprite.width, h: sprite.height }
    : { w: sprite.naturalWidth, h: sprite.naturalHeight };
}

function loadImage(name, replace) {
  const img = new Image();
  img.src = new URL(`../assets/sprites/${name}.png`, import.meta.url).href;
  const max = SPRITE_SIZE[name];
  if (max) {
    img.onload = () => {
      const fitted = fitSprite(img, max.w, max.h);
      if (fitted !== img) replace(fitted);
    };
  }
  return img;
}

export function isReady(sprite) {
  if (!sprite) return false;
  if (sprite instanceof HTMLCanvasElement) return true;
  return !!sprite.complete && sprite.naturalWidth > 0;
}

export const SPRITES = {
  tankBody: loadImage('tank_body', (s) => { SPRITES.tankBody = s; }),
  shell: loadImage('proj_shell', (s) => { SPRITES.shell = s; }),
  napalm: loadImage('proj_napalm', (s) => { SPRITES.napalm = s; }),
  missile: loadImage('proj_missile', (s) => { SPRITES.missile = s; }),
  fire: [
    loadImage('fire_0', (s) => { SPRITES.fire[0] = s; }),
    loadImage('fire_1', (s) => { SPRITES.fire[1] = s; }),
    loadImage('fire_2', (s) => { SPRITES.fire[2] = s; }),
  ],
};

// Upgrade sprites: one PNG per buildable weapon, with a drawn fallback.
const UPGRADE_SPRITE_NAMES = ['upgrade_grenade', 'upgrade_shotgun', 'upgrade_missile', 'upgrade_bunker', 'upgrade_napalm', 'upgrade_shield'];
const UPGRADE_FALLBACK_COLORS = { upgrade_grenade: '#4caf50', upgrade_shotgun: '#795548', upgrade_missile: '#f44336', upgrade_bunker: '#607d8b', upgrade_napalm: '#ff5722', upgrade_shield: '#2196f3' };

function makeUpgradeFallback(name) {
  const c = makeCanvas(16, 16);
  const g = c.getContext('2d');
  g.fillStyle = UPGRADE_FALLBACK_COLORS[name] || '#9e9e9e';
  g.fillRect(2, 2, 12, 12);
  g.fillStyle = 'rgba(255,255,255,0.4)';
  g.fillRect(3, 3, 10, 3);
  g.strokeStyle = '#000';
  g.strokeRect(2, 2, 12, 12);
  return c;
}

// Some PNGs are exported without an alpha channel and carry a white background.
// Key out near-white pixels to transparent so the sprite blends into the scene.
function keyOutNearWhite(img, threshold = 240) {
  const c = makeCanvas(img.naturalWidth, img.naturalHeight);
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) {
    if (d.data[i] >= threshold && d.data[i + 1] >= threshold && d.data[i + 2] >= threshold) {
      d.data[i + 3] = 0;
    }
  }
  g.putImageData(d, 0, 0);
  return c;
}

export const UPGRADE_SPRITES = {};
for (const name of UPGRADE_SPRITE_NAMES) {
  const img = new Image();
  img.src = new URL(`../assets/sprites/${name}.png`, import.meta.url).href;
  img.onload = () => { UPGRADE_SPRITES[name] = keyOutNearWhite(img); };
  img.onerror = () => { UPGRADE_SPRITES[name] = makeUpgradeFallback(name); };
  UPGRADE_SPRITES[name] = img;
}

export function getUpgradeSprite(weaponId) {
  const name = 'upgrade_' + weaponId;
  const sprite = UPGRADE_SPRITES[name];
  if (sprite && isReady(sprite)) return sprite;
  const fbKey = '_fallback_' + weaponId;
  if (!UPGRADE_SPRITES[fbKey]) UPGRADE_SPRITES[fbKey] = makeUpgradeFallback(name);
  return UPGRADE_SPRITES[fbKey];
}

const SHADE_BY_GREY = { 70: 0.55, 128: 1, 173: 1.35 };

export function makeTankSprite(base) {
  const { tankBody } = SPRITES;
  if (!isReady(tankBody)) return null;
  const { w, h } = spriteDims(tankBody);
  const full = makeCanvas(w, h);
  const fg = full.getContext('2d');
  fg.drawImage(tankBody, 0, 0);
  const scan = fg.getImageData(0, 0, w, h);
  const rowHasPixels = (y) => {
    for (let x = 0; x < w; x++) if (scan.data[(y * w + x) * 4 + 3] !== 0) return true;
    return false;
  };
  let top = 0, bottom = h - 1;
  while (top < h && !rowHasPixels(top)) top++;
  while (bottom > top && !rowHasPixels(bottom)) bottom--;
  if (top >= bottom) { top = 0; bottom = h - 1; }
  const ch = bottom - top + 1;
  const c = makeCanvas(w, ch);
  const g = c.getContext('2d');
  g.drawImage(full, 0, top, w, ch, 0, 0, w, ch);
  const data = g.getImageData(0, 0, w, ch);
  const n = parseInt(base.slice(1), 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  for (let i = 0; i < data.data.length; i += 4) {
    if (data.data[i + 3] === 0) continue;
    const f = SHADE_BY_GREY[data.data[i]] ?? data.data[i] / 128;
    for (let k = 0; k < 3; k++) data.data[i + k] = Math.min(255, Math.max(0, Math.round(rgb[k] * f)));
  }
  g.putImageData(data, 0, 0);
  return c;
}

function shadeRgb(rgb, factor) {
  return `rgb(${rgb.map((v) => Math.min(255, Math.round(v * factor))).join(',')})`;
}

export function makeBarrelSprite(base, active = false) {
  const n = parseInt(base.slice(1), 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const dark = shadeRgb(rgb, 0.55);
  const mid = shadeRgb(rgb, 1);
  const light = shadeRgb(rgb, active ? 1.6 : 1.35);
  const image = makeCanvas(BARREL_LENGTH + 6, 7);
  const g = image.getContext('2d');
  g.fillStyle = dark;
  g.fillRect(4, 2, 4, 5);
  g.fillRect(3, 3, 6, 3);
  g.fillStyle = mid;
  g.fillRect(4, 3, 4, 3);
  g.fillRect(5, 2, 2, 4);
  g.fillStyle = light;
  g.fillRect(5, 2, 2, 1);
  g.fillStyle = mid;
  g.fillRect(6, 4, BARREL_LENGTH - 2, 1);
  g.fillStyle = light;
  g.fillRect(6, 3, BARREL_LENGTH - 2, 1);
  g.fillStyle = dark;
  g.fillRect(BARREL_LENGTH + 4, 2, 2, 3);
  g.fillStyle = mid;
  g.fillRect(BARREL_LENGTH + 4, 3, 2, 1);
  g.fillStyle = light;
  g.fillRect(BARREL_LENGTH + 4, 2, 2, 1);
  return { image, pivotX: 6, pivotY: 4 };
}

// Underground strata: six bands from topsoil down to the magma core, with
// desaturated earth tones that read as distinct geological layers without
// the harsh saturation of the previous four-band palette.
export const STRATA = [
  { max: 4,  base: '#9c8a70', dark: '#82715a', light: '#b8a890' }, // topsoil
  { max: 14, base: '#7a5c3e', dark: '#624a30', light: '#94724e'}, // subsoil clay
  { max: 45, base: '#5e4630', dark: '#4a3624', light: '#755a3e'}, // packed earth
  { max: 120, base: '#4a3828', dark: '#382a1e', light: '#5e4834'}, // deep rock
  { max: 260, base: '#3a2a20', dark: '#2a1e16', light: '#4e3a2c'}, // bedrock
  { max: Infinity, base: '#c04020', dark: '#a03018', light: '#d85830' }, // magma core (desaturated)
];

export function strataBand(depth) {
  for (const band of STRATA) if (depth < band.max) return band;
  return STRATA[STRATA.length - 1];
}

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

export function makeWeaponIcon(id) {
  const c = makeCanvas(14, 14);
  const g = c.getContext('2d');
  g.fillStyle = '#e8ecff';
  switch (id) {
    case 'shell': g.fillRect(5, 3, 4, 8); g.fillRect(4, 10, 6, 2); break;
    case 'grenade': g.fillRect(4, 6, 6, 6); g.fillRect(6, 3, 2, 3); g.fillRect(8, 2, 3, 2); break;
    case 'shotgun': g.fillRect(6, 2, 2, 10); g.fillRect(3, 9, 8, 3); break;
    case 'missile': g.fillRect(6, 1, 2, 9); g.fillRect(4, 8, 6, 2); g.fillRect(5, 11, 4, 2); break;
    case 'bunker': g.fillRect(5, 2, 4, 10); g.fillRect(3, 1, 8, 2); g.fillRect(4, 12, 6, 2); break;
    case 'napalm': g.fillRect(5, 2, 4, 10); g.fillStyle = '#ff8f00'; g.fillRect(4, 3, 6, 4); g.fillStyle = '#ffd54a'; g.fillRect(5, 4, 4, 2); break;
    case 'shield': g.fillRect(3, 2, 8, 2); g.fillRect(2, 4, 10, 7); g.fillRect(3, 11, 8, 2); break;
    case 'skip': g.fillRect(3, 3, 2, 8); g.fillRect(5, 5, 6, 2); break;
    default: g.fillRect(4, 4, 6, 6);
  }
  return c;
}

export function makeCrosshair() {
  const c = makeCanvas(20, 20);
  const g = c.getContext('2d');
  g.strokeStyle = '#fff'; g.lineWidth = 2;
  g.beginPath(); g.arc(10, 10, 7, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#ff5252'; g.fillRect(9, 9, 2, 2);
  return c;
}

export function makeHeart(full) {
  const c = makeCanvas(12, 11);
  const g = c.getContext('2d');
  g.fillStyle = full ? '#ff5252' : 'rgba(255,255,255,0.25)';
  const px = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
  px.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === 'X') g.fillRect(x, y, 1, 1);
  });
  return c;
}
