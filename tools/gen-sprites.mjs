// Generates the moveable-sprite PNGs into assets/sprites/.
// Usage: node tools/gen-sprites.mjs   (no dependencies, Node 18+)
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../assets/sprites/', import.meta.url));
mkdirSync(OUT, { recursive: true });

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

class Img {
  constructor(w, h) { this.w = w; this.h = h; this.px = Buffer.alloc(w * h * 4); }
  rect(x, y, w, h, hex) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      if (xx < 0 || yy < 0 || xx >= this.w || yy >= this.h) continue;
      const i = (yy * this.w + xx) * 4;
      this.px[i] = r; this.px[i + 1] = g; this.px[i + 2] = b; this.px[i + 3] = 255;
    }
    return this;
  }
  save(name) {
    const raw = Buffer.alloc((this.w * 4 + 1) * this.h);
    for (let y = 0; y < this.h; y++) this.px.copy(raw, y * (this.w * 4 + 1) + 1, y * this.w * 4, (y + 1) * this.w * 4);
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.w, 0); ihdr.writeUInt32BE(this.h, 4);
    ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
    const png = Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
    ]);
    writeFileSync(OUT + name, png);
    console.log('wrote assets/sprites/' + name);
  }
}

// --- Tank (26x18, facing right) ---
// Body (turret + hull) as a grey template. Grey levels encode the shade factor:
// 70 = dark (x0.55), 128 = base (x1.0), 173 = light (x1.35). Recoloured at runtime.
const DARK = '#464646', BASE = '#808080', LIGHT = '#adadad';
const tb = new Img(26, 18);
tb.rect(9, 5, 8, 4, DARK).rect(10, 5, 6, 3, BASE).rect(10, 5, 6, 1, LIGHT);
tb.rect(4, 9, 18, 4, DARK).rect(5, 9, 16, 3, BASE).rect(5, 9, 16, 1, LIGHT);
tb.save('tank_body.png');

// --- Projectiles ---
new Img(4, 4).rect(0, 0, 4, 4, '#263238').save('proj_shell.png');
new Img(4, 4).rect(0, 0, 4, 4, '#ff8f00').save('proj_napalm.png');
// missile: body at (3,0), exhaust flame at (0,2). Drawn at (x-5, y-2).
new Img(7, 4).rect(3, 0, 4, 4, '#eceff1').rect(0, 2, 3, 1, '#ffd54a').save('proj_missile.png');

// --- Napalm fire: 3 flicker frames, 10x12, bottom-anchored. Drawn at (x-5, y-12). ---
[0, 2, 4].forEach((k, i) => {
  new Img(10, 12)
    .rect(0, 12 - 8 - k, 10, 8 + k, '#ff8f00')
    .rect(2, 12 - 5 - k / 2, 6, 5, '#ffd54a')
    .save(`fire_${i}.png`);
});

// --- Upgrade sprites: one 16x16 PNG per buildable weapon ---
// The on-map size is set by code (spriteScaleOfTank), not the PNG size, so these
// are square icons with transparent backgrounds. Replace with real art freely.
function upgradeIcon(name, draw) {
  const img = new Img(16, 16);
  draw(img);
  img.save(name);
}

// Grenade: green sphere with a fuse
upgradeIcon('upgrade_grenade.png', (g) => {
  g.rect(3, 5, 10, 9, '#2e7d32').rect(4, 4, 8, 10, '#4caf50').rect(5, 3, 6, 11, '#66bb6a');
  g.rect(7, 1, 2, 3, '#9e9e9e').rect(9, 0, 3, 2, '#ffd54a');
});

// Shotgun: brown double barrel
upgradeIcon('upgrade_shotgun.png', (g) => {
  g.rect(6, 1, 4, 12, '#5d4037').rect(7, 1, 2, 12, '#795548');
  g.rect(4, 11, 8, 4, '#4e342e').rect(5, 13, 6, 2, '#3e2723');
});

// Missile: red dart with fins
upgradeIcon('upgrade_missile.png', (g) => {
  g.rect(7, 1, 3, 10, '#c62828').rect(8, 0, 1, 11, '#ef5350');
  g.rect(4, 11, 9, 2, '#b71c1c').rect(5, 13, 3, 2, '#8e0000').rect(8, 13, 3, 2, '#8e0000');
  g.rect(6, 14, 4, 1, '#ffd54a');
});

// Bunker Buster: grey bunker with a drill tip
upgradeIcon('upgrade_bunker.png', (g) => {
  g.rect(2, 4, 12, 10, '#607d8b').rect(3, 3, 10, 11, '#78909c').rect(4, 2, 8, 12, '#90a4ae');
  g.rect(7, 14, 2, 2, '#37474f').rect(6, 15, 4, 1, '#263238');
});

// Napalm: orange flame
upgradeIcon('upgrade_napalm.png', (g) => {
  g.rect(4, 2, 8, 12, '#e64a19').rect(5, 4, 6, 10, '#ff7043').rect(6, 6, 4, 8, '#ffab40').rect(7, 9, 2, 5, '#ffd54a');
});

// Shield: blue shield
upgradeIcon('upgrade_shield.png', (g) => {
  g.rect(3, 2, 10, 3, '#1565c0').rect(2, 4, 12, 8, '#1e88e5').rect(3, 12, 10, 2, '#1565c0');
  g.rect(5, 5, 6, 5, '#64b5f6');
});
