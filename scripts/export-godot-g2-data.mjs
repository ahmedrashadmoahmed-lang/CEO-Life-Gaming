import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GODOT_DATA = path.join(ROOT, 'godot', 'data');
fs.mkdirSync(GODOT_DATA, { recursive: true });

// 1. Reuse exact 12x12 (144 tiles) map layout from G1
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

// Explicit 7 Tier-4 Flagship A+ coordinates (verified by studio-domain-expert)
const tier4Coords = [
  [3, 0], [3, 1], [0, 2], [1, 2], // 4 riverfront (d(W) == 1)
  [4, 3], [3, 3], [2, 4]          // 3 prime park/road corners
];
const tier4Set = new Set(tier4Coords.map(([x, y]) => `${x},${y}`));

const tiles = [];
const counts = {};
for (let y = 0; y < 12; y++) {
  for (let x = 0; x < 12; x++) {
    const code = rows[y][x];
    const zone = code.startsWith('S') ? 'S' : code;
    counts[zone] = (counts[zone] || 0) + 1;
    let tier = 0;
    if (zone === 'C') tier = 1;
    else if (zone === 'B') tier = 2;
    else if (zone === 'A') tier = tier4Set.has(`${x},${y}`) ? 4 : 3;

    tiles.push({
      x,
      y,
      zone,
      land_tier: tier,
      site_id: code.startsWith('S') ? code : '',
      owner: (code === 'H' || code === 'P') ? 'player' : (code === 'K' ? 'rival' : 'none'),
      building: code === 'H' ? 'hq' : (code === 'P' ? 'apartment' : ''),
      level: (code === 'H' || code === 'P') ? 1 : 0,
      build_turns_left: 0,
      purchase_price: 0
    });
  }
}

