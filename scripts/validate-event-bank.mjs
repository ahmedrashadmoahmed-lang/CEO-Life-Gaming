import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BANNED_DOMAIN_RE = /مغسل|مغاسل|فندق|فنادق|مفروشات|غسيل ملابس|مغسلة/;
const RNG_RE = /\b(rnd|pick|ri|chance|nextRand|Math\.random)\s*\(/;
const HEDGED_RE = /(^|[\s،.:«"؛(])(قد|ربما)([\s،.:»"؛)]|$)/;
const EXPECTED_QUARTERS = { 1: 15, 2: 16, 3: 15, 4: 14 };
const VALID_CEO_IDS = new Set(['heir', 'connector', 'engineer', 'accountant', 'gambler', 'street']);

function loadBank() {
  const dataSrc = fs.readFileSync(path.join(ROOT, 'src/01-data.js'), 'utf8');
  const bankSrc = fs.readFileSync(path.join(ROOT, 'src/01c-blue-line-bank.js'), 'utf8');
  const personaSrc = fs.readFileSync(path.join(ROOT, 'src/01d-ceo-personas.js'), 'utf8');
  const curSrc = fs.readFileSync(path.join(ROOT, 'src/01e-curriculum-mastery.js'), 'utf8');
  const ctx = { window: {}, console };
  vm.createContext(ctx);
  vm.runInContext(dataSrc, ctx);
  vm.runInContext(bankSrc, ctx);
  vm.runInContext(personaSrc, ctx);
  vm.runInContext(curSrc, ctx);
  return {
    bankSrc,
    personaSrc,
    curSrc,
    theories: ctx.THEORIES || [],
    decisions: ctx.DECISIONS || [],
    season2Decisions: ctx.SEASON2_DECISIONS || [],
    foundingSeeds: ctx.FOUNDING_SEEDS || [],
    characters: ctx.BLUE_LINE_CHARACTERS || {},
    ceoPersonas: ctx.CEO_PERSONAS || [],
    personaProfiles: ctx.CEO_PERSONA_PROFILES || {},
    personaEvents: ctx.PERSONA_EVENTS || [],
    activeTheories40: ctx.ACTIVE_THEORIES_40 || [],
    richTheoryCards: ctx.RICH_THEORY_CARDS || {},
    mbaObjectives: ctx.MBA_OBJECTIVES || [],
    masteryEvents: ctx.CURRICULUM_MASTERY_EVENTS || [],
    bank: ctx.BLUE_LINE_BANK || { adminEvents: [], lifeEvents: [] }
  };
}

function optionBalanceScores(fx) {
  const weights = {
    cash: 1 / 10000, debt: -1 / 10000, rep: 1, morale: 1,
    sat: 1, trust: 1, quality: 1, stress: -0.6, energy: 0.4,
    family: 1, materials: 0.2
  };
  let pos = 0, neg = 0;
  for (const [k, v] of Object.entries(fx || {})) {
    const w = weights[k];
    if (w == null || typeof v !== 'number') continue;
    const score = v * w;
    if (score > 0) pos += score;
    else if (score < 0) neg += score;
  }
  return { pos, neg };
}

