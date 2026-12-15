/**
 * 火山类表行号模型。
 *
 * 行号分配与官方类表一致：包、类、成员变量、常量、方法、参数各占一行，
 * 方法体内的每条语句（含注释）也各占一行；属性子行不占号。
 *
 * 编号统一由 volcanoGroups 生成，避免表格显示与行号换算出两套结果。
 */

import { WsvIndex } from './index';
import { buildVolTable } from './volcanoGroups';

export type VolcanoRowKind =
  | 'package'
  | 'class'
  | 'var'
  | 'const'
  | 'method'
  | 'param'
  | 'statement'
  | 'comment';

export interface VolcanoRow {
  /** 火山表格行号（1 起） */
  no: number;
  kind: string;
  /** 成员 / 参数 / 语句的显示名 */
  name: string;
  /** 语句原文 */
  text?: string;
  /** 对应源码行（0 基） */
  line: number;
}

export interface LineMapping {
  /** 火山表格行号 → 源码行（1 基，与编辑器一致） */
  volcanoToSource: Map<number, number>;
  /** 源码行（1 基）→ 火山表格行号 */
  sourceToVolcano: Map<number, number>;
  rows: VolcanoRow[];
}

/** 生成火山表格行序列（与官方类表编号一致） */
export function buildVolcanoRows(index: WsvIndex, text?: string): VolcanoRow[] {
  const table = buildVolTable(index, text);
  return table.flat.map((r) => ({
    no: r.no,
    kind: r.kind,
    name: r.name,
    text: r.kind === 'statement' ? r.name : undefined,
    line: r.line,
  }));
}

export function buildLineMapping(index: WsvIndex, text?: string): LineMapping {
  const rows = buildVolcanoRows(index, text);
  const volcanoToSource = new Map<number, number>();
  const sourceToVolcano = new Map<number, number>();
  for (const row of rows) {
    const source = row.line + 1;
    volcanoToSource.set(row.no, source);
    if (!sourceToVolcano.has(source)) {
      sourceToVolcano.set(source, row.no);
    }
  }
  return { volcanoToSource, sourceToVolcano, rows };
}

/** 火山行号 → 源码行号（1 基） */
export function volcanoToSourceLine(mapping: LineMapping, volcanoLine: number): number | undefined {
  return mapping.volcanoToSource.get(volcanoLine);
}

/** 源码行号（1 基）→ 火山行号 */
export function sourceToVolcanoLine(mapping: LineMapping, sourceLine: number): number | undefined {
  return mapping.sourceToVolcano.get(sourceLine);
}