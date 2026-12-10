/**
 * 扩展更新检查的纯逻辑：解析仓库里的版本清单、比较版本号。
 * 不依赖 vscode，便于单测。
 */

export interface UpdateInfo {
  version: string;
  publishedAt?: string;
  changelog: string;
  downloadUrl?: string;
  releaseUrl?: string;
}

export const UPDATE_MANIFEST_URL =
  'https://raw.githubusercontent.com/qinzinwa/wsv_Plugin/main/release/latest.json';

/** 解析 release/latest.json，字段缺失或格式不对时返回 undefined，不抛异常 */
export function parseUpdateInfo(raw: string): UpdateInfo | undefined {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!data || typeof data !== 'object') {
    return undefined;
  }
  const obj = data as Record<string, unknown>;
  const version = typeof obj.version === 'string' ? obj.version.trim() : '';
  if (!version) {
    return undefined;
  }
  const info: UpdateInfo = {
    version,
    changelog: typeof obj.changelog === 'string' ? obj.changelog : '',
  };
  if (typeof obj.publishedAt === 'string') {
    info.publishedAt = obj.publishedAt;
  }
  if (typeof obj.downloadUrl === 'string') {
    info.downloadUrl = obj.downloadUrl;
  }
  if (typeof obj.releaseUrl === 'string') {
    info.releaseUrl = obj.releaseUrl;
  }
  return info;
}

function parts(version: string): { nums: number[]; pre: string } {
  const raw = version.trim().replace(/^v/i, '');
  const [core, ...preParts] = raw.split('-');
  const nums = core.split('.').map((n) => {
    const v = Number.parseInt(n, 10);
    return Number.isNaN(v) ? 0 : v;
  });
  return { nums, pre: preParts.join('-') };
}

/** a > b 返回正数，a < b 返回负数，相等返回 0 */
export function compareVersions(a: string, b: string): number {
  const pa = parts(a);
  const pb = parts(b);
  const len = Math.max(pa.nums.length, pb.nums.length);
  for (let i = 0; i < len; i++) {
    const d = (pa.nums[i] ?? 0) - (pb.nums[i] ?? 0);
    if (d !== 0) {
      return d > 0 ? 1 : -1;
    }
  }
  // 预发布版本（0.2.0-beta）低于正式版（0.2.0）
  if (pa.pre === pb.pre) {
    return 0;
  }
  if (!pa.pre) {
    return 1;
  }
  if (!pb.pre) {
    return -1;
  }
  return pa.pre > pb.pre ? 1 : -1;
}

/** 远端版本是否比本地新 */
export function isNewerVersion(latest: string, current: string): boolean {
  return compareVersions(latest, current) > 0;
}
