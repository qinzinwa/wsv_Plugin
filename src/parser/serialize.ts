/**
 * WSV → JSON 的序列化（供 AI / 外部工具消费）。
 */

import { WsvItem, WsvProgram } from '../parser/ast';
import { attrComment, attrValue } from '../semantics/index';
import { parseStatement } from '../semantics/statements';

export interface JsonAttr {
  name: string;
  value?: string;
  kind?: string;
}

export interface JsonItem {
  kind: string;
  name?: string;
  type?: string;
  comment?: string;
  attrs?: JsonAttr[];
  content?: string;
  /** 语句解析结果 */
  statement?: {
    type: string;
    receiver?: string;
    member?: string;
    args?: string[];
    operator?: string;
    left?: string;
    right?: string;
    condition?: string;
  };
  params?: JsonItem[];
  children?: JsonItem[];
  line: number;
  endLine: number;
}

function itemToJson(item: WsvItem): JsonItem {
  const json: JsonItem = {
    kind: item.kind,
    name: item.name,
    type: attrValue(item, '类型') ?? attrValue(item, 'type') ?? attrValue(item, '基础类'),
    comment: attrComment(item),
    content: item.content,
    line: item.range.start.line,
    endLine: item.range.end.line,
  };
  if (item.attrs && item.attrs.attributes.length) {
    json.attrs = item.attrs.attributes.map((a) => ({
      name: a.name,
      value: a.value?.decoded !== undefined ? String(a.value.decoded) : a.value?.text,
      kind: a.value?.kind,
    }));
  }
  if (item.kind === 'statement' && item.content) {
    const parsed = parseStatement(item.content, item.range.start.line);
    json.statement = {
      type: parsed.kind,
      receiver: parsed.receiver,
      member: parsed.member,
      args: parsed.args,
      operator: parsed.operator,
      left: parsed.left,
      right: parsed.right,
      condition: parsed.condition,
    };
  }
  if (item.params.length) {
    json.params = item.params.map(itemToJson);
  }
  if (item.children.length) {
    json.children = item.children.map(itemToJson);
  }
  return json;
}

export function programToJson(program: WsvProgram): object {
  return {
    format: 'wsv-ast',
    version: 1,
    type: program.header?.type,
    docVersion: program.header?.version,
    package: program.package ? itemToJson(program.package) : undefined,
    items: program.items.map(itemToJson),
    diagnostics: program.diagnostics.map((d) => ({
      message: d.message,
      severity: d.severity,
      code: d.code,
      line: d.range.start.line,
      character: d.range.start.character,
    })),
  };
}
