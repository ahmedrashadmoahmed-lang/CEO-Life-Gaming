import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findChrome, getHeadlessChromeArgs } from './chrome-finder.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TARGET_FILE = path.join(ROOT, 'dist', 'ten-years-ceo-standalone.html');
if (!fs.existsSync(TARGET_FILE)) {
  throw new Error(`Build output missing at ${TARGET_FILE} — run "npm run build" first.`);
}
const TARGET_URL = pathToFileURL(TARGET_FILE).href;
const CHROME = findChrome();
const sleep = ms => new Promise(r => setTimeout(r, ms));

const PERSONAS = ['engineer', 'heir', 'connector', 'accountant', 'gambler', 'street'];

const BOT_CODE = `
window.__perBot = (function(){
  var ORIG = {};
  var STUBS = ['renderAll','renderLife','renderInbox','renderCausalLedger','persistSave','toast','celebrate','sayBubble','renderPersonalWallet','renderTheories','renderLog','renderKpis','renderMap','renderProjects','renderCalendar','drawChart','renderChars','renderStage','renderRoadmap','renderLevers','renderSectorMeeting','renderPersonas'];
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
    return v;
  }
  function pickDecision(d, strat){
    var n=d.opts.length;
    if(strat==='random') return Math.floor(brand()*n);
    var best=0, bv=-1e18;
    d.opts.forEach(function(o,i){
      var v;
      if(strat==='disciplined') v = cashOf(o)/16000 + softOf(o)*1.1 - debtOf(o)/8000;
      else if(strat==='workaholic') v = cashOf(o)/14000 + ((o.fx&&o.fx.share)||0)*6;
      else v = cashOf(o)/14000 + softOf(o);
      if(v>bv){ bv=v; best=i; }
    });
    return best;
  }
  function pickStoryChoice(st, strat){
    if(!st || !st.choices.length) return 0;
    if(strat==='ignore') return 0;
    for(var i=0;i<st.choices.length;i++){
      var c = storyChoiceAt(st, i);
      if(strat==='workaholic' && (c.overtime || /شغل|انزل|اعتذر|موبايل|سيولة/.test(c.title))) return i;
      if((strat==='balanced' || strat==='disciplined') && !c.overtime && /عائلة|فطار|نوم|راحة|عشاء|أطفال/.test(c.title) && (S.life.energy<72 || S.life.stress>55 || S.life.family<60)) return i;
    }
    return Math.floor(brand()*st.choices.length);
  }
  function handleModal(strat){
    var box=document.getElementById('modalBox');
    for(var guard=0; guard<12 && modalOpen && !S.over; guard++){
      if(S.awaitingSeasonTransition) return true;
      var ids=['scenarioDone','boardNext','boardFinish','modalOk','goalEventCancel','dividendCancel','drawingCancel','valveCancel','clearSaveNo'];
      var clicked=false;
      for(var i=0;i<ids.length;i++){ var b=document.getElementById(ids[i]); if(b){ b.click(); clicked=true; break; } }
      if(!clicked){
        var fb=box.querySelectorAll('.focus-btn');
        if(fb.length){
          var k=0;
          if(strat==='disciplined'){
            for(var fi=0;fi<fb.length;fi++) if(fb[fi].getAttribute('data-focus')===(S.cash<payroll()?'liquidity':'quality')) k=fi;
          } else k = Math.floor(brand()*fb.length);
          fb[k].click(); clicked=true;
        }
      }
      if(!clicked){ var any=box.querySelector('button:not(#modalRestart):not(#modalCopyReport)'); if(any) any.click(); else hideModal(); }
    }
    return !!S.awaitingSeasonTransition;
  }
  function runOne(seed, personaId, strat){
    brs=(seed*7919)|0 || 1;
    var errs=0;
    try{
      clearSave(true);
      selectedDiff = DIFFS[1];
      document.getElementById('companyName').value='Persona Bot Co';
      newGame(seed, personaId);
      handleModal(strat);
      var guard=0;
      while(S.scenario && guard++<20){ doScenarioChoice(Math.floor(brand()*3)); handleModal(strat); }
      handleModal(strat);
      var loops=0;
      while(!S.over && loops++<20000){
        if(modalOpen){ if(handleModal(strat)) break; continue; }
        if(S.awaitingSeasonTransition) break;
        var ph=S.life.phase;
        if(ph==='morning'||ph==='weekend'||ph==='evening'){
          doStoryChoice(pickStoryChoice(currentStory(), strat));
        } else if(ph==='work'){
          if(strat==='disciplined' && S.debt>200000 && S.cash>payroll()*1.35){
            var repAmt=Math.min(200000, S.debt, S.cash-payroll());
            if(repAmt>=100000){ S.cash-=repAmt; S.debt-=repAmt; S.trust=clamp(S.trust+2,0,100); }
          }
          if(strat!=='ignore'){
            var safety=0;
            while(S.inbox.length && S.life.phase==='work' && !S.over && !modalOpen && safety++<8){
              var d=S.inbox[0]; var sid2=sectorOfDept(d.dept);
              if(!presentInSector(sid2)){ if(!goSector(sid2,true)) break; }
              var before=S.inbox.length;
              doMeetingChoice(d.id, pickDecision(d, strat));
              if(S.inbox.length>=before) break;
            }
            if(strat==='workaholic' && S.life.phase==='work' && !S.over && !modalOpen){
              advanceTime(Math.max(0.5, 21.5 - S.life.hour));
              if(S.life.phase==='work') enterPhase('evening');
            }
          }
          if(S.over) break;
          if(!modalOpen && S.life.phase==='work') advanceTime(Math.max(0.1, 18-S.life.hour));
        } else if(ph==='night'){
          sleepToNextDay();
        } else { errs++; break; }
      }
      if(modalOpen && !S.over) handleModal(strat);
    }catch(e){ errs++; }
    return {
      completed: ((S.seasonCompleted||0)>=1 || S.day>360),
      legendary: S.endingId==='legendary_ceo',
      burnout: (S.burnoutCount||0)>0,
      seenPer: Object.keys(S.personaEventsSeen||{}),
      errs: errs
    };
  }
  function runBatch(personaId, strat, count){
    var completed=0, legendary=0, burnout=0, errs=0, seenMap={};
    for(var i=0;i<count;i++){
      var r = runOne(3000 + i*7919, personaId, strat);
      if(r.completed) completed++;
      if(r.legendary) legendary++;
      if(r.burnout) burnout++;
      errs += r.errs;
      r.seenPer.forEach(function(k){ seenMap[k]=true; });
    }
    return {
      personaId: personaId, strat: strat, count: count,
      completed: completed, completedPct: Math.round(100*completed/count),
      legendaryPct: Math.round(100*legendary/count),
      burnoutPct: Math.round(100*burnout/count),
      seenEvents: Object.keys(seenMap), errs: errs
    };
  }
  return { setFast:setFast, runBatch:runBatch };
})();
true;
`;

