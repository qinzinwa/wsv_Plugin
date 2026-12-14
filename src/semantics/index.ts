/**
 * WSV 语义层：符号表、作用域解析、标识符出现位置收集。
 */

import { Attribute, MemberKind, Rng, WsvItem, WsvProgram } from '../parser/ast';
import { parseWsv } from '../parser/parser';

export type SymbolKind = MemberKind | 'package' | 'file';

export interface WsvSymbol {
  name: string;
  kind: SymbolKind;
  /** 类型 / 返回类型 */
  detail?: string;
  /** 注释（多条注释按行合并） */
  comment?: string;
  /** 名称范围 */
  nameRange: Rng;
  /** 整个成员范围 */
  range: Rng;
  /** 作用域范围（类体 / 方法体），文件级为 undefined */
  scopeRange?: Rng;
  item?: WsvItem;
  children: WsvSymbol[];
  parent?: WsvSymbol;
}

export interface Occurrence {
  name: string;
  /** 起始偏移（字符） */
  start: number;
  end: number;
  range: Rng;
  /** 所属作用域 */
  scope?: WsvSymbol;
  /** 成员访问时的接收者标识符（如 “按钮_最小化.标题” 中的 “按钮_最小化”） */
  receiver?: string;
  receiverRange?: Rng;
}

/* ------------------------------------------------------------------ */
/* 属性访问辅助                                                        */
/* ------------------------------------------------------------------ */

export function getAttr(item: WsvItem, name: string): Attribute | undefined {
  return item.attrs?.attributes.find((a) => a.name === name);
}

export function attrValue(item: WsvItem, name: string): string | undefined {
  const attr = getAttr(item, name);
  if (!attr?.value) {
    return undefined;
  }
  if (attr.value.kind === 'boolean') {
    return attr.value.text;
  }
  if (attr.value.decoded !== undefined) {
    return String(attr.value.decoded);
  }
  return attr.value.text || undefined;
}

/** 多条注释合并为一段文本 */
export function attrComment(item: WsvItem): string | undefined {
  const parts = (item.attrs?.attributes ?? [])
    .filter((a) => a.name === '注释' || a.name === 'explain')
    .map((a) => (a.value?.decoded !== undefined ? String(a.value.decoded) : a.value?.text ?? ''))
    .filter((s) => s.length > 0);
  if (!parts.length) {
    return undefined;
  }
  return parts.join('\n');
}

/* ------------------------------------------------------------------ */
/* 符号表构建                                                          */
/* ------------------------------------------------------------------ */

function isDeclaration(item: WsvItem): boolean {
  return item.kind === 'class' || item.kind === 'method' || item.kind === 'param' || item.kind === 'const' || item.kind === 'var';
}

function symbolOf(item: WsvItem, parent: WsvSymbol): WsvSymbol {
  const typeAttr = attrValue(item, '类型') ?? attrValue(item, 'type');
  const baseAttr = attrValue(item, '基础类') ?? attrValue(item, 'base_class');
  const detail = item.kind === 'class' ? baseAttr : typeAttr;
  const sym: WsvSymbol = {
    name: item.name ?? '',
    kind: item.kind as SymbolKind,
    detail,
    comment: attrComment(item),
    nameRange: item.nameRange ?? item.range,
    range: item.range,
    item,
    children: [],
    parent,
  };
  return sym;
}

/** 收集方法体内声明的局部变量 / 常量 */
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

export interface WsvIndex {
  program: WsvProgram;
  fileSymbol: WsvSymbol;
  allSymbols: WsvSymbol[];
  /** 作用域节点（类、方法） */
  scopes: WsvSymbol[];
  occurrences: Occurrence[];
}

export function buildIndex(text: string): WsvIndex {
  const program = parseWsv(text);
  const allSymbols: WsvSymbol[] = [];
  const scopes: WsvSymbol[] = [];

  const fileSymbol: WsvSymbol = {
    name: '',
    kind: 'file',
    nameRange: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } },
    range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } },
    children: [],
  };

  const push = (sym: WsvSymbol) => {
    allSymbols.push(sym);
  };

  const buildChildren = (items: WsvItem[], parent: WsvSymbol, inClass: boolean): WsvSymbol[] => {
    const result: WsvSymbol[] = [];
    for (const item of items) {
      if (item.kind === 'comment' || item.kind === 'statement') {
        continue;
      }
      if (!isDeclaration(item)) {
        continue;
      }
      const sym = symbolOf(item, parent);
      push(sym);
      result.push(sym);
      parent.children.push(sym);

      if (item.kind === 'class') {
        sym.scopeRange = item.blockRange;
        scopes.push(sym);
        sym.children = buildChildren(item.children, sym, true);
      } else if (item.kind === 'method') {
        // 方法的作用域要含参数行：参数写在方法定义与代码块之间，不在块里
        sym.scopeRange = item.range;
        scopes.push(sym);
        for (const param of item.params) {
          const ps = symbolOf(param, sym);
          push(ps);
          sym.children.push(ps);
        }
        const locals: WsvItem[] = [];
        collectLocals(item.children, locals);
        for (const local of locals) {
          const ls = symbolOf(local, sym);
          push(ls);
          sym.children.push(ls);
        }
      }
    }
    void inClass;
    return result;
  };

  if (program.package) {
    const ps = symbolOf(program.package, fileSymbol);
    ps.kind = 'package';
    push(ps);
    fileSymbol.children.push(ps);
  }
  buildChildren(program.items, fileSymbol, false);

  const occurrences = collectOccurrences(text, program);
  assignScopes(occurrences, scopes);

  return { program, fileSymbol, allSymbols, scopes, occurrences };
}

