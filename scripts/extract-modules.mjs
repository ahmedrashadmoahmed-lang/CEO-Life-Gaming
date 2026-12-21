import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'D:/Busniss game';
const SRC_HTML = path.join(ROOT, 'ten-years-ceo-v2.1.html');
const lines = fs.readFileSync(SRC_HTML, 'utf8').split(/\r?\n/);
const slice = (a, b) => lines.slice(a - 1, b).join('\n') + '\n';

fs.mkdirSync(path.join(ROOT, 'src/styles'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'src/styles/fonts.css'), slice(10, 21), 'utf8');
fs.writeFileSync(path.join(ROOT, 'src/styles/app.css'), slice(22, 662), 'utf8');
fs.writeFileSync(path.join(ROOT, 'src/01-data.js'), slice(865, 1726), 'utf8');
fs.writeFileSync(path.join(ROOT, 'src/02-engine.js'), slice(1727, 3806), 'utf8');
fs.writeFileSync(path.join(ROOT, 'src/03-ui.js'), slice(3807, 5448), 'utf8');
fs.writeFileSync(path.join(ROOT, 'src/04-world.js'), slice(5449, 7556), 'utf8');
fs.writeFileSync(path.join(ROOT, 'src/05-native.js'), slice(7557, 7776), 'utf8');

const tpl = [
  ...lines.slice(0, 8),
  '  <link rel="manifest" href="./manifest.webmanifest" />',
  '  <link rel="icon" type="image/png" sizes="192x192" href="./icons/icon-192.png" />',
  '  <link rel="apple-touch-icon" href="./icons/apple-touch-icon.png" />',
  '  <meta name="theme-color" content="#161310" />',
  '  <meta name="apple-mobile-web-app-capable" content="yes" />',
  '  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
  '  <!--__APP_STYLES__-->',
  ...lines.slice(663, 862),
  '<!--__APP_SCRIPTS__-->',
  '</body>',
  '</html>',
  ''
].join('\n');
fs.writeFileSync(path.join(ROOT, 'src/template.html'), tpl, 'utf8');
console.log('Extracted modular source files into src/');
