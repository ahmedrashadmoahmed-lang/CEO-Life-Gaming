import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as viteBuild } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

async function main() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  // 1. Bundle Capacitor Native Bridge via Vite into dist/capacitor-bridge.js
  await viteBuild({
    configFile: false,
    root: ROOT,
    logLevel: 'warn',
    build: {
      outDir: DIST,
      emptyOutDir: false,
      target: 'es2020',
      minify: 'esbuild',
      lib: {
        entry: path.join(ROOT, 'src/capacitor-bridge.js'),
        name: 'CapacitorBridge',
        formats: ['iife'],
        fileName: () => 'capacitor-bridge.js'
      }
    }
  });

  // 2. Bundle Three.js offline vendor library into dist/three-vendor.js
  await viteBuild({
    configFile: false,
    root: ROOT,
    logLevel: 'warn',
    build: {
      outDir: DIST,
      emptyOutDir: false,
      target: 'es2020',
      minify: 'esbuild',
      lib: {
        entry: path.join(ROOT, 'src/three-vendor.js'),
        name: 'ThreeVendor',
        formats: ['iife'],
        fileName: () => 'three-vendor.js'
      }
    }
  });

  const threeVendorJs = fs.readFileSync(path.join(DIST, 'three-vendor.js'), 'utf8')
    .replace(/<\/script/gi, '<\\/script');

  // 3. Assemble CSS + CEO Empire (R1 Rome Sandbox) JS reusing v1 40-theory / 60-objective bank
  const fontsCss = fs.readFileSync(path.join(ROOT, 'src/styles/fonts.css'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'src/sandbox/app.css'), 'utf8');
  const fullCss = `${fontsCss}\n${appCss}`;

  const jsModules = [
    'src/01-data.js',
    'src/01e-curriculum-mastery.js',
    'src/sandbox/00-constants.js',
    'src/sandbox/01-engine.js',
    'src/sandbox/02-world-map.js',
    'src/sandbox/03-ui.js'
  ];
  const fullJs = '"use strict";\n' + jsModules
    .map(f => `/* === MODULE: ${f} === */\n` + fs.readFileSync(path.join(ROOT, f), 'utf8'))
    .join('\n');

  fs.writeFileSync(path.join(DIST, 'app.css'), fullCss, 'utf8');
  fs.writeFileSync(path.join(DIST, 'app.js'), fullJs, 'utf8');

  const PUB = path.join(ROOT, 'public');
  if (fs.existsSync(PUB)) {
    fs.cpSync(PUB, DIST, { recursive: true });
  }

  // 4. Produce dist/index.html (Capacitor Android/iOS + PWA)
  const tpl = fs.readFileSync(path.join(ROOT, 'src/sandbox/template.html'), 'utf8');
  const distHtml = tpl
    .replace('<!--__APP_STYLES__-->', () => '<link rel="stylesheet" href="./app.css" />')
    .replace('<!--__APP_SCRIPTS__-->', () => '<script src="./capacitor-bridge.js"></script>\n<script src="./three-vendor.js"></script>\n<script src="./app.js"></script>');
  fs.writeFileSync(path.join(DIST, 'index.html'), distHtml, 'utf8');

  // 5. Produce standalone single-file HTML (CI artifact + local playable copy)
  const singleHtml = tpl
    .replace(/^\s*<link rel="(?:manifest|icon|apple-touch-icon)"[^>]*>\r?\n/gm, '')
    .replace('<!--__APP_STYLES__-->', () => `<link rel="icon" href="data:," />\n<style>\n${fullCss}\n</style>`)
    .replace('<!--__APP_SCRIPTS__-->', () => `<script>\n${threeVendorJs}\n</script>\n<script>\n${fullJs}\n</script>`);
  fs.writeFileSync(path.join(DIST, 'ceo-empire-r1-standalone.html'), singleHtml, 'utf8');
  fs.writeFileSync(path.join(ROOT, 'ceo-empire-r1-standalone.html'), singleHtml, 'utf8');

  const sizeMb = (Buffer.byteLength(singleHtml, 'utf8') / (1024 * 1024)).toFixed(2);
  console.log(`Build complete: dist/ (Capacitor + PWA + standalone) & ceo-empire-r1-standalone.html (${sizeMb} MB)`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
