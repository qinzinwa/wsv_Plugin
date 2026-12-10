// 生成 release/latest.json：版本号取自 package.json，更新日志取自 CHANGELOG 对应小节
// 用法：npm run manifest
import { readFileSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const version = pkg.version;
const repo = 'qinzinwa/wsv_Plugin';

const changelogPath = join(root, 'CHANGELOG.md');
let changelog = '';
if (existsSync(changelogPath)) {
  const text = readFileSync(changelogPath, 'utf8');
  const lines = text.split(/\r?\n/);
  const header = new RegExp(`^## \\s*\\[${version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\]`);
  const start = lines.findIndex((l) => header.test(l.trim()));
  if (start >= 0) {
    const rest = lines.slice(start + 1);
    const end = rest.findIndex((l) => /^## /.test(l));
    const section = end >= 0 ? rest.slice(0, end) : rest;
    // 「变更记录」是仓库维护说明，不属于对外的更新日志
    const note = section.findIndex((l) => /^###\s*变更记录/.test(l));
    changelog = (note >= 0 ? section.slice(0, note) : section).join('\n').trim();
  }
}

const manifest = {
  version,
  publishedAt: new Date().toISOString().slice(0, 10),
  changelog: changelog || `版本 ${version}`,
  downloadUrl: `https://raw.githubusercontent.com/${repo}/main/release/volcano-wsv-${version}.vsix`,
  releaseUrl: `https://github.com/${repo}/releases`,
};

const outDir = join(root, 'release');
writeFileSync(join(outDir, 'latest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log('release/latest.json 已更新:', version);

// 打包产物如果存在，同步一份到 release/ 供下载
const vsix = join(root, `volcano-wsv-${version}.vsix`);
if (existsSync(vsix)) {
  copyFileSync(vsix, join(outDir, `volcano-wsv-${version}.vsix`));
  console.log('已同步 release/' + `volcano-wsv-${version}.vsix`);
}