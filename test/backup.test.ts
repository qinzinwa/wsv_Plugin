import { describe, expect, it } from 'vitest';
import { buildIndex } from '../src/semantics/index';
import { extractTypeInfo, TypeIndex } from '../src/semantics/types';
import { checkCallArity } from '../src/semantics/checks';
import { isBackupFile } from '../src/semantics/index';

const CUR = [
  '<火山程序 类型 = "通常" 版本 = 1 />',
  '',
  '类 提示窗口类',
  '{',
  '    方法 显示成功 <公开 类型 = 整数>',
  '    参数 来源 <类型 = 整数>',
  '    参数 内容 <类型 = 文本型>',
  '    参数 种类 <类型 = 整数>',
  '    {',
  '        返回 (0)',
  '    }',
  '}',
  '',
  '类 调用方',
  '{',
  '    变量 提示窗口 <类型 = 提示窗口类>',
  '',
  '    方法 跑 <公开 类型 = 整数>',
  '    {',
  '        提示窗口.显示成功 (1, 2, 3)',
  '        返回 (0)',
  '    }',
  '}',
  '',
].join('\n');

// 旧版本备份：同名方法只有两个参数
const BACKUP = CUR.replace('    参数 种类 <类型 = 整数>\n', '');

describe('火山 IDE 的历史备份', () => {
  it('备份文件不参与索引', () => {
    expect(isBackupFile('D:/x/main_13.~vbak.wsv')).toBe(true);
    expect(isBackupFile('D:/x/main.wsv')).toBe(false);
    expect(isBackupFile('D:/x/app.wsv')).toBe(false);
  });

  it('备份里的旧方法不会把当前定义的参数个数改掉', () => {
    const types = new TypeIndex();
    for (const c of extractTypeInfo(buildIndex(CUR), 'cur.wsv').classes) {
      types.addClass(c);
    }
    for (const c of extractTypeInfo(buildIndex(BACKUP), 'bak.wsv').classes) {
      types.addClass(c);
    }
    const diags = checkCallArity(buildIndex(CUR), types);
    expect(diags.map((d) => d.message)).toEqual([]);
  });

  it('只有当前文件时同样不报错', () => {
    const types = new TypeIndex();
    for (const c of extractTypeInfo(buildIndex(CUR), 'cur.wsv').classes) {
      types.addClass(c);
    }
    expect(checkCallArity(buildIndex(CUR), types)).toEqual([]);
  });
});
