/**
 * 结构化视图：现代化卡片式布局，还原并超越火山 IDE 的结构表。
 *
 * 每个类一张卡片，内含：
 *   - 类属性（chips）
 *   - 控件（识别窗口 / 按钮等界面控件，解析 @视窗.布局）
 *   - 成员变量表
 *   - 方法表（含参数表）
 *   - 语句树（按类型着色，可点击跳转）
 */

import * as vscode from 'vscode';
import { getIndex } from '../parser/cache';
import { StructureClass, StructureMethod, buildStructure } from '../semantics/structure';
import { ControlInfo, buildControls } from '../semantics/controls';
import { ParsedStatement, parseStatement } from '../semantics/statements';
import type { WsvItem } from '../parser/ast';

interface StmtNode {
  parsed: ParsedStatement;
  children: StmtNode[];
}

function esc(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\r?\n/g, '<br/>');
}

function check(value: boolean): string {
  return value ? '✔' : '';
}

/** 构建语句树 */
function buildStatementTree(items: WsvItem[]): StmtNode[] {
  const nodes: StmtNode[] = [];
  for (const item of items) {
    if (item.kind === 'statement' && item.content) {
      nodes.push({
        parsed: parseStatement(item.content, item.range.start.line),
        children: buildStatementTree(item.children),
      });
    } else if (item.kind !== 'comment') {
      nodes.push(...buildStatementTree(item.children));
    }
  }
  return nodes;
}

const KIND_META: Record<string, { label: string; cls: string }> = {
  embed: { label: '嵌入', cls: 'k-embed' },
  call: { label: '调用', cls: 'k-call' },
  assign: { label: '赋值', cls: 'k-assign' },
  return: { label: '返回', cls: 'k-return' },
  condition: { label: '条件', cls: 'k-cond' },
  loop: { label: '循环', cls: 'k-loop' },
  block: { label: '块', cls: 'k-block' },
  other: { label: '语句', cls: 'k-other' },
};

function renderStatementTree(nodes: StmtNode[], depth = 0): string {
  if (!nodes.length) {
    return '';
  }
  return `<ul class="stmts">${nodes
    .map((n) => {
      const meta = KIND_META[n.parsed.kind] ?? KIND_META.other;
      const detail = n.parsed.member
        ? `<span class="target">${n.parsed.receiver ? `${esc(n.parsed.receiver)}.` : ''}${esc(n.parsed.member)}${
            n.parsed.args ? ` (${n.parsed.args.map(esc).join(', ')})` : ''
          }</span>`
        : n.parsed.condition
          ? `<span class="target">${esc(n.parsed.condition)}</span>`
          : n.parsed.right
            ? `<span class="target">${esc(n.parsed.right)}</span>`
            : '';
      return `<li>
        <div class="stmt">
          <span class="badge ${meta.cls}">${meta.label}</span>
          <span class="ln">L${n.parsed.line + 1}</span>
          <span class="txt">${esc(n.parsed.raw)}</span>
          ${detail}
        </div>
        ${renderStatementTree(n.children, depth + 1)}
      </li>`;
    })
    .join('')}</ul>`;
}

function renderAttrs(attrs: { name: string; value: string }[]): string {
  if (!attrs.length) {
    return '';
  }
  return `<div class="attrs">${attrs
    .map((a) => `<span class="attr"><i>${esc(a.name)}</i><b>${esc(a.value)}</b></span>`)
    .join('')}</div>`;
}

function renderControls(controls: ControlInfo[]): string {
  if (!controls.length) {
    return '';
  }
  return `
    <h3>控件 <em>${controls.length}</em></h3>
    <div class="controls">
      ${controls
        .map(
          (c) => `
        <div class="ctrl">
          <div class="ctrl-head">
            <b class="link" data-line="${c.line}">${esc(c.name)}</b>
            <span class="chip type">${esc(c.type)}</span>
            ${c.title ? `<span class="chip">${esc(c.title)}</span>` : ''}
            ${c.mark ? `<span class="chip mark">${esc(c.mark)}</span>` : ''}
          </div>
          ${
            c.layout.length
              ? `<div class="layout">${c.layout
                  .map((l) => `<span class="lk">${esc(l.key)}</span><span class="lv">${esc(l.value)}</span>`)
                  .join('')}</div>`
              : ''
          }
          ${c.comment ? `<div class="comment">${esc(c.comment)}</div>` : ''}
        </div>`,
        )
        .join('')}
    </div>`;
}

