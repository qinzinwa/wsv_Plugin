import { readFileSync } from 'node:fs';
import { buildIndex } from '../src/semantics/index';
import { buildVolcanoRows } from '../src/semantics/volcanoRows';

const file = process.argv[2];
const rows = buildVolcanoRows(buildIndex(readFileSync(file, 'utf8')));
for (const r of rows) {
  console.log(`${String(r.no).padStart(3)}  L${String(r.line + 1).padStart(3)}  ${r.kind.padEnd(9)} ${r.name.slice(0, 46)}`);
}
console.log('rows:', rows.length);
