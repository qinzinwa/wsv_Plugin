/**
 * 离线预览火山类表（自查排版用）。
 *
 * 用法: node scripts/.vol-preview.mjs <file.wsv> <out.html>
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { buildIndex } from '../src/semantics/index';
import { buildVolTable } from '../src/semantics/volcanoGroups';
import { buildVolcanoTableHtml } from '../src/semantics/volcanoHtml';

const file = process.argv[2];
const out = process.argv[3] ?? 'preview.html';
const table = buildVolTable(buildIndex(readFileSync(file, 'utf8')));
const name = file.split(/[\\/]/).pop() ?? file;
const html = buildVolcanoTableHtml(table.blocks, name, table.flat.length);
writeFileSync(out, html, 'utf8');
console.log('written', out);

// 结构自查：打印每个块的表头与每行内容
for (const block of table.blocks) {
  if (block.kind === 'stmts') {
    console.log(`[语句] ${block.rows.map((r) => r.no + ':' + r.cells[0].text).join(' | ')}`);
    continue;
  }
  console.log(`[${block.kind}] ${block.columns.join(' | ')}`);
  for (const r of block.rows) {
    console.log(`  ${r.no ?? ''} ${r.cells.map((c) => c.text).join(' | ')}`);
  }
}