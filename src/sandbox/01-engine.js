/* ============================ CEO EMPIRE (R1 VERTICAL SLICE) — CAUSAL ENGINE ============================
   Deterministic mulberry32 PRNG, strictly separated companyCash/personalCash with documented ledger[],
   save_v4_sandbox persistence + backup recovery + XSS sanitization, 8 core actions, weekly Turn Resolver,
   Blue Line causal scope-creep mechanics, and live integration with 40 rich MBA theories & 60 objectives.
======================================================================================================== */

var S = null;
var __uid = 1;

function nextId(prefix) {
  return (prefix || 'id') + '_' + (__uid++);
}

function clampNum(v, a, b) {
  v = Number(v);
  if (!isFinite(v)) v = a;
  return v < a ? a : v > b ? b : v;
}

function sanitizeText(str, maxLen) {
  var s = String(str == null ? '' : str)
    .replace(/<[^>]*>/g, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();
  return maxLen ? s.slice(0, maxLen) : s;
}

function fmtMoney(n) {
  n = Math.round(Number(n) || 0);
  var sign = n < 0 ? '−' : '';
  var a = Math.abs(n);
  if (a >= 1000000) return sign + (a / 1000000).toFixed(2).replace(/\.00$/, '') + 'M';
  if (a >= 1000) return sign + Math.round(a / 1000) + 'K';
  return sign + String(a);
}

function fmtFullMoney(n) {
  n = Math.round(Number(n) || 0);
  var sign = n < 0 ? '−' : '';
  return sign + Math.abs(n).toLocaleString('en-US') + ' ج';
}

/* ---------- Deterministic Simulation PRNG (Mulberry32) ---------- */
function hashSeed(v) {
  var n = Number(v);
  if (isFinite(n) && n !== 0) return (n >>> 0);
  var out = 2166136261 >>> 0;
  var str = String(v == null ? '' : v);
  for (var i = 0; i < str.length; i++) {
    out ^= str.charCodeAt(i);
    out = Math.imul(out, 16777619) >>> 0;
  }
  return out || 133742;
}

function cryptoSeed() {
  try {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      var arr = new Uint32Array(1);
      crypto.getRandomValues(arr);
      return (arr[0] >>> 0) || 424242;
    }
  } catch (e) {}
  return ((Date.now() ^ 0x5bd1e995) >>> 0) || 424242;
}

