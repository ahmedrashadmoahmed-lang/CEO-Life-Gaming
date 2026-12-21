import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { findChrome, getHeadlessChromeArgs } from './chrome-finder.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = findChrome();
const sleep = ms => new Promise(r => setTimeout(r, ms));

const DRAW_FN = `
window.renderAsset = function(kind, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h; c.dir = 'rtl';
  document.body.appendChild(c);
  const ctx = c.getContext('2d');
  const rr = (x,y,rw,rh,r,fill) => {
    ctx.beginPath(); ctx.roundRect(x,y,rw,rh,r);
    if(fill){ ctx.fillStyle=fill; ctx.fill(); }
  };

  if (kind !== 'foreground') {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#1f1a15');
    bg.addColorStop(0.55, '#161310');
    bg.addColorStop(1, '#292118');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle warm radial glow
    const rg = ctx.createRadialGradient(w*0.5, h*0.42, w*0.05, w*0.5, h*0.45, w*0.56);
    rg.addColorStop(0, 'rgba(224,163,62,0.22)');
    rg.addColorStop(1, 'rgba(224,163,62,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  }

  if (kind === 'feature') {
    // 1024x500 Google Play Feature Graphic
    rr(42, 42, w-84, h-84, 28, 'rgba(33,28,23,0.72)');
    ctx.strokeStyle = 'rgba(224,163,62,0.38)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Right side Arabic branding (RTL canvas, maxWidth=580 so zero overlap with emblem at x=180)
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#eebd72';
    ctx.font = '600 22px system-ui, "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('محاكاة إدارة الأعمال الحية · MBA بالممارسة', w - 72, 136, 580);

    ctx.fillStyle = '#f0e9dd';
    ctx.font = '800 68px system-ui, "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('عشر سنين \u2066CEO\u2069', w - 72, 228, 580);

    ctx.fillStyle = '#bdb09c';
    ctx.font = '500 24px system-ui, "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('عيش يوم المدير بين بيتك وقطاعات شركتك ومواقع العمل', w - 72, 294, 580);
    ctx.fillStyle = '#9dbb7a';
    ctx.font = '600 21px system-ui, "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('الموسم الأول: المقاولات · 12 نظرية · 4 مجالس · 7 نهايات', w - 72, 352, 580);

    // Left side isometric emblem
    drawEmblem(ctx, 185, 252, 244);
    return c.toDataURL('image/png');
  }

  const scale = kind === 'foreground' ? 0.54 : kind === 'maskable' ? 0.66 : 0.78;
  drawEmblem(ctx, w * 0.5, h * 0.5, Math.min(w, h) * scale, kind === 'round');
  return c.toDataURL('image/png');

  function drawEmblem(ctx, cx, cy, sz) {
    ctx.save();
    ctx.translate(cx, cy);
    const u = sz / 200;

    // Gold frame badge
    rr(-88*u, -88*u, 176*u, 176*u, 36*u, '#231d17');
    ctx.strokeStyle = '#e0a33e';
    ctx.lineWidth = 5*u;
    ctx.stroke();

    // Isometric Corporate Tower (left-center)
    const tx = -22*u, ty = 34*u, tw = 40*u, th = 84*u;
    ctx.fillStyle = '#2c5f8a';
    ctx.beginPath();
    ctx.moveTo(tx, ty); ctx.lineTo(tx - tw, ty - tw*0.5);
    ctx.lineTo(tx - tw, ty - tw*0.5 - th); ctx.lineTo(tx, ty - th);
    ctx.closePath(); ctx.fill();

    ctx.fillStyle = '#1e4568';
    ctx.beginPath();
    ctx.moveTo(tx, ty); ctx.lineTo(tx + tw, ty - tw*0.5);
    ctx.lineTo(tx + tw, ty - tw*0.5 - th); ctx.lineTo(tx, ty - th);
    ctx.closePath(); ctx.fill();

    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(tx, ty - th); ctx.lineTo(tx - tw, ty - tw*0.5 - th);
    ctx.lineTo(tx, ty - tw - th); ctx.lineTo(tx + tw, ty - tw*0.5 - th);
    ctx.closePath(); ctx.fill();

    // Lit amber windows
    ctx.fillStyle = '#ffd98a';
    for (let r = 0; r < 4; r++) {
      const wy = ty - th + (16 + r*17)*u;
      ctx.fillRect(tx - tw*0.72, wy, 10*u, 7*u);
      ctx.fillRect(tx - tw*0.36, wy + 5*u, 10*u, 7*u);
      ctx.fillStyle = '#e0a33e';
      ctx.fillRect(tx + tw*0.14, wy + 5*u, 10*u, 7*u);
      ctx.fillStyle = '#ffd98a';
    }

    // Golden Construction Crane (right)
    ctx.strokeStyle = '#e0a33e';
    ctx.lineCap = 'round';
    ctx.lineWidth = 7*u;
    ctx.beginPath();
    ctx.moveTo(42*u, 38*u); ctx.lineTo(42*u, -64*u); // mast
    ctx.moveTo(58*u, -54*u); ctx.lineTo(-14*u, -68*u); // jib
    ctx.stroke();
    ctx.lineWidth = 3.5*u;
    ctx.beginPath();
    ctx.moveTo(2*u, -64*u); ctx.lineTo(2*u, -34*u); // cable
    ctx.stroke();
    rr(-10*u, -34*u, 24*u, 12*u, 3*u, '#eebd72');

    // Bottom CEO pill
    rr(-64*u, 42*u, 128*u, 34*u, 10*u, '#e0a33e');
    ctx.fillStyle = '#1b1404';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 ' + Math.round(23*u) + 'px system-ui, -apple-system, sans-serif';
    ctx.fillText('10Y CEO', 0, 60*u);
    ctx.restore();
  }
};
true;
`;

