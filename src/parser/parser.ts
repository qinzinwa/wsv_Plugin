/**
 * 火山 WSV 文本格式解析器。
 *
 * 依据火山平台 ".wsv" 文本格式源程序规范实现，支持：
 *  - 文档头 `<火山程序 类型 = "通常" 版本 = 1 />`
 *  - 包 / 类 / 方法 / 参数 / 常量 / 变量 成员定义（中英文关键字）
 *  - 可跨行的属性表 `<...>`，属性名可加引号或带 @ 前缀
 *  - 注释行 `#`，语句行，代码块 `{ }`
 *  - 错误恢复：解析不中断，以诊断信息回报
 */

import {
  AttrTable,
  AttrValue,
  Attribute,
  DiagnosticSeverity,
  MEMBER_KEYWORDS,
  MemberKind,
  Rng,
  WsvDiagnostic,
  WsvHeader,
  WsvItem,
  WsvProgram,
} from './ast';

/* ------------------------------------------------------------------ */
/* 扫描器                                                              */
/* ------------------------------------------------------------------ */

class Scanner {
  readonly lineStarts: number[];

  constructor(readonly text: string) {
    this.lineStarts = [0];
    for (let i = 0; i < text.length; i++) {
      if (text.charCodeAt(i) === 10 /* \n */) {
        this.lineStarts.push(i + 1);
      }
    }
  }

  pos = 0;

  get eof(): boolean {
    return this.pos >= this.text.length;
  }

  ch(offset = 0): string {
    return this.text.charAt(this.pos + offset) ?? '';
  }

  advance(count = 1): void {
    this.pos = Math.min(this.text.length, this.pos + count);
  }

  /** 跳过空格与制表符 */
  skipHorizontal(): void {
    while (!this.eof) {
      const c = this.ch();
      if (c === ' ' || c === '\t') {
        this.advance();
      } else {
        break;
      }
    }
  }

  /** 跳过所有空白（含换行） */
  skipWhitespace(): void {
    while (!this.eof && /\s/.test(this.ch())) {
      this.advance();
    }
  }

  /** 当前行剩余文本（不含换行符） */
  restOfLine(): string {
    const end = this.text.indexOf('\n', this.pos);
    const stop = end === -1 ? this.text.length : end;
    let s = this.text.slice(this.pos, stop);
    if (s.endsWith('\r')) {
      s = s.slice(0, -1);
    }
    return s;
  }

  lineOf(offset: number): number {
    let lo = 0;
    let hi = this.lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.lineStarts[mid] <= offset) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }
    return lo;
  }

  posOf(offset: number): { line: number; character: number } {
    const line = this.lineOf(offset);
    return { line, character: offset - this.lineStarts[line] };
  }

  rangeOf(start: number, end: number): Rng {
    return { start: this.posOf(start), end: this.posOf(Math.max(start, end)) };
  }
}

/* ------------------------------------------------------------------ */
/* 属性表解析                                                          */
/* ------------------------------------------------------------------ */

interface Token {
  kind: 'string' | 'char' | 'word' | 'array' | 'reference';
  text: string;
  decoded?: string;
  elements?: Token[];
  start: number;
  end: number;
}

const WORD_STOP = new Set(['=', ',', '>', '<', '(', ')']);

function isWordChar(c: string): boolean {
  if (!c) {
    return false;
  }
  if (WORD_STOP.has(c)) {
    return false;
  }
  if (c === ' ' || c === '\t' || c === '\r' || c === '\n') {
    return false;
  }
  return true;
}

