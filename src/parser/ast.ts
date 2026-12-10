/**
 * 火山 WSV 文本格式的 AST 定义。
 *
 * 参考: 火山平台 ".wsv" 文本格式源程序规范（类型 = "通常" / 版本 = 1）
 */

export interface Pos {
  /** 0 基行号 */
  line: number;
  /** 0 基列号 */
  character: number;
}

export interface Rng {
  start: Pos;
  end: Pos;
}

export type AttrValueKind =
  | 'string'
  | 'char'
  | 'number'
  | 'boolean'
  | 'name'
  | 'reference'
  | 'array'
  | 'raw';

export interface AttrValue {
  kind: AttrValueKind;
  /** 原始文本（不含引号） */
  text: string;
  /** 解码后的值：字符串为转义还原后的文本 */
  decoded?: string | number | boolean;
  /** 数组元素 */
  elements?: AttrValue[];
  range: Rng;
}

export interface Attribute {
  /** 属性名（已解引号） */
  name: string;
  nameRange: Rng;
  value?: AttrValue;
  valueRange?: Rng;
}

export interface AttrTable {
  attributes: Attribute[];
  /** 整个属性表（含尖括号） */
  range: Rng;
}

export type MemberKind = 'package' | 'class' | 'method' | 'param' | 'const' | 'var';

export const MEMBER_KEYWORDS: Record<string, MemberKind> = {
  包: 'package',
  package: 'package',
  类: 'class',
  class: 'class',
  方法: 'method',
  method: 'method',
  参数: 'param',
  param: 'param',
  常量: 'const',
  const: 'const',
  变量: 'var',
  var: 'var',
};

export interface WsvItem {
  /** 成员种类；语句与注释用 'statement' / 'comment' */
  kind: MemberKind | 'statement' | 'comment';
  /** 原始关键字文本（中文或英文） */
  keyword?: string;
  /** 成员名 */
  name?: string;
  nameRange?: Rng;
  /** 属性表 */
  attrs?: AttrTable;
  /** 语句内容 / 注释内容 */
  content?: string;
  contentRange?: Rng;
  /** 方法参数表 */
  params: WsvItem[];
  /** 代码块内容（方法体 / 类体 / 语句子块） */
  children: WsvItem[];
  /** 代码块花括号范围 */
  blockRange?: Rng;
  /** 整个成员范围 */
  range: Rng;
}

export interface WsvHeader {
  /** 文档类型，如 "通常" */
  type?: string;
  /** 文档版本号，如 "1" */
  version?: string;
  attrs: AttrTable;
  range: Rng;
}

export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export interface WsvDiagnostic {
  message: string;
  range: Rng;
  severity: DiagnosticSeverity;
  code?: string;
}

export interface WsvProgram {
  header?: WsvHeader;
  package?: WsvItem;
  /** 顶层成员（类 / 剪切数据中的方法、参数、常量、变量） */
  items: WsvItem[];
  diagnostics: WsvDiagnostic[];
}
