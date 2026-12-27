/* ============================ MODAL / TOAST / SPEED / NATIVE ============================ */
var modalPausedSpeed = null;
var modalOpen = false;
var CANCELABLE_IDS = ['dividendCancel','drawingCancel','goalEventCancel','valveCancel','clearSaveNo','modalOk','privacyClose'];

function findCancelBtn(){
  for(var i=0;i<CANCELABLE_IDS.length;i++){
    var b=document.getElementById(CANCELABLE_IDS[i]);
    if(b) return b;
  }
  return null;
}

function showModal(html){
  var dlg = document.getElementById('modalBox');
  var settingsDlg = document.getElementById('settingsDialog');
  if(settingsDlg && settingsDlg.open){ try{ settingsDlg.close(); }catch(e){} }
  modalOpen = true;
  dlg.innerHTML = html;
  if(!dlg.open){
    if(typeof dlg.showModal === 'function'){
      try{ dlg.showModal(); }catch(e){ dlg.setAttribute('open',''); }
    } else {
      dlg.setAttribute('open','');
    }
  }
  var ok = document.getElementById('modalOk');
  if(ok) ok.addEventListener('click', function(){
    hideModal();
    if(modalPausedSpeed!=null){ setSpeed(modalPausedSpeed); modalPausedSpeed=null; }
  });
}

function hideModal(){
  modalOpen = false;
  var dlg = document.getElementById('modalBox');
  if(dlg && dlg.open){
    try{ dlg.close(); dlg.returnValue = ''; }catch(e){ dlg.removeAttribute('open'); }
  } else if(dlg){
    dlg.removeAttribute('open');
  }
}

(function wireDialogGuards(){
  var dlg = document.getElementById('modalBox');
  if(!dlg) return;
  dlg.addEventListener('cancel', function(e){
    e.preventDefault();
    var btn = findCancelBtn();
    if(btn){
      btn.click();
      if(typeof SFX!=='undefined') SFX.click();
    } else {
      toast('هذا القرار أو جلسة المجلس إلزامي قبل متابعة المسيرة.');
    }
  });
})();

function pauseForModal(){
  if(speed!==0){ modalPausedSpeed=speed; setSpeed(0); }
}

var toastTimer=null;
function toast(msg){
  var t=document.getElementById('toast');
  if(!t) return;
  t.textContent=msg; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(function(){ t.classList.remove('show'); }, 3400);
}

var __autoDirectedKey = null;
function setSpeed(v){
  speed=v;
  var cycleBtn=document.getElementById('speedCycleBtn');
  if(cycleBtn){
    cycleBtn.setAttribute('data-speed', String(v));
    cycleBtn.classList.add('on');
    cycleBtn.textContent = v===0 ? '⏸' : (v===6||v===20) ? '3×' : '1×';
    cycleBtn.setAttribute('aria-label', v===0 ? '⏸ إيقاف مؤقت' : (v===6||v===20) ? '3× سرعة سريعة' : '1× سرعة عادية');
  }
  var btns=document.querySelectorAll('#settingsDialog .speeds button');
  for(var i=0;i<btns.length;i++) btns[i].classList.toggle('on', parseInt(btns[i].getAttribute('data-speed'),10)===v);
  if(timer){ clearInterval(timer); timer=null; }
  if(v>0 && S && !S.over){
    timer=setInterval(function(){
      if(!S || S.over || S.awaitingSeasonTransition || S.scenario || modalOpen) return;
      if(S.life.phase==='work'){
        var boardDue = (typeof isBoardReviewDue === 'function') && isBoardReviewDue();
        if(boardDue){
          var bKey = S.day + '|board';
          if(__autoDirectedKey !== bKey){
            __autoDirectedKey = bKey;
            if(!presentInSector('ceo')) { goSector('ceo', true); }
          }
          return; // wait without forcing speed=0
        }
        if(S.inbox && S.inbox.length){
          var sorted = S.inbox.slice().sort(function(a,b){ return eventPriority(b) - eventPriority(a); });
          var topKey = S.day + '|dec|' + sorted[0].id;
          if(__autoDirectedKey !== topKey){
            __autoDirectedKey = topKey;
            var targetSec = sectorOfDept(sorted[0].dept);
            if(!presentInSector(targetSec)){
              goSector(targetSec, true);
              return;
            }
          }
          return; // decision awaits player; speed stays enabled and manual room picks are respected
        }
        __autoDirectedKey = null;
        advanceTime(v===1?.5:v===6?1.5:3);
        renderAll();
      } else {
        __autoDirectedKey = null;
      }
    }, 1000);
  }
}

