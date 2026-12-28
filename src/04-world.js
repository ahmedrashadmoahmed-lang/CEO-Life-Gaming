/* ============================ LIVING 3D WORLD (THREE.JS ISOMETRIC) ============================
   Four high-craft architectural 3D diorama scenes (City District, 6-Sector Executive
   Cutaway, Home Villa Interior, Construction Site Close-Up) bundled offline with Three.js.
   Preserves every state/callback contract expected by 02-engine.js, 03-ui.js, and 05-native.js. */

var WORLD = {
  t: 0, last: 0, cam: 0, camY: 0, zoom: 1,
  avatar: { x: 318, y: 458, tx: 318, ty: 458, walk: 0, face: -1 },
  npcs: [], cars: [], clouds: [], confetti: [],
  bubble: { text: '', who: null, until: 0 }, nextBubble: 0,
  city: {
    t: 0, hovered: null, cars: [], screenPlaces: {}, avatarScreen: null,
    avatar: { gx: 2.65, gy: 3.72, route: [], walk: 0, face: 1, moving: false }
  },
  homeInterior: { t: 0, hovered: null, hotspots: {}, avatarScreen: null },
  officeInterior: {
    t: 0, hovered: null, hotspots: {}, avatarScreen: null, fx: [],
    ceo: { nx: null, ny: null, route: [], walk: 0, face: 1, moving: false, sector: 'ceo' }
  },
  siteInterior: { t: 0, hovered: null, hotspots: {}, avatarScreen: null },
  three: null
};

/* Dedicated deterministic PRNG for visual-only NPCs, bubbles, confetti, and
   particles so frame timing never perturbs the simulation stream S.rngState. */
