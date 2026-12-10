/**
 * 预览文件图标（与 icons/*.svg 保持一致的几何），生成 preview.png 供肉眼检查。
 * 用法: node scripts/preview-icons.mjs
 */

import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drawPolygons, encodePng } from './png.mjs';

const GREY = [0xc8, 0xc8, 0xc8];
const GREY_DARK = [0x8f, 0x8f, 0x8f];
const ORANGE = [0xe8, 0x62, 0x2c];
const YELLOW = [0xff, 0xd1, 0x66];

const doc = [
  [0.2125, 0.0875],
  [0.5938, 0.0875],
  [0.7875, 0.2812],
  [0.7875, 0.9125],
  [0.2125, 0.9125],
];
const fold = [
  [0.5938, 0.0875],
  [0.7875, 0.2812],
  [0.5938, 0.2812],
];

const wsvShapes = [
  { points: doc, color: GREY },
  { points: fold, color: GREY_DARK },
  {
    points: [
      [0.35, 0.819],
      [0.5, 0.556],
      [0.65, 0.819],
    ],
    color: ORANGE,
  },
  {
    points: [
      [0.453, 0.663],
      [0.5, 0.588],
      [0.547, 0.663],
    ],
    color: YELLOW,
  },
];

const projectShapes = [
  { points: doc, color: GREY },
  { points: fold, color: GREY_DARK },
  {
    points: [
      [0.5, 0.531],
      [0.669, 0.631],
      [0.5, 0.731],
      [0.331, 0.631],
    ],
    color: [0x9e, 0xcb, 0xff],
  },
  {
    points: [
      [0.331, 0.631],
      [0.5, 0.731],
      [0.5, 0.894],
      [0.331, 0.794],
    ],
    color: [0x4c, 0x8b, 0xf5],
  },
  {
    points: [
      [0.669, 0.631],
      [0.5, 0.731],
      [0.5, 0.894],
      [0.669, 0.794],
    ],
    color: [0x3b, 0x6f, 0xd4],
  },
];

function sideBySide(left, right, size = 64, gap = 16) {
  const width = size * 2 + gap;
  const out = Buffer.alloc(width * size * 4);
  for (let y = 0; y < size; y++) {
    const rowStart = y * width * 4;
    left.copy(out, rowStart, y * size * 4, (y + 1) * size * 4);
    right.copy(out, rowStart + (size + gap) * 4, y * size * 4, (y + 1) * size * 4);
  }
  return { buffer: out, width, height: size };
}

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const merged = sideBySide(drawPolygons(128, wsvShapes), drawPolygons(128, projectShapes), 128, 24);
writeFileSync(resolve(root, 'preview.png'), encodePng(merged.width, merged.height, merged.buffer));
console.log('preview.png written (左: wsv, 右: project)');