/* ============================ WEB AUDIO SFX & HAPTICS ============================ */
var __hapticsMuted = false;
try { __hapticsMuted = localStorage.getItem('ten_years_ceo_haptics_muted') === '1'; } catch(e){}
window.__hapticsMuted = __hapticsMuted;

function triggerHaptic(kind){
  if(window.__hapticsMuted) return;
  var nb = window.NativeBridge;
  if(nb){
    if(kind==='warn') nb.hapticWarn();
    else if(kind==='win') nb.hapticSuccess();
    else if(kind==='med') nb.hapticMedium();
    else nb.hapticLight();
  } else if(navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive){
    try{ navigator.vibrate(kind==='warn'?[24,40,24]:kind==='win'?[12,30,18]:10); }catch(e){}
  }
}

var SFX = (function(){
  var ctx = null, muted = false;
  try { muted = localStorage.getItem('ten_years_ceo_muted') === '1'; } catch(e){}
  function ensure(){
    if(muted) return null;
    if(!ctx){
      var AC = window.AudioContext || window.webkitAudioContext;
      if(!AC) return null;
      try { ctx = new AC(); } catch(e){ return null; }
    }
    if(ctx.state === 'suspended'){ try { ctx.resume(); } catch(e){} }
    return ctx;
  }
  function tone(freq, dur, type, vol, delay){
    var c = ensure(); if(!c) return;
    var now = c.currentTime + (delay || 0);
    var osc = c.createOscillator(), g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(vol || 0.05, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g); g.connect(c.destination);
    osc.start(now); osc.stop(now + dur + 0.02);
  }
  return {
    isMuted:function(){ return muted; },
    toggle:function(){
      muted = !muted;
      try { localStorage.setItem('ten_years_ceo_muted', muted ? '1' : '0'); } catch(e){}
      if(!muted) tone(520, 0.08, 'triangle', 0.04, 0);
      return muted;
    },
    click:function(){ tone(440, 0.05, 'triangle', 0.03, 0); triggerHaptic('light'); },
    step:function(){ tone(210, 0.06, 'sine', 0.028, 0); tone(260, 0.05, 'sine', 0.02, 0.07); triggerHaptic('light'); },
    cash:function(){ tone(660, 0.08, 'sine', 0.04, 0); tone(880, 0.12, 'sine', 0.04, 0.07); triggerHaptic('med'); },
    warn:function(){ tone(320, 0.12, 'sawtooth', 0.03, 0); tone(250, 0.15, 'sawtooth', 0.03, 0.11); triggerHaptic('warn'); },
    board:function(){ tone(220, 0.14, 'triangle', 0.05, 0); tone(330, 0.16, 'triangle', 0.045, 0.12); tone(440, 0.2, 'triangle', 0.04, 0.24); triggerHaptic('med'); },
    win:function(){ tone(523, 0.1, 'sine', 0.04, 0); tone(659, 0.1, 'sine', 0.04, 0.09); tone(784, 0.18, 'sine', 0.045, 0.18); triggerHaptic('win'); }
  };
})();

/* ============================ SETTINGS DIALOG & WIRING ============================ */
renderSectors();
renderPersonas();
renderDiffs();
renderJourney();
renderRoadmap(true);
renderTheories();
renderLooks();
renderContinueBar();
SceneRouter.startLoop();

