// Sprites. Moveable sprites (tanks, projectiles, fire) are PNG files in
// assets/sprites/ (generate them with `node tools/gen-sprites.mjs`).
// Background/UI art (ground, clouds, icons) is still drawn procedurally.
import { TANK_SCALE } from './physics.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Expected on-screen size (px) of each sprite PNG. The tank is displayed
// TANK_SCALE times bigger than the classic 26x18 sprite; the other sprites
// keep their generated size. A PNG bigger than its expected size is
// downscaled to exactly that size when it loads (see fitSprite).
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

// Downscale a loaded image to its expected on-screen size if the PNG is too
// big. Returns a canvas when downscaling happened, otherwise the image itself.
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

// A sprite is ready once its PNG has loaded; entries replaced by fitSprite are
// canvases, which are always ready.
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

// Grey levels in tank_body.png -> shade factor applied to the player colour.
const SHADE_BY_GREY = { 70: 0.55, 128: 1, 173: 1.35 };

// Tank sprite, facing right, tinted with the player colour `base`. The PNG
// (downscaled to 34x23 by fitSprite when bigger) may have transparent rows
// above and below the tank, so it is cropped to the visible rows: the canvas
// bottom edge is the hull bottom, which render.js anchors at the tank's ground
// position. Returns null until the PNG has loaded.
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
  if (top >= h) { top = 0; bottom = h - 1; }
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

// Planet interior strata by depth below the surface (px), cutaway-diagram style:
// thin rocky crust, orange upper mantle, thick dark-brown lower mantle, and a deep
// orange-red inner core. `dark`/`light` are speckle variants used by the renderer.
export const STRATA = [
  { max: 6, base: '#a08b72', dark: '#8a7660', light: '#c0b09a' }, // crust
  { max: 55, base: '#d97a3a', dark: '#c4652c', light: '#e8935a' }, // upper mantle
  { max: 220, base: '#6d4a2f', dark: '#5a3a24', light: '#7f5a3a' }, // lower mantle
  { max: Infinity, base: '#e0512a', dark: '#c23f1f', light: '#f26b3d' }, // inner core
];

export function strataBand(depth) {
  for (const band of STRATA) if (depth < band.max) return band;
  return STRATA[STRATA.length - 1];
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
    case 'napalm':
      g.fillRect(5, 2, 4, 10);
      g.fillStyle = '#ff8f00'; g.fillRect(4, 3, 6, 4); g.fillStyle = '#ffd54a'; g.fillRect(5, 4, 4, 2);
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
