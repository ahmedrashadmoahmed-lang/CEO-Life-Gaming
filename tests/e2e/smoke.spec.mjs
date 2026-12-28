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

const OUT_CAM_DIR = path.join(ROOT, 'test-results', 'camera-ui');
const OUT_PER_DIR = path.join(ROOT, 'test-results', 'personas');

const PRIMARY_VIEWPORTS = [
  { name: 'mobile-390x844', width: 390, height: 844, isMobile: true, hasTouch: true, expectMobileSheet: true, expectTextDiet: true },
  { name: 'mobile-360x740', width: 360, height: 740, isMobile: true, hasTouch: true, expectMobileSheet: true, expectTextDiet: true },
  { name: 'desktop-1366x768', width: 1366, height: 768, isMobile: false, hasTouch: false, expectMobileSheet: false, expectTextDiet: false }
];

const AXE_MAX = { critical: 0, serious: 0, moderate: 0 };

function summarizeAxe(axeResults) {
  const byImpact = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  for (const v of axeResults.violations) {
    byImpact[v.impact || 'minor'] = (byImpact[v.impact || 'minor'] || 0) + 1;
  }
  const rules = axeResults.violations.map(v => `${v.id}(${v.impact}:${v.nodes.length}:${v.nodes[0]?.target?.join('>') || ''})`).join(', ') || 'none';
  return { byImpact, rules };
}

