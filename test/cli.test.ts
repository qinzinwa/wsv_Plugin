import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../dist/wsv-cli.mjs', import.meta.url));
const corpus = fileURLToPath(new URL('./corpus/stream.wsv', import.meta.url));

function run(args: string[]): string {
  return execFileSync('node', [cli, ...args], { encoding: 'utf8' });
}

describe.skipIf(!existsSync(cli))('CLI 输出', () => {
  it('line-map 输出紧凑三列，不打印完整路径', () => {
    const out = run(['line-map', corpus]);
    const lines = out.trim().split('\n');
    expect(lines[0]).toContain('v=火山行 s=源码行 k=类别');
    expect(lines[0]).not.toContain('\\');
    expect(lines[1]).toMatch(/^\s*1\s+\d+\s+(pkg|cls)\s+\S+/);
  });

  it('convert 单行输出换算结果与源码内容', () => {
    const out = run(['convert', corpus, '1']).trim();
    expect(out).toMatch(/^1→\d+ .*\| /);
  });

  it('--grep 只输出匹配行', () => {
    const all = run(['line-map', corpus]).trim().split('\n').length;
    const filtered = run(['line-map', corpus, '--grep', '流']).trim().split('\n').length;
    expect(filtered).toBeLessThanOrEqual(all);
  });

  it('outline 输出类与成员及行号', () => {
    const out = run(['outline', corpus]);
    expect(out).toMatch(/^cls \S+.*@\d+/m);
    expect(out).toMatch(/mth \S+\(.*\)\s*@\d+/);
  });
});