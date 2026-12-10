/**
 * 调试脚本：解析指定 WSV 文件并打印结构。
 * 用法: npx esbuild scripts/debug.ts --bundle --format=esm --outfile=scripts/.debug.mjs --platform=node && node scripts/.debug.mjs test/corpus/window.wsv
 */

import { readFileSync } from 'node:fs';
import { parseWsv } from '../src/parser/parser';
import type { WsvItem } from '../src/parser/ast';

const file = process.argv[2] ?? 'test/corpus/window.wsv';
const text = readFileSync(file, 'utf8');
const program = parseWsv(text);

function dump(items: WsvItem[], depth: number): void {
  for (const item of items) {
    const pad = '  '.repeat(depth);
    const attrs = item.attrs?.attributes
      .map((a) => `${a.name}=${a.value ? (a.value.decoded !== undefined ? String(a.value.decoded) : a.value.text) : '真'}`)
      .join(' ');
    console.log(
      `${pad}${item.kind}${item.name ? ` ${item.name}` : ''}${item.content ? ` :: ${item.content}` : ''}` +
        `${attrs ? `   [${attrs}]` : ''}   (${item.range.start.line}-${item.range.end.line})`,
    );
    if (item.params.length) {
      console.log(`${pad}  参数:`);
      dump(item.params, depth + 2);
    }
    if (item.children.length) {
      dump(item.children, depth + 1);
    }
  }
}

console.log('--- 头 ---');
console.log(program.header);
console.log('--- 诊断 ---');
for (const d of program.diagnostics) {
  console.log(`${d.severity} ${d.code ?? ''} L${d.range.start.line}:${d.range.start.character} ${d.message}`);
}
console.log('--- 结构 ---');
if (program.package) {
  console.log(`包 ${program.package.name}`);
}
dump(program.items, 0);