(async () => {
  const udd = fs.mkdtempSync(path.join(os.tmpdir(), 'tyceo-personas-'));
  const port = 9820 + Math.floor(Math.random() * 60);
  const proc = spawn(
    CHROME,
    getHeadlessChromeArgs(port, udd, [
      '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader',
      '--use-gl=angle', '--use-angle=swiftshader', 'about:blank'
    ]),
    { stdio: 'ignore' }
  );
  let ws;
  let failures = 0;
  const assert = (cond, msg) => {
    if (!cond) { console.error('FAIL:', msg); failures++; }
    else console.log('PASS:', msg);
  };
  try {
    let list;
    for (let i = 0; i < 50; i++) {
      try {
        list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        if (list.find(t => t.type === 'page')) break;
      } catch (_) {}
      await sleep(200);
    }
    const page = list && list.find(t => t.type === 'page');
    if (!page) throw new Error('Chrome target not ready');
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0;
    const pending = new Map();
    ws.onmessage = m => {
      const msg = JSON.parse(m.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
      }
    };
    const send = (method, params = {}) => new Promise((res, rej) => {
      const i = ++id; pending.set(i, { res, rej });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
    const evaluate = async expr => {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, timeout: 360000 });
      if (r.exceptionDetails) throw new Error('EVAL: ' + JSON.stringify(r.exceptionDetails).slice(0, 500));
      return r.result.value;
    };
    await send('Page.enable');
    await send('Page.navigate', { url: TARGET_URL });
    await sleep(900);
    await evaluate(BOT_CODE);
    await evaluate('__perBot.setFast(true)');

    console.log('\n=== SLICE 3: 6-CEO PERSONA BALANCE & REACHABILITY GATE ===');
    const balPcts = {};
    const allSeenEvents = new Set();
    let totalErrs = 0;

    for (const pid of PERSONAS) {
      const b = JSON.parse(await evaluate(`JSON.stringify(__perBot.runBatch('${pid}','balanced',300))`));
      const d = JSON.parse(await evaluate(`JSON.stringify(__perBot.runBatch('${pid}','disciplined',100))`));
      const w = JSON.parse(await evaluate(`JSON.stringify(__perBot.runBatch('${pid}','workaholic',100))`));
      const ig = JSON.parse(await evaluate(`JSON.stringify(__perBot.runBatch('${pid}','ignore',100))`));
      balPcts[pid] = b.completedPct;
      totalErrs += b.errs + d.errs + w.errs + ig.errs;
      const seenSet = new Set([...b.seenEvents, ...d.seenEvents]);
      seenSet.forEach(k => allSeenEvents.add(k));
      console.log(
        pid.padEnd(11),
        `bal=${b.completedPct}% (${b.completed}/300, L:${b.legendaryPct}%)`.padEnd(24),
        `disc=${d.completedPct}%`.padEnd(10),
        `workBurn=${w.burnoutPct}%`.padEnd(14),
        `ign=${ig.completedPct}%`.padEnd(8),
        `events=${JSON.stringify([...seenSet].sort())}`
      );
      assert(b.completedPct >= 40 && b.completedPct <= 72, `${pid} balanced in 40-72% (got ${b.completedPct}%)`);
      assert(d.completedPct >= 55 && d.completedPct <= 88, `${pid} disciplined in 55-88% (got ${d.completedPct}%)`);
      assert(w.burnoutPct > 50, `${pid} workaholic burnout >50% (got ${w.burnoutPct}%)`);
      assert(ig.completedPct === 0, `${pid} ignore === 0% (got ${ig.completedPct}%)`);
      assert(seenSet.size === 2, `${pid} both persona events reachable (${[...seenSet].join(', ') || 'none'})`);
    }

    const vals = Object.values(balPcts);
    const spread = Math.max(...vals) - Math.min(...vals);
    assert(spread <= 15, `Anti-dominance: balanced spread across 6 personas <= 15 pts (spread=${spread}, ${JSON.stringify(balPcts)})`);
    assert(allSeenEvents.size === 12, `All 12/12 persona events fired in real simulations (got ${allSeenEvents.size})`);
    assert(totalErrs === 0, `Zero simulation errors across 3,600 persona runs (got ${totalErrs})`);

    if (failures > 0) {
      console.error(`\nPERSONA GATE FAILED with ${failures} issue(s).`);
      process.exit(1);
    }
    console.log('\nALL 6-PERSONA BALANCE & REACHABILITY GATES PASSED!');
  } finally {
    try { ws && ws.close(); } catch (_) {}
    proc.kill();
    await sleep(200);
    try { fs.rmSync(udd, { recursive: true, force: true }); } catch (_) {}
  }
})().catch(e => { console.error(e); process.exit(1); });
