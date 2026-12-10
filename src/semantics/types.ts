/**
 * 类型索引：把「类 → 成员」组织起来，支持沿基础类继承链查找成员。
 *
 * 数据来源：
 *  - 工作区内的 .wsv 文件
 *  - 火山系统类库（安装目录下的 sys / user 模块）
 *
 * 本模块不依赖 vscode，便于单测。
 */

import { WsvIndex, WsvSymbol } from './index';

export interface MemberInfo {
  name: string;
  kind: string;
  detail?: string;
  comment?: string;
  className: string;
  /** 所属文件路径（可能为空，表示来自内存索引） */
  file?: string;
  nameRange?: { start: { line: number; character: number }; end: { line: number; character: number } };
}

export interface ClassInfo {
  name: string;
  baseClass?: string;
  members: Map<string, MemberInfo>;
  file?: string;
  comment?: string;
  nameRange?: { start: { line: number; character: number }; end: { line: number; character: number } };
}

/** 全局类型索引（工作区 + 系统类库共用） */
export class TypeIndex {
  readonly classes = new Map<string, ClassInfo>();
  /** 成员名 → 所有声明（可能同名多类） */
  readonly members = new Map<string, MemberInfo[]>();

  addClass(info: ClassInfo): void {
    const existing = this.classes.get(info.name);
    if (existing) {
      for (const [k, v] of info.members) {
        existing.members.set(k, v);
      }
      existing.baseClass = existing.baseClass ?? info.baseClass;
      return;
    }
    this.classes.set(info.name, info);
  }

  addMember(member: MemberInfo): void {
    const list = this.members.get(member.name) ?? [];
    list.push(member);
    this.members.set(member.name, list);
  }

  /** 沿基础类链查找成员 */
  findMember(typeName: string, memberName: string, seen = new Set<string>()): { member: MemberInfo; owner: string } | undefined {
    if (!typeName || seen.has(typeName)) {
      return undefined;
    }
    seen.add(typeName);
    const cls = this.classes.get(typeName);
    if (!cls) {
      return undefined;
    }
    const member = cls.members.get(memberName);
    if (member) {
      return { member, owner: cls.name };
    }
    if (cls.baseClass) {
      return this.findMember(cls.baseClass, memberName, seen);
    }
    return undefined;
  }

  /** 某个类型的全部成员（含继承），用于「对象.」补全 */
  membersOf(typeName: string, seen = new Set<string>()): MemberInfo[] {
    if (!typeName || seen.has(typeName)) {
      return [];
    }
    seen.add(typeName);
    const cls = this.classes.get(typeName);
    if (!cls) {
      return [];
    }
    const out = [...cls.members.values()];
    if (cls.baseClass) {
      out.push(...this.membersOf(cls.baseClass, seen));
    }
    return out;
  }
}

/** 全局类型索引单例（工作区 + 系统类库共用） */
export const typeIndex = new TypeIndex();

/** 从解析结果中抽取类与成员 */
export function extractTypeInfo(index: WsvIndex, file?: string): { classes: ClassInfo[]; members: MemberInfo[] } {
  const classes: ClassInfo[] = [];
  const members: MemberInfo[] = [];

  for (const sym of index.fileSymbol.children) {
    if (sym.kind !== 'class') {
      continue;
    }
    const base = attrOf(sym, '基础类', 'base_class');
    const cls: ClassInfo = {
      name: sym.name,
      baseClass: base,
      comment: sym.comment,
      file,
      nameRange: sym.nameRange,
      members: new Map(),
    };
    for (const member of sym.children) {
      if (member.kind === 'param' || member.kind === 'package') {
        continue;
      }
      const info: MemberInfo = {
        name: member.name,
        kind: member.kind,
        detail: member.detail,
        comment: member.comment,
        className: sym.name,
        file,
        nameRange: member.nameRange,
      };
      cls.members.set(info.name, info);
      members.push(info);
    }
    classes.push(cls);
  }

  return { classes, members };
}

function attrOf(symbol: WsvSymbol, ...names: string[]): string | undefined {
  const attrs = symbol.item?.attrs?.attributes ?? [];
  for (const name of names) {
    const hit = attrs.find((a) => a.name === name);
    if (hit?.value) {
      return hit.value.decoded !== undefined ? String(hit.value.decoded) : hit.value.text;
    }
  }
  return undefined;
}
