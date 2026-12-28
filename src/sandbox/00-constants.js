/* ============================ CEO EMPIRE (R1 VERTICAL SLICE) — CONSTANTS ============================
   Strict Sprint R1 Scope:
   - Brand: إمبراطورية CEO (CEO Empire)
   - Duration: 12 weeks (Quarter 1), 6 AP per week, Age 25 single start
   - EXACTLY 6 interactive map nodes
   - EXACTLY 8 core player-initiated actions
   - EXACTLY 5 persistent Command Bar doors
======================================================================================================== */

var GAME_META = {
  titleAr: 'إمبراطورية CEO',
  titleEn: 'CEO Empire',
  saveKey: 'ceo_empire_save_v4_sandbox',
  saveBackupKey: 'ceo_empire_save_v4_sandbox_bak',
  saveFormat: 'v4-rome-sandbox',
  schemaVersion: 4,
  maxWeeks: 12,
  apPerWeek: 6,
  startAge: 25,
  marriageAgeThreshold: 30,
  marriageCashThreshold: 150000
};

var SANDBOX_DOORS = [
  { id: 'sales', icon: '📢', label: 'تسويق', actionIds: ['marketing', 'negotiate_deal'] },
  { id: 'ops', icon: '🏗️', label: 'عمليات', actionIds: ['site_inspect', 'buy_materials'] },
  { id: 'expand', icon: '🏢', label: 'توسّع', actionIds: ['second_hq'] },
  { id: 'finance', icon: '💰', label: 'مالية', actionIds: ['hire_manager', 'owner_loan'] },
  { id: 'life', icon: '👤', label: 'حياتك', actionIds: ['rest'] }
];

/* EXACTLY 6 interactive city map nodes */
var SANDBOX_NODES = [
  {
    id: 'hq',
    name: 'المقر الرئيسي',
    shortLabel: 'المقر',
    x: -4.2,
    z: -1.8,
    color: '#e0a33e',
    desc: 'مركز إدارة الشركة والتسويق والتوظيف ومتابعة الذمم.',
    actionIds: ['marketing', 'hire_manager']
  },
  {
    id: 'site',
    name: 'موقع «الخط الأزرق»',
    shortLabel: 'الموقع',
    x: 4.1,
    z: 2.3,
    color: '#3b82c4',
    desc: 'المشروع النشط — التفتيش المبكر يمنع ضياع الأعمال غير الموثقة.',
    actionIds: ['site_inspect', 'buy_materials']
  },
  {
    id: 'client',
    name: 'مكتب العميل',
    shortLabel: 'العميل',
    x: 4.4,
    z: -3.2,
    color: '#5fa8d3',
    desc: 'تفاوض على الصفقات الجديدة بالشرائط الثلاثة: السعر، الدفعة، التحصيل.',
    actionIds: ['negotiate_deal']
  },
  {
    id: 'property',
    name: 'مقر ثانٍ للبيع/إيجار',
    shortLabel: 'مقر ثانٍ',
    x: -0.6,
    z: -4.4,
    color: '#9dbb7a',
    desc: 'فرصة توسع لرفع الطاقة الاستيعابية إلى مشروعين متزامنين.',
    actionIds: ['second_hq']
  },
  {
    id: 'bank_supplier',
    name: 'البنك والمورد',
    shortLabel: 'البنك/المورد',
    x: -4.3,
    z: 3.1,
    color: '#c98a5e',
    desc: 'شراء الخامات نقدًا أو آجلًا، وتوثيق قرض المساهم بين الذمتين.',
    actionIds: ['buy_materials', 'owner_loan']
  },
  {
    id: 'apartment',
    name: 'شقتك الشخصية',
    shortLabel: 'الشقة',
    x: 0.4,
    z: 4.2,
    color: '#b08968',
    desc: 'شاب 25 سنة أعزب — راحتك وصحتك مورد قيادي حقيقي.',
    actionIds: ['rest', 'owner_loan']
  }
];

/* EXACTLY 8 core player-initiated actions */
var SANDBOX_ACTIONS = [
  {
    id: 'marketing',
    door: 'sales',
    nodeId: 'hq',
    icon: '📢',
    name: 'إطلاق حملة تسويق',
    shortName: 'حملة تسويق',
    ap: 1,
    costLabel: '15K شركة · −8 طاقة',
    desc: 'حملة 3 أسابيع ترفع قبول العملاء (+18%) وتكبح ضغط المنافسين.',
    theoryId: 'stp'
  },
  {
    id: 'negotiate_deal',
    door: 'sales',
    nodeId: 'client',
    icon: '🤝',
    name: 'تفاوض صفقة (3 شرائط)',
    shortName: 'تفاوض صفقة',
    ap: 2,
    costLabel: '1K شركة · −15 طاقة',
    desc: 'اضبط السعر والدفعة المقدمة ومدة التحصيل وأغلق عقدًا جديدًا.',
    theoryId: 'wc'
  },
  {
    id: 'site_inspect',
    door: 'ops',
    nodeId: 'site',
    icon: '🔍',
    name: 'نزول وتفتيش الموقع',
    shortName: 'نزول موقع',
    ap: 1,
    costLabel: '0 ج · −14 طاقة',
    desc: 'يوثق الأعمال الشفوية ويحمي قيمة المطالبة ويرفع الجودة (+5).',
    theoryId: 'sixsigma'
  },
  {
    id: 'buy_materials',
    door: 'ops',
    nodeId: 'bank_supplier',
    icon: '🧱',
    name: 'شراء خامات الموقع',
    shortName: 'شراء خامات',
    ap: 1,
    costLabel: 'نقدًا أو آجل +6% · −12 طاقة',
    desc: 'يؤمّن تقدم الموقع. الدفع الآجل يحمي الكاش مقابل هامش (+6%).',
    theoryId: 'ccc'
  },
  {
    id: 'second_hq',
    door: 'expand',
    nodeId: 'property',
    icon: '🏢',
    name: 'شراء أو استئجار مقر ثانٍ',
    shortName: 'مقر ثانٍ',
    ap: 2,
    costLabel: 'إيجار 20K / شراء 75K · −15 طاقة',
    desc: 'يرفع السعة إلى مشروعين بالتوازي ويعزّز السمعة (+8).',
    theoryId: 'npv'
  },
  {
    id: 'hire_manager',
    door: 'finance',
    nodeId: 'hq',
    icon: '👔',
    name: 'توظيف مدير تشغيل',
    shortName: 'توظيف مدير',
    ap: 1,
    costLabel: '8K + 7K/أسبوع · −10 طاقة',
    desc: 'يفوّض متابعة المواقع أوتوماتيكيًا ويوقف تسرب الأعمال غير الموثقة.',
    theoryId: 'delegation'
  },
  {
    id: 'owner_loan',
    door: 'finance',
    nodeId: 'bank_supplier',
    icon: '📒',
    name: 'معاملة ذمة منفصلة',
    shortName: 'قرض مساهم',
    ap: 1,
    costLabel: 'تحويل موثق · −4 طاقة',
    desc: 'قرض مساهم للشركة أو سداد لحسابك الشخصي مسجّل بدفتر الذمم.',
    theoryId: 'accrual'
  },
  {
    id: 'rest',
    door: 'life',
    nodeId: 'apartment',
    icon: '🌙',
    name: 'راحة وتعافٍ شخصي',
    shortName: 'راحة',
    ap: 1,
    costLabel: '500 شخصي · +28 طاقة',
    desc: 'يستعيد طاقتك ويحمي حدة التفاوض ويمنع الإرهاق القيادي.',
    theoryId: 'burnout'
  }
];
