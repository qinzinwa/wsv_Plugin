/**
 * 类型检查：语句中的成员访问是否存在于接收者的类型上。
 *
 * 仅在接收者类型可确定、且继承链完整可查时检查：
 * 火山系统类（如「窗口」）本机未安装时没有索引，链上一旦出现未知基础类就放弃检查，
 * 否则会把「继承自系统类的方法」误报成不存在。
 */

import { WsvDiagnostic } from '../parser/ast';
import { WsvIndex, WsvSymbol } from './index';
import { ParsedStatement, parseStatement } from './statements';
import { resolveReceiverTypeByName } from './memberAccess';
import { TypeIndex, typeIndex } from './types';

interface StatementSite {
  content: string;
  line: number;
  character: number;
}

function collectSites(items: { kind: string; content?: string; range: { start: { line: number; character: number } } }[], out: StatementSite[] = []): StatementSite[] {
  for (const item of items) {
    if (item.kind === 'statement' && item.content) {
      out.push({
        content: item.content,
        line: item.range.start.line,
        character: item.range.start.character,
      });
    }
    const children = (item as { children?: typeof items }).children;
    if (children) {
      collectSites(children, out);
    }
  }
  return out;
}

interface ClassView {
  members: Set<string>;
  base?: string;
  /** 定义所在文件解析有误，成员表可能不完整 */
  partial?: boolean;
}

/** 当前文件里的类（文件内定义的成员，优先于全局索引） */
function localClasses(index: WsvIndex): Map<string, ClassView> {
  const map = new Map<string, ClassView>();
  const partial = index.program.diagnostics.some((d) => d.severity === 'error');
  for (const sym of index.fileSymbol.children) {
    if (sym.kind !== 'class') {
      continue;
    }
    const view: ClassView = { members: new Set(), base: sym.detail, partial };
    for (const child of sym.children) {
      view.members.add(child.name);
    }
    map.set(sym.name, view);
  }
  return map;
}

function viewOf(name: string, locals: Map<string, ClassView>, types: TypeIndex): ClassView | undefined {
  const local = locals.get(name);
  if (local) {
    return local;
  }
  const cls = types.classes.get(name);
  if (!cls) {
    return undefined;
  }
  return { members: new Set(cls.members.keys()), base: cls.baseClass, partial: cls.partial };
}

interface ChainResult {
  found: boolean;
  /** 继承链上存在未索引的类，成员是否存在无法判定 */
  incomplete: boolean;
}

function lookupMember(
  type: string,
  member: string,
  locals: Map<string, ClassView>,
  types: TypeIndex,
): ChainResult {
  const seen = new Set<string>();
  let current: string | undefined = type;
  while (current && !seen.has(current)) {
    seen.add(current);
    const view = viewOf(current, locals, types);
    if (!view) {
      // 基础类没索引到（例如系统类「窗口」），无法判定
      return { found: false, incomplete: true };
    }
    if (view.partial) {
      // 定义所在文件解析有误，成员表可能不完整，不能断言成员不存在
      return { found: false, incomplete: true };
    }
    if (view.members.has(member)) {
      return { found: true, incomplete: false };
    }
    current = view.base;
  }
  return { found: false, incomplete: false };
}

export function checkMemberAccess(index: WsvIndex, types: TypeIndex = typeIndex): WsvDiagnostic[] {
  const out: WsvDiagnostic[] = [];
  const sites = collectSites(index.program.items);
  const locals = localClasses(index);

  for (const site of sites) {
    const parsed: ParsedStatement = parseStatement(site.content, site.line);
    if (!parsed.member || !parsed.receiver) {
      continue;
    }
    // 找到该成员在同一行、同一作用域的出现位置
    const occ = index.occurrences.find(
      (o) =>
        o.name === parsed.member &&
        o.range.start.line === site.line &&
        (o.receiver === parsed.receiver || o.receiver === undefined),
    );
    const scope = occ?.scope;
    const type = resolveReceiverTypeByName(index, parsed.receiver, scope);
    if (!type) {
      // 类型未知（例如系统类未索引）时不做检查
      continue;
    }
    if (!locals.has(type) && !types.classes.has(type)) {
      continue;
    }
    const result = lookupMember(type, parsed.member, locals, types);
    if (result.found || result.incomplete) {
      continue;
    }
    out.push({
      message: `类型「${type}」中未找到成员「${parsed.member}」`,
      range: occ?.range ?? {
        start: { line: site.line, character: site.character },
        end: { line: site.line, character: site.character + site.content.length },
      },
      severity: 'warning',
      code: 'member-not-found',
    });
  }

  return out;
}

export type { WsvSymbol };
