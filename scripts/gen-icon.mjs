/**
 * 生成扩展图标 icon.png（128x128）与预览 preview.png（64x64）。
 *
 * 设计：扁平化圆角方形徽标 + 白色「V 形火山口」山形（同时读作字母 V）。
 * 不依赖三方库：自实现最小 PNG 编码器（zlib 为 Node 内置）。
 * 用法: node scripts/gen-icon.mjs
 */

import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/* ----------------------------- PNG 编码 ----------------------------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

/* ----------------------------- 绘图原语 ----------------------------- */

/** 圆角矩形的有向距离场（<0 在内部） */
function roundedRectSdf(x, y, x0, y0, x1, y1, r) {
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  const dx = x - cx;
  const dy = y - cy;
  return Math.hypot(dx, dy) - r;
}

/** 多边形内测试（射线法） */
function pointInPolygon(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersect) {
      inside = !inside;
    }
  }
  return inside;
}

/* ----------------------------- 图形 ----------------------------- */

const BRAND = [0xf2, 0x5f, 0x2c]; // 火山橙
const BRAND_DARK = [0xd8, 0x4a, 0x1c];
const MARK = [0xff, 0xff, 0xff];

/** 山形（带 V 形火山口） */
const MOUNTAIN = [
  [0.215, 0.775],
  [0.435, 0.3],
  [0.5, 0.435],
  [0.565, 0.3],
  [0.785, 0.775],
];

function shade(x, y) {
  const sdf = roundedRectSdf(x, y, 0.035, 0.035, 0.965, 0.965, 0.235);
  if (sdf > 0) {
    return null;
  }
  // 极轻微的纵向明暗，保持扁平
  let color = BRAND;
  if (y > 0.55) {
    color = [
      Math.round(BRAND[0] + (BRAND_DARK[0] - BRAND[0]) * ((y - 0.55) / 0.45) * 0.45),
      Math.round(BRAND[1] + (BRAND_DARK[1] - BRAND[1]) * ((y - 0.55) / 0.45) * 0.45),
      Math.round(BRAND[2] + (BRAND_DARK[2] - BRAND[2]) * ((y - 0.55) / 0.45) * 0.45),
    ];
  }
  if (pointInPolygon(x, y, MOUNTAIN)) {
    color = MARK;
  }
  return color;
}

function render(size, ss = 4) {
  const W = size * ss;
  const buf = Buffer.alloc(W * W * 4);
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const color = shade((x + 0.5) / W, (y + 0.5) / W);
      if (!color) {
        continue;
      }
      const i = (y * W + x) * 4;
      buf[i] = color[0];
      buf[i + 1] = color[1];
      buf[i + 2] = color[2];
      buf[i + 3] = 255;
    }
  }
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const i = ((y * ss + sy) * W + (x * ss + sx)) * 4;
          const alpha = buf[i + 3] / 255;
          r += buf[i] * alpha;
          g += buf[i + 1] * alpha;
          b += buf[i + 2] * alpha;
          a += alpha;
        }
      }
      const n = ss * ss;
      const o = (y * size + x) * 4;
      if (a > 0) {
        out[o] = Math.round(r / a);
        out[o + 1] = Math.round(g / a);
        out[o + 2] = Math.round(b / a);
      }
      out[o + 3] = Math.round((a / n) * 255);
    }
  }
  return out;
}

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
writeFileSync(resolve(root, 'icon.png'), encodePng(128, 128, render(128)));
writeFileSync(resolve(root, 'preview.png'), encodePng(64, 64, render(64)));
console.log('icon.png + preview.png written');
