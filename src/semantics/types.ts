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
  /** 方法的参数个数，用于实参个数检查 */
  paramCount?: number;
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
  /** 所在文件解析有错误，类定义可能不完整，不能据此判定成员不存在 */
  partial?: boolean;
  nameRange?: { start: { line: number; character: number }; end: { line: number; character: number } };
}

/** 全局类型索引（工作区 + 系统类库共用） */
export class TypeIndex {
  readonly classes = new Map<string, ClassInfo>();
  /** 成员名 → 所有声明（可能同名多类） */
  readonly members = new Map<string, MemberInfo[]>();
  /** 文件 → 该文件里的类定义；同一文件重新索引时整份替换 */
  private readonly byFile = new Map<string, Map<string, ClassInfo>>();
  /** 文件 → 该文件里的成员声明 */
  private readonly membersByFile = new Map<string, MemberInfo[]>();

  addClass(info: ClassInfo): void {
    const file = info.file ?? '';
    let map = this.byFile.get(file);
    if (!map) {
      map = new Map();
      this.byFile.set(file, map);
    }
    map.set(info.name, info);
    this.rebuild(info.name);
  }

  addMember(member: MemberInfo): void {
    const file = member.file ?? '';
    const list = this.membersByFile.get(file) ?? [];
    const at = list.findIndex((m) => m.name === member.name && m.className === member.className);
    if (at >= 0) {
      list[at] = member;
    } else {
      list.push(member);
    }
    this.membersByFile.set(file, list);
    this.rebuildMembers();
  }

  /** 文件被删除或内容变更后丢掉它的旧定义 */
  removeFile(file: string): void {
    const map = this.byFile.get(file);
    if (map) {
      const names = [...map.keys()];
      this.byFile.delete(file);
      for (const name of names) {
        this.rebuild(name);
      }
    }
    if (this.membersByFile.delete(file)) {
      this.rebuildMembers();
    }
  }

  /** 同名类可能散落在多个文件里（工作区副本、系统类库），合并后重建 */
  private rebuild(name: string): void {
    const merged: ClassInfo = { name, members: new Map() };
    let found = false;
    let hasComplete = false;
    for (const map of this.byFile.values()) {
      const info = map.get(name);
      if (!info) {
        continue;
      }
      found = true;
      for (const [k, v] of info.members) {
        const old = merged.members.get(k);
        // 同名方法参数个数不同 = 重载，参数个数没法用来判定实参个数
        if (old && old.paramCount !== undefined && v.paramCount !== undefined && old.paramCount !== v.paramCount) {
          old.paramCount = undefined;
          v.paramCount = undefined;
        }
        merged.members.set(k, v);
      }
      merged.baseClass = merged.baseClass ?? info.baseClass;
      merged.comment = merged.comment ?? info.comment;
      merged.file = merged.file ?? info.file;
      merged.nameRange = merged.nameRange ?? info.nameRange;
      // 合并的是各文件的并集，只要有一份完整定义，成员表就算得上完整
      hasComplete = hasComplete || info.partial !== true;
    }
    if (!found) {
      this.classes.delete(name);
      return;
    }
    merged.partial = !hasComplete;
    this.classes.set(name, merged);
  }

  private rebuildMembers(): void {
    this.members.clear();
    for (const list of this.membersByFile.values()) {
      for (const member of list) {
        const bucket = this.members.get(member.name) ?? [];
        bucket.push(member);
        this.members.set(member.name, bucket);
      }
    }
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
  // 文件解析出错时类体可能被截断，成员表不可当作完整定义
  const partial = index.program.diagnostics.some((d) => d.severity === 'error');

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
      partial,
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
        paramCount: member.kind === 'method' ? (member.item?.params.length ?? undefined) : undefined,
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