export function decodeEscapes(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c !== '\\') {
      out += c;
      continue;
    }
    const n = raw[++i];
    switch (n) {
      case 'n':
        out += '\n';
        break;
      case 'r':
        out += '\r';
        break;
      case 't':
        out += '\t';
        break;
      case '0':
        out += '\0';
        break;
      case '\\':
        out += '\\';
        break;
      case '"':
        out += '"';
        break;
      case "'":
        out += "'";
        break;
      default:
        out += n ?? '';
        break;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* 解析器                                                              */
/* ------------------------------------------------------------------ */

export class WsvParser {
  private readonly sc: Scanner;
  private readonly diagnostics: WsvDiagnostic[] = [];
  /** 防止同一处错误重复报告 */
  private readonly reported = new Set<string>();

  constructor(text: string) {
    this.sc = new Scanner(text);
  }

  parse(): WsvProgram {
    const program: WsvProgram = { items: [], diagnostics: this.diagnostics };

    this.skipToContent();
    const header = this.tryParseHeader();
    if (header) {
      program.header = header;
    }

    const items = this.parseItems(false);
    for (const item of items) {
      if (item.kind === 'package' && !program.package) {
        program.package = item;
      } else {
        program.items.push(item);
      }
    }

    return program;
  }

  /* -------------------------------------------------------------- */
  /* 基础工具                                                        */
  /* -------------------------------------------------------------- */

  private skipToContent(): void {
    while (!this.sc.eof) {
      this.sc.skipHorizontal();
      if (this.sc.eof) {
        return;
      }
      if (this.sc.ch() === '\n' || this.sc.ch() === '\r') {
        this.sc.advance();
        continue;
      }
      return;
    }
  }

  /** 跳到下一行有内容的行首（跳过空行），返回是否找到 */
  private seekNextContent(): boolean {
    this.sc.skipWhitespace();
    return !this.sc.eof;
  }

  private report(
    message: string,
    start: number,
    end: number,
    severity: DiagnosticSeverity = 'error',
    code?: string,
  ): void {
    const key = `${code ?? ''}|${start}|${end}`;
    if (this.reported.has(key)) {
      return;
    }
    this.reported.add(key);
    this.diagnostics.push({ message, range: this.sc.rangeOf(start, end), severity, code });
  }

  private peekWord(): string {
    let i = 0;
    let word = '';
    while (isWordChar(this.sc.ch(i))) {
      word += this.sc.ch(i);
      i++;
    }
    return word;
  }

  private readWord(): { text: string; start: number; end: number } {
    const start = this.sc.pos;
    let word = '';
    while (isWordChar(this.sc.ch())) {
      word += this.sc.ch();
      this.sc.advance();
    }
    return { text: word, start, end: this.sc.pos };
  }

  /* -------------------------------------------------------------- */
  /* 文档头                                                          */
  /* -------------------------------------------------------------- */

  private tryParseHeader(): WsvHeader | undefined {
    const save = this.sc.pos;
    this.sc.skipHorizontal();
    if (this.sc.ch() !== '<') {
      this.sc.pos = save;
      return undefined;
    }
    const headerStart = this.sc.pos;
    this.sc.advance();
    this.sc.skipHorizontal();
    const name = this.readWord().text;
    if (name !== '火山程序' && name !== 'volprg') {
      this.sc.pos = save;
      return undefined;
    }
    // 可选的 "/volprg" 英文名
    this.sc.skipHorizontal();
    if (this.sc.ch() === '/') {
      this.sc.advance();
      this.sc.skipHorizontal();
      this.readWord();
    }
    const attrs = this.parseAttrTableInner(headerStart);
    const header: WsvHeader = { attrs, range: this.sc.rangeOf(headerStart, this.sc.pos) };
    const typeAttr = attrs.attributes.find((a) => a.name === '类型' || a.name === 'type');
    const versionAttr = attrs.attributes.find((a) => a.name === '版本' || a.name === 'version');
    if (typeAttr?.value) {
      header.type = typeAttr.value.decoded !== undefined ? String(typeAttr.value.decoded) : typeAttr.value.text;
    }
    if (versionAttr?.value) {
      header.version = versionAttr.value.decoded !== undefined ? String(versionAttr.value.decoded) : versionAttr.value.text;
    }
    return header;
  }

  /* -------------------------------------------------------------- */
  /* 属性表                                                          */
  /* -------------------------------------------------------------- */

  private parseAttrTable(): AttrTable {
    const tableStart = this.sc.pos;
    this.sc.advance(); // '<'
    return this.parseAttrTableInner(tableStart);
  }

  /** 已在属性表内部（尖括号已消费）时解析属性 */
  private parseAttrTableInner(tableStart: number): AttrTable {
    const tokens = this.parseAttrTokens(tableStart);
    const attributes: Attribute[] = [];
    let i = 0;
    while (i < tokens.length) {
      const nameTok = tokens[i++];
      if (nameTok.kind === 'word' && nameTok.text === '/') {
        break;
      }
      let name: string;
      if (nameTok.kind === 'word') {
        name = nameTok.text;
      } else if (nameTok.kind === 'string') {
        name = nameTok.decoded ?? '';
      } else if (nameTok.kind === 'reference') {
        // 自定义属性名可以带 "@" 前缀，例如 @视窗.布局
        name = nameTok.text;
      } else {
        this.report('属性名格式错误', nameTok.start, nameTok.end, 'error', 'attr-name');
        continue;
      }
      let value: AttrValue | undefined;
      let valueRange: Rng | undefined;
      if (tokens[i] && tokens[i].kind === 'word' && tokens[i].text === '=') {
        i++;
        const valueTok = tokens[i++];
        if (!valueTok) {
          this.report(`属性 "${name}" 缺少取值`, nameTok.end, nameTok.end, 'error', 'attr-value-missing');
        } else {
          value = this.toAttrValue(valueTok);
          valueRange = this.sc.rangeOf(valueTok.start, valueTok.end);
        }
      } else {
        // 无值属性默认为逻辑真
        value = {
          kind: 'boolean',
          text: '真',
          decoded: true,
          range: this.sc.rangeOf(nameTok.end, nameTok.end),
        };
      }
      attributes.push({
        name,
        nameRange: this.sc.rangeOf(nameTok.start, nameTok.end),
        value,
        valueRange,
      });
    }
    return { attributes, range: this.sc.rangeOf(tableStart, this.sc.pos) };
  }

  private toAttrValue(tok: Token): AttrValue {
    const range = this.sc.rangeOf(tok.start, tok.end);
    switch (tok.kind) {
      case 'string':
        return { kind: 'string', text: tok.text, decoded: tok.decoded ?? tok.text, range };
      case 'char':
        return { kind: 'char', text: tok.text, decoded: tok.decoded ?? tok.text, range };
      case 'reference':
        return { kind: 'reference', text: tok.text, decoded: tok.decoded, range };
      case 'array':
        return {
          kind: 'array',
          text: tok.text,
          elements: (tok.elements ?? []).map((e) => this.toAttrValue(e)),
          range,
        };
      case 'word': {
        const text = tok.text;
        if (text === '真' || text === '假' || text === 'true' || text === 'false') {
          const truthy = text === '真' || text === 'true';
          return { kind: 'boolean', text, decoded: truthy, range };
        }
        if (
          text !== '' &&
          /^[+-]?(0[xX][0-9a-fA-F]+|\d+(\.\d+)?([eE][+-]?\d+)?)$/.test(text)
        ) {
          return { kind: 'number', text, decoded: Number(text), range };
        }
        return { kind: 'name', text, decoded: text, range };
      }
      default:
        return { kind: 'raw', text: tok.text, range };
    }
  }

  /** 读取属性表内容直到 '>'，返回属性记号序列 */
  private parseAttrTokens(tableStart: number): Token[] {
    const tokens: Token[] = [];
    while (true) {
      this.sc.skipWhitespace();
      if (this.sc.eof) {
        this.report('属性表未闭合（缺少 ">"）', tableStart, this.sc.pos, 'error', 'attr-unclosed');
        break;
      }
      if (this.sc.ch() === '>') {
        this.sc.advance();
        break;
      }
      const tok = this.readAttrToken(tableStart);
      if (!tok) {
        break;
      }
      tokens.push(tok);
    }
    return tokens;
  }

  private readAttrToken(tableStart: number): Token | undefined {
    const c = this.sc.ch();
    const start = this.sc.pos;
    if (c === '"' || c === "'") {
      const quote = c;
      this.sc.advance();
      let raw = '';
      while (!this.sc.eof && this.sc.ch() !== quote) {
        if (this.sc.ch() === '\\') {
          raw += this.sc.ch();
          this.sc.advance();
          if (!this.sc.eof) {
            raw += this.sc.ch();
            this.sc.advance();
          }
          continue;
        }
        raw += this.sc.ch();
        this.sc.advance();
      }
      if (this.sc.eof) {
        this.report('字符串未闭合', start, this.sc.pos, 'error', 'string-unclosed');
      } else {
        this.sc.advance(); // 结束引号
      }
      return {
        kind: quote === '"' ? 'string' : 'char',
        text: raw,
        decoded: decodeEscapes(raw),
        start,
        end: this.sc.pos,
      };
    }
    if (c === '{') {
      this.sc.advance();
      const elements: Token[] = [];
      while (true) {
        this.sc.skipWhitespace();
        if (this.sc.eof) {
          this.report('数组未闭合', start, this.sc.pos, 'error', 'array-unclosed');
          break;
        }
        if (this.sc.ch() === '}') {
          this.sc.advance();
          break;
        }
        if (this.sc.ch() === ',') {
          this.sc.advance();
          continue;
        }
        const el = this.readAttrToken(tableStart);
        if (!el) {
          break;
        }
        elements.push(el);
      }
      return { kind: 'array', text: '', elements, start, end: this.sc.pos };
    }
    if (c === '@') {
      this.sc.advance();
      if (this.sc.ch() === '"') {
        const quoted = this.readAttrToken(tableStart);
        if (quoted) {
          return {
            kind: 'reference',
            text: `@${quoted.text}`,
            decoded: quoted.decoded,
            start,
            end: this.sc.pos,
          };
        }
      }
      const word = this.readWord();
      return { kind: 'reference', text: `@${word.text}`, decoded: `@${word.text}`, start, end: this.sc.pos };
    }
    if (c === '=' || c === ',' || c === '<' || c === '(' || c === ')') {
      this.sc.advance();
      return { kind: 'word', text: c, start, end: this.sc.pos };
    }
    const word = this.readWord();
    if (word.text === '') {
      this.sc.advance();
      return undefined;
    }
    return { kind: 'word', text: word.text, start, end: word.end };
  }

  /* -------------------------------------------------------------- */
  /* 成员 / 语句                                                     */
  /* -------------------------------------------------------------- */

  private parseItems(insideBlock: boolean): WsvItem[] {
    const items: WsvItem[] = [];
    this.lastBlockClosed = false;
    while (true) {
      this.seekNextContent();
      if (this.sc.eof) {
        break;
      }
      if (this.sc.ch() === '}') {
        if (insideBlock) {
          this.sc.advance();
          this.lastBlockClosed = true;
          break;
        }
        const at = this.sc.pos;
        this.sc.advance();
        this.report('多余的 "}"', at, this.sc.pos, 'error', 'unexpected-brace');
        continue;
      }
      const item = this.parseItem();
      if (item) {
        items.push(item);
      }
    }
    return items;
  }

  private parseItem(): WsvItem | undefined {
    const itemStart = this.sc.pos;

    if (this.sc.ch() === '#') {
      return this.parseComment(itemStart);
    }
    // 火山以 "//" 引导注释行：类外为文档注释行，类内为类注释行，方法内为语句注释
    if (this.sc.ch() === '/' && this.sc.ch(1) === '/') {
      return this.parseComment(itemStart);
    }

    const word = this.peekWord();
    const kind = MEMBER_KEYWORDS[word];
    const isMember = kind !== undefined && this.wordFollowedByName(word);
    if (isMember) {
      return this.parseMember(kind as MemberKind, itemStart);
    }
    return this.parseStatement(itemStart);
  }

  /** 关键字后必须跟空白 + 名称，否则视为语句（例如 "变量 = 1"） */
  private wordFollowedByName(word: string): boolean {
    let i = word.length;
    while (isWordChar(this.sc.ch(i))) {
      i++;
    }
    const c = this.sc.ch(i);
    return c === ' ' || c === '\t';
  }

  private parseComment(itemStart: number): WsvItem {
    if (this.sc.ch() === '/') {
      this.sc.advance(2); // '//'
    } else {
      this.sc.advance(); // '#'
    }
    let attrs: AttrTable | undefined;
    this.sc.skipHorizontal();
    if (this.sc.ch() === '<') {
      attrs = this.parseAttrTable();
    }
    const contentStart = this.sc.pos;
    const raw = this.sc.restOfLine();
    const content = raw.trim();
    this.sc.advance(Math.max(0, raw.length));
    return {
      kind: 'comment',
      attrs,
      content,
      contentRange: this.sc.rangeOf(contentStart, contentStart + content.length),
      params: [],
      children: [],
      range: this.sc.rangeOf(itemStart, this.sc.pos),
    };
  }

  private parseMember(kind: MemberKind, itemStart: number, allowBlock = true): WsvItem {
    const keyword = this.readWord().text;
    this.sc.skipHorizontal();

    let name = '';
    let nameRange: Rng | undefined;
    let quoted = false;
    if (this.sc.ch() === '"' || this.sc.ch() === "'") {
      const quote = this.sc.ch();
      quoted = true;
      const start = this.sc.pos;
      this.sc.advance();
      let raw = '';
      while (!this.sc.eof && this.sc.ch() !== quote) {
        raw += this.sc.ch();
        this.sc.advance();
      }
      this.sc.advance();
      name = decodeEscapes(raw);
      nameRange = this.sc.rangeOf(start, this.sc.pos);
    } else {
      const w = this.readWord();
      name = w.text;
      nameRange = this.sc.rangeOf(w.start, w.end);
    }
    if (!name) {
      this.report(`${keyword} 缺少名称`, itemStart, this.sc.pos, 'error', 'member-name-missing');
    }

    let attrs: AttrTable | undefined;
    this.sc.skipHorizontal();
    if (this.sc.ch() === '<') {
      attrs = this.parseAttrTable();
    }

    const item: WsvItem = {
      kind,
      keyword,
      name,
      nameRange,
      attrs,
      params: [],
      children: [],
      range: this.sc.rangeOf(itemStart, this.sc.pos),
    };

    if (kind === 'method') {
      this.parseParams(item);
    }

    // 成员名以 "//" 引导表示该成员（含子成员）整体被注释掉（引号内的名字不算）
    if (!quoted && name.startsWith('//')) {
      item.kind = 'comment';
    }

    const block = allowBlock ? this.tryParseBlock() : undefined;
    if (block) {
      item.children = block.children;
      item.blockRange = block.range;
    }
    item.range = this.sc.rangeOf(itemStart, this.sc.pos);
    return item;
  }

  /** 方法定义行之后紧跟的参数定义行 */
  private parseParams(method: WsvItem): void {
    while (true) {
      const save = this.sc.pos;
      if (!this.seekNextContent()) {
        this.sc.pos = save;
        return;
      }
      const word = this.peekWord();
      if (word !== '参数' && word !== 'param') {
        this.sc.pos = save;
        return;
      }
      const param = this.parseMember('param', this.sc.pos, false);
      method.params.push(param);
    }
  }

  private parseStatement(itemStart: number): WsvItem {
    let attrs: AttrTable | undefined;
    if (this.sc.ch() === '<') {
      attrs = this.parseAttrTable();
    }
    const contentStart = this.sc.pos;
    const raw = this.sc.restOfLine();
    const content = raw.trim();
    this.sc.advance(Math.max(0, raw.length));

    const item: WsvItem = {
      kind: 'statement',
      attrs,
      content,
      contentRange: this.sc.rangeOf(contentStart, contentStart + content.length),
      params: [],
      children: [],
      range: this.sc.rangeOf(itemStart, this.sc.pos),
    };

    const block = this.tryParseBlock();
    if (block) {
      item.children = block.children;
      item.blockRange = block.range;
    }
    item.range = this.sc.rangeOf(itemStart, this.sc.pos);
    return item;
  }

  /** 最近的代码块是否正常闭合 */
  private lastBlockClosed = false;

  /** 若下一行以 "{" 开头则解析代码块 */
  private tryParseBlock(): { children: WsvItem[]; range: Rng } | undefined {
    const save = this.sc.pos;
    if (!this.seekNextContent()) {
      this.sc.pos = save;
      return undefined;
    }
    if (this.sc.ch() !== '{') {
      this.sc.pos = save;
      return undefined;
    }
    const blockStart = this.sc.pos;
    this.sc.advance();
    const children = this.parseItems(true);
    const blockEnd = this.sc.pos;
    if (!this.lastBlockClosed) {
      this.report('代码块未闭合（缺少 "}"）', blockStart, blockEnd, 'error', 'block-unclosed');
    }
    return { children, range: this.sc.rangeOf(blockStart, blockEnd) };
  }
}

/** 解析 WSV 文本 */
export function parseWsv(text: string): WsvProgram {
  return new WsvParser(text).parse();
}

/** 便捷方法：取出属性表中的某个属性值文本 */
export function attrText(item: WsvItem, name: string): string | undefined {
  const attr = item.attrs?.attributes.find((a) => a.name === name);
  if (!attr?.value) {
    return undefined;
  }
  return attr.value.decoded !== undefined ? String(attr.value.decoded) : attr.value.text;
}