export function validateBank(bankObj, meta) {
  const errors = [];
  const validTheoryIds = new Set(meta.theories.map(t => t.id));
  const validSpeakers = new Set(Object.keys(meta.characters));

  const admin = Array.isArray(bankObj.adminEvents) ? bankObj.adminEvents : [];
  const life = Array.isArray(bankObj.lifeEvents) ? bankObj.lifeEvents : [];

  if (admin.length !== 60) {
    errors.push(`COUNT_ADMIN: expected 60 admin events, got ${admin.length}`);
  }
  if (life.length !== 15) {
    errors.push(`COUNT_LIFE: expected 15 life moments (Q1=3,Q2=4,Q3=4,Q4=4), got ${life.length}`);
  }

  // RNG prohibition in data file
  if (meta.bankSrc && RNG_RE.test(meta.bankSrc)) {
    errors.push('RNG_IN_BANK: src/01c-blue-line-bank.js must contain zero RNG calls');
  }

  // Course & Quarter distributions (admin events)
  const qCounts = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const courseCounts = {};
  const seenIds = new Set();

  for (const ev of admin) {
    if (qCounts[ev.quarter] != null) qCounts[ev.quarter]++;
    else errors.push(`BAD_QUARTER [${ev.id}]: ${ev.quarter}`);
    courseCounts[ev.course] = (courseCounts[ev.course] || 0) + 1;
  }

  for (const [q, exp] of Object.entries(EXPECTED_QUARTERS)) {
    if (qCounts[q] !== exp) {
      errors.push(`QUARTER_DIST: Q${q} expected ${exp}, got ${qCounts[q]}`);
    }
  }

  const courses = Object.keys(courseCounts);
  if (courses.length !== 20) {
    errors.push(`COURSE_COUNT: expected 20 MBA courses, got ${courses.length}`);
  }
  for (const [c, cnt] of Object.entries(courseCounts)) {
    if (cnt !== 3) errors.push(`COURSE_DIST [${c}]: expected 3, got ${cnt}`);
  }

  // Per-event strict checks (admin + life)
  for (const ev of [...admin, ...life]) {
    const id = ev && ev.id;
    if (!id || typeof id !== 'string') {
      errors.push('MISSING_ID: event missing unique string id');
      continue;
    }
    if (seenIds.has(id)) errors.push(`DUP_ID: ${id}`);
    seenIds.add(id);

    if (!ev.triggerText || !ev.trigger || typeof ev.trigger !== 'object') {
      errors.push(`MISSING_TRIGGER [${id}]`);
    }
    if (!ev.speakerId || !validSpeakers.has(ev.speakerId)) {
      errors.push(`UNKNOWN_SPEAKER [${id}]: ${ev.speakerId}`);
    }
    if (!ev.theoryId || !validTheoryIds.has(ev.theoryId)) {
      errors.push(`BAD_THEORY_ID [${id}]: ${ev.theoryId}`);
    }
    if (!ev.theoryBadge || typeof ev.theoryBadge !== 'string') {
      errors.push(`MISSING_THEORY_BADGE [${id}]`);
    } else if (ev.theoryBadge.length > 90) {
      errors.push(`THEORY_LEN [${id}]: ${ev.theoryBadge.length} > 90 ("${ev.theoryBadge}")`);
    }
    if (!ev.scene || typeof ev.scene !== 'string') {
      errors.push(`MISSING_SCENE [${id}]`);
    } else if (ev.scene.length > 160) {
      errors.push(`SCENE_LEN [${id}]: ${ev.scene.length} > 160 ("${ev.scene}")`);
    }
    if (!ev.aftermath || typeof ev.aftermath !== 'string') {
      errors.push(`MISSING_AFTERMATH [${id}]`);
    }
    const ceoKeys = Object.keys(ev.ceoVariations || {}).filter(k => VALID_CEO_IDS.has(k) && String(ev.ceoVariations[k] || '').trim());
    if (ceoKeys.length < 2) {
      errors.push(`CEO_VARIATIONS [${id}]: expected >= 2 canonical CEO variations, got ${ceoKeys.length}`);
    }

    if (!Array.isArray(ev.opts) || ev.opts.length !== 3) {
      errors.push(`OPT_COUNT [${id}]: expected 3 options, got ${ev.opts ? ev.opts.length : 0}`);
    } else {
      let optTradeoffFail = 0;
      ev.opts.forEach((o, idx) => {
        if (!o || !o.t || typeof o.t !== 'string') {
          errors.push(`OPT_MISSING [${id}#${idx}]`);
          return;
        }
        if (o.t.length > 85) {
          errors.push(`OPT_LEN [${id}#${idx}]: ${o.t.length} > 85 ("${o.t}")`);
        }
        if (!o.outcome || typeof o.outcome !== 'string') {
          errors.push(`OPT_MISSING_OUTCOME [${id}#${idx}]`);
        } else if (o.chance == null && HEDGED_RE.test(o.outcome)) {
          errors.push(`HEDGED_OUTCOME [${id}#${idx}]: deterministic outcome must not use قد/ربما ("${o.outcome}")`);
        }
        if (!o.later || !o.later.fx || !o.later.days) {
          errors.push(`OPT_MISSING_LATER [${id}#${idx}]`);
        }
        const bal = optionBalanceScores(o.fx);
        if (bal.pos <= 0 || bal.neg >= 0) {
          optTradeoffFail++;
          errors.push(`OPT_NO_TRADEOFF [${id}#${idx}]: pos=${bal.pos.toFixed(2)}, neg=${bal.neg.toFixed(2)}`);
        }
      });
      if (optTradeoffFail === 0 && ev.kind === 'admin') {
        // Also ensure no single option strictly beats both others in BOTH pos and neg
        const scores = ev.opts.map(o => optionBalanceScores(o.fx));
        for (let i = 0; i < 3; i++) {
          const dominates = [0, 1, 2].filter(j => j !== i).every(j =>
            scores[i].pos > scores[j].pos && scores[i].neg > scores[j].neg
          );
          if (dominates) {
            errors.push(`OPT_DOMINANT [${id}#${i}]: strictly dominates both alternatives`);
          }
        }
      }
    }

    // Zero laundry/hotel/furnishings content anywhere
    const allText = JSON.stringify(ev);
    if (BANNED_DOMAIN_RE.test(allText)) {
      errors.push(`BANNED_DOMAIN [${id}]: contains forbidden non-contracting term`);
    }
  }

  // Distinct progressive themes check (later effects must NOT be identical across paired events)
  const progPairs = [
    ['INTL-Q2-01', 'INTL-Q4-02'],
    ['QUAL-Q1-01', 'QUAL-Q3-01'],
    ['LAW-Q1-01', 'LAW-Q2-01'],
    ['LAW-Q2-01', 'LAW-Q3-01']
  ];
  const byId = Object.fromEntries(admin.map(e => [e.id, e]));
  for (const [aId, bId] of progPairs) {
    const a = byId[aId], b = byId[bId];
    if (a && b) {
      const aLater = JSON.stringify(a.opts.map(o => o.later));
      const bLater = JSON.stringify(b.opts.map(o => o.later));
      if (aLater === bLater) errors.push(`DUP_PROGRESSIVE_LATER: ${aId} === ${bId}`);
    }
  }

  // Validate Slice 3: 6 canonical CEO personas & 12 persona-specific events (2 each)
  if (meta.personaSrc && RNG_RE.test(meta.personaSrc)) {
    errors.push('RNG_IN_PERSONAS: src/01d-ceo-personas.js must contain zero RNG calls');
  }
  const pProfiles = meta.personaProfiles || {};
  const pEvents = Array.isArray(meta.personaEvents) ? meta.personaEvents : [];
  for (const pid of VALID_CEO_IDS) {
    if (!pProfiles[pid]) errors.push(`MISSING_PERSONA_PROFILE: ${pid}`);
  }
  if (pEvents.length !== 12) {
    errors.push(`PERSONA_EVENT_COUNT: expected 12 persona events (6x2), got ${pEvents.length}`);
  }
  const perCounts = {};
  for (const pe of pEvents) {
    if (!pe || !pe.id) { errors.push('PERSONA_MISSING_ID'); continue; }
    if (seenIds.has(pe.id)) errors.push(`DUP_ID: ${pe.id}`);
    seenIds.add(pe.id);
    if (!VALID_CEO_IDS.has(pe.personaId)) errors.push(`BAD_PERSONA_ID [${pe.id}]: ${pe.personaId}`);
    perCounts[pe.personaId] = (perCounts[pe.personaId] || 0) + 1;
    if (!validSpeakers.has(pe.speakerId)) errors.push(`UNKNOWN_SPEAKER [${pe.id}]: ${pe.speakerId}`);
    if (!validTheoryIds.has(pe.theoryId)) errors.push(`BAD_THEORY_ID [${pe.id}]: ${pe.theoryId}`);
    if (!pe.theoryBadge || pe.theoryBadge.length > 90) errors.push(`THEORY_LEN [${pe.id}]: ${pe.theoryBadge ? pe.theoryBadge.length : 0}`);
    if (!pe.scene || pe.scene.length > 160) errors.push(`SCENE_LEN [${pe.id}]: ${pe.scene ? pe.scene.length : 0}`);
    if (!Array.isArray(pe.opts) || pe.opts.length !== 3) {
      errors.push(`OPT_COUNT [${pe.id}]: expected 3`);
    } else {
      let tf = 0;
      pe.opts.forEach((o, idx) => {
        if (!o || !o.t || o.t.length > 85) errors.push(`OPT_LEN [${pe.id}#${idx}]: ${o && o.t ? o.t.length : 0}`);
        if (!o.outcome || !o.later || !o.later.fx || !o.later.days) errors.push(`OPT_MISSING_LATER [${pe.id}#${idx}]`);
        if (o.outcome && o.chance == null && HEDGED_RE.test(o.outcome)) {
          errors.push(`HEDGED_OUTCOME [${pe.id}#${idx}]: deterministic outcome must not use قد/ربما ("${o.outcome}")`);
        }
        const bal = optionBalanceScores(o.fx);
        if (bal.pos <= 0 || bal.neg >= 0) { tf++; errors.push(`OPT_NO_TRADEOFF [${pe.id}#${idx}]: pos=${bal.pos.toFixed(2)}, neg=${bal.neg.toFixed(2)}`); }
      });
      if (tf === 0) {
        const sc = pe.opts.map(o => optionBalanceScores(o.fx));
        for (let i = 0; i < 3; i++) {
          if ([0, 1, 2].filter(j => j !== i).every(j => sc[i].pos > sc[j].pos && sc[i].neg > sc[j].neg)) {
            errors.push(`OPT_DOMINANT [${pe.id}#${i}]: strictly dominates both alternatives`);
          }
        }
      }
    }
    if (BANNED_DOMAIN_RE.test(JSON.stringify(pe))) errors.push(`BANNED_DOMAIN [${pe.id}]`);
  }
  for (const pid of VALID_CEO_IDS) {
    if (perCounts[pid] !== 2) errors.push(`PERSONA_EVENT_DIST [${pid}]: expected 2, got ${perCounts[pid] || 0}`);
  }

  // Muse Fix #2: Reachability gate for legacy DECISIONS (Season 1) and SEASON2_DECISIONS (Season 2+)
  const decPool = Array.isArray(meta.decisions) ? meta.decisions : [];
  const s2Pool = Array.isArray(meta.season2Decisions) ? meta.season2Decisions : [];
  decPool.forEach((d, idx) => {
    if (d && d.stages != null) {
      if (!Array.isArray(d.stages) || d.stages.length !== 2 || d.stages[0] < 1 || d.stages[0] > 4 || d.stages[1] < d.stages[0]) {
        errors.push(`UNREACHABLE_DECISION [DECISIONS#${idx}:${d.title || ''}]: stages=${JSON.stringify(d.stages)}`);
      }
    }
  });
  s2Pool.forEach((d, idx) => {
    if (!d || !Array.isArray(d.stages) || d.stages.length !== 2 || d.stages[0] < 5 || d.stages[0] > 8 || d.stages[1] < d.stages[0]) {
      errors.push(`UNREACHABLE_S2_DECISION [SEASON2_DECISIONS#${idx}:${d && d.title || ''}]: stages=${JSON.stringify(d && d.stages)}`);
    }
  });

  // Slice 4 Curriculum & Mastery Gate (40 active theories, 40+ rich cards, 60 objectives, 15 mastery events, 168 total)
  if (meta.curSrc && RNG_RE.test(meta.curSrc)) {
    errors.push('RNG_IN_CURRICULUM: src/01e-curriculum-mastery.js must contain zero RNG calls');
  }
  const active40 = Array.isArray(meta.activeTheories40) ? meta.activeTheories40 : [];
  const richCards = meta.richTheoryCards || {};
  const objectives = Array.isArray(meta.mbaObjectives) ? meta.mbaObjectives : [];
  const mastery = Array.isArray(meta.masteryEvents) ? meta.masteryEvents : [];
  const seeds = Array.isArray(meta.foundingSeeds) ? meta.foundingSeeds : [];
  const validCourseSet = new Set(courses);

  if (active40.length !== 40 || new Set(active40).size !== 40) {
    errors.push(`ACTIVE_THEORIES_40: expected 40 unique active theories, got ${active40.length} (${new Set(active40).size} unique)`);
  }
  const referencedTheories = new Set([
    ...admin.map(e => e.theoryId),
    ...life.map(e => e.theoryId),
    ...pEvents.map(e => e.theoryId),
    ...mastery.map(e => e.theoryId),
    ...decPool.map(e => e.theory),
    ...s2Pool.map(e => e.theory)
  ]);
  for (const tid of active40) {
    if (!validTheoryIds.has(tid)) errors.push(`BAD_ACTIVE_THEORY: ${tid}`);
    const rc = richCards[tid];
    if (!rc || !rc.evidence || !rc.limits || !rc.misuse || !rc.localLink) {
      errors.push(`MISSING_RICH_CARD [${tid}]: requires evidence, limits, misuse, localLink`);
    }
    if (!referencedTheories.has(tid)) {
      errors.push(`UNREFERENCED_ACTIVE_THEORY [${tid}]: no reachable event references it`);
    }
  }
  if (objectives.length !== 60) {
    errors.push(`OBJECTIVE_COUNT: expected 60 measurable objectives, got ${objectives.length}`);
  }
  const objIds = new Set();
  const objByCourse = {};
  for (const obj of objectives) {
    if (!obj || !obj.id || objIds.has(obj.id)) {
      errors.push(`BAD_OR_DUP_OBJECTIVE_ID: ${obj && obj.id}`);
      continue;
    }
    objIds.add(obj.id);
    if (!validCourseSet.has(obj.course)) errors.push(`BAD_OBJECTIVE_COURSE [${obj.id}]: ${obj.course}`);
    objByCourse[obj.course] = (objByCourse[obj.course] || 0) + 1;
    if (!validTheoryIds.has(obj.theoryId)) errors.push(`BAD_OBJECTIVE_THEORY [${obj.id}]: ${obj.theoryId}`);
    if (!Array.isArray(obj.eventIds) || !obj.eventIds.length) errors.push(`MISSING_OBJECTIVE_EVENTS [${obj.id}]`);
  }
  for (const c of courses) {
    if (objByCourse[c] !== 3) errors.push(`OBJECTIVE_COURSE_DIST [${c}]: expected 3, got ${objByCourse[c] || 0}`);
  }
  if (mastery.length !== 15) {
    errors.push(`MASTERY_EVENT_COUNT: expected 15 mastery events, got ${mastery.length}`);
  }
  const mQuarters = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const me of mastery) {
    if (!me || !me.id || seenIds.has(me.id)) { errors.push(`DUP_OR_MISSING_MASTERY_ID: ${me && me.id}`); continue; }
    seenIds.add(me.id);
    if (mQuarters[me.quarter] != null) mQuarters[me.quarter]++;
    else errors.push(`BAD_MASTERY_QUARTER [${me.id}]: ${me.quarter}`);
    if (!validSpeakers.has(me.speakerId)) errors.push(`UNKNOWN_SPEAKER [${me.id}]: ${me.speakerId}`);
    if (!validTheoryIds.has(me.theoryId)) errors.push(`BAD_THEORY_ID [${me.id}]: ${me.theoryId}`);
    if (!me.theoryBadge || me.theoryBadge.length > 90) errors.push(`THEORY_LEN [${me.id}]: ${me.theoryBadge ? me.theoryBadge.length : 0}`);
    if (!me.scene || me.scene.length > 160) errors.push(`SCENE_LEN [${me.id}]: ${me.scene ? me.scene.length : 0}`);
    if (!me.objectiveId || !objIds.has(me.objectiveId)) errors.push(`BAD_MASTERY_OBJECTIVE [${me.id}]: ${me.objectiveId}`);
    if (!Array.isArray(me.opts) || me.opts.length !== 3) errors.push(`OPT_COUNT [${me.id}]: expected 3`);
    else {
      let tf = 0;
      me.opts.forEach((o, idx) => {
        if (!o || !o.t || o.t.length > 85) errors.push(`OPT_LEN [${me.id}#${idx}]`);
        if (!o.outcome || !o.later || !o.later.fx || !o.later.days) errors.push(`OPT_MISSING_LATER [${me.id}#${idx}]`);
        if (o.outcome && o.chance == null && HEDGED_RE.test(o.outcome)) errors.push(`HEDGED_OUTCOME [${me.id}#${idx}]`);
        const bal = optionBalanceScores(o.fx);
        if (bal.pos <= 0 || bal.neg >= 0) { tf++; errors.push(`OPT_NO_TRADEOFF [${me.id}#${idx}]`); }
      });
      if (tf === 0) {
        const sc = me.opts.map(o => optionBalanceScores(o.fx));
        for (let i = 0; i < 3; i++) {
          if ([0, 1, 2].filter(j => j !== i).every(j => sc[i].pos > sc[j].pos && sc[i].neg > sc[j].neg)) {
            errors.push(`OPT_DOMINANT [${me.id}#${i}]`);
          }
        }
      }
    }
    if (BANNED_DOMAIN_RE.test(JSON.stringify(me))) errors.push(`BANNED_DOMAIN [${me.id}]`);
  }
  const authoredTotal = admin.length + life.length + pEvents.length + mastery.length + decPool.length + s2Pool.length;
  const totalReachable = authoredTotal + seeds.length;
  if (totalReachable !== 168) {
    errors.push(`TOTAL_EVENTS_168: expected 168 total reachable events (156 authored + 12 founding seeds), got ${totalReachable} (${authoredTotal} authored + ${seeds.length} seeds)`);
  }

  return {
    ok: errors.length === 0,
    errors,
    summary: {
      adminCount: admin.length,
      lifeCount: life.length,
      personaEventCount: pEvents.length,
      masteryEventCount: mastery.length,
      legacyS1Count: decPool.length,
      legacyS2Count: s2Pool.length,
      foundingSeedCount: seeds.length,
      totalReachableEvents: totalReachable,
      activeTheoryCount: active40.length,
      objectiveCount: objectives.length,
      courseCount: courses.length,
      quarters: qCounts,
      masteryQuarters: mQuarters,
      ceoPersonaCount: meta.ceoPersonas.length,
      characterCount: Object.keys(meta.characters).length
    }
  };
}