var visualRngState = 20261221;
function nextVisualRand() {
  visualRngState = (visualRngState + 0x6D2B79F5) | 0;
  var t = visualRngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function visualRnd(a, b) { return a + nextVisualRand() * (b - a); }
function visualPick(arr) { return arr[Math.floor(nextVisualRand() * arr.length)]; }

var SKIN = ['#e0aa7e', '#c98a5e', '#a96b43', '#e8b48c'];
var HAIR = ['#171310', '#2b2118', '#4a2c1a', '#0f0d0b'];
var SHIRTS = ['#3b82c4', '#2e8b6e', '#c45b3b', '#7a5fb0', '#c9a227', '#4a6b8a', '#b04a6e', '#5b8a3b'];

var CITY_GRID = 12;
var CITY_LANDMARKS = [
  { id: 'home', label: 'البيت', gx: 1.4, gy: 1.35, w: 2.1, d: 1.85, tx: 2.65, ty: 3.72 },
  { id: 'company', label: 'الشركة', gx: 7.45, gy: 1.35, w: 2.15, d: 2.05, tx: 8.55, ty: 3.78 },
  { id: 'site1', label: 'موقع العمل 1', gx: 7.1, gy: 7.05, w: 3.3, d: 2.95, tx: 8.75, ty: 9.72 },
  { id: 'site2', label: 'موقع العمل 2', gx: 1.15, gy: 7.15, w: 3.1, d: 2.85, tx: 2.65, ty: 9.72 }
];
var CITY_TREES = [
  { gx: .55, gy: .75, s: 1.0 }, { gx: 3.75, gy: .75, s: .85 }, { gx: .55, gy: 3.65, s: .95 },
  { gx: 6.85, gy: .75, s: .82 }, { gx: 10.75, gy: 1.0, s: 1.05 }, { gx: 10.95, gy: 3.6, s: .92 },
  { gx: 11.15, gy: 7.4, s: .96 }, { gx: .55, gy: 10.9, s: 1.0 }, { gx: 3.65, gy: 11.1, s: .82 }
];
var CITY_LIGHTS = [
  { gx: 4.5, gy: 2.2 }, { gx: 4.5, gy: 8.6 }, { gx: 2.1, gy: 4.5 }, { gx: 8.7, gy: 4.5 },
  { gx: 6.5, gy: 6.5 }, { gx: 4.5, gy: 6.5 }
];

function cityLandmark(id) {
  for (var i = 0; i < CITY_LANDMARKS.length; i++) if (CITY_LANDMARKS[i].id === id) return CITY_LANDMARKS[i];
  return CITY_LANDMARKS[0];
}
function setCityAvatarTarget(place, instant) {
  var lm = cityLandmark(place), av = WORLD.city.avatar;
  if (instant) { av.gx = lm.tx; av.gy = lm.ty; av.route = []; av.moving = false; return; }
  av.route = [];
  if (Math.abs(av.gx - 5.5) > .35) av.route.push({ gx: av.gx, gy: 5.5 });
  av.route.push({ gx: 5.5, gy: 5.5 });
  av.route.push({ gx: lm.tx, gy: 5.5 });
  av.route.push({ gx: lm.tx, gy: lm.ty });
}
function setAvatarTarget(place, instant) {
  var p = PLACES[place]; if (!p) return;
  WORLD.avatar.tx = p.x; WORLD.avatar.ty = p.y;
  if (instant) { WORLD.avatar.x = p.x; WORLD.avatar.y = p.y; }
  setCityAvatarTarget(place, instant);
}
function makeNpc(kind, x, y, extra) {
  var n = { kind: kind, x: x, y: y, tx: x, ty: y, pause: visualRnd(0, 2), speed: visualRnd(26, 44), walk: visualRnd(0, 6), face: 1,
    skin: visualPick(SKIN), hair: visualPick(HAIR), shirt: visualPick(SHIRTS), pants: visualPick(['#26324a', '#334155', '#3a3f4a', '#4a3b2c']) };
  if (extra) for (var k in extra) n[k] = extra[k];
  return n;
}
function bubbleDurationMs(text) {
  var len = String(text || '').length;
  return clamp(Math.round(len * 75), 1200, 3500);
}
function sayBubble(text, who) {
  var durSec = bubbleDurationMs(text) / 1000;
  WORLD.bubble = { text: text, who: who || 'avatar', until: WORLD.t + durSec, durMs: Math.round(durSec * 1000) };
}
function bubblePool() {
  var pool = [];
  if (S.cash < payroll()) pool.push('المرتبات قربت… السيولة؟');
  if (S.cash < 0) pool.push('الكاش بالسالب، لازم حل');
  if (S.inbox.some(function (d) { return d.urgent; })) pool.push('في قرار عاجل مستني المدير');
  if (S.morale < 40) pool.push('تعبنا من الضغط بصراحة');
  if (S.morale > 70) pool.push('الفريق مبسوط النهارده');
  if (S.projects.some(function (p) { return p.daysLeft < 0; })) pool.push('الموقع متأخر والغرامة شغالة');
  if (S.rep > 70) pool.push('عملاء جداد داخلين كل يوم');
  if (S.quality < 45) pool.push('الشكاوى زادت عن حدها');
  if (S.life.family < 35) pool.push('البيت وحشني…');
  if (S.life.energy < 30) pool.push('محتاج أنام بدري النهارده');
  pool.push('الشغل ماشي كويس', 'اجتماع بعد ساعة', 'العميل جاي زيارة', 'الخامات وصلت الموقع');
  return pool;
}

/* ---- Office layout coords (shared logical room map for sector navigation) ---- */
function officeRoomCenter(sectorId) {
  var map = {
    ceo: { x: 4.9, z: -2.5 },
    fin: { x: 0.0, z: -2.5 },
    projects: { x: -4.9, z: -2.5 },
    hr: { x: 4.9, z: 2.8 },
    sales: { x: 0.0, z: 2.8 },
    warehouse: { x: -4.9, z: 2.8 }
  };
  return map[sectorId] || map.ceo;
}
function setOfficeCeoSector(sectorId, instant) {
  var view = WORLD.officeInterior;
  if (!view.ceo) view.ceo = { nx: null, ny: null, gx: 4.9, gz: -1.4, route: [], walk: 0, face: 1, moving: false, sector: 'ceo' };
  var dst = officeRoomCenter(sectorId);
  var tx = dst.x, tz = dst.z + (dst.z < 0 ? 1.15 : -1.15);
  if (instant || view.ceo.gx == null) {
    view.ceo.gx = tx; view.ceo.gz = tz; view.ceo.route = []; view.ceo.moving = false;
    view.ceo.sector = sectorId;
    return;
  }
  view.ceo.route = [
    { gx: view.ceo.gx, gz: 0.15 },
    { gx: tx, gz: 0.15 },
    { gx: tx, gz: tz }
  ];
  view.ceo.sector = sectorId;
  view.ceo.moving = true;
}

/* ---- Props & Gameplay Callback Contracts (100% preserved) ---- */
function cityViewProps() {
  return {
    phase: S.life.phase,
    isWeekend: isWeekend(S.day),
    siteProgress: [S.projects[0] ? S.projects[0].progress : 0, S.projects[1] ? S.projects[1].progress : 0],
    siteMaterialsStock: S.materialsLevel,
    liquidityLevel: liquiditySnapshot().level,
    landmarkAlerts: {
      home: alertCountForPlace('home'), company: alertCountForPlace('company'),
      site1: alertCountForPlace('site1'), site2: alertCountForPlace('site2')
    },
    personalAssets: {
      carTier: S.personal.assets.carTier, homeTier: S.personal.assets.homeTier,
      pressure: personalPressure(), comminglingCount: S.personal.comminglingCount,
      personalDeficit: S.personal.personalCash < 0 || (S.personal.monthlySalary - householdMonthly() - personalInstallments()) < 0
    },
    onSelectLandmark: onSelectLandmark
  };
}
function onSelectLandmark(place) {
  if (!S || !PLACES[place]) return;
  if (S.scenario && place !== S.life.location) {
    toast('كمّل خطوة اليوم 14 الأول — اضغط على المعلم المضيء في المدينة عشان تدخل المشهد.');
    return;
  }
  setCityAvatarTarget(place);
  if (place === S.life.location) {
    S.life.view = place === 'home' ? 'home' : place === 'company' ? 'company' : place;
    if (place === 'company') setOfficeCeoSector(S.life.sector || 'ceo', true);
    SceneRouter.enter(S.life.view);
    worldInfoHtml = placeInfo(place);
    lastTravelKey = '';
    renderLife();
    persistSave(true);
    return;
  }
  travelTo(place, placeInfo(place));
}
function homeInteriorProps() {
  return {
    phase: S.life.phase, isWeekend: isWeekend(S.day),
    familyHarmony: S.life.family, stress: S.life.stress,
    homeTier: S.personal.assets.homeTier,
    personalDeficit: S.personal.personalCash < 0 || (S.personal.monthlySalary - householdMonthly() - personalInstallments()) < 0,
    comminglingCount: S.personal.comminglingCount,
    onHotspot: onHomeHotspot
  };
}
function focusStoryChoice(keywords, fallback) {
  var btns = document.querySelectorAll('#lifeActions .life-action');
  for (var i = 0; i < btns.length; i++) {
    var txt = btns[i].textContent;
    for (var k = 0; k < keywords.length; k++) {
      if (txt.indexOf(keywords[k]) >= 0) {
        btns[i].classList.add('hotspot-focus');
        btns[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout((function (b) { return function () { b.classList.remove('hotspot-focus'); }; })(btns[i]), 2600);
        return true;
      }
    }
  }
  if (fallback) toast(fallback);
  return false;
}
function onHomeHotspot(id) {
  if (!S) return;
  if (id === 'door') {
    setView('city');
    worldInfoHtml = '<b>مدينة الشركة.</b> اضغط على الفيلا أو برج الشركة أو موقع مقاولات عشان تدخل المشهد الحي جواه.';
    renderLife(); return;
  }
  if (id === 'bed') {
    if (S.life.phase === 'night') { sleepToNextDay(); return; }
    focusStoryChoice(['نوم', 'نام', 'راحة'], 'السرير مستنيك بالليل — كمّل يومك الأول وبعدين نام.');
    return;
  }
  if (id === 'wife' || id === 'kids') {
    var who = id === 'wife' ? 'زوجتك' : 'الأطفال';
    if (focusStoryChoice(['عائلة', 'زوجة', 'زوجتك', 'أطفال', 'فطار', 'عشاء', 'لعب', 'خروجة', 'البيت'],
      who + ': ' + (S.life.family < 35 ? '«انت وحشنا، الشغل واخدك مننا»' : personalPressure() === 'high' ? '«ديون البيت مضغوطة، خلينا نراجع مصروفاتنا»' : '«احنا مستنيينك، ما تتأخرش»'))) return;
    return;
  }
  if (id === 'desk') {
    focusStoryChoice(['شغل', 'لابتوب', 'مذاكرة', 'أرقام', 'مكتب', 'أوفرتايم', 'تحصيل', 'مراجعة'],
      'المكتب بيناديك، بس اختيار اليوم الحالي مش من المكتب.');
  }
}
function officeInteriorProps() {
  var alerts = {};
  COMPANY_SECTORS.forEach(function (sec) { alerts[sec.id] = alertCountForSector(sec.id); });
  return {
    phase: S.life.phase, isWeekend: isWeekend(S.day),
    sector: S.life.sector || 'ceo', alerts: alerts,
    walkingTo: sectorWalk ? sectorOf(sectorWalk.to).name : null,
    heroName: S.heroName, look: S.look,
    materials: S.materialsLevel,
    liquidityLevel: liquiditySnapshot().level, morale: S.morale, boardTrust: S.trust,
    boardReview: isBoardReviewDue(), comminglingAlert: S.personal.comminglingCount > 0,
    onHotspot: onOfficeHotspot
  };
}
function siteInteriorProps() {
  var idx = S.life.view === 'site2' ? 1 : 0;
  var proj = S.projects[idx] || S.projects[0] || { progress: 0, materials: 0, name: 'موقع مقاولات' };
  return {
    phase: S.life.phase, isWeekend: isWeekend(S.day),
    progress: proj.progress || 0, materials: clamp(S.materialsLevel - (idx ? 12 : 0), 0, 100),
    quality: S.quality, safety: clamp((S.quality + S.morale) / 2, 0, 100), morale: S.morale,
    delayDays: proj.daysLeft != null && proj.daysLeft < 0 ? -proj.daysLeft : 0,
    siteName: proj.name || 'موقع مقاولات', onHotspot: onSiteHotspot
  };
}
function backToCity() {
  setView('city');
  worldInfoHtml = '<b>مدينة الشركة.</b> اضغط برج الشركة عشان تدخل قطاعاتها الستة وتمشي بين ناسها، أو الفيلا لبيتك، أو موقع مقاولات لاجتماع الموقع.';
  renderLife();
}
function openHotspotModal(title, sub, rows, keywords) {
  var rowsHtml = rows.map(function (r) {
    return '<div><div class="lab">' + esc(r[0]) + '</div><div class="val">' + esc(r[1]) + '</div></div>';
  }).join('');
  showModal('<h2>' + esc(title) + '</h2><p class="sub">' + esc(sub) + '</p>'
    + '<div class="report-grid">' + rowsHtml + '</div>'
    + (keywords ? '<button type="button" class="btn primary" id="hotspotFocusBtn" style="width:100%;margin-bottom:8px">روح لاختيار اليوم المرتبط</button>' : '')
    + '<button type="button" class="btn" id="modalOk" style="width:100%">تمام، ارجع للمشهد</button>');
  pauseForModal();
  var fb = document.getElementById('hotspotFocusBtn');
  if (fb) fb.addEventListener('click', function () {
    hideModal();
    if (modalPausedSpeed != null) { setSpeed(modalPausedSpeed); modalPausedSpeed = null; }
    focusStoryChoice(keywords, 'مفيش اختيار يوم مرتبط مباشرة — المشاكل مستنياك في اجتماعات قطاعاتها.');
  });
}
function onOfficeHotspot(id) {
  if (!S) return;
  if (id === 'door') { backToCity(); return; }
  goSector(id);
}
function onSiteHotspot(id) {
  if (!S) return;
  if (id === 'door') { backToCity(); return; }
  if (id === 'engineer' || id === 'caravan') doSectorTalk('schedule');
  else if (id === 'materials') doSectorTalk('stock');
  else if (id === 'workers') {
    worldInfoHtml = '<b>عمال الموقع:</b> معنويات ' + Math.round(S.morale) + '% وعدد الموظفين ' + S.employees + '. '
      + (S.materialsLevel <= 0 ? 'واقفين من غير خامات، واليوميات لسه شغالة.' : 'شغالين حوالين الصب والتشوين، وحضورك بيشدّهم.');
    sayBubble('المدير نزل بنفسه', 'avatar'); renderLife();
  } else if (id === 'structure') {
    var props = siteInteriorProps();
    openHotspotModal('هيكل المبنى', 'الأدوار اللي شايفها بتكبر مع تقدم المشروع الفعلي.',
      [['المشروع', props.siteName], ['تقدم', Math.round(props.progress) + '%'], ['جودة', Math.round(props.quality) + '%'],
       ['تأخير', props.delayDays ? props.delayDays + ' يوم' : 'لا تأخير']], null);
    return;
  }
  var panel = document.getElementById('meetingPanel');
  if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/* ============================ THREE.JS 3D DIORAMA ENGINE ============================ */
var CAM_BASE_YAW = Math.PI * 0.25;
var CAM_MAX_YAW_ACCENT = 0.14; // ~8 degrees max automatic yaw shift
var CAM_MODES = {
  OVERVIEW:   { zoom: 1.0,  zoomCompact: 1.0,  offsetY: 0.0,  yawOffset: 0.0,  durMs: 400 },
  FOLLOW:     { zoom: 1.35, zoomCompact: 1.35, offsetY: 0.04, yawOffset: 0.0,  durMs: 450 },
  EVENT_ZOOM: { zoom: 1.85, zoomCompact: 1.75, offsetY: 0.18, yawOffset: 0.0,  durMs: 550 },
  DIALOGUE:   { zoom: 2.10, zoomCompact: 1.95, offsetY: 0.20, yawOffset: 0.08, durMs: 450 }
};

var CAM_STATE = {
  mode: 'OVERVIEW',
  lastAutoKey: '',
  manualOverride: false,
  transitionDurMs: 400,
  yaw: CAM_BASE_YAW, targetYaw: CAM_BASE_YAW,
  pitch: 0.62,
  zoom: 1.0, targetZoom: 1.0,
  lookX: 0, lookZ: 0, targetLookX: 0, targetLookZ: 0,
  offsetY: 0, targetOffsetY: 0,
  followAnchorX: 0, followAnchorZ: 0,
  dragging: false, moved: 0, lastX: 0, lastY: 0,
  pinchDist: 0, activePointers: {},
  lastRenderTs: 0,
  lastCssW: 390, lastCssH: 740,
  perfFrames: 0, perfElapsed: 0, perfLowElapsed: 0,
  shadowsAutoDisabled: false
};

function cameraReducedMotion() {
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function activeSceneMode() {
  var view = (S && S.life && S.life.view) || 'city';
  return view === 'home' ? 'home'
    : (view === 'company' || view === 'office') ? 'office'
    : (view === 'site' || view === 'site1' || view === 'site2') ? 'site'
    : 'city';
}

function cameraFocusCoords(mode) {
  var sMode = activeSceneMode();
  if (mode === 'OVERVIEW') return { x: 0, z: 0 };
  if (sMode === 'office') {
    if (mode === 'FOLLOW' && WORLD.officeInterior && WORLD.officeInterior.ceo && WORLD.officeInterior.ceo.gx != null) {
      return { x: WORLD.officeInterior.ceo.gx, z: WORLD.officeInterior.ceo.gz };
    }
    var rc = officeRoomCenter((S && S.life && S.life.sector) || 'ceo');
    return { x: rc.x, z: rc.z };
  }
  if (sMode === 'city') {
    if (mode === 'FOLLOW' && WORLD.city && WORLD.city.avatar) {
      return { x: gxToW(WORLD.city.avatar.gx), z: gxToW(WORLD.city.avatar.gy) };
    }
    var lm = cityLandmark((S && S.life && S.life.location) || 'company');
    return { x: gxToW(lm.gx + lm.w * 0.5), z: gxToW(lm.gy + lm.d * 0.5) };
  }
  if (sMode === 'home') {
    if (mode === 'DIALOGUE') return { x: -1.8, z: 1.4 };
    if (mode === 'EVENT_ZOOM') return (S && S.life && S.life.phase === 'night') ? { x: 2.2, z: 1.4 } : { x: -1.6, z: 1.3 };
    return { x: 0, z: 0.4 };
  }
  if (sMode === 'site') {
    if (mode === 'EVENT_ZOOM' || mode === 'DIALOGUE') return { x: -0.9, z: 2.1 };
    return { x: -0.4, z: 0.8 };
  }
  return { x: 0, z: 0 };
}

function triggerReducedCamFade() {
  var ww = document.getElementById('worldWrap');
  if (!ww) return;
  ww.classList.remove('cam-reduced-fade');
  void ww.offsetWidth;
  ww.classList.add('cam-reduced-fade');
}

function setCameraMode(mode, opts) {
  opts = opts || {};
  var cfg = CAM_MODES[mode] || CAM_MODES.OVERVIEW;
  var cssW = CAM_STATE.lastCssW || (window.innerWidth || 390);
  var cssH = CAM_STATE.lastCssH || (window.innerHeight || 844);
  var isMobilePortrait = cssW < 1024 && cssH > cssW;
  var isCompact = cssW <= 370;
  var focus = (opts.x != null && opts.z != null) ? { x: opts.x, z: opts.z } : cameraFocusCoords(mode);
  var yawOff = clamp(cfg.yawOffset || 0, -CAM_MAX_YAW_ACCENT, CAM_MAX_YAW_ACCENT);

  CAM_STATE.mode = mode;
  CAM_STATE.transitionDurMs = cameraReducedMotion() ? 180 : cfg.durMs;
  CAM_STATE.targetZoom = isCompact ? cfg.zoomCompact : cfg.zoom;
  CAM_STATE.targetOffsetY = isMobilePortrait ? cfg.offsetY : 0;
  CAM_STATE.targetYaw = CAM_BASE_YAW + yawOff;
  CAM_STATE.targetLookX = focus.x;
  CAM_STATE.targetLookZ = focus.z;
  CAM_STATE.followAnchorX = focus.x;
  CAM_STATE.followAnchorZ = focus.z;
  CAM_STATE.manualOverride = !!opts.manual;

  if (opts.instant || cameraReducedMotion()) {
    CAM_STATE.zoom = CAM_STATE.targetZoom;
    CAM_STATE.offsetY = CAM_STATE.targetOffsetY;
    CAM_STATE.yaw = CAM_STATE.targetYaw;
    CAM_STATE.lookX = CAM_STATE.targetLookX;
    CAM_STATE.lookZ = CAM_STATE.targetLookZ;
    if (cameraReducedMotion() && !opts.silent) triggerReducedCamFade();
  }
}

function syncAutoCameraMode(sheetState) {
  if (!S) return;
  var sMode = activeSceneMode();
  var st = sheetState;
  if (!st) {
    var wp = document.getElementById('worldPanel');
    st = wp ? wp.getAttribute('data-sheet-state') : 'watch';
  }
  var autoKey = [sMode, (S.life && S.life.sector) || '', (S.life && S.life.location) || '', st].join('|');
  if (CAM_STATE.manualOverride && autoKey === CAM_STATE.lastAutoKey) return;
  if (autoKey !== CAM_STATE.lastAutoKey) {
    CAM_STATE.lastAutoKey = autoKey;
    CAM_STATE.manualOverride = false;
  }
  var desired = 'OVERVIEW';
  if (st === 'decision') desired = 'EVENT_ZOOM';
  else if (st === 'dialogue') desired = 'DIALOGUE';
  else if (st === 'night') desired = 'FOLLOW';
  else if (sMode === 'office' || sMode === 'home' || sMode === 'site') desired = 'FOLLOW';
  else if (WORLD.city && WORLD.city.avatar && WORLD.city.avatar.moving) desired = 'FOLLOW';
  if (CAM_STATE.mode !== desired || desired === 'EVENT_ZOOM' || desired === 'DIALOGUE') {
    setCameraMode(desired, { manual: false, silent: true });
  }
}

window.setCameraMode = setCameraMode;
window.syncAutoCameraMode = syncAutoCameraMode;
window.getCameraState = function () {
  return {
    mode: CAM_STATE.mode,
    zoom: +CAM_STATE.zoom.toFixed(2),
    targetZoom: +CAM_STATE.targetZoom.toFixed(2),
    offsetY: +CAM_STATE.offsetY.toFixed(2),
    targetOffsetY: +CAM_STATE.targetOffsetY.toFixed(2),
    lookX: +CAM_STATE.lookX.toFixed(2),
    lookZ: +CAM_STATE.lookZ.toFixed(2),
    yawAccentDeg: +(((CAM_STATE.yaw - CAM_BASE_YAW) * 180) / Math.PI).toFixed(1),
    durMs: CAM_STATE.transitionDurMs,
    manualOverride: CAM_STATE.manualOverride,
    dpr: Math.min(1.5, window.devicePixelRatio || 1),
    shadows: !!(WORLD.three && WORLD.three.renderer && WORLD.three.renderer.shadowMap.enabled)
  };
};

function gxToW(g) { return g - CITY_GRID * 0.5; }

function matStd(color, rough, metal, emissive, emissiveInt) {
  var o = { color: color, roughness: rough == null ? 0.72 : rough, metalness: metal == null ? 0.08 : metal };
  if (emissive != null) { o.emissive = emissive; o.emissiveIntensity = emissiveInt == null ? 0.5 : emissiveInt; }
  return new THREE.MeshStandardMaterial(o);
}

function makeBox(w, h, d, mat, x, y, z, shadow) {
  var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x || 0, y || 0, z || 0);
  m.castShadow = shadow !== false;
  m.receiveShadow = true;
  return m;
}

function tagInteractive(obj, kind, id) {
  obj.traverse(function (ch) {
    if (ch.isMesh) { ch.userData.hitKind = kind; ch.userData.hitId = id; }
  });
  return obj;
}

/* Articulated stylized 3D character (clean tycoon proportions, soft contact shadow) */
function createChar3D(opts) {
  opts = opts || {};
  var s = opts.scale || 1;
  var g = new THREE.Group();

  var shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.32 * s, 16),
    new THREE.MeshBasicMaterial({ color: 0x090807, transparent: true, opacity: 0.28, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  g.add(shadow);

  var body = new THREE.Group();
  g.add(body);

  var pantsMat = matStd(opts.pants || 0x26324a, 0.85, 0.04);
  var shoeMat = matStd(0x1a1c20, 0.65, 0.12);
  var shirtMat = matStd(opts.shirt || 0x3b82c4, 0.68, 0.06);
  var skinMat = matStd(opts.skin || 0xd99e73, 0.62, 0.02);
  var hairMat = matStd(opts.hair || 0x1e1914, 0.78, 0.05);

  // Legs
  var legL = new THREE.Group(); legL.position.set(-0.1 * s, 0.44 * s, 0);
  var legR = new THREE.Group(); legR.position.set(0.1 * s, 0.44 * s, 0);
  legL.add(makeBox(0.14 * s, 0.40 * s, 0.14 * s, pantsMat, 0, -0.2 * s, 0));
  legR.add(makeBox(0.14 * s, 0.40 * s, 0.14 * s, pantsMat, 0, -0.2 * s, 0));
  legL.add(makeBox(0.15 * s, 0.09 * s, 0.23 * s, shoeMat, 0, -0.4 * s, 0.04 * s));
  legR.add(makeBox(0.15 * s, 0.09 * s, 0.23 * s, shoeMat, 0, -0.4 * s, 0.04 * s));
  body.add(legL, legR);

  // Torso
  var torso = makeBox(0.42 * s, 0.5 * s, 0.26 * s, shirtMat, 0, 0.7 * s, 0);
  body.add(torso);
  if (opts.vest) {
    body.add(makeBox(0.44 * s, 0.34 * s, 0.28 * s, matStd(0xeab308, 0.55, 0.08), 0, 0.72 * s, 0));
    body.add(makeBox(0.06 * s, 0.35 * s, 0.29 * s, matStd(0xf5f5f4, 0.3, 0.4), -0.11 * s, 0.72 * s, 0));
    body.add(makeBox(0.06 * s, 0.35 * s, 0.29 * s, matStd(0xf5f5f4, 0.3, 0.4), 0.11 * s, 0.72 * s, 0));
  }
  if (opts.tie) {
    body.add(makeBox(0.16 * s, 0.22 * s, 0.03 * s, matStd(0xf5f2ea, 0.7, 0), 0, 0.82 * s, 0.135 * s));
    body.add(makeBox(0.06 * s, 0.2 * s, 0.035 * s, matStd(0xe0a33e, 0.45, 0.2), 0, 0.79 * s, 0.145 * s));
  }

  // Arms
  var armL = new THREE.Group(); armL.position.set(-0.27 * s, 0.88 * s, 0);
  var armR = new THREE.Group(); armR.position.set(0.27 * s, 0.88 * s, 0);
  armL.add(makeBox(0.12 * s, 0.38 * s, 0.12 * s, shirtMat, 0, -0.17 * s, 0));
  armR.add(makeBox(0.12 * s, 0.38 * s, 0.12 * s, shirtMat, 0, -0.17 * s, 0));
  var handL = new THREE.Mesh(new THREE.SphereGeometry(0.065 * s, 10, 8), skinMat); handL.position.y = -0.37 * s; armL.add(handL);
  var handR = new THREE.Mesh(new THREE.SphereGeometry(0.065 * s, 10, 8), skinMat); handR.position.y = -0.37 * s; armR.add(handR);
  if (opts.briefcase) {
    var bc = makeBox(0.08 * s, 0.22 * s, 0.28 * s, matStd(0x4a2f1d, 0.48, 0.2), 0.04 * s, -0.45 * s, 0.02 * s);
    armR.add(bc);
  }
  if (opts.folder) {
    armR.add(makeBox(0.06 * s, 0.24 * s, 0.2 * s, matStd(opts.folder, 0.6, 0.05), 0.04 * s, -0.34 * s, 0.12 * s));
  }
  if (opts.box) {
    body.add(makeBox(0.32 * s, 0.26 * s, 0.24 * s, matStd(0xc49a63, 0.85, 0.02), 0, 0.68 * s, 0.26 * s));
  }
  if (opts.tablet) {
    armL.add(makeBox(0.18 * s, 0.22 * s, 0.03 * s, matStd(0x1f2937, 0.3, 0.5, 0x38bdf8, 0.45), -0.02 * s, -0.30 * s, 0.14 * s));
  }
  if (opts.mug) {
    armL.add(makeBox(0.08 * s, 0.10 * s, 0.08 * s, matStd(0xf5f0e6, 0.4, 0.1), 0.02 * s, -0.34 * s, 0.10 * s));
  }
  body.add(armL, armR);

  // Head
  var headGroup = new THREE.Group();
  headGroup.position.set(0, 1.18 * s, 0);
  var head = new THREE.Mesh(new THREE.SphereGeometry(0.21 * s, 16, 12), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  // Eyes
  var eyeMat = matStd(0x171310, 0.2, 0.1);
  var eL = new THREE.Mesh(new THREE.SphereGeometry(0.026 * s, 8, 6), eyeMat); eL.position.set(-0.075 * s, 0.01 * s, 0.185 * s);
  var eR = new THREE.Mesh(new THREE.SphereGeometry(0.026 * s, 8, 6), eyeMat); eR.position.set(0.075 * s, 0.01 * s, 0.185 * s);
  headGroup.add(eL, eR);

  // Optional Glasses (Chair, CFO, CEO)
  if (opts.glasses) {
    var glMat = matStd(0xf3ece0, 0.25, 0.75);
    headGroup.add(makeBox(0.08 * s, 0.055 * s, 0.02 * s, glMat, -0.075 * s, 0.015 * s, 0.205 * s, false));
    headGroup.add(makeBox(0.08 * s, 0.055 * s, 0.02 * s, glMat, 0.075 * s, 0.015 * s, 0.205 * s, false));
    headGroup.add(makeBox(0.04 * s, 0.018 * s, 0.02 * s, glMat, 0, 0.015 * s, 0.208 * s, false));
  }
  // Optional Beard
  if (opts.beard) {
    headGroup.add(makeBox(0.22 * s, 0.09 * s, 0.12 * s, matStd(opts.hair || 0x2b2118, 0.88, 0.02), 0, -0.10 * s, 0.13 * s, false));
  }

  // Hair / Hijab / Safety Helmet
  if (opts.helmet) {
    var helmMat = matStd(0xf2b33d, 0.35, 0.15);
    var dome = new THREE.Mesh(new THREE.SphereGeometry(0.235 * s, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), helmMat);
    dome.position.set(0, 0.02 * s, 0); dome.castShadow = true;
    var brim = new THREE.Mesh(new THREE.CylinderGeometry(0.27 * s, 0.27 * s, 0.03 * s, 16), helmMat);
    brim.position.set(0, 0.03 * s, 0.02 * s);
    headGroup.add(dome, brim);
  } else if (opts.hijab) {
    var hMat = matStd(opts.hijabColor || opts.shirt || 0x7a5fb0, 0.72, 0.04);
    var wrap = new THREE.Mesh(new THREE.SphereGeometry(0.245 * s, 16, 12), hMat);
    wrap.position.set(0, 0.01 * s, -0.02 * s);
    wrap.scale.set(1.02, 1.08, 1.06);
    headGroup.add(wrap);
  } else {
    var cap = new THREE.Mesh(new THREE.SphereGeometry(0.22 * s, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
    cap.position.set(0, 0.02 * s, -0.015 * s);
    headGroup.add(cap);
  }
  body.add(headGroup);

  g.userData = { body: body, head: headGroup, legL: legL, legR: legR, armL: armL, armR: armR, phase: opts.phase || 0, shirtMat: shirtMat };
  return g;
}

function animateChar3D(c, t, moving, walkPhase, speaking) {
  if (!c || !c.userData) return;
  var u = c.userData;
  if (moving) {
    var sw = Math.sin(walkPhase) * 0.62;
    u.legL.rotation.x = sw;
    u.legR.rotation.x = -sw;
    u.armL.rotation.x = -sw * 0.75;
    u.armR.rotation.x = sw * 0.75;
    u.body.position.y = Math.abs(Math.sin(walkPhase)) * 0.06;
    if (u.head) u.head.rotation.x *= 0.8;
  } else if (speaking) {
    u.legL.rotation.x *= 0.85;
    u.legR.rotation.x *= 0.85;
    u.armL.rotation.x = -0.35 + Math.sin(t * 5.2 + u.phase) * 0.22;
    u.armR.rotation.x = -0.45 - Math.sin(t * 4.8 + u.phase) * 0.25;
    u.body.position.y = Math.abs(Math.sin(t * 3.8)) * 0.028;
    if (u.head) u.head.rotation.x = Math.sin(t * 6.0) * 0.09;
  } else {
    u.legL.rotation.x *= 0.85;
    u.legR.rotation.x *= 0.85;
    u.armL.rotation.x = Math.sin(t * 1.4 + u.phase) * 0.06;
    u.armR.rotation.x = -Math.sin(t * 1.4 + u.phase) * 0.06;
    u.body.position.y = Math.sin(t * 2.1 + u.phase) * 0.018;
    if (u.head) u.head.rotation.x *= 0.85;
  }
}

function createTree3D(scale) {
  var g = new THREE.Group();
  var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * scale, 0.12 * scale, 0.65 * scale, 7), matStd(0x6b4a35, 0.9, 0));
  trunk.position.y = 0.32 * scale; trunk.castShadow = true;
  var foliageMat = matStd(0x3f7a44, 0.82, 0.02);
  var crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46 * scale, 1), foliageMat);
  crown1.position.y = 0.88 * scale; crown1.castShadow = true;
  var crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 * scale, 1), matStd(0x529150, 0.82, 0.02));
  crown2.position.set(0.18 * scale, 1.15 * scale, -0.1 * scale); crown2.castShadow = true;
  g.add(trunk, crown1, crown2);
  return g;
}

function createCrane3D(scale) {
  var g = new THREE.Group();
  var yel = matStd(0xeab308, 0.42, 0.38);
  var dark = matStd(0x333a44, 0.6, 0.45);
  var base = makeBox(0.9 * scale, 0.25 * scale, 0.9 * scale, dark, 0, 0.12 * scale, 0);
  var mast = makeBox(0.24 * scale, 4.4 * scale, 0.24 * scale, yel, 0, 2.25 * scale, 0);
  var top = new THREE.Group();
  top.position.set(0, 4.45 * scale, 0);
  var cab = makeBox(0.42 * scale, 0.4 * scale, 0.42 * scale, matStd(0x2a4564, 0.3, 0.25), 0.15 * scale, 0.12 * scale, 0);
  var jib = makeBox(3.8 * scale, 0.18 * scale, 0.2 * scale, yel, -1.1 * scale, 0.24 * scale, 0);
  var counter = makeBox(0.55 * scale, 0.36 * scale, 0.38 * scale, dark, 0.95 * scale, 0.2 * scale, 0);
  var apex = new THREE.Mesh(new THREE.ConeGeometry(0.18 * scale, 0.65 * scale, 4), yel);
  apex.position.set(0, 0.68 * scale, 0);
  var cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02 * scale, 0.02 * scale, 1.7 * scale, 6), dark);
  cable.position.set(-2.3 * scale, -0.65 * scale, 0);
  var load = makeBox(0.55 * scale, 0.26 * scale, 0.4 * scale, matStd(0xc49a63, 0.8, 0.05), -2.3 * scale, -1.55 * scale, 0);
  top.add(cab, jib, counter, apex, cable, load);
  g.add(base, mast, top);
  g.userData = { top: top, cable: cable, load: load };
  return g;
}