const gridG2 = {
  version: 'g2-godot4',
  width: 12,
  height: 12,
  start_year: 2000,
  start_quarter: 1,
  max_turns: 108, // 2000 Q1 -> 2026 Q4 (27 years, Endless 2027+)
  ap_per_turn: 6,
  start_age: 25,
  start_reputation: 52,
  start_company_cash: 2400000,
  start_personal_cash: 250000,
  ceo_salary_by_era: [35000, 55000, 85000],
  personal_living_base: 30000,
  marriage_age_threshold: 30,
  marriage_cash_threshold: 1500000,
  marriage_cost: 600000,
  marriage_living_add: 6000,
  holding_fee_rate_quarter: 0.02,
  tier4_coords: tier4Coords,
  land_tiers: {
    '1': { name_ar: 'تأسيسية (صناعي)', name_en: 'Starter (Logistics)', base: 280000, min: 250000, max: 450000, min_era: 1, min_rep: 0 },
    '2': { name_ar: 'متوسطة (تجاري فرعي)', name_en: 'Mid (Mixed)', base: 880000, min: 750000, max: 1350000, min_era: 1, min_rep: 0 },
    '3': { name_ar: 'رئيسية (مناطق أعمال)', name_en: 'Prime (Business)', base: 2450000, min: 2200000, max: 3200000, min_era: 1, min_rep: 0 },
    '4': { name_ar: 'واجهة فاخرة A+', name_en: 'Flagship A+ Waterfront', base: 5100000, park_base: 4200000, min: 4500000, max: 6500000, min_era: 3, min_rep: 72 }
  },
  buildings: {
    hq: {
      name_ar: 'المقر الرئيسي',
      name_en: 'Headquarters',
      wallet: 'company',
      costs: [0, 550000, 1400000],
      ap: [0, 2, 3],
      build_turns: [0, 1, 2],
      opex: [25000, 60000, 110000],
      max_sites: [1, 2, 3],
      theory_id: 'delegation'
    },
    warehouse: {
      name_ar: 'مخزن خامات',
      name_en: 'Material Yard',
      wallet: 'company',
      costs: [320000, 550000, 950000],
      ap: [1, 1, 2],
      build_turns: [1, 1, 1],
      opex: [10000, 24000, 42000],
      logistics_discount: [0.03, 0.05, 0.07],
      range: [3, 3, 4],
      theory_id: 'jit'
    },
    showroom: {
      name_ar: 'معرض أنظمة وصيانة',
      name_en: 'O&M Showroom Hub',
      wallet: 'company',
      costs: [480000, 750000, 1300000],
      ap: [2, 2, 2],
      build_turns: [1, 1, 2],
      opex: [0, 0, 0], // sla_quarterly_net is already net after OpEx
      sla_quarterly_net: [75000, 105000, 135000],
      theory_id: 'npv'
    },
    sales_office: {
      name_ar: 'مكتب تعاقدات ومبيعات',
      name_en: 'Contracts & Sales Office',
      wallet: 'company',
      costs: [350000, 600000, 1050000],
      ap: [1, 1, 2],
      build_turns: [1, 1, 1],
      opex: [45000, 70000, 105000],
      quick_orders_q: [90000, 135000, 180000],
      bid_bonus: [0.06, 0.10, 0.14],
      theory_id: '4ps'
    },
    res_building: {
      name_ar: 'عمارة سكنية للبيع',
      name_en: 'Residential Building (Sell)',
      wallet: 'company',
      is_dev_property: true,
      dev_sell_mult: 1.32,
      costs: [650000, 950000, 1450000],
      ap: [1, 1, 2],
      build_turns: [2, 1, 1],
      opex: [0, 0, 0],
      rental_income: [85000, 130000, 190000],
      theory_id: 'npv'
    },
    comm_tower: {
      name_ar: 'مبنى إداري وتجاري',
      name_en: 'Commercial Plaza (Sell)',
      wallet: 'company',
      is_dev_property: true,
      dev_sell_mult: 1.38,
      min_era: 2,
      costs: [1200000, 1800000, 2600000],
      ap: [2, 2, 2],
      build_turns: [2, 2, 1],
      opex: [0, 0, 0],
      rental_income: [160000, 240000, 350000],
      theory_id: 'npv'
    },
    apartment: {
      name_ar: 'شقة المؤسس',
      name_en: 'Founder Residence',
      wallet: 'personal',
      costs: [0, 500000, 1200000],
      ap: [0, 1, 2],
      build_turns: [0, 1, 1],
      opex: [30000, 45000, 65000],
      burnout_recovery: [5, 9, 13],
      theory_id: 'burnout'
    }
  },
  // 6 multi-project General Contractor turnkey contracts (realistic 10x scale: 1.2M -> 10.8M)
  // Self-performed civil/structure/finishing; MEP & ELV (electric, HVAC, plumbing, fire, CCTV) subcontracted.
  tenders: [
    {
      id: 'S1', x: 6, y: 2, tier: 'small', min_era: 1, min_rep: 0, is_private: true,
      sector: 'residential_turnkey',
      mep_subcontract: true,
      phases: ['structure', 'finishing'],
      name_ar: 'عمارة سكنية (تسليم مفتاح) — المعادي',
      name_en: 'Turnkey Residential Building — Maadi',
      v_ref: 1200000, duration_q: 2, ipc_count: 2, mob_ratio: 0.10,
      bid_bond_rate: 0.015, lg_rate: 0.08, bid_prep_cost: 0
    },
    {
      id: 'S2', x: 4, y: 7, tier: 'small', min_era: 1, min_rep: 0, is_private: true,
      sector: 'commercial_turnkey',
      mep_subcontract: true,
      phases: ['equipment', 'structure'],
      name_ar: 'مبنى إداري وتجاري — مدينة نصر',
      name_en: 'Commercial Office Block — Nasr City',
      v_ref: 1800000, duration_q: 2, ipc_count: 2, mob_ratio: 0.10,
      bid_bond_rate: 0.015, lg_rate: 0.08, bid_prep_cost: 0
    },
    {
      id: 'S0', x: 7, y: 6, tier: 'medium', min_era: 1, min_rep: 0, is_private: false,
      sector: 'infrastructure',
      mep_subcontract: true,
      phases: ['equipment', 'structure', 'finishing'],
      name_ar: 'الخط الأزرق — المرحلة 1',
      name_en: 'Blue Line — Phase 1',
      v_ref: 3000000, duration_q: 3, ipc_count: 3, mob_ratio: 0.1167,
      bid_bond_rate: 0.015, lg_rate: 0.08, bid_prep_cost: 10000
    },
    {
      id: 'S3', x: 8, y: 4, tier: 'medium', min_era: 2, min_rep: 56, is_private: true,
      sector: 'admin_hq',
      mep_subcontract: true,
      phases: ['equipment', 'structure', 'finishing'],
      name_ar: 'مركز أعمال ومكاتب — القاهرة الجديدة',
      name_en: 'Business City Office Complex',
      v_ref: 4500000, duration_q: 4, ipc_count: 4, mob_ratio: 0.10,
      bid_bond_rate: 0.015, lg_rate: 0.08, bid_prep_cost: 10000
    },
    {
      id: 'S4', x: 6, y: 10, tier: 'mega', min_era: 3, min_rep: 68, is_private: false,
      sector: 'healthcare_smart',
      mep_subcontract: true,
      phases: ['equipment', 'structure', 'finishing'],
      name_ar: 'مجمع طبي وإداري ذكي — التجمع',
      name_en: 'Smart Medical & Admin Complex',
      v_ref: 7500000, duration_q: 5, ipc_count: 4, mob_ratio: 0.10,
      bid_bond_rate: 0.02, lg_rate: 0.08, bid_prep_cost: 25000
    },
    {
      id: 'S5', x: 10, y: 6, tier: 'mega', min_era: 3, min_rep: 70, is_private: false,
      sector: 'datacenter',
      mep_subcontract: true,
      phases: ['equipment', 'structure', 'finishing'],
      name_ar: 'مركز بيانات ومبنى رئيسي — العاصمة',
      name_en: 'Data Center Core & Shell Complex',
      v_ref: 10800000, duration_q: 6, ipc_count: 5, mob_ratio: 0.10,
      bid_bond_rate: 0.02, lg_rate: 0.08, bid_prep_cost: 25000
    }
  ],
  bid_strategies: {
    competitive: { mult: 0.92, base_prob: 0.78, min_era: 1, min_rep: 0, name_ar: 'منافس', name_en: 'Competitive' },
    balanced:    { mult: 1.00, base_prob: 0.52, min_era: 1, min_rep: 0, name_ar: 'متوازن', name_en: 'Balanced' },
    premium:     { mult: 1.11, base_prob: 0.22, min_era: 2, min_rep: 60, name_ar: 'متميز', name_en: 'Premium' }
  },
  eras: {
    '1': { name_ar: 'التأسيس', name_en: 'Startup', max_sites: 1 },
    '2': {
      name_ar: 'التوسع', name_en: 'Growth', max_sites: 2,
      req_hq_lv: 2, req_sites: 1, req_rep: 60, req_equity: 3000000, req_cash: 800000
    },
    '3': {
      name_ar: 'المجموعة', name_en: 'Empire', max_sites: 3,
      req_hq_lv: 3, req_sites: 4, req_rep: 72, req_equity: 8500000, req_max_burnout_turns: 1, req_gov_viol: 0
    }
  },
  // G2.1 Phased procurement: equipment hire (excavation) -> structure (rebar/cement/sand) -> finishing (paints/fit-out)
  // IAS 2 weighted-average inventory, IFRS 16.5 short-term prepaid hire, TOC spot shortage, holding cost (EOQ/WC).
  procurement: {
    resources: ['equipment', 'structure', 'finishing', 'elv_systems'],
    stored: ['structure', 'finishing', 'elv_systems'],
    base_price: { equipment: 160000, structure: 200000, finishing: 150000, elv_systems: 160000 },
    units_per_tier: { small: 1, medium: 2, mega: 3 },
    site_laydown: 2,
    warehouse_capacity: [6, 12, 20],
    equipment_cap: 6,
    spot_premium: 1.18,
    bottleneck_slowdown: 0.35,
    labor_shock_share: 0.25,
    holding_rate: 0.03,
    holding_rate_inflation: 0.05,
    normal_band: [0.88, 1.10],
    deal_chance: 0.25,
    deal_band: [0.75, 0.80],
    deal_others_bump: 0.06,
    shock_price_mul: {
      dotcom_enron_2001:      { equipment: 0.95, structure: 1.00, finishing: 1.05, elv_systems: 1.02 },
      fx_steel_2003:          { equipment: 1.10, structure: 1.42, finishing: 1.18, elv_systems: 1.15 },
      gfc_2008:               { equipment: 0.82, structure: 0.85, finishing: 0.92, elv_systems: 0.90 },
      regional_slowdown_2011: { equipment: 0.95, structure: 1.12, finishing: 1.08, elv_systems: 1.06 },
      fx_carillion_2016:      { equipment: 1.18, structure: 1.35, finishing: 1.28, elv_systems: 1.25 },
      covid_2020:             { equipment: 1.28, structure: 1.18, finishing: 1.40, elv_systems: 1.38 },
      inflation_rates_2022:   { equipment: 1.22, structure: 1.38, finishing: 1.30, elv_systems: 1.32 },
      ai_infra_2025:          { equipment: 1.18, structure: 1.05, finishing: 1.20, elv_systems: 1.25 }
    }
  },
  // All 8 verified real-world global/regional macro shocks (2000-2026, +-1Q deterministic jitter)
  shocks: [
    {
      id: 'dotcom_enron_2001',
      base_turn: 7, // 2001 Q3-Q4 (Enron Dec 2, 2001)
      duration: 2,
      jitter: true,
      title_ar: 'الدوت كوم وانهيار Enron (2001)',
      title_en: 'Dot-Com Bust & Enron (2001)',
      signal_ar: 'إشارة سوق: البنوك تشدّد المراجعة على الديون والأرباح الدفترية قبل نهاية العام.',
      signal_en: 'Market Signal: Banks tighten scrutiny on off-balance-sheet debt and premature earnings.',
      impact_ar: 'تشديد ائتمان + خصم ثقة على مخالفات الحوكمة + تفضيل الشركات ذات النقد القوي.',
      impact_en: 'Credit tightening + governance penalty + premium on cash-Conversion discipline.',
      case_ar: 'Enron (ديسمبر 2001) انهارت لإخفاء الديون وإثبات إيرادات مبكرة × Amazon نجت بسندات أوروبية قابلة للتحويل (فبراير 2000 ~690M€) ودورة نقد سالبة وحققت أول ربح في Q4 2001.',
      case_en: 'Enron (Dec 2, 2001) collapsed from hidden debt & premature revenue vs Amazon (Feb 2000 ~€690M convertible bond + negative CCC -> first GAAP profit Q4 2001).',
      theory_id: 'agency',
      cost_mul: 1.04, progress_mul: 1.0, extra_delay: 0, land_disc: 0.0, private_prob_adj: -0.05, gov_penalty: true
    },
    {
      id: 'fx_steel_2003',
      base_turn: 13, // 2003 Q1 (Egypt Jan 29, 2003)
      duration: 3,
      jitter: true,
      title_ar: 'تحرير الصرف وقفزة الحديد (2003)',
      title_en: '2003 FX Float & Steel Surge',
      signal_ar: 'إشارة سوق: ضغوط عملة وصعود طلب الصين على الحديد يهددان عقود السعر الثابت.',
      signal_en: 'Market Signal: FX pressure and China steel demand threaten fixed-price contracts.',
      impact_ar: '+20% تكلفة خامات على العقود بلا مخزون أمان أو تسعير متوازن.',
      impact_en: '+20% material cost spike on unhedged fixed-price contracts without yard buffer.',
      case_ar: 'يناير 2003 (تحرير الصرف المصري): شركات السعر الثابت بلا تحوّط نزفت هوامشها × الشركات التي أضافت بند تعديل الأسعار (FIDIC) ومخزون أمان حافظت على الربحية.',
      case_en: 'Jan 29, 2003 (Egypt FX float + steel supercycle): unhedged turnkey contractors bled margins vs firms using FIDIC price-escalation clauses.',
      theory_id: 'wc',
      cost_mul: 1.20, progress_mul: 1.0, extra_delay: 0, land_disc: 0.0, private_prob_adj: 0.0, gov_penalty: false
    },
    {
      id: 'gfc_2008',
      base_turn: 35, // 2008 Q3 (Lehman Sep 15, 2008)
      duration: 4,
      jitter: true,
      title_ar: 'الأزمة المالية العالمية (2008)',
      title_en: 'Global Financial Crisis (2008)',
      signal_ar: 'إشارة سوق: تعثر رهون عقارية ومطورين؛ البنوك تجمّد خطوط التسهيلات القصيرة.',
      signal_en: 'Market Signal: Mortgage stress & developer illiquidity; banks freeze short-term credit.',
      impact_ar: 'تأخر المستخلصات +1 ربع · تباطؤ المناقصات الخاصة (−25%) · خصم −30% على أراضي Tier 3/4.',
      impact_en: 'IPC delay +1Q · private tenders slower (-25%) · -30% distress discount on Tier 3/4 land.',
      case_ar: 'Lehman Brothers (سبتمبر 2008) أفلس بالرافعة المفرطة × Berkshire Hathaway احتفظت بسيولة 20B$+ واستثمرت 5B$ في Goldman و3B$ في GE وقت الهبوط.',
      case_en: 'Lehman Brothers (Sep 15, 2008) collapsed under leverage vs Berkshire Hathaway deploying $20B+ cash into Goldman ($5B) & GE ($3B).',
      theory_id: 'npv',
      cost_mul: 1.05, progress_mul: 0.90, extra_delay: 1, land_disc: 0.30, private_prob_adj: -0.15, gov_penalty: false
    },
    {
      id: 'regional_slowdown_2011',
      base_turn: 45, // 2011 Q1 (with 2014-2016 oil crash bridge note)
      duration: 4,
      jitter: true,
      title_ar: 'اضطرابات إقليمية وتباطؤ خاص (2011)',
      title_en: 'Regional Turbulence (2011–2013)',
      signal_ar: 'إشارة سوق: تجميد تراخيص خاصة وتأخر مدفوعات مطورين — عقود الصيانة SLA أكثر ثباتًا.',
      signal_en: 'Market Signal: Private permits stall & developer delays rise — O&M SLA contracts stay resilient.',
      impact_ar: 'ضغط على تحصيل المشاريع الخاصة فقط؛ ثبات العقود العامة ومركز الصيانة SLA.',
      impact_en: 'Slower private collections; public contracts & O&M SLA hub stay resilient.',
      case_ar: 'شركات اعتمدت على مطور خاص واحد توقفت (ثم ضغط هبوط النفط 2014–2016 على الخليج) × شركات التنويع بعقود التشغيل والصيانة SLA عبرت الأزمة.',
      case_en: 'Single-developer firms stalled (followed by the 2014–2016 oil crash austerity) vs diversified O&M SLA contractors.',
      theory_id: 'concentration',
      cost_mul: 1.06, progress_mul: 0.92, extra_delay: 1, land_disc: 0.15, private_prob_adj: -0.10, gov_penalty: false
    },
    {
      id: 'fx_carillion_2016',
      base_turn: 68, // 2016 Q4 (Egypt Nov 3, 2016 -> Carillion Jan 15, 2018)
      duration: 5,
      jitter: true,
      title_ar: 'تعويم 2016 ولعنة Carillion (2018)',
      title_en: '2016 FX Float & Carillion Collapse (2018)',
      signal_ar: 'إشارة سوق: موجة ارتفاع تكاليف + حروب أسعار شرسة في المناقصات الحكومية الثابتة.',
      signal_en: 'Market Signal: Currency reset spikes costs + fierce price wars on fixed-price bids.',
      impact_ar: '+18% تكاليف خامات · خطر مضاعف للعطاءات ذات الهامش الضيق (لعنة الفائز).',
      impact_en: '+18% material shock · heavy margin squeeze on competitive low-bid contracts (Winner\'s Curse).',
      case_ar: 'Carillion البريطانية (يناير 2018) صُفّيت إجباريًا بسبب مناقصات ثابتة السعر بهامش ضيق وديون × المقاولون المنضبطون تسعيريًا حافظوا على السيولة.',
      case_en: 'Carillion plc UK (Jan 15, 2018) liquidated over thin-margin fixed-price contracts & debt vs disciplined bidders protecting margins.',
      theory_id: 'gametheory',
      cost_mul: 1.18, progress_mul: 0.95, extra_delay: 0, land_disc: 0.0, private_prob_adj: -0.05, gov_penalty: false
    },
    {
      id: 'covid_2020',
      base_turn: 81, // 2020 Q1 (Mar 2020 lockdowns + Ever Given Mar 2021)
      duration: 5,
      jitter: true,
      title_ar: 'أزمة كورونا وسلاسل الإمداد (2020)',
      title_en: 'COVID-19 & Supply Chain Shock (2020)',
      signal_ar: 'إشارة سوق: إغلاقات عالمية وتعطّل موانئ وشحن (وEver Given 2021) — مخزون الأمان يحميك.',
      signal_en: 'Market Signal: Global lockdowns & port delays (incl. Ever Given 2021) — buffer yards shine.',
      impact_ar: 'تباطؤ المواقع −25% (يخف بمقر م2+) · +25% تكلفة للتوريد المباشر (المخزن يمتصها!) · طفرة المستشفيات ومراكز البيانات.',
      impact_en: 'Site slowdown -25% (eased by HQ Lv2+) · +25% spot freight spike cushioned by Warehouse Buffer · healthcare/data-center demand jumps.',
      case_ar: 'شركات \u2066Ford/GM\u2069 (توقفت مصانعها و\u206660-70K\u2069 سيارة بلا رقائق) و\u2066Katerra\u2069 (إفلاس يونيو \u20662021\u2069) مقابل \u2066Toyota\u2069 (مخزون أمان 2-6 أشهر رغم هبوط مؤقت بسبتمبر \u20662021\u2069) وشركتي \u2066Orascom\u2069 و\u2066Schneider Electric\u2069.',
      case_en: 'Ford/GM (60–70K unfinished vehicles) & Katerra (Ch. 11 Jun 6, 2021) vs Toyota (2–6mo buffer stock) & Orascom/Schneider regional buffers.',
      theory_id: 'jit',
      cost_mul: 1.25, progress_mul: 0.75, extra_delay: 0, land_disc: 0.0, private_prob_adj: 0.05, gov_penalty: false
    },
    {
      id: 'inflation_rates_2022',
      base_turn: 90, // 2022 Q2 (Fed peak 5.25-5.50% + Egypt 2022-2024)
      duration: 5,
      jitter: true,
      title_ar: 'التضخم العالمي والفائدة (2022–2024)',
      title_en: 'Global Inflation & Rate Hikes (2022–2024)',
      signal_ar: 'إشارة سوق: قفزة فائدة الفيدرالي (5.25–5.50%) وتكاليف التمويل والعملة المحلية.',
      signal_en: 'Market Signal: US Fed peaks at 5.25–5.50% while Egypt resets FX & rates (2022–2024).',
      impact_ar: 'زيادة رسوم حيازة الأراضي وتكلفة الضمانات البنكية · اختبار قوة التسعير.',
      impact_en: 'Higher LG & holding costs + input inflation · real pricing-power stress test.',
      case_ar: 'الشركات التي لم ترفع أسعارها رغم التضخم خسرت هوامشها × الشركات ذات قوة التسعير والانضباط النقدي تجاوزت موجة الفائدة.',
      case_en: 'Margin-compressed firms absorbed rate spikes vs pricing-power leaders hedging working capital.',
      theory_id: 'breakeven',
      cost_mul: 1.12, progress_mul: 1.0, extra_delay: 0, land_disc: 0.0, private_prob_adj: -0.05, gov_penalty: false
    },
    {
      id: 'ai_infra_2025',
      base_turn: 101, // 2025 Q1 -> 2026 Q4
      duration: 6,
      jitter: false,
      title_ar: 'طفرة الـ AI ومراكز البيانات (2025–2026)',
      title_en: 'AI & Smart Infra Boom (2025–2026)',
      signal_ar: 'إشارة سوق: توسع ضخم في مراكز البيانات والطاقة والتبريد الذكي يرفع فرص المشاريع الكبرى.',
      signal_en: 'Market Signal: Surge in data-center, power, cooling & smart-ELV capex fuels Mega tenders.',
      impact_ar: 'زيادة فرص الفوز بالمشاريع الكبرى (S4/S5) + مكافأة هامش للجاهزية التقنية والمقر م3.',
      impact_en: 'Higher Mega-tender (S4/S5) win odds & margins for Age III HQ Lv3 groups.',
      case_ar: 'الشركات الجاهزة بمقر م3 وكفاءات وتكامل مخزن/معرض/مبيعات حصدت عقود البنية التحتية للذكاء الاصطناعي.',
      case_en: 'Age III integrated groups with MEP/ELV capability & execution capacity captured the AI infrastructure cycle.',
      theory_id: 'vrio',
      cost_mul: 1.03, progress_mul: 1.06, extra_delay: 0, land_disc: 0.0, private_prob_adj: 0.14, gov_penalty: false
    }
  ],
  counts,
  tiles
};

