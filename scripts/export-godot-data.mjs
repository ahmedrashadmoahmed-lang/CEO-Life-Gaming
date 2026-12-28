import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GODOT_DATA = path.join(ROOT, 'godot', 'data');
const GODOT_FONTS = path.join(ROOT, 'godot', 'assets', 'fonts');
fs.mkdirSync(GODOT_DATA, { recursive: true });
fs.mkdirSync(GODOT_FONTS, { recursive: true });

// 1. Export all 40 active MBA theories + 4-part rich cards + 60 objectives
const ctx = { window: {}, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/01-data.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/01e-curriculum-mastery.js'), 'utf8'), ctx);

const theoriesMap = {};
for (const t of (ctx.THEORIES || [])) theoriesMap[t.id] = t;

const active40 = ctx.ACTIVE_THEORIES_40 || [];
const richCards = ctx.RICH_THEORY_CARDS || {};
const exportedTheories = active40.map(id => {
  const base = theoriesMap[id] || { id, subj: 'إدارة أعمال', name: id, en: id, desc: '' };
  const rich = richCards[id] || {};
  return {
    id,
    subj: base.subj,
    name: base.name,
    en: base.en,
    desc: base.desc,
    evidence: rich.evidence || base.desc,
    limits: rich.limits || '',
    misuse: rich.misuse || '',
    localLink: rich.localLink || ''
  };
});

fs.writeFileSync(
  path.join(GODOT_DATA, 'theories_40.json'),
  JSON.stringify({ theories: exportedTheories, objectivesCount: (ctx.MBA_OBJECTIVES || []).length }, null, 2),
  'utf8'
);

// 2. Build exact 12x12 (144 tiles) grid_g1.json matching studio-game-designer + 5 studio-domain-expert fixes
const rows = [
  ['W','W','W','A','A','R','A','A','C','C','C','C'],
  ['W','W','W','A','A','R','A','A','C','C','G','G'],
  ['A','A','R','R','R','R','S1','A','C','C','G','G'],
  ['K','K','A','A','A','R','A','A','C','C','C','C'],
  ['K','K','A','G','G','R','A','A','S3','C','C','C'],
  ['R','R','R','R','R','R','R','R','R','R','R','R'],
  ['B','B','B','B','B','R','H','S0','C','R','S5','C'],
  ['B','B','B','B','S2','R','B','B','C','R','C','C'],
  ['B','B','B','P','B','R','B','B','C','R','C','C'],
  ['B','B','G','G','B','R','B','B','C','R','K','K'],
  ['B','B','G','G','B','R','S4','B','C','C','K','K'],
  ['B','B','B','B','B','R','B','B','C','C','C','C']
];

const tiles = [];
const counts = {};
for (let y = 0; y < 12; y++) {
  for (let x = 0; x < 12; x++) {
    const code = rows[y][x];
    const zone = code.startsWith('S') ? 'S' : code;
    counts[zone] = (counts[zone] || 0) + 1;
    tiles.push({
      x,
      y,
      zone,
      site_id: code.startsWith('S') ? code : '',
      owner: (code === 'H' || code === 'P') ? 'player' : (code === 'K' ? 'rival' : 'none'),
      building: code === 'H' ? 'hq' : (code === 'P' ? 'apartment' : (code === 'S0' ? 'site' : '')),
      level: (code === 'H' || code === 'P' || code === 'S0') ? 1 : 0,
      build_weeks_left: 0
    });
  }
}

const gridData = {
  title_ar: 'إمبراطورية CEO',
  title_en: 'CEO Empire',
  version: 'g1-godot4',
  width: 12,
  height: 12,
  weeks_in_quarter: 12,
  ap_per_week: 6,
  start_age: 25,
  start_company_cash: 265000,
  start_personal_cash: 25000,
  ceo_weekly_salary: 3000,
  personal_weekly_living: 1500,
  marriage_age_threshold: 30,
  marriage_cash_threshold: 150000,
  zone_prices: { A: 70000, B: 40000, C: 22000 },
  holding_fee_rate_quarter: 0.02,
  buildings: {
    hq: {
      name: 'المقر الرئيسي',
      wallet: 'company',
      costs: [0, 45000, 100000],
      ap: [0, 2, 3],
      build_weeks: [0, 2, 3],
      opex: [4000, 4200, 6800],
      max_sites: [1, 2, 3],
      theory_id: 'delegation'
    },
    warehouse: {
      name: 'مخزن خامات',
      wallet: 'company',
      costs: [32000, 42000, 85000],
      ap: [1, 1, 2],
      build_weeks: [1, 2, 2],
      opex: [700, 1200, 1900],
      logistics_discount: [0.03, 0.05, 0.07],
      range: [3, 3, 4],
      theory_id: 'jit'
    },
    showroom: {
      name: 'معرض أنظمة ومركز صيانة',
      wallet: 'company',
      costs: [48000, 68000, 120000],
      ap: [2, 2, 3],
      build_weeks: [2, 2, 3],
      opex: [0, 0, 0],
      sla_weekly_net: [2500, 3500, 4500],
      theory_id: 'npv'
    },
    sales_office: {
      name: 'مكتب مبيعات',
      wallet: 'company',
      costs: [35000, 52000, 95000],
      ap: [1, 2, 2],
      build_weeks: [1, 2, 2],
      opex: [1500, 2400, 3600],
      margin_bonus: [0.04, 0.08, 0.12],
      theory_id: '4ps'
    },
    apartment: {
      name: 'شقة المؤسس',
      wallet: 'personal',
      costs: [0, 45000, 110000],
      ap: [0, 1, 2],
      build_weeks: [0, 1, 2],
      opex: [1500, 2400, 3800],
      burnout_recovery: [4, 8, 12],
      theory_id: 'burnout'
    }
  },
  counts,
  tiles
};

if (tiles.length !== 144) throw new Error(`Expected 144 tiles, got ${tiles.length}`);
fs.writeFileSync(path.join(GODOT_DATA, 'grid_g1.json'), JSON.stringify(gridData, null, 2), 'utf8');

// 3. Extract OFL Readex Pro Arabic & Latin woff2 subsets from fonts.css
const fontsCss = fs.readFileSync(path.join(ROOT, 'src/styles/fonts.css'), 'utf8');
const rpMatches = [...fontsCss.matchAll(/font-family:"Readex Pro"[\s\S]*?base64,([A-Za-z0-9+/=]+)/g)];
if (rpMatches[0]) {
  fs.writeFileSync(path.join(GODOT_FONTS, 'ReadexPro-Arabic.woff2'), Buffer.from(rpMatches[0][1], 'base64'));
}
if (rpMatches[1]) {
  fs.writeFileSync(path.join(GODOT_FONTS, 'ReadexPro-Latin.woff2'), Buffer.from(rpMatches[1][1], 'base64'));
}

console.log('EXPORT_GODOT_DATA_OK=' + JSON.stringify({
  theories: exportedTheories.length,
  objectives: (ctx.MBA_OBJECTIVES || []).length,
  tiles: tiles.length,
  counts,
  woff2ArabicExtracted: !!rpMatches[0],
  woff2LatinExtracted: !!rpMatches[1]
}));
