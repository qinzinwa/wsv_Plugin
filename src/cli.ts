/**
 * 火山 WSV 命令行工具（供 AI / 脚本调用）。
 *
 * 输出以省 token 为第一原则：默认只给定位必需的最小信息，
 * 需要细节时再用 --full / --src / --around 展开。
 *
 * 用法:
 *   node dist/wsv-cli.mjs line-map <file.wsv>              # 紧凑对照表
 *   node dist/wsv-cli.mjs line-map <file.wsv> --grep 按钮   # 只看匹配行
 *   node dist/wsv-cli.mjs line-map <file.wsv> --around 12   # 火山行 12 附近 ±3 行
 *   node dist/wsv-cli.mjs line-map <file.wsv> --full        # 名称不截断
 *   node dist/wsv-cli.mjs line-map <file.wsv> --src         # 附带源码行内容
 *   node dist/wsv-cli.mjs line-map <file.wsv> --json        # 结构化（字段精简）
 *   node dist/wsv-cli.mjs convert <file.wsv> 12            # 火山行号 → 源码行号
 *   node dist/wsv-cli.mjs convert <file.wsv> 42 --source    # 源码行号 → 火山行号
 *   node dist/wsv-cli.mjs outline <file.wsv>               # 类/成员大纲（紧凑）
 *   node dist/wsv-cli.mjs check <file.wsv> [更多文件]      # 语法与语义检查
 *   node dist/wsv-cli.mjs check <file.wsv> --src          # 附带源码行
 *   node dist/wsv-cli.mjs check <file.wsv> --json         # 结构化
 *   node dist/wsv-cli.mjs check <file.wsv> --ignore call-arity # 忽略指定诊断代码
 */

import { readFileSync } from 'node:fs';
import { buildIndex } from './semantics/index';
import { buildLineMapping } from './semantics/volcanoRows';
import { buildStructure } from './semantics/structure';
import { lint } from './semantics/lint';
import { checkCallArity, checkDuplicateMembers } from './semantics/checks';
import { TypeIndex, extractTypeInfo } from './semantics/types';

const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith('--')));
/** 带值的选项：它们的下一个参数是值，不是位置参数 */
const VALUE_FLAGS = new Set(['--grep', '--around', '--ignore']);
const positional = argv.filter((a, i) => {
  if (a.startsWith('--')) {
    return false;
  }
  const prev = argv[i - 1];
  return !(prev && VALUE_FLAGS.has(prev));
});
const cmd = positional[0];
const file = positional[1];

if (!cmd || !file) {
  console.error('用法: wsv-cli <line-map|convert|outline|check> <file.wsv> [选项]');
  process.exit(2);
}

function opt(name: string): string | undefined {
  const i = argv.indexOf('--' + name);
  if (i < 0) {
    return undefined;
  }
  const v = argv[i + 1];
  return v && !v.startsWith('--') ? v : '';
}

const text = readFileSync(file, 'utf8');
const sourceLines = text.split(/\r?\n/);
const index = buildIndex(text);

/** 类别短标记，省字符也够 AI 理解 */
const SHORT: Record<string, string> = {
  package: 'pkg',
  class: 'cls',
  var: 'var',
  const: 'cst',
  method: 'mth',
  param: 'par',
  statement: 'stm',
  comment: 'cmt',
};

function clip(s: string, max: number): string {
  const one = s.replace(/\s+/g, ' ').trim();
  return one.length > max ? one.slice(0, max - 1) + '…' : one;
}