function nextRand() {
  if (!S) return 0.5;
  S.rngState = (S.rngState + 0x6D2B79F5) | 0;
  var t = S.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function rnd(a, b) { return a + nextRand() * (b - a); }
function ri(a, b) { return Math.floor(rnd(a, b + 1)); }

/* ---------- Curriculum Lookup & Mastery Tracking (Reuses v1 40 Theories & 60 Objectives) ---------- */
function getTheoryObj(id) {
  if (typeof THEORIES !== 'undefined') {
    for (var i = 0; i < THEORIES.length; i++) {
      if (THEORIES[i].id === id) return THEORIES[i];
    }
  }
  return { id: id || 'wc', subj: 'إدارة أعمال', name: 'رأس المال العامل', en: 'Working Capital', desc: 'وازن بين ما تدفعه اليوم وما تحصله غدًا.' };
}

function getRichCard(id) {
  if (typeof RICH_THEORY_CARDS !== 'undefined' && RICH_THEORY_CARDS[id]) return RICH_THEORY_CARDS[id];
  return null;
}

function recordCurriculumTheory(theoryId) {
  if (!S || !theoryId) return;
  if (!S.curriculum) S.curriculum = { seenTheories: {}, masteredTheories: {}, objectivesDone: {} };
  var c = S.curriculum;
  var prev = Number(c.seenTheories[theoryId] || 0);
  c.seenTheories[theoryId] = prev + 1;
  if (c.seenTheories[theoryId] >= 2) {
    c.masteredTheories[theoryId] = true;
  }
  if (typeof MBA_OBJECTIVES !== 'undefined') {
    for (var i = 0; i < MBA_OBJECTIVES.length; i++) {
      var obj = MBA_OBJECTIVES[i];
      if (obj.theoryId === theoryId) {
        if (obj.tier === 'apply' || (obj.tier === 'analyze' && c.seenTheories[theoryId] >= 1) || (obj.tier === 'master' && c.masteredTheories[theoryId])) {
          c.objectivesDone[obj.id] = true;
        }
      }
    }
  }
}

function curriculumSummary() {
  var list = (typeof ACTIVE_THEORIES_40 !== 'undefined') ? ACTIVE_THEORIES_40 : [];
  var c = (S && S.curriculum) ? S.curriculum : { seenTheories: {}, masteredTheories: {}, objectivesDone: {} };
  var seen = 0, mastered = 0, objDone = 0;
  for (var i = 0; i < list.length; i++) {
    if (c.seenTheories[list[i]]) seen++;
    if (c.masteredTheories[list[i]]) mastered++;
  }
  var objTotal = (typeof MBA_OBJECTIVES !== 'undefined') ? MBA_OBJECTIVES.length : 60;
  for (var k in c.objectivesDone) if (c.objectivesDone[k]) objDone++;
  return { total: list.length || 40, seen: seen, mastered: mastered, objDone: objDone, objTotal: objTotal };
}

/* ---------- Action & Node Lookup ---------- */
function getNodeDef(nodeId) {
  for (var i = 0; i < SANDBOX_NODES.length; i++) if (SANDBOX_NODES[i].id === nodeId) return SANDBOX_NODES[i];
  return SANDBOX_NODES[0];
}
function getActionDef(actionId) {
  for (var i = 0; i < SANDBOX_ACTIONS.length; i++) if (SANDBOX_ACTIONS[i].id === actionId) return SANDBOX_ACTIONS[i];
  return null;
}

function updateMarriageEligibility() {
  if (!S) return;
  S.marriageEligible = (S.age >= GAME_META.marriageAgeThreshold || S.personalCash >= GAME_META.marriageCashThreshold);
}

function addLedger(account, kind, amount, note) {
  if (!S) return;
  if (!Array.isArray(S.ledger)) S.ledger = [];
  S.ledger.unshift({
    id: nextId('lg'),
    week: S.week,
    account: account === 'personal' ? 'personal' : 'company',
    kind: sanitizeText(kind, 24),
    amount: Math.round(Number(amount) || 0),
    note: sanitizeText(note, 90)
  });
  if (S.ledger.length > 40) S.ledger.length = 40;
}

/* ---------- New Sandbox Game (save_v4_sandbox) ---------- */
function newSandboxGame(explicitSeed) {
  var seed = (explicitSeed !== undefined && explicitSeed !== null && explicitSeed !== '')
    ? hashSeed(explicitSeed)
    : cryptoSeed();
  __uid = 1;
  S = {
    schemaVersion: GAME_META.schemaVersion,
    saveFormat: GAME_META.saveFormat,
    seed: seed,
    rngState: seed | 0,
    week: 1,
    maxWeeks: GAME_META.maxWeeks,
    age: GAME_META.startAge,
    maritalStatus: 'single',
    marriageEligible: false,
    ap: { current: GAME_META.apPerWeek, max: GAME_META.apPerWeek },
    energy: 85,
    companyCash: 120000,
    personalCash: 24000,
    ownerLoanBalance: 0,
    reputation: 54,
    quality: 60,
    competitorPressure: 22,
    weeklyPayroll: 16000,
    weeklyRent: 4000,
    personalWeeklyLiving: 1500,
    capacity: 1,
    lastCampaignWeek: 0,
    campaigns: [],
    secondHq: {
      status: 'available',
      mode: null,
      leaseUpfront: 20000,
      leaseWeekly: 6000,
      buyUpfront: 75000,
      buyWeekly: 3000,
      equityValue: 0
    },
    staff: {
      managerHired: false,
      managerName: 'م. طارق منصور',
      managerWeeklySalary: 7000,
      hireCost: 8000
    },
    sites: [
      {
        id: 'blue_line_1',
        name: 'الخط الأزرق — المرحلة 1',
        totalValue: 180000,
        progress: 20,
        materialsNeeded: 38000,
        materialsBought: false,
        unbilledScope: 12000,
        lastInspectedWeek: 0,
        depositCollected: 36000,
        collectDelayWeeks: 2,
        marginPct: 24,
        midBilled: false,
        completed: false
      }
    ],
    receivables: [
      { id: 'rec_0', label: 'مستخلص سابق', amount: 30000, dueWeek: 3 }
    ],
    payables: [],
    ledger: [
      { id: 'lg_init_c', week: 1, account: 'company', kind: 'capital', amount: 120000, note: 'رأس مال الشركة التأسيسي (منفصل تمامًا)' },
      { id: 'lg_init_p', week: 1, account: 'personal', kind: 'savings', amount: 24000, note: 'مدخراتك الشخصية المستقلة (شاب 25 أعزب)' }
    ],
    curriculum: { seenTheories: {}, masteredTheories: {}, objectivesDone: {} },
    lastTurnReport: [],
    gameOver: false,
    outcome: null,
    rank: null,
    finalEquity: 0,
    stats: {
      actionsTaken: 0,
      actionsById: {},
      nodesVisited: {},
      dealsWon: 0,
      dealsLost: 0,
      sitesCompleted: 0,
      unbilledSaved: 0,
      unbilledLost: 0,
      burnoutWeeks: 0,
      ownerInjected: 0,
      ownerRepaid: 0
    }
  };
  updateMarriageEligibility();
  return S;
}

/* ---------- Pure Helper Queries ---------- */
function activeSites() {
  if (!S) return [];
  return S.sites.filter(function (st) { return !st.completed; });
}

function unboughtMaterialSite() {
  var list = activeSites();
  for (var i = 0; i < list.length; i++) if (!list[i].materialsBought) return list[i];
  return null;
}

function priorityInspectSite() {
  var list = activeSites();
  if (!list.length) return null;
  var best = list[0];
  for (var i = 1; i < list.length; i++) {
    if (list[i].unbilledScope > best.unbilledScope) best = list[i];
  }
  return best;
}

function activeCampaignBonus() {
  if (!S) return 0;
  for (var i = 0; i < S.campaigns.length; i++) {
    if (S.campaigns[i].weeksLeft > 0) return 18;
  }
  return 0;
}

function totalReceivables() {
  if (!S) return 0;
  var sum = 0;
  for (var i = 0; i < S.receivables.length; i++) sum += S.receivables[i].amount;
  return sum;
}

function totalPayables() {
  if (!S) return 0;
  var sum = 0;
  for (var i = 0; i < S.payables.length; i++) sum += S.payables[i].amount;
  return sum;
}

function computeNetEquity() {
  if (!S) return 0;
  var hqVal = (S.secondHq && S.secondHq.status === 'owned') ? S.secondHq.equityValue : 0;
  var wip = 0;
  var act = activeSites();
  for (var i = 0; i < act.length; i++) {
    var rem = Math.max(0, (act[i].totalValue - act[i].depositCollected) - act[i].unbilledScope);
    wip += Math.round(rem * (act[i].progress / 100) * 0.6);
  }
  return Math.round(
    S.companyCash + totalReceivables() + wip + hqVal - totalPayables() - S.ownerLoanBalance
  );
}

/* ---------- Pure 3-Slider Negotiation Preview (Does NOT mutate state or RNG) ---------- */
function evaluateNegotiation(state, terms) {
  var st = state || S;
  var price = clampNum(terms && terms.price !== undefined ? terms.price : 190000, 140000, 260000);
  var depositPct = clampNum(terms && terms.depositPct !== undefined ? terms.depositPct : 25, 10, 40);
  var collectWeeks = clampNum(terms && terms.collectWeeks !== undefined ? terms.collectWeeks : 2, 1, 4);

  var campBonus = 0;
  if (st && st.campaigns) {
    for (var i = 0; i < st.campaigns.length; i++) {
      if (st.campaigns[i].weeksLeft > 0) { campBonus = 18; break; }
    }
  }
  var rep = st ? st.reputation : 54;
  var comp = st ? st.competitorPressure : 22;
  var energyPen = (st && st.energy < 25) ? 15 : 0;

  var priceScore = (195000 - price) / 2200;       // cheaper = higher acceptance
  var depScore = (22 - depositPct) * 0.85;        // lower deposit = easier accept
  var colScore = (collectWeeks - 2) * 5.5;        // longer collect = easier accept
  var rawProb = 62 + campBonus + (rep - 50) * 0.45 - (comp - 20) * 0.35 + priceScore + depScore + colScore - energyPen;
  var acceptProb = Math.round(clampNum(rawProb, 10, 95));

  var materialsCost = Math.round(price * 0.22);
  var overheadShare = Math.round(price * 0.44);
  var financeCost = (collectWeeks - 1) * 4500;
  var depositAmount = Math.round(price * (depositPct / 100));
  var estimatedProfit = Math.round(price - materialsCost - overheadShare - financeCost);
  var estimatedNetMargin = Math.round((estimatedProfit / price) * 100);
  var cashAfterMaterials = (st ? st.companyCash : 120000) - 1000 + depositAmount - materialsCost;

  var riskNote = 'شروط متوازنة تحمي السيولة وفرصة القبول.';
  if (cashAfterMaterials < 20000) riskNote = '⚠️ فجوة سيولة محتملة: الدفعة المقدمة لا تغطي الخامات.';
  else if (collectWeeks >= 4) riskNote = '⏳ أجل التحصيل طويل وسيجمد رأس المال العامل.';
  else if (acceptProb < 40) riskNote = '📉 العرض متشدد جدًا — العميل قد ينتقل للمنافس.';
  else if (estimatedNetMargin < 16) riskNote = '💸 الهامش ضيق جدًا مقارنة بحجم المخاطر.';

  return {
    price: price,
    depositPct: depositPct,
    collectWeeks: collectWeeks,
    acceptProb: acceptProb,
    depositAmount: depositAmount,
    materialsCost: materialsCost,
    estimatedNetMargin: estimatedNetMargin,
    cashAfterMaterials: cashAfterMaterials,
    riskNote: riskNote
  };
}

/* ---------- Core Player-Initiated Actions (EXACTLY 8) ---------- */
function recordActionStat(actionId, nodeId) {
  S.stats.actionsTaken++;
  S.stats.actionsById[actionId] = (S.stats.actionsById[actionId] || 0) + 1;
  if (nodeId) S.stats.nodesVisited[nodeId] = (S.stats.nodesVisited[nodeId] || 0) + 1;
}

function canPerformAction(actionId, payload) {
  if (!S || S.gameOver) return { ok: false, reason: 'انتهت الجولة الحالية.' };
  var def = getActionDef(actionId);
  if (!def) return { ok: false, reason: 'إجراء غير معروف.' };
  if (S.ap.current < def.ap) return { ok: false, reason: 'نقاط الحركة (AP) غير كافية — أنهِ الأسبوع أو اختر فعلًا أخف.' };

  if (actionId === 'marketing') {
    if (S.companyCash < 15000) return { ok: false, reason: 'كاش الشركة لا يكفي لحملة التسويق (15K).' };
  } else if (actionId === 'negotiate_deal') {
    if (activeSites().length >= S.capacity) return { ok: false, reason: 'الطاقة الاستيعابية ممتلئة — أنجز المشروع الحالي أو وسّع لمقر ثانٍ.' };
    if (S.companyCash < 1000) return { ok: false, reason: 'كاش الشركة لا يكفي لمصاريف الاجتماع (1K).' };
  } else if (actionId === 'site_inspect') {
    if (!activeSites().length) return { ok: false, reason: 'لا يوجد موقع نشط للتفتيش حاليًا.' };
  } else if (actionId === 'buy_materials') {
    var ms = (payload && payload.siteId)
      ? S.sites.filter(function (x) { return x.id === payload.siteId && !x.completed && !x.materialsBought; })[0]
      : unboughtMaterialSite();
    if (!ms) return { ok: false, reason: 'جميع المواقع النشطة لديها خاماتها بالفعل.' };
    var mode = (payload && payload.mode === 'credit') ? 'credit' : 'cash';
    if (mode === 'cash' && S.companyCash < ms.materialsNeeded) return { ok: false, reason: 'كاش الشركة لا يكفي للدفع النقدي — اختر الشراء الآجل.' };
  } else if (actionId === 'second_hq') {
    if (S.secondHq.status !== 'available') return { ok: false, reason: 'لقد فعّلت المقر الثاني بالفعل.' };
    var hqMode = (payload && payload.mode === 'buy') ? 'buy' : 'lease';
    var upfront = hqMode === 'buy' ? S.secondHq.buyUpfront : S.secondHq.leaseUpfront;
    if (S.companyCash < upfront) return { ok: false, reason: 'كاش الشركة لا يكفي للدفعة المقدمة (' + fmtMoney(upfront) + ').' };
  } else if (actionId === 'hire_manager') {
    if (S.staff.managerHired) return { ok: false, reason: 'مدير التشغيل على رأس العمل بالفعل.' };
    if (S.companyCash < S.staff.hireCost) return { ok: false, reason: 'كاش الشركة لا يكفي لتكلفة التعيين (8K).' };
  } else if (actionId === 'owner_loan') {
    var dir = (payload && payload.direction === 'repay') ? 'repay' : 'inject';
    var amt = Math.round(clampNum(payload && payload.amount ? payload.amount : 10000, 5000, 40000));
    if (dir === 'inject' && S.personalCash < amt) return { ok: false, reason: 'رصيدك الشخصي لا يكفي لضخ هذا المبلغ.' };
    if (dir === 'repay' && S.companyCash < amt) return { ok: false, reason: 'كاش الشركة لا يكفي لتحويل السداد.' };
  } else if (actionId === 'rest') {
    if (S.personalCash < 500) return { ok: false, reason: 'رصيدك الشخصي لا يكفي (500 ج).' };
  }
  return { ok: true, reason: '' };
}

function performAction(actionId, payload) {
  var check = canPerformAction(actionId, payload);
  if (!check.ok) return { ok: false, msg: check.reason, theoryId: null };

  var def = getActionDef(actionId);
  S.ap.current -= def.ap;
  recordActionStat(actionId, def.nodeId);

  var msg = '';
  var theoryId = def.theoryId;
  var won = true;

  if (actionId === 'marketing') {
    S.companyCash -= 15000;
    S.energy = clampNum(S.energy - 8, 0, 100);
    S.lastCampaignWeek = S.week;
    S.campaigns.push({ id: nextId('cmp'), weeksLeft: 3 });
    S.competitorPressure = clampNum(S.competitorPressure - 8, 5, 90);
    S.reputation = clampNum(S.reputation + 4, 0, 100);
    addLedger('company', 'marketing', -15000, 'حملة تسويق مركزة لمدة 3 أسابيع');
    msg = 'أطلقت حملة تسويق مركزة: قبول العملاء ارتفع (+18%) وتراجع ضغط المنافسين.';
    theoryId = 'stp';

  } else if (actionId === 'negotiate_deal') {
    var ev = evaluateNegotiation(S, payload);
    S.companyCash -= 1000;
    S.energy = clampNum(S.energy - 15, 0, 100);
    addLedger('company', 'sales', -1000, 'تكاليف تفاوض وتحضير عرض عميل');
    var roll = nextRand() * 100;
    if (roll < ev.acceptProb) {
      var dealNo = S.stats.dealsWon + 2;
      S.companyCash += ev.depositAmount;
      S.stats.dealsWon++;
      S.sites.push({
        id: nextId('site'),
        name: 'عقد تشطيب وتجهيز — ' + dealNo,
        totalValue: ev.price,
        progress: 12,
        materialsNeeded: ev.materialsCost,
        materialsBought: false,
        unbilledScope: 0,
        lastInspectedWeek: S.week,
        depositCollected: ev.depositAmount,
        collectDelayWeeks: ev.collectWeeks,
        marginPct: ev.estimatedNetMargin,
        midBilled: false,
        completed: false
      });
      addLedger('company', 'deposit', ev.depositAmount, 'دفعة مقدمة عقد #' + dealNo + ' (' + ev.depositPct + '%)');
      msg = 'أغلقت الصفقة بنجاح! دُفِعَت مقدمة ' + fmtFullMoney(ev.depositAmount) + ' وبدأ التجهيز للموقع.';
      theoryId = ev.depositPct <= 15 ? 'wc' : (ev.collectWeeks >= 3 ? 'ccc' : 'elasticity');
    } else {
      won = false;
      S.stats.dealsLost++;
      S.competitorPressure = clampNum(S.competitorPressure + 4, 5, 90);
      msg = 'اعتذر العميل عن العرض (فرصة القبول كانت ' + ev.acceptProb + '%). راجع التسعير أو التسويق.';
      theoryId = '4ps';
    }

  } else if (actionId === 'site_inspect') {
    var target = priorityInspectSite();
    S.energy = clampNum(S.energy - 14, 0, 100);
    var saved = target.unbilledScope;
    target.unbilledScope = 0;
    target.lastInspectedWeek = S.week;
    target.progress = clampNum(target.progress + 8, 0, 100);
    S.quality = clampNum(S.quality + 5, 0, 100);
    S.reputation = clampNum(S.reputation + 2, 0, 100);
    S.stats.unbilledSaved += saved;
    if (saved > 0) {
      msg = 'وثّقت أمر تغيير بقيمة ' + fmtFullMoney(saved) + ' في «' + target.name + '» وحميت هامشك (+5 جودة).';
      theoryId = 'risk';
    } else {
      msg = 'فحصت «' + target.name + '» مبكرًا: الموقع منضبط وارتفعت الجودة (+5) والتقدم (+8%).';
      theoryId = 'sixsigma';
    }

  } else if (actionId === 'buy_materials') {
    var ms = (payload && payload.siteId)
      ? S.sites.filter(function (x) { return x.id === payload.siteId && !x.completed && !x.materialsBought; })[0]
      : unboughtMaterialSite();
    var payMode = (payload && payload.mode === 'credit') ? 'credit' : 'cash';
    S.energy = clampNum(S.energy - 12, 0, 100);
    ms.materialsBought = true;
    if (payMode === 'cash') {
      S.companyCash -= ms.materialsNeeded;
      addLedger('company', 'materials', -ms.materialsNeeded, 'خامات نقدية لموقع «' + ms.name + '»');
      msg = 'اشتريت خامات «' + ms.name + '» نقدًا (' + fmtFullMoney(ms.materialsNeeded) + ') بلا فوائد.';
      theoryId = 'wc';
    } else {
      var creditAmt = Math.round(ms.materialsNeeded * 1.06);
      S.payables.push({ id: nextId('pay'), label: 'مورد خامات (آجل +6%)', amount: creditAmt, dueWeek: S.week + 3 });
      msg = 'أجّلت دفع الخامات لـ3 أسابيع مقابل +6% (' + fmtFullMoney(creditAmt) + ') لحماية السيولة.';
      theoryId = 'ccc';
    }

  } else if (actionId === 'second_hq') {
    var hqMode = (payload && payload.mode === 'buy') ? 'buy' : 'lease';
    S.energy = clampNum(S.energy - 15, 0, 100);
    S.capacity = 2;
    S.reputation = clampNum(S.reputation + 8, 0, 100);
    if (hqMode === 'buy') {
      S.companyCash -= S.secondHq.buyUpfront;
      S.secondHq.status = 'owned';
      S.secondHq.mode = 'buy';
      S.secondHq.equityValue = S.secondHq.buyUpfront;
      S.weeklyRent += S.secondHq.buyWeekly;
      addLedger('company', 'asset', -S.secondHq.buyUpfront, 'شراء المقر الثاني (أصل دائم)');
      msg = 'امتلكت المقر الثاني! أصبحت السعة مشروعين بالتوازي وارتفعت السمعة (+8).';
      theoryId = 'npv';
    } else {
      S.companyCash -= S.secondHq.leaseUpfront;
      S.secondHq.status = 'leased';
      S.secondHq.mode = 'lease';
      S.weeklyRent += S.secondHq.leaseWeekly;
      addLedger('company', 'lease', -S.secondHq.leaseUpfront, 'تأمين وإيجار مقدم للمقر الثاني');
      msg = 'استأجرت المقر الثاني ورفعت السعة لمشروعين مع حفظ الكاش (+6K إيجار أسبوعي).';
      theoryId = 'breakeven';
    }

  } else if (actionId === 'hire_manager') {
    S.companyCash -= S.staff.hireCost;
    S.energy = clampNum(S.energy - 10, 0, 100);
    S.staff.managerHired = true;
    S.weeklyPayroll += S.staff.managerWeeklySalary;
    S.quality = clampNum(S.quality + 4, 0, 100);
    addLedger('company', 'hr', -S.staff.hireCost, 'تعيين مدير التشغيل ' + S.staff.managerName);
    msg = 'انضم ' + S.staff.managerName + ': يفوّض متابعة المواقع ويوقف تسرب الأعمال الشفوية.';
    theoryId = 'delegation';

  } else if (actionId === 'owner_loan') {
    var dir = (payload && payload.direction === 'repay') ? 'repay' : 'inject';
    var amt = Math.round(clampNum(payload && payload.amount ? payload.amount : 10000, 5000, 40000));
    S.energy = clampNum(S.energy - 4, 0, 100);
    if (dir === 'inject') {
      S.personalCash -= amt;
      S.companyCash += amt;
      S.ownerLoanBalance += amt;
      S.stats.ownerInjected += amt;
      addLedger('personal', 'owner_loan_out', -amt, 'قرض مساهم موثق إلى الشركة');
      addLedger('company', 'owner_loan_in', amt, 'قرض مساهم موثق من المؤسس (ليس إيرادًا)');
      msg = 'ضخخت ' + fmtFullMoney(amt) + ' كقرض مساهم موثق؛ الذمتان منفصلتان بدفتر الحسابات.';
      theoryId = 'accrual';
    } else {
      S.companyCash -= amt;
      S.personalCash += amt;
      if (S.ownerLoanBalance > 0) {
        var repaid = Math.min(S.ownerLoanBalance, amt);
        S.ownerLoanBalance -= repaid;
      }
      S.stats.ownerRepaid += amt;
      addLedger('company', 'owner_repay_out', -amt, 'سداد قرض مساهم / أجر موثق للمؤسس');
      addLedger('personal', 'owner_repay_in', amt, 'تحويل موثق مستلم من الشركة');
      msg = 'سجلت تحويلًا موثقًا بقيمة ' + fmtFullMoney(amt) + ' لحسابك الشخصي.';
      theoryId = 'wacc';
    }

  } else if (actionId === 'rest') {
    S.personalCash -= 500;
    S.energy = clampNum(S.energy + 28, 0, 100);
    addLedger('personal', 'wellness', -500, 'راحة وتعافٍ ورياضة');
    msg = 'استعدت +28% طاقة وصفاء ذهن قبل المفاوضات والقرارات القادمة.';
    theoryId = 'burnout';
  }

  updateMarriageEligibility();
  recordCurriculumTheory(theoryId);
  return { ok: true, won: won, msg: msg, theoryId: theoryId, actionId: actionId };
}

/* ---------- End Turn (Weekly Causal Simulation Resolver) ---------- */
function endTurn() {
  if (!S || S.gameOver) return { ok: false, report: [] };
  var candidates = []; // { priority, severity, causeTag, text, theoryId }

  // 1. Fixed weekly operating & personal expenses
  var fixedCost = S.weeklyPayroll + S.weeklyRent;
  S.companyCash -= fixedCost;
  S.personalCash -= S.personalWeeklyLiving;

  // 2. Maturing payables
  var duePay = 0;
  var remPay = [];
  for (var p = 0; p < S.payables.length; p++) {
    if (S.payables[p].dueWeek <= S.week) duePay += S.payables[p].amount;
    else remPay.push(S.payables[p]);
  }
  S.payables = remPay;
  if (duePay > 0) {
    S.companyCash -= duePay;
    addLedger('company', 'payable', -duePay, 'سداد مستحقات موردين آجلة');
    candidates.push({
      priority: 75, severity: 'warn', causeTag: 'ائتمان تجاري',
      text: 'سددت ' + fmtFullMoney(duePay) + ' مستحقات خامات آجلة من أسبوع سابق.',
      theoryId: 'ccc'
    });
  }

  // 3. Maturing receivables
  var dueRec = 0;
  var remRec = [];
  for (var r = 0; r < S.receivables.length; r++) {
    if (S.receivables[r].dueWeek <= S.week) dueRec += S.receivables[r].amount;
    else remRec.push(S.receivables[r]);
  }
  S.receivables = remRec;
  if (dueRec > 0) {
    S.companyCash += dueRec;
    addLedger('company', 'receivable', dueRec, 'تحصيل مستخلصات مستحقة');
    candidates.push({
      priority: 68, severity: 'good', causeTag: 'تحصيل مستخلص',
      text: 'دخل الخزينة ' + fmtFullMoney(dueRec) + ' من تحصيل مستخلص مستحق.',
      theoryId: 'wc'
    });
  }

  // 4. Advance active sites & Blue Line causal scope-creep check
  var scopeCreepTotal = 0;
  var completedNames = [];
  for (var i = 0; i < S.sites.length; i++) {
    var st = S.sites[i];
    if (st.completed) continue;
    var step = st.materialsBought ? (S.staff.managerHired ? 28 : 22) : 6;
    st.progress = clampNum(st.progress + step, 0, 100);

    if (!st.midBilled && st.progress >= 50 && st.progress < 100) {
      st.midBilled = true;
      var midAmt = Math.round((st.totalValue - st.depositCollected) * 0.35);
      st.depositCollected += midAmt;
      S.receivables.push({
        id: nextId('rec'),
        label: 'مستخلص جاري (50%): ' + st.name,
        amount: midAmt,
        dueWeek: S.week + 1
      });
    }

    if (!st.materialsBought && S.week >= 2) {
      candidates.push({
        priority: 72, severity: 'warn', causeTag: 'نقص خامات',
        text: 'تباطأ العمل في «' + st.name + '» إلى +' + step + '% لعدم شراء الخامات.',
        theoryId: 'jit'
      });
    }

    if (!S.staff.managerHired && (S.week - st.lastInspectedWeek) >= 2 && st.progress < 100) {
      var creep = ri(12000, 18000);
      st.unbilledScope += creep;
      scopeCreepTotal += creep;
    }

    if (st.progress >= 100) {
      st.completed = true;
      S.stats.sitesCompleted++;
      var finalInvoice = Math.max(0, (st.totalValue - st.depositCollected) - st.unbilledScope);
      S.stats.unbilledLost += st.unbilledScope;
      S.receivables.push({
        id: nextId('rec'),
        label: 'مستخلص ختامي: ' + st.name,
        amount: finalInvoice,
        dueWeek: S.week + st.collectDelayWeeks
      });
      S.reputation = clampNum(S.reputation + 6, 0, 100);
      completedNames.push(st.name + (st.unbilledScope > 0 ? ' (خصم ' + fmtMoney(st.unbilledScope) + ' غير موثق)' : ''));
    }
  }

  if (scopeCreepTotal > 0) {
    candidates.push({
      priority: 92, severity: 'bad', causeTag: 'غياب تفتيش',
      text: 'تراكمت أعمال شفوية بـ ' + fmtFullMoney(scopeCreepTotal) + ' لغيابك عن الموقع أو مدير تشغيل.',
      theoryId: 'risk'
    });
  }
  if (completedNames.length > 0) {
    candidates.push({
      priority: 88, severity: 'good', causeTag: 'تسليم مشروع',
      text: 'اكتمل تسليم «' + completedNames[0] + '» وحُوّل المستخلص الختامي للتحصيل.',
      theoryId: 'accrual'
    });
  }

  // 5. Marketing campaigns & competitor pressure
  var hasActiveCamp = false;
  var nextCamps = [];
  for (var c = 0; c < S.campaigns.length; c++) {
    S.campaigns[c].weeksLeft--;
    if (S.campaigns[c].weeksLeft > 0) {
      hasActiveCamp = true;
      nextCamps.push(S.campaigns[c]);
    }
  }
  S.campaigns = nextCamps;
  if (hasActiveCamp) {
    S.competitorPressure = clampNum(S.competitorPressure - 3, 5, 90);
  } else if (S.week - S.lastCampaignWeek >= 3) {
    S.competitorPressure = clampNum(S.competitorPressure + 5, 5, 90);
    S.reputation = clampNum(S.reputation - 2, 0, 100);
    candidates.push({
      priority: 64, severity: 'warn', causeTag: 'ضغط منافس',
      text: 'المنافس اقتنص انتباه السوق (+5% ضغط) بعد غياب التسويق ' + (S.week - S.lastCampaignWeek) + ' أسابيع.',
      theoryId: 'porter'
    });
  }

  // 6. Energy recovery & burnout tracking
  var burnedOut = false;
  if (S.energy < 25) {
    S.stats.burnoutWeeks++;
    S.quality = clampNum(S.quality - 4, 0, 100);
    burnedOut = true;
    candidates.push({
      priority: 90, severity: 'bad', causeTag: 'إرهاق قيادي',
      text: 'هبوط طاقتك تحت 25% أضعف جودة القرارات وأجّل تركيزك التفاوضي.',
      theoryId: 'burnout'
    });
  }
  S.energy = clampNum(S.energy + (S.staff.managerHired ? 15 : 11), 0, 100);

  // 7. Cash crunch warning
  if (S.companyCash < 20000 && S.companyCash >= -25000) {
    candidates.push({
      priority: 86, severity: 'bad', causeTag: 'ضغط سيولة',
      text: 'كاش الشركة هبط إلى ' + fmtFullMoney(S.companyCash) + ' بعد سداد المصروفات (' + fmtMoney(fixedCost) + ').',
      theoryId: 'wc'
    });
  } else if (candidates.length === 0) {
    candidates.push({
      priority: 40, severity: 'neutral', causeTag: 'استقرار تشغيلي',
      text: 'أسبوع هادئ: دُفِعَت المصروفات (' + fmtMoney(fixedCost) + ') واستمر تقدم المواقع بسلاسة.',
      theoryId: S.staff.managerHired ? 'delegation' : 'breakeven'
    });
  }

  // Sort & pick STRICTLY <= 3 causal lines
  candidates.sort(function (a, b) { return b.priority - a.priority; });
  var report = candidates.slice(0, 3);
  for (var riIdx = 0; riIdx < report.length; riIdx++) {
    recordCurriculumTheory(report[riIdx].theoryId);
  }
  S.lastTurnReport = report;

  // 8. Check Bankruptcy / Insolvency
  if (S.companyCash < -30000 || S.personalCash < 0 || S.reputation <= 15) {
    S.gameOver = true;
    S.outcome = 'bankruptcy';
    S.rank = 'failed';
    S.finalEquity = computeNetEquity();
    updateMarriageEligibility();
    return { ok: true, weekEnded: S.week, report: report, gameOver: true, outcome: S.outcome, rank: S.rank, burnedOut: burnedOut };
  }

  // 9. Advance Week & Evaluate Quarter 1 Completion
  var endedWeek = S.week;
  S.week++;
  S.ap.current = S.ap.max;
  updateMarriageEligibility();

  if (S.week > S.maxWeeks) {
    S.gameOver = true;
    S.finalEquity = computeNetEquity();
    S.outcome = 'completed';
    if (
      S.finalEquity >= 250000 &&
      S.stats.sitesCompleted >= 2 &&
      S.stats.unbilledSaved >= 12000 &&
      S.reputation >= 68 &&
      S.stats.burnoutWeeks === 0 &&
      S.companyCash >= 40000 &&
      S.secondHq.status !== 'available'
    ) {
      S.rank = 'legendary';
    } else if (S.finalEquity >= 145000 && S.stats.sitesCompleted >= 1 && S.reputation >= 56) {
      S.rank = 'thriving';
    } else if (S.finalEquity >= 95000 && S.companyCash >= 0) {
      S.rank = 'stable';
    } else {
      S.rank = 'survived';
    }
  }

  return { ok: true, weekEnded: endedWeek, report: report, gameOver: S.gameOver, outcome: S.outcome, rank: S.rank, burnedOut: burnedOut };
}

/* ---------- Unified Safe Persistence (save_v4_sandbox + Backup + XSS Sanitization) ---------- */
function sanitizeSandboxState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (Number(raw.schemaVersion) !== GAME_META.schemaVersion || raw.saveFormat !== GAME_META.saveFormat) return null;
  var base = newSandboxGame(raw.seed || 424242);
  base.rngState = (Number(raw.rngState) | 0) || base.rngState;
  base.week = Math.round(clampNum(raw.week, 1, GAME_META.maxWeeks + 1));
  base.age = Math.round(clampNum(raw.age, 25, 80));
  base.maritalStatus = raw.maritalStatus === 'married' ? 'married' : 'single';
  base.ap = {
    current: Math.round(clampNum(raw.ap && raw.ap.current, 0, GAME_META.apPerWeek)),
    max: GAME_META.apPerWeek
  };
  base.energy = Math.round(clampNum(raw.energy, 0, 100));
  base.companyCash = Math.round(clampNum(raw.companyCash, -500000, 50000000));
  base.personalCash = Math.round(clampNum(raw.personalCash, -50000, 50000000));
  base.ownerLoanBalance = Math.round(clampNum(raw.ownerLoanBalance, 0, 50000000));
  base.reputation = Math.round(clampNum(raw.reputation, 0, 100));
  base.quality = Math.round(clampNum(raw.quality, 0, 100));
  base.competitorPressure = Math.round(clampNum(raw.competitorPressure, 0, 100));
  base.weeklyPayroll = Math.round(clampNum(raw.weeklyPayroll, 0, 500000));
  base.weeklyRent = Math.round(clampNum(raw.weeklyRent, 0, 500000));
  base.capacity = Math.round(clampNum(raw.capacity, 1, 2));
  base.lastCampaignWeek = Math.round(clampNum(raw.lastCampaignWeek, 0, 20));
  base.gameOver = !!raw.gameOver;
  base.outcome = raw.outcome ? sanitizeText(raw.outcome, 24) : null;
  base.rank = raw.rank ? sanitizeText(raw.rank, 24) : null;
  base.finalEquity = Math.round(clampNum(raw.finalEquity, -500000, 50000000));

  if (raw.secondHq && typeof raw.secondHq === 'object') {
    base.secondHq.status = ['available', 'leased', 'owned'].indexOf(raw.secondHq.status) >= 0 ? raw.secondHq.status : 'available';
    base.secondHq.mode = ['lease', 'buy'].indexOf(raw.secondHq.mode) >= 0 ? raw.secondHq.mode : null;
    base.secondHq.equityValue = Math.round(clampNum(raw.secondHq.equityValue, 0, 5000000));
  }
  if (raw.staff && typeof raw.staff === 'object') {
    base.staff.managerHired = !!raw.staff.managerHired;
  }
  if (Array.isArray(raw.sites)) {
    base.sites = raw.sites.slice(0, 12).map(function (st) {
      return {
        id: sanitizeText(st.id || 'site', 32),
        name: sanitizeText(st.name || 'موقع', 64),
        totalValue: Math.round(clampNum(st.totalValue, 10000, 5000000)),
        progress: Math.round(clampNum(st.progress, 0, 100)),
        materialsNeeded: Math.round(clampNum(st.materialsNeeded, 0, 2000000)),
        materialsBought: !!st.materialsBought,
        unbilledScope: Math.round(clampNum(st.unbilledScope, 0, 2000000)),
        lastInspectedWeek: Math.round(clampNum(st.lastInspectedWeek, 0, 20)),
        depositCollected: Math.round(clampNum(st.depositCollected, 0, 2000000)),
        collectDelayWeeks: Math.round(clampNum(st.collectDelayWeeks, 1, 6)),
        marginPct: Math.round(clampNum(st.marginPct, -50, 80)),
        midBilled: !!st.midBilled,
        completed: !!st.completed
      };
    });
  }
  if (Array.isArray(raw.receivables)) {
    base.receivables = raw.receivables.slice(0, 20).map(function (x) {
      return {
        id: sanitizeText(x.id || 'rec', 32),
        label: sanitizeText(x.label || 'مستخلص', 64),
        amount: Math.round(clampNum(x.amount, 0, 5000000)),
        dueWeek: Math.round(clampNum(x.dueWeek, 1, 30))
      };
    });
  }
  if (Array.isArray(raw.payables)) {
    base.payables = raw.payables.slice(0, 20).map(function (x) {
      return {
        id: sanitizeText(x.id || 'pay', 32),
        label: sanitizeText(x.label || 'مورد', 64),
        amount: Math.round(clampNum(x.amount, 0, 5000000)),
        dueWeek: Math.round(clampNum(x.dueWeek, 1, 30))
      };
    });
  }
  if (Array.isArray(raw.campaigns)) {
    base.campaigns = raw.campaigns.slice(0, 10).map(function (x) {
      return { id: sanitizeText(x.id || 'cmp', 32), weeksLeft: Math.round(clampNum(x.weeksLeft, 0, 10)) };
    });
  }
  if (Array.isArray(raw.ledger)) {
    base.ledger = raw.ledger.slice(0, 40).map(function (x) {
      return {
        id: sanitizeText(x.id || 'lg', 32),
        week: Math.round(clampNum(x.week, 1, 20)),
        account: x.account === 'personal' ? 'personal' : 'company',
        kind: sanitizeText(x.kind || 'entry', 24),
        amount: Math.round(clampNum(x.amount, -50000000, 50000000)),
        note: sanitizeText(x.note || '', 90)
      };
    });
  }
  if (raw.lastTurnReport && Array.isArray(raw.lastTurnReport)) {
    base.lastTurnReport = raw.lastTurnReport.slice(0, 3).map(function (r) {
      return {
        priority: Math.round(clampNum(r.priority, 0, 100)),
        severity: sanitizeText(r.severity || 'neutral', 16),
        causeTag: sanitizeText(r.causeTag || '', 32),
        text: sanitizeText(r.text || '', 160),
        theoryId: sanitizeText(r.theoryId || 'wc', 24)
      };
    });
  }
  if (raw.curriculum && typeof raw.curriculum === 'object') {
    base.curriculum = { seenTheories: {}, masteredTheories: {}, objectivesDone: {} };
    var sk = Object.keys(raw.curriculum.seenTheories || {});
    for (var si = 0; si < sk.length && si < 60; si++) {
      var k1 = sanitizeText(sk[si], 24);
      if (k1) base.curriculum.seenTheories[k1] = Math.round(clampNum(raw.curriculum.seenTheories[sk[si]], 0, 999));
    }
    var mk = Object.keys(raw.curriculum.masteredTheories || {});
    for (var mi = 0; mi < mk.length && mi < 60; mi++) {
      var k2 = sanitizeText(mk[mi], 24);
      if (k2 && raw.curriculum.masteredTheories[mk[mi]]) base.curriculum.masteredTheories[k2] = true;
    }
    var ok = Object.keys(raw.curriculum.objectivesDone || {});
    for (var oi = 0; oi < ok.length && oi < 80; oi++) {
      var k3 = sanitizeText(ok[oi], 32);
      if (k3 && raw.curriculum.objectivesDone[ok[oi]]) base.curriculum.objectivesDone[k3] = true;
    }
  }
  if (raw.stats && typeof raw.stats === 'object') {
    base.stats.actionsTaken = Math.round(clampNum(raw.stats.actionsTaken, 0, 9999));
    base.stats.dealsWon = Math.round(clampNum(raw.stats.dealsWon, 0, 999));
    base.stats.dealsLost = Math.round(clampNum(raw.stats.dealsLost, 0, 999));
    base.stats.sitesCompleted = Math.round(clampNum(raw.stats.sitesCompleted, 0, 999));
    base.stats.unbilledSaved = Math.round(clampNum(raw.stats.unbilledSaved, 0, 9999999));
    base.stats.unbilledLost = Math.round(clampNum(raw.stats.unbilledLost, 0, 9999999));
    base.stats.burnoutWeeks = Math.round(clampNum(raw.stats.burnoutWeeks, 0, 99));
    base.stats.ownerInjected = Math.round(clampNum(raw.stats.ownerInjected, 0, 9999999));
    base.stats.ownerRepaid = Math.round(clampNum(raw.stats.ownerRepaid, 0, 9999999));
    if (raw.stats.actionsById && typeof raw.stats.actionsById === 'object') base.stats.actionsById = raw.stats.actionsById;
    if (raw.stats.nodesVisited && typeof raw.stats.nodesVisited === 'object') base.stats.nodesVisited = raw.stats.nodesVisited;
  }
  updateMarriageEligibility();
  return base;
}

function saveSandboxState(storageOverride) {
  var ls = storageOverride || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!ls || !S) return false;
  try {
    var payload = JSON.stringify(S);
    var prev = ls.getItem(GAME_META.saveKey);
    if (prev) ls.setItem(GAME_META.saveBackupKey, prev);
    ls.setItem(GAME_META.saveKey, payload);
    return true;
  } catch (e) {
    return false;
  }
}

function loadSandboxState(storageOverride) {
  var ls = storageOverride || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!ls) return null;
  var keys = [GAME_META.saveKey, GAME_META.saveBackupKey];
  for (var i = 0; i < keys.length; i++) {
    try {
      var raw = ls.getItem(keys[i]);
      if (!raw) continue;
      var parsed = JSON.parse(raw);
      var clean = sanitizeSandboxState(parsed);
      if (clean) return clean;
    } catch (e) {}
  }
  return null;
}

function hasSavedSandbox(storageOverride) {
  return !!loadSandboxState(storageOverride);
}

function clearSandboxSave(storageOverride) {
  var ls = storageOverride || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!ls) return;
  try {
    ls.removeItem(GAME_META.saveKey);
    ls.removeItem(GAME_META.saveBackupKey);
  } catch (e) {}
}
