/**
 * 结构化表格的数据模型（不依赖 vscode，便于单测）。
 *
 * 还原火山 IDE 的「类属性表」「成员变量表」「方法表」。
 */

import { WsvIndex, WsvSymbol, attrValue } from './index';

export interface StructureAttr {
  name: string;
  value: string;
}

export interface StructureParam {
  name: string;
  type: string;
  comment: string;
  line: number;
}

export interface StructureMember {
  name: string;
  type: string;
  isPublic: boolean;
  isStatic: boolean;
  isRef: boolean;
  initialValue: string;
  attrs: StructureAttr[];
  comment: string;
  line: number;
  kind: string;
}

export interface StructureMethod {
  name: string;
  /** 返回值类型（方法的「类型」属性） */
  returnType: string;
  /** 返回值备注（「返回值注释」属性） */
  returnComment: string;
  /** 类别：普通 / 接收事件 / 属性读 / 属性写 / 定义事件 */
  category: string;
  isPublic: boolean;
  isStatic: boolean;
  attrs: StructureAttr[];
  comment: string;
  line: number;
  params: StructureParam[];
}

export interface StructureClass {
  name: string;
  baseClass: string;
  isPublic: boolean;
  attrs: StructureAttr[];
  comment: string;
  line: number;
  /** 变量 */
  variables: StructureMember[];
  /** 常量 */
  constants: StructureMember[];
  /** 方法 */
  methods: StructureMethod[];
}

/** 已在独立列中展示、不再重复出现在属性名列表中的属性 */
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
]);

function hasAttr(symbol: WsvSymbol, ...names: string[]): boolean {
  const attrs = symbol.item?.attrs?.attributes ?? [];
  return attrs.some((a) => names.includes(a.name));
}

/** 方法类别：接收事件 / 属性读 / 属性写 / 定义事件 / 普通 */
export function methodCategory(symbol: WsvSymbol): string {
  const attrs = symbol.item?.attrs?.attributes ?? [];
  const names = attrs.map((a) => a.name);
  if (names.includes('接收事件') || names.includes('receiver')) {
    return '接收事件';
  }
  if (names.includes('属性读') || names.includes('getter')) {
    return '属性读';
  }
  if (names.includes('属性写') || names.includes('setter')) {
    return '属性写';
  }
  if (names.includes('定义事件') || names.includes('event')) {
    return '定义事件';
  }
  return '普通';
}

function collectAttrs(symbol: WsvSymbol): StructureAttr[] {
  const attrs = symbol.item?.attrs?.attributes ?? [];
  return attrs
    .filter((a) => !DEDICATED.has(a.name))
    .map((a) => ({
      name: a.name,
      value: a.value ? (a.value.decoded !== undefined ? String(a.value.decoded) : a.value.text) : '真',
    }));
}

export function buildStructure(index: WsvIndex): StructureClass[] {
  const classes: StructureClass[] = [];
  for (const sym of index.fileSymbol.children) {
    if (sym.kind !== 'class') {
      continue;
    }
    const variables: StructureMember[] = [];
    const constants: StructureMember[] = [];
    const methods: StructureMethod[] = [];

    for (const member of sym.children) {
      if (member.kind === 'param' || member.kind === 'package') {
        continue;
      }
      if (member.kind === 'method') {
        methods.push({
          name: member.name,
          returnType: member.detail ?? '',
          returnComment: attrValue(member.item!, '返回值注释') ?? attrValue(member.item!, 'res_explain') ?? '',
          category: methodCategory(member),
          isPublic: hasAttr(member, '公开', 'public'),
          isStatic: hasAttr(member, '静态', 'static'),
          attrs: collectAttrs(member),
          comment: member.comment ?? '',
          line: member.nameRange.start.line,
          params: (member.item?.params ?? []).map((p) => ({
            name: p.name ?? '',
            type: attrValue(p, '类型') ?? attrValue(p, 'type') ?? '',
            comment: attrValue(p, '注释') ?? '',
            line: p.nameRange?.start.line ?? 0,
          })),
        });
        continue;
      }
      const entry: StructureMember = {
        name: member.name,
        type: member.detail ?? '',
        isPublic: hasAttr(member, '公开', 'public'),
        isStatic: hasAttr(member, '静态', 'static'),
        isRef: hasAttr(member, '参考', 'ref'),
        initialValue: member.item ? (attrValue(member.item, '值') ?? attrValue(member.item, 'value') ?? '') : '',
        attrs: collectAttrs(member),
        comment: member.comment ?? '',
        line: member.nameRange.start.line,
        kind: member.kind,
      };
      if (member.kind === 'const') {
        constants.push(entry);
      } else {
        variables.push(entry);
      }
    }

    classes.push({
      name: sym.name,
      baseClass: sym.item ? (attrValue(sym.item, '基础类') ?? attrValue(sym.item, 'base_class') ?? '') : '',
      isPublic: hasAttr(sym, '公开', 'public'),
      attrs: collectAttrs(sym),
      comment: sym.comment ?? '',
      line: sym.nameRange.start.line,
      variables,
      constants,
      methods,
    });
  }
  return classes;
}
