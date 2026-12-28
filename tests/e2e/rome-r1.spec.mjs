import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TARGET = pathToFileURL(path.join(ROOT, 'dist', 'ceo-empire-r1-standalone.html')).href;
const SHOT_DIR = path.join(ROOT, 'test-results', 'rome-r1');
fs.mkdirSync(SHOT_DIR, { recursive: true });

async function auditAxe(page, label) {
  const res = await new AxeBuilder({ page }).analyze();
  const byImpact = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  for (const v of res.violations) byImpact[v.impact || 'minor']++;
  const rules = res.violations.map(v => `${v.id}(${v.impact}:${v.nodes.length})`).join(', ') || 'none';
  console.log(`AXE [${label}]: ${JSON.stringify(byImpact)} rules=${rules}`);
  expect(byImpact.critical, `${label} critical Axe`).toBe(0);
  expect(byImpact.serious, `${label} serious Axe`).toBe(0);
  expect(byImpact.moderate, `${label} moderate Axe`).toBe(0);
}

async function assertZeroScroll(page, label, dlgSelector = null) {
  const m = await page.evaluate((sel) => {
    const out = {
      ih: window.innerHeight,
      sh: document.documentElement.scrollHeight,
      iw: window.innerWidth,
      sw: document.documentElement.scrollWidth,
      dlgScrollExcess: 0
    };
    if (sel) {
      const el = document.querySelector(sel);
      if (el && el.open) out.dlgScrollExcess = Math.max(0, el.scrollHeight - el.clientHeight);
    }
    return out;
  }, dlgSelector);
  console.log(`SCROLL [${label}]: ${JSON.stringify(m)}`);
  expect(m.sh - m.ih, `${label} vertical scroll excess`).toBeLessThanOrEqual(2);
  expect(m.sw - m.iw, `${label} horizontal scroll excess`).toBeLessThanOrEqual(2);
  expect(m.dlgScrollExcess, `${label} dialog internal scroll`).toBeLessThanOrEqual(2);
}

