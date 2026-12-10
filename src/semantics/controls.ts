/**
 * 控件解析：识别界面控件成员，并解析其布局属性。
 *
 * 控件的判定依据：
 *   - 成员类型属于常见界面基类（窗口 / 按钮 / 编辑框 …）
 *   - 或成员带有 "@视窗.布局" 属性
 */

import { WsvIndex, WsvSymbol, attrValue } from './index';

/** 常见界面控件类型关键字 */
const CONTROL_TYPE_KEYWORDS = [
  '窗口',
  '按钮',
  '编辑框',
  '文本框',
  '静态文本',
  '标签',
  '组合框',
  '列表框',
  '列表视图',
  '表格',
  '树',
  '画板',
  '画布',
  '图片框',
  '图像',
  '分组框',
  '复选框',
  '单选',
  '进度条',
  '滑块',
  '滚动条',
  '工具栏',
  '菜单',
  '状态栏',
  '页控件',
  '选择夹',
  '日期',
  '颜色选择',
  '文件选择',
  '分隔条',
  '超链接',
  '富文本',
  '数字调节',
  '搜索框',
];

export interface LayoutEntry {
  key: string;
  value: string;
}

export interface ControlInfo {
  name: string;
  type: string;
  title: string;
  mark: string;
  /** 布局条目（id / pos / …） */
  layout: LayoutEntry[];
  comment: string;
  line: number;
  /** 所属类 */
  className: string;
}

/** 解析 "@视窗.布局" 之类的多行属性文本 */
export function parseLayout(text: string): LayoutEntry[] {
  if (!text) {
    return [];
  }
  const out: LayoutEntry[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }
    const eq = line.indexOf('=');
    if (eq < 0) {
      out.push({ key: line, value: '' });
      continue;
    }
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
      value = value.slice(1, -1);
    }
    out.push({ key, value });
  }
  return out;
}

export function isControlType(type: string): boolean {
  if (!type) {
    return false;
  }
  return CONTROL_TYPE_KEYWORDS.some((kw) => type.includes(kw));
}

function hasLayoutAttr(symbol: WsvSymbol): boolean {
  const attrs = symbol.item?.attrs?.attributes ?? [];
  return attrs.some((a) => a.name.includes('视窗.布局') || a.name.endsWith('.布局'));
}

export function buildControls(index: WsvIndex): ControlInfo[] {
  const out: ControlInfo[] = [];
  for (const cls of index.fileSymbol.children) {
    if (cls.kind !== 'class') {
      continue;
    }
    for (const member of cls.children) {
      if (member.kind !== 'var' && member.kind !== 'const') {
        continue;
      }
      const type = member.detail ?? '';
      if (!isControlType(type) && !hasLayoutAttr(member)) {
        continue;
      }
      const layoutText = member.item ? (attrValue(member.item, '@视窗.布局') ?? '') : '';
      out.push({
        name: member.name,
        type,
        title: member.item ? (attrValue(member.item, '标题') ?? '') : '',
        mark: member.item ? (attrValue(member.item, '标记') ?? '') : '',
        layout: parseLayout(layoutText),
        comment: member.comment ?? '',
        line: member.nameRange.start.line,
        className: cls.name,
      });
    }
  }
  return out;
}