if (tiles.length !== 144) throw new Error(`Expected 144 tiles, got ${tiles.length}`);
fs.writeFileSync(path.join(GODOT_DATA, 'grid_g2.json'), JSON.stringify(gridG2, null, 2), 'utf8');

// 2. Bilingual UI strings + FIDIC/MBA glossary (ONLY verified ReadexPro-Arabic/Latin glyphs!)
const strings = {
  app_title: { ar: 'إمبراطورية CEO', en: 'CEO Empire' },
  start_badge: { ar: '2000–2026+ · شبكة SimCity + عصور Age of Empires', en: '2000–2026+ · SimCity Grid + Eras' },
  start_sub: {
    ar: 'ابدأ في يناير 2000 وعمرك 25 سنة برأس مال حر. اشترِ أراضٍ من 250K إلى 6.5M، قدّم على عدة مناقصات، عبر أزمة 2008 وكورونا 2020، وابنِ إمبراطوريتك حتى 2026+!',
    en: 'Start in Jan 2000 at age 25 with free capital. Buy plots from 250K to 6.5M, bid on multiple tenders, survive 2008 & COVID-19 (2020), and build your empire to 2026+!'
  },
  btn_start: { ar: 'ابدأ الإمبراطورية', en: 'Start Empire' },
  btn_resume: { ar: 'استكمال الجولة المحفوظة', en: 'Resume Saved Game' },
  btn_lang_toggle: { ar: 'EN', en: 'عربي' },

  // TopHUD & BuildDock
  hud_corp: { ar: 'شركة', en: 'Corp' },
  hud_pers: { ar: 'شخصي', en: 'Pers' },
  hud_log: { ar: 'دفتر', en: 'Log' },
  hud_era_short: { ar: 'ع', en: 'A' },
  dock_land: { ar: 'أرض', en: 'Land' },
  dock_build: { ar: 'بناء', en: 'Build' },
  dock_tenders: { ar: 'المناقصات', en: 'Tenders' },
  dock_era: { ar: 'العصر', en: 'Era' },
  dock_next_q: { ar: 'الربع التالي', en: 'Next Q' },

  // Actions / common
  btn_close: { ar: 'إغلاق', en: 'Close' },
  btn_cancel: { ar: 'إلغاء', en: 'Cancel' },
  btn_confirm_build: { ar: 'تأكيد البناء', en: 'Confirm Build' },
  btn_buy_land: { ar: 'شراء الأرض', en: 'Buy Plot' },
  btn_sell_land: { ar: 'بيع الأرض (75%)', en: 'Sell Plot (75%)' },
  btn_upgrade: { ar: 'ترقية المبنى', en: 'Upgrade' },
  btn_rest: { ar: 'راحة وتعافٍ', en: 'Rest & Recover' },
  btn_inspect: { ar: 'تفقد الموقع', en: 'Inspect Site' },
  btn_focus_map: { ar: 'تركيز', en: 'Locate' },
  btn_submit_bid: { ar: 'تقديم العطاء', en: 'Submit Bid' },
  btn_advance_era: { ar: 'ترقية العصر', en: 'Advance Era' },
  btn_note_open: { ar: 'نوت · فهم القرار', en: 'Note · Why?' },
  btn_theory_more: { ar: 'التفاصيل النظرية', en: 'Full Theory Card' },
  btn_continue_q: { ar: 'متابعة اللعب', en: 'Continue' },
  btn_endless: { ar: 'متابعة بعد 2026 (مفتوح)', en: 'Continue Endless (2027+)' },
  btn_new_game: { ar: 'جولة جديدة (2000)', en: 'New Run (2000)' },
  btn_accept: { ar: 'قبول', en: 'Accept' },
  btn_reject: { ar: 'رفض', en: 'Reject' },

  // Sheets & tabs
  tenders_title: { ar: 'سوق المناقصات والمشاريع', en: 'Tenders & Active Projects' },
  tab_available: { ar: 'متاحة للتقديم', en: 'Open Tenders' },
  tab_active: { ar: 'مشاريعي النشطة', en: 'Active Sites' },
  lbl_slots: { ar: 'الفتحات', en: 'Slots' },
  lbl_contract: { ar: 'قيمة العقد', en: 'Contract' },
  lbl_duration: { ar: 'المدة', en: 'Duration' },
  lbl_bid_bond: { ar: 'خطاب ضمان ابتدائي', en: 'Bid Bond' },
  lbl_lg_locked: { ar: 'ضمان محجوز LG', en: 'LG Locked' },
  lbl_margin: { ar: 'هامش', en: 'Margin' },
  lbl_win: { ar: 'فوز', en: 'Win' },
  lbl_no_active: { ar: 'لا توجد مشاريع نشطة بعد — قدّم على مناقصة من التبويب الأول.', en: 'No active sites yet — bid on a tender first.' },
  lbl_overtrading_warn: { ar: 'تحذير: الإفراط في التوسع فوق السيولة (+12% تكلفة / بطء / احتراق)!', en: 'Warning: Overtrading! (+12% cost / slower / burnout)' },
  lbl_pending_bid: { ar: 'عطاء قيد البت', en: 'Bid Pending' },
  lbl_vo_pending: { ar: 'أمر تغيير VO معلّق', en: 'Pending Variation Order (VO)' },
  era_title: { ar: 'تطور الإمبراطورية (العصور)', en: 'Empire Progression (Eras)' },
  era_unlocks: { ar: 'ما سيُفتح في العصر التالي', en: 'Next Era Unlocks' },
  era_celebrate: { ar: 'ترقية عصر جديدة!', en: 'New Era Reached!' },
  report_title: { ar: 'تقرير الربع', en: 'Quarter Report' },
  note_title: { ar: 'نوت القرار الذكي', en: 'Smart Decision Note' },
  note_verdict: { ar: 'قرارك', en: 'Your Decision' },
  note_impact: { ar: 'أثّر على', en: 'Impact' },
  note_world: { ar: 'ماذا فعل العالم والنظرية؟', en: 'World Case & Theory' },
  notebook_title: { ar: 'دفتر القيد والسجل والنظريات', en: 'Ledger, History & Theories' },
  tab_ledger: { ar: 'دفتر القيد', en: 'Ledger' },
  tab_shocks: { ar: 'أحداث العالم', en: 'World Events' },
  tab_theories: { ar: 'النظريات', en: 'Theories' },
  legend_cheap: { ar: 'دون 50%', en: '<50% Safe' },
  legend_mid: { ar: '50-100%', en: '50-100% Tight' },
  legend_high: { ar: 'فوق 100%', en: '>100% Later' },
  marriage_title: { ar: 'قرار حياة شخصية: الزواج وتكوين أسرة', en: 'Personal Milestone: Marriage' },
  marriage_desc: {
    ar: 'وصلت لمرحلة استقرار. يمكنك الزواج الآن (600K من رصيدك الشخصي، −15 احتراق، +3 تعافٍ ربعي، +6K معيشة) أو التأجيل بلا عقوبة.',
    en: 'You reached personal stability. Marry now (600K personal, -15 burnout, +3 recovery/Q, +6K living) or defer with no penalty.'
  },
  btn_marry: { ar: 'تزوّج الآن (600K شخصي)', en: 'Marry Now (600K Personal)' },
  btn_defer: { ar: 'تأجيل الآن', en: 'Defer' },
  end_title_completed: { ar: 'ملحمة 2000–2026 مكتملة!', en: '2000–2026 Saga Complete!' },
  end_title_bankruptcy: { ar: 'إفلاس مالي — نهاية الجولة', en: 'Bankruptcy — Run Over' },
  end_title_burnout: { ar: 'انهيار تنفيذي (احتراق) — نهاية الجولة', en: 'Burnout Collapse — Run Over' },
  rank_legendary: { ar: 'أسطوري — إمبراطورية عابرة للأزمات', en: 'Legendary — Crisis-Proof Empire' },
  rank_thriving: { ar: 'مزدهر — شركة إقليمية قوية', en: 'Thriving — Strong Regional Firm' },
  rank_stable: { ar: 'مستقر — شركة راسخة', en: 'Stable — Solid Contractor' },
  rank_survived: { ar: 'ناجٍ من التقلبات', en: 'Survivor' },
  rank_failed: { ar: 'تعثّر', en: 'Failed' },
  tier_small: { ar: 'صغير', en: 'Small' },
  tier_medium: { ar: 'متوسط', en: 'Medium' },
  tier_mega: { ar: 'عملاق', en: 'Mega' },
  sec_evidence: { ar: 'الدليل الواقعي', en: 'Real-World Evidence' },
  sec_limits: { ar: 'حدود النظرية', en: 'Limits' },
  sec_misuse: { ar: 'سوء الاستخدام الشائع', en: 'Common Misuse' },
  sec_local: { ar: 'في سوق المقاولات', en: 'In Contracting' },
  wallet_corp: { ar: 'تمويل الشركة', en: 'Company Wallet' },
  wallet_pers: { ar: 'تمويل شخصي', en: 'Personal Wallet' },
  lbl_inject: { ar: 'ضخ من جيبك للشركة (200K)', en: 'Owner Equity Inject (200K)' },
  lbl_dividend: { ar: 'توزيع أرباح قانوني (150K)', en: 'Legal Dividend (150K)' },
  lbl_energy: { ar: 'الطاقة', en: 'Energy' },
  lbl_burnout: { ar: 'الاحتراق', en: 'Burnout' },
  lbl_rep: { ar: 'السمعة', en: 'Reputation' },
  lbl_eq: { ar: 'صافي الحقوق', en: 'Net Equity' },
  lbl_lg: { ar: 'الغطاء البنكي LG', en: 'Restricted LG' },
  lbl_re: { ar: 'الأرباح المحتجزة', en: 'Retained Earnings' },
  // G2.1 Phased procurement & specialised yard stock
  dock_supply: { ar: 'المخزن', en: 'Supply' },
  supply_title: { ar: 'المشتريات والمخزن حسب مرحلة التنفيذ', en: 'Procurement & Yard by Build Phase' },
  res_equipment: { ar: 'إيجار معدات الحفر', en: 'Excavation Equipment Hire' },
  res_structure: { ar: 'حديد وأسمنت ورمل', en: 'Rebar, Cement & Sand' },
  res_finishing: { ar: 'دهانات وتشطيبات', en: 'Paints & Finishes' },
  phase_equipment: { ar: 'الحفر والتمهيد', en: 'Excavation' },
  phase_structure: { ar: 'الأساسات والهيكل', en: 'Foundations & Frame' },
  phase_finishing: { ar: 'التشطيبات والديكور', en: 'Finishing & Decor' },
  lbl_phase_now: { ar: 'المرحلة الآن', en: 'Phase now' },
  lbl_need_q: { ar: 'احتياج هذا الربع', en: 'Needed this Q' },
  lbl_stock: { ar: 'في المخزن', en: 'In stock' },
  lbl_booked: { ar: 'محجوز', en: 'Booked' },
  lbl_price_q: { ar: 'سعر الوحدة', en: 'Unit price' },
  lbl_capacity: { ar: 'سعة التخزين', en: 'Storage' },
  lbl_shortage: { ar: 'عجز', en: 'Short' },
  lbl_deal: { ar: 'عرض تصفية', en: 'Clearance deal' },
  lbl_no_sites_supply: { ar: 'لا توجد مواقع نشطة — يمكنك التخزين مسبقًا إن كان السعر مناسبًا.', en: 'No active sites — you may stock ahead if the price is right.' },
  btn_secure_needs: { ar: 'تأمين احتياج الربع بنقرة', en: 'Secure this Q in one tap' },
  btn_buy_one: { ar: 'شراء +1', en: 'Buy +1' },
  btn_book_one: { ar: 'حجز +1', en: 'Book +1' },
  supply_hint: { ar: 'العجز يُشترى طارئًا بـ +18% ويبطئ الموقع. المعدات غير المستغلة تُحسب خسارة، والمخزون يكلّف 3% حيازة ربعيًا.', en: 'Shortfalls are bought at spot +18% and slow the site. Idle hire is a loss; stock costs 3% holding per quarter.' },
  // M1: Live clock, Campaign Objective, News Ticker, Contractor Grade (5->1) & Tender Fit Badges
  spd_pause: { ar: 'إيقاف', en: 'Pause' },
  lbl_grade: { ar: 'تصنيف المقاول', en: 'Contractor Grade' },
  lbl_grade_short: { ar: 'فئة', en: 'G' },
  lbl_objective: { ar: 'الهدف', en: 'Goal' },
  lbl_fit_good: { ar: 'مناسب لكاشك', en: 'Fits Cash' },
  lbl_fit_tight: { ar: 'ضغط سيولة', en: 'Tight Cash' },
  lbl_fit_high: { ar: 'أكبر من كاشك', en: 'Above Cash' },
  lbl_req_cash: { ar: 'سيولة مطلوبة', en: 'Cash Needed' },
  lbl_news: { ar: 'أخبار السوق', en: 'Market News' },
  lbl_auto_paused: { ar: 'إيقاف تلقائي لقرار مهم', en: 'Auto-paused for decision' },
  treasury_title: { ar: 'الخزينة والأصول والسيولة', en: 'Treasury, Assets & Cash' },
  btn_inject_10k: { ar: 'ضخ 100K من جيبك للشركة', en: 'Inject 100K Personal -> Corp' },
  btn_inject_20k: { ar: 'ضخ 200K من جيبك للشركة', en: 'Inject 200K Personal -> Corp' },
  btn_sell_prop: { ar: 'بيع العقار والأرض (70%)', en: 'Sell Property & Plot (70%)' },
  lbl_sellable_assets: { ar: 'أراضٍ وعقارات قابلة للبيع', en: 'Sellable Plots & Properties' },
  lbl_no_sellable: { ar: 'لا تملك أراضي أو عقارات إضافية للبيع (المقر والشقة غير قابلين للبيع).', en: 'No extra plots or properties to sell (HQ & Home are protected).' },
  btn_fix_cash: { ar: 'عالج السيولة الآن (ضخ كاش / بيع أصل)', en: 'Fix Cash Now (Inject / Sell Asset)' },
  btn_cancel_equip: { ar: 'إلغاء حجز المعدات', en: 'Cancel Hire' },
  bank_title: { ar: 'تمويل البنك (سعر فائدة متغير)', en: 'Bank Financing (Variable Rate)' },
  btn_tenor_bridge: { ar: 'جسر مشروع', en: 'Project Bridge' },
  btn_tenor_growth: { ar: 'تمويل توسّع 6Q', en: 'Growth 6Q' },
  btn_loan_50k: { ar: 'قرض 500K', en: 'Loan 500K' },
  btn_loan_100k: { ar: 'قرض 1M', en: 'Loan 1M' },
  btn_loan_200k: { ar: 'قرض 2M', en: 'Loan 2M' },
  btn_repay_loan: { ar: 'سداد مبكر للقرض', en: 'Repay Loan Early' },
  lbl_debt: { ar: 'ديون البنك', en: 'Bank Debt' },
  lbl_credit_avail: { ar: 'ائتمان متاح', en: 'Credit Avail' },
  btn_open_deal: { ar: 'شراء عرض التصفية (اختر الكمية)', en: 'Buy Clearance Deal (Pick Qty)' },
  lbl_direct_site: { ar: 'توصيل مباشر للموقع (+6%)', en: 'Direct-to-Site (+6%)' },
  btn_need_cash_help: { ar: 'نقص كاش؟ اضخ أو اقترض', en: 'Need Cash? Inject / Bank' },
  btn_expand_yard: { ar: 'توسيع المخزن', en: 'Build/Upgrade Yard' },
  btn_inject_5k: { ar: 'ضخ 50K', en: 'Inject 50K' },
  btn_inject_all: { ar: 'ضخ الكل', en: 'Inject All' },
  tab_supply_buy: { ar: 'شراء وبيع المخزن', en: 'Buy & Sell Yard' },
  tab_supply_dispatch: { ar: 'توزيع على المشاريع', en: 'Dispatch to Sites' },
  btn_dispatch_one: { ar: 'نقل +1', en: 'Dispatch +1' },
  btn_recall_one: { ar: 'إرجاع −1', en: 'Recall -1' },
  lbl_allocated: { ar: 'مخصص للموقع', en: 'Dispatched' },
  lbl_next_ipc: { ar: 'مستخلص قادم', en: 'Next IPC' },
  lbl_ready_site: { ar: 'جاهز للتنفيذ', en: 'Ready' },
  btn_open_dispatch: { ar: 'توزيع خامات للموقع', en: 'Dispatch Stock' },
  lbl_no_sites_dispatch: { ar: 'لا توجد مشاريع نشطة لتوزيع المخزون عليها — قدّم على مناقصة أولًا.', en: 'No active sites to dispatch stock to — bid on a tender first.' },
  tab_supply_credit: { ar: 'تفاوض الآجل', en: 'Trade Credit' },
  btn_negotiate_credit: { ar: 'تفاوض على الآجل', en: 'Negotiate Credit' },
  btn_buy_credit: { ar: 'شراء بالآجل (+1)', en: 'Buy on Credit (+1)' },
  btn_pay_supplier: { ar: 'سداد آجل المورد', en: 'Pay Supplier' },
  lbl_sup_volume: { ar: 'حجم التعامل', en: 'Volume' },
  lbl_sup_limit: { ar: 'حد الآجل', en: 'Credit Limit' },
  lbl_sup_used: { ar: 'مستخدم', en: 'Used' },
  lbl_sup_avail: { ar: 'متاح', en: 'Avail' },
  btn_quick_job: { ar: 'عمل مباشر (تغطية مصاريف · 1 AP)', en: 'Quick Direct Job (OpEx Cover · 1 AP)' },
  btn_backup_bid_on: { ar: 'عطاء احتياطي: مفعل (يُلغى لو فزت بالأول)', en: 'Backup Bid: ON (auto-cancel if primary wins)' },
  btn_backup_bid_off: { ar: 'عطاء احتياطي: إيقاف (اضغط للتفعيل)', en: 'Backup Bid: OFF (tap for backup)' },
  res_elv_systems: { ar: 'كاميرات وكابلات وأنظمة ذكية (ELV)', en: 'CCTV, Cables & ELV Systems' },
  phase_elv_systems: { ar: 'كاميرات وكابلات (ELV)', en: 'CCTV & ELV Systems' },
  lbl_carryover: { ar: 'فائض مرحّل', en: 'Carry-over' },
  lbl_project_mats: { ar: 'خامات المشروع', en: 'Project Inputs' },
  lbl_yard_summary: { ar: 'جرد المخزن (شامل المرحّل)', en: 'Yard Stock (incl. carry-over)' },
  // M1.5: Clean Start Screen, Tender P&L transparency, In-Transit Cash & MEP/ELV Subcontractors
  start_sub_clean: {
    ar: 'من مقاول فئة 5 إلى إمبراطورية إنشاءات',
    en: 'From Grade 5 Contractor to Construction Empire'
  },
  lbl_est_cost: { ar: 'التكلفة المتوقعة', en: 'Est. Cost' },
  lbl_net_profit: { ar: 'صافي الربح', en: 'Net Profit' },
  lbl_mep_sub: { ar: 'أعمال MEP/ELV (كهرباء، تكييف، سباكة، فاير، كاميرات): عبر مقاول باطن', en: 'MEP/ELV (Electric, HVAC, Plumbing, Fire, CCTV): Subcontracted' },
  lbl_in_transit_cash: { ar: 'مستحقات تحت التحصيل (مستخلصات + محتجز)', en: 'In-Transit Cash (IPCs + Retention)' },
  lbl_sub_title: { ar: 'مقاول الباطن (MEP / ELV)', en: 'MEP/ELV Subcontractor' },
  sub_budget: { ar: 'اقتصادي −4%', en: 'Budget -4%' },
  sub_standard: { ar: 'متوازن', en: 'Standard' },
  sub_premium: { ar: 'فئة أولى +3%', en: 'Premium +3%' },
  // M1.6: Real Estate Development (Build & Sell for Profit), Permanent Sold Buildings & Expanding Map
  lbl_sold_badge: { ar: 'مباع', en: 'Sold' },
  btn_sell_profit: { ar: 'بيع العقار بمكسب', en: 'Sell for Profit' },
  lbl_dev_quote: { ar: 'سعر البيع المتوقع', en: 'Est. Sale Price' },
  lbl_dev_profit: { ar: 'ربح التطوير', en: 'Dev Profit' },
  lbl_map_expands: { ar: 'الخريطة تتوسّع مع العصور', en: 'City expands each Era' },
  lbl_locked_district: { ar: 'منطقة توسّع (تُفتح في العصر القادم)', en: 'Expansion zone (unlocks next Era)' },
  lbl_sold_landmark: { ar: 'مشروع مُباع وقائم على الخريطة — من تنفيذ شركتك', en: 'Sold Landmark — Built by Your Company' },
  lbl_fixed_opex: { ar: 'مصاريف ثابتة/ربع', en: 'Fixed OpEx/Q' }
};