if (cmd === 'line-map') {
  const mapping = buildLineMapping(index, text);
  let rows = mapping.rows;

  const grep = opt('grep');
  if (grep !== undefined) {
    rows = rows.filter((r) => r.name.includes(grep) || (sourceLines[r.line] ?? '').includes(grep));
  }

  const around = opt('around');
  if (around !== undefined) {
    const center = Number(around);
    const picked = new Set<number>();
    for (const r of rows) {
      if (Math.abs(r.no - center) <= 3) {
        picked.add(r.no);
      }
    }
    rows = mapping.rows.filter((r) => picked.has(r.no));
  }

  if (flags.has('json')) {
    console.log(
      JSON.stringify(
        rows.map((r) => ({
          v: r.no,
          s: r.line + 1,
          k: SHORT[r.kind] ?? r.kind,
          n: flags.has('full') ? r.name : clip(r.name, 40),
        })),
      ),
    );
    process.exit(0);
  }

  const width = flags.has('full') ? 100 : 40;
  const out = rows.map((r) => {
    const no = String(r.no).padStart(2);
    const src = String(r.line + 1).padStart(3);
    const kind = (SHORT[r.kind] ?? r.kind).padEnd(3);
    const text = clip(r.name, width);
    if (flags.has('src')) {
      const code = clip(sourceLines[r.line] ?? '', 60);
      return `${no} ${src} ${kind} ${text} | ${code}`;
    }
    return `${no} ${src} ${kind} ${text}`;
  });
  const base = file.split(/[\\/]/).pop() ?? file;
  console.log(`# v=火山行 s=源码行 k=类别 (${base})`);
  console.log(out.join('\n'));
} else if (cmd === 'convert') {
  const value = Number(positional[2]);
  if (!Number.isInteger(value)) {
    console.error('请提供整数行号');
    process.exit(2);
  }
  const mapping = buildLineMapping(index, text);
  if (flags.has('source')) {
    const v = mapping.sourceToVolcano.get(value);
    console.log(v ?? `无对应火山行(${value})`);
    process.exit(0);
  }
  const s = mapping.volcanoToSource.get(value);
  if (s === undefined) {
    console.log(`无对应源码行(${value})`);
    process.exit(0);
  }
  const row = mapping.rows.find((r) => r.no === value);
  const code = clip(sourceLines[s - 1] ?? '', 60);
  console.log(`${value}→${s} ${row ? clip(row.name, 40) : ''} | ${code}`);
} else if (cmd === 'outline') {
  const classes = buildStructure(index);
  if (flags.has('json')) {
    console.log(
      JSON.stringify(
        classes.map((c) => ({
          name: c.name,
          base: c.baseClass,
          line: c.line + 1,
          vars: c.variables.map((v) => `${v.name}:${v.type}@${v.line + 1}`),
          consts: c.constants.map((v) => `${v.name}:${v.type}@${v.line + 1}`),
          methods: c.methods.map((m) => `${m.name}(${m.returnType})@${m.line + 1}`),
        })),
      ),
    );
    process.exit(0);
  }
  for (const c of classes) {
    console.log(`cls ${c.name}${c.baseClass ? ':' + c.baseClass : ''} @${c.line + 1}`);
    for (const v of c.constants) {
      console.log(`  cst ${v.name}:${v.type} @${v.line + 1}`);
    }
    for (const v of c.variables) {
      console.log(`  var ${v.name}:${v.type} @${v.line + 1}`);
    }
    for (const m of c.methods) {
      console.log(`  mth ${m.name}(${m.returnType}) @${m.line + 1}`);
    }
  }
} else if (cmd === 'check') {
  const files = positional.slice(1);
  const types = new TypeIndex();
  const loaded = files.map((f) => {
    const src = readFileSync(f, 'utf8');
    const idx = buildIndex(src);
    for (const c of extractTypeInfo(idx, f).classes) {
      types.addClass(c);
    }
    return { file: f, index: idx, lines: src.split(/\r?\n/) };
  });

  const ignore = new Set(
    (opt('ignore') ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

  const found: {
    file: string;
    line: number;
    severity: string;
    code: string;
    message: string;
    source: string;
  }[] = [];
  for (const item of loaded) {
    const diags = [
      ...item.index.program.diagnostics,
      ...lint(item.index.program),
      ...checkDuplicateMembers(item.index),
      ...checkCallArity(item.index, types),
    ];
    for (const d of diags) {
      if (d.code && ignore.has(d.code)) {
        continue;
      }
      found.push({
        file: item.file,
        line: d.range.start.line + 1,
        severity: d.severity,
        code: d.code ?? '',
        message: d.message,
        source: clip(item.lines[d.range.start.line] ?? '', 60),
      });
    }
  }

  if (flags.has('json')) {
    console.log(JSON.stringify(found));
  } else {
    for (const f of found) {
      const head = `${String(f.line).padStart(4)} ${f.severity.padEnd(7)} ${f.code.padEnd(18)} ${f.message}`;
      console.log(flags.has('src') ? `${head} | ${f.source}` : head);
    }
    const errors = found.filter((f) => f.severity === 'error').length;
    console.log(`# ${found.length} 处（错误 ${errors}）`);
  }
  process.exit(found.some((f) => f.severity === 'error') ? 1 : 0);
} else {
  console.error(`未知命令: ${cmd}`);
  process.exit(2);
}