function createBuildingProgress3D(bw, bd, floorH, floors) {
  var g = new THREE.Group();
  var slabMat = matStd(0x9ea7b2, 0.82, 0.06);
  var wallMat = matStd(0xd2c3a8, 0.85, 0.04);
  var winMat = matStd(0x2c5f8a, 0.22, 0.45, 0x3b82c4, 0.18);
  var rebarMat = matStd(0x8a5a2b, 0.6, 0.55);
  var floorGroups = [];
  for (var f = 0; f < floors; f++) {
    var fg = new THREE.Group();
    var y0 = f * floorH;
    // Columns
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
      fg.add(makeBox(0.18, floorH, 0.18, slabMat, c[0] * (bw * 0.46), y0 + floorH * 0.5, c[1] * (bd * 0.46)));
    });
    // Core walls + facade windows
    fg.add(makeBox(bw * 0.94, floorH * 0.92, bd * 0.94, wallMat, 0, y0 + floorH * 0.46, 0));
    fg.add(makeBox(bw * 0.86, floorH * 0.48, bd * 0.98, winMat, 0, y0 + floorH * 0.52, 0));
    fg.add(makeBox(bw * 0.98, floorH * 0.48, bd * 0.86, winMat, 0, y0 + floorH * 0.52, 0));
    // Floor slab
    fg.add(makeBox(bw * 1.06, 0.12, bd * 1.06, slabMat, 0, y0 + floorH, 0));
    // Rebar rods on top
    var reb = new THREE.Group();
    [[-0.4, -0.4], [0, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]].forEach(function (p) {
      reb.add(makeBox(0.05, 0.45, 0.05, rebarMat, p[0] * bw, y0 + floorH + 0.25, p[1] * bd));
    });
    fg.add(reb);
    fg.userData.rebar = reb;
    g.add(fg);
    floorGroups.push(fg);
  }
  g.userData = { floors: floorGroups, winMat: winMat, floorH: floorH };
  return g;
}

function createPalletStacks3D(count) {
  var g = new THREE.Group();
  var stacks = [];
  for (var i = 0; i < count; i++) {
    var col = i % 2, row = Math.floor(i / 2) % 3, tier = Math.floor(i / 6);
    var m = makeBox(0.42, 0.28, 0.42, matStd(i % 2 ? 0xd97706 : 0xb45309, 0.84, 0.04), col * 0.52 - 0.26, 0.14 + tier * 0.3, row * 0.5 - 0.5);
    g.add(m);
    stacks.push(m);
  }
  g.userData = { stacks: stacks };
  return g;
}

function createCar3D(color, isTruck) {
  var g = new THREE.Group();
  var bodyMat = matStd(color, 0.38, 0.35);
  var glassMat = matStd(0x233447, 0.18, 0.65);
  var wheelMat = matStd(0x16181c, 0.85, 0.1);
  var len = isTruck ? 1.15 : 0.78;
  var body = makeBox(len, 0.28, 0.42, bodyMat, 0, 0.22, 0);
  g.add(body);
  if (isTruck) {
    g.add(makeBox(0.38, 0.32, 0.4, matStd(0xf0ece0, 0.35, 0.2), len * 0.32, 0.44, 0));
    g.add(makeBox(0.68, 0.38, 0.4, matStd(0xdfd6c7, 0.65, 0.1), -0.18, 0.48, 0));
  } else {
    g.add(makeBox(0.44, 0.22, 0.36, glassMat, -0.02, 0.44, 0));
  }
  var hlMat = matStd(0xfff7c2, 0.2, 0, 0xffe58a, 0.6);
  var tlMat = matStd(0xdc2626, 0.3, 0, 0xef4444, 0.5);
  g.add(makeBox(0.05, 0.08, 0.1, hlMat, len * 0.5, 0.22, 0.12));
  g.add(makeBox(0.05, 0.08, 0.1, hlMat, len * 0.5, 0.22, -0.12));
  g.add(makeBox(0.05, 0.08, 0.1, tlMat, -len * 0.5, 0.22, 0.12));
  g.add(makeBox(0.05, 0.08, 0.1, tlMat, -len * 0.5, 0.22, -0.12));
  [[-len * 0.3, -0.22], [-len * 0.3, 0.22], [len * 0.3, -0.22], [len * 0.3, 0.22]].forEach(function (w) {
    var wh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10), wheelMat);
    wh.rotation.x = Math.PI / 2; wh.position.set(w[0], 0.11, w[1]);
    g.add(wh);
  });
  g.userData = { hlMat: hlMat, tlMat: tlMat };
  return g;
}

