import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function createSandboxVM() {
  const storageMap = new Map();
  const mockLS = {
    getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: k => storageMap.delete(k)
  };
  const ctx = { window: {}, console, localStorage: mockLS };
  vm.createContext(ctx);
  for (const rel of [
    'src/01-data.js',
    'src/01e-curriculum-mastery.js',
    'src/sandbox/00-constants.js',
    'src/sandbox/01-engine.js',
    'src/sandbox/02-world-map.js'
  ]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel });
  }
  return { ctx, mockLS, storageMap };
}

function assert(cond, msg) {
  if (!cond) {
    console.error('FAIL:', msg);
    process.exit(1);
  }
  console.log('PASS:', msg);
}

/* ---------- UNIT CHECKS: Save v4, Backup, XSS, Ledger Separation, Determinism, Visual RNG ---------- */
const { ctx, mockLS, storageMap } = createSandboxVM();

ctx.newSandboxGame(424242);
const beforeVis = ctx.runVisualRngSmokeCheck(200);
assert(beforeVis.simUnchanged && beforeVis.visualMoved, 'Visual RNG isolation: 200 visual calls do not perturb S.rngState');

ctx.performAction('site_inspect');
ctx.performAction('buy_materials', { mode: 'cash' });
ctx.performAction('owner_loan', { direction: 'inject', amount: 10000 });
const sMid = ctx.S;
assert(sMid.ownerLoanBalance === 10000 && sMid.personalCash === 14000, 'Strict company/personal separation on owner_loan inject');
assert(sMid.ledger.some(e => e.account === 'personal' && e.amount === -10000) && sMid.ledger.some(e => e.account === 'company' && e.amount === 10000), 'Documented dual-entry ledger records owner loan separation');

ctx.saveSandboxState(mockLS);
ctx.performAction('rest');
ctx.saveSandboxState(mockLS); // creates backup copy of previous save
storageMap.set(ctx.GAME_META.saveKey, '{CORRUPT_JSON');
const recovered = ctx.loadSandboxState(mockLS);
assert(recovered && recovered.schemaVersion === 4 && recovered.saveFormat === 'v4-rome-sandbox', 'Backup recovery restores valid save_v4_sandbox on corrupt primary JSON');

const xssPayload = JSON.parse(JSON.stringify(recovered));
xssPayload.sites[0].name = '<script>alert(1)</script>موقع آمن';
xssPayload.ledger[0].note = 'javascript:evil() قيد';
const sanitized = ctx.sanitizeSandboxState(xssPayload);
assert(!sanitized.sites[0].name.includes('<script>') && !sanitized.ledger[0].note.toLowerCase().includes('javascript:'), 'Deep XSS sanitization strips HTML tags and javascript: URIs');