function writeCurriculumMatrix(loaded, summary) {
  const byCourse = {};
  for (const ev of loaded.bank.adminEvents) {
    byCourse[ev.course] = byCourse[ev.course] || { admin: [], mastery: [], objectives: [], theories: new Set() };
    byCourse[ev.course].admin.push(ev.id);
    byCourse[ev.course].theories.add(ev.theoryId);
  }
  for (const me of loaded.masteryEvents) {
    byCourse[me.course] = byCourse[me.course] || { admin: [], mastery: [], objectives: [], theories: new Set() };
    byCourse[me.course].mastery.push(me.id);
    byCourse[me.course].theories.add(me.theoryId);
  }
  for (const obj of loaded.mbaObjectives) {
    byCourse[obj.course] = byCourse[obj.course] || { admin: [], mastery: [], objectives: [], theories: new Set() };
    byCourse[obj.course].objectives.push(obj);
    byCourse[obj.course].theories.add(obj.theoryId);
  }
  const tName = Object.fromEntries(loaded.theories.map(t => [t.id, t.name]));
  const lines = [
    '# مصفوفة المنهج الكاملة للموسم الأول — «عشر سنين CEO» (مولّدة آليًا)',
    '',
    `> **إجمالي المنهج المتحقق آليًا:** \`${summary.courseCount}\` مادة MBA · \`${summary.objectiveCount}\` هدف تعلم · \`${summary.activeTheoryCount}\` نظرية نشطة ببطاقات غنية · \`${summary.totalReachableEvents}\` حدثًا قابلًا للظهور (\`${summary.adminCount}\` إداري + \`${summary.lifeCount}\` حياة + \`${summary.personaEventCount}\` شخصيات + \`${summary.masteryEventCount}\` إعادة اختبار إتقان + \`${summary.legacyS1Count}\` S1 قديم + \`${summary.legacyS2Count}\` S2 + \`${summary.foundingSeedCount}\` تأسيسية).`,
    '',
    '| # | المادة (MBA Course) | أحداث الخط الأزرق | أحداث الإتقان | النظريات المرتبطة | الأهداف القابلة للقياس (3) |',
    '| :-: | :--- | :--- | :--- | :--- | :--- |'
  ];
  let idx = 1;
  for (const [course, data] of Object.entries(byCourse)) {
    const ths = [...data.theories].map(id => tName[id] || id).join(' · ');
    const objs = data.objectives.map(o => `${o.id} (${o.tier}): ${o.title}`).join('<br>');
    lines.push(`| ${idx++} | **${course}** | ${data.admin.join(', ')} | ${data.mastery.join(', ') || '—'} | ${ths} | ${objs} |`);
  }
  lines.push('', '---', '', '*تم التوليد مباشرةً عبر `node scripts/validate-event-bank.mjs --write-matrix` من ملفات `src/` الفعلية.*');
  const outPath = path.join(ROOT, 'docs', 'CURRICULUM_MATRIX.md');
  fs.writeFileSync(outPath, lines.join('\n') + '\n', 'utf8');
  console.log(`WROTE_CURRICULUM_MATRIX=${outPath}`);
}