for (const vp of [
  { name: 'mobile-390x844', width: 390, height: 844 },
  { name: 'mobile-360x740', width: 360, height: 740 },
  { name: 'desktop-1366x768', width: 1366, height: 768 }
]) {
  test(`Sprint R1 zero-scroll, 6 nodes, 8 actions, 3-slider negotiation, report & Axe (${vp.name})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

    await page.goto(TARGET);
    await expect(page.locator('#brandTitle')).toContainText('إمبراطورية');
    await assertZeroScroll(page, `${vp.name}:start`);
    await auditAxe(page, `${vp.name}:start`);

    await page.locator('#startNewBtn').click();
    await page.waitForTimeout(700);
    await page.evaluate(() => window.__sandbox.newGame(424242));
    await page.waitForTimeout(450);

    const meta = await page.evaluate(() => ({
      nodes: window.__sandbox.nodesCount(),
      actions: window.__sandbox.actionsCount(),
      hudH: document.getElementById('topHud').getBoundingClientRect().height,
      cmdH: document.getElementById('commandBar').getBoundingClientRect().height,
      canvasRatio: Number((document.getElementById('world').getBoundingClientRect().height / window.innerHeight).toFixed(3)),
      doors: document.querySelectorAll('#commandBar .door-btn').length,
      pins: document.querySelectorAll('#mapPins .map-pin').length,
      cam: window.__camState,
      visCheck: window.__sandbox.visualRngCheck(50)
    }));
    console.log(`R1_META [${vp.name}]: ${JSON.stringify(meta)}`);
    expect(meta.nodes).toBe(6);
    expect(meta.actions).toBe(8);
    expect(meta.doors).toBe(5);
    expect(meta.pins).toBe(6);
    expect(meta.hudH).toBeLessThanOrEqual(48);
    expect(meta.canvasRatio).toBeGreaterThanOrEqual(0.75);
    expect(meta.visCheck.simUnchanged).toBe(true);
    await assertZeroScroll(page, `${vp.name}:map`);
    await auditAxe(page, `${vp.name}:map`);
    if (vp.name === 'mobile-390x844') {
      await page.screenshot({ path: path.join(SHOT_DIR, 'map-overview-390x844.png') });
    }

    // Expand to 2nd HQ so negotiation deal slot opens, then test all 3 native sliders
    await page.evaluate(() => {
      window.__sandbox.performAction('second_hq', { mode: 'lease' });
      window.__sandbox.openNegotiate();
    });
    await page.waitForTimeout(300);
    const probBefore = await page.locator('#negProbVal').textContent();
    await page.locator('#negPrice').fill('160000');
    await page.locator('#negPrice').dispatchEvent('input');
    await page.locator('#negDeposit').fill('15');
    await page.locator('#negDeposit').dispatchEvent('input');
    await page.locator('#negCollect').fill('4');
    await page.locator('#negCollect').dispatchEvent('input');
    const probAfter = await page.locator('#negProbVal').textContent();
    console.log(`NEG_SLIDERS [${vp.name}]: before=${probBefore} after=${probAfter}`);
    expect(probAfter).not.toBe(probBefore);
    await assertZeroScroll(page, `${vp.name}:negotiate`, '#negotiateDialog');
    await auditAxe(page, `${vp.name}:negotiate`);
    if (vp.name === 'mobile-390x844') {
      await page.screenshot({ path: path.join(SHOT_DIR, 'negotiate-sliders-390x844.png') });
    }
    await page.locator('#negotiateDialog [data-close-dlg="negotiateDialog"]').click();

    // Test core player-initiated actions + strict ledger separation + End Turn
    const actionCheck = await page.evaluate(() => {
      window.__sandbox.performAction('site_inspect');
      window.__sandbox.performAction('buy_materials', { mode: 'cash' });
      window.__sandbox.performAction('owner_loan', { direction: 'inject', amount: 10000 });
      window.__sandbox.performAction('rest');
      const st = window.__sandbox.getState();
      return {
        apLeft: st.ap.current,
        ownerLoan: st.ownerLoanBalance,
        personalCash: st.personalCash,
        ledgerLen: st.ledger.length
      };
    });
    expect(actionCheck.ownerLoan).toBe(10000);
    expect(actionCheck.personalCash).toBe(13500);
    expect(actionCheck.ledgerLen).toBeGreaterThanOrEqual(6);

    // Click End Turn & inspect Weekly Causal Report
    await page.locator('#endTurnBtn').click();
    await page.waitForTimeout(350);
    const repCount = await page.locator('#reportLines .report-item').count();
    expect(repCount).toBeGreaterThanOrEqual(1);
    expect(repCount).toBeLessThanOrEqual(3);
    await assertZeroScroll(page, `${vp.name}:report`, '#reportDialog');
    await auditAxe(page, `${vp.name}:report`);
    if (vp.name === 'mobile-390x844') {
      await page.screenshot({ path: path.join(SHOT_DIR, 'weekly-report-390x844.png') });
    }

    // Click MBA theory chip inside Weekly Report -> Rich 4-part Theory Card
    await page.locator('#reportLines .theory-chip').first().click();
    await page.waitForTimeout(250);
    const richCount = await page.locator('#theoryRichGrid > div').count();
    expect(richCount).toBe(4);
    await assertZeroScroll(page, `${vp.name}:theory`, '#theoryDialog');
    await auditAxe(page, `${vp.name}:theory`);
    if (vp.name === 'mobile-390x844') {
      await page.screenshot({ path: path.join(SHOT_DIR, 'rich-theory-modal-390x844.png') });
    }
    await page.locator('#theoryDialog [data-close-dlg="theoryDialog"]').first().click();
    await page.locator('#reportNextBtn').click();

    // Open Ledger & 40-Theory Drawer
    await page.locator('#openDrawerBtn').click();
    await page.waitForTimeout(200);
    await auditAxe(page, `${vp.name}:drawer-ledger`);
    await page.locator('#tabTheoriesBtn').click();
    await page.waitForTimeout(200);
    const tc = await page.locator('#panelTheories .theory-card-btn').count();
    expect(tc).toBe(40);
    await auditAxe(page, `${vp.name}:drawer-theories`);
    await page.locator('#drawerDialog [data-close-dlg="drawerDialog"]').click();

    expect(errors, `Console/page errors in ${vp.name}`).toEqual([]);
  });
}

test('Sprint R1 walkthrough video recording (390x844)', async ({ browser }) => {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    recordVideo: { dir: SHOT_DIR, size: { width: 390, height: 844 } }
  });
  const page = await ctx.newPage();
  await page.goto(TARGET);
  await page.locator('#startNewBtn').click();
  await page.waitForTimeout(700);
  await page.evaluate(() => window.__sandbox.newGame(424242));
  await page.waitForTimeout(600);
  await page.locator('[data-node-id="site"]').click();
  await page.waitForTimeout(700);
  await page.locator('[data-run-action="site_inspect"]').click();
  await page.waitForTimeout(600);
  await page.locator('[data-node-id="property"]').click();
  await page.waitForTimeout(600);
  await page.locator('[data-run-action="second_hq"][data-mode="lease"]').click();
  await page.waitForTimeout(600);
  await page.locator('[data-door-id="sales"]').click();
  await page.waitForTimeout(500);
  await page.locator('[data-run-action="negotiate_deal"]').click();
  await page.waitForTimeout(700);
  await page.locator('#negDeposit').fill('30');
  await page.locator('#negDeposit').dispatchEvent('input');
  await page.waitForTimeout(600);
  await page.locator('#negSubmitBtn').click();
  await page.waitForTimeout(700);
  await page.locator('#endTurnBtn').click();
  await page.waitForTimeout(900);
  await page.locator('#reportLines .theory-chip').first().click();
  await page.waitForTimeout(900);
  const vid = page.video();
  await ctx.close();
  if (vid) {
    const srcPath = await vid.path();
    const dstPath = path.join(SHOT_DIR, 'rome-r1-walkthrough-390x844.webm');
    fs.copyFileSync(srcPath, dstPath);
    console.log(`R1_VIDEO_SAVED=${dstPath} bytes=${fs.statSync(dstPath).size}`);
  }
});