/* Procedural sky gradient textures for unmistakable morning, midday, sunset & night */
function makeSkyTexture(band) {
  var c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  var ctx = c.getContext('2d');
  var grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (band === 'morning') {
    grad.addColorStop(0, '#6faee0');
    grad.addColorStop(0.52, '#c8dff0');
    grad.addColorStop(0.84, '#f8dcb4');
    grad.addColorStop(1, '#ecc394');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 512, 512);
    // Warm morning sun orb + soft halo
    var sg = ctx.createRadialGradient(112, 136, 8, 112, 136, 110);
    sg.addColorStop(0, 'rgba(255,248,220,0.98)');
    sg.addColorStop(0.28, 'rgba(255,222,150,0.65)');
    sg.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, 512, 512);
    // Soft clouds
    ctx.fillStyle = 'rgba(255,250,242,0.52)';
    [[310, 100, 48], [346, 104, 34], [278, 108, 30], [410, 175, 42], [442, 178, 28]].forEach(function (cl) {
      ctx.beginPath(); ctx.ellipse(cl[0], cl[1], cl[2], cl[2] * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    });
  } else if (band === 'midday') {
    grad.addColorStop(0, '#5ea6e0');
    grad.addColorStop(0.6, '#b7dcf5');
    grad.addColorStop(1, '#eaf2f7');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 512, 512);
    var mg = ctx.createRadialGradient(256, 76, 10, 256, 76, 120);
    mg.addColorStop(0, 'rgba(255,253,235,0.98)');
    mg.addColorStop(0.32, 'rgba(255,242,190,0.55)');
    mg.addColorStop(1, 'rgba(255,242,190,0)');
    ctx.fillStyle = mg; ctx.fillRect(0, 0, 512, 512);
  } else if (band === 'sunset') {
    grad.addColorStop(0, '#46345c');
    grad.addColorStop(0.38, '#9f4e52');
    grad.addColorStop(0.72, '#e2884b');
    grad.addColorStop(1, '#f8cc7c');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 512, 512);
    var ug = ctx.createRadialGradient(388, 206, 10, 388, 206, 130);
    ug.addColorStop(0, 'rgba(255,240,178,0.98)');
    ug.addColorStop(0.28, 'rgba(255,152,72,0.72)');
    ug.addColorStop(1, 'rgba(255,120,54,0)');
    ctx.fillStyle = ug; ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = 'rgba(255,205,150,0.28)';
    [[140, 145, 72], [220, 125, 54]].forEach(function (cl) {
      ctx.beginPath(); ctx.ellipse(cl[0], cl[1], cl[2], cl[2] * 0.22, 0, 0, Math.PI * 2); ctx.fill();
    });
  } else {
    grad.addColorStop(0, '#0c1326');
    grad.addColorStop(0.58, '#17233f');
    grad.addColorStop(1, '#26365a');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 512, 512);
    // Crisp crescent moon
    ctx.fillStyle = 'rgba(244,236,208,0.94)';
    ctx.beginPath(); ctx.arc(392, 92, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0f172b';
    ctx.beginPath(); ctx.arc(383, 86, 19, 0, Math.PI * 2); ctx.fill();
    // Deterministic scattered stars (hashed indices; zero diagonal banding, zero sim RNG)
    for (var si = 0; si < 56; si++) {
      var hx = ((si + 1) * 2654435761) >>> 0;
      var hy = (((si + 1) * 1597334677) + 1013904223) >>> 0;
      var sx = (hx % 488) + 12;
      var sy = (hy % 256) + 14;
      var sr = (si % 7 === 0) ? 2.0 : (si % 3 === 0 ? 1.4 : 0.9);
      ctx.fillStyle = si % 4 === 0 ? 'rgba(255,244,210,0.88)' : 'rgba(220,234,255,0.72)';
      ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
    }
  }
  var tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildThreeWorld() {
  if (typeof THREE === 'undefined') return null;
  var canvas = document.getElementById('world');
  if (!canvas) return null;

  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (e) {
    console.warn('WebGL unavailable, falling back to 2D:', e);
    return null;
  }
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if (THREE.ACESFilmicToneMapping) renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;

  var scene = new THREE.Scene();
  var skyTextures = {
    morning: makeSkyTexture('morning'),
    midday: makeSkyTexture('midday'),
    sunset: makeSkyTexture('sunset'),
    night: makeSkyTexture('night')
  };
  scene.background = skyTextures.morning;

  var camera = new THREE.OrthographicCamera(-10, 10, 6, -6, 0.1, 140);
  var raycaster = new THREE.Raycaster();
  var pointer = new THREE.Vector2();

  // Warm Bright Diorama Lights
  var hemi = new THREE.HemisphereLight(0xfff6e5, 0xa89274, 1.35);
  scene.add(hemi);

  var sun = new THREE.DirectionalLight(0xfff1d6, 2.25);
  sun.position.set(14, 20, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 1024;
  sun.shadow.mapSize.height = 1024;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 65;
  sun.shadow.camera.left = -16;
  sun.shadow.camera.right = 16;
  sun.shadow.camera.top = 16;
  sun.shadow.camera.bottom = -16;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  var fill = new THREE.DirectionalLight(0xffdfb8, 0.52);
  fill.position.set(-12, 10, -10);
  scene.add(fill);

  // Scene groups
  var cityGroup = new THREE.Group();
  var officeGroup = new THREE.Group();
  var homeGroup = new THREE.Group();
  var siteGroup = new THREE.Group();
  var confettiGroup = new THREE.Group();
  scene.add(cityGroup, officeGroup, homeGroup, siteGroup, confettiGroup);

  var refs = {
    lampBulbs: [], hqWindows: [], villaWindows: [], cityCars: [],
    officeRings: {}, officeStaff: [], officeStaffBySector: {}, officeGlowMats: [],
    homeLamp: null, homeWinMat: null, officeNightLight: null,
    confettiMeshes: []
  };

  /* -------- 1. CITY DIORAMA GROUP -------- */
  (function buildCity() {
    // Raised warm architectural maquette slab
    cityGroup.add(makeBox(13.2, 0.9, 13.2, matStd(0x524536, 0.88, 0.04), 0, -0.55, 0, false));
    cityGroup.add(makeBox(12.6, 0.14, 12.6, matStd(0x6da45c, 0.9, 0.02), 0, -0.07, 0, false));

    // Sidewalks & Cross roads (warm sandstone + crisp slate asphalt)
    var roadMat = matStd(0x474e59, 0.86, 0.04);
    var walkMat = matStd(0xe3d6c0, 0.82, 0.02);
    cityGroup.add(makeBox(3.0, 0.05, 12.4, walkMat, gxToW(5.5), 0.02, 0, false));
    cityGroup.add(makeBox(12.4, 0.05, 3.0, walkMat, 0, 0.02, gxToW(5.5), false));
    cityGroup.add(makeBox(1.5, 0.07, 12.4, roadMat, gxToW(5.5), 0.03, 0, false));
    cityGroup.add(makeBox(12.4, 0.07, 1.5, roadMat, 0, 0.03, gxToW(5.5), false));

    var dashMat = matStd(0xf9ecc2, 0.5, 0);
    for (var i = 0; i < 12; i++) {
      if (i === 5) continue;
      cityGroup.add(makeBox(0.45, 0.08, 0.08, dashMat, gxToW(i + 0.5), 0.038, gxToW(5.5), false));
      cityGroup.add(makeBox(0.08, 0.08, 0.45, dashMat, gxToW(5.5), 0.038, gxToW(i + 0.5), false));
    }

    // Streetlamps
    CITY_LIGHTS.forEach(function (lt) {
      var lx = gxToW(lt.gx), lz = gxToW(lt.gy);
      cityGroup.add(makeBox(0.08, 1.15, 0.08, matStd(0x383d46, 0.45, 0.6), lx, 0.58, lz));
      var bulbMat = matStd(0xffe7a3, 0.25, 0, 0xffd066, 0.2);
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), bulbMat);
      bulb.position.set(lx, 1.18, lz);
      cityGroup.add(bulb);
      refs.lampBulbs.push(bulbMat);
    });

    // Trees
    CITY_TREES.forEach(function (tr) {
      var tm = createTree3D(tr.s);
      tm.position.set(gxToW(tr.gx), 0.04, gxToW(tr.gy));
      cityGroup.add(tm);
    });

    // HOME VILLA LANDMARK
    var homeLM = new THREE.Group();
    homeLM.position.set(gxToW(2.45), 0.04, gxToW(2.3));
    homeLM.add(makeBox(3.1, 0.06, 3.3, matStd(0x6c9c58, 0.9, 0), 0, 0.03, 0.2, false));
    homeLM.add(makeBox(2.2, 1.15, 1.85, matStd(0xf0e8d8, 0.78, 0.03), 0, 0.6, -0.2));
    homeLM.add(makeBox(1.5, 0.75, 1.35, matStd(0xe8decb, 0.78, 0.03), 0.15, 1.5, -0.35));
    var roof = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.65, 4), matStd(0x9e422e, 0.76, 0.05));
    roof.rotation.y = Math.PI / 4; roof.position.set(0.08, 2.15, -0.28); roof.castShadow = true;
    homeLM.add(roof);
    var vWinMat = matStd(0x3a526a, 0.22, 0.45, 0xffd27a, 0.2);
    refs.villaWindows.push(vWinMat);
    homeLM.add(makeBox(0.45, 0.4, 0.06, vWinMat, -0.52, 0.66, 0.73));
    homeLM.add(makeBox(0.45, 0.4, 0.06, vWinMat, 0.52, 0.66, 0.73));
    homeLM.add(makeBox(0.42, 0.36, 0.06, vWinMat, 0.15, 1.52, 0.33));
    // Patio + sofa + warm lamp
    homeLM.add(makeBox(2.2, 0.08, 1.0, matStd(0xbda078, 0.85, 0.02), 0, 0.06, 1.25, false));
    homeLM.add(makeBox(0.85, 0.32, 0.38, matStd(0xc96f4a, 0.82, 0.02), -0.55, 0.25, 1.28));
    // Personal assets (toggled dynamically)
    refs.homeExpansion = new THREE.Group();
    refs.homeExpansion.add(makeBox(1.1, 0.85, 1.05, matStd(0xf6ebd6, 0.76, 0.03), -0.65, 1.55, -0.3));
    refs.homeExpansion.add(makeBox(1.1, 0.1, 0.85, matStd(0x3b82c4, 0.15, 0.3, 0x38bdf8, 0.35), 0.9, 0.09, 1.15, false));
    refs.homeExpansion.visible = false;
    homeLM.add(refs.homeExpansion);
    refs.personalCar = createCar3D(0xb91c1c, false);
    refs.personalCar.position.set(1.05, 0.04, 1.4);
    refs.personalCar.rotation.y = Math.PI / 2;
    refs.personalCar.visible = false;
    homeLM.add(refs.personalCar);
    // Family characters
    refs.cityFamily = new THREE.Group();
    var wifeC = createChar3D({ shirt: 0xc45b7a, hijab: true, hijabColor: 0xc45b7a, scale: 0.78, phase: 1 });
    wifeC.position.set(-0.4, 0.08, 1.45);
    var kid1C = createChar3D({ shirt: 0x3b82c4, scale: 0.56, phase: 3 });
    kid1C.position.set(0.15, 0.08, 1.52);
    var kid2C = createChar3D({ shirt: 0xe0a33e, scale: 0.48, phase: 5 });
    kid2C.position.set(0.5, 0.08, 1.45);
    refs.cityFamily.add(wifeC, kid1C, kid2C);
    homeLM.add(refs.cityFamily);
    // Selection ring
    refs.homeRing = new THREE.Mesh(new THREE.RingGeometry(1.85, 2.02, 4), new THREE.MeshBasicMaterial({ color: 0xe0a33e, side: THREE.DoubleSide }));
    refs.homeRing.rotation.x = -Math.PI / 2; refs.homeRing.rotation.z = Math.PI / 4; refs.homeRing.position.set(0, 0.07, 0.2);
    refs.homeRing.visible = false;
    homeLM.add(refs.homeRing);
    tagInteractive(homeLM, 'city', 'home');
    cityGroup.add(homeLM);

    // CORPORATE HQ GLASS TOWER
    var hqLM = new THREE.Group();
    hqLM.position.set(gxToW(8.55), 0.04, gxToW(2.4));
    hqLM.add(makeBox(3.1, 0.08, 3.2, matStd(0xb8c0be, 0.85, 0.08), 0, 0.04, 0.15, false));
    hqLM.add(makeBox(2.25, 4.15, 2.15, matStd(0x1f4062, 0.28, 0.55), 0, 2.1, -0.1));
    var hqWinMat = matStd(0x88c0e4, 0.18, 0.6, 0xffd27a, 0.18);
    refs.hqWindows.push(hqWinMat);
    for (var rf = 0; rf < 5; rf++) {
      var wy = 0.68 + rf * 0.72;
      hqLM.add(makeBox(2.3, 0.28, 2.2, hqWinMat, 0, wy, -0.1));
    }
    hqLM.add(makeBox(0.95, 0.42, 0.95, matStd(0x475569, 0.5, 0.45), 0, 4.38, -0.1));
    var hqAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 6), matStd(0xcbd5e1, 0.3, 0.8));
    hqAnt.position.set(0, 5.05, -0.1);
    hqLM.add(hqAnt);
    refs.hqBeaconMat = matStd(0x4ade80, 0.2, 0.2, 0x4ade80, 0.95);
    var beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), refs.hqBeaconMat);
    beacon.position.set(0, 5.6, -0.1);
    hqLM.add(beacon);
    // Entrance canopy + plaza staff
    hqLM.add(makeBox(1.1, 0.12, 0.65, matStd(0xe0a33e, 0.4, 0.35), 0, 0.85, 1.2));
    var st1 = createChar3D({ shirt: 0x2e8b6e, tie: true, briefcase: true, scale: 0.72, phase: 2 });
    st1.position.set(-0.65, 0.08, 1.35);
    var st2 = createChar3D({ shirt: 0x7a5fb0, hijab: true, hijabColor: 0x7a5fb0, scale: 0.72, phase: 4 });
    st2.position.set(0.65, 0.08, 1.35);
    hqLM.add(st1, st2);
    refs.companyRing = new THREE.Mesh(new THREE.RingGeometry(1.85, 2.02, 4), new THREE.MeshBasicMaterial({ color: 0xe0a33e, side: THREE.DoubleSide }));
    refs.companyRing.rotation.x = -Math.PI / 2; refs.companyRing.rotation.z = Math.PI / 4; refs.companyRing.position.set(0, 0.09, 0.1);
    refs.companyRing.visible = false;
    hqLM.add(refs.companyRing);
    tagInteractive(hqLM, 'city', 'company');
    cityGroup.add(hqLM);

    // CONSTRUCTION SITES 1 & 2
    refs.citySites = [];
    ['site1', 'site2'].forEach(function (sid, idx) {
      var lm = cityLandmark(sid);
      var sg = new THREE.Group();
      sg.position.set(gxToW(lm.gx + lm.w * 0.5), 0.04, gxToW(lm.gy + lm.d * 0.5));
      sg.add(makeBox(3.3, 0.08, 3.0, matStd(0x9b825d, 0.94, 0.02), 0, 0.04, 0, false));
      var bldg = createBuildingProgress3D(1.55, 1.45, 0.62, 5);
      bldg.position.set(-0.55, 0.08, -0.35);
      sg.add(bldg);
      var crane = createCrane3D(0.75);
      crane.position.set(1.1, 0.08, 0.95);
      sg.add(crane);
      var pallets = createPalletStacks3D(12);
      pallets.position.set(1.05, 0.08, -0.65);
      sg.add(pallets);
      // Cones
      var coneMat = matStd(0xea580c, 0.5, 0.1);
      [-0.95, -0.1, 0.7].forEach(function (cx) {
        var cn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 8), coneMat);
        cn.position.set(cx, 0.22, 1.32); cn.castShadow = true; sg.add(cn);
      });
      var wk1 = createChar3D({ shirt: 0xf97316, vest: true, helmet: true, scale: 0.7, phase: idx * 2 + 1 });
      wk1.position.set(-0.8, 0.08, 0.95);
      var wk2 = createChar3D({ shirt: 0x334155, vest: true, helmet: true, scale: 0.7, phase: idx * 2 + 3 });
      wk2.position.set(0.25, 0.08, 0.95);
      sg.add(wk1, wk2);
      var ring = new THREE.Mesh(new THREE.RingGeometry(1.9, 2.08, 4), new THREE.MeshBasicMaterial({ color: 0xe0a33e, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.rotation.z = Math.PI / 4; ring.position.set(0, 0.09, 0);
      ring.visible = false; sg.add(ring);
      tagInteractive(sg, 'city', sid);
      cityGroup.add(sg);
      refs.citySites.push({ id: sid, bldg: bldg, crane: crane, pallets: pallets, ring: ring });
    });

    // Animated city cars
    [
      { axis: 'x', pos: 1.4, lane: 5.18, speed: 1.05, dir: 1, color: 0xcbd5e1 },
      { axis: 'x', pos: 9.6, lane: 5.82, speed: 0.95, dir: -1, color: 0xb45309 },
      { axis: 'z', pos: 2.6, lane: 5.18, speed: 1.0, dir: 1, color: 0x3b82c4 },
      { axis: 'z', pos: 8.8, lane: 5.82, speed: 1.12, dir: -1, color: 0x334155 },
      { axis: 'x', pos: 6.2, lane: 5.18, speed: 0.82, dir: 1, color: 0xe8e4da, truck: true }
    ].forEach(function (spec) {
      var cm = createCar3D(spec.color, spec.truck);
      cityGroup.add(cm);
      refs.cityCars.push({ spec: spec, mesh: cm });
    });

    // CEO City Avatar
    refs.cityCeo = createChar3D({ shirt: 0x24457e, tie: true, briefcase: true, scale: 0.86, phase: 0 });
    cityGroup.add(refs.cityCeo);
  })();

  /* -------- 2. 6-SECTOR EXECUTIVE OFFICE CUTAWAY GROUP -------- */
  (function buildOffice() {
    // Raised warm architectural floor slab
    officeGroup.add(makeBox(15.2, 0.55, 11.4, matStd(0x4b3f32, 0.88, 0.04), 0, -0.3, 0, false));
    // Central corridor floor (warm travertine stone)
    officeGroup.add(makeBox(14.8, 0.08, 10.9, matStd(0xd8cbb4, 0.72, 0.06), 0, 0.02, 0, false));
    officeGroup.add(makeBox(14.6, 0.09, 1.35, matStd(0xe8decb, 0.58, 0.08), 0, 0.03, 0.15, false));

    var officeNightLight = new THREE.PointLight(0xffcb78, 0.6, 26);
    officeNightLight.position.set(0, 6.5, 0);
    officeGroup.add(officeNightLight);
    refs.officeNightLight = officeNightLight;

    var wallMat = matStd(0xeee4d2, 0.84, 0.04);
    var trimMat = matStd(0xc99444, 0.44, 0.28);
    var glassMat = matStd(0x9bc8e4, 0.14, 0.4, 0x38bdf8, 0.05);
    glassMat.transparent = true; glassMat.opacity = 0.26;

    var roomPalettes = {
      ceo: 0x8e6b48, fin: 0x6f8572, projects: 0x627c96,
      hr: 0x869e74, sales: 0xb98d5c, warehouse: 0x7b756c
    };

    COMPANY_SECTORS.forEach(function (sec) {
      var c = officeRoomCenter(sec.id);
      var rg = new THREE.Group();
      rg.position.set(c.x, 0.06, c.z);

      var floor = makeBox(4.45, 0.08, 4.1, matStd(roomPalettes[sec.id] || 0x8a7d6d, 0.72, 0.06), 0, 0.02, 0, false);
      rg.add(floor);

      // Highlight rim for active / hovered room
      var ringGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(4.52, 0.14, 4.18));
      var ringMat = new THREE.LineBasicMaterial({ color: 0xf2b857, transparent: true, opacity: 0.0 });
      var ring = new THREE.LineSegments(ringGeo, ringMat);
      ring.position.y = 0.1;
      rg.add(ring);
      refs.officeRings[sec.id] = ringMat;

      // Architectural half-height cutaway walls (warm plaster + oak/brass trim)
      var backZ = c.z < 0 ? -1.98 : 1.98;
      rg.add(makeBox(4.48, 1.55, 0.14, wallMat, 0, 0.8, backZ));
      rg.add(makeBox(4.52, 0.09, 0.18, trimMat, 0, 1.6, backZ));
      rg.add(makeBox(0.14, 1.25, 4.1, wallMat, -2.18, 0.65, 0));
      rg.add(makeBox(0.14, 1.25, 4.1, wallMat, 2.18, 0.65, 0));
      var doorZ = c.z < 0 ? 1.98 : -1.98;
      rg.add(makeBox(1.55, 0.95, 0.08, glassMat, -1.42, 0.52, doorZ));
      rg.add(makeBox(1.55, 0.95, 0.08, glassMat, 1.42, 0.52, doorZ));

      // Sector-specific distinct 3D Furniture
      var wood = matStd(0x7c5434, 0.5, 0.1);
      var darkDesk = matStd(0x363e4a, 0.48, 0.25);
      if (sec.id === 'ceo') {
        // Executive mahogany desk + crimson-gold carpet + board table + golden crest + palm
        rg.add(makeBox(3.4, 0.03, 2.8, matStd(0x7e2d2d, 0.92, 0), 0, 0.075, 0, false));
        rg.add(makeBox(2.2, 0.65, 0.95, wood, 0, 0.36, -0.95));
        rg.add(makeBox(1.2, 0.06, 0.5, matStd(0x1f242d, 0.3, 0.4), 0, 0.72, -0.95));
        // Golden wall crest
        rg.add(makeBox(1.0, 0.55, 0.08, matStd(0xe0a33e, 0.32, 0.65, 0xe0a33e, 0.22), 0, 1.08, -1.86));
        // Board conference table + chairs
        rg.add(makeBox(2.1, 0.45, 0.85, matStd(0x5f3d24, 0.48, 0.1), 0, 0.26, 0.82));
        [[-0.7, 1.38], [0.7, 1.38], [-0.7, 0.26], [0.7, 0.26]].forEach(function (ch) {
          rg.add(makeBox(0.32, 0.4, 0.32, matStd(0x2d323b, 0.7, 0.1), ch[0], 0.22, ch[1]));
        });
        var palm = createTree3D(0.58); palm.position.set(1.65, 0.06, -1.35); rg.add(palm);
      } else if (sec.id === 'fin') {
        // Accounting dual desks + glowing screens + bar chart + steel vault/safe
        rg.add(makeBox(2.7, 0.58, 0.8, darkDesk, -0.25, 0.32, -0.7));
        var finScr1 = matStd(0x2c5f8a, 0.2, 0.3, 0x38bdf8, 0.6);
        var finScr2 = matStd(0x2c5f8a, 0.2, 0.3, 0x9dbb7a, 0.6);
        refs.officeGlowMats.push(finScr1, finScr2);
        rg.add(makeBox(0.65, 0.42, 0.08, finScr1, -0.85, 0.86, -0.85));
        rg.add(makeBox(0.65, 0.42, 0.08, finScr2, 0.35, 0.86, -0.85));
        [0.42, 0.72, 0.56, 1.05].forEach(function (bh, bi) {
          var bm = matStd(bi === 3 ? 0xe0a33e : 0x7cb874, 0.35, 0.2, bi === 3 ? 0xe0a33e : 0x7cb874, 0.45);
          refs.officeGlowMats.push(bm);
          rg.add(makeBox(0.24, bh, 0.1, bm, -0.75 + bi * 0.38, 0.55 + bh / 2, -1.82));
        });
        // Steel Vault / Safe with brass dial
        rg.add(makeBox(0.9, 1.05, 0.8, matStd(0x4f5866, 0.35, 0.75), 1.5, 0.56, -1.25));
        var dial = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12), matStd(0xe0a33e, 0.3, 0.8));
        dial.rotation.x = Math.PI / 2; dial.position.set(1.5, 0.6, -0.82); rg.add(dial);
      } else if (sec.id === 'projects') {
        // Drafting table + blue rolled blueprints + miniature building scale model + wall Gantt board
        rg.add(makeBox(2.5, 0.62, 1.3, matStd(0xe5dbc8, 0.68, 0.04), -0.15, 0.35, -0.45));
        rg.add(makeBox(0.6, 0.72, 0.52, matStd(0xe0a33e, 0.4, 0.25), -0.5, 1.0, -0.45));
        rg.add(makeBox(0.45, 0.42, 0.45, matStd(0x3b82c4, 0.4, 0.25), 0.32, 0.86, -0.45));
        // Blueprint roll
        var bpRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.8, 10), matStd(0x2563eb, 0.5, 0.1));
        bpRoll.rotation.z = Math.PI / 2; bpRoll.position.set(0.65, 0.72, 0.0); rg.add(bpRoll);
        // Wall Gantt chart board
        rg.add(makeBox(2.2, 0.85, 0.08, matStd(0xf8f4ec, 0.6, 0.05), 0, 1.05, -1.84));
        [0xe0a33e, 0x3b82c4, 0x4ade80].forEach(function (gc, gi) {
          rg.add(makeBox(0.95 + gi * 0.28, 0.11, 0.05, matStd(gc, 0.4, 0.1), -0.45 + gi * 0.25, 1.25 - gi * 0.22, -1.78));
        });
      } else if (sec.id === 'hr') {
        // Round lounge table + 4 chairs + trees + colorful pinboard + coffee nook
        var rTable = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.1, 20), matStd(0xb58d63, 0.58, 0.06));
        rTable.position.set(0, 0.58, 0.1); rTable.castShadow = true; rg.add(rTable);
        [[-0.85, 0.1], [0.85, 0.1], [0, -0.78], [0, 0.98]].forEach(function (ch) {
          rg.add(makeBox(0.32, 0.38, 0.32, matStd(0x2e8b6e, 0.72, 0.05), ch[0], 0.22, ch[1]));
        });
        var pt1 = createTree3D(0.72); pt1.position.set(-1.55, 0.06, 1.2); rg.add(pt1);
        var pt2 = createTree3D(0.65); pt2.position.set(1.55, 0.06, 1.2); rg.add(pt2);
        // Team pinboard on back wall
        rg.add(makeBox(1.8, 0.75, 0.08, matStd(0xc99c68, 0.85, 0.02), 0, 1.0, 1.84));
        [0xf87171, 0xfbbf24, 0x4ade80, 0x60a5fa].forEach(function (nc, ni) {
          rg.add(makeBox(0.24, 0.22, 0.05, matStd(nc, 0.6, 0), -0.55 + ni * 0.36, 1.0, 1.78));
        });
      } else if (sec.id === 'sales') {
        // Warm reception sofas + glowing growth trend wall screen + golden trophy shelf
        rg.add(makeBox(1.9, 0.44, 0.72, matStd(0x9b543a, 0.76, 0.04), 0, 0.25, -0.85));
        rg.add(makeBox(0.85, 0.38, 0.65, matStd(0x3a5a78, 0.72, 0.04), -1.05, 0.22, 0.25));
        rg.add(makeBox(0.85, 0.38, 0.65, matStd(0x3a5a78, 0.72, 0.04), 1.05, 0.22, 0.25));
        rg.add(makeBox(1.1, 0.28, 0.65, matStd(0xe8decb, 0.4, 0.2), 0, 0.16, 0.25));
        var salesScr = matStd(0x1f2b38, 0.2, 0.35, 0xe0a33e, 0.45);
        refs.officeGlowMats.push(salesScr);
        rg.add(makeBox(1.9, 0.85, 0.08, salesScr, -0.25, 1.05, 1.84));
        // Golden upward bars on screen
        [0.18, 0.32, 0.46, 0.62].forEach(function (sb, si) {
          rg.add(makeBox(0.18, sb, 0.05, matStd(0x4ade80, 0.25, 0.2, 0x4ade80, 0.6), -0.75 + si * 0.32, 0.72 + sb * 0.5, 1.78));
        });
        // Golden trophy
        var cup = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.07, 0.28, 10), matStd(0xf2be42, 0.22, 0.85));
        cup.position.set(1.45, 0.9, 1.65); rg.add(cup);
      } else if (sec.id === 'warehouse') {
        // Yellow safety floor stripes + steel racks + dynamic pallets + yellow forklift
        [-1.6, 1.6].forEach(function (sx) {
          rg.add(makeBox(0.12, 0.09, 3.8, matStd(0xeab308, 0.6, 0.1), sx, 0.068, 0, false));
        });
        var rackMat = matStd(0x525a66, 0.45, 0.65);
        [-1.15, 1.15].forEach(function (rx) {
          rg.add(makeBox(1.55, 1.65, 0.7, rackMat, rx, 0.86, 1.32));
          rg.add(makeBox(1.28, 0.34, 0.55, matStd(0xc99c63, 0.82, 0.02), rx, 0.45, 1.32));
          rg.add(makeBox(1.18, 0.34, 0.55, matStd(0xd97706, 0.82, 0.02), rx, 1.05, 1.32));
        });
        refs.officePallets = createPalletStacks3D(6);
        refs.officePallets.position.set(0.35, 0.08, 0.05);
        rg.add(refs.officePallets);
        // Miniature yellow forklift
        var fl = new THREE.Group(); fl.position.set(-1.05, 0.08, -0.35);
        fl.add(makeBox(0.55, 0.32, 0.42, matStd(0xeab308, 0.4, 0.3), 0, 0.22, 0));
        fl.add(makeBox(0.32, 0.36, 0.36, matStd(0x272d35, 0.5, 0.3), -0.08, 0.54, 0));
        fl.add(makeBox(0.06, 0.65, 0.06, matStd(0x272d35, 0.5, 0.6), 0.32, 0.42, -0.14));
        fl.add(makeBox(0.06, 0.65, 0.06, matStd(0x272d35, 0.5, 0.6), 0.32, 0.42, 0.14));
        fl.add(makeBox(0.36, 0.05, 0.08, matStd(0x3f4752, 0.4, 0.7), 0.5, 0.16, -0.12));
        fl.add(makeBox(0.36, 0.05, 0.08, matStd(0x3f4752, 0.4, 0.7), 0.5, 0.16, 0.12));
        rg.add(fl);
      }

      // 2 Expressive Role-Distinct Sector Staff Characters
      refs.officeStaffBySector[sec.id] = [];
      sec.people.forEach(function (pr, pi) {
        var p3 = createChar3D({
          shirt: pr.look.shirt, pants: pr.look.pants, skin: pr.look.skin, hair: pr.look.hair,
          hijab: pr.short === 'السكرتارية' || pr.short === 'م. سارة',
          hijabColor: pr.look.hijab || pr.look.shirt,
          helmet: sec.id === 'warehouse' && pi === 0,
          vest: sec.id === 'warehouse' && pi === 0,
          tie: sec.id === 'ceo' || sec.id === 'fin' || (sec.id === 'sales' && pi === 1),
          glasses: !!pr.look.glasses,
          beard: sec.id === 'warehouse' && pi === 1,
          folder: sec.id === 'projects' && pi === 0 ? 0x3b82c4 : (sec.id === 'sales' && pi === 0 ? 0xe0a33e : null),
          tablet: (sec.id === 'hr' && pi === 0) || (sec.id === 'fin' && pi === 0),
          box: sec.id === 'warehouse' && pi === 0,
          scale: 0.80, phase: pi * 2.1 + sec.id.length
        });
        var px = pi === 0 ? -1.05 : 1.05;
        var pz = c.z < 0 ? 0.38 : -0.38;
        p3.position.set(px, 0.06, pz);
        p3.rotation.y = c.z < 0 ? 0 : Math.PI;
        rg.add(p3);
        refs.officeStaff.push(p3);
        refs.officeStaffBySector[sec.id].push(p3);
      });

      tagInteractive(rg, 'office', sec.id);
      officeGroup.add(rg);
    });

    refs.officeCeo = createChar3D({ shirt: 0x24457e, tie: true, glasses: true, briefcase: true, scale: 0.88, phase: 0 });
    refs.officeCeo.position.set(4.9, 0.06, -1.35);
    officeGroup.add(refs.officeCeo);
  })();

  /* -------- 3. HOME VILLA INTERIOR CUTAWAY GROUP -------- */
  (function buildHome() {
    homeGroup.add(makeBox(10.8, 0.5, 8.6, matStd(0x211b16, 0.9, 0.04), 0, -0.27, 0, false));
    homeGroup.add(makeBox(10.3, 0.1, 8.1, matStd(0x9b734e, 0.65, 0.05), 0, 0.02, 0, false));
    var hWall = matStd(0xeadfce, 0.86, 0.02);
    homeGroup.add(makeBox(10.4, 3.0, 0.22, hWall, 0, 1.5, -4.0));
    homeGroup.add(makeBox(0.22, 3.0, 8.2, hWall, -5.1, 1.5, 0));

    // Large glowing picture window
    refs.homeWinMat = matStd(0x88c0e4, 0.15, 0.3, 0xffd27a, 0.22);
    homeGroup.add(makeBox(3.6, 1.75, 0.12, refs.homeWinMat, -2.0, 1.7, -3.86));
    homeGroup.add(makeBox(0.12, 1.78, 0.18, matStd(0x6e4a2f, 0.6, 0.1), -2.0, 1.7, -3.84));

    // Warm rug + L-sofa + dining table
    homeGroup.add(makeBox(4.2, 0.04, 3.2, matStd(0x9e4234, 0.94, 0), -1.6, 0.08, 0.5, false));
    var sofaMat = matStd(0xc96f4a, 0.82, 0.03);
    homeGroup.add(makeBox(3.1, 0.55, 0.95, sofaMat, -1.6, 0.36, -0.8));
    homeGroup.add(makeBox(3.1, 0.52, 0.25, sofaMat, -1.6, 0.72, -1.16));
    homeGroup.add(makeBox(1.8, 0.45, 1.05, matStd(0x6e4a2f, 0.55, 0.1), -1.6, 0.28, 0.95));

    // Study desk + laptop
    var deskG = new THREE.Group();
    deskG.position.set(2.8, 0.06, -2.6);
    deskG.add(makeBox(2.2, 0.65, 1.0, matStd(0x523622, 0.55, 0.1), 0, 0.34, 0));
    deskG.add(makeBox(0.7, 0.06, 0.48, matStd(0x28303d, 0.3, 0.6), 0, 0.7, 0));
    deskG.add(makeBox(0.7, 0.45, 0.05, matStd(0x38bdf8, 0.2, 0.3, 0x38bdf8, 0.65), 0, 0.92, -0.22));
    tagInteractive(deskG, 'home', 'desk');
    homeGroup.add(deskG);

    // Bed alcove
    var bedG = new THREE.Group();
    bedG.position.set(3.2, 0.06, 1.6);
    bedG.add(makeBox(2.4, 0.45, 2.7, matStd(0x523622, 0.6, 0.1), 0, 0.24, 0));
    bedG.add(makeBox(2.15, 0.26, 2.45, matStd(0xf3ece0, 0.88, 0), 0, 0.52, 0));
    bedG.add(makeBox(2.15, 0.22, 1.45, matStd(0x3b5c7e, 0.86, 0), 0, 0.62, 0.45));
    tagInteractive(bedG, 'home', 'bed');
    homeGroup.add(bedG);

    // Door back to city
    var doorG = new THREE.Group();
    doorG.position.set(-4.88, 0.06, 2.4);
    doorG.add(makeBox(0.18, 2.2, 1.15, matStd(0x5c3c24, 0.6, 0.15), 0, 1.1, 0));
    doorG.add(makeBox(0.24, 0.1, 0.1, matStd(0xe0a33e, 0.3, 0.7), 0.1, 1.0, 0.35));
    tagInteractive(doorG, 'home', 'door');
    homeGroup.add(doorG);

    // Warm Floor Lamp
    var lampG = new THREE.Group(); lampG.position.set(-3.8, 0.06, -1.6);
    var lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.9, 8), matStd(0x38302a, 0.5, 0.4));
    lampPole.position.y = 0.95;
    lampG.add(lampPole);
    var shade = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.42, 14, 1, true), matStd(0xffe19c, 0.6, 0, 0xffc864, 0.65));
    shade.position.y = 1.95; lampG.add(shade);
    refs.homeLamp = new THREE.PointLight(0xffcb74, 2.2, 14);
    refs.homeLamp.position.set(0, 1.8, 0);
    lampG.add(refs.homeLamp);
    homeGroup.add(lampG);

    // Characters
    var wifeG = createChar3D({ shirt: 0xc45b7a, hijab: true, hijabColor: 0xc45b7a, scale: 0.95, phase: 1 });
    wifeG.position.set(-2.6, 0.06, 1.8); wifeG.rotation.y = 0.7;
    tagInteractive(wifeG, 'home', 'wife');
    homeGroup.add(wifeG);

    var kidsG = new THREE.Group();
    var k1 = createChar3D({ shirt: 0x3b82c4, scale: 0.66, phase: 2 }); k1.position.set(-1.3, 0.06, 2.15);
    var k2 = createChar3D({ shirt: 0xe0a33e, scale: 0.58, phase: 4 }); k2.position.set(-0.55, 0.06, 1.95);
    kidsG.add(k1, k2);
    tagInteractive(kidsG, 'home', 'kids');
    homeGroup.add(kidsG);

    refs.homeCeo = createChar3D({ shirt: 0x24457e, tie: false, scale: 0.98, phase: 0 });
    refs.homeCeo.position.set(0.45, 0.06, 0.65); refs.homeCeo.rotation.y = -0.6;
    homeGroup.add(refs.homeCeo);
    refs.homeChars = [wifeG, k1, k2, refs.homeCeo];
  })();

  /* -------- 4. CONSTRUCTION SITE CLOSE-UP GROUP -------- */
  (function buildSite() {
    siteGroup.add(makeBox(13.6, 0.6, 11.2, matStd(0x2d2620, 0.9, 0.04), 0, -0.32, 0, false));
    siteGroup.add(makeBox(13.1, 0.12, 10.6, matStd(0xa88d64, 0.95, 0.02), 0, -0.02, 0, false));

    // Main Rising Structure
    refs.siteBldg = createBuildingProgress3D(4.2, 3.8, 1.05, 5);
    refs.siteBldg.position.set(-2.3, 0.04, -1.2);
    tagInteractive(refs.siteBldg, 'site', 'structure');
    siteGroup.add(refs.siteBldg);

    // Tall Rotating Tower Crane
    refs.siteCrane = createCrane3D(1.38);
    refs.siteCrane.position.set(2.4, 0.04, -2.5);
    siteGroup.add(refs.siteCrane);

    // Materials Yard
    refs.sitePallets = createPalletStacks3D(18);
    refs.sitePallets.position.set(3.2, 0.04, 1.5);
    tagInteractive(refs.sitePallets, 'site', 'materials');
    siteGroup.add(refs.sitePallets);

    // Rotating Cement Mixer
    var mixG = new THREE.Group(); mixG.position.set(0.8, 0.04, 2.3);
    mixG.add(makeBox(1.1, 0.35, 0.75, matStd(0xeab308, 0.45, 0.3), 0, 0.2, 0));
    refs.mixerDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.5, 1.0, 12), matStd(0x475569, 0.5, 0.55));
    refs.mixerDrum.rotation.z = Math.PI * 0.36; refs.mixerDrum.position.set(0, 0.7, 0); refs.mixerDrum.castShadow = true;
    mixG.add(refs.mixerDrum);
    siteGroup.add(mixG);

    // Site Office Caravan
    var carG = new THREE.Group(); carG.position.set(-4.6, 0.04, 2.9);
    carG.add(makeBox(2.6, 1.5, 1.6, matStd(0xf0ece0, 0.65, 0.15), 0, 0.78, 0));
    carG.add(makeBox(2.66, 0.16, 1.66, matStd(0xe0a33e, 0.45, 0.25), 0, 1.56, 0));
    carG.add(makeBox(0.8, 0.55, 0.08, matStd(0x2c5f8a, 0.2, 0.4, 0xffd98a, 0.3), 0.5, 0.9, 0.82));
    tagInteractive(carG, 'site', 'caravan');
    siteGroup.add(carG);

    // Safety Gate back to City
    var gateG = new THREE.Group(); gateG.position.set(5.2, 0.04, 3.8);
    gateG.add(makeBox(0.18, 1.6, 0.18, matStd(0xe0a33e, 0.45, 0.3), -0.9, 0.8, 0));
    gateG.add(makeBox(0.18, 1.6, 0.18, matStd(0xe0a33e, 0.45, 0.3), 0.9, 0.8, 0));
    gateG.add(makeBox(2.1, 0.26, 0.14, matStd(0x24201c, 0.6, 0.3), 0, 1.55, 0));
    tagInteractive(gateG, 'site', 'door');
    siteGroup.add(gateG);

    // Engineer, Workers & CEO with hard-hat
    refs.siteEng = createChar3D({ shirt: 0xc96f2e, vest: true, helmet: true, folder: 0xffffff, scale: 0.95, phase: 1 });
    refs.siteEng.position.set(-1.6, 0.04, 2.35);
    tagInteractive(refs.siteEng, 'site', 'engineer');
    siteGroup.add(refs.siteEng);

    var workersG = new THREE.Group();
    refs.siteWorkers = [];
    [[-3.2, 1.4], [-0.4, 1.2], [2.1, 2.8]].forEach(function (pos, wi) {
      var w = createChar3D({ shirt: 0xf97316, vest: true, helmet: true, scale: 0.86, phase: wi * 1.9 });
      w.position.set(pos[0], 0.04, pos[1]);
      workersG.add(w);
      refs.siteWorkers.push(w);
    });
    tagInteractive(workersG, 'site', 'workers');
    siteGroup.add(workersG);

    refs.siteCeo = createChar3D({ shirt: 0x24457e, helmet: true, vest: false, briefcase: true, scale: 0.98, phase: 0 });
    refs.siteCeo.position.set(0.35, 0.04, 3.2); refs.siteCeo.rotation.y = Math.PI * 0.8;
    siteGroup.add(refs.siteCeo);
  })();

  /* -------- CONFETTI POOL (3D) -------- */
  var confGeo = new THREE.BoxGeometry(0.18, 0.08, 0.12);
  var confColors = [0xf2b33d, 0x2dd4bf, 0xf472b6, 0x4ade80, 0x60a5fa, 0xffffff];
  for (var ci = 0; ci < 48; ci++) {
    var cm = new THREE.Mesh(confGeo, new THREE.MeshBasicMaterial({ color: confColors[ci % confColors.length] }));
    cm.visible = false;
    confettiGroup.add(cm);
    refs.confettiMeshes.push({ mesh: cm, active: false, vx: 0, vy: 0, vz: 0, life: 0 });
  }

  return {
    renderer: renderer, scene: scene, camera: camera, raycaster: raycaster, pointer: pointer,
    hemi: hemi, sun: sun, fill: fill, skyTextures: skyTextures,
    groups: { city: cityGroup, office: officeGroup, home: homeGroup, site: siteGroup },
    refs: refs
  };
}