for (const vp of PRIMARY_VIEWPORTS) {
  test(`Slice 2C camera, zero-scroll, adaptive sheet, font/tap & zero-Axe gate (${vp.name})`, async ({ browser }) => {
    fs.mkdirSync(OUT_CAM_DIR, { recursive: true });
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
      `SLICE2C_START [${vp.name}]: scrollH=${startMetrics.scrollHeight}/${startMetrics.innerHeight} `
      + `excess=${startMetrics.scrollHeight - startMetrics.innerHeight} `
      + `axe=${JSON.stringify(startAxe.byImpact)} rules=${startAxe.rules}`
    );
    expect(startAxe.byImpact.critical, `Start Axe critical on ${vp.name}`).toBeLessThanOrEqual(AXE_MAX.critical);
    expect(startAxe.byImpact.serious, `Start Axe serious on ${vp.name}`).toBeLessThanOrEqual(AXE_MAX.serious);
    expect(startAxe.byImpact.moderate, `Start Axe moderate on ${vp.name}`).toBeLessThanOrEqual(AXE_MAX.moderate);

    const personaPillCount = await page.locator('#personaGrid .persona-pill').count();
    expect(personaPillCount, `All 6 CEO personas visible on start screen (${vp.name})`).toBe(6);
    if (vp.expectMobileSheet) {
      fs.mkdirSync(OUT_PER_DIR, { recursive: true });
      await page.screenshot({ path: path.join(OUT_PER_DIR, vp.name === 'mobile-390x844' ? 'start-personas-390x844.png' : 'start-personas-360x740.png') });
    }
    if (vp.name === 'mobile-390x844') {
      await page.locator('#personaGrid .persona-pill[data-persona="heir"]').click();
      await page.waitForTimeout(150);
    }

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
      const panelEl = document.getElementById('worldPanel');
      const cRect = canvas ? canvas.getBoundingClientRect() : { top: 0, height: 0 };
      const hRect = hud ? hud.getBoundingClientRect() : { bottom: 0, height: 0 };
      const pRect = panelEl ? panelEl.getBoundingClientRect() : { height: 0 };
      const openDrawers = Array.from(document.querySelectorAll('dialog.drawer-dialog')).filter(d => d.open).length;
      const choiceBtns = Array.from(document.querySelectorAll('#lifeActions button')).filter(b => b.offsetParent !== null);
      const maxChoiceChars = choiceBtns.reduce((m, b) => Math.max(m, b.innerText.replace(/\s+/g, ' ').trim().length), 0);
      const minChoiceH = choiceBtns.reduce((m, b) => Math.min(m, b.getBoundingClientRect().height), 999);
      const choiceGap = choiceBtns.length >= 2
        ? Math.round(choiceBtns[1].getBoundingClientRect().top - choiceBtns[0].getBoundingClientRect().bottom)
        : 8;
      const choiceTitleEl = choiceBtns[0] ? choiceBtns[0].querySelector('b') : null;
      const choiceMetaEl = choiceBtns[0] ? choiceBtns[0].querySelector('.consistency-tag, .opt-meta') : null;
      const consistencyTags = choiceBtns.filter(b => b.querySelector('.consistency-tag')).length;
      const wlabelCount = document.querySelectorAll('#worldLabels .wlabel').length;
      const hudSpeeds = document.querySelector('.hud-speeds');
      const speedsVisible = !!(hudSpeeds && hudSpeeds.offsetParent !== null);
      const visibleChars = gameEl ? gameEl.innerText.replace(/\s+/g, ' ').trim().length : 0;
      const sceneChars = sceneEl ? sceneEl.innerText.replace(/\s+/g, ' ').trim().length : 0;
      const minControlH = ['#speedCycleBtn', '#settingsBtn', '#inspectMetricsBtn', '#camReset', '.drawer-trigger']
        .map(sel => {
          const el = document.querySelector(sel);
          return el ? el.getBoundingClientRect().height : 0;
        })
        .reduce((m, v) => Math.min(m, v), 999);
      const companyStripOpen = (() => {
        const el = document.getElementById('companyStrip');
        if (!el) return false;
        const st = getComputedStyle(el);
        return st.display !== 'none' && el.getBoundingClientRect().height > 0;
      })();
      const camEl = document.querySelector('#game .cam-controls');
      const cr = camEl && camEl.offsetParent !== null ? camEl.getBoundingClientRect() : null;
      const homeBubbleHits = cr ? Array.from(document.querySelectorAll('#worldLabels .wbubble')).filter(b => {
        const br = b.getBoundingClientRect();
        return br.width > 0 && br.right > cr.left && br.left < cr.right && br.bottom > cr.top && br.top < cr.bottom;
      }).length : 0;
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
        topbarH: Math.round(hRect.height),
        canvasHeight: Math.round(cRect.height),
        canvasRatio: +(cRect.height / window.innerHeight).toFixed(3),
        hudBottom: Math.round(hRect.bottom),
        canvasTop: Math.round(cRect.top),
        sheetState: panelEl ? panelEl.getAttribute('data-sheet-state') : '',
        panelHeight: Math.round(pRect.height),
        panelInternalScroll: panelEl ? (panelEl.scrollHeight - panelEl.clientHeight) : 0,
        homeBubbleHits,
        sceneFontPx: sceneEl ? parseFloat(getComputedStyle(sceneEl).fontSize) : 0,
        choiceTitleFontPx: choiceTitleEl ? parseFloat(getComputedStyle(choiceTitleEl).fontSize) : 0,
        choiceMetaFontPx: choiceMetaEl ? parseFloat(getComputedStyle(choiceMetaEl).fontSize) : 0,
        minChoiceH: Math.round(minChoiceH),
        choiceGap,
        minControlH: Math.round(minControlH),
        cam: typeof window.getCameraState === 'function' ? window.getCameraState() : null,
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
      `SLICE2C_GAME [${vp.name}]: scrollH=${gameMetrics.scrollHeight}/${gameMetrics.innerHeight} `
      + `panelIntScroll=${gameMetrics.panelInternalScroll} panelH=${gameMetrics.panelHeight} `
      + `topbarH=${gameMetrics.topbarH} canvas=${gameMetrics.canvasHeight} (${(gameMetrics.canvasRatio * 100).toFixed(1)}%) `
      + `fonts=${gameMetrics.sceneFontPx}/${gameMetrics.choiceTitleFontPx}/${gameMetrics.choiceMetaFontPx}px `
      + `minChoiceH=${gameMetrics.minChoiceH} gap=${gameMetrics.choiceGap} minCtrlH=${gameMetrics.minControlH} `
      + `cam=${JSON.stringify(gameMetrics.cam)} `
      + `hudBottom=${gameMetrics.hudBottom} canvasTop=${gameMetrics.canvasTop} `
      + `visChars=${gameMetrics.visibleChars} sceneChars=${gameMetrics.sceneChars} `
      + `maxChoiceChars=${gameMetrics.maxChoiceChars} `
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
    expect(gameMetrics.panelInternalScroll, `Zero internal panel scroll on ${vp.name}`).toBeLessThanOrEqual(2);
    expect(gameMetrics.homeBubbleHits, `Zero home bubble/cam-controls overlap on ${vp.name}`).toBe(0);
    expect(gameMetrics.openDrawers, `Drawers must be closed by default on ${vp.name}`).toBe(0);
    expect(gameMetrics.speedsVisible, `Speed controls must be visible outside settings on ${vp.name}`).toBe(true);
    expect(gameMetrics.wlabelCount, `At most one active world label pill on ${vp.name}`).toBeLessThanOrEqual(1);
    expect(gameMetrics.sceneFontPx, `Scene text >= 14.5px on ${vp.name}`).toBeGreaterThanOrEqual(14.5);
    expect(gameMetrics.choiceTitleFontPx, `Choice title >= 14px on ${vp.name}`).toBeGreaterThanOrEqual(14);
    expect(gameMetrics.choiceMetaFontPx, `Choice meta/badges >= 12px on ${vp.name}`).toBeGreaterThanOrEqual(12);
    expect(gameMetrics.minChoiceH, `Choice tap height >= 48px on ${vp.name}`).toBeGreaterThanOrEqual(48);
    expect(gameMetrics.choiceGap, `Choice gap >= 7px on ${vp.name}`).toBeGreaterThanOrEqual(7);
    expect(gameMetrics.minControlH, `Secondary controls >= 44px on ${vp.name}`).toBeGreaterThanOrEqual(44);

    if (vp.expectMobileSheet) {
      expect(gameMetrics.topbarH, `Single 48px top bar <= 54px on ${vp.name}`).toBeLessThanOrEqual(54);
      expect(gameMetrics.canvasRatio, `Full-bleed diorama >= 80% on ${vp.name}`).toBeGreaterThanOrEqual(0.80);
      expect(gameMetrics.hudBottom, 'HUD dock must stay above diorama canvas').toBeLessThanOrEqual(gameMetrics.canvasTop + 2);
      expect(gameMetrics.companyStripOpen, 'Secondary company strip collapsed by default on mobile').toBe(false);
      expect(gameMetrics.cam?.mode, `EVENT_ZOOM active during decision/story on ${vp.name}`).toBe('EVENT_ZOOM');
      expect(gameMetrics.cam?.targetZoom, `EVENT_ZOOM zoom >= 1.70 on ${vp.name}`).toBeGreaterThanOrEqual(1.70);
      expect(gameMetrics.cam?.targetOffsetY, `EVENT_ZOOM upward offset >= 0.16 on ${vp.name}`).toBeGreaterThanOrEqual(0.16);
      expect(gameMetrics.cam?.dpr, `DPR capped at 1.5 on ${vp.name}`).toBeLessThanOrEqual(1.5);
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

    // Camera reset & inspect dialog check + Blue Line after-decision screenshot on mobile viewports
    if (vp.expectMobileSheet) {
      await page.evaluate(() => {
        const ev = window.BLUE_LINE_BANK.adminEvents.find(x => x.id === 'LAW-Q1-01');
        window.S.scenario = null;
        window.S.day = 25;
        window.S.quarterInSeason = 1;
        window.S.absoluteQuarter = 1;
        window.S.blueLine.stage = 1;
        window.S.life.phase = 'work';
        window.S.life.location = 'company';
        window.S.life.view = 'company';
        window.S.life.hour = 11;
        const secId = window.sectorOfDept(ev.dept);
        window.S.life.sector = secId;
        window.S.inbox = [{
          id: 9001, blueLineId: ev.id, blueLineStage: 1, tpl: ev, dept: ev.dept,
          theory: ev.theoryId, theoryBadge: ev.theoryBadge,
          speakerId: ev.speakerId, speakerName: window.activeCharacterName(ev.speakerId),
          location: ev.location, aftermath: ev.aftermath, ceoVariations: ev.ceoVariations,
          urgent: true, state: 'ACTIVE', from: window.activeCharacterName(ev.speakerId),
          title: ev.concept, body: ev.scene,
          opts: ev.opts.map(o => ({ t: o.t, logic: o.logic, outcome: o.outcome, fx: { ...o.fx }, later: o.later })),
          deadline: 35, born: 25
        }];
        if (window.SceneRouter) window.SceneRouter.enter('company');
        if (typeof window.setOfficeCeoSector === 'function') window.setOfficeCeoSector(secId, true);
        window.lastMeetingKey = ''; window.lastLifePhase = ''; window.lastTravelKey = '';
        window.renderAll();
      });
      await page.waitForTimeout(700);
      const decCheck = await page.evaluate(() => {
        const p = document.getElementById('worldPanel');
        const chip = document.querySelector('#meetingPanel .theory-chip');
        const h2El = document.querySelector('#meetingPanel .agenda-item h2');
        const snz = document.querySelector('#meetingPanel .snooze-chip-btn');
        const opts = Array.from(document.querySelectorAll('#meetingPanel .opts button'));
        const overflowEls = Array.from(p.querySelectorAll('*'))
          .filter(el => el.offsetParent !== null && el.clientWidth > 0 && getComputedStyle(el).display !== 'inline' && el.scrollWidth > el.clientWidth + 1)
          .map(el => `${el.tagName}.${el.className}(${el.scrollWidth}>${el.clientWidth})`);
        const chipClipped = !!(chip && chip.innerText.includes('…'));
        const tagClipped = Array.from(p.querySelectorAll('.consistency-tag')).some(el => el.innerText.includes('…'));
        const camEl = document.querySelector('#game .cam-controls');
        const cr = camEl && camEl.offsetParent !== null ? camEl.getBoundingClientRect() : null;
        const bubbleHits = cr ? Array.from(document.querySelectorAll('#worldLabels .wbubble')).filter(b => {
          const br = b.getBoundingClientRect();
          return br.width > 0 && br.right > cr.left && br.left < cr.right && br.bottom > cr.top && br.top < cr.bottom;
        }).length : 0;
        return {
          titleText: (h2El?.innerText || '').trim(),
          internalScroll: p.scrollHeight - p.clientHeight,
          panelH: Math.round(p.getBoundingClientRect().height),
          panelRatio: +(p.getBoundingClientRect().height / window.innerHeight).toFixed(3),
          chipFontPx: chip ? parseFloat(getComputedStyle(chip).fontSize) : 0,
          overflowEls,
          chipClipped,
          tagClipped,
          bubbleHits,
          optCount: opts.length,
          minOptH: opts.reduce((m, b) => Math.min(m, Math.round(b.getBoundingClientRect().height)), 999),
          snoozeH: snz ? Math.round(snz.getBoundingClientRect().height) : 0,
          cam: window.getCameraState(),
          mountedAt: window.__decisionMountedAt || 0,
          debouncedImmediately: (() => {
            if (typeof window.isDecisionTapDebounced !== 'function') return null;
            const prev = window.__decisionMountedAt;
            window.__decisionMountedAt = performance.now();
            const blocked = window.isDecisionTapDebounced({ isTrusted: true });
            window.__decisionMountedAt = prev - 400;
            const allowed = !window.isDecisionTapDebounced({ isTrusted: true });
            window.__decisionMountedAt = prev;
            return blocked && allowed;
          })()
        };
      });
      console.log(`SLICE2C_DECISION [${vp.name}]: ${JSON.stringify(decCheck)}`);
      expect(decCheck.titleText, `No leaked internal ID prefix (${vp.name})`).not.toMatch(/^[A-Z]+-Q\d-\d+/);
      expect(decCheck.internalScroll, `Zero internal scroll on Q1 decision (${vp.name})`).toBeLessThanOrEqual(2);
      expect(decCheck.overflowEls, `Zero horizontal overflow inside worldPanel (${vp.name})`).toEqual([]);
      expect(decCheck.chipClipped, `Zero ellipsis clipping on theory chip (${vp.name})`).toBe(false);
      expect(decCheck.tagClipped, `Zero ellipsis clipping on consistency tags (${vp.name})`).toBe(false);
      expect(decCheck.bubbleHits, `Zero bubble/cam-controls overlap on decision (${vp.name})`).toBe(0);
      expect(decCheck.optCount, 'Max 3 choice buttons in .opts (snooze moved to header)').toBeLessThanOrEqual(3);
      expect(decCheck.minOptH, `Decision choice height >= 48px (${vp.name})`).toBeGreaterThanOrEqual(48);
      expect(decCheck.snoozeH, `Header snooze button >= 44px (${vp.name})`).toBeGreaterThanOrEqual(44);
      expect(decCheck.chipFontPx, `Theory chip >= 12px (${vp.name})`).toBeGreaterThanOrEqual(12);
      expect(decCheck.cam.mode).toBe('EVENT_ZOOM');
      expect(decCheck.mountedAt).toBeGreaterThan(0);
      expect(decCheck.debouncedImmediately, '350ms trusted-tap guard blocks premature tap and allows after 400ms').toBe(true);

      await page.screenshot({ path: path.join(OUT_CAM_DIR, vp.name === 'mobile-390x844' ? 'after-decision-390x844.png' : 'after-decision-360x740.png') });

      if (vp.name === 'mobile-390x844') {
        // Test camReset returns cleanly to OVERVIEW
        await page.locator('#camReset').click();
        await page.waitForTimeout(250);
        const afterReset = await page.evaluate(() => window.getCameraState());
        expect(afterReset.mode).toBe('OVERVIEW');
        expect(afterReset.targetZoom).toBe(1);
        expect(afterReset.targetOffsetY).toBe(0);

        // Test inspectMetricsDialog open + Axe + close
        await page.locator('#inspectMetricsBtn').click();
        await page.waitForTimeout(250);
        const inspOpen = await page.locator('#inspectMetricsDialog[open]').isVisible();
        expect(inspOpen, 'Tapping top bar opens inspectMetricsDialog').toBe(true);
        const inspPerTxt = await page.locator('#inspectPersona').innerText();
        expect(inspPerTxt, 'Selected persona (الوريث الغني) displays in inspect dialog').toContain('الوريث الغني');
        const inspAxe = summarizeAxe(await new AxeBuilder({ page }).analyze());
        console.log(`SLICE2C_INSPECT_AXE [mobile-390x844]: ${JSON.stringify(inspAxe.byImpact)} rules=${inspAxe.rules}`);
        expect(inspAxe.byImpact.critical).toBe(0);
        expect(inspAxe.byImpact.serious).toBe(0);
        expect(inspAxe.byImpact.moderate).toBe(0);
        await page.screenshot({ path: path.join(OUT_CAM_DIR, 'after-inspect-390x844.png') });
        await page.locator('#inspectMetricsDialog [data-close-drawer]').click();
        await page.waitForTimeout(200);

        // Test quiet watch state + FOLLOW camera + after-watch screenshot
        await page.evaluate(() => {
          window.S.inbox = [];
          window.S.telegraphs = [];
          window.S.life.sector = 'ceo';
          if (typeof window.setOfficeCeoSector === 'function') window.setOfficeCeoSector('ceo', true);
          window.lastMeetingKey = ''; window.lastLifePhase = '';
          window.renderAll();
        });
        await page.waitForTimeout(650);
        const watchCheck = await page.evaluate(() => {
          const p = document.getElementById('worldPanel');
          return {
            sheetState: p.getAttribute('data-sheet-state'),
            internalScroll: p.scrollHeight - p.clientHeight,
            panelH: Math.round(p.getBoundingClientRect().height),
            cam: window.getCameraState()
          };
        });
        console.log(`SLICE2C_WATCH [mobile-390x844]: ${JSON.stringify(watchCheck)}`);
        expect(watchCheck.sheetState).toBe('watch');
        expect(watchCheck.internalScroll).toBeLessThanOrEqual(2);
        expect(watchCheck.cam.mode).toBe('FOLLOW');
        await page.screenshot({ path: path.join(OUT_CAM_DIR, 'after-watch-390x844.png') });
      }
    }

    // Auto-flow, non-blocking room walk, and daily story loop check on mobile 390x844
    if (vp.name === 'mobile-390x844') {
      const flowReport = await page.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        window.clearSave(true);
        window.newGame(424242);
        if (typeof window.hideModal === 'function') window.hideModal();
        window.setSpeed(1);
        let guard = 0;
        while (((window.S && window.S.scenario) || document.getElementById('scenarioDone')) && guard < 30) {
          guard++;
          const doneBtn = document.getElementById('scenarioDone');
          if (doneBtn && doneBtn.offsetParent !== null) {
            doneBtn.click();
            await sleep(250);
            break;
          }
          const btns = Array.from(document.querySelectorAll('#lifeActions button')).filter(b => b.offsetParent !== null);
          if (btns.length) btns[0].click();
          await sleep(100);
        }
        await sleep(300);
        const afterDay14 = {
          day: window.S.day,
          phase: window.S.life.phase,
          scenarioActive: !!window.S.scenario,
          speedActiveBtn: (() => {
            const on = document.querySelector('#speedCycleBtn');
            return on ? Number(on.getAttribute('data-speed')) : -1;
          })(),
          scrollExcess: document.documentElement.scrollHeight - window.innerHeight
        };

        const morningBtn = Array.from(document.querySelectorAll('#lifeActions button')).find(b => b.offsetParent !== null);
        if (morningBtn) morningBtn.click();
        await sleep(200);
        if (typeof window.goSector === 'function') window.goSector('fin');
        await sleep(150);
        const wp = document.getElementById('worldPanel');
        const walkCheck = {
          phase: window.S.life.phase,
          sector: window.S.life.sector,
          sectorWalkIsNull: typeof window.sectorWalk === 'undefined' ? true : window.sectorWalk === null,
          scrollExcess: document.documentElement.scrollHeight - window.innerHeight,
          internalScroll: wp ? (wp.scrollHeight - wp.clientHeight) : 0
        };

        if (typeof window.enterPhase === 'function') window.enterPhase('evening');
        window.renderAll && window.renderAll();
        await sleep(150);
        const eveningPhase = window.S.life.phase;
        const threadCue = (document.getElementById('threadCue')?.innerText || '').trim();
        const eveningBtn = Array.from(document.querySelectorAll('#lifeActions button')).find(b => b.offsetParent !== null);
        if (eveningBtn) eveningBtn.click();
        await sleep(150);
        const nightPhase = window.S.life.phase;
        const nightInternalScroll = wp ? (wp.scrollHeight - wp.clientHeight) : 0;
        const sleepBtn = Array.from(document.querySelectorAll('#nightPanel button, #sleepBtn, #lifeActions button'))
          .find(b => b.offsetParent !== null && /نام|يوم جديد/.test(b.innerText));
        if (sleepBtn) sleepBtn.click();
        else if (typeof window.sleepToNextDay === 'function') window.sleepToNextDay();
        await sleep(250);
        const nextDayState = {
          day: window.S.day,
          phase: window.S.life.phase,
          scrollExcess: document.documentElement.scrollHeight - window.innerHeight
        };

        return { afterDay14, walkCheck, eveningPhase, nightPhase, nightInternalScroll, threadCue, nextDayState };
      });
      console.log(`SLICE2C_AUTOFLOW [${vp.name}]: ${JSON.stringify(flowReport)}`);
      expect(flowReport.afterDay14.scenarioActive).toBe(false);
      expect(flowReport.afterDay14.day).toBe(15);
      expect(flowReport.afterDay14.speedActiveBtn).toBeGreaterThan(0);
      expect(flowReport.afterDay14.scrollExcess).toBeLessThanOrEqual(0);
      expect(flowReport.walkCheck.phase).toBe('work');
      expect(flowReport.walkCheck.sectorWalkIsNull).toBe(true);
      expect(flowReport.walkCheck.sector).toBe('fin');
      expect(flowReport.walkCheck.scrollExcess).toBeLessThanOrEqual(0);
      expect(flowReport.walkCheck.internalScroll).toBeLessThanOrEqual(2);
      expect(flowReport.eveningPhase).toBe('evening');
      expect(flowReport.nightPhase).toBe('night');
      expect(flowReport.nightInternalScroll).toBeLessThanOrEqual(2);
      expect(flowReport.nextDayState.day).toBe(16);
      expect(flowReport.nextDayState.phase).toBe('morning');
      expect(flowReport.nextDayState.scrollExcess).toBeLessThanOrEqual(0);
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
