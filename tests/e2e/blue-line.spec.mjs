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
const OUT_DIR = path.join(ROOT, 'test-results', 'blue-line');
const TIMELINE_DIR = path.join(OUT_DIR, 'timeline');
const VIDEO_DIR = path.join(OUT_DIR, 'video');

function ensureDirs() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(TIMELINE_DIR, { recursive: true });
  fs.mkdirSync(VIDEO_DIR, { recursive: true });
}

function summarizeAxe(axeResults) {
  const byImpact = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  for (const v of axeResults.violations) {
    byImpact[v.impact || 'minor'] = (byImpact[v.impact || 'minor'] || 0) + 1;
  }
  return { byImpact, rules: axeResults.violations.map(v => `${v.id}(${v.impact}:${v.nodes.length}:${v.nodes[0]?.target?.join('>') || ''})`).join(', ') || 'none' };
}

test('Blue Line Phase 4: 4-quarter arc, promises, departed staff, owner capital separation & 5x 390x844 screenshots', async ({ browser }) => {
  test.setTimeout(120000);
  ensureDirs();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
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
  await page.waitForTimeout(500);
  await page.locator('#heroName').fill('أحمد');
  await page.locator('#companyName').fill('شركة النيل للمقاولات');
  await page.locator('#startBtn').click();
  await page.locator('#modalBox .focus-btn').first().waitFor({ state: 'visible' });
  await page.locator('#modalBox .focus-btn').first().click();
  await page.waitForTimeout(500);

  // Move to Day 15 work phase cleanly
  await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    let guard = 0;
    while (((window.S && window.S.scenario) || document.getElementById('scenarioDone')) && guard < 30) {
      guard++;
      const doneBtn = document.getElementById('scenarioDone');
      if (doneBtn && doneBtn.offsetParent !== null) { doneBtn.click(); await sleep(150); break; }
      const btns = Array.from(document.querySelectorAll('#lifeActions button')).filter(b => b.offsetParent !== null);
      if (btns.length) btns[0].click();
      await sleep(60);
    }
    if (typeof window.setSpeed === 'function') window.setSpeed(0);
    const mb = Array.from(document.querySelectorAll('#lifeActions button')).find(b => b.offsetParent !== null);
    if (mb) mb.click();
  });
  await page.waitForTimeout(450);

  // Verify strict personal vs company money separation (owner capital injection != revenue)
  const capCheck = await page.evaluate(() => {
    const revBefore = window.S.monthRev;
    const yrBefore = window.S.yearRev;
    const totBefore = window.S.totalRev;
    const cashBefore = window.S.cash;
    const pBefore = window.S.personal.personalCash;
    const entry = window.recordOwnerCapitalInjection(25000, 'تغطية سيولة مؤقتة موثقة');
    return {
      ok: !!entry && entry.type === 'shareholder_loan_separate',
      revSame: window.S.monthRev === revBefore && window.S.yearRev === yrBefore && window.S.totalRev === totBefore,
      cashDelta: Math.round(window.S.cash - cashBefore),
      personalDelta: Math.round(window.S.personal.personalCash - pBefore),
      injCount: window.S.personal.ownerInjections.length
    };
  });
  console.log('BLUE_LINE_OWNER_CAPITAL=' + JSON.stringify(capCheck));
  expect(capCheck.ok).toBe(true);
  expect(capCheck.revSame).toBe(true);
  expect(capCheck.cashDelta).toBe(25000);
  expect(capCheck.personalDelta).toBe(-25000);

  // Verify Promise Memory (family independent from company) + Departed Character rule
  const memCheck = await page.evaluate(() => {
    const pFam1 = window.recordPromise({ domain: 'family', charId: 'family', text: 'عشاء الجمعة', dueInDays: 2 });
    const pFam2 = window.recordPromise({ domain: 'family', charId: 'family', text: 'حفل المدرسة', dueInDays: 3 });
    const famBefore = window.S.life.family;
    window.resolvePromiseStatus(pFam1.id, false);
    window.resolvePromiseStatus(pFam2.id, false);
    const famBroken = window.S.familyMemory.broken;
    const famConf = !!(window.S.familyMemory.pendingConfrontation);

    // Company promise for 'star' -> 2 broken promises trigger departure & fresh replacement
    const s1 = window.recordPromise({ domain: 'company', charId: 'star', text: 'مكافأة مشروع', dueInDays: 2 });
    const s2 = window.recordPromise({ domain: 'company', charId: 'star', text: 'ترقية ربع سنوية', dueInDays: 3 });
    window.resolvePromiseStatus(s1.id, false);
    window.resolvePromiseStatus(s2.id, false);
    const starDeparted = !!(window.S.blueLine.departedChars && window.S.blueLine.departedChars.star);
    const replacementName = window.activeCharacterName('star');
    const repInfo = window.S.blueLine.replacements && window.S.blueLine.replacements.star_alt;
    return {
      famBroken, famConf, famDropped: window.S.life.family < famBefore,
      starDeparted, replacementName, inheritedKnowledge: repInfo ? repInfo.inheritedKnowledge : true,
      companyPromisesUnaffectedByFam: window.S.promises.filter(p => p.domain === 'company' && p.status === 'broken').length
    };
  });
  console.log('BLUE_LINE_MEMORY_AND_DEPARTURE=' + JSON.stringify(memCheck));
  expect(memCheck.famBroken).toBe(2);
  expect(memCheck.famConf).toBe(true);
  expect(memCheck.starDeparted).toBe(true);
  expect(memCheck.inheritedKnowledge).toBe(false);
  expect(memCheck.replacementName).toContain('البديل');

  // Reset pending confrontation & capture Q1, Q2, Q3, Q4 Blue Line events on 390x844
  const quarterIds = [
    { q: 1, id: 'LAW-Q1-01', day: 25, file: 'q1-event-390x844.png' },
    { q: 2, id: 'LAW-Q2-01', day: 115, file: 'q2-event-390x844.png' },
    { q: 3, id: 'LAW-Q3-01', day: 205, file: 'q3-event-390x844.png' },
    { q: 4, id: 'ETH-Q4-01', day: 300, file: 'q4-event-390x844.png' }
  ];

  for (const item of quarterIds) {
    const metrics = await page.evaluate((cfg) => {
      const ev = window.BLUE_LINE_BANK.adminEvents.find(x => x.id === cfg.id);
      if (!ev) return { missing: true };
      window.S.day = cfg.day;
      window.S.quarterInSeason = cfg.q;
      window.S.absoluteQuarter = cfg.q;
      window.S.blueLine.stage = Math.max(window.S.blueLine.stage || 0, cfg.q);
      window.S.life.phase = 'work';
      window.S.life.location = 'company';
      window.S.life.view = 'company';
      window.S.life.hour = 10 + cfg.q;
      const secId = window.sectorOfDept(ev.dept);
      window.S.life.sector = secId;
      window.S.inbox = [{
        id: 9000 + cfg.q,
        blueLineId: ev.id,
        blueLineStage: cfg.q,
        tpl: ev,
        dept: ev.dept,
        theory: ev.theoryId,
        theoryBadge: ev.theoryBadge,
        speakerId: ev.speakerId,
        speakerName: window.activeCharacterName(ev.speakerId),
        location: ev.location,
        aftermath: ev.aftermath,
        ceoVariations: ev.ceoVariations,
        urgent: true,
        state: 'ACTIVE',
        from: window.activeCharacterName(ev.speakerId),
        title: ev.concept,
        body: ev.scene,
        opts: ev.opts.map(o => ({ t: o.t, logic: o.logic, outcome: o.outcome, fx: { ...o.fx }, later: o.later })),
        deadline: cfg.day + 10,
        born: cfg.day
      }];
      if (window.SceneRouter) window.SceneRouter.enter('company');
      if (typeof window.setOfficeCeoSector === 'function') window.setOfficeCeoSector(secId, true);
      window.lastMeetingKey = ''; window.lastLifePhase = ''; window.lastTravelKey = '';
      window.renderAll();

      const cRect = document.getElementById('world').getBoundingClientRect();
      const pEl = document.getElementById('worldPanel');
      const pRect = pEl.getBoundingClientRect();
      const chip = document.querySelector('#meetingPanel .theory-chip');
      const h2El = document.querySelector('#meetingPanel .agenda-item h2');
      const sceneP = document.querySelector('#meetingPanel .agenda-item p');
      const opts = Array.from(document.querySelectorAll('#meetingPanel .opts button'));
      const overflowEls = Array.from(pEl.querySelectorAll('*'))
        .filter(el => el.offsetParent !== null && el.clientWidth > 0 && getComputedStyle(el).display !== 'inline' && el.scrollWidth > el.clientWidth + 1)
        .map(el => `${el.tagName}.${el.className}(${el.scrollWidth}>${el.clientWidth})`);
      const chipClipped = !!(chip && chip.innerText.includes('…'));
      const tagClipped = Array.from(pEl.querySelectorAll('.consistency-tag')).some(el => el.innerText.includes('…'));
      const camEl = document.querySelector('#game .cam-controls');
      const cr = camEl && camEl.offsetParent !== null ? camEl.getBoundingClientRect() : null;
      const bubbleHits = cr ? Array.from(document.querySelectorAll('#worldLabels .wbubble')).filter(b => {
        const br = b.getBoundingClientRect();
        return br.width > 0 && br.right > cr.left && br.left < cr.right && br.bottom > cr.top && br.top < cr.bottom;
      }).length : 0;
      return {
        missing: false,
        titleText: (h2El?.innerText || '').trim(),
        scrollExcess: document.documentElement.scrollHeight - window.innerHeight,
        panelInternalScroll: pEl.scrollHeight - pEl.clientHeight,
        canvasRatio: +(cRect.height / window.innerHeight).toFixed(3),
        visibleSceneAboveSheetRatio: +((pRect.top - cRect.top) / window.innerHeight).toFixed(3),
        hasTheoryChip: !!chip,
        theoryChipText: chip ? chip.innerText.trim() : '',
        overflowEls,
        chipClipped,
        tagClipped,
        bubbleHits,
        sceneFontPx: sceneP ? parseFloat(getComputedStyle(sceneP).fontSize) : 0,
        minOptH: opts.reduce((m, b) => Math.min(m, Math.round(b.getBoundingClientRect().height)), 999),
        sceneChars: (sceneP?.innerText || '').trim().length,
        maxChoiceChars: opts.reduce((m, b) => Math.max(m, b.innerText.replace(/\s+/g, ' ').trim().length), 0),
        visibleChars: document.getElementById('game').innerText.replace(/\s+/g, ' ').trim().length
      };
    }, item);

    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT_DIR, item.file) });
    const axe = summarizeAxe(await new AxeBuilder({ page }).analyze());
    console.log(`BLUE_LINE_Q${item.q} [${item.id}]: ${JSON.stringify(metrics)} axe=${JSON.stringify(axe.byImpact)} rules=${axe.rules}`);

    expect(metrics.missing).toBe(false);
    expect(metrics.titleText, `No leaked internal ID in title on ${item.id}`).not.toMatch(/^[A-Z]+-Q\d-\d+/);
    expect(metrics.hasTheoryChip, `Theory chip must be visible on ${item.id}`).toBe(true);
    expect(metrics.overflowEls, `Zero horizontal overflow inside worldPanel on ${item.id}`).toEqual([]);
    expect(metrics.chipClipped, `Zero ellipsis clipping on theory chip (${item.id})`).toBe(false);
    expect(metrics.tagClipped, `Zero ellipsis clipping on consistency tags (${item.id})`).toBe(false);
    expect(metrics.bubbleHits, `Zero bubble/cam-controls overlap on ${item.id}`).toBe(0);
    expect(metrics.scrollExcess, `Zero excess scroll on ${item.id}`).toBeLessThanOrEqual(0);
    expect(metrics.panelInternalScroll, `Zero internal scroll on ${item.id}`).toBeLessThanOrEqual(2);
    expect(metrics.canvasRatio, `Full-bleed canvas >= 80% on ${item.id}`).toBeGreaterThanOrEqual(0.80);
    expect(metrics.visibleSceneAboveSheetRatio, `Visible zoomed 3D scene above sheet >= 36% on ${item.id}`).toBeGreaterThanOrEqual(0.36);
    expect(metrics.sceneFontPx, `Scene font >= 14.5px on ${item.id}`).toBeGreaterThanOrEqual(14.5);
    expect(metrics.minOptH, `Choice button height >= 48px on ${item.id}`).toBeGreaterThanOrEqual(48);
    expect(metrics.maxChoiceChars, `Choice <= 85 chars on ${item.id}`).toBeLessThanOrEqual(85);
    expect(metrics.visibleChars, `Total visible chars <= 850 on ${item.id}`).toBeLessThanOrEqual(850);
    expect(axe.byImpact.critical).toBe(0);
    expect(axe.byImpact.serious).toBe(0);
    expect(axe.byImpact.moderate).toBe(0);
  }

  // Also verify real spawnDecision(true) in Season 1 picks a Blue Line event with NO leaked ID in title
  const spawnedCheck = await page.evaluate(() => {
    window.S.day = 20;
    window.S.quarterInSeason = 1;
    window.S.absoluteQuarter = 1;
    window.S.seasonNumber = 1;
    window.S.inbox = [];
    window.S.telegraphs = [];
    window.S.blueLine.seenIds = {};
    window.spawnDecision(true);
    const d = window.S.inbox[0];
    return d ? { blueLineId: d.blueLineId || null, title: d.title } : null;
  });
  console.log('BLUE_LINE_REAL_SPAWN=' + JSON.stringify(spawnedCheck));
  expect(spawnedCheck && spawnedCheck.blueLineId, 'Real spawnDecision(true) in S1 must pull Blue Line event').toBeTruthy();
  expect(spawnedCheck.title, 'Real spawned decision title must not leak internal ID').not.toMatch(/^[A-Z]+-Q\d-\d+/);

  // Test opening optional theory modal on Q4 card
  await page.locator('#meetingPanel .theory-chip').click();
  await page.waitForTimeout(300);
  const modalVisible = await page.locator('#modalBox[open]').isVisible();
  expect(modalVisible, 'Clicking theory chip opens optional theory modal').toBe(true);
  await page.locator('#modalOk').click();
  await page.waitForTimeout(250);

  // Capture personal life moment screenshot on 390x844
  const lifeMetrics = await page.evaluate(() => {
    const ev = window.BLUE_LINE_BANK.lifeEvents[0]; // LIFE-Q1-01
    window.S.day = 30;
    window.S.quarterInSeason = 1;
    window.S.life.phase = 'evening';
    window.S.life.location = 'home';
    window.S.life.view = 'home';
    window.S.life.hour = 19.0;
    window.S.familyMemory.pendingConfrontation = {
      promiseId: 'PRM-DEMO',
      text: 'عشاء الجمعة',
      day: 30,
      scene: ev.scene
    };
    if (window.SceneRouter) window.SceneRouter.enter('home');
    window.lastLifePhase = ''; window.lastTravelKey = ''; window.lastMeetingKey = '';
    window.renderAll();
    const lsEl = document.getElementById('lifeScene');
    const old = document.getElementById('lifeTheoryChip');
    if (old) old.remove();
    const div = document.createElement('div');
    div.id = 'lifeTheoryChip';
    div.innerHTML = `<button type="button" class="theory-chip" data-open-theory="${ev.theoryId}"><b>📘 تكلفة الفرصة البديلة</b><span>— اختيار وقت للعمل له ثمن في البيت</span></button>`;
    lsEl.parentNode.appendChild(div);
    return {
      id: ev.id,
      scrollExcess: document.documentElement.scrollHeight - window.innerHeight,
      visibleChars: document.getElementById('game').innerText.replace(/\s+/g, ' ').trim().length
    };
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT_DIR, 'life-moment-390x844.png') });
  console.log('BLUE_LINE_LIFE=' + JSON.stringify(lifeMetrics));
  expect(lifeMetrics.scrollExcess).toBeLessThanOrEqual(0);
  expect(lifeMetrics.visibleChars).toBeLessThanOrEqual(850);
  // Slice 4 Curriculum & Mastery Check (40 active theories, 60 objectives, 15 life, 15 mastery = 168 total)
  const curDir = path.join(ROOT, 'test-results', 'curriculum');
  fs.mkdirSync(curDir, { recursive: true });
  const curMetrics = await page.evaluate(() => {
    const mastEv = window.CURRICULUM_MASTERY_EVENTS[0];
    const mockDec = {
      id: 9901, blueLineId: mastEv.id, masteryId: mastEv.id, objectiveId: mastEv.objectiveId,
      isMasteryRetest: true, theory: mastEv.theoryId, dept: mastEv.dept
    };
    window.recordCurriculumProgress(mockDec);
    window.recordCurriculumProgress({ id: 9902, blueLineId: 'FIN-Q1-01', theory: 'wc', dept: 'fin' });
    return {
      active40: (window.ACTIVE_THEORIES_40 || []).length,
      objectives60: (window.MBA_OBJECTIVES || []).length,
      mastery15: (window.CURRICULUM_MASTERY_EVENTS || []).length,
      life15: (window.BLUE_LINE_BANK.lifeEvents || []).length,
      masteredCount: Object.keys(window.S.curriculum.masteredTheories || {}).length,
      objectivesDoneCount: Object.keys(window.S.curriculum.objectivesDone || {}).length
    };
  });
  console.log('SLICE4_CURRICULUM_CHECK=' + JSON.stringify(curMetrics));
  expect(curMetrics.active40).toBe(40);
  expect(curMetrics.objectives60).toBe(60);
  expect(curMetrics.mastery15).toBe(15);
  expect(curMetrics.life15).toBe(15);
  expect(curMetrics.masteredCount).toBeGreaterThanOrEqual(1);
  expect(curMetrics.objectivesDoneCount).toBeGreaterThanOrEqual(2);

  // Open Journey Drawer -> verify 40 rendered theory cards -> Axe 0/0/0/0 -> click rich card
  await page.locator('[data-drawer="journeyDrawer"]').click();
  await page.waitForTimeout(300);
  const renderedCards = await page.locator('#theories .theory').count();
  expect(renderedCards, 'Journey drawer renders all 40 active theory cards').toBe(40);
  const journeyAxe = summarizeAxe(await new AxeBuilder({ page }).analyze());
  console.log(`SLICE4_JOURNEY_AXE=${JSON.stringify(journeyAxe.byImpact)} rules=${journeyAxe.rules}`);
  expect(journeyAxe.byImpact.critical).toBe(0);
  expect(journeyAxe.byImpact.serious).toBe(0);
  expect(journeyAxe.byImpact.moderate).toBe(0);
  await page.screenshot({ path: path.join(curDir, 'journey-40-theories-390x844.png') });

  await page.locator('#theories button.theory.got').first().click();
  await page.waitForTimeout(300);
  const richTxt = await page.locator('#modalBox').innerText();
  expect(richTxt).toContain('الدليل الواقعي');
  expect(richTxt).toContain('حدود النظرية');
  expect(richTxt).toContain('سوء الاستخدام الشائع');
  expect(richTxt).toContain('في سوق المقاولات');
  const richAxe = summarizeAxe(await new AxeBuilder({ page }).analyze());
  console.log(`SLICE4_RICH_CARD_AXE=${JSON.stringify(richAxe.byImpact)} rules=${richAxe.rules}`);
  expect(richAxe.byImpact.critical).toBe(0);
  expect(richAxe.byImpact.serious).toBe(0);
  expect(richAxe.byImpact.moderate).toBe(0);
  await page.screenshot({ path: path.join(curDir, 'rich-theory-card-390x844.png') });
  await page.locator('#modalOk').click();
  await page.waitForTimeout(200);
  if (await page.locator('#journeyDrawer[open]').isVisible()) {
    await page.locator('#journeyDrawer [data-close-drawer]').click();
    await page.waitForTimeout(200);
  }

  expect(errors).toEqual([]);
  await context.close();
});

