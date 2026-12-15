/**
 * Generates the PWA icons without any image dependency:
 * an indigo tile with a white four-point "study spark" and an amber dot.
 * Run: node scripts/make-icons.mjs
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const OUT = path.join(process.cwd(), "public");

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
}

function png(size, pixels) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const BRAND = [67, 56, 202];
const WHITE = [255, 255, 255];
const AMBER = [245, 158, 11];

function blend(dst, i, src, a) {
  dst[i] = Math.round(dst[i] * (1 - a) + src[0] * a);
  dst[i + 1] = Math.round(dst[i + 1] * (1 - a) + src[1] * a);
  dst[i + 2] = Math.round(dst[i + 2] * (1 - a) + src[2] * a);
  dst[i + 3] = 255;
}

function draw(size) {
  const buf = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    buf[i * 4] = BRAND[0];
    buf[i * 4 + 1] = BRAND[1];
    buf[i * 4 + 2] = BRAND[2];
    buf[i * 4 + 3] = 255;
  }

  // Subtle darker corner for depth (radial vignette).
  const cx = size / 2;
  const cy = size / 2;
  const maxD = Math.hypot(cx, cy);

  const spark = (px, py, r) => {
    // Four-point star: |x|^0.62 + |y|^0.62 <= r^0.62-ish
    const ax = Math.abs(px) / r;
    const ay = Math.abs(py) / r;
    return Math.pow(ax, 0.62) + Math.pow(ay, 0.62) <= 1;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const d = Math.hypot(x - cx, y - cy) / maxD;
      const shade = 1 - d * 0.28;
      buf[i] = Math.round(BRAND[0] * shade);
      buf[i + 1] = Math.round(BRAND[1] * shade);
      buf[i + 2] = Math.round(BRAND[2] * shade);
      if (spark(x - cx, y - cy, size * 0.31)) blend(buf, i, WHITE, 1);
      const dotD = Math.hypot(x - size * 0.735, y - size * 0.275);
      if (dotD < size * 0.052) blend(buf, i, AMBER, 1);
    }
  }
  return buf;
}

for (const size of [192, 512]) {
  const file = path.join(OUT, `icon-${size}.png`);
  fs.writeFileSync(file, png(size, draw(size)));
  console.log(`wrote ${file}`);
}
