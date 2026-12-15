/**
 * 火山 IDE「类表」的数据模型。
 *
 * 官方结构是分组表格，不是流水表：
 *   包表 / 类表 / 成员变量表 / 常量表 / 方法表 / 参数表，语句单独成树。
 * 左侧序号是火山类表行号（包、类、成员、方法、参数、方法体内每条语句各占一行，
 * 属性子行不占号）。本模块统一分配行号，保证表格显示与行号换算始终一致。
 */

import { WsvIndex } from './index';
import { buildStructure } from './structure';
import { WsvItem } from '../parser/ast';

export type VolCellTone = 'name' | 'type' | 'flag' | 'attr' | 'value' | 'note' | 'dim';

export interface VolCell {
  text: string;
  tone?: VolCellTone;
}

export interface VolRow {
  /** 火山类表行号；属性子行为 null（不占号） */
  no: number | null;
  cells: VolCell[];
  /** 语句块的嵌套层级，用于缩进 */
  indent?: number;
  /** 注释行 */
  isComment?: boolean;
}

export interface VolBlock {
  kind: 'package' | 'class' | 'vars' | 'consts' | 'methods' | 'params' | 'locals' | 'stmts';
  /** 块首行的火山行号 */
  no: number;
  columns: string[];
  rows: VolRow[];
  /** 每行对应的源码行（0 基），-1 表示无对应位置 */
  lines?: number[];
}

const DEDICATED = new Set([
  '类型',
  'type',
  '基础类',
  'base_class',
  '公开',
  'public',
  '静态',
  'static',
  '参考',
  'ref',
  '值',
  'value',
  '注释',
  'explain',
  '返回值注释',
  'res_explain',
  // 这些已由「类别」列表达，官方不再重复列出
  '接收事件',
  'receiver',
  '属性读',
  'getter',
  '属性写',
  'setter',
  '定义事件',
  'event',
]);

function attrPairs(item: WsvItem | undefined): { name: string; value: string }[] {
  const attrs = item?.attrs?.attributes ?? [];
  return attrs
    .filter((a) => !DEDICATED.has(a.name))
    .map((a) => ({
      name: a.name,
      value: a.value ? (a.value.decoded !== undefined ? String(a.value.decoded) : a.value.text) : '真',
    }));
}

function flag(item: WsvItem | undefined, ...names: string[]): string {
  const attrs = item?.attrs?.attributes ?? [];
  return attrs.some((a) => names.includes(a.name)) ? '✔' : '';
}

function attrText(item: WsvItem | undefined, ...names: string[]): string {
  const attr = item?.attrs?.attributes.find((a) => names.includes(a.name));
  if (!attr?.value) {
    return '';
  }
  return attr.value.decoded !== undefined ? String(attr.value.decoded) : attr.value.text;
}

/** 方法体内的局部变量 */
function collectLocals(items: WsvItem[], out: WsvItem[]): void {
  for (const item of items) {
    if (item.kind === 'var' || item.kind === 'const') {
      out.push(item);
    }
    if (item.children.length) {
      collectLocals(item.children, out);
    }
  }
}

interface StmtRow {
  text: string;
  depth: number;
  line: number;
  isComment: boolean;
}

interface BlockSpan {
  /** 块内首行（0 基，含） */
  start: number;
  /** 块内末行（0 基，含） */
  end: number;
  /** 块内语句的层级 */
  depth: number;
}

function statements(
  items: WsvItem[],
  depth: number,
  out: StmtRow[],
  blocks: BlockSpan[],
): void {
  for (const item of items) {
    if (item.kind === 'statement' || item.kind === 'comment') {
      out.push({ text: (item.content ?? '').trim(), depth, line: item.range.start.line, isComment: item.kind === 'comment' });
    }
    if (item.blockRange) {
      blocks.push({
        start: item.blockRange.start.line + 1,
        end: item.blockRange.end.line - 1,
        depth: depth + 1,
      });
    }
    if (item.children.length) {
      statements(item.children, depth + 1, out, blocks);
    }
  }
}

/**
 * 方法体里的空行也要占一行号，火山类表就是这么排的。
 *
 * 大括号不占号，所以只统计被语句或局部变量占用的行之外的空行。
 */
function blankLines(text: string | undefined, blocks: BlockSpan[], taken: Set<number>): StmtRow[] {
  if (!text) {
    return [];
  }
  const lines = text.split(/\r?\n/);
  const out: StmtRow[] = [];
  const seen = new Set<number>();
  for (const span of blocks) {
    for (let line = span.start; line <= span.end; line++) {
      if (seen.has(line) || taken.has(line)) {
        continue;
      }
      if ((lines[line] ?? '').trim() !== '') {
        continue;
      }
      seen.add(line);
      out.push({ text: '', depth: span.depth, line, isComment: false });
    }
  }
  return out;
}