(async () => {
  const port = 9510 + Math.floor(Math.random() * 90);
  const udd = fs.mkdtempSync(path.join(os.tmpdir(), 'tyceo-assets-'));
  const proc = spawn(CHROME, getHeadlessChromeArgs(port, udd, ['about:blank']), { stdio: 'ignore' });

  let list;
  for (let i = 0; i < 40; i++) {
    try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (list.find(t => t.type === 'page')) break; } catch (_) {}
    await sleep(200);
  }
  const page = list && list.find(t => t.type === 'page');
  if (!page) {
    proc.kill();
    try { fs.rmSync(udd, { recursive: true, force: true }); } catch (_) {}
    throw new Error('Chrome DevTools target not ready');
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map();
  ws.onmessage = m => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.rej(msg.error) : p.res(msg.result); }
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable');
  const evalVal = async expr => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.value;
  await evalVal(DRAW_FN);

  const savePng = async (kind, w, h, relPath) => {
    const dataUrl = await evalVal(`window.renderAsset('${kind}', ${w}, ${h})`);
    const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
    const full = path.join(ROOT, relPath);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, buf);
  };

  // Official Store Console upload assets
  await savePng('icon', 1024, 1024, 'store-assets/app-store-icon-1024.png');
  await savePng('icon', 512, 512, 'store-assets/google-play-icon-512.png');
  await savePng('feature', 1024, 500, 'store-assets/google-play-feature-graphic-1024x500.png');

  // PWA & Web icons
  await savePng('icon', 512, 512, 'public/icons/icon-512.png');
  await savePng('maskable', 512, 512, 'public/icons/icon-maskable-512.png');
  await savePng('icon', 192, 192, 'public/icons/icon-192.png');
  await savePng('icon', 180, 180, 'public/icons/apple-touch-icon.png');

  // Native iOS AppIcon (1024x1024 universal single-size Xcode asset)
  if (fs.existsSync(path.join(ROOT, 'ios/App/App/Assets.xcassets/AppIcon.appiconset'))) {
    await savePng('icon', 1024, 1024, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
  }

  // Native Android mipmap icons
  const androidDensities = [
    ['mipmap-mdpi', 48, 108],
    ['mipmap-hdpi', 72, 162],
    ['mipmap-xhdpi', 96, 216],
    ['mipmap-xxhdpi', 144, 324],
    ['mipmap-xxxhdpi', 192, 432]
  ];
  for (const [folder, launcherSz, fgSz] of androidDensities) {
    const dir = path.join(ROOT, 'android/app/src/main/res', folder);
    if (fs.existsSync(dir)) {
      await savePng('icon', launcherSz, launcherSz, `android/app/src/main/res/${folder}/ic_launcher.png`);
      await savePng('icon', launcherSz, launcherSz, `android/app/src/main/res/${folder}/ic_launcher_round.png`);
      await savePng('foreground', fgSz, fgSz, `android/app/src/main/res/${folder}/ic_launcher_foreground.png`);
    }
  }

  try { ws.close(); } catch (_) {}
  proc.kill();
  await sleep(200);
  try { fs.rmSync(udd, { recursive: true, force: true }); } catch (_) {}
  console.log('Generated all store, PWA, iOS, and Android icons & feature graphic!');
})().catch(e => { console.error(e); process.exit(1); });