/* ------------------------------------------------------------------ */
/* 标识符出现位置                                                      */
/* ------------------------------------------------------------------ */

const IDENT_START = /[A-Za-z_一-龥]/;
const IDENT_PART = /[A-Za-z0-9_一-龥]/;

function isIdentStart(c: string): boolean {
  return c !== '' && IDENT_START.test(c);
}

function isIdentPart(c: string): boolean {
  return c !== '' && IDENT_PART.test(c);
}

/** 收集文本中所有标识符出现位置（跳过注释行、字符串、属性表） */
export function collectOccurrences(text: string, program: WsvProgram): Occurrence[] {
  const skipRanges: Rng[] = [];
  const visit = (items: WsvItem[]) => {
    for (const item of items) {
      if (item.attrs) {
        skipRanges.push(item.attrs.range);
      }
      visit(item.children);
      visit(item.params);
    }
  };
  visit(program.items);
  if (program.package) {
    visit([program.package]);
  }

  const inSkipped = (line: number, character: number): boolean =>
    skipRanges.some((r) => {
      const s = r.start;
      const e = r.end;
      if (s.line === e.line) {
        return line === s.line && character >= s.character && character < e.character;
      }
      if (line < s.line || line > e.line) {
        return false;
      }
      if (line === s.line) {
        return character >= s.character;
      }
      if (line === e.line) {
        return character < e.character;
      }
      return true;
    });

  const occurrences: Occurrence[] = [];
  const lines = text.split('\n');
  let offset = 0;
  for (let lineNo = 0; lineNo < lines.length; lineNo++) {
    // 偏移量按原始行（含行尾 \r）累加：去掉 \r 再加 1 会让 CRLF 文件每行都少算一个字符，
    // 位置越靠后偏得越多，悬停与跳转会落到别的标识符上
    const original = lines[lineNo];
    const raw = original.replace(/\r$/, '');
    const trimmed = raw.trim();
    if (!trimmed.startsWith('#') && !trimmed.startsWith('//')) {
      let i = 0;
      while (i < raw.length) {
        const c = raw[i];
        if (c === '"' || c === "'") {
          const quote = c;
          i++;
          while (i < raw.length) {
            if (raw[i] === '\\') {
              i += 2;
              continue;
            }
            if (raw[i] === quote) {
              i++;
              break;
            }
            i++;
          }
          continue;
        }
        if (isIdentStart(c)) {
          const start = i;
          while (i < raw.length && isIdentPart(raw[i])) {
            i++;
          }
          if (!inSkipped(lineNo, start)) {
            const occurrence: Occurrence = {
              name: raw.slice(start, i),
              start: offset + start,
              end: offset + i,
              range: {
                start: { line: lineNo, character: start },
                end: { line: lineNo, character: i },
              },
            };
            const receiver = findReceiver(raw, start);
            if (receiver) {
              occurrence.receiver = receiver.name;
              occurrence.receiverRange = {
                start: { line: lineNo, character: receiver.start },
                end: { line: lineNo, character: receiver.end },
              };
            }
            occurrences.push(occurrence);
          }
          continue;
        }
        i++;
      }
    }
    offset += original.length + 1;
  }
  return occurrences;
}

/** 若标识符前是 "."，则向前找出接收者标识符 */
function findReceiver(line: string, identStart: number): { name: string; start: number; end: number } | undefined {
  let i = identStart - 1;
  while (i >= 0 && (line[i] === ' ' || line[i] === '\t')) {
    i--;
  }
  if (line[i] !== '.') {
    return undefined;
  }
  i--;
  while (i >= 0 && (line[i] === ' ' || line[i] === '\t')) {
    i--;
  }
  if (i < 0 || !isIdentPart(line[i])) {
    return undefined;
  }
  const end = i + 1;
  while (i >= 0 && isIdentPart(line[i])) {
    i--;
  }
  const start = i + 1;
  return { name: line.slice(start, end), start, end };
}