fs.writeFileSync(path.join(GODOT_DATA, 'strings_i18n.json'), JSON.stringify(strings, null, 2), 'utf8');

// 3. Enrich theories_40.json with English fields so EN mode has zero stray Arabic
const thPath = path.join(GODOT_DATA, 'theories_40.json');
const thData = JSON.parse(fs.readFileSync(thPath, 'utf8'));
const subjEnMap = {
  'تمويل': 'Finance',
  'استراتيجية': 'Strategy',
  'موارد بشرية': 'HR & Org',
  'عمليات': 'Operations',
  'تسويق': 'Marketing',
  'إدارة': 'Management',
  'محاسبة': 'Accounting',
  'اقتصاد': 'Economics',
  'قيادة': 'Leadership',
  'مخاطر': 'Risk & Gov'
};
for (const t of thData.theories) {
  if (!t.subj_en) t.subj_en = subjEnMap[t.subj] || 'Management';
  if (!t.name_en) t.name_en = t.en || t.id;
  if (!t.desc_en) t.desc_en = `${t.en || t.id}: Core business framework applied directly in contracting & capital decisions.`;
  if (!t.evidence_en) t.evidence_en = `Observed across major 2000–2026 corporate cycles including dot-com, 2008 GFC, 2018 Carillion, and 2020 COVID-19.`;
  if (!t.limits_en) t.limits_en = `Requires judgment alongside real cashflow, contract clauses, and local FX/credit conditions.`;
  if (!t.misuse_en) t.misuse_en = `Applying the headline blindly without verifying working capital, margins, or contract risk.`;
  if (!t.local_en) t.local_en = `Check IPC timing, retention, LG margin, and escalation clauses before committing capital.`;
}
fs.writeFileSync(thPath, JSON.stringify(thData, null, 2), 'utf8');

console.log('EXPORT_GODOT_G2_DATA_OK=' + JSON.stringify({
  tiles: tiles.length,
  counts,
  tier4Count: tier4Coords.length,
  tenders: gridG2.tenders.length,
  shocks: gridG2.shocks.length,
  stringsCount: Object.keys(strings).length,
  theoriesCount: thData.theories.length
}));
