/**
 * WSV 新建文件模板（纯函数，不依赖 vscode，便于单测）。
 */

export function newFileTemplate(className: string, packageName = '火山.程序'): string {
  return `<火山程序 类型 = "通常" 版本 = 1 />

包 ${packageName}

类 ${className} <公开>
{
    方法 初始化 <公开 静态 类型 = 逻辑型>
    {
        返回 (真)
    }
}
`;
}

/** 从文件名推导一个合法的类名 */
export function classNameFromFile(fileName: string): string {
  const base = fileName.replace(/\.wsv$/i, '');
  const cleaned = base.replace(/[^\w一-龥]/g, '');
  return cleaned.length ? `${cleaned}类` : '新建类';
}
