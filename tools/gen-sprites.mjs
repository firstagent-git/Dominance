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
// Steel parts (barrel + track) are fixed colours.
const steel = '#3a3f4a', steelDark = '#22252e';
const ts = new Img(26, 18);
ts.rect(14, 3, 11, 3, steelDark).rect(14, 3, 11, 1, steel);
ts.rect(2, 13, 22, 5, steelDark);
for (let x = 3; x < 24; x += 4) ts.rect(x, 14, 2, 3, steel);
ts.rect(2, 17, 22, 1, '#14161c');
ts.save('tank_steel.png');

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

// --- Mines: 8x9. Drawn at (x-4, y-9). ---
const mine = (stem, blink) => {
  const m = new Img(8, 9).rect(0, 5, 8, 4, '#37474f').rect(3, 2, 2, 3, stem);
  if (blink) m.rect(3, 0, 2, 2, '#ff5252');
  return m;
};
mine('#9e9e9e', false).save('mine.png');
mine('#ff5252', false).save('mine_armed.png');
mine('#ff5252', true).save('mine_armed_blink.png');