function main() {
  const selfTest = process.argv.includes('--self-test');
  const writeMatrix = process.argv.includes('--write-matrix');
  const loaded = loadBank();

  const res = validateBank(loaded.bank, loaded);
  console.log('BLUE_LINE_BANK_VALIDATION=' + JSON.stringify(res.summary));
  if (!res.ok) {
    console.error(`BANK_GATE_FAILED (${res.errors.length} violations):`);
    for (const err of res.errors) console.error('  - ' + err);
    process.exit(1);
  }
  console.log('PASS: Clean Blue Line event bank + Slice 4 curriculum passed all count, distribution, length, domain, tradeoff & CEO checks.');
  if (writeMatrix) writeCurriculumMatrix(loaded, res.summary);

  if (selfTest) {
    // Negative test: inject ONE violating event (wrong count + >160 scene + banned term + hedged outcome + unreachable + missing rich card)
    const poisoned = JSON.parse(JSON.stringify(loaded.bank));
    poisoned.adminEvents.push({
      id: 'BAD-TEST-99',
      kind: 'admin',
      quarter: 1,
      course: 'التمويل المؤسسي',
      speakerId: 'cfo',
      theoryId: 'wc',
      theoryBadge: 'شارة اختبار',
      triggerText: 'اختبار',
      trigger: { quarter: 1 },
      scene: 'مغسلة الفندق ' + 'س'.repeat(165),
      opts: [{ t: 'خيار واحد فقط', outcome: 'قد يرتفع الكاش لاحقًا', fx: { cash: 10000 }, later: { days: 5, fx: { cash: 1 } } }],
      aftermath: 'اختبار',
      ceoVariations: { heir: 'نص' }
    });
    const poisonedRich = { ...loaded.richTheoryCards, wc: null };
    const poisonedMeta = {
      ...loaded,
      richTheoryCards: poisonedRich,
      decisions: [...loaded.decisions, { title: 'قرار اختبار غير قابل للظهور', stages: [11, 12] }]
    };
    const negRes = validateBank(poisoned, poisonedMeta);
    if (negRes.ok) {
      console.error('SELF_TEST_FAILED: validator erroneously passed a poisoned bank!');
      process.exit(1);
    }
    console.log(`PASS: Negative self-test caught ${negRes.errors.length} injected violations as expected:`);
    for (const err of negRes.errors.slice(0, 6)) console.log('  [CAUGHT] ' + err);
    // Confirm clean bank still passes after removal
    const recheck = validateBank(loaded.bank, loaded);
    if (!recheck.ok) {
      console.error('SELF_TEST_RECHECK_FAILED');
      process.exit(1);
    }
    console.log('PASS: Re-check after removing test violation succeeded.');
  }
}

if (fileURLToPath(import.meta.url) === path.resolve(process.argv[1] || '')) {
  main();
}
