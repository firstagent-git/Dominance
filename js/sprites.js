// Procedural pixel-art sprites, generated at runtime on offscreen canvases.
// No binary assets — everything fits the modern pixel style.

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return `rgb(${r},${g},${b})`;
}

// Tank sprite, facing right. 26x18 px. `base` is the player color.
export function makeTankSprite(base) {
  const c = makeCanvas(26, 18);
  const g = c.getContext('2d');
  const dark = shade(base, 0.55);
  const light = shade(base, 1.35);
  const steel = '#3a3f4a';
  const steelDark = '#22252e';
  // barrel
  g.fillStyle = steelDark;
  g.fillRect(14, 3, 11, 3);
  g.fillStyle = steel;
  g.fillRect(14, 3, 11, 1);
  // turret
  g.fillStyle = dark;
  g.fillRect(9, 5, 8, 4);
  g.fillStyle = base;
  g.fillRect(10, 5, 6, 3);
  g.fillStyle = light;
  g.fillRect(10, 5, 6, 1);
  // hull
  g.fillStyle = dark;
  g.fillRect(4, 9, 18, 4);
  g.fillStyle = base;
  g.fillRect(5, 9, 16, 3);
  g.fillStyle = light;
  g.fillRect(5, 9, 16, 1);
  // track
  g.fillStyle = steelDark;
  g.fillRect(2, 13, 22, 5);
  g.fillStyle = steel;
  for (let x = 3; x < 24; x += 4) g.fillRect(x, 14, 2, 3);
  g.fillStyle = '#14161c';
  g.fillRect(2, 17, 22, 1);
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