test('Blue Line day walkthrough video & timestamped timeline (390x844)', async ({ browser }) => {
  test.setTimeout(150000);
  ensureDirs();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
    recordVideo: { dir: VIDEO_DIR, size: { width: 390, height: 844 } }
  });
  const page = await context.newPage();
  const video = page.video();
  const t0 = Date.now();
  const snap = async (label) => {
    const sec = ((Date.now() - t0) / 1000).toFixed(1).padStart(4, '0');
    await page.screenshot({ path: path.join(TIMELINE_DIR, `t=${sec}s-${label}.png`) });
  };

  await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
  await page.locator('#heroName').fill('أحمد');
  await page.locator('#companyName').fill('شركة النيل للمقاولات');
  await page.locator('#startBtn').click();
  await page.locator('#modalBox .focus-btn').first().waitFor({ state: 'visible' });
  await page.locator('#modalBox .focus-btn').first().click();
  await page.waitForTimeout(5500);
  await snap('morning-home');

  // Complete Day 14 -> Day 15 morning
  await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    let guard = 0;
    while (((window.S && window.S.scenario) || document.getElementById('scenarioDone')) && guard < 30) {
      guard++;
      const doneBtn = document.getElementById('scenarioDone');
      if (doneBtn && doneBtn.offsetParent !== null) { doneBtn.click(); await sleep(150); break; }
      const btns = Array.from(document.querySelectorAll('#lifeActions button')).filter(b => b.offsetParent !== null);
      if (btns.length) btns[0].click();
      await sleep(70);
    }
    if (typeof window.setSpeed === 'function') window.setSpeed(0);
  });
  await page.waitForTimeout(6000);
  await snap('day15-morning');

  // Enter work phase with a real Blue Line Q1 event + visible theory chip
  await page.evaluate(() => {
    const mb = Array.from(document.querySelectorAll('#lifeActions button')).find(b => b.offsetParent !== null);
    if (mb) mb.click();
  });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const ev = window.BLUE_LINE_BANK.adminEvents.find(x => x.id === 'LAW-Q1-01');
    window.S.life.phase = 'work';
    window.S.life.location = 'company';
    window.S.life.view = 'company';
    window.S.life.sector = window.sectorOfDept(ev.dept);
    window.S.life.hour = 10.5;
    window.S.inbox = [{
      id: 9501, blueLineId: ev.id, blueLineStage: 1, tpl: ev, dept: ev.dept,
      theory: ev.theoryId, theoryBadge: ev.theoryBadge,
      speakerId: ev.speakerId, speakerName: window.activeCharacterName(ev.speakerId),
      location: ev.location, aftermath: ev.aftermath, ceoVariations: ev.ceoVariations,
      urgent: true, state: 'ACTIVE', from: window.activeCharacterName(ev.speakerId),
      title: ev.concept, body: ev.scene,
      opts: ev.opts.map(o => ({ t: o.t, logic: o.logic, outcome: o.outcome, fx: { ...o.fx }, later: o.later, promise: o.promise })),
      deadline: window.S.day + 10, born: window.S.day
    }];
    if (window.SceneRouter) window.SceneRouter.enter('company');
    if (typeof window.setOfficeCeoSector === 'function') window.setOfficeCeoSector(window.S.life.sector, true);
    window.lastMeetingKey = ''; window.lastLifePhase = ''; window.lastTravelKey = '';
    window.renderAll();
  });
  await page.waitForTimeout(7500);
  await snap('work-blueline-decision');

  // Open optional theory card briefly
  await page.locator('#meetingPanel .theory-chip').click();
  await page.waitForTimeout(5500);
  await snap('theory-card-open');
  await page.locator('#modalOk').click();
  await page.waitForTimeout(3000);

  // Pick choice -> outcome -> evening home -> night -> sleep
  await page.locator('#meetingPanel .opts button').first().click();
  await page.waitForTimeout(5500);
  await snap('post-decision');

  await page.evaluate(() => {
    window.recordPromise({ domain: 'family', charId: 'family', text: 'عشاء البيت الليلة', dueInDays: 1 });
    window.enterPhase('evening');
    window.renderAll();
  });
  await page.waitForTimeout(6000);
  await snap('evening-home');

  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('#lifeActions button')).find(x => x.offsetParent !== null);
    if (b) b.click();
    window.renderAll();
  });
  await page.waitForTimeout(5500);
  await snap('night-recap');

  const elapsedMs = Date.now() - t0;
  await context.close();

  if (video) {
    const vPath = await video.path();
    const dest = path.join(OUT_DIR, 'blue-line-day-walkthrough-390x844.webm');
    if (vPath && fs.existsSync(vPath)) {
      fs.copyFileSync(vPath, dest);
      const sz = fs.statSync(dest).size;
      console.log(`BLUE_LINE_VIDEO_SAVED=${dest} bytes=${sz} elapsedMs=${elapsedMs}`);
    }
  }
});
