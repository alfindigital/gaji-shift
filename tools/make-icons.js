// Membuat ikon PNG tanpa dependensi: kartu absen.
// Jalankan: npm run icons
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'icons');
mkdirSync(outDir, { recursive: true });

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body) >>> 0);
  return Buffer.concat([len, body, crc]);
}

const BIRU = [42, 46, 134];
const KERTAS = [244, 245, 250];
const MERAH = [214, 72, 60];

const box = (u, v, x1, y1, x2, y2) => u >= x1 && u <= x2 && v >= y1 && v <= y2;

// Kartu absen: lubang gantung, baris jam masuk dan pulang, satu baris cap merah.
function colorAt(u, v) {
  if (!box(u, v, 0.22, 0.14, 0.78, 0.86)) return BIRU;
  if ((u - 0.5) ** 2 + (v - 0.22) ** 2 < 0.035 ** 2) return BIRU;
  for (const y of [0.34, 0.47, 0.60]) if (box(u, v, 0.30, y, 0.46, y + 0.07) || box(u, v, 0.54, y, 0.70, y + 0.07)) return BIRU;
  if (box(u, v, 0.30, 0.73, 0.70, 0.79)) return MERAH;
  return KERTAS;
}

function png(size) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      for (let sy = 0; sy < 3; sy++) {
        for (let sx = 0; sx < 3; sx++) {
          const c = colorAt((x + (sx + 0.5) / 3) / size, (y + (sy + 0.5) / 3) / size);
          for (let k = 0; k < 3; k++) sum[k] += c[k];
        }
      }
      for (let k = 0; k < 3; k++) raw[y * (size * 3 + 1) + 1 + x * 3 + k] = Math.round(sum[k] / 9);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180], ['favicon-32.png', 32]]) {
  writeFileSync(join(outDir, name), png(size));
  console.log('tulis', name);
}
