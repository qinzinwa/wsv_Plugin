import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');

/** @type {import('esbuild').BuildOptions} */
const options = {
  entryPoints: ['src/extension.ts'],
  bundle: true,
  outfile: 'dist/extension.js',
  external: ['vscode'],
  format: 'cjs',
  platform: 'node',
  target: 'node18',
  sourcemap: !watch,
  minify: !watch,
  logLevel: 'info'
};

/** 命令行工具：独立进程运行，不依赖 vscode */
const cliOptions = {
  entryPoints: ['src/cli.ts'],
  bundle: true,
  outfile: 'dist/wsv-cli.mjs',
  format: 'esm',
  platform: 'node',
  target: 'node18',
  sourcemap: false,
  minify: !watch,
  logLevel: 'info'
};

if (watch) {
  const ctx = await esbuild.context(options);
  const cliCtx = await esbuild.context(cliOptions);
  await ctx.watch();
  await cliCtx.watch();
} else {
  await esbuild.build(options);
  await esbuild.build(cliOptions);
}