function initWorld() {
  WORLD.avatar = { x: 318, y: 458, tx: 318, ty: 458, walk: 0, face: -1 };
  WORLD.zoom = 1; WORLD.camY = 0;
  WORLD.npcs = []; WORLD.cars = []; WORLD.clouds = []; WORLD.confetti = [];
  WORLD.homeInterior = { t: 0, hovered: null, hotspots: {}, avatarScreen: null };
  WORLD.officeInterior = {
    t: 0, hovered: null, hotspots: {}, avatarScreen: null, fx: [],
    ceo: { nx: null, ny: null, gx: 4.9, gz: -1.35, route: [], walk: 0, face: 1, moving: false, sector: 'ceo' }
  };
  WORLD.siteInterior = { t: 0, hovered: null, hotspots: {}, avatarScreen: null };
  WORLD.city = {
    t: 0, hovered: null, screenPlaces: {}, avatarScreen: null,
    avatar: { gx: 2.65, gy: 3.72, route: [], walk: 0, face: 1, moving: false }, cars: []
  };
  worldInfoHtml = ''; lastLifePhase = ''; lastTravelKey = '';
  visualRngState = (S && S.seed ? S.seed : 20261221) | 0;
  if (!WORLD.three) WORLD.three = buildThreeWorld();
  sayBubble('ما تتأخرش النهاردة، العشاء 7:30', 'avatar');
}

