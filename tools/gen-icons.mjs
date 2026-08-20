import zlib from 'node:zlib';
import fs from 'node:fs';

/*
 * Rasterizes the IGFocus mark (see src/components/Logo.tsx) at every size the
 * manifest asks for. 4x supersampled, no dependencies — run with
 * `node tools/gen-icons.mjs` after changing the logo.
 */

// Instagram's gradient, bottom-left to top-right.
const STOPS = [
  { at: 0.0, c: [0xfe, 0xda, 0x75] },
  { at: 0.25, c: [0xfa, 0x7e, 0x1e] },
  { at: 0.5, c: [0xd6, 0x29, 0x76] },
  { at: 0.75, c: [0x96, 0x2f, 0xbf] },
  { at: 1.0, c: [0x4f, 0x5b, 0xd5] },
];

function gradient(tRaw) {
  const t = Math.min(1, Math.max(0, tRaw));
  for (let i = 1; i < STOPS.length; i += 1) {
    const a = STOPS[i - 1];
    const b = STOPS[i];
    if (t <= b.at) {
      const k = (t - a.at) / (b.at - a.at);
      return [0, 1, 2].map((j) => Math.round(a.c[j] + (b.c[j] - a.c[j]) * k));
    }
  }
  return STOPS.at(-1).c;
}

/** Signed distance to a rounded rectangle; negative inside. */
function sdRoundRect(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - hw + r;
  const dy = Math.abs(py - cy) - hh + r;
  return (
    Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r
  );
}

const LENS_A = 5.2;   // eye half-width
const LENS_B = 3.6;   // eye half-height
const LENS_C = (LENS_A * LENS_A - LENS_B * LENS_B) / (2 * LENS_B);
const LENS_R = LENS_C + LENS_B;

function whiteAt(x, y) {
  // Camera body outline.
  if (Math.abs(sdRoundRect(x, y, 16, 16, 9, 9, 5.5)) <= 0.95) return true;
  // Flash dot, and the pupil.
  if (Math.hypot(x - 20.7, y - 11.3) <= 1.1) return true;
  if (Math.hypot(x - 16, y - 16) <= 1.5) return true;

  // The eye: each circle contributes only the arc inside the other one.
  const d1 = Math.hypot(x - 16, y - (16 + LENS_C));
  const d2 = Math.hypot(x - 16, y - (16 - LENS_C));
  const half = 0.85;
  const onUpper = Math.abs(d1 - LENS_R) <= half && d2 <= LENS_R + half;
  const onLower = Math.abs(d2 - LENS_R) <= half && d1 <= LENS_R + half;
  return onUpper || onLower;
}

function render(size) {
  const ss = 4;
  const rgba = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < ss; sy += 1) {
        for (let sx = 0; sx < ss; sx += 1) {
          const x = ((px + (sx + 0.5) / ss) / size) * 32;
          const y = ((py + (sy + 0.5) / ss) / size) * 32;
          if (sdRoundRect(x, y, 16, 16, 16, 16, 9) > 0) continue;
          const [gr, gg, gb] = gradient((x + (32 - y)) / 64);
          const white = whiteAt(x, y);
          r += white ? 255 : gr;
          g += white ? 255 : gg;
          b += white ? 255 : gb;
          a += 255;
        }
      }
      const samples = ss * ss;
      const i = (py * size + px) * 4;
      const cover = a / 255;
      rgba[i] = cover ? Math.round(r / cover) : 0;
      rgba[i + 1] = cover ? Math.round(g / cover) : 0;
      rgba[i + 2] = cover ? Math.round(b / cover) : 0;
      rgba[i + 3] = Math.round(a / samples);
    }
  }
  return rgba;
}

function crc32(buf) {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * stride] = 0; // no filter
    rgba.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.mkdirSync('public/icon', { recursive: true });
for (const size of [16, 32, 48, 96, 128]) {
  fs.writeFileSync(`public/icon/${size}.png`, png(size, render(size)));
  console.log(`public/icon/${size}.png`);
}
