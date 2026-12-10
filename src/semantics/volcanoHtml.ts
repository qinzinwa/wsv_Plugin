/**
 * 火山类表的 HTML 渲染（纯函数，不依赖 vscode，便于离线预览与单测）。
 */

import { VolBlock, VolCell, VolRow } from './volcanoGroups';
import { tokenizeStatement } from './statementTokens';

export function esc(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const TONE: Record<string, string> = {
  name: 'c-name',
  type: 'c-type',
  flag: 'c-flag',
  attr: 'c-attr',
  value: 'c-value',
  note: 'c-note',
  dim: 'c-dim',
};

const BLOCK_TITLE: Record<string, string> = {
  package: '包',
  class: '类',
  vars: '成员变量',
  consts: '常量',
  methods: '方法',
  params: '参数',
  locals: '局部变量',
};

const TOKEN_CLASS: Record<string, string> = {
  operator: 'tok-op',
  keyword: 'tok-kw',
  string: 'tok-str',
  number: 'tok-num',
  bool: 'tok-bool',
  comment: 'tok-cmt',
  type: 'tok-type',
  call: 'tok-call',
  plain: 'tok-plain',
};

function renderTokens(text: string): string {
  return tokenizeStatement(text)
    .map((t) => `<span class="${TOKEN_CLASS[t.kind] ?? ''}">${esc(t.text)}</span>`)
    .join('');
}

function cell(c: VolCell): string {
  return `<td class="${TONE[c.tone ?? 'dim'] ?? ''}">${esc(c.text)}</td>`;
}

function renderRow(row: VolRow, columns: number, line: number): string {
  const cells: string[] = ['<td class="gutter">' + esc(String(row.no ?? '')) + '</td>'];
  for (const c of row.cells) {
    cells.push(cell(c));
  }
  while (cells.length <= columns) {
    cells.push('<td></td>');
  }
  const attr = line >= 0 ? ` data-line="${line}"` : '';
  return `<tr${attr}>${cells.join('')}</tr>`;
}

export function renderVolcanoBlocks(blocks: VolBlock[]): string {
  return blocks.map(renderBlock).join('\n');
}

function renderBlock(block: VolBlock): string {
  if (block.kind === 'stmts') {
    const items = block.rows
      .map((r, i) => {
        const text = r.cells[0]?.text ?? '';
        const body = r.isComment
          ? `<span class="tok-cmt">${esc(text)}</span>`
          : renderTokens(text);
        const indent = (r.indent ?? 0) * 20;
        return `<div class="stmt"><span class="sno">${r.no}</span><span class="stext" data-line="${block.lines?.[i] ?? -1}" style="padding-left:${indent}px">${body}</span></div>`;
      })
      .join('');
    return `<div class="block stmts"><div class="bhead">语句</div>${items}</div>`;
  }

  const head = '<th class="gutter"></th>' + block.columns.map((c) => `<th>${esc(c)}</th>`).join('');
  const body = block.rows
    .map((r, i) => renderRow(r, block.columns.length, block.lines?.[i] ?? -1))
    .join('');
  return [
    '<div class="block">',
    `  <div class="bhead">${esc(BLOCK_TITLE[block.kind] ?? block.kind)}</div>`,
    '  <div class="bwrap">',
    '    <table class="grid">',
    `      <thead><tr>${head}</tr></thead>`,
    `      <tbody>${body}</tbody>`,
    '    </table>',
    '  </div>',
    '</div>',
  ].join('\n');
}
export const VOLCANO_TABLE_CSS = [
  ':root {',
  '  --bg: var(--vscode-editor-background);',
  '  --fg: var(--vscode-foreground);',
  '  --dim: var(--vscode-descriptionForeground);',
  '  --line: var(--vscode-panel-border);',
  '  --accent: var(--vscode-textLink-foreground);',
  '  --ok: var(--vscode-charts-green, #4ec9b0);',
  '  --code: var(--vscode-editor-font-family);',
  '}',
  'body {',
  '  font-family: var(--vscode-font-family);',
  '  font-size: var(--vscode-font-size);',
  '  color: var(--fg);',
  '  background: var(--bg);',
  '  margin: 0;',
  '  padding: 16px 20px 48px;',
  '}',
  '.head { display: flex; align-items: baseline; gap: 12px; margin-bottom: 4px; }',
  '.head h1 { font-size: 1.15em; margin: 0; font-weight: 600; }',
  '.head .meta { color: var(--dim); font-size: .9em; }',
  '.tip { color: var(--dim); font-size: .85em; margin-bottom: 18px; }',
  '.block { margin-bottom: 18px; }',
  '.bhead { font-size: .8em; color: var(--dim); font-weight: 600; margin-bottom: 4px; letter-spacing: .04em; }',
  '.bwrap { display: flex; align-items: flex-start; gap: 10px; }',
  '.grid th.gutter, .grid td.gutter { border: none; width: 30px; min-width: 30px; padding: 3px 12px 3px 0; text-align: right; color: var(--dim); font-variant-numeric: tabular-nums; font-weight: 400; }',
  'table.grid { border-collapse: collapse; font-size: .92em; }',
  'table.grid th { text-align: left; font-weight: 600; font-size: .92em; color: var(--fg); border: 1px solid var(--line); padding: 3px 10px; background: color-mix(in srgb, var(--line) 22%, transparent); }',
  'table.grid td { border: 1px solid var(--line); padding: 3px 10px; vertical-align: top; }',
  '.c-name { color: var(--accent); }',
  '.c-type { color: var(--ok); }',
  '.c-flag { color: var(--accent); text-align: center; }',
  '.c-attr { color: var(--dim); }',
  '.c-value { color: var(--fg); font-family: var(--code); }',
  '.c-note { color: var(--ok); }',
  '.c-dim { color: var(--dim); }',
  '.stmts { padding-left: 2px; }',
  '.stmt { display: flex; gap: 10px; align-items: baseline; }',
  '.sno { width: 34px; flex: 0 0 34px; text-align: right; color: var(--dim); font-variant-numeric: tabular-nums; }',
  '.stext { font-family: var(--code); white-space: pre-wrap; }',
  '.tok-op { color: var(--vscode-textLink-foreground, #4b8fd6); font-weight: 600; }',
  '.tok-kw { color: var(--vscode-textLink-foreground, #4b8fd6); }',
  '.tok-bool { color: var(--vscode-textLink-foreground, #4b8fd6); }',
  '.tok-call { color: var(--vscode-textLink-foreground, #4b8fd6); }',
  '.tok-type { color: color-mix(in srgb, var(--vscode-textLink-foreground, #4b8fd6) 72%, var(--fg)); }',
  '.tok-str { color: var(--vscode-textPreformat-foreground, #b5651d); }',
  '.tok-num { color: var(--vscode-textPreformat-foreground, #b5651d); }',
  '.tok-cmt { color: var(--dim); font-style: italic; }',
].join('\n');
/** 生成完整的类表页面 HTML */
export function buildVolcanoTableHtml(blocks: VolBlock[], file: string, total: number): string {
  const body = renderVolcanoBlocks(blocks);
  return [
    '<!DOCTYPE html>',
    '<html lang="zh-CN">',
    '<head>',
    '<meta charset="UTF-8" />',
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\';" />',
    '<title>火山类表</title>',
    '<style>',
    VOLCANO_TABLE_CSS,
    '</style>',
    '</head>',
    '<body>',
    '  <div class="head">',
    '    <h1>火山类表</h1>',
    `    <span class="meta">${esc(file)} · ${total} 行</span>`,
    '  </div>',
    '  <div class="tip">左侧数字是火山 IDE 类表行号；表格结构与官方一致（包表 / 类表 / 成员变量表 / 常量表 / 方法表 / 参数表 / 语句）。</div>',
    `  ${body}`,
    '<script>',
    '  const vscode = acquireVsCodeApi();',
    '  document.addEventListener(\'click\', (e) => {',
    '    const el = e.target.closest(\'[data-line]\');',
    '    if (!el) return;',
    '    const line = Number(el.dataset.line);',
    '    if (line < 0) return;',
    '    vscode.postMessage({ type: \'reveal\', line });',
    '  });',
    '</script>',
    '</body>',
    '</html>',
  ].join('\n');
}