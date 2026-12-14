/**
 * 语义检查：重复成员名、调用实参个数。
 *
 * 这些在火山编译期才会报，编辑器里先给出来能省一轮编译。
 */

import { WsvDiagnostic } from '../parser/ast';
import { WsvIndex, WsvSymbol, resolveName } from './index';
import { ParsedStatement, parseStatement } from './statements';
import { MemberInfo, TypeIndex, typeIndex } from './types';

/** 同一作用域内的重名成员 */
export function checkDuplicateMembers(index: WsvIndex): WsvDiagnostic[] {
  const out: WsvDiagnostic[] = [];

  const visit = (symbol: WsvSymbol): void => {
    const groups = new Map<string, WsvSymbol[]>();
    for (const child of symbol.children) {
      if (child.kind === 'method') {
        continue; // 允许方法重载
      }
      const list = groups.get(child.name) ?? [];
      list.push(child);
      groups.set(child.name, list);
    }
    for (const list of groups.values()) {
      if (list.length < 2) {
        continue;
      }
      for (const dup of list.slice(1)) {
        out.push({
          message: `同一作用域内存在重复的成员 "${dup.name}"`,
          range: dup.nameRange,
          severity: 'warning',
          code: 'duplicate-member',
        });
      }
    }
    for (const child of symbol.children) {
      visit(child);
    }
  };

  visit(index.fileSymbol);
  return out;
}

/** 在类型上找成员（含继承链） */
function findMember(type: string, member: string, types: TypeIndex): MemberInfo | undefined {
  return types.findMember(type, member)?.member;
}

/**
 * 调用实参个数与声明不符。
 *
 * 只在成员类型能确定、且方法确实查得到时报，
 * 系统类（窗口、按钮等）没索引到就跳过，避免误报。
 */
export function checkCallArity(index: WsvIndex, types: TypeIndex = typeIndex): WsvDiagnostic[] {
  const out: WsvDiagnostic[] = [];

  const visit = (items: { kind: string; content?: string; range: { start: { line: number } }; children?: unknown[] }[]): void => {
    for (const item of items) {
      if (item.kind === 'statement' && item.content) {
        const parsed: ParsedStatement = parseStatement(item.content, item.range.start.line);
        if (parsed.kind === 'call' && parsed.member && parsed.args && parsed.receiver) {
          const occ = index.occurrences.find(
            (o) =>
              o.name === parsed.member &&
              o.range.start.line === item.range.start.line &&
              o.receiver === parsed.receiver,
          );
          const type = occ ? resolveName(index, parsed.receiver, occ.scope)?.detail : undefined;
          if (type) {
            const member = findMember(type, parsed.member, types);
            if (member?.kind === 'method' && typeof member.paramCount === 'number') {
              const given = parsed.args.length;
              if (given !== member.paramCount) {
                out.push({
                  message: `方法「${type}.${parsed.member}」需要 ${member.paramCount} 个参数，收到 ${given} 个`,
                  range: {
                    start: { line: item.range.start.line, character: 0 },
                    end: { line: item.range.start.line, character: item.content.length },
                  },
                  severity: 'warning',
                  code: 'call-arity',
                });
              }
            }
          }
        }
      }
      if (item.children?.length) {
        visit(item.children as { kind: string; content?: string; range: { start: { line: number } }; children?: unknown[] }[]);
      }
    }
  };

  visit(index.program.items);
  return out;
}