/* ---------- STRATEGY BOT DEFINITIONS (7 strategies) ---------- */
function runStrategy(vmCtx, strategy, seed) {
  vmCtx.newSandboxGame(seed);
  const visitedNodes = new Set();
  const usedActions = new Set();

  function act(id, payload) {
    const r = vmCtx.performAction(id, payload);
    if (r.ok) {
      usedActions.add(id);
      const def = vmCtx.getActionDef(id);
      if (def) visitedNodes.add(def.nodeId);
    }
    return r;
  }

  for (let wk = 1; wk <= 12 && !vmCtx.S.gameOver; wk++) {
    const s = vmCtx.S;
    if (strategy === 'neglectful') {
      // Truly ignores all operations, materials, inspection & sales
    } else if (strategy === 'disciplined_ceo') {
      if (s.sites.some(x => !x.completed && x.unbilledScope > 0)) act('site_inspect');
      const needMat = vmCtx.unboughtMaterialSite();
      if (needMat) {
        if (s.companyCash >= needMat.materialsNeeded + 28000) act('buy_materials', { mode: 'cash', siteId: needMat.id });
        else act('buy_materials', { mode: 'credit', siteId: needMat.id });
      }
      if (!s.staff.managerHired && s.companyCash >= 46000 && s.week >= 2 && s.energy >= 42) act('hire_manager');
      if (vmCtx.activeCampaignBonus() === 0 && s.companyCash >= 42000 && s.week <= 9 && s.energy >= 40) act('marketing');
      if (s.secondHq.status === 'available' && s.companyCash >= 64000 && s.week <= 6 && s.energy >= 45) act('second_hq', { mode: 'lease' });
      if (vmCtx.activeSites().length < s.capacity && s.week <= 8 && s.ap.current >= 2 && s.energy >= 45) {
        act('negotiate_deal', { price: 195000, depositPct: 25, collectWeeks: 2 });
      }
      if (s.companyCash < 20000 && s.personalCash >= 12000) act('owner_loan', { direction: 'inject', amount: 10000 });
      else if (s.personalCash < 7000 && s.companyCash >= 40000) act('owner_loan', { direction: 'repay', amount: 10000 });
      if (s.energy < 34 && s.personalCash >= 2000) act('rest');
      if (s.ap.current >= 1 && s.energy >= 42 && s.sites.some(x => !x.completed)) act('site_inspect');
      if (s.energy < 30 && s.personalCash >= 2000) act('rest');
    } else if (strategy === 'cash_prudent') {
      if (s.sites.some(x => !x.completed && x.unbilledScope > 0)) act('site_inspect');
      const needMat = vmCtx.unboughtMaterialSite();
      if (needMat) act('buy_materials', { mode: 'credit', siteId: needMat.id });
      if (vmCtx.activeSites().length < s.capacity && s.week <= 9 && s.ap.current >= 2) {
        act('negotiate_deal', { price: 210000, depositPct: 35, collectWeeks: 1 });
      }
      if (s.personalCash < 5000 && s.companyCash >= 30000) act('owner_loan', { direction: 'repay', amount: 10000 });
      if (s.energy < 45 && s.personalCash >= 2500) act('rest');
    } else if (strategy === 'marketing_heavy') {
      if (s.sites.some(x => !x.completed && x.unbilledScope >= 22000)) act('site_inspect');
      if (vmCtx.activeCampaignBonus() === 0 && s.companyCash >= 28000 && s.week <= 10) act('marketing');
      const needMat = vmCtx.unboughtMaterialSite();
      if (needMat) act('buy_materials', { mode: 'credit', siteId: needMat.id });
      if (vmCtx.activeSites().length < s.capacity && s.week <= 8 && s.ap.current >= 2) {
        act('negotiate_deal', { price: 200000, depositPct: 25, collectWeeks: 2 });
      }
      if (s.personalCash < 6000 && s.companyCash >= 30000) act('owner_loan', { direction: 'repay', amount: 10000 });
      if (s.energy < 38 && s.personalCash >= 2500) act('rest');
    } else if (strategy === 'hands_on_ops') {
      if (s.sites.some(x => !x.completed)) act('site_inspect');
      const needMat = vmCtx.unboughtMaterialSite();
      if (needMat) {
        if (s.companyCash >= needMat.materialsNeeded + 15000) act('buy_materials', { mode: 'cash', siteId: needMat.id });
        else act('buy_materials', { mode: 'credit', siteId: needMat.id });
      }
      if (vmCtx.activeSites().length < s.capacity && s.week <= 9 && s.ap.current >= 2) {
        act('negotiate_deal', { price: 185000, depositPct: 20, collectWeeks: 2 });
      }
      if (s.energy < 35 && s.personalCash >= 2500) act('rest');
    } else if (strategy === 'aggressive_expander') {
      if (s.secondHq.status === 'available' && s.companyCash >= 105000) act('second_hq', { mode: 'buy' });
      else if (s.secondHq.status === 'available' && s.companyCash >= 56000) act('second_hq', { mode: 'lease' });
      const needMat = vmCtx.unboughtMaterialSite();
      if (needMat) act('buy_materials', { mode: 'credit', siteId: needMat.id });
      if (vmCtx.activeSites().length < s.capacity && s.week <= 10 && s.ap.current >= 2) {
        act('negotiate_deal', { price: 185000, depositPct: 20, collectWeeks: 2 });
      }
      if (!s.staff.managerHired && s.companyCash >= 38000) act('hire_manager');
      if (s.companyCash < 12000 && s.personalCash >= 12000) act('owner_loan', { direction: 'inject', amount: 10000 });
      else if (s.personalCash < 7000 && s.companyCash >= 30000) act('owner_loan', { direction: 'repay', amount: 10000 });
      if (s.energy < 28 && s.personalCash >= 2000) act('rest');
    } else if (strategy === 'random_actions') {
      const pool = vmCtx.SANDBOX_ACTIONS.map(a => a.id);
      let tries = 0;
      while (s.ap.current > 0 && tries < 10 && !s.gameOver) {
        tries++;
        const aid = pool[Math.floor(vmCtx.nextRand() * pool.length)];
        if (aid === 'negotiate_deal') {
          act(aid, { price: 140000 + vmCtx.ri(0, 12) * 10000, depositPct: 10 + vmCtx.ri(0, 6) * 5, collectWeeks: vmCtx.ri(1, 4) });
        } else if (aid === 'buy_materials') {
          act(aid, { mode: vmCtx.nextRand() < 0.5 ? 'cash' : 'credit' });
        } else if (aid === 'second_hq') {
          act(aid, { mode: vmCtx.nextRand() < 0.35 ? 'buy' : 'lease' });
        } else if (aid === 'owner_loan') {
          act(aid, { direction: vmCtx.nextRand() < 0.5 ? 'inject' : 'repay', amount: 10000 });
        } else {
          act(aid);
        }
      }
    }
    vmCtx.endTurn();
  }

  return {
    outcome: vmCtx.S.outcome,
    rank: vmCtx.S.rank,
    equity: vmCtx.S.finalEquity,
    cash: vmCtx.S.companyCash,
    personal: vmCtx.S.personalCash,
    rngState: vmCtx.S.rngState,
    visitedNodes: [...visitedNodes],
    usedActions: [...usedActions]
  };
}

