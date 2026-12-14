// Generates the moving-sprite PNGs in assets/sprites/.
// Usage: node tools/gen-sprites.mjs   (no dependencies, Node 16+)
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sprites');

// ---- minimal PNG encoder (RGBA, 8-bit) ----
const CRC = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePNG(img) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(img.w, 0);
  ihdr.writeUInt32BE(img.h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((img.w * 4 + 1) * img.h);
  for (let y = 0; y < img.h; y++) {
    raw[y * (img.w * 4 + 1)] = 0;
    Buffer.from(img.data.buffer, y * img.w * 4, img.w * 4).copy(raw, y * (img.w * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---- tiny pixel canvas ----
function image(w, h) {
  const data = new Uint8Array(w * h * 4);
  return {
    w, h, data,
    rect(x, y, rw, rh, hex) {
      const n = parseInt(hex.slice(1), 16);
      for (let j = Math.max(0, y); j < Math.min(h, y + rh); j++) {
        for (let i = Math.max(0, x); i < Math.min(w, x + rw); i++) {
          const o = (j * w + i) * 4;
          data[o] = (n >> 16) & 255; data[o + 1] = (n >> 8) & 255; data[o + 2] = n & 255; data[o + 3] = 255;
        }
      }
    },
  };
}

const sprites = {};

// Tank (26x18, facing right). Body uses marker greys that js/sprites.js
// swaps for the player's dark/base/light colors at runtime.
const DARK = '#464646', BASE = '#808080', LIGHT = '#adadad';
{
  const s = image(26, 18);
  const steel = '#3a3f4a', steelDark = '#22252e';
  s.rect(14, 3, 11, 3, steelDark); s.rect(14, 3, 11, 1, steel); // barrel
  s.rect(2, 13, 22, 5, steelDark); // track
  for (let x = 3; x < 24; x += 4) s.rect(x, 14, 2, 3, steel);
  s.rect(2, 17, 22, 1, '#14161c');
  sprites.tank_steel = s;

  const b = image(26, 18);
  b.rect(9, 5, 8, 4, DARK); b.rect(10, 5, 6, 3, BASE); b.rect(10, 5, 6, 1, LIGHT); // turret
  b.rect(4, 9, 18, 4, DARK); b.rect(5, 9, 16, 3, BASE); b.rect(5, 9, 16, 1, LIGHT); // hull
  sprites.tank_body = b;
}

// Projectiles. Shell/napalm 4x4 centered; missile 7x4 with exhaust on the left.
{
  const shell = image(4, 4); shell.rect(0, 0, 4, 4, '#263238'); sprites.proj_shell = shell;
  const nap = image(4, 4); nap.rect(0, 0, 4, 4, '#ff8f00'); sprites.proj_napalm = nap;
  const mis = image(7, 4); mis.rect(3, 0, 4, 4, '#eceff1'); mis.rect(0, 2, 3, 1, '#ffd54a'); sprites.proj_missile = mis;
}

// Napalm fire, 10x12, anchored bottom-center. Three flicker frames.
[0, 2, 4].forEach((flick, i) => {
  const f = image(10, 12);
  f.rect(0, 12 - 8 - flick, 10, 8 + flick, '#ff8f00');
  f.rect(2, Math.round(12 - 5 - flick * 0.5), 6, 5, '#ffd54a');
  sprites[`fire_${i}`] = f;
});

// Mines, 8x9, anchored bottom-center.
function mine(pin, blink) {
  const m = image(8, 9);
  m.rect(0, 5, 8, 4, '#37474f');
  m.rect(3, 2, 2, 3, pin);
  if (blink) m.rect(3, 0, 2, 2, '#ff5252');
  return m;
}
sprites.mine = mine('#9e9e9e', false);
sprites.mine_armed = mine('#ff5252', false);
sprites.mine_armed_blink = mine('#ff5252', true);

mkdirSync(OUT, { recursive: true });
for (const [name, img] of Object.entries(sprites)) {
  writeFileSync(join(OUT, `${name}.png`), encodePNG(img));
  console.log(`wrote assets/sprites/${name}.png (${img.w}x${img.h})`);
}
