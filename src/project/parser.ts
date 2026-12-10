/**
 * 火山工程文件（.vprj / .vsln / .vgrp）解析。
 *
 * 语法为「键值 + 花括号块」的混合结构：
 *
 *   doc_format_version = 1
 *   project_identifier = "wutao.vproject.pc.win.1"
 *   root_filter
 *   {
 *       files
 *       {
 *           file1.file_name = "src\\main.wsv"
 *           num_files = 1
 *       }
 *   }
 *
 * 值可以是：裸文本、双引号字符串（支持 \\ 转义）、数值、逻辑值，或为空（标记式属性）。
 * 支持 `//` 行注释。
 */

export interface ProjRange {
  startLine: number;
  endLine: number;
  startChar: number;
  endChar: number;
}

export interface ProjNode {
  /** 键名或块名 */
  key: string;
  /** 键名所在范围 */
  keyRange: ProjRange;
  /** 标量值（块节点为 undefined） */
  value?: string;
  valueRange?: ProjRange;
  /** 块内的子节点 */
  children: ProjNode[];
  /** 是否为块节点 */
  isBlock: boolean;
}

export interface ProjDiagnostic {
  message: string;
  line: number;
  severity: 'error' | 'warning';
}

export interface ProjDocument {
  root: ProjNode;
  diagnostics: ProjDiagnostic[];
}

function decodeValue(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    return trimmed
      .slice(1, -1)
      .replace(/\\\\/g, '\\')
      .replace(/\\"/g, '"');
  }
  return trimmed;
}

/** 去掉行尾注释（不在引号内时） */
function stripComment(line: string): string {
  let quote = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === '\\') {
        i++;
        continue;
      }
      if (c === quote) {
        quote = '';
      }
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      continue;
    }
    if (c === '/' && line[i + 1] === '/') {
      return line.slice(0, i);
    }
  }
  return line;
}

export function parseProject(text: string): ProjDocument {
  const lines = text.split(/\r?\n/);
  const diagnostics: ProjDiagnostic[] = [];
  const root: ProjNode = {
    key: '',
    keyRange: { startLine: 0, endLine: 0, startChar: 0, endChar: 0 },
    children: [],
    isBlock: true,
  };
  const stack: ProjNode[] = [root];

  for (let lineNo = 0; lineNo < lines.length; lineNo++) {
    const raw = lines[lineNo];
    const code = stripComment(raw);
    const trimmed = code.trim();
    if (!trimmed) {
      continue;
    }

    // 块结束
    if (trimmed === '}') {
      if (stack.length <= 1) {
        diagnostics.push({ message: '多余的 "}"', line: lineNo, severity: 'error' });
      } else {
        const node = stack.pop()!;
        node.keyRange.endLine = lineNo;
      }
      continue;
    }
    if (trimmed === '{') {
      diagnostics.push({ message: '意外的 "{"', line: lineNo, severity: 'error' });
      continue;
    }

    const eq = findAssignment(code);
    const parent = stack[stack.length - 1];

    if (eq >= 0) {
      const key = code.slice(0, eq).trim();
      const valueRaw = code.slice(eq + 1).trim();
      const node: ProjNode = {
        key,
        keyRange: {
          startLine: lineNo,
          endLine: lineNo,
          startChar: code.indexOf(key),
          endChar: code.indexOf(key) + key.length,
        },
        value: decodeValue(valueRaw),
        valueRange: {
          startLine: lineNo,
          endLine: lineNo,
          startChar: eq + 1,
          endChar: code.length,
        },
        children: [],
        isBlock: false,
      };
      parent.children.push(node);
      continue;
    }

    // 块开始
    const key = trimmed;
    const node: ProjNode = {
      key,
      keyRange: {
        startLine: lineNo,
        endLine: lineNo,
        startChar: code.indexOf(key),
        endChar: code.indexOf(key) + key.length,
      },
      children: [],
      isBlock: true,
    };
    parent.children.push(node);

    // 下一行是否为 "{"
    let j = lineNo + 1;
    while (j < lines.length && !stripComment(lines[j]).trim()) {
      j++;
    }
    if (j < lines.length && stripComment(lines[j]).trim() === '{') {
      stack.push(node);
      lineNo = j;
    } else {
      // 没有块体，视作标记式属性
      node.isBlock = false;
      node.value = '';
    }
  }

  while (stack.length > 1) {
    const node = stack.pop()!;
    diagnostics.push({ message: `块 "${node.key}" 未闭合`, line: node.keyRange.startLine, severity: 'error' });
  }

  return { root, diagnostics };
}

/** 找到赋值号 "=" 的位置（忽略引号内的等号） */
function findAssignment(line: string): number {
  let quote = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === '\\') {
        i++;
        continue;
      }
      if (c === quote) {
        quote = '';
      }
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      continue;
    }
    if (c === '=') {
      return i;
    }
  }
  return -1;
}

/* ------------------------------------------------------------------ */
/* 便捷查询                                                            */
/* ------------------------------------------------------------------ */

/** 深度优先查找所有匹配的节点 */
export function findNodes(node: ProjNode, predicate: (n: ProjNode) => boolean, out: ProjNode[] = []): ProjNode[] {
  for (const child of node.children) {
    if (predicate(child)) {
      out.push(child);
    }
    findNodes(child, predicate, out);
  }
  return out;
}

/** 按路径查找，例如 getPath(root, 'root_filter', 'files') */
export function getPath(node: ProjNode, ...path: string[]): ProjNode | undefined {
  let cur: ProjNode | undefined = node;
  for (const segment of path) {
    cur = cur?.children.find((c) => c.key === segment);
    if (!cur) {
      return undefined;
    }
  }
  return cur;
}

/** 收集形如 file<N>.file_name 的值 */
export function collectIndexedValues(node: ProjNode, prefix: string, suffix: string): string[] {
  return findNodes(node, (n) => !n.isBlock && n.key.startsWith(prefix) && n.key.endsWith(suffix)).map(
    (n) => n.value ?? '',
  );
}