var settingsDialog = document.getElementById('settingsDialog');
function openSettings(){
  if(!settingsDialog) return;
  if(typeof settingsDialog.showModal === 'function'){
    try{ settingsDialog.showModal(); }catch(e){ settingsDialog.setAttribute('open',''); }
  } else {
    settingsDialog.setAttribute('open','');
  }
}
function closeSettings(){
  if(!settingsDialog) return;
  if(settingsDialog.open){
    try{ settingsDialog.close(); settingsDialog.returnValue=''; }catch(e){ settingsDialog.removeAttribute('open'); }
  } else {
    settingsDialog.removeAttribute('open');
  }
}
var settingsBtn = document.getElementById('settingsBtn');
if(settingsBtn) settingsBtn.addEventListener('click', function(){ SFX.click(); openSettings(); });
var closeSettingsBtn = document.getElementById('closeSettingsBtn');
if(closeSettingsBtn) closeSettingsBtn.addEventListener('click', function(){ SFX.click(); closeSettings(); });
if(settingsDialog && !('closedBy' in HTMLDialogElement.prototype)){
  var pressedOut = false;
  var isOut = function(e){
    var r = settingsDialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  settingsDialog.addEventListener('pointerdown', function(e){ pressedOut = isOut(e); });
  settingsDialog.addEventListener('pointerup', function(e){ if(pressedOut && isOut(e)) closeSettings(); });
}

function requestNewGame(){
  var env=migrateSaveEnvelope(readSaveRaw());
  if(env && !env.state.over){
    showModal('<h1>تبدأ مسيرة جديدة؟</h1>'
      +'<p class="sub">عندك مسيرة محفوظة (يوم '+env.state.day+' · '+esc(sceneLabel(env.currentScene))+'). البدء من جديد هيكتب فوقها.</p>'
      +'<div class="focus-grid">'
      +'<button type="button" class="focus-btn" id="newGameContinue" autofocus><b>أكمل المحفوظة</b><span>ارجع ليوم '+env.state.day+' في '+esc(sceneLabel(env.currentScene))+'</span></button>'
      +'<button type="button" class="focus-btn" id="newGameFresh"><b>ابدأ من جديد</b><span>مسيرة جديدة من يوم 14، والحفظ القديم يتمسح</span></button>'
      +'</div>');
    document.getElementById('newGameContinue').addEventListener('click',function(){ hideModal(); restoreSave(); });
    document.getElementById('newGameFresh').addEventListener('click',function(){ hideModal(); clearSave(true); newGame(); });
    return;
  }
  newGame();
}

document.getElementById('startBtn').addEventListener('click', requestNewGame);
document.getElementById('companyName').addEventListener('keydown', function(e){
  if(e.key==='Enter' && !e.isComposing) requestNewGame();
});
document.getElementById('heroName').addEventListener('keydown', function(e){
  if(e.key==='Enter' && !e.isComposing) requestNewGame();
});
document.getElementById('saveBtn').addEventListener('click', function(){
  closeSettings();
  if(!S){ toast('ابدأ مسيرة الأول عشان تحفظها.'); return; }
  if(S.over){ toast('المسيرة خلصت؛ الحفظ اتمسح مع النهاية.'); return; }
  persistSave(false);
});
var copyReportBtn = document.getElementById('copyReportBtn');
if(copyReportBtn) copyReportBtn.addEventListener('click', function(){
  closeSettings();
  if(!S){ toast('ابدأ مسيرة الأول عشان تنسخ ملخصها.'); return; }
  copyPlaytestReport();
});
document.getElementById('resetSaveBtn').addEventListener('click', function(){
  closeSettings();
  if(!readSaveRaw()){ toast('مفيش حفظ محلي أصلًا.'); return; }
  confirmClearSave();
});

var privacyBtn = document.getElementById('privacyBtn');
if(privacyBtn) privacyBtn.addEventListener('click', function(){
  closeSettings();
  showModal('<h1>سياسة الخصوصية وحفظ البيانات</h1>'
    +'<p class="sub">لعبة «عشر سنين CEO» تعمل بالكامل على جهازك دون اتصال بالإنترنت.</p>'
    +'<div class="verdict"><b>1. لا جمع لبيانات شخصية:</b> لا نطلب تسجيل حساب، ولا نرسل اسمك أو مسيرتك أو أي معرّفات شخصية إلى أي خادم خارجي.<br>'
    +'<b>2. الحفظ محلي فقط:</b> يُحفظ تقدمك محليًا على جهازك فقط، ويمكنك تصديره كملف JSON أو حذفه في أي وقت من الإعدادات.<br>'
    +'<b>3. لا تتبع ولا إعلانات خارجية:</b> النسخة خالية من أدوات التتبع الإعلاني وأكواد الطرف الثالث.</div>'
    +'<button type="button" class="btn primary" id="privacyClose" autofocus style="width:100%">فهمت · إغلاق</button>');
  document.getElementById('privacyClose').addEventListener('click', function(){
    hideModal();
    if(modalPausedSpeed!=null){ setSpeed(modalPausedSpeed); modalPausedSpeed=null; }
  });
});

window.addEventListener('beforeunload', function(){ persistSave(true); });
document.addEventListener('visibilitychange', function(){
  if(document.visibilityState==='hidden') persistSave(true);
});
window.addEventListener('pagehide', function(){ persistSave(true); });

var speedCycleBtn = document.getElementById('speedCycleBtn');
if(speedCycleBtn){
  speedCycleBtn.addEventListener('click', function(){
    if(S && S.over) return;
    var next = speed === 1 ? 6 : (speed === 6 || speed === 20) ? 0 : 1;
    setSpeed(next);
    SFX.click();
  });
}
var speedBtns=document.querySelectorAll('#settingsDialog .speeds button');
for(var i=0;i<speedBtns.length;i++){
  speedBtns[i].addEventListener('click', function(){
    if(S && S.over) return;
    setSpeed(parseInt(this.getAttribute('data-speed'),10));
    SFX.click();
  });
}

function syncSoundBtn(){
  var b = document.getElementById('soundBtn');
  if(!b) return;
  var m = SFX.isMuted();
  b.textContent = m ? 'صوت: صامت' : 'صوت: شغال';
  b.setAttribute('aria-pressed', String(!m));
}
function syncHapticsBtn(){
  var b = document.getElementById('hapticsBtn');
  if(!b) return;
  var m = !!window.__hapticsMuted;
  b.textContent = m ? 'اهتزاز: صامت' : 'اهتزاز: شغال';
  b.setAttribute('aria-pressed', String(!m));
}
syncSoundBtn();
syncHapticsBtn();
document.getElementById('soundBtn').addEventListener('click', function(){
  SFX.toggle(); syncSoundBtn();
});
var hapticsBtn = document.getElementById('hapticsBtn');
if(hapticsBtn) hapticsBtn.addEventListener('click', function(){
  window.__hapticsMuted = !window.__hapticsMuted;
  try { localStorage.setItem('ten_years_ceo_haptics_muted', window.__hapticsMuted ? '1' : '0'); } catch(e){}
  syncHapticsBtn();
  if(!window.__hapticsMuted) triggerHaptic('med');
});

/* Smart Skip (Week / Month): blocked during Day-14 scenario, stops on urgent crisis / board / critical liquidity */
function runSmartSkip(days, label){
  closeSettings();
  if(!S || S.over || S.awaitingSeasonTransition || modalOpen) return;
  if(S.scenario){
    SFX.warn();
    toast('كمّل خطوات اليوم 14 الأول ('+(S.scenario.step+1)+' من '+SCENARIO_STEPS.length+') قبل التخطي بالأيام.');
    return;
  }
  var wasSpeed = speed, ran = 0, stopReason = '';
  var urgentIdsBefore = {};
  S.inbox.forEach(function(d){ if(d.urgent) urgentIdsBefore[d.id] = 1; });
  for(var i = 0; i < days && !S.over && !modalOpen; i++){
    tickDay();
    ran++;
    if(S.over || modalOpen){ stopReason = 'توقف تلقائي عند حدث حاسم أو جلسة مجلس.'; break; }
    var newUrgent = S.inbox.some(function(d){ return d.urgent && !urgentIdsBefore[d.id]; });
    if(newUrgent){ stopReason = 'توقف تلقائي: وصلت أزمة عاجلة مستنية قرارك.'; SFX.warn(); break; }
    if(liquiditySnapshot().needsEmergencyValve){ stopReason = 'توقف تلقائي: السيولة دخلت المنطقة الحرجة!'; SFX.warn(); break; }
  }
  if(!S.over && !S.awaitingSeasonTransition && !modalOpen){ S.life.daysLived = S.day; snapshotDayStart(); enterPhase('morning'); }
  renderAll();
  persistSave(true);
  if(stopReason) toast(stopReason + ' (عدّى '+ran+' يوم)');
  else { SFX.step(); toast('تم تخطي '+ran+' يوم ('+label+') — وصلت يوم '+S.day+'.'); }
  if(wasSpeed > 0 && !S.over && !modalOpen) setSpeed(wasSpeed);
}

/* External HUD Dock Collapse Toggle & Toast Click-to-Dismiss */
(function wireHudAndScroll(){
  var toggleBtn = document.getElementById('toggleHudBtn');
  var strip = document.getElementById('companyStrip');
  var collapsed = true;
  try {
    var saved = localStorage.getItem('ten_years_ceo_hud_collapsed');
    if (saved === '0') collapsed = false;
  } catch(e){}
  function applyCollapsed(){
    if(!strip || !toggleBtn) return;
    strip.classList.toggle('collapsed', collapsed);
    toggleBtn.setAttribute('aria-expanded', String(!collapsed));
  }
  applyCollapsed();
  if(toggleBtn){
    toggleBtn.addEventListener('click', function(){
      collapsed = !collapsed;
      try { localStorage.setItem('ten_years_ceo_hud_collapsed', collapsed ? '1' : '0'); } catch(e){}
      applyCollapsed();
      if(typeof SFX!=='undefined') SFX.click();
    });
  }
  var toastEl = document.getElementById('toast');
  if(toastEl){
    toastEl.addEventListener('click', function(){
      clearTimeout(toastTimer);
      toastEl.classList.remove('show');
    });
  }
})();

/* On-Demand Native <dialog> Bottom-Sheet Drawers (Slice 2 zero-scroll shell) */
function openDrawerDialog(id, triggerBtn){
  var dlg = document.getElementById(id);
  if(!dlg) return;
  closeAllDrawers();
  if(typeof dlg.showModal === 'function'){
    try{ dlg.showModal(); }catch(e){ dlg.setAttribute('open',''); }
  } else {
    dlg.setAttribute('open','');
  }
  if(triggerBtn) triggerBtn.setAttribute('aria-expanded', 'true');
  if(typeof SFX!=='undefined') SFX.click();
}
function closeDrawerDialog(dlg){
  if(!dlg) return;
  var id = dlg.id;
  if(dlg.open){
    try{ dlg.close(); dlg.returnValue=''; }catch(e){ dlg.removeAttribute('open'); }
  } else {
    dlg.removeAttribute('open');
  }
  var triggers = document.querySelectorAll('[aria-controls="'+id+'"]');
  for(var i=0;i<triggers.length;i++) triggers[i].setAttribute('aria-expanded', 'false');
}
function closeAllDrawers(){
  var dlgs = document.querySelectorAll('dialog.drawer-dialog');
  for(var i=0;i<dlgs.length;i++){
    if(dlgs[i].open || dlgs[i].hasAttribute('open')) closeDrawerDialog(dlgs[i]);
  }
}
(function wireDrawers(){
  var triggers = document.querySelectorAll('[data-drawer]');
  for(var i=0;i<triggers.length;i++){
    triggers[i].addEventListener('click', function(){
      var id = this.getAttribute('data-drawer');
      openDrawerDialog(id, this);
    });
  }
  var startInfoBtn = document.getElementById('startInfoBtn');
  if(startInfoBtn) startInfoBtn.addEventListener('click', function(){ openDrawerDialog('startInfoDialog', this); });
  var startSectorsBtn = document.getElementById('startSectorsBtn');
  if(startSectorsBtn) startSectorsBtn.addEventListener('click', function(){ openDrawerDialog('startSectorsDialog', this); });
  var personaCmpBtn = document.getElementById('personaCompareBtn');
  if(personaCmpBtn) personaCmpBtn.addEventListener('click', function(){ openDrawerDialog('personaCompareDialog', this); });
  var inspectBtn = document.getElementById('inspectMetricsBtn');
  if(inspectBtn) inspectBtn.addEventListener('click', function(){ openDrawerDialog('inspectMetricsDialog', this); });
  var inspectJumps = document.querySelectorAll('[data-open-drawer-from-inspect]');
  for(var ij=0;ij<inspectJumps.length;ij++){
    inspectJumps[ij].addEventListener('click', function(){
      var targetId = this.getAttribute('data-open-drawer-from-inspect');
      closeAllDrawers();
      openDrawerDialog(targetId, document.querySelector('[data-drawer="'+targetId+'"]'));
    });
  }
  var dlgs = document.querySelectorAll('dialog.drawer-dialog');
  for(var j=0;j<dlgs.length;j++){
    (function(dlg){
      var closes = dlg.querySelectorAll('[data-close-drawer]');
      for(var c=0;c<closes.length;c++) closes[c].addEventListener('click', function(){ closeDrawerDialog(dlg); });
      dlg.addEventListener('cancel', function(e){
        e.preventDefault();
        closeDrawerDialog(dlg);
      });
      var pressedBackdrop = false;
      var outside = function(e){
        var r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      dlg.addEventListener('pointerdown', function(e){ pressedBackdrop = outside(e); });
      dlg.addEventListener('pointerup', function(e){ if(pressedBackdrop && outside(e)) closeDrawerDialog(dlg); });
    })(dlgs[j]);
  }
})();
document.getElementById('skipWeek').addEventListener('click', function(){ runSmartSkip(7, 'أسبوع'); });
document.getElementById('skipMonth').addEventListener('click', function(){ runSmartSkip(30, 'شهر'); });

/* Export / Import Save JSON */
document.getElementById('exportSaveBtn').addEventListener('click', function(){
  closeSettings();
  if(!S){ toast('ابدأ مسيرة الأول عشان تصدّرها.'); return; }
  if(S.over){ toast('المسيرة خلصت؛ ابدأ دورة جديدة للتصدير.'); return; }
  try{
    var data = JSON.stringify(buildSaveEnvelope(), null, 2);
    var blob = new Blob([data], {type:'application/json;charset=utf-8'});
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = 'ten-years-ceo-day-' + S.day + '.json';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
    SFX.cash();
    toast('تم تصدير ملف الحفظ (اليوم '+S.day+').');
  }catch(e){ toast('تعذر تصدير ملف الحفظ في هذا المتصفح.'); }
});
document.getElementById('importSaveBtn').addEventListener('click', function(){
  var inp = document.getElementById('importSaveFile');
  if(inp){ inp.value = ''; inp.click(); }
});
document.getElementById('importSaveFile').addEventListener('change', function(){
  closeSettings();
  var file = this.files && this.files[0];
  if(!file) return;
  var reader = new FileReader();
  reader.onload = function(){
    try{
      var parsed = JSON.parse(String(reader.result || ''));
      var env = migrateSaveEnvelope(parsed);
      if(!env || env.state.over){ SFX.warn(); toast('ملف الحفظ غير صالح أو لمسيرة منتهية.'); return; }
      localStorage.setItem(SAVE_KEY, JSON.stringify(env));
      SFX.win();
      restoreSave();
    }catch(e){ SFX.warn(); toast('تعذر قراءة ملف JSON — تأكد إنه ملف حفظ سليم.'); }
  };
  reader.readAsText(file);
});

/* Android Hardware Back Button & Browser popstate handler */
window.__handleAppBack = function(){
  if(settingsDialog && settingsDialog.open){
    closeSettings();
    return true;
  }
  var openDrawers = document.querySelectorAll('dialog.drawer-dialog[open]');
  if(openDrawers.length){
    closeAllDrawers();
    return true;
  }
  if(modalOpen){
    var btn = findCancelBtn();
    if(btn){ btn.click(); return true; }
    toast('احسم القرار أو جلسة المجلس المفتوحة أولًا.');
    return true;
  }
  if(S && !S.over && document.getElementById('game').style.display !== 'none'){
    if(S.life && S.life.view && S.life.view !== 'city' && !S.scenario){
      setView('city');
      return true;
    }
  }
  return false;
};

try{
  if(location.protocol === 'http:' || location.protocol === 'https:'){
    history.replaceState({ tyceo: 1 }, '');
    window.addEventListener('popstate', function(){
      if(window.__handleAppBack()){
        try{ history.pushState({ tyceo: 1 }, ''); }catch(e){}
      }
    });
    if('serviceWorker' in navigator){
      window.addEventListener('load', function(){
        navigator.serviceWorker.register('./sw.js').catch(function(){});
      });
    }
  }
}catch(e){}
