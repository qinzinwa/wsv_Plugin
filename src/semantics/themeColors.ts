/**
 * 从 TextMate 主题里解析某个 scope 的颜色。
 *
 * 类表视图要和源码视图长得一样，就不能用自己写死的颜色，
 * 得按主题规则算出同样的前景色与字形。
 */

export interface ThemeTokenRule {
  scope: string | string[];
  settings?: { foreground?: string; fontStyle?: string };
}

export interface ThemeFile {
  name?: string;
  id?: string;
  include?: string;
  tokenColors?: ThemeTokenRule[];
  colors?: Record<string, string>;
}

/** 规则命中 scope 的特异性：完全相同最高，其次是前缀命中，0 表示不命中 */
export function ruleSpecificity(ruleScope: string, scope: string): number {
  const s = ruleScope.trim();
  if (!s) {
    return 0;
  }
  if (s === scope) {
    return 1000;
  }
  if (scope.startsWith(s + '.')) {
    return s.split('.').length;
  }
  return 0;
}

function scopeList(rule: ThemeTokenRule): string[] {
  const raw = Array.isArray(rule.scope) ? rule.scope : [rule.scope];
  return raw
    .flatMap((s) => String(s).split(','))
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * 主题里某个 scope 的前景色与字形。
 *
 * 按属性分别取值：颜色取特异性最高的规则，字形同理；
 * 同特异性时后面的规则覆盖前面的（与编辑器一致）。
 */
export function resolveScopeStyle(theme: ThemeFile, scope: string): { foreground?: string; fontStyle?: string } {
  let foreground: string | undefined;
  let fontStyle: string | undefined;
  let fgScore = -1;
  let fsScore = -1;
  for (const rule of theme.tokenColors ?? []) {
    let score = 0;
    for (const s of scopeList(rule)) {
      const value = ruleSpecificity(s, scope);
      if (value > score) {
        score = value;
      }
    }
    if (!score) {
      continue;
    }
    const fg = rule.settings?.foreground;
    if (fg && score >= fgScore) {
      foreground = fg;
      fgScore = score;
    }
    const style = rule.settings?.fontStyle;
    if (style && score >= fsScore) {
      fontStyle = style;
      fsScore = score;
    }
  }
  return { foreground, fontStyle };
}

/** 一组 scope 对应的颜色 */
export function resolveScopeColors(theme: ThemeFile, scopes: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const scope of scopes) {
    const style = resolveScopeStyle(theme, scope);
    if (style.foreground) {
      out[scope] = style.foreground;
    }
  }
  return out;
}

/** 主题名与设置里的名字是否对得上（取名字最短的那个，避免匹配到衍生主题） */
export function themeNameMatches(theme: ThemeFile, wanted: string): boolean {
  if (!wanted) {
    return false;
  }
  if (theme.id === wanted || theme.name === wanted) {
    return true;
  }
  const name = theme.name ?? theme.id ?? '';
  return name.startsWith(wanted) && name.length - wanted.length <= 8;
}
