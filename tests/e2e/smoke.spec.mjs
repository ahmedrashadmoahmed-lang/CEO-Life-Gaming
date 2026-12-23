import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TARGET_FILE = path.join(ROOT, 'dist', 'ten-years-ceo-standalone.html');
if (!fs.existsSync(TARGET_FILE)) {
  throw new Error(`Build output missing at ${TARGET_FILE} — run "npm run build" first.`);
}
const TARGET_URL = pathToFileURL(TARGET_FILE).href;

const VIEWPORTS = [
  { name: 'mobile-390x844', width: 390, height: 844, isMobile: true, hasTouch: true },
  { name: 'desktop-1366x768', width: 1366, height: 768, isMobile: false, hasTouch: false }
];

// Slice 1 Axe baseline gate: fails on any critical or serious violation.
// #companyStrip scrollable-region-focusable (serious) was fixed in Slice 1.
// The remaining 3 moderate structural rules (landmark-one-main, page-has-heading-one,
// region) are documented baseline debt deferred to Slice 2's 100dvh app shell refactor.
const AXE_BASELINE_MAX = { critical: 0, serious: 0 };

for (const vp of VIEWPORTS) {
  test(`Slice 1 smoke & Axe baseline gate (${vp.name})`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.isMobile,
      hasTouch: vp.hasTouch,
      deviceScaleFactor: vp.isMobile ? 2 : 1
    });
    const page = await context.newPage();

    const errors = [];
    page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);

    const dir = await page.evaluate(() => document.documentElement.dir);
    expect(dir).toBe('rtl');

    await page.locator('#heroName').fill('أحمد');
    await page.locator('#companyName').fill('شركة النيل للمقاولات');
    await page.locator('#startBtn').click();

    await page.locator('#modalBox .focus-btn').first().waitFor({ state: 'visible' });
    await page.locator('#modalBox .focus-btn').first().click();
    await page.waitForTimeout(900);

    const gameState = await page.evaluate(() => ({
      gameVisible: document.getElementById('game').style.display !== 'none',
      hasCanvas: !!document.getElementById('world'),
      hasWebGL: !!(window.WORLD && window.WORLD.three && window.WORLD.three.renderer),
      schemaVersion: window.S && window.S.schemaVersion,
      seasonNumber: window.S && window.S.seasonNumber,
      entityCount: window.S && Array.isArray(window.S.entities) ? window.S.entities.length : 0,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight
    }));

    expect(gameState.gameVisible).toBe(true);
    expect(gameState.hasCanvas).toBe(true);
    expect(gameState.hasWebGL).toBe(true);
    expect(gameState.schemaVersion).toBe(3);
    expect(gameState.seasonNumber).toBe(1);
    expect(gameState.entityCount).toBeGreaterThanOrEqual(1);
    expect(gameState.scrollWidth).toBeLessThanOrEqual(gameState.clientWidth + 1);

    const axeResults = await new AxeBuilder({ page }).analyze();
    const byImpact = { critical: 0, serious: 0, moderate: 0, minor: 0 };
    for (const v of axeResults.violations) {
      byImpact[v.impact || 'minor'] = (byImpact[v.impact || 'minor'] || 0) + 1;
    }
    console.log(
      `AXE_BASELINE_GATE [${vp.name}]: scrollH_measurement_only=${gameState.scrollHeight}/${gameState.innerHeight} `
      + `violations=${JSON.stringify(byImpact)} `
      + `rules=${axeResults.violations.map(v => `${v.id}(${v.impact}:${v.nodes.length})`).join(', ') || 'none'}`
    );

    expect(byImpact.critical, `Axe critical violations on ${vp.name}`).toBeLessThanOrEqual(AXE_BASELINE_MAX.critical);
    expect(byImpact.serious, `Axe serious violations on ${vp.name}`).toBeLessThanOrEqual(AXE_BASELINE_MAX.serious);
    expect(errors).toEqual([]);
    await context.close();
  });
}