function assignScopes(occurrences: Occurrence[], scopes: WsvSymbol[]): void {
  for (const occ of occurrences) {
    let best: WsvSymbol | undefined;
    for (const scope of scopes) {
      if (!scope.scopeRange) {
        continue;
      }
      const r = scope.scopeRange;
      const inside =
        r.start.line < occ.range.start.line ||
        (r.start.line === occ.range.start.line && r.start.character <= occ.range.start.character);
      const after =
        r.end.line > occ.range.end.line ||
        (r.end.line === occ.range.end.line && r.end.character >= occ.range.end.character);
      if (inside && after) {
        if (!best || isDeeper(scope, best)) {
          best = scope;
        }
      }
    }
    occ.scope = best;
  }
}

function isDeeper(a: WsvSymbol, b: WsvSymbol): boolean {
  const ar = a.range;
  const br = b.range;
  const aLines = ar.end.line - ar.start.line;
  const bLines = br.end.line - br.start.line;
  return aLines < bLines;
}

/** 光标落在属性表里的某个属性上 */
export interface AttributeHit {
  /** 属性名 */
  name: string;
  /** 属性值 */
  value?: string;
  /** 所属成员名 */
  owner?: string;
  /** 所属成员种类 */
  kind: string;
}

function inRange(r: Rng, p: { line: number; character: number }): boolean {
  if (p.line < r.start.line || p.line > r.end.line) {
    return false;
  }
  if (p.line === r.start.line && p.character < r.start.character) {
    return false;
  }
  if (p.line === r.end.line && p.character > r.end.character) {
    return false;
  }
  return true;
}

/** 找出光标位置对应的属性；属性表里的内容不参与标识符收集，只能这样找 */
export function attributeAt(
  index: WsvIndex,
  position: { line: number; character: number },
): AttributeHit | undefined {
  const visit = (items: WsvItem[]): AttributeHit | undefined => {
    for (const item of items) {
      const attrs = item.attrs;
      if (attrs) {
        for (const attr of attrs.attributes) {
          const hitName = inRange(attr.nameRange, position);
          const hitValue = attr.valueRange ? inRange(attr.valueRange, position) : false;
          if (hitName || hitValue) {
            return {
              name: attr.name,
              value: attr.value
                ? attr.value.decoded !== undefined
                  ? String(attr.value.decoded)
                  : attr.value.text
                : '真',
              owner: item.name,
              kind: item.kind,
            };
          }
        }
      }
      const hit = visit(item.params) ?? visit(item.children);
      if (hit) {
        return hit;
      }
    }
    return undefined;
  };

  if (index.program.package) {
    const hit = visit([index.program.package]);
    if (hit) {
      return hit;
    }
  }
  return visit(index.program.items);
}

/**
 * 火山 IDE 的历史备份文件（如 main_13.~vbak.wsv）。
 *
 * 这些是旧版本的源码，索引进来会与当前代码的同名成员互相覆盖，
 * 造成「实参个数不符」之类的假报错，所以直接跳过。
 */
export function isBackupFile(path: string): boolean {
  return /\.~vbak\.wsv$/i.test(path);
}

/* ------------------------------------------------------------------ */
/* 作用域解析                                                          */
/* ------------------------------------------------------------------ */

/** 在给定作用域链中按名称查找符号 */
export function resolveName(index: WsvIndex, name: string, scope: WsvSymbol | undefined): WsvSymbol | undefined {
  let cur: WsvSymbol | undefined = scope;
  while (cur) {
    const hit = cur.children.find((c) => c.name === name);
    if (hit) {
      return hit;
    }
    cur = cur.parent;
  }
  return undefined;
}

/** 找出某个标识符出现位置对应的符号 */
export function resolveOccurrence(index: WsvIndex, occ: Occurrence): WsvSymbol | undefined {
  return resolveName(index, occ.name, occ.scope);
}

/** 查找某个出现位置所在的 occurrence */
export function occurrenceAt(index: WsvIndex, offset: number): Occurrence | undefined {
  return index.occurrences.find((o) => o.start <= offset && offset <= o.end);
}

/** 符号的全部引用位置 */
export function referencesOf(index: WsvIndex, symbol: WsvSymbol): Occurrence[] {
  return index.occurrences.filter((occ) => {
    if (occ.name !== symbol.name) {
      return false;
    }
    const resolved = resolveOccurrence(index, occ);
    return resolved === symbol;
  });
}