/** 每个块内每行对应的源码行（0 基），-1 表示无对应位置 */
function blockLines(block: VolBlock, fill: (row: VolRow, index: number) => number): void {
  const lines: number[] = [];
  block.rows.forEach((row, i) => {
    lines.push(fill(row, i));
  });
  block.lines = lines;
}

export interface VolTable {
  blocks: VolBlock[];
  /** 扁平行序列（火山行号 → 源码行） */
  flat: { no: number; line: number; kind: string; name: string }[];
}

export function buildVolTable(index: WsvIndex, text?: string): VolTable {
  const blocks: VolBlock[] = [];
  const flat: { no: number; line: number; kind: string; name: string }[] = [];
  let no = 0;

  const take = (): number => ++no;
  /** 行号 → 源码行 */
  const linesOf = new Map<number, number>();

  const pkg = index.program.package;
  if (pkg) {
    const n = take();
    const pairs = attrPairs(pkg);
    const block: VolBlock = {
      kind: 'package',
      no: n,
      columns: ['包名', '属性名', '属性值', '备注'],
      rows: [],
    };
    const first = pairs[0];
    block.rows.push({
      no: n,
      cells: [
        { text: pkg.name ?? '', tone: 'name' },
        { text: first?.name ?? '', tone: 'attr' },
        { text: first?.value ?? '', tone: 'value' },
        { text: '', tone: 'note' },
      ],
    });
    for (const p of pairs.slice(1)) {
      block.rows.push({
        no: null,
        cells: [
          { text: '', tone: 'name' },
          { text: p.name, tone: 'attr' },
          { text: p.value, tone: 'value' },
          { text: '', tone: 'note' },
        ],
      });
    }
    blockLines(block, () => pkg.nameRange?.start.line ?? 0);
    blocks.push(block);
    flat.push({ no: n, line: (pkg.nameRange?.start.line ?? 0), kind: 'package', name: pkg.name ?? '' });
  }

  const classes = buildStructure(index);
  for (const cls of classes) {
    const sym = index.fileSymbol.children.find((c) => c.kind === 'class' && c.name === cls.name);
    const item = sym?.item;

    // 类表
    {
      const n = take();
      const pairs = attrPairs(item);
      const block: VolBlock = {
        kind: 'class',
        no: n,
        columns: ['类名', '基础类', '公开', '属性名', '属性值', '备注'],
        rows: [],
      };
      const first = pairs[0];
      block.rows.push({
        no: n,
        cells: [
          { text: cls.name, tone: 'name' },
          { text: cls.baseClass, tone: 'type' },
          { text: flag(item, '公开', 'public'), tone: 'flag' },
          { text: first?.name ?? '', tone: 'attr' },
          { text: first?.value ?? '', tone: 'value' },
          { text: cls.comment, tone: 'note' },
        ],
      });
      for (const p of pairs.slice(1)) {
        block.rows.push({
          no: null,
          cells: [
            { text: '', tone: 'name' },
            { text: '', tone: 'type' },
            { text: '', tone: 'flag' },
            { text: p.name, tone: 'attr' },
            { text: p.value, tone: 'value' },
            { text: '', tone: 'note' },
          ],
        });
      }
      blockLines(block, () => cls.line);
      blocks.push(block);
      flat.push({ no: n, line: cls.line, kind: 'class', name: cls.name });
    }

    // 成员变量表
    if (cls.variables.length) {
      const block: VolBlock = {
        kind: 'vars',
        no: 0,
        columns: ['成员变量名', '类型', '公开', '静态', '参考', '初始值', '属性名', '属性值', '备注'],
        rows: [],
      };
      for (const v of cls.variables) {
        const n = take();
        block.no = block.no || n;
        const vsym = sym?.children.find((c) => c.name === v.name && c.kind === v.kind);
        const pairs = attrPairs(vsym?.item);
        const first = pairs[0];
        block.rows.push({
          no: n,
          cells: [
            { text: v.name, tone: 'name' },
            { text: v.type, tone: 'type' },
            { text: v.isPublic ? '✔' : '', tone: 'flag' },
            { text: v.isStatic ? '✔' : '', tone: 'flag' },
            { text: v.isRef ? '✔' : '', tone: 'flag' },
            { text: v.initialValue, tone: 'value' },
            { text: first?.name ?? '', tone: 'attr' },
            { text: first?.value ?? '', tone: 'value' },
            { text: v.comment, tone: 'note' },
          ],
        });
        for (const p of pairs.slice(1)) {
          block.rows.push({
            no: null,
            cells: [
              { text: '', tone: 'name' },
              { text: '', tone: 'type' },
              { text: '', tone: 'flag' },
              { text: '', tone: 'flag' },
              { text: '', tone: 'flag' },
              { text: '', tone: 'value' },
              { text: p.name, tone: 'attr' },
              { text: p.value, tone: 'value' },
              { text: '', tone: 'note' },
            ],
          });
        }
        linesOf.set(n, v.line);
        flat.push({ no: n, line: v.line, kind: 'var', name: v.name });
      }
      blockLines(block, (row) => (row.no ? linesOf.get(row.no) ?? -1 : -1));
      blocks.push(block);
    }

    // 常量表
    if (cls.constants.length) {
      const block: VolBlock = {
        kind: 'consts',
        no: 0,
        columns: ['常量名', '类型', '初始值', '公开', '属性名', '属性值', '备注'],
        rows: [],
      };
      for (const c of cls.constants) {
        const n = take();
        block.no = block.no || n;
        const csym = sym?.children.find((x) => x.name === c.name && x.kind === 'const');
        const pairs = attrPairs(csym?.item);
        const first = pairs[0];
        block.rows.push({
          no: n,
          cells: [
            { text: c.name, tone: 'name' },
            { text: c.type, tone: 'type' },
            { text: c.initialValue, tone: 'value' },
            { text: c.isPublic ? '✔' : '', tone: 'flag' },
            { text: first?.name ?? '', tone: 'attr' },
            { text: first?.value ?? '', tone: 'value' },
            { text: c.comment, tone: 'note' },
          ],
        });
        for (const p of pairs.slice(1)) {
          block.rows.push({
            no: null,
            cells: [
              { text: '', tone: 'name' },
              { text: '', tone: 'type' },
              { text: '', tone: 'value' },
              { text: '', tone: 'flag' },
              { text: p.name, tone: 'attr' },
              { text: p.value, tone: 'value' },
              { text: '', tone: 'note' },
            ],
          });
        }
        linesOf.set(n, c.line);
        flat.push({ no: n, line: c.line, kind: 'const', name: c.name });
      }
      blockLines(block, (row) => (row.no ? linesOf.get(row.no) ?? -1 : -1));
      blocks.push(block);
    }

    // 方法表
    for (const m of cls.methods) {
      const n = take();
      const msym = sym?.children.find((c) => c.kind === 'method' && c.name === m.name);
      const pairs = attrPairs(msym?.item);
      const first = pairs[0];
      const block: VolBlock = {
        kind: 'methods',
        no: n,
        columns: ['方法名', '公开', '类别', '静态', '属性名', '属性值', '备注'],
        rows: [
          {
            no: n,
            cells: [
              { text: m.name, tone: 'name' },
              { text: m.isPublic ? '✔' : '', tone: 'flag' },
              { text: m.category, tone: 'type' },
              { text: m.isStatic ? '✔' : '', tone: 'flag' },
              { text: first?.name ?? '', tone: 'attr' },
              { text: first?.value ?? '', tone: 'value' },
              { text: m.comment, tone: 'note' },
            ],
          },
        ],
      };
      for (const p of pairs.slice(1)) {
        block.rows.push({
          no: null,
          cells: [
            { text: '', tone: 'name' },
            { text: '', tone: 'flag' },
            { text: '', tone: 'type' },
            { text: '', tone: 'flag' },
            { text: p.name, tone: 'attr' },
            { text: p.value, tone: 'value' },
            { text: '', tone: 'note' },
          ],
        });
      }
      if (m.returnType) {
        block.rows.push({
          no: null,
          cells: [
            { text: '', tone: 'name' },
            { text: '', tone: 'flag' },
            { text: '', tone: 'type' },
            { text: '', tone: 'flag' },
            { text: '返回值类型', tone: 'attr' },
            { text: m.returnType, tone: 'value' },
            { text: '', tone: 'note' },
          ],
        });
      }
      if (m.returnComment) {
        block.rows.push({
          no: null,
          cells: [
            { text: '', tone: 'name' },
            { text: '', tone: 'flag' },
            { text: '', tone: 'type' },
            { text: '', tone: 'flag' },
            { text: '返回值备注', tone: 'attr' },
            { text: m.returnComment, tone: 'value' },
            { text: '', tone: 'note' },
          ],
        });
      }
      linesOf.set(n, m.line);
      blockLines(block, (row) => (row.no ? linesOf.get(row.no) ?? -1 : -1));
      blocks.push(block);
      flat.push({ no: n, line: m.line, kind: 'method', name: m.name });

      // 参数表
      if (m.params.length) {
        const pblock: VolBlock = {
          kind: 'params',
          no: 0,
          columns: ['参数名', '类型', '属性名', '属性值', '备注'],
          rows: [],
        };
        for (const p of m.params) {
          const pn = take();
          pblock.no = pblock.no || pn;
          const psym = msym?.item?.params.find((x) => x.name === p.name);
          const ppairs = attrPairs(psym);
          const pfirst = ppairs[0];
          pblock.rows.push({
            no: pn,
            cells: [
              { text: p.name, tone: 'name' },
              { text: p.type, tone: 'type' },
              { text: pfirst?.name ?? '', tone: 'attr' },
              { text: pfirst?.value ?? '', tone: 'value' },
              { text: p.comment, tone: 'note' },
            ],
          });
          for (const q of ppairs.slice(1)) {
            pblock.rows.push({
              no: null,
              cells: [
                { text: '', tone: 'name' },
                { text: '', tone: 'type' },
                { text: q.name, tone: 'attr' },
                { text: q.value, tone: 'value' },
                { text: '', tone: 'note' },
              ],
            });
          }
          linesOf.set(pn, p.line);
          flat.push({ no: pn, line: p.line, kind: 'param', name: p.name });
        }
        blockLines(pblock, (row) => (row.no ? linesOf.get(row.no) ?? -1 : -1));
        blocks.push(pblock);
      }

      // 局部变量表：火山类表里局部变量也占行号
      const locals: WsvItem[] = [];
      collectLocals(msym?.item?.children ?? [], locals);
      if (locals.length) {
        const lblock: VolBlock = {
          kind: 'locals',
          no: 0,
          columns: ['局部变量名', '类型', '静态', '参考', '初始值', '属性名', '属性值', '备注'],
          rows: [],
        };
        const rowLines: number[] = [];
        for (const local of locals) {
          const pairs = attrPairs(local);
          const first = pairs[0];
          const n = take();
          lblock.no = lblock.no || n;
          lblock.rows.push({
            no: n,
            cells: [
              { text: local.name ?? '', tone: 'name' },
              { text: attrText(local, '类型', 'type'), tone: 'type' },
              { text: flag(local, '静态', 'static'), tone: 'flag' },
              { text: flag(local, '参考', 'ref'), tone: 'flag' },
              { text: attrText(local, '值', 'value'), tone: 'value' },
              { text: first?.name ?? '', tone: 'attr' },
              { text: first?.value ?? '', tone: 'value' },
              { text: attrText(local, '注释', 'explain'), tone: 'note' },
            ],
          });
          rowLines.push(local.range.start.line);
          linesOf.set(n, local.range.start.line);
          flat.push({ no: n, line: local.range.start.line, kind: 'var', name: local.name ?? '' });
          for (const p of pairs.slice(1)) {
            lblock.rows.push({
              no: null,
              cells: [
                { text: '', tone: 'name' },
                { text: '', tone: 'type' },
                { text: '', tone: 'flag' },
                { text: '', tone: 'flag' },
                { text: '', tone: 'value' },
                { text: p.name, tone: 'attr' },
                { text: p.value, tone: 'value' },
                { text: '', tone: 'note' },
              ],
            });
            rowLines.push(-1);
          }
        }
        lblock.lines = rowLines;
        blocks.push(lblock);
      }

      // 方法体语句树
      const stmts: StmtRow[] = [];
      const spans: BlockSpan[] = [];
      const methodItem = msym?.item;
      if (methodItem?.blockRange) {
        spans.push({
          start: methodItem.blockRange.start.line + 1,
          end: methodItem.blockRange.end.line - 1,
          depth: 0,
        });
      }
      statements(methodItem?.children ?? [], 0, stmts, spans);
      const taken = new Set<number>(stmts.map((s) => s.line));
      for (const local of locals) {
        taken.add(local.range.start.line);
      }
      stmts.push(...blankLines(text, spans, taken));
      stmts.sort((a, b) => a.line - b.line);
      if (stmts.length) {
        const sblock: VolBlock = {
          kind: 'stmts',
          no: 0,
          columns: [],
          rows: [],
        };
        for (const s of stmts) {
          const sn = take();
          sblock.no = sblock.no || sn;
          sblock.rows.push({
            no: sn,
            cells: [{ text: s.text, tone: s.isComment ? 'note' : 'dim' }],
            indent: s.depth,
            isComment: s.isComment,
          });
          linesOf.set(sn, s.line);
          flat.push({ no: sn, line: s.line, kind: s.isComment ? 'comment' : 'statement', name: s.text });
        }
        blockLines(sblock, (row) => (row.no ? linesOf.get(row.no) ?? -1 : -1));
        blocks.push(sblock);
      }
    }
  }

  return { blocks, flat };
}