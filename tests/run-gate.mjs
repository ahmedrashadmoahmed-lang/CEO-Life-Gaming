import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findChrome, getHeadlessChromeArgs } from '../scripts/chrome-finder.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = findChrome();
const TARGET_FILE = path.join(ROOT, 'dist', 'ten-years-ceo-standalone.html');
if (!fs.existsSync(TARGET_FILE)) {
  throw new Error(`Build output missing at ${TARGET_FILE} — run "npm run build" first.`);
}
const TARGET_URL = pathToFileURL(TARGET_FILE).href;
const SHOT_DIR = process.env.SHOT_DIR
  ? path.resolve(process.env.SHOT_DIR)
  : path.join(ROOT, 'test-results', 'screenshots');

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function launchBrowser(port, opts = {}) {
  const udd = fs.mkdtempSync(path.join(os.tmpdir(), 'tyceo-3d-'));
  const proc = spawn(
    CHROME,
    getHeadlessChromeArgs(port, udd, [
      '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader',
      '--use-gl=angle', '--use-angle=swiftshader',
      '--autoplay-policy=no-user-gesture-required', 'about:blank'
    ]),
    { stdio: 'ignore' }
  );

  let list;
  for (let i = 0; i < 50; i++) {
    try {
      list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      if (list.find(t => t.type === 'page')) break;
    } catch (_) {}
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

  let id = 0;
  const pending = new Map();
  const events = [];
  ws.onmessage = m => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
    } else if (msg.method) {
      events.push(msg);
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params }));
  });

  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Network.enable');

  if (opts.mobile) {
    await send('Emulation.setDeviceMetricsOverride', {
      width: opts.width || 390, height: opts.height || 844, deviceScaleFactor: 2, mobile: true
    });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  } else {
    await send('Emulation.setDeviceMetricsOverride', {
      width: opts.width || 1280, height: opts.height || 900, deviceScaleFactor: 1, mobile: false
    });
  }
  if (opts.reducedMotion) {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  }

  const evaluate = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, timeout: 3600000 });
    if (r.exceptionDetails) throw new Error('EVAL: ' + JSON.stringify(r.exceptionDetails).slice(0, 600));
    return r.result.value;
  };
  const shot = async file => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
  };
  const errors = () => events.filter(e =>
    e.method === 'Runtime.exceptionThrown' ||
    (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') ||
    (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error')
  );
  const externalReqs = () => events
    .filter(e => e.method === 'Network.requestWillBeSent')
    .map(e => e.params.request.url)
    .filter(u => !u.startsWith('file:') && !u.startsWith('data:') && !u.startsWith('blob:'));
  const close = async () => {
    try { ws.close(); } catch (_) {}
    proc.kill();
    await sleep(200);
    try { fs.rmSync(udd, { recursive: true, force: true }); } catch (_) {}
  };

  await send('Page.navigate', { url: TARGET_URL });
  await sleep(1300);
  return { send, evaluate, shot, errors, externalReqs, close };
}

const BOT_CODE = `
window.__v3bot = (function(){
  var ORIG = {};
  var STUBS = ['renderAll','renderLife','renderInbox','renderCausalLedger','persistSave','toast','celebrate','sayBubble','renderPersonalWallet','renderTheories','renderLog','renderKpis','renderMap','renderProjects','renderCalendar','drawChart','renderChars','renderStage','renderRoadmap','renderLevers','renderSectorMeeting'];
  function setFast(on){
    STUBS.forEach(function(n){
      if(typeof window[n] !== 'function') return;
      if(on){ if(!ORIG[n]) ORIG[n]=window[n]; window[n]=function(){}; }
      else if(ORIG[n]){ window[n]=ORIG[n]; }
    });
    if(on){ if(!ORIG.reducedMotion) ORIG.reducedMotion=window.reducedMotion; window.reducedMotion=function(){return true;}; }
    else if(ORIG.reducedMotion) window.reducedMotion=ORIG.reducedMotion;
  }
  var brs = 1;
  function brand(){ brs = (brs*1103515245 + 12345) & 0x7fffffff; return brs/0x7fffffff; }
  function cashOf(o){
    var c=(o.fx&&o.fx.cash)||0;
    if(o.later&&o.later.fx&&o.later.fx.cash) c+=o.later.fx.cash;
    (o.laterList||[]).forEach(function(l){ if(l.fx&&l.fx.cash) c+=l.fx.cash; });
    if(o.chance!=null && o.failFx && o.failFx.cash) c+=(1-o.chance)*o.failFx.cash;
    if(o.chance!=null && o.okFx && o.okFx.cash) c+=o.chance*o.okFx.cash;
    if(o.conditionalLater){ var a=o.conditionalLater.strong.fx.cash||0, b=o.conditionalLater.weak.fx.cash||0; c+=(a+b)/2; }
    return c;
  }
  function debtOf(o){ return (o.fx&&o.fx.debt)||0; }
  function softOf(o){
    function s(fx){ if(!fx) return 0; return (fx.morale||0)+(fx.rep||0)+(fx.quality||0)+(fx.sat||0)+(fx.trust||0)+2*(fx.share||0); }
    var v=s(o.fx); if(o.later) v+=s(o.later.fx); (o.laterList||[]).forEach(function(l){ v+=s(l.fx); });
    if(o.chance!=null && o.failFx) v+=(1-o.chance)*s(o.failFx);
    if(o.chance!=null && o.okFx) v+=o.chance*s(o.okFx);
    return v;
  }
  function pickDecision(d, strat){
    var n=d.opts.length;
    if(strat==='first') return 0;
    if(strat==='last') return n-1;
    if(strat==='random') return Math.floor(brand()*n);
    var best=0, bv=-1e18;
    d.opts.forEach(function(o,i){
      var v;
      if(strat==='cash') v = cashOf(o);
      else if(strat==='soft') v = softOf(o);
      else if(strat==='disciplined') v = cashOf(o)/16000 + softOf(o)*1.1 - debtOf(o)/8000;
      else if(strat==='workaholic') v = cashOf(o)/14000 + ((o.fx&&o.fx.share)||0)*6;
      else v = cashOf(o)/14000 + softOf(o); // balanced
      if(v>bv){ bv=v; best=i; }
    });
    return best;
  }
  function pickStoryChoice(st, strat){
    if(!st || !st.choices.length) return 0;
    if(strat==='first' || strat==='ignore') return 0;
    if(strat==='random') return Math.floor(brand()*st.choices.length);
    for(var i=0;i<st.choices.length;i++){
      var c = storyChoiceAt(st, i);
      if(strat==='workaholic' && (c.overtime || /شغل|انزل|اعتذر|موبايل|سيولة/.test(c.title))) return i;
      if((strat==='balanced' || strat==='disciplined') && !c.overtime && /عائلة|فطار|نوم|راحة|عشاء|أطفال/.test(c.title) && (S.life.energy<72 || S.life.stress>55 || S.life.family<60)) return i;
    }
    return Math.floor(brand()*st.choices.length);
  }
  function handleModal(strat, stats, targetSeasons){
    var box=document.getElementById('modalBox');
    for(var guard=0; guard<12 && modalOpen && !S.over; guard++){
      if(S.awaitingSeasonTransition){
        if((S.seasonCompleted||0) < targetSeasons){
          var nb=document.getElementById('continueNextSeason');
          if(nb){ nb.click(); stats.clicks++; continue; }
          hideModal(); transitionToNextSeason(); stats.clicks++; continue;
        }
        return true; // target season completed cleanly
      }
      var ids=['scenarioDone','boardNext','boardFinish','modalOk','goalEventCancel','dividendCancel','drawingCancel','valveCancel','clearSaveNo'];
      var clicked=false;
      for(var i=0;i<ids.length;i++){ var b=document.getElementById(ids[i]); if(b){ b.click(); clicked=true; stats.clicks++; break; } }
      if(!clicked){
        var fb=box.querySelectorAll('.focus-btn');
        if(fb.length){
          var k = 0;
          if(strat==='disciplined'){
            for(var fi=0;fi<fb.length;fi++) if(fb[fi].getAttribute('data-focus')===(S.cash<payroll()?'liquidity':'quality')) k=fi;
          } else if(strat!=='first') k = Math.floor(brand()*fb.length);
          fb[k].click(); stats.clicks++; clicked=true;
        }
      }
      if(!clicked){ var any=box.querySelector('button:not(#modalRestart):not(#modalCopyReport)'); if(any){ any.click(); stats.clicks++; } else { hideModal(); } }
    }
    return !!S.awaitingSeasonTransition && (S.seasonCompleted||0) >= targetSeasons;
  }
  function run(seed, strat, targetSeasons){
    targetSeasons = targetSeasons || 1;
    brs=(seed*7919)|0 || 1;
    var stats={seed:seed, strat:strat, targetSeasons:targetSeasons, clicks:0, decisions:0, energyHigh:0, days:0, errors:[]};
    try{
      clearSave(true);
      selectedDiff = DIFFS[1]; // manager
      document.getElementById('companyName').value='Bot Co';
      newGame(seed);
      handleModal(strat, stats, targetSeasons);
      var guard=0;
      while(S.scenario && guard++<20){ doScenarioChoice(strat==='first'?0:Math.floor(brand()*3)); stats.clicks++; handleModal(strat, stats, targetSeasons); }
      handleModal(strat, stats, targetSeasons);
      var loops=0, maxLoops = 20000 * targetSeasons;
      while(!S.over && loops++<maxLoops){
        if(modalOpen){
          if(handleModal(strat, stats, targetSeasons)) break;
          continue;
        }
        if(S.awaitingSeasonTransition){
          if((S.seasonCompleted||0) >= targetSeasons) break;
          transitionToNextSeason();
          continue;
        }
        var ph=S.life.phase;
        if(ph==='morning'||ph==='weekend'||ph==='evening'){
          var st=currentStory();
          doStoryChoice(pickStoryChoice(st, strat)); stats.clicks++;
        } else if(ph==='work'){
          if(strat==='disciplined' && S.debt>200000 && S.cash>payroll()*1.35){
            var repAmt=Math.min(200000, S.debt, S.cash-payroll());
            if(repAmt>=100000){ S.cash-=repAmt; S.debt-=repAmt; S.trust=clamp(S.trust+2,0,100); }
          }
          if(strat!=='ignore'){
            if(strat==='balanced' || strat==='disciplined' || strat==='soft'){
              var tg=S.telegraphs.slice(0,2);
              for(var t=0;t<tg.length && S.life.phase==='work';t++){
                var sid=sectorOfDept(tg[t].dept);
                if(goSector(sid,true)){ stats.clicks++; doEarlyIntervention(tg[t].id); stats.clicks++; }
              }
            }
            var safety=0;
            while(S.inbox.length && S.life.phase==='work' && !S.over && !modalOpen && safety++<8){
              var d=S.inbox[0]; var sid2=sectorOfDept(d.dept);
              if(!presentInSector(sid2)){ if(!goSector(sid2,true)) break; stats.clicks++; }
              var before=S.inbox.length;
              doMeetingChoice(d.id, pickDecision(d, strat)); stats.clicks++;
              if(S.inbox.length<before) stats.decisions++; else break;
            }
            if(strat==='workaholic' && S.life.phase==='work' && !S.over && !modalOpen){
              // Push extra hours into overtime every workday
              advanceTime(Math.max(0.5, 21.5 - S.life.hour));
              if(S.life.phase==='work') enterPhase('evening');
              stats.clicks++;
            }
          }
          if(S.over) break;
          if(!modalOpen && S.life.phase==='work'){ advanceTime(Math.max(0.1, 18-S.life.hour)); stats.clicks++; }
        } else if(ph==='night'){
          sleepToNextDay(); stats.clicks++;
          stats.days++;
          if(S.life.energy>=97) stats.energyHigh++;
        } else { stats.errors.push('unknown phase '+ph); break; }
      }
      if(modalOpen && !S.over) handleModal(strat, stats, targetSeasons);
    }catch(e){ stats.errors.push(String(e && e.stack || e).slice(0,400)); }
    stats.endingId=S.endingId; stats.finalDay=S.day; stats.cash=Math.round(S.cash); stats.debt=Math.round(S.debt);
    stats.val=Math.round(valuation()); stats.life=lifeScoreOf(); stats.burnouts=S.burnoutCount;
    stats.rngState=S.rngState; stats.seasonCompleted=S.seasonCompleted||0;
    stats.seasonHistoryLen=Array.isArray(S.seasonHistory)?S.seasonHistory.length:0;
    var blSeen=(S.blueLine && S.blueLine.seenIds) ? Object.keys(S.blueLine.seenIds) : [];
    var blCourseSet={}, blQuarterSet={};
    if(typeof BLUE_LINE_BANK!=='undefined' && Array.isArray(BLUE_LINE_BANK.adminEvents)){
      var blById={};
      BLUE_LINE_BANK.adminEvents.forEach(function(ev){ blById[ev.id]=ev; });
      blSeen.forEach(function(id){
        var ev=blById[id];
        if(ev){ blCourseSet[ev.course]=1; blQuarterSet[ev.quarter]=1; }
      });
    }
    stats.blEvents=blSeen.length;
    stats.blCourses=Object.keys(blCourseSet).length;
    stats.blQuarters=Object.keys(blQuarterSet).length;
    stats.blAll4Q=(stats.blQuarters===4);
    return stats;
  }
  function runBatch(strat, count, targetSeasons){
    targetSeasons = targetSeasons || 1;
    var ends={}, completed=0, burnoutsAny=0, energyPinned=0, errs=0, sumCash=0, sumVal=0, sumDays=0, sumLife=0;
    var sumBlEvents=0, sumBlCourses=0, completedAll4Q=0;
    for(var i=0;i<count;i++){
      var r=run(2000 + i*7919, strat, targetSeasons);
      ends[r.endingId]=(ends[r.endingId]||0)+1;
      var done = (r.seasonCompleted >= targetSeasons || r.finalDay > targetSeasons*360);
      if(done){ completed++; if(r.blAll4Q) completedAll4Q++; }
      if(r.burnouts>0) burnoutsAny++;
      if(r.days>0 && r.energyHigh/r.days>0.35) energyPinned++;
      if(r.errors.length) errs++;
      sumCash+=r.cash; sumVal+=r.val; sumDays+=r.finalDay; sumLife+=r.life;
      sumBlEvents+=(r.blEvents||0); sumBlCourses+=(r.blCourses||0);
    }
    return {
      completed: completed,
      count: count,
      completedPct: Math.round(100*completed/count),
      legendaryPct: Math.round(100*(ends.legendary_ceo||0)/count),
      burnoutsAnyPct: Math.round(100*burnoutsAny/count),
      energyPinnedPct: Math.round(100*energyPinned/count),
      avgCash: Math.round(sumCash/count),
      avgVal: Math.round(sumVal/count),
      avgDay: Math.round(sumDays/count),
      avgLife: Math.round(sumLife/count),
      avgBlEvents: +(sumBlEvents/count).toFixed(1),
      avgBlCourses: +(sumBlCourses/count).toFixed(1),
      completedAll4QPct: completed ? Math.round(100*completedAll4Q/completed) : 0,
      errs: errs,
      ends: ends
    };
  }
  return {run:run, runBatch:runBatch, setFast:setFast};
})();
true;
`;

(async () => {
  const gateStartMs = Date.now();
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  let failures = 0;
  const assert = (cond, msg) => {
    if (!cond) { console.error('FAIL:', msg); failures++; }
    else console.log('PASS:', msg);
  };

  // PART 1: Mobile Portrait & Landscape UX + Functional Acceptance Suite (skip with --sim-only)
  if (!process.argv.includes('--sim-only')) {
  const uiStartMs = Date.now();
  console.log('\n=== PART 1: Mobile UI, Native Dialogs, Back-Button & Save/Board Gate ===');
  const mob = await launchBrowser(9610 + Math.floor(Math.random() * 100), { mobile: true, width: 390, height: 844 });
  await mob.shot(path.join(SHOT_DIR, '01-start-v3.png'));

  const startMetrics = await mob.evaluate(`JSON.stringify({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
    sh: document.documentElement.scrollHeight,
    btnBottom: document.getElementById('startBtn').getBoundingClientRect().bottom
  })`);
  const sm = JSON.parse(startMetrics);
  console.log('Start Screen metrics:', sm);
  assert(sm.sw <= sm.cw, `Portrait start screen has zero horizontal overflow (${sm.sw} <= ${sm.cw})`);
  assert(sm.btnBottom <= 844, `Start button is visible above the fold on 390x844 (${Math.round(sm.btnBottom)}px <= 844px)`);

  await mob.evaluate(`document.getElementById('heroName').value='أحمد'; document.getElementById('companyName').value='مجموعة النيل'; document.getElementById('startBtn').click(); true`);
  await sleep(600);
  const modalState = JSON.parse(await mob.evaluate(`JSON.stringify({
    tag: document.getElementById('modalBox').tagName,
    open: document.getElementById('modalBox').open,
    backBlocked: window.__handleAppBack() && modalOpen
  })`));
  assert(modalState.tag === 'DIALOG' && modalState.open, 'Game modals use native <dialog>.showModal()');
  assert(modalState.backBlocked, 'Mandatory Focus/Board dialog cannot be bypassed via back button');

  await mob.evaluate(`document.querySelector('#modalBox .focus-btn').click(); true`);
  await sleep(1100);
  await mob.shot(path.join(SHOT_DIR, '02-home-3d-mobile.png'));

  const gameMetrics = JSON.parse(await mob.evaluate(`JSON.stringify({
    topbarH: document.querySelector('.topbar').getBoundingClientRect().height,
    hudBottom: document.getElementById('hudDock').getBoundingClientRect().bottom,
    canvasTop: document.getElementById('world').getBoundingClientRect().top,
    hudInsideCanvas: !!document.getElementById('worldWrap').querySelector('#worldHud, #worldClock, #companyStrip'),
    hasThree: typeof window.THREE !== 'undefined',
    hasWebGL: !!(WORLD && WORLD.three && WORLD.three.renderer),
    actionsTop: document.getElementById('lifeActions').getBoundingClientRect().top,
    firstChoiceBottom: document.querySelector('#lifeActions button').getBoundingClientRect().bottom
  })`));
  console.log('Gameplay portrait metrics:', gameMetrics);
  assert(gameMetrics.hasThree, 'Three.js library bundled and loaded offline');
  assert(gameMetrics.hasWebGL, 'WebGL 3D renderer initialized cleanly');
  assert(!gameMetrics.hudInsideCanvas, 'Zero HUD/clock/telemetry panels inside 3D .world-wrap');
  assert(gameMetrics.hudBottom <= gameMetrics.canvasTop + 2, `HUD dock strictly ABOVE 3D canvas (hudBottom=${Math.round(gameMetrics.hudBottom)} <= canvasTop=${Math.round(gameMetrics.canvasTop)})`);
  assert(gameMetrics.topbarH <= 96, `Single-row topbar stays compact (${Math.round(gameMetrics.topbarH)}px <= 96px)`);
  assert(gameMetrics.actionsTop < 844, `Story/Decision choices appear above the fold on 390x844 (top=${Math.round(gameMetrics.actionsTop)}px)`);

  // Complete Day-14 scenario -> Day 15 Work & Office 3D
  await mob.evaluate(`while(S.scenario){ doScenarioChoice(0); } var b=document.getElementById('scenarioDone'); if(b) b.click(); true`);
  await sleep(600);
  await mob.evaluate(`doStoryChoice(0); true`);
  await sleep(1100);
  await mob.shot(path.join(SHOT_DIR, '04-office-3d-mobile.png'));

  // Back button from interior -> City 3D view
  const backToCityOk = await mob.evaluate(`(function(){
    var before = S.life.view;
    var handled = window.__handleAppBack();
    return before !== 'city' && handled && S.life.view === 'city';
  })()`);
  assert(backToCityOk, 'Android back handler exits interior view to SimCity district');
  await sleep(900);
  await mob.shot(path.join(SHOT_DIR, '05-city-3d-mobile.png'));

  // Site 3D close-up shot
  await mob.evaluate(`setView('site1'); true`);
  await sleep(900);
  await mob.shot(path.join(SHOT_DIR, '06-site-3d-mobile.png'));

  // Desktop 1280x800 side-by-side 3D screenshots (City + Office + Home)
  await mob.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await mob.evaluate(`setView('company'); true`);
  await sleep(1000);
  const deskMetrics = JSON.parse(await mob.evaluate(`JSON.stringify({
    hudBottom: document.getElementById('hudDock').getBoundingClientRect().bottom,
    canvasTop: document.getElementById('world').getBoundingClientRect().top,
    sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth
  })`));
  assert(deskMetrics.hudBottom <= deskMetrics.canvasTop + 2, `Desktop HUD strictly above 3D canvas (${Math.round(deskMetrics.hudBottom)} <= ${Math.round(deskMetrics.canvasTop)})`);
  assert(deskMetrics.sw <= deskMetrics.cw, `Desktop 1280x800 zero horizontal overflow (${deskMetrics.sw} <= ${deskMetrics.cw})`);
  await mob.shot(path.join(SHOT_DIR, '07-office-3d-desktop.png'));
  await mob.evaluate(`setView('city'); true`);
  await sleep(900);
  await mob.shot(path.join(SHOT_DIR, '08-city-3d-desktop.png'));
  await mob.evaluate(`setView('home'); true`);
  await sleep(900);
  await mob.shot(path.join(SHOT_DIR, '09-home-3d-desktop.png'));

  // Save & Restore + Board Queue Jump (85 -> 186) + v2->v3 Migration + Season 1->2->3
  const boardJumpOk = await mob.evaluate(`(function(){
    S.day = 85; S.cash = 500000;
    var env = buildSaveEnvelope();
    var mig = migrateSaveEnvelope(env);
    S.day = 186;
    var due = syncBoardReviewQueue();
    return mig && mig.version === '3.0-s3' && mig.schemaVersion === 3 && mig.state.day === 85 && due.length === 2 && due[0] === 90 && due[1] === 180;
  })()`);
  assert(boardJumpOk, 'Save v3 migration + Board review queue jump (85 -> 186 queues [90, 180]) pass');

  const legacyMigOk = await mob.evaluate(`(function(){
    var legacy = { version: '2.1-s5', currentScene: 'company', state: { day: 120, cash: 420000, stage: 2, sector: { id: 'contracting' }, diff: { id: 'manager' } } };
    var mig = migrateSaveEnvelope(legacy);
    return !!(mig && mig.version === '3.0-s3' && mig.state.schemaVersion === 3 && Array.isArray(mig.state.entities) && mig.state.entities.length >= 1 && Array.isArray(mig.state.seasonHistory) && mig.state.ma && typeof mig.state.ma === 'object');
  })()`);
  assert(legacyMigOk, 'Legacy v2.1-s5 save migrates cleanly to v3 schema with entities[], seasonHistory[], ma');

  const unifiedSaveOk = await mob.evaluate(`(function(){
    // 1) Corrupt SAVE_KEY falls back cleanly to SAVE_BACKUP_KEY
    var validBackup = JSON.stringify(buildSaveEnvelope());
    localStorage.setItem(SAVE_BACKUP_KEY, validBackup);
    localStorage.setItem(SAVE_KEY, '{corrupt json!!!');
    var recovered = migrateSaveEnvelope(readSaveRaw());
    var okBackup = !!(recovered && recovered.state && recovered.state.day === S.day);

    // 2) Muse 2D save migration (ceoCharId, seasons[], mergers{})
    var muse2d = {
      version: '3.0-seasons',
      state: {
        day: 140, cash: 390000, ceoCharId: 'connector', heroName: '<script>alert(1)</script>أحمد',
        seasons: [{ seasonNumber: 1, day: 360, endingId: 'disciplined_builder', endingTitle: '<b>بناء</b>', cash: 300000, debt: 50000, valuation: 900000, lifeScore: 72, goalsMet: 3 }],
        mergers: { targets: [{ id: 't1', name: 'شركة هدف' }], history: [] },
        sector: { id: 'contracting' }, diff: { id: 'manager' }
      }
    };
    var m2 = migrateSaveEnvelope(muse2d);
    var okMuse2d = !!(m2 && m2.state.ceoProfile.id === 'connector'
      && m2.state.seasonHistory.length === 1
      && m2.state.ma.unlocked === true
      && m2.state.ma.pipeline.length === 1);

    // 3) Deep XSS plain-text sanitization
    var okXss = !!(m2
      && m2.state.ceoProfile.name.indexOf('<script>') < 0
      && m2.state.entities[0].name.indexOf('<') < 0
      && m2.state.seasonHistory[0].endingTitle.indexOf('<b>') < 0);

    clearSave(true);
    return okBackup && okMuse2d && okXss;
  })()`);
  assert(unifiedSaveOk, 'Unified save contract: backup recovery, Muse 2D migration & deep XSS sanitization pass');

  const multiSeasonOk = await mob.evaluate(`(function(){
    // 1) Legacy v2.1-s5 stuck at day 361 must stay Season 1 (awaiting season-end flow)
    var leg361 = migrateSaveEnvelope({ version: '2.1-s5', currentScene: 'company', state: { day: 361, cash: 500000, stage: 4, sector: { id: 'contracting' }, diff: { id: 'manager' } } });
    var okLeg361 = !!(leg361 && leg361.state.seasonNumber === 1 && leg361.state.seasonCompleted === 0);

    // 2) Mid Day-360 board save (day 361, awaitingSeasonTransition=null) keeps Season 1
    S.day = 361; S.seasonNumber = 1; S.seasonCompleted = 0; S.over = false; S.awaitingSeasonTransition = null;
    S.quarterPlan.dueBoardDays = [360];
    var midBoardEnv = buildSaveEnvelope();
    var midBoardMig = migrateSaveEnvelope(midBoardEnv);
    var okMidBoard = !!(midBoardMig && midBoardMig.state.seasonNumber === 1 && midBoardMig.state.day === 361);
    var okSeasonNum361 = seasonNumber() === 1;

    // 3) Real tickDay boundary (day 361) completeSeason(1) evaluates Season 1 & matches after reload
    var directEval = classifyEndingProfile('completed', 1).id;
    completeSeason(1);
    hideModal();
    var afterS1 = buildSaveEnvelope();
    var s1Hist = afterS1.state.seasonHistory[0];
    var ok1 = afterS1.state.awaitingSeasonTransition === 1 && afterS1.state.seasonCompleted === 1
      && afterS1.state.seasonHistory.length === 1 && s1Hist.seasonNumber === 1
      && s1Hist.endingId === directEval;
    var s1Reload = migrateSaveEnvelope(afterS1);
    var okReloadMatch = !!(s1Reload && s1Reload.state.endingId === s1Hist.endingId && s1Reload.state.seasonNumber === 1);

    transitionToNextSeason();
    hideModal();
    var s2Day = S.day, s2Stage = currentStage(), s2Num = seasonNumber();
    S.quarterPlan.dueBoardDays = [];
    S.quarterPlan.nextBoardDay = 450;
    S.day = 721;
    var s2Due = syncBoardReviewQueue().slice();
    S.quarterPlan.dueBoardDays = [];
    S.quarterPlan.nextBoardDay = 810;
    completeSeason(2);
    hideModal();
    transitionToNextSeason();
    hideModal();
    var s3Env = buildSaveEnvelope();
    var s3Mig = migrateSaveEnvelope(s3Env);
    var s3Due = (function(){ S.day = 1081; return syncBoardReviewQueue().slice(); })();
    var ok2 = s2Day === 361 && s2Stage === 5 && s2Num === 2;
    var ok3 = s2Due.join(',') === '450,540,630,720';
    var ok4 = s3Mig && s3Mig.state.day === 721 && s3Mig.state.stage === 9 && s3Mig.state.seasonNumber === 3 && s3Mig.state.seasonHistory.length === 2;
    var ok5 = s3Due.join(',') === '810,900,990,1080';
    return {
      ok: okLeg361 && okMidBoard && okSeasonNum361 && ok1 && okReloadMatch && ok2 && ok3 && ok4 && ok5,
      okLeg361: okLeg361, okMidBoard: okMidBoard, okSeasonNum361: okSeasonNum361,
      ok1: ok1, okReloadMatch: okReloadMatch, ok2: ok2, ok3: ok3, ok4: ok4, ok5: ok5,
      s2Due: s2Due, s3Due: s3Due, s3Day: s3Mig && s3Mig.state.day, s3Stage: s3Mig && s3Mig.state.stage
    };
  })()`);
  assert(multiSeasonOk.ok, `Season 1->2->3 transition + unclipped save persistence + board queues (${JSON.stringify(multiSeasonOk)})`);

  // Offline Playtest Report Export Check (v3.2)
  const reportOk = await mob.evaluate(`(function(){
    if (typeof buildPlaytestReport !== 'function') return false;
    var txt = buildPlaytestReport();
    return txt.indexOf('v3.2-playtest') >= 0 && txt.indexOf(String(S.seed)) >= 0 && txt.indexOf('قرارات') >= 0 && txt.indexOf('الموسم:') >= 0;
  })()`);
  assert(reportOk, 'Offline playtest report generator returns v3.2-playtest summary with season, seed & metrics');

  // Landscape check (844x390)
  await mob.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
  await mob.evaluate(`setView('company'); true`);
  await sleep(800);
  await mob.shot(path.join(SHOT_DIR, '10-landscape-3d.png'));
  const landMetrics = JSON.parse(await mob.evaluate(`JSON.stringify({
    sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth
  })`));
  assert(landMetrics.sw <= landMetrics.cw, `Landscape 844x390 has zero horizontal overflow (${landMetrics.sw} <= ${landMetrics.cw})`);
  assert(mob.errors().length === 0, `Zero console/runtime errors during UI tests (got ${mob.errors().length})`);
  assert(mob.externalReqs().length === 0, `Zero external network requests (got ${mob.externalReqs().length})`);
  await mob.close();
  console.log(`UI_GATE_SECONDS=${((Date.now() - uiStartMs) / 1000).toFixed(1)}`);
  }

  // PART 2: Determinism + Season 1 (2,700 runs) + Season 2 Multi-Season Gate
  if (!process.argv.includes('--ui-only')) {
  const balStartMs = Date.now();
  console.log('\n=== PART 2A: 100% Determinism Gate (identical seeds across 4 strategies) ===');
  const sim = await launchBrowser(9720 + Math.floor(Math.random() * 100), { width: 1280, height: 900, reducedMotion: true });
  await sim.evaluate(BOT_CODE);
  await sim.evaluate('__v3bot.setFast(true)');

  let detOk = true;
  for (const s of ['balanced', 'disciplined', 'cash', 'random']) {
    const a = JSON.parse(await sim.evaluate(`JSON.stringify(__v3bot.run(424242, '${s}', 1))`));
    const b = JSON.parse(await sim.evaluate(`JSON.stringify(__v3bot.run(424242, '${s}', 1))`));
    const match = ['finalDay', 'cash', 'debt', 'val', 'life', 'endingId', 'decisions', 'burnouts', 'rngState']
      .every(k => a[k] === b[k]);
    if (!match) {
      detOk = false;
      console.error('DETERMINISM MISMATCH:', s, { a, b });
    }
  }
  assert(detOk, 'Two runs with the same explicit seed match 100% across all metrics & rngState');

  // Visual RNG isolation check: repeated NPC, bubble, and confetti calls must not perturb S.rngState or run outcome.
  await sim.evaluate('__v3bot.setFast(false)');
  const visSnap = JSON.parse(await sim.evaluate(`(function(){
    clearSave(true);
    selectedDiff = DIFFS[1];
    document.getElementById('companyName').value = 'Bot Co';
    newGame(424242);
    var beforeRng = S.rngState;
    var beforeVisRng = visualRngState;
    for (var i = 0; i < 60; i++) makeNpc('worker', 10, 10);
    for (var j = 0; j < 15; j++) celebrate(100, 100, 'test');
    for (var k = 0; k < 60; k++) {
      WORLD.t += 20;
      WORLD.nextBubble = 0;
      WORLD.bubble.until = 0;
      updateWorld(0.05);
    }
    var afterRng = S.rngState;
    var afterVisRng = visualRngState;
    return JSON.stringify({ beforeRng: beforeRng, afterRng: afterRng, rngUnchanged: beforeRng === afterRng, visMoved: beforeVisRng !== afterVisRng });
  })()`));
  await sim.evaluate('__v3bot.setFast(true)');
  const visRun = JSON.parse(await sim.evaluate(`(function(){
    var baseRun = __v3bot.run(424242, 'balanced', 1);
    var origTickDay = window.tickDay;
    var visDuringRun = null;
    try {
      window.tickDay = function(){
        for (var vi = 0; vi < 5; vi++) makeNpc('worker', 5, 5);
        WORLD.t += 20; WORLD.nextBubble = 0; WORLD.bubble.until = 0; updateWorld(0.05);
        return origTickDay();
      };
      visDuringRun = __v3bot.run(424242, 'balanced', 1);
    } finally {
      window.tickDay = origTickDay;
    }
    var keys = ['finalDay', 'cash', 'debt', 'val', 'life', 'endingId', 'decisions', 'burnouts', 'rngState'];
    var runMatch = keys.every(function(m){ return baseRun[m] === visDuringRun[m]; });
    return JSON.stringify({ runMatch: runMatch, baseRngEnd: baseRun.rngState, visRngEnd: visDuringRun.rngState });
  })()`));
  assert(visSnap.rngUnchanged && visSnap.visMoved, `Visual-only calls (60 NPCs + 15 real celebrates + 60 bubbles) advance visualRngState without changing S.rngState (${visSnap.beforeRng} === ${visSnap.afterRng}, visMoved=${visSnap.visMoved})`);
  assert(visRun.runMatch, `Full Season 1 run outcome identical with per-day injected NPC/bubble calls (rngState=${visRun.baseRngEnd} === ${visRun.visRngEnd})`);

  console.log('\n=== PART 2B: Season 1 Automated Balance Gate (300 runs / strategy = 2,700 runs) ===');
  const strats = ['balanced', 'disciplined', 'cash', 'soft', 'workaholic', 'random', 'first', 'last', 'ignore'];
  const N = 300;
  const summary = {};
  for (const s of strats) {
    const r = JSON.parse(await sim.evaluate(`JSON.stringify(__v3bot.runBatch('${s}', ${N}, 1))`));
    summary[s] = r;
    console.log(
      s.padEnd(12),
      'completed:', (r.completedPct + '% (' + r.completed + '/' + r.count + ')').padEnd(14),
      'legendary:', (r.legendaryPct + '%').padEnd(5),
      'burnout>=1:', (r.burnoutsAnyPct + '%').padEnd(5),
      'avgDay:', String(r.avgDay).padEnd(4),
      'bl:', (r.avgBlEvents + 'ev/' + r.avgBlCourses + 'c/' + r.completedAll4QPct + '%4Q').padEnd(17),
      'ends:', JSON.stringify(r.ends)
    );
  }
  const totalSimErrs = strats.reduce((a, s) => a + summary[s].errs, 0);
  assert(sim.errors().length === 0 && totalSimErrs === 0, `Zero console/runtime errors across ${strats.length * N} simulated Season 1 runs (console=${sim.errors().length}, sim=${totalSimErrs})`);
  assert(summary.random.completedPct >= 20 && summary.random.completedPct <= 40, `random completion in 20-40% operational safety margin (got ${summary.random.completedPct}%)`);
  assert(summary.soft.completedPct >= 35, `soft completion >= 35% (got ${summary.soft.completedPct}%)`);
  assert(summary.cash.completedPct >= 35 && summary.cash.completedPct <= 60, `cash completion in 35-60% guard (got ${summary.cash.completedPct}%)`);
  assert(summary.cash.completedPct < summary.disciplined.completedPct, `cash does not dominate disciplined (${summary.cash.completedPct}% < ${summary.disciplined.completedPct}%)`);
  assert(summary.disciplined.completedPct >= 65 && summary.disciplined.completedPct <= 85, `disciplined completion in 65-85% (got ${summary.disciplined.completedPct}%)`);
  assert(summary.disciplined.legendaryPct <= 25, `disciplined legendary <= 25% (got ${summary.disciplined.legendaryPct}%)`);
  assert(summary.balanced.completedPct >= 45 && summary.balanced.completedPct <= 70, `balanced completion in 45-70% (got ${summary.balanced.completedPct}%)`);
  assert(summary.ignore.completedPct === 0, `ignore completion === 0% (got ${summary.ignore.completedPct}%)`);
  assert(Math.abs(summary.first.completedPct - summary.last.completedPct) <= 10, `first/last position bias <= 10 pts (first=${summary.first.completedPct}% vs last=${summary.last.completedPct}%)`);
  assert((summary.disciplined.ends.disciplined_builder || 0) > 0, 'disciplined_builder ending is achievable');
  assert(((summary.balanced.ends.legendary_ceo || 0) + (summary.disciplined.ends.legendary_ceo || 0)) > 0, 'legendary_ceo ending is achievable');
  assert(summary.workaholic.burnoutsAnyPct > 50, `Chronic overwork triggers burnout episodes >50% (got ${summary.workaholic.burnoutsAnyPct}%)`);
  assert(summary.balanced.avgBlCourses >= 15, `Season 1 balanced covers >=15 distinct MBA courses on average (got ${summary.balanced.avgBlCourses}/20, ${summary.balanced.avgBlEvents} events)`);
  assert(summary.balanced.completedAll4QPct >= 95, `Season 1 completed balanced runs display events from all 4 quarters (got ${summary.balanced.completedAll4QPct}%)`);

  console.log('\n=== PART 2C: Season 2 Multi-Season Gate (100 runs / strategy) ===');
  const s2Strats = ['balanced', 'disciplined', 'cash', 'soft', 'workaholic', 'ignore'];
  const s2Summary = {};
  for (const s of s2Strats) {
    const r = JSON.parse(await sim.evaluate(`JSON.stringify(__v3bot.runBatch('${s}', 100, 2))`));
    s2Summary[s] = r;
    console.log(
      ('S2:' + s).padEnd(15),
      'completed:', (r.completedPct + '% (' + r.completed + '/' + r.count + ')').padEnd(14),
      'legendary:', (r.legendaryPct + '%').padEnd(5),
      'burnout>=1:', (r.burnoutsAnyPct + '%').padEnd(5),
      'avgDay:', String(r.avgDay).padEnd(4),
      'ends:', JSON.stringify(r.ends)
    );
  }
  const totalS2Errs = s2Strats.reduce((a, s) => a + s2Summary[s].errs, 0);
  assert(totalS2Errs === 0, `Zero sim errors across ${s2Strats.length * 100} Season 2 runs (got ${totalS2Errs})`);
  assert(s2Summary.ignore.completedPct === 0, `Season 2 ignore completion === 0% (got ${s2Summary.ignore.completedPct}%)`);
  assert(s2Summary.workaholic.burnoutsAnyPct > 50, `Season 2 workaholic burnout >50% (got ${s2Summary.workaholic.burnoutsAnyPct}%)`);
  assert(s2Summary.disciplined.completedPct >= 25, `Season 2 disciplined remains viable >=25% (got ${s2Summary.disciplined.completedPct}%)`);
  assert(s2Summary.balanced.completedPct >= 20, `Season 2 balanced remains viable >=20% (got ${s2Summary.balanced.completedPct}%)`);
  assert(s2Summary.cash.completedPct >= 10, `Season 2 cash remains viable >=10% (got ${s2Summary.cash.completedPct}%)`);
  assert(s2Summary.cash.completedPct < s2Summary.disciplined.completedPct, `Season 2 cash does not dominate disciplined (${s2Summary.cash.completedPct}% < ${s2Summary.disciplined.completedPct}%)`);
  await sim.close();
  console.log(`BALANCE_GATE_SECONDS=${((Date.now() - balStartMs) / 1000).toFixed(1)}`);
  }

  console.log(`TOTAL_GATE_SECONDS=${((Date.now() - gateStartMs) / 1000).toFixed(1)}`);
  if (failures > 0) {
    console.error(`\nGATE FAILED with ${failures} issue(s).`);
    process.exit(1);
  }
  console.log('\nALL ACCEPTANCE & BALANCE GATES PASSED!');
  process.exit(0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