function celebrate(x, y, text) {
  if (typeof SFX !== 'undefined') SFX.win();
  if (!S) return;
  if (WORLD.three && WORLD.three.refs) {
    var origin = new THREE.Vector3(0, 2.2, 0);
    if (S.life.view === 'city' && WORLD.three.refs.cityCeo) origin.copy(WORLD.three.refs.cityCeo.position).add(new THREE.Vector3(0, 1.4, 0));
    else if ((S.life.view === 'company' || S.life.view === 'office') && WORLD.three.refs.officeCeo) origin.copy(WORLD.three.refs.officeCeo.position).add(new THREE.Vector3(0, 1.4, 0));
    WORLD.three.refs.confettiMeshes.forEach(function (c) {
      c.active = true; c.life = 1.4 + nextVisualRand() * 0.9;
      c.mesh.visible = true;
      c.mesh.position.copy(origin);
      c.vx = (nextVisualRand() - 0.5) * 4.5;
      c.vy = 2.5 + nextVisualRand() * 3.8;
      c.vz = (nextVisualRand() - 0.5) * 4.5;
    });
  }
  if (text) sayBubble(text, 'avatar');
}

function updateBuildingVisual(bldg, progress, isDark) {
  if (!bldg || !bldg.userData) return;
  var floors = bldg.userData.floors, n = floors.length;
  var active = clamp(Math.ceil((progress / 100) * n), 1, n);
  for (var i = 0; i < n; i++) {
    floors[i].visible = i < active;
    if (floors[i].userData.rebar) floors[i].userData.rebar.visible = (i === active - 1 && progress < 100);
  }
  if (bldg.userData.winMat) bldg.userData.winMat.emissiveIntensity = isDark ? 0.55 : 0.12;
}

function updatePalletsVisual(pallets, pct) {
  if (!pallets || !pallets.userData) return;
  var arr = pallets.userData.stacks;
  var vis = Math.round(clamp(pct, 0, 100) / 100 * arr.length);
  for (var i = 0; i < arr.length; i++) arr[i].visible = i < vis;
}

function updateWorld(dt) {
  WORLD.t += dt;
  var slow = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 0.35 : 1;

  // City CEO walking
  var cav = WORLD.city.avatar;
  cav.moving = false;
  if (cav.route && cav.route.length) {
    var tgt = cav.route[0], cdx = tgt.gx - cav.gx, cdy = tgt.gy - cav.gy, cdist = Math.hypot(cdx, cdy);
    if (cdist < 0.08) cav.route.shift();
    else {
      var cstep = Math.min(cdist, 3.0 * slow * dt);
      cav.gx += cdx / cdist * cstep; cav.gy += cdy / cdist * cstep;
      cav.moving = true; cav.walk += dt * 11;
      if (WORLD.three && WORLD.three.refs.cityCeo) WORLD.three.refs.cityCeo.rotation.y = Math.atan2(cdx, cdy);
    }
  }

  // Office CEO corridor walking (snappy ~1.1s transition)
  var oceo = WORLD.officeInterior.ceo;
  if (oceo && oceo.route && oceo.route.length) {
    var ot = oceo.route[0], ox = ot.gx - oceo.gx, oz = ot.gz - oceo.gz, od = Math.hypot(ox, oz);
    if (od < 0.08) oceo.route.shift();
    else {
      var ostep = Math.min(od, 6.8 * slow * dt);
      oceo.gx += ox / od * ostep; oceo.gz += oz / od * ostep;
      oceo.moving = true; oceo.walk += dt * 13;
      if (WORLD.three && WORLD.three.refs.officeCeo) WORLD.three.refs.officeCeo.rotation.y = Math.atan2(ox, oz);
    }
  } else if (oceo) {
    oceo.moving = false;
  }

  // Floating feedback fx timers
  var fxs = WORLD.officeInterior.fx;
  if (fxs && fxs.length) {
    for (var fi = fxs.length - 1; fi >= 0; fi--) {
      fxs[fi].life -= dt;
      if (fxs[fi].life <= 0) fxs.splice(fi, 1);
    }
  }

  // Update 3D objects if initialized
  if (!WORLD.three || !S) return;
  var T = WORLD.three, refs = T.refs;

  // Smooth 4-state camera tracking & damped transitions (max 1.8x/s zoom speed)
  if (!CAM_STATE.manualOverride && CAM_STATE.mode === 'FOLLOW') {
    var fPos = cameraFocusCoords('FOLLOW');
    var fDist = Math.hypot(fPos.x - CAM_STATE.followAnchorX, fPos.z - CAM_STATE.followAnchorZ);
    if (fDist > 0.6) {
      CAM_STATE.followAnchorX = fPos.x;
      CAM_STATE.followAnchorZ = fPos.z;
      CAM_STATE.targetLookX = fPos.x;
      CAM_STATE.targetLookZ = fPos.z;
    }
  }
  if (cameraReducedMotion()) {
    CAM_STATE.yaw = CAM_STATE.targetYaw;
    CAM_STATE.zoom = CAM_STATE.targetZoom;
    CAM_STATE.offsetY = CAM_STATE.targetOffsetY;
    CAM_STATE.lookX = CAM_STATE.targetLookX;
    CAM_STATE.lookZ = CAM_STATE.targetLookZ;
  } else {
    var camLambda = CAM_STATE.mode === 'EVENT_ZOOM' ? 6.2 : CAM_STATE.mode === 'DIALOGUE' ? 7.0 : 4.5;
    var kSmooth = 1 - Math.exp(-camLambda * dt);
    CAM_STATE.yaw += (CAM_STATE.targetYaw - CAM_STATE.yaw) * kSmooth;
    var zoomDelta = CAM_STATE.targetZoom - CAM_STATE.zoom;
    var zoomStep = zoomDelta * kSmooth;
    var maxZoomStep = 1.8 * dt;
    if (Math.abs(zoomStep) > maxZoomStep) zoomStep = (zoomStep > 0 ? 1 : -1) * maxZoomStep;
    CAM_STATE.zoom += zoomStep;
    CAM_STATE.offsetY += (CAM_STATE.targetOffsetY - CAM_STATE.offsetY) * kSmooth;
    CAM_STATE.lookX += (CAM_STATE.targetLookX - CAM_STATE.lookX) * kSmooth;
    CAM_STATE.lookZ += (CAM_STATE.targetLookZ - CAM_STATE.lookZ) * kSmooth;
  }

  // Cars cruising
  refs.cityCars.forEach(function (c) {
    var sp = c.spec;
    sp.pos += sp.speed * sp.dir * slow * dt;
    if (sp.pos > 12.2) sp.pos = -0.3;
    if (sp.pos < -0.4) sp.pos = 12.1;
    if (sp.axis === 'x') {
      c.mesh.position.set(gxToW(sp.pos), 0.04, gxToW(sp.lane));
      c.mesh.rotation.y = sp.dir > 0 ? 0 : Math.PI;
    } else {
      c.mesh.position.set(gxToW(sp.lane), 0.04, gxToW(sp.pos));
      c.mesh.rotation.y = sp.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
    }
  });

  // Cranes & Cement mixer
  var working = S.life.phase === 'work' && !isWeekend(S.day);
  var craneAng = working ? Math.sin(WORLD.t * 0.45) * 0.75 : Math.sin(WORLD.t * 0.14) * 0.2;
  refs.citySites.forEach(function (cs, idx) {
    if (cs.crane && cs.crane.userData.top) cs.crane.userData.top.rotation.y = craneAng + idx * 0.5;
  });
  if (refs.siteCrane && refs.siteCrane.userData.top) refs.siteCrane.userData.top.rotation.y = craneAng;
  if (refs.mixerDrum) refs.mixerDrum.rotation.y += (working ? 2.4 : 0.3) * slow * dt;

  // Characters idle/walk/speaking cycles (deterministic seated meeting turn-taking)
  var turnIdx = Math.floor(WORLD.t / 3.4) % 3;
  var activeSecId = S.life.sector || 'ceo';
  if (refs.cityCeo) {
    refs.cityCeo.position.set(gxToW(cav.gx), 0.06, gxToW(cav.gy));
    animateChar3D(refs.cityCeo, WORLD.t, cav.moving, cav.walk, false);
  }
  if (refs.officeCeo && oceo) {
    refs.officeCeo.position.set(oceo.gx, 0.06, oceo.gz);
    animateChar3D(refs.officeCeo, WORLD.t, oceo.moving, oceo.walk, !oceo.moving && turnIdx === 2);
  }
  refs.officeStaff.forEach(function (p) { animateChar3D(p, WORLD.t, false, 0, false); });
  if (refs.officeStaffBySector && refs.officeStaffBySector[activeSecId]) {
    var sp = refs.officeStaffBySector[activeSecId][turnIdx];
    if (sp) animateChar3D(sp, WORLD.t, false, 0, true);
  }
  if (refs.homeChars) refs.homeChars.forEach(function (p, hi) { animateChar3D(p, WORLD.t, false, 0, hi === (Math.floor(WORLD.t / 3.6) % 2 ? 0 : 3)); });
  if (refs.siteEng) animateChar3D(refs.siteEng, WORLD.t, false, 0, turnIdx === 0);
  if (refs.siteCeo) animateChar3D(refs.siteCeo, WORLD.t, false, 0, turnIdx === 1);
  if (refs.siteWorkers) refs.siteWorkers.forEach(function (p) { animateChar3D(p, WORLD.t, false, 0, false); });

  // 3D confetti physics
  refs.confettiMeshes.forEach(function (c) {
    if (!c.active) return;
    c.life -= dt;
    c.vy -= 7.2 * dt;
    c.mesh.position.x += c.vx * dt;
    c.mesh.position.y += c.vy * dt;
    c.mesh.position.z += c.vz * dt;
    c.mesh.rotation.x += dt * 5;
    c.mesh.rotation.y += dt * 4;
    if (c.life <= 0 || c.mesh.position.y < -0.5) { c.active = false; c.mesh.visible = false; }
  });

  // Periodic ambient bubble
  if (WORLD.t > WORLD.nextBubble && WORLD.t > WORLD.bubble.until) {
    WORLD.nextBubble = WORLD.t + visualRnd(6.5, 11);
    sayBubble(visualPick(bubblePool()), 'avatar');
  }
}

/* ---- Projected Crisp HTML Pill Labels (#worldLabels, never blocks clicks) ---- */
var _projVec = null;
function projectToScreen(wx, wy, wz, camera, cssW, cssH) {
  if (!_projVec) _projVec = new THREE.Vector3();
  _projVec.set(wx, wy, wz).project(camera);
  return {
    x: (_projVec.x * 0.5 + 0.5) * cssW,
    y: (-_projVec.y * 0.5 + 0.5) * cssH,
    inView: _projVec.z <= 1 && _projVec.x >= -1.05 && _projVec.x <= 1.05 && _projVec.y >= -1.05 && _projVec.y <= 1.05
  };
}

/* Deterministic short seated-meeting dialogue sequence per active room (ZERO RNG) */
function roomDialogueQueue(sectorId) {
  var hasAlert = S && alertCountForSector(sectorId) > 0;
  var map = {
    ceo: [
      { who: 'staff0', txt: hasAlert ? 'أ. طارق: المجلس ينتظر قرارك' : 'أ. طارق: الأرقام تحت المراجعة' },
      { who: 'staff1', txt: 'السكرتارية: الأجندة مرتبة' },
      { who: 'ceo', txt: S.cash < payroll() ? 'نؤمّن السيولة أولًا' : 'نحافظ على الانضباط' }
    ],
    fin: [
      { who: 'staff0', txt: S.cash < 0 ? 'أ. شريف: الكاش بالسالب!' : 'أ. شريف: راقب السيولة الثابتة' },
      { who: 'staff1', txt: 'الحسابات: مستخلص قيد التحصيل' },
      { who: 'ceo', txt: 'الربح على الورق غير الكاش' }
    ],
    projects: [
      { who: 'staff0', txt: S.materialsLevel < 35 ? 'م. سارة: الخامات ناقصة!' : 'م. سارة: الجدول تحت السيطرة' },
      { who: 'staff1', txt: 'العمليات: الطاقة تحتاج توازنًا' },
      { who: 'ceo', txt: 'التسليم والجودة معًا' }
    ],
    hr: [
      { who: 'staff0', txt: S.morale < 45 ? 'أ. نادية: إرهاق الفريق عالٍ' : 'أ. نادية: الفريق متماسك اليوم' },
      { who: 'staff1', txt: 'كريم: محتاج وضوح وتقدير' },
      { who: 'ceo', txt: 'الناس أساس الاستمرارية' }
    ],
    sales: [
      { who: 'staff0', txt: 'أ. هاني: عميل جديد يطلب عرضًا' },
      { who: 'staff1', txt: 'العميل: السعر والدفع شرطنا' },
      { who: 'ceo', txt: 'نمو بهامش يحفظ السيولة' }
    ],
    warehouse: [
      { who: 'staff0', txt: S.materialsLevel < 35 ? 'عم صلاح: الساحة شبه فارغة' : 'عم صلاح: المخزون كافٍ حاليًا' },
      { who: 'staff1', txt: 'المورد: نلتزم مع من يلتزم' },
      { who: 'ceo', txt: 'طلبية بدري أرخص من الطوارئ' }
    ]
  };
  return map[sectorId] || map.ceo;
}

