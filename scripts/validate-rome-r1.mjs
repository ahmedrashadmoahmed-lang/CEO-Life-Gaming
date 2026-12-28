import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadSandboxSources() {
  const dataSrc = fs.readFileSync(path.join(ROOT, 'src/01-data.js'), 'utf8');
  const curSrc = fs.readFileSync(path.join(ROOT, 'src/01e-curriculum-mastery.js'), 'utf8');
  const constSrc = fs.readFileSync(path.join(ROOT, 'src/sandbox/00-constants.js'), 'utf8');
  const engineSrc = fs.readFileSync(path.join(ROOT, 'src/sandbox/01-engine.js'), 'utf8');
  const worldSrc = fs.readFileSync(path.join(ROOT, 'src/sandbox/02-world-map.js'), 'utf8');
  const uiSrc = fs.readFileSync(path.join(ROOT, 'src/sandbox/03-ui.js'), 'utf8');
  const tplSrc = fs.readFileSync(path.join(ROOT, 'src/sandbox/template.html'), 'utf8');

  const ctx = { window: {}, console };
  vm.createContext(ctx);
  vm.runInContext(dataSrc, ctx);
  vm.runInContext(curSrc, ctx);
  vm.runInContext(constSrc, ctx);

  return {
    meta: ctx.GAME_META,
    doors: ctx.SANDBOX_DOORS || [],
    nodes: ctx.SANDBOX_NODES || [],
    actions: ctx.SANDBOX_ACTIONS || [],
    active40: ctx.ACTIVE_THEORIES_40 || [],
    richCards: ctx.RICH_THEORY_CARDS || {},
    objectives: ctx.MBA_OBJECTIVES || [],
    sources: { constSrc, engineSrc, worldSrc, uiSrc, tplSrc }
  };
}

function validate(data) {
  const errors = [];
  const expectedNodes = ['hq', 'site', 'client', 'property', 'bank_supplier', 'apartment'];
  const expectedActions = ['marketing', 'negotiate_deal', 'site_inspect', 'buy_materials', 'second_hq', 'hire_manager', 'owner_loan', 'rest'];

  if (!data.meta || !String(data.meta.titleAr || '').includes('إمبراطورية CEO')) {
    errors.push('Brand titleAr must be إمبراطورية CEO');
  }
  if (data.meta && (data.meta.maxWeeks !== 12 || data.meta.apPerWeek !== 6 || data.meta.startAge !== 25)) {
    errors.push(`Invalid R1 meta bounds: maxWeeks=${data.meta.maxWeeks}, ap=${data.meta.apPerWeek}, age=${data.meta.startAge}`);
  }
  if (data.nodes.length !== 6) errors.push(`Expected EXACTLY 6 map nodes, got ${data.nodes.length}`);
  for (const id of expectedNodes) {
    if (!data.nodes.some(n => n.id === id)) errors.push(`Missing required map node: ${id}`);
  }
  if (data.actions.length !== 8) errors.push(`Expected EXACTLY 8 core actions, got ${data.actions.length}`);
  for (const id of expectedActions) {
    if (!data.actions.some(a => a.id === id)) errors.push(`Missing required action: ${id}`);
  }
  if (data.doors.length !== 5) errors.push(`Expected EXACTLY 5 Command Bar doors, got ${data.doors.length}`);
  if (data.active40.length !== 40) errors.push(`Expected 40 active theories, got ${data.active40.length}`);
  if (data.objectives.length !== 60) errors.push(`Expected 60 MBA objectives, got ${data.objectives.length}`);

  for (const tid of data.active40) {
    const card = data.richCards[tid];
    if (!card || !card.evidence || !card.limits || !card.misuse || !card.localLink) {
      errors.push(`Rich theory card missing 4 required fields for: ${tid}`);
    }
  }

  for (const [k, src] of Object.entries(data.sources)) {
    if (/Math\.random\s*\(/.test(src)) errors.push(`Forbidden Math.random() found in ${k}`);
  }
  if (/\b(nextRand|rnd|ri)\s*\(/.test(data.sources.worldSrc)) {
    errors.push('Forbidden simulation RNG call found in 02-world-map.js');
  }
  if (!data.sources.tplSrc.includes('إمبراطورية CEO')) {
    errors.push('Template HTML missing brand name إمبراطورية CEO');
  }
  return errors;
}

const data = loadSandboxSources();
const errs = validate(data);
console.log('ROME_R1_SCHEMA=' + JSON.stringify({
  brand: data.meta.titleAr,
  weeks: data.meta.maxWeeks,
  apPerWeek: data.meta.apPerWeek,
  nodeCount: data.nodes.length,
  actionCount: data.actions.length,
  doorCount: data.doors.length,
  activeTheories: data.active40.length,
  objectives: data.objectives.length,
  violations: errs.length
}));
if (errs.length > 0) {
  console.error('FAIL:', errs);
  process.exit(1);
}
console.log('PASS: Sprint R1 schema, strict 6-node / 8-action scope, brand, 40 rich theories & RNG isolation verified.');

if (process.argv.includes('--self-test')) {
  let caught = 0;
  const bad1 = structuredClone({ ...data, sources: { ...data.sources } });
  bad1.actions.push({ id: 'extra_9th' });
  if (validate(bad1).some(e => e.includes('EXACTLY 8'))) caught++;

  const bad2 = structuredClone({ ...data, sources: { ...data.sources } });
  bad2.nodes.push({ id: 'extra_7th' });
  if (validate(bad2).some(e => e.includes('EXACTLY 6'))) caught++;

  const bad3 = { ...data, sources: { ...data.sources, engineSrc: data.sources.engineSrc + '\nMath.random();' } };
  if (validate(bad3).some(e => e.includes('Math.random'))) caught++;

  const bad4 = { ...data, sources: { ...data.sources, worldSrc: data.sources.worldSrc + '\nnextRand();' } };
  if (validate(bad4).some(e => e.includes('02-world-map.js'))) caught++;

  const bad5 = { ...data, richCards: { ...data.richCards, wc: { evidence: 'x' } } };
  if (validate(bad5).some(e => e.includes('Rich theory card missing'))) caught++;

  console.log(`SELF_TEST_CAUGHT=${caught}/5`);
  if (caught !== 5) {
    console.error('FAIL: Negative self-test did not catch all 5 injected violations!');
    process.exit(1);
  }
  console.log('PASS: Negative self-test caught all 5 injected R1 violations.');
}