// Determinism check (same seed x2)
const d1 = runStrategy(ctx, 'disciplined_ceo', 77777);
const d2 = runStrategy(ctx, 'disciplined_ceo', 77777);
assert(JSON.stringify(d1) === JSON.stringify(d2), 'Determinism: identical seed produces 100% identical R1 run');

function evaluateBatch(label, seeds) {
  const strategies = ['disciplined_ceo', 'cash_prudent', 'marketing_heavy', 'hands_on_ops', 'aggressive_expander', 'random_actions', 'neglectful'];
  const summary = {};
  const allNodes = new Set();
  const allActions = new Set();

  console.log(`\n=== ${label} (${seeds.length} seeds × ${strategies.length} strategies = ${seeds.length * strategies.length} runs) ===`);
  for (const st of strategies) {
    let completed = 0, legendary = 0, thriving = 0, eqSum = 0;
    for (const sd of seeds) {
      const r = runStrategy(ctx, st, sd);
      if (r.outcome === 'completed') completed++;
      if (r.rank === 'legendary') legendary++;
      if (r.rank === 'thriving') thriving++;
      eqSum += r.equity;
      r.visitedNodes.forEach(n => allNodes.add(n));
      r.usedActions.forEach(a => allActions.add(a));
    }
    const compPct = Math.round((completed / seeds.length) * 100);
    const legPct = Math.round((legendary / seeds.length) * 100);
    const thrPct = Math.round((thriving / seeds.length) * 100);
    const avgEq = Math.round(eqSum / seeds.length);
    summary[st] = { completed, compPct, legendary, legPct, thrPct, avgEq };
    console.log(`${st.padEnd(20)} comp=${String(compPct).padStart(3)}% (${String(completed).padStart(3)}/${seeds.length})  leg=${String(legPct).padStart(3)}% (${String(legendary).padStart(3)})  thr=${String(thrPct).padStart(3)}%  avgEq=${avgEq}`);
  }

  assert(allNodes.size === 6, `${label}: All 6/6 map nodes exercised by bots (got ${allNodes.size})`);
  assert(allActions.size === 8, `${label}: All 8/8 core actions exercised by bots (got ${allActions.size})`);

  // Hard anti-dominance & v1 debt closure guards
  assert(summary.disciplined_ceo.compPct >= 85 && summary.disciplined_ceo.compPct <= 100, `${label}: disciplined_ceo completion >= 85% (got ${summary.disciplined_ceo.compPct}%)`);
  assert(summary.disciplined_ceo.legPct >= 40, `${label}: disciplined_ceo legendary >= 40% (got ${summary.disciplined_ceo.legPct}%)`);
  assert(summary.neglectful.compPct === 0, `${label}: neglectful loses 100% (got ${summary.neglectful.compPct}% completed)`);
  assert(summary.random_actions.compPct <= summary.disciplined_ceo.compPct - 20, `${label}: random_actions lags disciplined_ceo by >= 20 pts (${summary.random_actions.compPct}% vs ${summary.disciplined_ceo.compPct}%)`);
  for (const alt of ['cash_prudent', 'marketing_heavy', 'hands_on_ops', 'aggressive_expander', 'random_actions']) {
    assert(summary.disciplined_ceo.legPct > summary[alt].legPct, `${label}: disciplined_ceo legendary (${summary.disciplined_ceo.legPct}%) strictly > ${alt} legendary (${summary[alt].legPct}%) — v1 debt closed!`);
    assert(summary[alt].compPct <= summary.disciplined_ceo.compPct, `${label}: ${alt} does not dominate disciplined_ceo completion`);
    if (alt !== 'random_actions') {
      assert(summary[alt].compPct >= 35, `${label}: viable strategy ${alt} completion >= 35% (got ${summary[alt].compPct}%)`);
    }
  }
  return summary;
}

const gateSeeds = Array.from({ length: 300 }, (_, i) => 1001 + i);
const indSeeds = Array.from({ length: 300 }, (_, i) => 50001 + i * 7919);

evaluateBatch('GATE SEEDS', gateSeeds);
evaluateBatch('INDEPENDENT SEEDS', indSeeds);
console.log('\nALL SPRINT R1 BOT BALANCE & INTEGRITY GATES PASSED!');