function updateWorldLabels(T, cssW, cssH, mode) {
  var box = document.getElementById('worldLabels');
  if (!box || !S) return;
  var html = [];
  /* Single active label rule: AT MOST ONE .wlabel pill at any time.
     Non-active alerted landmarks display only a tiny compact .walert-dot. */
  function addSingleLabel(wx, wy, wz, text, cls, alerts) {
    var p = projectToScreen(wx, wy, wz, T.camera, cssW, cssH);
    if (!p.inView) return;
    var boxRect = box.getBoundingClientRect();
    var lx = clamp(p.x, 58, cssW - 58), ly = clamp(p.y, 28, cssH - 40);
    var camEl = document.querySelector('#game .cam-controls');
    if (camEl && camEl.offsetParent !== null) {
      var cr = camEl.getBoundingClientRect();
      var cLeft = cr.left - boxRect.left - 8;
      var cRight = cr.right - boxRect.left + 8;
      var cTop = cr.top - boxRect.top - 8;
      var cBottom = cr.bottom - boxRect.top + 8;
      if (lx + 54 > cLeft && lx - 54 < cRight && ly + 16 > cTop && ly - 16 < cBottom) {
        if (cr.left - boxRect.left < cssW * 0.5) lx = clamp(cRight + 56, 58, cssW - 58);
        else lx = clamp(cLeft - 56, 58, cssW - 58);
      }
    }
    html.push('<span class="wlabel ' + (cls || '') + '" style="left:' + lx.toFixed(1) + 'px;top:' + ly.toFixed(1) + 'px">'
      + esc(text) + (alerts ? '<span class="walert">!' + alerts + '</span>' : '') + '</span>');
  }
  function addAlertDot(wx, wy, wz, alerts) {
    if (!alerts) return;
    var p = projectToScreen(wx, wy, wz, T.camera, cssW, cssH);
    if (!p.inView) return;
    html.push('<span class="walert-dot" style="left:' + clamp(p.x, 18, cssW - 18).toFixed(1) + 'px;top:' + clamp(p.y, 18, cssH - 18).toFixed(1) + 'px">!' + alerts + '</span>');
  }
  function addBubbleAt(obj, wy, text) {
    if (!obj || !text) return;
    var wp = new THREE.Vector3();
    obj.getWorldPosition(wp);
    var bp = projectToScreen(wp.x, wp.y + wy, wp.z, T.camera, cssW, cssH);
    if (!bp.inView) return;
    var boxRect = box.getBoundingClientRect();
    var bw = Math.min(200, Math.round(cssW * 0.54));
    var halfW = Math.ceil(bw / 2);
    var bh = 36;
    var panelEl = document.getElementById('worldPanel');
    var maxBottom = cssH - 48;
    if (panelEl && panelEl.offsetParent !== null) {
      var pr = panelEl.getBoundingClientRect();
      if (pr.top > boxRect.top + 64) maxBottom = Math.min(maxBottom, Math.round(pr.top - boxRect.top - 10));
    }
    var bx = clamp(bp.x, halfW + 8, Math.max(halfW + 8, cssW - halfW - 8));
    var by = clamp(bp.y, bh + 12, Math.max(bh + 12, maxBottom));
    var camEl = document.querySelector('#game .cam-controls');
    if (camEl && camEl.offsetParent !== null) {
      var cr = camEl.getBoundingClientRect();
      var cLeft = cr.left - boxRect.left - 8;
      var cRight = cr.right - boxRect.left + 8;
      var cTop = cr.top - boxRect.top - 8;
      var cBottom = cr.bottom - boxRect.top + 8;
      var bLeft = bx - halfW, bRight = bx + halfW, bTop = by - bh, bBottom = by;
      var hitX = bRight > cLeft && bLeft < cRight;
      var hitY = bBottom > cTop && bTop < cBottom;
      if (hitX && hitY) {
        if (cr.left - boxRect.left < cssW * 0.5) {
          bx = clamp(cRight + halfW + 4, halfW + 8, Math.max(halfW + 8, cssW - halfW - 8));
        } else {
          bx = clamp(cLeft - halfW - 4, halfW + 8, Math.max(halfW + 8, cssW - halfW - 8));
        }
        bLeft = bx - halfW; bRight = bx + halfW;
        if (bRight > cLeft && bLeft < cRight && bBottom > cTop && bTop < cBottom) {
          if (cBottom + bh + 6 <= maxBottom) by = cBottom + bh + 6;
        }
      }
    }
    html.push('<div class="wbubble" style="left:' + bx.toFixed(1) + 'px;top:' + by.toFixed(1) + 'px">' + esc(text) + '</div>');
  }

  var refs = T.refs;
  if (mode === 'city') {
    var cp = cityViewProps();
    var targetLmId = WORLD.city.hovered || S.life.location || 'company';
    CITY_LANDMARKS.forEach(function (lm) {
      var wy = lm.id === 'company' ? 5.95 : lm.id === 'home' ? 2.95 : 3.35;
      var cx = gxToW(lm.gx + lm.w * 0.5), cz = gxToW(lm.gy + lm.d * 0.5);
      if (lm.id === targetLmId) {
        var txt = lm.label + (lm.id === 'site1' ? ' · ' + Math.round(cp.siteProgress[0]) + '%' : lm.id === 'site2' ? ' · ' + Math.round(cp.siteProgress[1]) + '%' : '');
        addSingleLabel(cx, wy, cz, txt, 'active', cp.landmarkAlerts[lm.id]);
      } else {
        addAlertDot(cx, wy - 0.5, cz, cp.landmarkAlerts[lm.id]);
      }
    });
    if (WORLD.bubble.text && WORLD.t < WORLD.bubble.until && refs.cityCeo) {
      addBubbleAt(refs.cityCeo, 2.0, WORLD.bubble.text);
    }
  } else if (mode === 'office') {
    var op = officeInteriorProps();
    var targetSecId = WORLD.officeInterior.hovered || op.sector || 'ceo';
    COMPANY_SECTORS.forEach(function (sec) {
      var rc = officeRoomCenter(sec.id);
      if (sec.id === targetSecId) {
        addSingleLabel(rc.x, 2.35, rc.z + (rc.z < 0 ? -1.45 : 1.45), sec.short, 'active', op.alerts[sec.id] || 0);
      } else {
        addAlertDot(rc.x, 1.9, rc.z, op.alerts[sec.id] || 0);
      }
    });
    var q = roomDialogueQueue(op.sector || 'ceo');
    var totalDur = 0, slot = 0, curSec = 0;
    var durs = q.map(function (m) { return bubbleDurationMs(m.txt) / 1000; });
    for (var qi = 0; qi < durs.length; qi++) totalDur += durs[qi];
    var modT = totalDur > 0 ? (WORLD.t % totalDur) : 0;
    for (var qj = 0; qj < durs.length; qj++) {
      if (modT < curSec + durs[qj]) { slot = qj; break; }
      curSec += durs[qj];
    }
    var activeMsg = q[slot];
    var spkArr = refs.officeStaffBySector && refs.officeStaffBySector[op.sector || 'ceo'];
    var spkObj = activeMsg.who === 'ceo' ? refs.officeCeo : (spkArr ? spkArr[activeMsg.who === 'staff0' ? 0 : 1] : refs.officeCeo);
    if (WORLD.bubble.text && WORLD.t < WORLD.bubble.until && refs.officeCeo) {
      addBubbleAt(refs.officeCeo, 2.15, WORLD.bubble.text);
    } else if (activeMsg && spkObj) {
      addBubbleAt(spkObj, 1.95, activeMsg.txt);
    }
  } else if (mode === 'home') {
    var homeHot = WORLD.homeInterior.hovered || (S.life.phase === 'night' ? 'bed' : 'wife');
    var homeMap = {
      wife: [-2.6, 2.0, 1.8, 'زوجتك'],
      kids: [-0.95, 1.55, 2.05, 'الأطفال'],
      desk: [2.8, 1.6, -2.6, 'المكتب'],
      bed: [3.2, 1.4, 1.6, 'السرير'],
      door: [-4.8, 2.5, 2.4, 'للمدينة']
    };
    var hm = homeMap[homeHot] || homeMap.wife;
    addSingleLabel(hm[0], hm[1], hm[2], hm[3], 'active', 0);
    var homeTurn = Math.floor(WORLD.t / 3.6) % 2;
    var homeText = WORLD.bubble.text && WORLD.t < WORLD.bubble.until
      ? WORLD.bubble.text
      : (S.life.phase === 'night' ? 'وقت الراحة… وبكره يوم جديد' : (homeTurn === 0 ? 'زوجتك: ما تتأخرش على العشاء' : 'البيت محطة شحنك الحقيقية'));
    addBubbleAt(homeTurn === 0 && refs.homeChars ? refs.homeChars[0] : refs.homeCeo, 1.95, homeText);
  } else if (mode === 'site') {
    var sp = siteInteriorProps();
    addSingleLabel(-2.3, 3.7, -1.2, sp.siteName.split('—')[0].trim() + ' · ' + Math.round(sp.progress) + '%', 'active', 0);
    var siteTurn = Math.floor(WORLD.t / 3.4) % 2;
    var siteTxt = WORLD.bubble.text && WORLD.t < WORLD.bubble.until
      ? WORLD.bubble.text
      : (siteTurn === 0 ? 'المهندس: خامات ' + Math.round(sp.materials) + '%' : 'حضورك بيشد الموقع');
    addBubbleAt(siteTurn === 0 ? refs.siteEng : refs.siteCeo, 2.05, siteTxt);
  }

  box.innerHTML = html.join('');
}

function drawWorld() {
  if (!S) return;
  if (!WORLD.three) {
    WORLD.three = buildThreeWorld();
    if (!WORLD.three) return; // graceful no-WebGL skip (keeps UI 100% playable)
  }
  var canvas = document.getElementById('world');
  var cssW = canvas.clientWidth, cssH = canvas.clientHeight;
  if (!cssW || !cssH) return;

  var T = WORLD.three, refs = T.refs;
  CAM_STATE.lastCssW = cssW;
  CAM_STATE.lastCssH = cssH;
  var pr = Math.min(1.5, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(cssW * pr) || canvas.height !== Math.round(cssH * pr)) {
    T.renderer.setSize(cssW, cssH, false);
  }

  // Active mode
  var view = S.life.view || 'city';
  var mode = view === 'home' ? 'home' : (view === 'company' || view === 'office') ? 'office' : (view === 'site' || view === 'site1' || view === 'site2') ? 'site' : 'city';
  T.groups.city.visible = (mode === 'city');
  T.groups.office.visible = (mode === 'office');
  T.groups.home.visible = (mode === 'home');
  T.groups.site.visible = (mode === 'site');

  // Unmistakable Time-of-Day Sky Gradient + Lighting Atmosphere
  var h = S.life.hour || 10;
  var isNight = h >= 19.5 || h < 6;
  var isSunset = h >= 16.5 && h < 19.5;
  var isMorning = h >= 6 && h < 11;
  var band = isNight ? 'night' : isSunset ? 'sunset' : isMorning ? 'morning' : 'midday';
  if (T.skyTextures && T.scene.background !== T.skyTextures[band]) {
    T.scene.background = T.skyTextures[band];
  }
  if (isNight) {
    T.renderer.toneMappingExposure = 1.05;
    T.hemi.color.setHex(0x88a4d6); T.hemi.groundColor.setHex(0x363a4f); T.hemi.intensity = 0.85;
    T.sun.color.setHex(0xa8c6f7); T.sun.intensity = 0.95; T.sun.position.set(-10, 15, 12);
    T.fill.color.setHex(0xffbe68); T.fill.intensity = 0.42;
  } else if (isSunset) {
    T.renderer.toneMappingExposure = 1.16;
    T.hemi.color.setHex(0xffc288); T.hemi.groundColor.setHex(0x6e4234); T.hemi.intensity = 1.18;
    T.sun.color.setHex(0xff8c3a); T.sun.intensity = 2.4; T.sun.position.set(18, 9, -8);
    T.fill.color.setHex(0xc482a8); T.fill.intensity = 0.55;
  } else if (isMorning) {
    T.renderer.toneMappingExposure = 1.18;
    T.hemi.color.setHex(0xfff6e5); T.hemi.groundColor.setHex(0x9c8266); T.hemi.intensity = 1.38;
    T.sun.color.setHex(0xffe8b8); T.sun.intensity = 2.3; T.sun.position.set(-15, 16, 12);
    T.fill.color.setHex(0xffe2be); T.fill.intensity = 0.5;
  } else {
    T.renderer.toneMappingExposure = 1.2;
    T.hemi.color.setHex(0xf4faff); T.hemi.groundColor.setHex(0xa08e74); T.hemi.intensity = 1.42;
    T.sun.color.setHex(0xfff8ea); T.sun.intensity = 2.45; T.sun.position.set(12, 24, 10);
    T.fill.color.setHex(0xd4e8ff); T.fill.intensity = 0.52;
  }

  // Emissive lights & warm cozy night glow
  refs.lampBulbs.forEach(function (m) { m.emissiveIntensity = isNight ? 2.2 : isSunset ? 1.4 : 0.14; });
  refs.hqWindows.forEach(function (m) { m.emissiveIntensity = isNight ? 1.4 : isSunset ? 0.78 : 0.12; });
  refs.villaWindows.forEach(function (m) { m.emissiveIntensity = isNight ? 1.6 : isSunset ? 0.9 : 0.14; });
  if (refs.officeGlowMats) refs.officeGlowMats.forEach(function (m) { m.emissiveIntensity = isNight ? 1.2 : isSunset ? 0.75 : 0.45; });
  if (refs.officeNightLight) refs.officeNightLight.intensity = isNight ? 3.2 : isSunset ? 1.8 : 0.45;
  if (refs.homeWinMat) refs.homeWinMat.emissiveIntensity = isNight ? 0.18 : isSunset ? 0.75 : 0.85;
  if (refs.homeLamp) refs.homeLamp.intensity = isNight ? 5.2 : isSunset ? 3.2 : 1.0;

  // Dynamic gameplay state visuals
  var cp = cityViewProps();
  if (refs.homeExpansion) refs.homeExpansion.visible = cp.personalAssets.homeTier > 1;
  if (refs.personalCar) refs.personalCar.visible = cp.personalAssets.carTier > 0;
  if (refs.cityFamily) refs.cityFamily.visible = cp.phase !== 'work';
  var liqCol = cp.liquidityLevel === 'critical' ? 0xf87171 : cp.liquidityLevel === 'red' ? 0xef4444 : cp.liquidityLevel === 'yellow' ? 0xf59e0b : 0x4ade80;
  if (refs.hqBeaconMat) { refs.hqBeaconMat.color.setHex(liqCol); refs.hqBeaconMat.emissive.setHex(liqCol); }

  if (refs.homeRing) refs.homeRing.visible = (S.life.location === 'home' || WORLD.city.hovered === 'home');
  if (refs.companyRing) refs.companyRing.visible = (S.life.location === 'company' || WORLD.city.hovered === 'company');
  refs.citySites.forEach(function (cs, idx) {
    updateBuildingVisual(cs.bldg, cp.siteProgress[idx], isNight);
    updatePalletsVisual(cs.pallets, idx === 0 ? cp.siteMaterialsStock : 55);
    cs.ring.visible = (S.life.location === cs.id || WORLD.city.hovered === cs.id);
  });

  if (mode === 'office') {
    var activeSec = S.life.sector || 'ceo';
    Object.keys(refs.officeRings).forEach(function (sid) {
      refs.officeRings[sid].opacity = sid === activeSec ? 1.0 : WORLD.officeInterior.hovered === sid ? 0.7 : 0.0;
    });
    if (refs.officePallets) updatePalletsVisual(refs.officePallets, S.materialsLevel);
    if (refs.officeCeo && S.look && refs.officeCeo.userData.shirtMat) refs.officeCeo.userData.shirtMat.color.set(S.look.jacket);
  }
  if (mode === 'site') {
    var sp = siteInteriorProps();
    updateBuildingVisual(refs.siteBldg, sp.progress, isNight);
    updatePalletsVisual(refs.sitePallets, sp.materials);
  }

  // Fit Orthographic Isometric Camera cleanly per scene with adaptive upward framing
  var baseSize = mode === 'city' ? 14.8 : mode === 'office' ? 14.2 : mode === 'site' ? 12.6 : 10.6;
  var aspect = cssW / cssH;
  var frustum = baseSize / Math.max(0.5, CAM_STATE.zoom);
  if (aspect < 1.15) frustum = frustum * (1.28 / Math.max(0.55, aspect));
  var offY = CAM_STATE.offsetY || 0;
  T.camera.left = -frustum * aspect * 0.5;
  T.camera.right = frustum * aspect * 0.5;
  T.camera.top = frustum * (0.5 - offY);
  T.camera.bottom = frustum * (-0.5 - offY);
  T.camera.updateProjectionMatrix();

  var dist = 28;
  var lookY = mode === 'city' ? 1.35 : mode === 'site' ? 1.45 : 0.65;
  var lx = CAM_STATE.lookX || 0;
  var lz = CAM_STATE.lookZ || 0;
  T.camera.position.set(
    lx + Math.cos(CAM_STATE.yaw) * dist,
    Math.sin(CAM_STATE.pitch) * dist + lookY,
    lz + Math.sin(CAM_STATE.yaw) * dist
  );
  T.camera.lookAt(lx, lookY, lz);

  T.renderer.render(T.scene, T.camera);
  updateWorldLabels(T, cssW, cssH, mode);
}