function renderMethodTable(methods: StructureMethod[]): string {
  if (!methods.length) {
    return '';
  }
  const rows = methods
    .map((m) => {
      const extra: string[] = [];
      if (m.returnType) {
        extra.push(
          `<tr class="sub"><td colspan="3"></td><td class="k">返回值类型</td><td class="v">${esc(m.returnType)}</td><td class="n"></td></tr>`,
        );
      }
      if (m.returnComment) {
        extra.push(
          `<tr class="sub"><td colspan="3"></td><td class="k">返回值备注</td><td class="v">${esc(m.returnComment)}</td><td class="n"></td></tr>`,
        );
      }
      const paramRows = m.params
        .map(
          (p) =>
            `<tr class="sub"><td colspan="3"></td><td class="k">参数 ${esc(p.name)}</td><td class="v">${esc(p.type)}</td><td class="n">${esc(p.comment)}</td></tr>`,
        )
        .join('');
      return `
        <tr>
          <td class="link" data-line="${m.line}">${esc(m.name)}</td>
          <td class="v">${esc(m.returnType)}</td>
          <td class="flags">${check(m.isPublic)}${m.isStatic ? ' <span class="mini">静态</span>' : ''}</td>
          <td class="cat">${esc(m.category)}</td>
          <td class="k">${esc(m.attrs.map((a) => a.name).join('、'))}</td>
          <td class="v">${esc(m.attrs.map((a) => a.value).join('、'))}</td>
          <td class="n">${esc(m.comment)}</td>
        </tr>
        ${extra.join('')}
        ${paramRows}`;
    })
    .join('');

  return `
    <h3>方法 <em>${methods.length}</em></h3>
    <table class="grid">
      <thead><tr><th>方法名</th><th>返回类型</th><th>公开 / 静态</th><th>类别</th><th>属性名</th><th>属性值</th><th>备注</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function renderVariableTable(cls: StructureClass): string {
  if (!cls.variables.length) {
    return '';
  }
  const rows = cls.variables
    .map((m) => {
      const rows2 = m.attrs
        .map(
          (a) =>
            `<tr class="sub"><td colspan="5"></td><td class="k">${esc(a.name)}</td><td class="v">${esc(a.value)}</td><td class="n"></td></tr>`,
        )
        .join('');
      return `
        <tr>
          <td class="link" data-line="${m.line}">${esc(m.name)}</td>
          <td class="v">${esc(m.type)}</td>
          <td class="flags">${check(m.isPublic)}${m.isStatic ? ' <span class="mini">静态</span>' : ''}${m.isRef ? ' <span class="mini">参考</span>' : ''}</td>
          <td class="v">${esc(m.initialValue)}</td>
          <td class="k">${esc(m.attrs.map((a) => a.name).join('、'))}</td>
          <td class="v">${esc(m.attrs.map((a) => a.value).join('、'))}</td>
          <td class="n">${esc(m.comment)}</td>
        </tr>
        ${rows2}`;
    })
    .join('');

  return `
    <h3>成员变量 <em>${cls.variables.length}</em></h3>
    <table class="grid">
      <thead><tr><th>成员变量名</th><th>类型</th><th>公开 / 静态 / 参考</th><th>初始值</th><th>属性名</th><th>属性值</th><th>备注</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function renderConstantTable(cls: StructureClass): string {
  if (!cls.constants.length) {
    return '';
  }
  const rows = cls.constants
    .map((m) => {
      const rows2 = m.attrs
        .map(
          (a) =>
            `<tr class="sub"><td colspan="4"></td><td class="k">${esc(a.name)}</td><td class="v">${esc(a.value)}</td><td class="n"></td></tr>`,
        )
        .join('');
      return `
        <tr>
          <td class="link" data-line="${m.line}">${esc(m.name)}</td>
          <td class="v">${esc(m.type)}</td>
          <td class="v">${esc(m.initialValue)}</td>
          <td class="flags">${check(m.isPublic)}</td>
          <td class="k">${esc(m.attrs.map((a) => a.name).join('、'))}</td>
          <td class="v">${esc(m.attrs.map((a) => a.value).join('、'))}</td>
          <td class="n">${esc(m.comment)}</td>
        </tr>
        ${rows2}`;
    })
    .join('');

  return `
    <h3>常量 <em>${cls.constants.length}</em></h3>
    <table class="grid">
      <thead><tr><th>常量名</th><th>类型</th><th>初始值</th><th>公开</th><th>属性名</th><th>属性值</th><th>备注</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function renderClass(cls: StructureClass, controls: ControlInfo[]): string {
  const classControls = controls.filter((c) => c.className === cls.name);
  return `
    <section class="card">
      <div class="card-head">
        <span class="cls-name link" data-line="${cls.line}">${esc(cls.name)}</span>
        ${cls.baseClass ? `<span class="chip base">基础类 · ${esc(cls.baseClass)}</span>` : ''}
        ${cls.isPublic ? '<span class="chip pub">公开</span>' : ''}
      </div>
      ${cls.comment ? `<p class="comment">${esc(cls.comment)}</p>` : ''}
      ${renderAttrs(cls.attrs)}
      ${renderControls(classControls)}
      ${renderVariableTable(cls)}
      ${renderConstantTable(cls)}
      ${renderMethodTable(cls.methods)}
    </section>`;
}

export class WsvStructurePanel {
  static show(document: vscode.TextDocument): void {
    const index = getIndex(document.uri.toString(), document.getText());
    const classes = buildStructure(index);
    const controls = buildControls(index);
    const statements = buildStatementTree(index.program.items);
    const pkg = index.program.package;

    const memberCount = classes.reduce((n, c) => n + c.variables.length, 0);
    const methodCount = classes.reduce((n, c) => n + c.methods.length, 0);
    const stmtCount = countStatements(statements);

    const panel = vscode.window.createWebviewPanel(
      'wsv.structure',
      `结构预览: ${document.uri.fsPath.split(/[\\/]/).pop() ?? ''}`,
      vscode.ViewColumn.Active,
      { enableScripts: true, retainContextWhenHidden: true },
    );

    panel.webview.html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';" />
<title>WSV 结构</title>
<style>
  :root {
    --bg: var(--vscode-editor-background);
    --fg: var(--vscode-foreground);
    --dim: var(--vscode-descriptionForeground);
    --line: var(--vscode-panel-border);
    --accent: var(--vscode-textLink-foreground);
    --card: var(--vscode-editorWidget-background);
    --ok: var(--vscode-charts-green, #4ec9b0);
    --warn: var(--vscode-charts-yellow, #dcdcaa);
    --err: var(--vscode-charts-red, #f48771);
    --code: var(--vscode-editor-font-family);
  }
  body {
    font-family: var(--vscode-font-family);
    font-size: var(--vscode-font-size);
    color: var(--fg);
    background: var(--bg);
    padding: 20px 24px 60px;
    margin: 0;
    line-height: 1.5;
  }
  .head { display: flex; align-items: baseline; gap: 18px; flex-wrap: wrap; margin-bottom: 20px; }
  .head h1 { font-size: 1.25em; margin: 0; font-weight: 600; letter-spacing: .2px; }
  .head .pkg { color: var(--dim); font-family: var(--code); }
  .stats { display: flex; gap: 14px; margin-left: auto; }
  .stat { color: var(--dim); font-size: .9em; }
  .stat b { color: var(--fg); font-size: 1.15em; margin-right: 3px; font-weight: 600; }
  .card {
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--card);
    padding: 16px 18px 18px;
    margin: 0 0 18px;
  }
  .card-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .cls-name { font-size: 1.08em; font-weight: 600; color: var(--accent); }
  .chip {
    display: inline-block; padding: 1px 8px; border-radius: 999px;
    border: 1px solid var(--line); color: var(--dim); font-size: .82em; white-space: nowrap;
  }
  .chip.base { color: var(--ok); border-color: color-mix(in srgb, var(--ok) 40%, transparent); }
  .chip.pub { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 40%, transparent); }
  .chip.type { color: var(--fg); }
  .chip.mark { color: var(--warn); border-color: color-mix(in srgb, var(--warn) 40%, transparent); }
  .comment { color: var(--dim); margin: 8px 0 0; }
  h3 { font-size: .95em; margin: 18px 0 8px; font-weight: 600; color: var(--fg); }
  h3 em { color: var(--dim); font-style: normal; font-size: .85em; margin-left: 4px; }
  .attrs { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
  .attr { display: inline-flex; align-items: baseline; gap: 6px; border: 1px solid var(--line); border-radius: 6px; padding: 2px 8px; font-size: .85em; }
  .attr i { color: var(--dim); font-style: normal; }
  .attr b { font-weight: 500; font-family: var(--code); }
  .controls { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px; }
  .ctrl { border: 1px solid var(--line); border-radius: 8px; padding: 10px 12px; }
  .ctrl-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .ctrl-head b { color: var(--accent); }
  .layout { display: grid; grid-template-columns: max-content 1fr; gap: 2px 10px; margin-top: 8px; font-family: var(--code); font-size: .85em; }
  .lk { color: var(--dim); }
  .lv { color: var(--fg); }
  table.grid { border-collapse: collapse; width: 100%; margin-top: 4px; }
  table.grid th {
    text-align: left; font-weight: 600; font-size: .8em; letter-spacing: .04em;
    color: var(--dim); border-bottom: 1px solid var(--line); padding: 5px 8px; text-transform: uppercase;
  }
  table.grid td { padding: 5px 8px; border-bottom: 1px solid color-mix(in srgb, var(--line) 55%, transparent); vertical-align: top; }
  /* 属性值可能是很长的布局串，不换行会把整张表撑爆 */
  table.grid td, table.grid th { overflow-wrap: anywhere; word-break: break-word; max-width: 420px; }
  table.grid tr:hover td { background: color-mix(in srgb, var(--accent) 7%, transparent); }
  table.grid tr.sub td { color: var(--dim); font-size: .92em; }
  td.k { color: var(--dim); }
  td.v { font-family: var(--code); }
  td.n { color: var(--dim); }
  td.flags { white-space: nowrap; }
  td.cat { color: var(--warn); white-space: nowrap; }
  .mini { color: var(--dim); font-size: .85em; margin-left: 4px; }
  ul.stmts { list-style: none; margin: 0; padding: 0; }
  ul.stmts ul { list-style: none; margin: 0; padding-left: 18px; border-left: 1px dashed var(--line); }
  .stmt { display: flex; align-items: baseline; gap: 8px; padding: 2px 0; flex-wrap: wrap; }
  .badge { font-size: .72em; padding: 0 6px; border-radius: 4px; border: 1px solid var(--line); color: var(--dim); }
  .k-call { color: var(--accent); }
  .k-assign { color: var(--ok); }
  .k-return { color: var(--warn); }
  .k-cond { color: var(--chcharts-purple, #c586c0); }
  .k-embed { color: var(--err); }
  .ln { color: var(--dim); font-family: var(--code); font-size: .85em; }
  .txt { font-family: var(--code); }
  .target { color: var(--accent); font-family: var(--code); font-size: .9em; }
  .link { cursor: pointer; }
  .link:hover { text-decoration: underline; }
  .empty { color: var(--dim); }
</style>
</head>
<body>
  <div class="head">
    <h1>${esc(pkg?.name ?? '（无包）')}</h1>
    <span class="pkg">${esc(document.uri.fsPath.split(/[\\/]/).pop() ?? '')}</span>
    <div class="stats">
      <span class="stat"><b>${classes.length}</b>类</span>
      <span class="stat"><b>${memberCount}</b>成员</span>
      <span class="stat"><b>${methodCount}</b>方法</span>
      <span class="stat"><b>${controls.length}</b>控件</span>
      <span class="stat"><b>${stmtCount}</b>语句</span>
    </div>
  </div>
  ${classes.length ? classes.map((c) => renderClass(c, controls)).join('') : '<div class="empty">未找到类定义</div>'}
  <h3>语句 <em>${stmtCount}</em></h3>
  ${renderStatementTree(statements)}
  <script>
    const vscode = acquireVsCodeApi();
    for (const cell of document.querySelectorAll('.link[data-line]')) {
      cell.addEventListener('click', () => {
        vscode.postMessage({ type: 'reveal', line: Number(cell.dataset.line) });
      });
    }
  </script>
</body>
</html>`;

    panel.webview.onDidReceiveMessage((msg: { type?: string; line?: number }) => {
      if (msg?.type === 'reveal' && typeof msg.line === 'number') {
        const pos = new vscode.Position(msg.line, 0);
        const editor = vscode.window.activeTextEditor;
        if (editor && editor.document.uri.toString() === document.uri.toString()) {
          editor.selection = new vscode.Selection(pos, pos);
          editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
        }
      }
    });
  }
}

function countStatements(nodes: StmtNode[]): number {
  return nodes.reduce((n, node) => n + 1 + countStatements(node.children), 0);
}
