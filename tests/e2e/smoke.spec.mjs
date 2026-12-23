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

const PRIMARY_VIEWPORTS = [
  { name: 'mobile-390x844', width: 390, height: 844, isMobile: true, hasTouch: true, expectDioramaRatio: true, expectTextDiet: true },
  { name: 'desktop-1366x768', width: 1366, height: 768, isMobile: false, hasTouch: false, expectDioramaRatio: false, expectTextDiet: false }
];

const AXE_MAX = { critical: 0, serious: 0, moderate: 0 };

function summarizeAxe(axeResults) {
  const byImpact = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  for (const v of axeResults.violations) {
    byImpact[v.impact || 'minor'] = (byImpact[v.impact || 'minor'] || 0) + 1;
  }
  const rules = axeResults.violations.map(v => `${v.id}(${v.impact}:${v.nodes.length})`).join(', ') || 'none';
  return { byImpact, rules };
}

for (const vp of PRIMARY_VIEWPORTS) {
  test(`Slice 2 zero-scroll, diorama, text-diet & zero-Axe gate (${vp.name})`, async ({ browser }) => {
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
    await page.waitForTimeout(700);

    const startMetrics = await page.evaluate(() => ({
      dir: document.documentElement.dir,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight
    }));
    expect(startMetrics.dir).toBe('rtl');
    expect(startMetrics.scrollWidth, `Start horizontal overflow on ${vp.name}`).toBeLessThanOrEqual(startMetrics.clientWidth + 1);
    expect(startMetrics.scrollHeight - startMetrics.innerHeight, `Start excess vertical scroll on ${vp.name}`).toBeLessThanOrEqual(0);

    const startAxe = summarizeAxe(await new AxeBuilder({ page }).analyze());
    console.log(
      `SLICE2_START [${vp.name}]: scrollH=${startMetrics.scrollHeight}/${startMetrics.innerHeight} `
      + `excess=${startMetrics.scrollHeight - startMetrics.innerHeight} `
      + `axe=${JSON.stringify(startAxe.byImpact)} rules=${startAxe.rules}`
    );
    expect(startAxe.byImpact.critical, `Start Axe critical on ${vp.name}`).toBeLessThanOrEqual(AXE_MAX.critical);
    expect(startAxe.byImpact.serious, `Start Axe serious on ${vp.name}`).toBeLessThanOrEqual(AXE_MAX.serious);
    expect(startAxe.byImpact.moderate, `Start Axe moderate on ${vp.name}`).toBeLessThanOrEqual(AXE_MAX.moderate);

    await page.locator('#heroName').fill('أحمد');
    await page.locator('#companyName').fill('شركة النيل للمقاولات');
    await page.locator('#startBtn').click();

    await page.locator('#modalBox .focus-btn').first().waitFor({ state: 'visible' });
    await page.locator('#modalBox .focus-btn').first().click();
    await page.waitForTimeout(900);

    const gameMetrics = await page.evaluate(() => {
      const canvas = document.getElementById('world');
      const hud = document.getElementById('hudDock');
      const gameEl = document.getElementById('game');
      const sceneEl = document.getElementById('lifeScene');
      const cRect = canvas ? canvas.getBoundingClientRect() : { top: 0, height: 0 };
      const hRect = hud ? hud.getBoundingClientRect() : { bottom: 0 };
      const openDrawers = Array.from(document.querySelectorAll('dialog.drawer-dialog')).filter(d => d.open).length;
      const choiceBtns = Array.from(document.querySelectorAll('#lifeActions button')).filter(b => b.offsetParent !== null);
      const maxChoiceChars = choiceBtns.reduce((m, b) => Math.max(m, b.innerText.replace(/\s+/g, ' ').trim().length), 0);
      const consistencyTags = choiceBtns.filter(b => b.querySelector('.consistency-tag')).length;
      const wlabelCount = document.querySelectorAll('#worldLabels .wlabel').length;
      const hudSpeeds = document.querySelector('.hud-speeds');
      const speedsVisible = !!(hudSpeeds && hudSpeeds.offsetParent !== null);
      const visibleChars = gameEl ? gameEl.innerText.replace(/\s+/g, ' ').trim().length : 0;
      const sceneChars = sceneEl ? sceneEl.innerText.replace(/\s+/g, ' ').trim().length : 0;
      const companyStripOpen = (() => {
        const el = document.getElementById('companyStrip');
        if (!el) return false;
        const st = getComputedStyle(el);
        return st.display !== 'none' && el.getBoundingClientRect().height > 0;
      })();
      return {
        gameVisible: gameEl && gameEl.style.display !== 'none',
        hasCanvas: !!canvas,
        hasWebGL: !!(window.WORLD && window.WORLD.three && window.WORLD.three.renderer),
        schemaVersion: window.S && window.S.schemaVersion,
        seasonNumber: window.S && window.S.seasonNumber,
        entityCount: window.S && Array.isArray(window.S.entities) ? window.S.entities.length : 0,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        scrollHeight: document.documentElement.scrollHeight,
        innerHeight: window.innerHeight,
        canvasHeight: Math.round(cRect.height),
        canvasRatio: +(cRect.height / window.innerHeight).toFixed(3),
        hudBottom: Math.round(hRect.bottom),
        canvasTop: Math.round(cRect.top),
        openDrawers,
        companyStripOpen,
        speedsVisible,
        wlabelCount,
        visibleChars,
        sceneChars,
        choiceCount: choiceBtns.length,
        maxChoiceChars,
        consistencyTags
      };
    });

    const gameAxe = summarizeAxe(await new AxeBuilder({ page }).analyze());
    console.log(
      `SLICE2_GAME [${vp.name}]: scrollH=${gameMetrics.scrollHeight}/${gameMetrics.innerHeight} `
      + `excess=${gameMetrics.scrollHeight - gameMetrics.innerHeight} `
      + `canvas=${gameMetrics.canvasHeight} (${(gameMetrics.canvasRatio * 100).toFixed(1)}%) `
      + `hudBottom=${gameMetrics.hudBottom} canvasTop=${gameMetrics.canvasTop} `
      + `openDrawers=${gameMetrics.openDrawers} stripOpen=${gameMetrics.companyStripOpen} `
      + `speedsVisible=${gameMetrics.speedsVisible} wlabels=${gameMetrics.wlabelCount} `
      + `visChars=${gameMetrics.visibleChars} sceneChars=${gameMetrics.sceneChars} `
      + `choices=${gameMetrics.choiceCount} maxChoiceChars=${gameMetrics.maxChoiceChars} `
      + `consistencyTags=${gameMetrics.consistencyTags} `
      + `axe=${JSON.stringify(gameAxe.byImpact)} rules=${gameAxe.rules}`
    );

    expect(gameMetrics.gameVisible).toBe(true);
    expect(gameMetrics.hasCanvas).toBe(true);
    expect(gameMetrics.hasWebGL).toBe(true);
    expect(gameMetrics.schemaVersion).toBe(3);
    expect(gameMetrics.seasonNumber).toBe(1);
    expect(gameMetrics.entityCount).toBeGreaterThanOrEqual(1);
    expect(gameMetrics.scrollWidth, `Game horizontal overflow on ${vp.name}`).toBeLessThanOrEqual(gameMetrics.clientWidth + 1);
    expect(gameMetrics.scrollHeight - gameMetrics.innerHeight, `Game excess vertical scroll on ${vp.name}`).toBeLessThanOrEqual(0);
    expect(gameMetrics.openDrawers, `Drawers must be closed by default on ${vp.name}`).toBe(0);
    expect(gameMetrics.speedsVisible, `Speed controls must be visible outside settings on ${vp.name}`).toBe(true);
    expect(gameMetrics.wlabelCount, `At most one active world label pill on ${vp.name}`).toBeLessThanOrEqual(1);

    if (vp.expectDioramaRatio) {
      expect(gameMetrics.canvasRatio, 'Mobile diorama ratio must be in [0.55, 0.65]').toBeGreaterThanOrEqual(0.55);
      expect(gameMetrics.canvasRatio, 'Mobile diorama ratio must be in [0.55, 0.65]').toBeLessThanOrEqual(0.65);
      expect(gameMetrics.hudBottom, 'HUD dock must stay above diorama canvas').toBeLessThanOrEqual(gameMetrics.canvasTop + 2);
      expect(gameMetrics.companyStripOpen, 'Secondary company strip collapsed by default on mobile').toBe(false);
    }

    if (vp.expectTextDiet) {
      expect(gameMetrics.sceneChars, 'Scene description must be <= 160 chars').toBeLessThanOrEqual(160);
      expect(gameMetrics.maxChoiceChars, 'Every displayed choice button must be <= 85 chars').toBeLessThanOrEqual(85);
      expect(gameMetrics.visibleChars, 'Total visible chars in #game must be <= 850 on mobile').toBeLessThanOrEqual(850);
      if (gameMetrics.choiceCount > 0) {
        expect(gameMetrics.consistencyTags, 'Every choice button must carry a consistency tag').toBe(gameMetrics.choiceCount);
      }
    }

    expect(gameAxe.byImpact.critical, `Game Axe critical on ${vp.name}`).toBeLessThanOrEqual(AXE_MAX.critical);
    expect(gameAxe.byImpact.serious, `Game Axe serious on ${vp.name}`).toBeLessThanOrEqual(AXE_MAX.serious);
    expect(gameAxe.byImpact.moderate, `Game Axe moderate on ${vp.name}`).toBeLessThanOrEqual(AXE_MAX.moderate);

    // Auto-flow, non-blocking room walk, and daily story loop check on mobile viewport
    if (vp.name === 'mobile-390x844') {
      const flowReport = await page.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        let guard = 0;
        while (((window.S && window.S.scenario) || document.getElementById('scenarioDone')) && guard < 30) {
          guard++;
          const doneBtn = document.getElementById('scenarioDone');
          if (doneBtn && doneBtn.offsetParent !== null) {
            doneBtn.click();
            await sleep(300);
            break;
          }
          const btns = Array.from(document.querySelectorAll('#lifeActions button')).filter(b => b.offsetParent !== null);
          if (btns.length) btns[0].click();
          await sleep(120);
        }
        await sleep(350);
        const afterDay14 = {
          day: window.S.day,
          phase: window.S.life.phase,
          scenarioActive: !!window.S.scenario,
          speedActiveBtn: (() => {
            const on = document.querySelector('.hud-speeds button.on');
            return on ? Number(on.getAttribute('data-speed')) : -1;
          })(),
          scrollExcess: document.documentElement.scrollHeight - window.innerHeight
        };

        // Day 15 morning -> work via first visible story choice
        const morningBtn = Array.from(document.querySelectorAll('#lifeActions button')).find(b => b.offsetParent !== null);
        if (morningBtn) morningBtn.click();
        await sleep(200);
        if (typeof window.goSector === 'function') window.goSector('fin');
        await sleep(150);
        const workOpts = Array.from(document.querySelectorAll('.opts button, #lifeActions button')).filter(b => b.offsetParent !== null);
        const walkCheck = {
          phase: window.S.life.phase,
          sector: window.S.life.sector,
          sectorWalkIsNull: typeof window.sectorWalk === 'undefined' ? true : window.sectorWalk === null,
          scrollExcess: document.documentElement.scrollHeight - window.innerHeight,
          sceneChars: (document.getElementById('lifeScene')?.innerText || '').trim().length,
          maxChoiceChars: workOpts.reduce((m, b) => Math.max(m, b.innerText.replace(/\s+/g, ' ').trim().length), 0),
          visibleChars: (document.getElementById('game')?.innerText || '').replace(/\s+/g, ' ').trim().length
        };

        // Evening -> night -> sleep -> Day 16 morning arc
        if (typeof window.enterPhase === 'function') window.enterPhase('evening');
        window.renderAll && window.renderAll();
        await sleep(150);
        const eveningPhase = window.S.life.phase;
        const threadCue = (document.getElementById('threadCue')?.innerText || '').trim();
        const eveningBtn = Array.from(document.querySelectorAll('#lifeActions button')).find(b => b.offsetParent !== null);
        if (eveningBtn) eveningBtn.click();
        await sleep(150);
        const nightPhase = window.S.life.phase;
        const sleepBtn = Array.from(document.querySelectorAll('#nightPanel button, #sleepBtn, #lifeActions button'))
          .find(b => b.offsetParent !== null && /نام|يوم جديد/.test(b.innerText));
        if (sleepBtn) sleepBtn.click();
        else if (typeof window.sleepToNextDay === 'function') window.sleepToNextDay();
        await sleep(250);
        const nextDayState = {
          day: window.S.day,
          phase: window.S.life.phase,
          scrollExcess: document.documentElement.scrollHeight - window.innerHeight,
          threadCue: (document.getElementById('threadCue')?.innerText || '').trim()
        };

        // Check weekend phase renders cleanly with zero vertical scroll (restore day afterward)
        const savedDay = window.S.day;
        const savedPhase = window.S.life.phase;
        window.S.day = 19; // Friday weekend ((19-1)%7 === 4)
        const fridayIsWeekend = typeof window.isWeekend === 'function' ? window.isWeekend(19) : true;
        if (typeof window.enterPhase === 'function') window.enterPhase('weekend');
        window.renderAll && window.renderAll();
        await sleep(120);
        const weekendCheck = {
          isWeekend: fridayIsWeekend,
          phase: window.S.life.phase,
          scrollExcess: document.documentElement.scrollHeight - window.innerHeight,
          sceneChars: (document.getElementById('lifeScene')?.innerText || '').trim().length
        };
        window.S.day = savedDay;
        if (typeof window.enterPhase === 'function') window.enterPhase(savedPhase);
        window.renderAll && window.renderAll();

        return { afterDay14, walkCheck, eveningPhase, nightPhase, threadCue, nextDayState, weekendCheck };
      });
      console.log(`SLICE2_AUTOFLOW [${vp.name}]: ${JSON.stringify(flowReport)}`);
      expect(flowReport.afterDay14.scenarioActive, 'Scenario should finish after Day 14').toBe(false);
      expect(flowReport.afterDay14.day, 'Day should be 15 after Day 14 finishes').toBe(15);
      expect(flowReport.afterDay14.speedActiveBtn, 'Auto-flow speed should be > 0 after Day 14').toBeGreaterThan(0);
      expect(flowReport.afterDay14.scrollExcess, 'Excess scroll after Day 14 must be <= 0').toBeLessThanOrEqual(0);
      expect(flowReport.walkCheck.phase, 'Day 15 morning choice should enter work phase').toBe('work');
      expect(flowReport.walkCheck.sectorWalkIsNull, 'Room walk must be non-blocking (sectorWalk === null)').toBe(true);
      expect(flowReport.walkCheck.sector, 'goSector("fin") should switch sector immediately').toBe('fin');
      expect(flowReport.walkCheck.scrollExcess, 'Excess scroll in work phase must be <= 0').toBeLessThanOrEqual(0);
      expect(flowReport.walkCheck.sceneChars, 'Work scene chars <= 160').toBeLessThanOrEqual(160);
      expect(flowReport.walkCheck.maxChoiceChars, 'Work choice chars <= 85').toBeLessThanOrEqual(85);
      expect(flowReport.walkCheck.visibleChars, 'Work visible chars <= 850').toBeLessThanOrEqual(850);
      expect(flowReport.eveningPhase, 'enterPhase("evening") should set evening phase').toBe('evening');
      expect(flowReport.threadCue.length, 'Daily story thread cue should be visible').toBeGreaterThan(0);
      expect(flowReport.nightPhase, 'Evening choice should advance to night phase').toBe('night');
      expect(flowReport.nextDayState.day, 'Sleep button should advance to Day 16').toBe(16);
      expect(flowReport.nextDayState.phase, 'After sleep, phase should be morning').toBe('morning');
      expect(flowReport.nextDayState.scrollExcess, 'Excess scroll on Day 16 morning must be <= 0').toBeLessThanOrEqual(0);
      expect(flowReport.weekendCheck.scrollExcess, 'Excess scroll in weekend phase must be <= 0').toBeLessThanOrEqual(0);
    }

    expect(errors).toEqual([]);
    await context.close();
  });
}

test('Slice 2 landscape short-height documented scroll exception (844x390)', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });

  await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
  await page.locator('#heroName').fill('أحمد');
  await page.locator('#companyName').fill('شركة النيل للمقاولات');
  await page.locator('#startBtn').click();
  await page.locator('#modalBox .focus-btn').first().waitFor({ state: 'visible' });
  await page.locator('#modalBox .focus-btn').first().click();
  await page.waitForTimeout(800);

  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    scrollHeight: document.documentElement.scrollHeight,
    innerHeight: window.innerHeight
  }));
  console.log(
    `SLICE2_LANDSCAPE_EXCEPTION [844x390]: landscape_scrollH_documented_exception=${metrics.scrollHeight}/${metrics.innerHeight} `
    + `excess=${metrics.scrollHeight - metrics.innerHeight} scrollW=${metrics.scrollWidth}/${metrics.clientWidth}`
  );
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(errors).toEqual([]);
  await context.close();
});