/* ---- SceneRouter (1 RAF loop, clean transitions) ---- */
var SceneRouter = {
  current: null, rafId: null, transitions: 0, propsVersion: 0,
  routeForPhase: function (phase) { return phase === 'work' ? 'company' : 'home'; },
  aliases: { office: 'company', site: 'site1' },
  normalize: function (scene) { return this.aliases[scene] || scene; },
  navigateTo: function (scene) {
    var target = this.normalize(scene);
    if (!SCENE_REGISTRY[target] || !S) return false;
    setView(target);
    return true;
  },
  destroy: function (scene) {
    var views = {
      city: WORLD.city, home: WORLD.homeInterior, company: WORLD.officeInterior,
      office: WORLD.officeInterior, site: WORLD.siteInterior, site1: WORLD.siteInterior, site2: WORLD.siteInterior
    };
    var v = views[scene];
    if (v) { v.hovered = null; if (v.hotspots) v.hotspots = {}; if (v.screenPlaces) v.screenPlaces = {}; }
  },
  enter: function (scene) {
    scene = this.normalize(scene);
    if (this.current === scene) return;
    if (this.current) this.destroy(this.current);
    this.current = scene; this.transitions++;
    CAM_STATE.manualOverride = false;
    CAM_STATE.lastAutoKey = '';
    setCameraMode(scene === 'city' ? 'OVERVIEW' : 'FOLLOW', { manual: false, silent: true });
    if (typeof window !== 'undefined') {
      if (!window.__pacingLog) window.__pacingLog = [];
      window.__pacingLog.push({ type: 'transition', scene: scene, at: Date.now(), durMs: 520 });
      var ww = document.getElementById('worldWrap');
      if (ww) {
        ww.classList.remove('scene-transitioning');
        void ww.offsetWidth;
        ww.classList.add('scene-transitioning');
      }
    }
  },
  sync: function () { this.propsVersion++; },
  startLoop: function () {
    if (this.rafId != null) return;
    this.rafId = requestAnimationFrame(worldLoop);
  }
};

var SCENE_REGISTRY = {
  city: { view: function () { return WORLD.city; }, props: cityViewProps },
  home: { view: function () { return WORLD.homeInterior; }, props: homeInteriorProps, onHotspot: onHomeHotspot },
  office: { view: function () { return WORLD.officeInterior; }, props: officeInteriorProps, onHotspot: onOfficeHotspot },
  company: { view: function () { return WORLD.officeInterior; }, props: officeInteriorProps, onHotspot: onOfficeHotspot },
  site: { view: function () { return WORLD.siteInterior; }, props: siteInteriorProps, onHotspot: onSiteHotspot },
  site1: { view: function () { return WORLD.siteInterior; }, props: siteInteriorProps, onHotspot: onSiteHotspot },
  site2: { view: function () { return WORLD.siteInterior; }, props: siteInteriorProps, onHotspot: onSiteHotspot }
};

function worldLoop(ts) {
  SceneRouter.rafId = requestAnimationFrame(worldLoop);
  if (document.hidden || !S || document.getElementById('game').style.display === 'none') { WORLD.last = ts; return; }
  var wp = document.getElementById('worldPanel');
  var isDecisionOpen = wp && wp.getAttribute('data-sheet-state') === 'decision';
  if (isDecisionOpen && (ts - CAM_STATE.lastRenderTs) < 33) return;
  var rawDt = (ts - (WORLD.last || ts)) / 1000;
  var dt = Math.min(0.05, Math.max(0.001, rawDt));
  WORLD.last = ts;
  CAM_STATE.lastRenderTs = ts;
  // Rolling FPS guard for weak mobile GPUs (auto-disables shadow maps below 28 FPS for 2s)
  if (!isDecisionOpen && WORLD.three && WORLD.three.renderer && !CAM_STATE.shadowsAutoDisabled && rawDt > 0 && rawDt < 0.25) {
    CAM_STATE.perfFrames++;
    CAM_STATE.perfElapsed += rawDt;
    if (CAM_STATE.perfElapsed >= 1.0) {
      var fps = CAM_STATE.perfFrames / CAM_STATE.perfElapsed;
      if (fps < 28) CAM_STATE.perfLowElapsed += CAM_STATE.perfElapsed;
      else CAM_STATE.perfLowElapsed = 0;
      CAM_STATE.perfFrames = 0;
      CAM_STATE.perfElapsed = 0;
      if (CAM_STATE.perfLowElapsed >= 2.0) {
        CAM_STATE.shadowsAutoDisabled = true;
        WORLD.three.renderer.shadowMap.enabled = false;
      }
    }
  }
  updateWorld(dt);
  drawWorld();
}

/* ---- Interactive 3D Pointer Orbit / Pinch Zoom / Raycast Picking ---- */
function raycastWorld(clientX, clientY) {
  if (!WORLD.three || !S) return null;
  var canvas = document.getElementById('world');
  var rect = canvas.getBoundingClientRect();
  var T = WORLD.three;
  T.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  T.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  T.raycaster.setFromCamera(T.pointer, T.camera);
  var view = S.life.view || 'city';
  var grp = view === 'home' ? T.groups.home : (view === 'company' || view === 'office') ? T.groups.office : (view === 'site' || view === 'site1' || view === 'site2') ? T.groups.site : T.groups.city;
  var hits = T.raycaster.intersectObjects(grp.children, true);
  for (var i = 0; i < hits.length; i++) {
    if (hits[i].object && hits[i].object.userData && hits[i].object.userData.hitId) {
      return hits[i].object.userData;
    }
  }
  return null;
}

(function wireCanvas3DControls() {
  var canvas = document.getElementById('world');
  if (!canvas) return;
  canvas.addEventListener('pointerdown', function (e) {
    CAM_STATE.activePointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(CAM_STATE.activePointers);
    if (ids.length === 1) {
      CAM_STATE.dragging = true; CAM_STATE.moved = 0;
      CAM_STATE.lastX = e.clientX; CAM_STATE.lastY = e.clientY;
    } else if (ids.length === 2) {
      var a = CAM_STATE.activePointers[ids[0]], b = CAM_STATE.activePointers[ids[1]];
      CAM_STATE.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      CAM_STATE.dragging = false;
    }
  });
  canvas.addEventListener('pointermove', function (e) {
    if (CAM_STATE.activePointers[e.pointerId]) {
      CAM_STATE.activePointers[e.pointerId].x = e.clientX;
      CAM_STATE.activePointers[e.pointerId].y = e.clientY;
    }
    var ids = Object.keys(CAM_STATE.activePointers);
    if (ids.length === 2) {
      var a = CAM_STATE.activePointers[ids[0]], b = CAM_STATE.activePointers[ids[1]];
      var nd = Math.hypot(a.x - b.x, a.y - b.y);
      if (CAM_STATE.pinchDist > 10) {
        CAM_STATE.manualOverride = true;
        CAM_STATE.targetZoom = clamp(CAM_STATE.targetZoom * (nd / CAM_STATE.pinchDist), 0.75, 2.2);
      }
      CAM_STATE.pinchDist = nd;
      return;
    }
    if (CAM_STATE.dragging) {
      var dx = e.clientX - CAM_STATE.lastX, dy = e.clientY - CAM_STATE.lastY;
      CAM_STATE.moved += Math.hypot(dx, dy);
      CAM_STATE.lastX = e.clientX; CAM_STATE.lastY = e.clientY;
      CAM_STATE.manualOverride = true;
      CAM_STATE.targetYaw = clamp(CAM_STATE.targetYaw + dx * 0.006, Math.PI * 0.05, Math.PI * 0.48);
      return;
    }
    var hit = raycastWorld(e.clientX, e.clientY);
    if (S && S.life.view === 'city') WORLD.city.hovered = hit ? hit.hitId : null;
    else if (S && (S.life.view === 'company' || S.life.view === 'office')) WORLD.officeInterior.hovered = hit ? hit.hitId : null;
    this.style.cursor = hit ? 'pointer' : 'grab';
  });
  function endPointer(e) {
    delete CAM_STATE.activePointers[e.pointerId];
    if (Object.keys(CAM_STATE.activePointers).length < 2) CAM_STATE.pinchDist = 0;
    if (CAM_STATE.dragging && CAM_STATE.moved < 8) {
      var hit = raycastWorld(e.clientX, e.clientY);
      if (hit && S) {
        if (hit.hitKind === 'city') onSelectLandmark(hit.hitId);
        else if (hit.hitKind === 'office') onOfficeHotspot(hit.hitId);
        else if (hit.hitKind === 'home') onHomeHotspot(hit.hitId);
        else if (hit.hitKind === 'site') onSiteHotspot(hit.hitId);
      } else if (S && CAM_STATE.mode !== 'OVERVIEW') {
        setCameraMode('OVERVIEW', { manual: true });
      }
    }
    CAM_STATE.dragging = false;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', function () { CAM_STATE.dragging = false; CAM_STATE.activePointers = {}; });
  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    var factor = e.deltaY > 0 ? 0.92 : 1.08;
    CAM_STATE.manualOverride = true;
    CAM_STATE.targetZoom = clamp(CAM_STATE.targetZoom * factor, 0.75, 2.2);
  }, { passive: false });

  var zin = document.getElementById('camZoomIn');
  var zout = document.getElementById('camZoomOut');
  var zrst = document.getElementById('camReset');
  if (zin) zin.addEventListener('click', function () { CAM_STATE.manualOverride = true; CAM_STATE.targetZoom = clamp(CAM_STATE.targetZoom * 1.18, 0.75, 2.2); });
  if (zout) zout.addEventListener('click', function () { CAM_STATE.manualOverride = true; CAM_STATE.targetZoom = clamp(CAM_STATE.targetZoom * 0.85, 0.75, 2.2); });
  if (zrst) zrst.addEventListener('click', function () { setCameraMode('OVERVIEW', { manual: true }); });
})();

/* ---- Personal Wallet & City Back Button Wiring (preserved verbatim) ---- */
document.getElementById('personalWallet').addEventListener('click', function (e) {
  var btn = e.target.closest('[data-personal]');
  if (!btn || btn.disabled || !S) return;
  var act = btn.getAttribute('data-personal'), P = S.personal;
  if (act === 'save') { P.personalCash -= 20000; P.personalSavings += 20000; renderAll(); persistSave(true); }
  else if (act === 'unsave') { P.personalSavings -= 20000; P.personalCash += 20000; renderAll(); persistSave(true); }
  else if (act === 'event-car') openGoalEvent('car');
  else if (act === 'event-house') openGoalEvent('house');
  else if (act === 'buy-car-cash') buyPersonalGoal('car', false);
  else if (act === 'buy-car-loan') buyPersonalGoal('car', true);
  else if (act === 'buy-house-cash') buyPersonalGoal('house', false);
  else if (act === 'buy-house-loan') buyPersonalGoal('house', true);
  else if (act === 'owner-inject') {
    var cap = (typeof activePersona === 'function' && activePersona().startMods) ? (activePersona().startMods.ownerInjectCap || 60000) : 60000;
    var amt1 = Math.min(25000, cap);
    var amt2 = Math.min(Math.max(50000, Math.round(cap * 0.5)), cap);
    showModal('<h2>ضخ تمويل مالك موثق (قرض مساهم)</h2>'
      + '<p class="sub">يُسجَّل كمعاملة تمويل مساهم منفصلة تمامًا — <b>لا يُحتسب إيرادًا تشغيليًا</b>. سقف شخصيتك (' + esc(typeof activePersona === 'function' ? activePersona().name : '') + '): ' + fmtK(cap) + '.</p>'
      + '<div class="focus-grid">'
      + '<button class="focus-btn" data-inject="' + amt1 + '"' + (P.personalCash < amt1 ? ' disabled' : '') + '><b>ضخ ' + fmtK(amt1) + '</b><span>من محفظتك الشخصية إلى خزينة الشركة (موثق)</span></button>'
      + (amt2 > amt1 ? '<button class="focus-btn" data-inject="' + amt2 + '"' + (P.personalCash < amt2 ? ' disabled' : '') + '><b>ضخ ' + fmtK(amt2) + '</b><span>قرض مساهم منفصل بلا خلط ذمم</span></button>' : '')
      + '<button class="focus-btn" id="dividendCancel"><b>إلغاء</b><span>أبقِ المال الشخصي منفصلًا الآن</span></button>'
      + '</div>');
    pauseForModal();
    var ibs = document.querySelectorAll('[data-inject]');
    for (var ii = 0; ii < ibs.length; ii++) ibs[ii].addEventListener('click', function () {
      var val = parseInt(this.getAttribute('data-inject'), 10);
      if (typeof recordOwnerCapitalInjection === 'function') {
        recordOwnerCapitalInjection(val, 'ضخ تمويل مالك موثق من محفظة ' + (typeof activePersona === 'function' ? activePersona().name : 'المالك'));
      }
      hideModal();
      if (modalPausedSpeed != null) { setSpeed(modalPausedSpeed); modalPausedSpeed = null; }
      renderAll(); persistSave(true);
    });
    var icb = document.getElementById('dividendCancel');
    if (icb) icb.addEventListener('click', function () {
      hideModal(); if (modalPausedSpeed != null) { setSpeed(modalPausedSpeed); modalPausedSpeed = null; }
    });
  }
  else if (act === 'dividend') {
    var liq = liquiditySnapshot();
    showModal('<h2>توزيع أرباح رسمي بموافقة مجلس الإدارة</h2>'
      + '<p class="sub">المسار النظيف لتوزيع أرباح: متاح فقط عند <b>سيولة آمنة</b> (حاليًا ' + liqLevelAr(liq.level) + ') وثقة مجلس 58% فأكثر (حاليًا ' + Math.round(S.trust) + '%)، مرة كل ربع سنة، وبضريبة 10%. لا التزام رد ولا خلط ذمم.</p>'
      + '<div class="focus-grid">'
      + '<button class="focus-btn" data-dividend="100000"><b>توزيع 100 ألف</b><span>يوصلك 90 ألف شخصيًا بعد الضريبة</span></button>'
      + '<button class="focus-btn" data-dividend="250000"><b>توزيع 250 ألف</b><span>يوصلك 225 ألف شخصيًا بعد الضريبة</span></button>'
      + '<button class="focus-btn" id="dividendCancel"><b>إلغاء</b><span>سيب الأرباح في الشركة وقوّي السيولة</span></button>'
      + '</div>');
    pauseForModal();
    var vbs = document.querySelectorAll('[data-dividend]');
    for (var vi = 0; vi < vbs.length; vi++) vbs[vi].addEventListener('click', function () {
      officialDividend(parseInt(this.getAttribute('data-dividend'), 10));
      if (modalPausedSpeed != null) { setSpeed(modalPausedSpeed); modalPausedSpeed = null; }
    });
    document.getElementById('dividendCancel').addEventListener('click', function () {
      hideModal(); if (modalPausedSpeed != null) { setSpeed(modalPausedSpeed); modalPausedSpeed = null; }
    });
  } else if (act === 'drawing') {
    showModal('<h2>خلط ذمم: سحب مباشر من رأس مال الشركة؟</h2>'
      + '<p class="sub">ده مش مرتبك. السحب يخرج من كاش الشركة فورًا، يوصلك 92% بعد خصم 8%، وتلتزم ترد 70% للشركة بعد 60 يوم، مع ضريبة/رسوم حوكمة 5% بعد 30 يوم وخصم ثقة مجلس وسمعة وفصل ذمة. البديل المنضبط: مرتبك ' + fmtK(P.monthlySalary) + ' ومدخراتك الشخصية ' + fmtK(personalTotal()) + '.</p>'
      + '<div class="focus-grid">'
      + '<button class="focus-btn" data-drawing="50000"><b>سحب 50 ألف</b><span>يوصلك 46 ألف · رد 35 ألف بعد 60 يوم · ثقة مجلس −3</span></button>'
      + '<button class="focus-btn" data-drawing="150000"><b>سحب 150 ألف</b><span>يوصلك 138 ألف · رد 105 آلاف بعد 60 يوم · ثقة مجلس −6</span></button>'
      + '<button class="focus-btn" data-drawing="300000"><b>سحب 300 ألف</b><span>يوصلك 276 ألف · رد 210 آلاف بعد 60 يوم · ثقة مجلس −10 وسمعة −5</span></button>'
      + '<button class="focus-btn" id="drawingCancel"><b>التزم بفصل الذمة</b><span>لا سحب. مرتب ومدخرات وقرض شخصي فقط، وحوكمة أقوى كل شهر.</span></button>'
      + '</div>');
    pauseForModal();
    var dbs = document.querySelectorAll('[data-drawing]');
    for (var i = 0; i < dbs.length; i++) dbs[i].addEventListener('click', function () {
      ownerDrawing(parseInt(this.getAttribute('data-drawing'), 10));
      if (modalPausedSpeed != null) { setSpeed(modalPausedSpeed); modalPausedSpeed = null; }
    });
    document.getElementById('drawingCancel').addEventListener('click', function () {
      hideModal(); bumpAxis('ethics', 2);
      addLog('<b>فصل ذمة:</b> رفضت سحب مالك والتزمت بمرتبك ومدخراتك الشخصية. الحوكمة بتتبني في لحظات الإغراء.', 'good');
      if (modalPausedSpeed != null) { setSpeed(modalPausedSpeed); modalPausedSpeed = null; }
      renderAll();
    });
  }
});
document.getElementById('cityBackBtn').addEventListener('click', function () {
  if (!S) return;
  setView('city');
  worldInfoHtml = '<b>مدينة الشركة.</b> اضغط على الفيلا أو برج الشركة أو موقع مقاولات عشان تدخل المشهد الحي جواه.';
  renderLife();
});
