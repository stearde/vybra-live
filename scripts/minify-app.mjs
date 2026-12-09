// Run by `npm run dist` between packaging and signing: the app's own scripts and Vybra's page, minified inside the bundle, so the
// source isn't shipped readable. Vybra's top-level names stay as they are (the injected scripts call them by name); everything
// inside a function is shortened.
import { readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const RES = 'dist/Vybra Stage-darwin-arm64/Vybra Stage.app/Contents/Resources', TMP = 'build/asar';
const run = (cmd, args, input) => {
  const r = spawnSync(cmd, args, { input, encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.status !== 0) throw new Error(`${cmd} ${args.slice(0, 3).join(' ')}: ${r.stderr}`);
  return r.stdout;
};
const esbuild = (code, loader) => run('npx', ['--yes', 'esbuild@0.25.12', '--log-level=error', `--loader=${loader}`, '--minify', '--target=es2022', '--legal-comments=none'], code).trim();

// the app's scripts, inside app.asar
rmSync(TMP, { recursive: true, force: true });
run('npx', ['--yes', '@electron/asar@3.4.1', 'extract', join(RES, 'app.asar'), TMP]);
for (const f of ['main.js', 'preload.js', 'i18n.js', 'live.js', 'looks.js', 'visuals.js', 'tour.js']) writeFileSync(join(TMP, f), esbuild(readFileSync(join(TMP, f), 'utf8'), 'js'));
rmSync(join(RES, 'app.asar')); rmSync(join(RES, 'app.asar.unpacked'), { recursive: true, force: true });
run('npx', ['--yes', '@electron/asar@3.4.1', 'pack', TMP, join(RES, 'app.asar'), '--unpack-dir', 'node_modules/node-syphon/dist']);
rmSync(TMP, { recursive: true, force: true });

// Vybra's page: one <style>, one <script>; the markup itself is left as it is
const page = join(RES, 'vybra', 'index.html');
let html = readFileSync(page, 'utf8');
html = html.replace(/<style>([\s\S]*?)<\/style>/, (_, css) => `<style>${esbuild(css, 'css')}</style>`)
  .replace(/<script>([\s\S]*?)<\/script>/, (_, js) => `<script>${esbuild(js, 'js')}</script>`);
writeFileSync(page, html);

// the integrity hash packager wrote for the old archive would no longer match
const plist = join(RES, '..', 'Info.plist');
if (existsSync(plist) && readFileSync(plist, 'utf8').includes('ElectronAsarIntegrity')) run('plutil', ['-remove', 'ElectronAsarIntegrity', plist]);
console.log('minified: app scripts and Vybra page');
