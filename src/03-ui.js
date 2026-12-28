/* ---- characters ---- */
function charStateWord(c){
  if(c.rival) return c.score>=65?'شرس':c.score>=45?'نشط':'متراجع';
  return c.score>=70?'حليف قوي':c.score>=52?'متعاون':c.score>=36?'قلق':'على الحافة';
}
function charNote(c){
  if(c.id==='chair') return S.trust<35?'بيفكر جديًا في بديلك. المفاجآت بتقتله.':S.trust>75?'واثق فيك وبيديك حرية وتمويل.':'بيراقب أرقامك كل ربع.';
  if(c.id==='cfo') return S.cash<0?'بيصرخ: السيولة بتنزف والبنك بيتصل.':S.cash<payroll()?'قلق: الكاش أقل من مرتبات شهر.':'مرتاح نسبيًا لانضباطك المالي.';
  if(c.id==='ops') return S.quality<45?'الشغل بيقع منه وبيطلب طاقة أكتر.':S.quality>72?'عملياته مستقرة وبيفتخر بيها.':'بيجري ورا التسليمات.';
  if(c.id==='hr') return S.morale<40?'بيحذرك: الاستقالات جاية لو ما اتحركتش.':S.morale>70?'الثقافة بتتحسن والناس ثابتة.':'بيراقب الإرهاق والصراعات.';
  if(c.id==='sales') return S.share<8?'محبط من الحصة وبيضغط لخصومات.':'بيبيع بثقة… وبيوعد أحيانًا زيادة.';
  if(c.id==='star') return c.score<36?'بيقابل منافسين فعلًا. خسارته هتوجع.':c.score>70?'مخلص وبيقود الفريق معاك.':'طموح وبيقارن مستقبله عندك ببره.';
  if(c.id==='client') return S.sat<45?'غاضب وبيهدد بتقليل التعامل.':S.sat>75?'شريك استراتيجي بيرشحك لغيره.':'بيضغط في السعر والدفع كالعادة.';
  if(c.id==='supplier') return c.score<36?'بيطلب دفع مقدم وأولوية لغيرك.':c.score>70?'بيديك أولوية وآجال وقت الأزمة.':'علاقة عملية: وفاء مقابل وفاء.';
  if(c.id==='competitor'){
    var dom = dominantStyle();
    return dom==='price'?'اتعلم أسلوبك: بيحاربك بالسعر كل مرة.'
      : dom==='quality'?'بيقلد جودتك وبيخطف فريقك.'
      : dom==='growth'?'بيحاول يسبقك في كل سوق تدخله.'
      : 'بيراقب تحركاتك وبيتعلم منها.';
  }
  return '';
}
function dominantStyle(){
  var best='quality', bv=-1;
  for(var k in S.style){ if(S.style[k]>bv){ bv=S.style[k]; best=k; } }
  return best;
}
function bumpChar(dept, delta){
  CHAR_DEFS.forEach(function(def){
    if(def.dept===dept && S.chars[def.id]) S.chars[def.id].score = clamp(S.chars[def.id].score+delta,0,100);
  });
}
function driftChars(){
  // monthly: characters react to the company you are actually running
  var target = {
    chair:S.trust, cfo:S.cash<0?18:S.cash<payroll()?42:72,
    ops:S.quality, hr:S.morale, sales:45+S.share*1.4,
    star:S.morale*.7+S.quality*.3, client:S.sat,
    supplier:60-(S.cash<0?25:0), competitor:S.competitor
  };
  CHAR_DEFS.forEach(function(def){
    var c=S.chars[def.id];
    c.score = clamp(c.score + (target[def.id]-c.score)*.18, 0, 100);
    if(!def.rival && c.score<24 && !c.warned){
      c.warned=true;
      addLog('<b>'+esc(c.name)+'</b> على الحافة ('+Math.round(c.score)+'%). لو فضل كده هتخسره أو هيتحول لعبء.','bad');
      if(def.id==='star'){ S.morale=clamp(S.morale-5,0,100); }
      if(def.id==='cfo'){ S.trust=clamp(S.trust-4,0,100); }
      if(def.id==='client'){ S.sat=clamp(S.sat-5,0,100); }
    }
    if(c.score>40) c.warned=false;
  });
}
function renderChars(){
  var el=document.getElementById('chars');
  if(!el || !S) return;
  el.innerHTML = CHAR_DEFS.map(function(def){
    var c=S.chars[def.id];
    var col = def.rival? (c.score>=65?'var(--red)':c.score>=45?'var(--orange)':'var(--green)') : meterColor(c.score);
    return '<div class="char"><span class="avatar" style="color:'+def.color+'">'+esc(c.name.trim().charAt(0))+'</span>'
      + '<div class="body"><div class="row"><h4>'+esc(c.name)+'</h4><span class="role">'+esc(def.role)+'</span>'
      + '<span class="state" style="color:'+col+'">'+charStateWord(c)+' '+Math.round(c.score)+'%</span></div>'
      + '<p>'+esc(charNote(c))+'</p>'
      + '<div class="meter"><i style="width:'+clamp(c.score,0,100)+'%;background:'+col+'"></i></div>'
      + '</div></div>';
  }).join('');
  var max=1; for(var k in S.style) max=Math.max(max,S.style[k]);
  document.getElementById('styleProfile').innerHTML =
    '<h3 style="margin:16px 0 4px;font-size:.98rem">أسلوب إدارتك حتى الآن</h3>'
    + '<p class="hint">المنافس والمجلس والفريق بيتعلموا من نمط قراراتك.</p>'
    + Object.keys(STYLE_LABELS).map(function(k){
        return '<div class="style-row"><span>'+STYLE_LABELS[k]+'</span>'
          + '<span class="bar"><i style="width:'+Math.round(S.style[k]/max*100)+'%"></i></span>'
          + '<span class="n">'+S.style[k]+'</span></div>';
      }).join('')
    + '<h3 style="margin:16px 0 4px;font-size:.98rem">بصمة أسلوبك في الإدارة</h3>'
    + '<p class="hint">مخاطرة · ناس/ربح · أخلاق · تفويض — بتتشكل من قراراتك وبتأثر على الاحتراق والمسارات.</p>'
    + [['risk','حذر ← مخاطرة'],['people','ناس ← ربح سريع'],['ethics','مختصرات ← التزام'],['delegation','بنفسك ← تفويض']].map(function(ax){
        var v=S.axes?S.axes[ax[0]]:0;
        return '<div class="style-row"><span>'+ax[1]+'</span>'
          + '<span class="bar"><i style="width:'+Math.round((v+100)/2)+'%"></i></span>'
          + '<span class="n">'+Math.round(v)+'</span></div>';
      }).join('');
}
function renderStage(){
  var el=document.getElementById('stageBanner');
  if(!el || !S) return;
  var year=seasonNumber();
  var atSeasonEnd = !!(S.awaitingSeasonTransition || S.day === (year*360+1));
  var n=atSeasonEnd ? (year*4) : currentStage(), st=stageData(n), g=goalProgress(n);
  var q=atSeasonEnd ? 4 : quarterInSeason();
  var dayInStage = atSeasonEnd ? 90 : (((S.day-1)%90)+1);
  el.innerHTML =
    '<div class="stage-head"><span class="stage-no">الربع '+q+' من 4</span>'
    + '<h3>'+esc(st[1])+'</h3><span class="theme">الموسم '+year+': '+esc(yearTheme(year))+' · يوم '+dayInStage+' من الربع</span>'
    + '<span class="focus-tag">التركيز: '+esc(focusName(S.focus))+'</span></div>'
    + '<p class="stage-scene">'+esc(st[2])+'</p>'
    + '<div class="stage-cols"><div class="stage-goal"><span class="lab">هدف الربع</span>'
    + '<div class="goal-txt">'+esc(g.label)+'</div>'
    + '<div class="goalbar"><i style="width:'+g.pct+'%"></i></div>'
    + '<div class="goal-now">'+esc(g.now)+' · '+Math.round(g.pct)+'% من الهدف'+(g.met?' · اتحقق، حافظ عليه لآخر الربع':'')+'</div></div>'
    + '<div><span class="lab" style="font-size:.8rem;color:var(--muted);font-weight:500">ضغوط متزامنة ونظريات المرحلة</span>'
    + '<div class="chips">'
    + st[5].split(',').map(function(p){return '<span class="chip pressure">'+esc(p)+'</span>';}).join('')
    + st[6].split(',').map(function(id){
        var t=null; for(var i=0;i<THEORIES.length;i++) if(THEORIES[i].id===id) t=THEORIES[i];
        return t? '<span class="chip theory-chip">'+esc(t.name)+'</span>':'';
      }).join('')
    + '</div></div></div>'
    + '<div class="stage-warn"><b>إشارة مبكرة:</b> '+esc(st[7])+'</div>'
    + '<div class="stage-board"><b>مجلس الإدارة:</b> '+esc(boardStatusText())
    +' الحكم ثقة وحرية إدارة بس، من غير مكافأة نقدية من الخزينة.</div>';
}
var roadmapRenderedKey = '';
function renderRoadmap(force){
  var el=document.getElementById('roadmap');
  if(!el) return;
  var sn = S? seasonNumber() : 1;
  var atSeasonEnd = !!(S && (S.awaitingSeasonTransition || S.day === (sn*360+1)));
  var cur = S? (atSeasonEnd ? (sn*4) : currentStage()) : 0;
  var key = sn + ':' + cur;
  if(!force && roadmapRenderedKey===key) return;
  roadmapRenderedKey=key;
  var html='';
  html+='<div class="rm-year"><h3><span>الموسم '+sn+'</span>'+esc(yearTheme(sn))+'</h3>';
  for(var q=0;q<4;q++){
    var absQ=(sn-1)*4+q+1, st=stageData(absQ);
    var cls = absQ<cur?'done':absQ===cur?'now':'';
    html+='<div class="rm-stage '+cls+'"><span class="n">'+(q+1)+'</span><span>'+esc(st[1])+'</span></div>';
  }
  html+='</div>';
  el.innerHTML=html;
}
function renderJourney(){
  var el=document.getElementById('journeyYears');
  if(!el) return;
  var html='';
  for(var y=0;y<1;y++){
    html+='<div class="year-card"><span class="yn">السنة '+(y+1)+'</span><h4>'+YEAR_THEMES[y]+'</h4><ul>';
    for(var q=0;q<4;q++){ html+='<li>'+esc(stageData(y*4+q+1)[1])+'</li>'; }
    html+='</ul></div>';
  }
  el.innerHTML=html;
}
function renderPersonas(){
  var grid = document.getElementById('personaGrid');
  var sum = document.getElementById('personaSummary');
  var cmp = document.getElementById('personaCompareList');
  if(!grid || typeof CEO_PERSONA_LIST === 'undefined') return;
  var cur = personaOf(typeof selectedPersonaId === 'string' ? selectedPersonaId : 'engineer');
  grid.innerHTML = CEO_PERSONA_LIST.map(function(p){
    var sel = p.id === cur.id;
    return '<button type="button" class="persona-pill'+(sel?' sel':'')+'" data-persona="'+p.id+'" aria-pressed="'+sel+'">'
      + '<b>'+esc(p.shortName)+'</b></button>';
  }).join('');
  if(sum){
    sum.innerHTML = '<b>'+esc(cur.name)+':</b> <span class="up">+'+esc(cur.advantage)+'</span> <span class="down">−'+esc(cur.disadvantage)+'</span>';
  }
  if(cmp){
    cmp.innerHTML = CEO_PERSONA_LIST.map(function(p){
      var sel = p.id === cur.id;
      return '<article class="persona-card'+(sel?' sel':'')+'">'
        + '<div class="pc-head"><h2>'+esc(p.name)+'</h2><span class="pc-tag">'+esc(p.tagline)+'</span></div>'
        + '<p><b class="up">الميزة:</b> '+esc(p.advantage)+'</p>'
        + '<p><b class="down">العيب:</b> '+esc(p.disadvantage)+'</p>'
        + '<p><b>المورد الشخصي:</b> '+esc(p.personalResource)+' ('+fmtK(p.startMods.personalCash+p.startMods.personalSavings)+')</p>'
        + '<p><b>فصل الذمة:</b> '+esc(p.separationRule)+'</p>'
        + '<button type="button" class="btn small'+(sel?' primary':'')+'" data-pick-persona="'+p.id+'">'+(sel?'مختارة حاليًا':'اختار '+esc(p.shortName))+'</button>'
        + '</article>';
    }).join('');
    var pickBtns = cmp.querySelectorAll('[data-pick-persona]');
    for(var pi=0; pi<pickBtns.length; pi++){
      pickBtns[pi].addEventListener('click', function(){
        var pid = this.getAttribute('data-pick-persona');
        selectedPersonaId = pid;
        if(typeof personaOf === 'function') selectedLook = personaOf(pid).lookIdx || 0;
        renderPersonas();
        if(typeof renderLooks === 'function') renderLooks();
        if(typeof closeAllDrawers === 'function') closeAllDrawers();
      });
    }
  }
  var btns = grid.querySelectorAll('.persona-pill');
  for(var i=0; i<btns.length; i++){
    btns[i].addEventListener('click', function(){
      var pid = this.getAttribute('data-persona');
      selectedPersonaId = pid;
      if(typeof personaOf === 'function') selectedLook = personaOf(pid).lookIdx || 0;
      renderPersonas();
      if(typeof renderLooks === 'function') renderLooks();
      if(typeof SFX !== 'undefined') SFX.click();
    });
  }
}
function renderDiffs(){
  var el=document.getElementById('diffGrid');
  if(!el) return;
  el.innerHTML = DIFFS.map(function(d){
    return '<button class="diff'+(d===selectedDiff?' sel':'')+'" data-diff="'+d.id+'" aria-pressed="'+(d===selectedDiff)+'">'
      + '<b>'+d.name+'</b><span>'+d.desc+'</span></button>';
  }).join('');
  var btns=el.querySelectorAll('.diff');
  for(var i=0;i<btns.length;i++){
    btns[i].addEventListener('click', function(){
      var id=this.getAttribute('data-diff');
      for(var j=0;j<DIFFS.length;j++) if(DIFFS[j].id===id) selectedDiff=DIFFS[j];
      renderDiffs();
    });
  }
}

/* ============================ RENDER ============================ */
function addLog(html, cls){
  if(!S) return;
  var dt = dateOf(Math.min(S.day,3600));
  S.log.unshift({html:html, cls:cls||'', when:'سنة '+dt.y+' · شهر '+dt.m+' · يوم '+dt.d});
  if(S.log.length>60) S.log.pop();
  renderLog();
}
function renderLog(){
  document.getElementById('log').innerHTML = S.log.map(function(l){
    return '<div class="log-item '+l.cls+'"><span class="when">'+l.when+'</span>'+l.html+'</div>';
  }).join('');
}
function renderCausalLedger(){
  var el=document.getElementById('causalLedger');
  if(!el || !S) return;
  var badge=document.getElementById('ledgerBadge');
  var items=S.delayed.slice().sort(function(a,b){
    return (a.dueDay==null?a.day:a.dueDay)-(b.dueDay==null?b.day:b.dueDay);
  });
  badge.style.display=items.length?'':'none';
  badge.textContent=items.length;
  if(!items.length){
    el.innerHTML='<div class="ledger-empty">لسه مفيش آثار مؤجلة. أول قرار له عاقبة هيظهر هنا بمبلغه ويوم استحقاقه.</div>';
    return;
  }
  el.innerHTML=items.map(function(e){
    var dueDay=e.dueDay==null?e.day:e.dueDay, delta=e.delta||e.fx;
    return '<article class="ledger-item"><span class="due">يستحق يوم '+dueDay+' · بعد '+Math.max(0,dueDay-S.day)+' يوم</span>'
      +'<div class="delta">'+bdiSigned(esc(deltaSummary(delta)))+'</div>'
      +'<p>'+esc(e.msg)+'</p>'
      +'<div class="origin">المصدر: يوم '+e.originDay+' · '+esc(e.originTitle)+' · اختيار «'+esc(e.originChoice)+'»</div></article>';
  }).join('');
}
function meterColor(v){ return v>=60? 'var(--green)' : v>=38? 'var(--orange)' : 'var(--red)'; }
function kpiCard(lab, val, sub, meter){
  return '<div class="kpi"><div class="lab"><span>'+lab+'</span></div>'
    + '<div class="val">'+val+'</div>'
    + (sub? '<div class="delta">'+sub+'</div>' : '')
    + (meter!=null? '<div class="meter"><i style="width:'+clamp(meter,0,100)+'%;background:'+meterColor(meter)+'"></i></div>' : '')
    + '</div>';
}
function renderKpis(){
  var s=S.sector;
  var forecast30 = S.cash + S.receivables*.55 + s.baseRev*.5 - payroll() - s.rent - monthlyInterest();
  var cashSub = S.cash<0? '<span class="down">سحب على المكشوف</span>'
    : S.cash<payroll()? '<span class="warn">أقل من مرتبات شهر</span>'
    : '<span class="up">توقع 30 يوم: '+fmtK(forecast30)+'</span>';
  document.getElementById('kpis').innerHTML =
      kpiCard('الكاش', fmtK(S.cash)+' <small>ج.م</small>', cashSub)
    + kpiCard('الديون', fmtK(S.debt)+' <small>ج.م</small>', '<span style="color:var(--muted)">فائدة شهرية '+fmtK(monthlyInterest())+'</span>')
    + kpiCard('إيراد الشهر حتى الآن', fmtK(S.monthRev), '<span class="'+(S.monthProfit>=0?'up':'down')+'">ربح الشهر: '+fmtK(S.monthProfit)+'</span>')
    + kpiCard('رضا العملاء / السمعة', Math.round(S.sat)+' / '+Math.round(S.rep), '', (S.sat+S.rep)/2)
    + kpiCard('معنويات الفريق ('+S.employees+')', Math.round(S.morale)+'%', '<span style="color:var(--muted)">مرتبات '+fmtK(payroll())+'/شهر</span>', S.morale)
    + kpiCard('الحصة السوقية / ثقة المجلس', S.share.toFixed(1)+'%', '<span style="color:var(--muted)">ثقة المجلس '+Math.round(S.trust)+'%</span>', S.trust)
    + kpiCard('مستحقات عند العملاء', fmtK(S.receivables), '<span style="color:var(--muted)">دورة تحصيل القطاع ~'+s.recvDays+' يوم</span>')
    + kpiCard('سيولة ثابتة تكفي', Math.floor(liquidityDays())+' <small>يوم</small>', '<span style="color:var(--muted)">كاش ÷ '+fmt(Math.round(dailyFixedCost()))+' ج.م/يوم التزامات ثابتة (مرتبات+إيجار+فائدة ÷30)، قبل التحصيل وتكلفة الخامات المتغيرة</span>', clamp(liquidityDays()/30*100,0,100));
  var topCash = document.getElementById('topCashBadge');
  if(topCash){
    topCash.textContent = fmtK(S.cash) + ' · ' + Math.floor(liquidityDays()) + 'ي';
    topCash.className = 'top-cash' + (S.cash<0 || liquidityDays()<10 ? ' bad' : '');
  }
  updateHudWarnDot();
  var banner = document.getElementById('alertBanner');
  if(liquiditySnapshot().needsEmergencyValve){
    banner.innerHTML = '<span class="alert-txt"><b>سيولة حرجة:</b> الكاش '+fmtK(S.cash)+' ومتوقع 14 يوم '+fmtK(projectedCash(14))+'. حد الإفلاس النقدي عند −600 ألف.</span>'
      + '<button type="button" class="btn small danger" id="bannerValveBtn">صمام سيولة طوارئ ('+(S.valveUses+1)+'/3)</button>';
    banner.classList.add('show');
    var bvb = document.getElementById('bannerValveBtn');
    if(bvb) bvb.addEventListener('click', openEmergencyValveModal);
  } else if(S.trust<30){
    banner.innerHTML = '<span class="alert-txt"><b>تحذير حوكمة:</b> ثقة مجلس الإدارة في خطر ('+Math.round(S.trust)+'%). سحب الثقة والإقالة عند 10% أو أقل. سدّد ديون، وتجنب تجاهل القرارات.</span>';
    banner.classList.add('show');
  } else { banner.classList.remove('show'); banner.innerHTML=''; }
}
function deptStatus(){
  var pending = {};
  S.inbox.forEach(function(d){ pending[d.dept]=(pending[d.dept]||0)+1; });
  function st(score, id){
    if(pending[id]>=2 || score<35) return 'bad';
    if(pending[id]===1 || score<55) return 'warn';
    return 'ok';
  }
  return {
    fin:{score: S.cash<0?10 : S.cash<payroll()?40:75, note: S.cash<0?'سحب على المكشوف — أزمة سيولة': 'كاش '+fmtK(S.cash)+' · مستحقات '+fmtK(S.receivables), st:st(S.cash<0?10:S.cash<payroll()?40:75,'fin')},
    hr:{score:S.morale, note:S.employees+' موظف · معنويات '+Math.round(S.morale)+'%', st:st(S.morale,'hr')},
    ops:{score:S.quality, note:'جودة '+Math.round(S.quality)+'% · '+S.projects.length+' شغل جاري', st:st(S.quality,'ops')},
    sales:{score:50+S.share, note:'حصة '+S.share.toFixed(1)+'% · ضغط منافس '+Math.round(S.competitor)+'%', st:st(100-S.competitor+20,'sales')},
    client:{score:S.sat, note:'رضا '+Math.round(S.sat)+'% · سمعة '+Math.round(S.rep)+'%', st:st(S.sat,'client')},
    supply:{score:65, note:'علاقات موردين تحت المراقبة', st:st(65,'supply')},
    board:{score:S.trust, note:'ثقة '+Math.round(S.trust)+'% · قيمة الشركة '+fmtK(valuation()), st:st(S.trust,'board')}
  };
}
function renderMap(){
  document.getElementById('map').innerHTML = COMPANY_SECTORS.map(function(sec){
    var st=sectorStatus(sec.id);
    var label = st.level==='ok'?'سليم':st.level==='warn'?'ضغط':'أزمة';
    var people=sec.people.map(function(pr){ return esc(sectorPersonName(pr)); }).join(' · ');
    var here=S.life.phase==='work' && S.life.location==='company' && S.life.sector===sec.id;
    return '<div class="dept">'
      + '<div class="top"><span class="dot" style="width:9px;height:9px;border-radius:50%;background:'+sec.color+';display:inline-block"></span>'+esc(sec.name)
      + (st.alerts?'<span class="alert-count">'+st.alerts+'</span>':'')
      + '<span class="st '+st.level+'">'+label+'</span></div>'
      + '<div class="note">'+esc(st.note)+'</div>'
      + '<div class="note">'+people+'</div>'
      + '<button type="button" class="btn small" data-gosector="'+sec.id+'"'+(here?' disabled':'')+'>'
      + (here?'انت هنا دلوقتي':'امشِ لاجتماع '+esc(sec.short)+' · ربع ساعة')+'</button></div>';
  }).join('');
  var btns=document.querySelectorAll('#map [data-gosector]');
  for(var i=0;i<btns.length;i++) btns[i].addEventListener('click', function(){
    goSector(this.getAttribute('data-gosector'));
    document.getElementById('world').scrollIntoView({behavior:'smooth',block:'center'});
  });
}
function renderProjects(){
  var el = document.getElementById('projects');
  if(!S.projects.length){ el.innerHTML='<p class="hint">مفيش شغل جاري — ودي مشكلة في حد ذاتها. زوّد التسويق أو اقبل عروض جديدة.</p>'; return; }
  el.innerHTML = S.projects.map(function(p){
    var late = p.daysLeft<0;
    return '<div class="proj'+(late?' late':'')+'"><div class="row"><h4>'+esc(p.name)+'</h4>'
      + '<span class="val">'+fmtK(p.value)+'</span></div>'
      + '<div class="meta">تقدم '+Math.round(p.progress)+'% · '
      + (late? '<span class="down">متأخر '+Math.abs(p.daysLeft)+' يوم — غرامات شغالة</span>' : 'التسليم بعد '+p.daysLeft+' يوم')
      + ' · صحة التنفيذ '+Math.round(p.health)+'%</div>'
      + '<div class="bar"><i style="width:'+clamp(p.progress,0,100)+'%"></i></div></div>';
  }).join('');
}
function decisionNegScale(d){
  if(!d) return 1;
  var presentNow = S && S.life && (typeof presentInSector==='function'
    ? presentInSector(sectorOfDept(d.dept))
    : (S.life.location===d.place || (d.place==='site1'&&S.life.location==='site2')));
  return d.early ? .8 : ((d.remote && !presentNow) || d.escalated) ? 1.25 : 1;
}
function cleanOptionNote(o, d){
  if(!o.note) return '';
  var ms = moneyScale(), ns = decisionNegScale(d);
  if(Math.abs(ms-1)<.001 && Math.abs(ns-1)<.001) return o.note;
  // Strip static unscaled net-cash clause so dynamic scaled numbers remain the sole numeric truth
  var stripped = o.note.replace(/صافي(?:\s+كاش|\s+مؤجل)?\s+[−+-]?\d+[^·]*/g, '').replace(/^\s*·\s*|\s*·\s*$/g, '').trim();
  return stripped;
}
function fxSummary(o, d){
  var fx=o.fx||{}, parts=[], ms=moneyScale(), ns=decisionNegScale(d);
  function adjVal(v, isDebt){ return (v<0 || (isDebt&&v>0)) ? v*ns : v; }
  function money(lab,v,isDebt){ if(v){ var av=adjVal(v,isDebt)*ms; parts.push(lab+' '+(av>0?'+':'−')+fmtK(Math.abs(av))); } }
  function pts(lab,v){ if(v){ var av=adjVal(v,false); parts.push(lab+' '+(av>0?'+':'−')+Math.round(Math.abs(av)*10)/10); } }
  money('كاش',fx.cash,false); money('ديون',fx.debt,true); money('مستحقات',fx.receivable,false);
  pts('معنويات',fx.morale); pts('سمعة',fx.rep); pts('جودة',fx.quality);
  pts('رضا',fx.sat); pts('ثقة مجلس',fx.trust); pts('حصة',fx.share);
  if(fx.emp) parts.push('فريق '+(fx.emp>0?'+':'−')+Math.abs(fx.emp));
  if(o.chance!=null) parts.push('نجاح '+Math.round(o.chance*100)+'%');
  if(o.later) parts.push('أثر مؤجل بعد '+o.later.days+' يوم: '+deltaSummary(o.later.fx,true));
  if(o.laterList) o.laterList.forEach(function(item){ parts.push('مؤجل بعد '+item.days+' يوم: '+deltaSummary(item.fx,true)); });
  if(o.conditionalLater) parts.push('مؤجل مشروط: علاقة ≥'+o.conditionalLater.threshold+' ← بعد '+o.conditionalLater.strong.days+' يوم '+deltaSummary(o.conditionalLater.strong.fx,true)+'؛ أضعف ← بعد '+o.conditionalLater.weak.days+' يوم '+deltaSummary(o.conditionalLater.weak.fx,true));
  return parts.length?parts.join(' · '):'من غير تكلفة فورية، بس التأجيل له تمن';
}
function renderInbox(){
  var badge = document.getElementById('inboxBadge');
  var total=S.inbox.length+S.telegraphs.length;
  badge.style.display = total? '' : 'none';
  badge.textContent = total;
  var el = document.getElementById('inbox');
  if(!total){
    el.innerHTML = '<div class="inbox-empty">الأجندة فاضية دلوقتي. القطاعات شغالة والمشاكل الجاية في الطريق. استغل الهدوء في اجتماع فريق أو زيارة موقع أو وقت عائلة.</div>';
    return;
  }
  var work=S.life.phase==='work' && !S.scenario;
  function agendaRow(d, early){
    var sec=sectorOf(sectorOfDept(d.dept));
    var left=early?Math.max(0,d.warnUntil-S.day):d.deadline-S.day;
    var here=presentInSector(sec.id);
    return '<article class="agenda-row">'
      + '<div class="body"><h4>'+esc(d.title)+'</h4>'
      + '<p>'+(early?'إشارة مبكرة — تدخل في الاجتماع أرخص 20% · تبقى أزمة بعد '+left+' يوم'
                    :'قرار مستني حسمك · مهلة '+left+' يوم'+(d.snoozed?' · مؤجل ×'+d.snoozed:'')+(d.escalated?' · متصعّد وأغلى 25%':''))
      + '<br>الاجتماع: <b style="color:var(--ink)">'+esc(sec.name)+'</b> مع '+esc(d.from)+'</p></div>'
      + '<button type="button" class="btn small" data-agenda-sector="'+sec.id+'"'+(work?'':' disabled')+'>'
      + (here?'انت في الاجتماع — احسم فوق':work?'امشِ لاجتماع '+esc(sec.short):'الاجتماع في وقت الشغل')
      + '</button></article>';
  }
  var sorted=S.inbox.slice().sort(function(a,b){ return eventPriority(b)-eventPriority(a); });
  el.innerHTML = S.telegraphs.map(function(d){ return agendaRow(d,true); }).join('')
    + sorted.map(function(d){ return agendaRow(d,false); }).join('');
  var btns=el.querySelectorAll('[data-agenda-sector]');
  for(var i=0;i<btns.length;i++) btns[i].addEventListener('click', function(){
    goSector(this.getAttribute('data-agenda-sector'));
    document.getElementById('world').scrollIntoView({behavior:'smooth',block:'center'});
  });
}
function renderCalendar(){
  var dt = dateOf(S.day), s=S.sector;
  var items = [];
  function nextDayOfMonth(dom){
    var diff = dom - dt.d;
    if(diff<=0) diff += 30;
    return diff;
  }
  var qp=ensureQuarterPlan(), dueBoard=syncBoardReviewQueue();
  if(dueBoard.length) items.push({in:0,label:'جلسة مجلس مستحقة (يوم '+dueBoard[0]+')',amt:null});
  else items.push({in:Math.max(0,qp.nextBoardDay-S.day+1),label:'جلسة مجلس الإدارة يوم '+qp.nextBoardDay,amt:null});
  items.push({in:nextDayOfMonth(25), label:'مرتبات الفريق ('+S.employees+' موظف — بدون مرتبك)', amt:-Math.max(0,payroll()-S.personal.monthlySalary)});
  items.push({in:nextDayOfMonth(1), label:'إيجار ومصروفات ثابتة', amt:-s.rent});
  if(S.debt>0) items.push({in:nextDayOfMonth(15), label:'قسط بنك (فائدة + أصل)', amt:-(monthlyInterest()+Math.min(S.debt,S.debt*.012+8000))});
  items.push({in:Math.max(1, Math.round(s.recvDays*.6)), label:'تحصيلات متوقعة من العملاء', amt:S.receivables*.5});
  items.push({in:nextDayOfMonth(30), label:'يوم 30: مرتبك كرئيس تنفيذي لمحفظتك الشخصية', amt:S.personal.monthlySalary});
  items.push({in:nextDayOfMonth(30), label:'يوم 30: مصروفات عائلة من مالك الشخصي', amt:-householdMonthly()});
  if(personalInstallments()>0) items.push({in:nextDayOfMonth(10), label:'أقساط عربية/بيت شخصية', amt:-personalInstallments()});
  S.personal.obligations.forEach(function(ob){
    items.push({in:Math.max(0,ob.dueDay-S.day), label:'رد سحب مالك لخزينة الشركة', amt:-ob.amount});
  });
  S.projects.forEach(function(p){
    if(p.daysLeft>0 && p.daysLeft<=45) items.push({in:p.daysLeft, label:'تسليم: '+p.name, amt:p.value});
  });
  S.inbox.forEach(function(d){
    items.push({in:Math.max(0,d.deadline-S.day), label:'مهلة قرار: '+d.title, amt:null});
  });
  S.delayed.forEach(function(e){
    var dueDay=e.dueDay==null?e.day:e.dueDay, delta=e.delta||e.fx;
    items.push({in:Math.max(0,dueDay-S.day), label:'أثر مؤجل يوم '+dueDay+': '+e.originChoice, amt:delta&&delta.cash?delta.cash:null});
  });
  items.sort(function(a,b){return a.in-b.in;});
  document.getElementById('calendar').innerHTML = items.slice(0,7).map(function(it){
    return '<div class="cal-item"><span class="when">'+(it.in===0?'النهارده':'بعد '+it.in+' يوم')+'</span>'
      + '<span>'+esc(it.label)+'</span>'
      + (it.amt!=null? '<span class="amt '+(it.amt>=0?'up':'down')+'">'+(it.amt>=0?'+':'')+fmtK(it.amt)+'</span>' : '')
      + '</div>';
  }).join('');
}
function drawChart(){
  var c = document.getElementById('chart');
  var ctx = c.getContext('2d');
  var rect = c.getBoundingClientRect();
  var cssW = Math.max(280, rect.width || 600);
  var cssH = Math.max(120, rect.height || 150);
  var dpr = Math.min(2, window.devicePixelRatio || 1);
  if(c.width !== Math.round(cssW*dpr) || c.height !== Math.round(cssH*dpr)){
    c.width = Math.round(cssW*dpr);
    c.height = Math.round(cssH*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);
  var W=cssW,H=cssH,pad=22;
  ctx.clearRect(0,0,W,H);
  var h = S.history;
  ctx.strokeStyle='rgba(147,165,188,.18)'; ctx.lineWidth=1;
  for(var g=0;g<4;g++){ var y=pad+g*(H-2*pad)/3; ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(W-pad,y);ctx.stroke(); }
  if(h.length<2){
    ctx.fillStyle='#9a8c76'; ctx.font='14px "Readex Pro",system-ui'; ctx.textAlign='center';
    ctx.fillText('الرسم هيظهر بعد أول شهرين من الإدارة', W/2, H/2);
    return;
  }
  var max=0,min=0;
  h.forEach(function(x){ max=Math.max(max,x.cash,x.rev,x.debt); min=Math.min(min,x.cash); });
  if(max===min) max=min+1;
  function X(i){ return pad + i*(W-2*pad)/(h.length-1); }
  function Y(v){ return H-pad - (v-min)/(max-min)*(H-2*pad); }
  // zero line
  ctx.strokeStyle='rgba(221,138,118,.4)'; ctx.setLineDash([6,6]);
  ctx.beginPath(); ctx.moveTo(pad,Y(0)); ctx.lineTo(W-pad,Y(0)); ctx.stroke(); ctx.setLineDash([]);
  function line(key,color){
    ctx.strokeStyle=color; ctx.lineWidth=3; ctx.lineJoin='round'; ctx.beginPath();
    h.forEach(function(x,i){ if(i===0) ctx.moveTo(X(i),Y(x[key])); else ctx.lineTo(X(i),Y(x[key])); });
    ctx.stroke();
    var last=h[h.length-1];
    ctx.fillStyle=color; ctx.beginPath(); ctx.arc(X(h.length-1),Y(last[key]),5,0,7); ctx.fill();
  }
  line('debt','#dd8a76'); line('rev','#9dbb7a'); line('cash','#e0a33e');
  ctx.fillStyle='#bdb09c'; ctx.font='11px "IBM Plex Mono",monospace'; ctx.textAlign='right';
  ctx.fillText(fmtK(max), W-pad, pad-6);
}
function renderDate(){
  var sn = seasonNumber();
  var dayInS = (S.awaitingSeasonTransition || S.day === (sn*360+1)) ? 360 : dayInSeasonOf(S.day);
  var dt = dateOf(dayInS);
  document.getElementById('dateMain').textContent = 'اليوم '+dt.d+' · شهر '+dt.m;
  document.getElementById('dateSub').textContent = 'الموسم '+sn+' · شهر '+dt.m+' من 12';
  document.getElementById('yearFill').style.width = clamp(dayInS/360*100,0,100)+'%';
}
function renderAll(){
  if(!S) return;
  if(typeof SceneRouter!=='undefined') SceneRouter.sync(); // fresh props after every decision/tick
  renderDate(); renderLife(); renderPersonalWallet(); renderStage(); renderKpis(); renderMap(); renderProjects(); renderInbox(); renderCalendar(); renderChars(); renderRoadmap(); drawChart(); renderLog(); renderCausalLedger();
}

/* ============================ LIVING WORLD: YOUR LIFE ============================ */
var LOOKS = [
  {name:'بليزر كحلي', jacket:'#24457e', pants:'#232a36', skin:'#d99e73', hair:'#1c1712'},
  {name:'جاكيت أصفر', jacket:'#f2b33d', pants:'#26324a', skin:'#c98a5e', hair:'#2b2118'},
  {name:'أخضر هادي', jacket:'#2e8b6e', pants:'#334155', skin:'#a96b43', hair:'#0f0d0b'},
  {name:'عنابي', jacket:'#9b3d54', pants:'#2b2f3a', skin:'#e8b48c', hair:'#4a2c1a'}
];
var selectedLook = 0;
function renderLooks(){
  var bar = document.getElementById('lookBar');
  if(!bar) return;
  var html = '<span class="lab">شكلك</span>';
  LOOKS.forEach(function(l,i){
    html += '<button type="button" class="look-btn'+(i===selectedLook?' sel':'')+'" data-look="'+i+'" title="'+l.name+'" aria-label="'+l.name+'" style="background:'+l.jacket+'"><i style="background:'+l.hair+'"></i></button>';
  });
  bar.innerHTML = html;
  var btns = bar.querySelectorAll('.look-btn');
  for(var i=0;i<btns.length;i++) btns[i].addEventListener('click', function(){
    selectedLook = parseInt(this.getAttribute('data-look'),10); renderLooks();
  });
}

var PLACES = {
  home:{x:318,y:458,gx:2.65,gy:3.72,label:'البيت'},
  company:{x:530,y:460,gx:8.55,gy:3.78,label:'الشركة'},
  site1:{x:778,y:460,gx:8.75,gy:9.72,label:'موقع العمل 1'},
  site2:{x:958,y:460,gx:2.65,gy:9.72,label:'موقع العمل 2'}
};
var PHASE_INFO = {
  morning:{clock:'08:00', label:'الصبح في البيت', title:'صباح في البيت',
    scene:'صحيت في بيتك مع زوجتك والأطفال. اختار تبدأ يومك إزاي قبل ما الشركة تاخدك.'},
  work:{clock:'10:30', label:'يوم الشغل', title:'في قلب الشغل',
    scene:'الموظفين شغالين والمواقع بتتحرك والعملاء داخلين. هتروح فين بنفسك النهارده؟ وجودك بيفرق.'},
  weekend:{clock:'10:00', label:'قصة الإجازة', title:'يوم إجازة',
    scene:'النهاردة إجازة. العائلة مستنية قرارك: يومهم ولا يوم الشركة؟'},
  evening:{clock:'19:30', label:'مساء البيت', title:'رجعت البيت',
    scene:'رجعت لزوجتك والأطفال. الشركة لسه بتنادي من الموبايل — هتختار مين الليلة؟'},
  night:{clock:'22:00', label:'الليل', title:'الليل في البيت',
    scene:'البيت هدي والشبابيك منورة بنور دافي. شوف حصيلة يومك، وبعدين نام وابدأ اليوم اللي بعده.'}
};
function bump(key, delta){
  /* Diminishing returns near the ceiling: bot runs pinned every soft
     stat at 100 by mid-year, which erased choice differences. */
  if(delta>0){
    var cap=key==='share'?60:100;
    delta*=clamp((cap-S[key])/60,0,1);
  }
  S[key] = clamp(S[key]+delta, 0, key==='share'?60:100);
}
function lifeFx(fx){
  /* Diminishing returns: family/energy/health gains and stress relief
     shrink near their ceilings, so the life loop cannot pin at 100. */
  for(var k in fx){
    var d=fx[k];
    if(k==='stress' && d<0) d*=clamp((S.life.stress+5)/70,.2,1);
    else if(d>0) d*=clamp((105-S.life[k])/70,.2,1);
    S.life[k] = clamp(S.life[k]+d, 0, 100);
  }
}
var LIFE_ACTIONS = {
  morning:[
    {id:'coffee', place:'home', title:'قهوة وفطار مع العائلة', desc:'نص ساعة بيت حقيقية قبل ما الشركة تاخدك. مرة واحدة في اليوم.', fx:'عائلة +6 · طاقة +6 · ضغط −6', say:'صباح الخير يا أحلى ناس',
     apply:function(){ S.life.coffeeToday=true; lifeFx({family:6,energy:6,stress:-6}); return 'شربت القهوة وفطرت مع عائلتك على مهلك. مزاجك أهدى، والبيت حاسس إنك موجود مش مجرد ضيف.'; }},
    {id:'numbers', place:'home', title:'راجع الأرقام قبل ما تنزل', desc:'كاش ومستحقات والتزامات الأسبوع على مكتبك في البيت.', fx:'جودة قرار +1 · ضغط +4', say:'السيولة محتاجة عين صاحية',
     apply:function(){ bump('quality',1); lifeFx({stress:4,energy:-2});
       return 'راجعت الأرقام: الكاش <b>'+fmtK(S.cash)+'</b>، المستحقات <b>'+fmtK(S.receivables)+'</b>، مرتبات الشهر <b>'+fmtK(payroll())+'</b>. داخل الشركة وانت عارف الخريطة.'; }},
    {id:'exercise', place:'home', title:'رياضة ونوم كويس', desc:'جسمك هو أول شركة بتديرها. اهتم بيه.', fx:'طاقة +8 · صحة +4 · ضغط −5', say:'يوم جديد، طاقة جديدة',
     apply:function(){ lifeFx({energy:8,health:4,stress:-5,family:-1}); return 'اتحركت ونشطت. طاقتك أعلى وقراراتك النهارده هتبقى أصفى.'; }},
    {id:'early', place:'company', title:'انزل الشركة بدري', desc:'أول واحد يوصل. الفريق بيلاحظ، والبيت كمان بيلاحظ.', fx:'معنويات +2 · جودة +1.5 · عائلة −3', say:'أنا وصلت… يلا نشتغل',
     apply:function(){ bump('morale',2); bump('quality',1.5); lifeFx({energy:-3,family:-3});
       return 'وصلت قبل الكل ولفّيت على المكاتب. حضورك بدري رفع معنويات الفريق.'; }}
  ],
  work:[
    {id:'team', place:'company', sector:'hr', hours:3, fxLabel:'معنويات ↑', title:'اجتماع الفريق في الموارد البشرية', desc:'اسمع الناس اللي شايلة الشركة على كتفها.', fx:'معنويات +2.5 · ضغطك −2 · طاقة −7', say:'قولولي إيه اللي معطلكم',
     apply:function(){ bump('morale', S.morale<45?3.5:2.5); lifeFx({stress:-2});
       return 'قعدت مع الفريق وسمعت المشاكل من مصدرها. المعنويات عليت، وبعض المشاكل اتحلت قبل ما تكبر.'; }},
    {id:'inspect', place:'site1', sector:'projects', hours:2, fxLabel:'صحة موقع ↑', title:'نزول تفتيش موقع بنفسك', desc:'انزل الموقع: خامات وعمال وتقدم حقيقي مش تقارير. مرة واحدة في اليوم.', fx:'جودة +1 · صحة موقع +5 · تقدم +0.25% · حضور يقلل خطر التأخير · طاقة −7', say:'ورّوني الشغل على الطبيعة',
     apply:function(){
       S.life.inspectedSiteToday=true; S.life.visitedSiteDay=S.day;
       var worst=null;
       S.projects.forEach(function(p){ if(!worst || p.health<worst.health) worst=p; });
       bump('quality',1);
       if(worst){ worst.health=clamp(worst.health+5,0,100); worst.progress=clamp(worst.progress+.25,0,100);
         return 'فتّشت <b>'+esc(worst.name)+'</b> بنفسك: تقدم '+worst.progress.toFixed(1)+'%، صحة '+Math.round(worst.health)+'، وساحة الخامات '+Math.round(S.materialsLevel)+'%'+(S.materialsLevel<35?' — <b>الخامات ناقصة فعلًا</b> وهتبطئ الشغل لو ما اتعالجتش.':'.')+' حضورك بنفسك قلّل خطر التأخير لأيام جاية.'; }
       return 'فتّشت المواقع. مفيش شغل جاري كفاية — دي إشارة خطر للمبيعات.'; }},
    {id:'clients', place:'company', sector:'sales', hours:3, fxLabel:'رضا عملاء ↑', title:'مقابلة العملاء في المبيعات', desc:'عميل بيقابل المدير العام بنفسه بيحس إنه مهم.', fx:'رضا +2 · سمعة +1 · طاقة −7', say:'أهلًا بيك في شركتنا',
     apply:function(){ bump('sat',2); bump('rep',1); bump('share',.05);
       return 'قابلت عملاء وسمعت شكواهم ووعودك ليهم بقت التزام شخصي. الرضا والسمعة اتحركوا.'; }},
    {id:'cashdesk', place:'company', sector:'fin', hours:3, fxLabel:'تحصيل ↑', title:'اجتماع تحصيل في المالية', desc:'اقعد مع الحسابات وكلّم العملاء المتأخرين بنفسك.', fx:'تحصيل فوري من المستحقات · طاقة −7', say:'المستحقات دي لازم تتحرك',
     apply:function(){ var amt=Math.min(S.receivables*.18, Math.round(S.sector.baseRev*.03));
       S.cash+=amt; S.receivables-=amt;
       addLog('قعدت مع الحسابات وكلّمت العملاء بنفسك: اتحصّل <b>'+fmtK(amt)+'</b> من المستحقات.','good');
       return 'مكالماتك الشخصية حرّكت <b>'+fmtK(amt)+'</b> من المستحقات للكاش. السيولة اتنفست.'; }},
    {id:'materials', place:'company', sector:'warehouse', hours:2, fxLabel:'خامات ↑', title:'طلبية خامات من المخازن', desc:'املأ ساحة الخامات قبل ما الشغل يقف. الفاتورة تستحق بعد 8 أيام، قبل تحصيل المستخلص.', fx:'خامات +45 · فاتورة −62 ألف بعد 8 أيام · طاقة −7', say:'هاتوا الخامات قبل ما نقف',
     apply:function(){ S.materialsLevel=clamp(S.materialsLevel+45,0,100); S.materialsCooldown=S.day+20;
       scheduleDelayedEffect({dueDay:S.day+8,delta:{cash:-62000},msg:'فاتورة خامات طلبتها بنفسك: المورد يستحق قبل ما العميل يدفع المستخلص.',originDecisionId:'materials-order-'+S.day,originTitle:'طلبية خامات الموقع',originChoice:'طلبية خامات يدوية',originDay:S.day});
       return 'طلبت خامات وساحة الموقع بقت <b>'+Math.round(S.materialsLevel)+'%</b>. الفاتورة 62 ألف مجدولة بعد 8 أيام في سجل السببية.'; }}
  ],
  evening:[
    {id:'dinner', place:'home', title:'عشاء عائلي في البيت', desc:'اقفل موبايل الشغل وارجع بني آدم على السفرة.', fx:'عائلة +9 · ضغط −9 · طاقة +6 قبل النوم', say:'أنا رجعت… والشغل بره الباب',
     apply:function(){ S.life.dinnerToday=true; lifeFx({family:9,stress:-9,energy:6,health:2});
       return 'اتعشيت مع عائلتك من غير موبايل شغل. البيت استعادك، وبكره هتدخل الشركة بدماغ أصفى.'; }},
    {id:'sleep', place:'home', title:'نوم بدري وإنهاء اليوم', desc:'بطاريتك مش لا نهائية، والشركة محتاجاك صاحي.', fx:'طاقة +26 · ضغط −10 · صحة +3 · ملخص نهاية يوم', say:'محتاج أنام بدري النهارده',
     apply:function(){ S.life.sleptToday=true; lifeFx({energy:26,stress:-10,health:3,family:2});
       return 'اخترت النوم بدري بدل سهرة شغل. الاسترداد قرار إداري، مش كسل.'; }},
    {id:'latework', place:'company', title:'سهرة شغل في الشركة', desc:'المكتب فاضي والمشاكل واضحة. تنقذ بكره وتدفع من صحتك وعائلتك.', fx:'جودة +2 · تحصيل إضافي · طاقة −14 · عائلة −5', say:'لسه في شغل لازم يخلص',
     apply:function(){ var amt=Math.min(S.receivables, Math.round(S.sector.baseRev*.05));
       S.cash+=amt; S.receivables-=amt; bump('quality',2);
       lifeFx({energy:-14,family:-5,stress:6,health:-2});
       addLog('سهرت في الشركة وخلّصت ملفات متراكمة وحصّلت <b>'+fmtK(amt)+'</b>. البيت نام من غيرك.','');
       return 'سهرت وخلّصت اللي كان هيعطّل بكره وحصّلت <b>'+fmtK(amt)+'</b>. بس جسمك وعائلتك دفعوا التمن.'; }},
    {id:'study', place:'home', title:'ذاكر إدارة أعمال بالليل', desc:'نظرية واحدة تربطها بيومك. كل 3 ليالي مذاكرة تفتح بطاقة نظرية.', fx:'تقدم نحو بطاقة نظرية · جودة +1', say:'النظرية دي حصلت معايا النهارده',
     apply:function(){ S.life.study++; bump('quality',1); lifeFx({energy:6,stress:2,family:-1});
       if(S.life.study%3===0){
         var locked=THEORIES.filter(function(t){ return !S.theories[t.id]; });
         if(locked.length){ var t=pick(locked); unlockTheory(t.id);
           return 'ربطت مذاكرتك بيومك وفتحت بطاقة نظرية: <b>'+esc(t.name)+'</b>. دي إدارة أعمال بالممارسة فعلًا.'; }
       }
       return 'ذاكرت وربطت النظرية بقرار أخدته النهارده. ليلة مذاكرة '+S.life.study+' في رصيدك.'; }}
  ]
};
/* ---- Story pools: morning / evening / Friday / Saturday ----
   Rotated with fatigue (last 6 stories avoided) and weighted by family,
   stress, energy and cash, so the same 3 scenes never repeat daily. */
function storyCashTight(){ return S.cash<payroll()*.8; }
var STORY_POOLS = {
morning:[
 {id:'m-breakfast',title:'فطار على السفرة',scene:'زوجتك حطت الفطار والأطفال بيتنافسوا مين يقعد جنبك. موبايل الشغل بينوّر على الترابيزة.',
  choices:[
   {title:'فطار كامل مع الزوجة والأطفال',desc:'الموبايل مقلوب، وانت حاضر فعلًا.',fx:'عائلة +7 · طاقة +6 · ضغط −6',say:'صباح الخير يا أحلى ناس',apply:function(){lifeFx({family:7,energy:6,stress:-6});return 'فطرت مع زوجتك والأطفال على مهلك. البيت حس إنك موجود، ودماغك أهدى قبل معركة الشركة.';}},
   {title:'قهوة سريعة وخروج',desc:'الشركة ما بتستناش، والبيت هيستنى… كالعادة.',fx:'عائلة −4 · وصول بدري · معنويات +2',say:'لازم أنزل دلوقتي',apply:function(){lifeFx({family:-4,stress:3});bump('morale',2);return 'شربت قهوتك واقف ونزلت. وصلت بدري، بس الأطفال لوّحوا من الشباك.';}},
   {title:'فطار مع مراجعة أرقام السيولة',desc:'جسمك في البيت ودماغك في الحسابات.',fx:'ثقة مجلس +1.5 · ضغط +5 · عائلة −2',say:'السيولة محتاجة عين صاحية',apply:function(){bump('trust',1.5);lifeFx({stress:5,family:-2});return 'راجعت الكاش والمستحقات على الفطار: كاش '+fmtK(S.cash)+' ومستحقات '+fmtK(S.receivables)+'. داخل الشركة عارف الخريطة، والبيت حس بغيابك وانت قاعد.';}}]},
 {id:'m-kid-school',title:'الأطفال والمدرسة',scene:'ابنك نسي مشروع المدرسة وبنتك عايزاك توصلها بنفسك النهاردة. والاجتماع الأول 9:30.',
  choices:[
   {title:'وصّل الأطفال بنفسك',desc:'ربع ساعة في العربية تساوي عندهم كتير.',fx:'عائلة +8 · طاقة −2 · تأخير بسيط',say:'يلا بينا، أنا السواق النهاردة',apply:function(){lifeFx({family:8,energy:-2,stress:-3});return 'وصلت الأطفال وحكوا لك عن المدرسة طول الطريق. وصلت الشركة متأخر ربع ساعة وقلبك أخف.';}},
   {title:'سيب التوصيل لزوجتك وانزل',desc:'الاجتماع ما بيستناش.',fx:'عائلة −5 · ضغط +3',say:'عندي اجتماع مهم',apply:function(){lifeFx({family:-5,stress:3});return 'نزلت للاجتماع وزوجتك شالت الصباح كله لوحدها. الأطفال سألوا: بابا راح فين؟';}},
   {title:'ساعد في مشروع المدرسة بسرعة',desc:'عشر دقائق تركيز تنقذ اليوم الدراسي.',fx:'عائلة +6 · طاقة −3',say:'هنخلصه سوا بسرعة',apply:function(){lifeFx({family:6,energy:-3});return 'خلصتوا المشروع سوا على السفرة. ابنك دخل المدرسة فخور، وانت دخلت الشركة متأخر شوية ومبسوط.';}}]},
 {id:'m-tired',title:'صحيت مكسر',scene:'نومك كان متقطع ودماغك تقيلة. زوجتك بتقول: «انت مش آلة».',cond:function(){return S.life.energy<45;},
  choices:[
   {title:'رياضة خفيفة ودش وفطار',desc:'تشغيل الجسم قبل تشغيل الشركة.',fx:'طاقة +10 · صحة +4 · ضغط −5',say:'يوم جديد، طاقة جديدة',apply:function(){lifeFx({energy:10,health:4,stress:-5});return 'اتحركت وفطرت كويس. الطاقة رجعت وقراراتك النهارده أصفى.';}},
   {title:'قهوة مضاعفة وانزل',desc:'كافيين بدل نوم، كالعادة.',fx:'طاقة +4 مؤقتًا · ضغط +5 · صحة −2',say:'قهوة تانية وهبقى تمام',apply:function(){lifeFx({energy:4,stress:5,health:-2});return 'القهوة شغّلتك، بس جسمك عارف إن دي سلفة هتتسدد بالليل.';}},
   {title:'فوّض أول اجتماع ونام ساعة زيادة',desc:'ثقة في فريقك وراحة لجسمك.',fx:'طاقة +12 · تفويض + · معنويات +2',say:'الفريق يقدر يبدأ من غيري',apply:function(){lifeFx({energy:12,stress:-6,family:3});bump('morale',2);bumpAxis('delegation',4);return 'نمت ساعة زيادة والفريق بدأ الاجتماع من غيرك ونجح. التفويض مش غياب، ده بناء قيادات.';}}]},
 {id:'m-cash-news',title:'رسالة المدير المالي',scene:'رسالة قبل الفطار: «الكاش ضيق والمرتبات قربت». زوجتك شافت وشك اتغير.',cond:storyCashTight,
  choices:[
   {title:'طمّن البيت وافطر معاهم',desc:'القلق ما يتنقلش على السفرة.',fx:'عائلة +6 · ضغط −4',say:'كله هيتحل، يلا نفطر',apply:function(){lifeFx({family:6,stress:-4});return 'قفلت الموبايل وفطرت مع عائلتك. الأزمة لسه موجودة، بس ما سرقتش الصباح.';}},
   {title:'اتصل بالمدير المالي من البيت',desc:'حل بدري قبل ما الأزمة تكبر.',fx:'ثقة +2 · ضغط +6 · عائلة −3',say:'قولي الأرقام بالظبط',apply:function(){bump('trust',2);lifeFx({stress:6,family:-3});bumpAxis('risk',-2);return 'مكالمة صباحية حطت خطة سيولة قبل ما توصل الشركة. زوجتك كمّلت الفطار مع الأطفال لوحدها.';}},
   {title:'انزل الشركة فورًا',desc:'السيولة الحمراء ما بتستناش فطار.',fx:'عائلة −6 · معنويات +2 · ضغط +5',say:'لازم أكون هناك دلوقتي',apply:function(){lifeFx({family:-6,stress:5});bump('morale',2);return 'نزلت فورًا. الفريق شافك أول واحد، والبيت شاف ضهرك وانت خارج.';}}]},
 {id:'m-wife-talk',title:'كلام زوجتك',scene:'زوجتك بتقول بهدوء: «بقالنا كتير ما اتكلمناش بجد. الشغل واخدك مننا».',cond:function(){return S.life.family<55;},
  choices:[
   {title:'اقعد واسمعها للآخر',desc:'نص ساعة صدق قبل الشركة.',fx:'عائلة +10 · ضغط −5',say:'عندك حق، احكيلي',apply:function(){lifeFx({family:10,stress:-5});return 'سمعتها من غير دفاع. الكلام وجع شوية وريّح كتير، ووعدتها بعشاء حقيقي النهاردة.';}},
   {title:'وعد سريع وخروج',desc:'«النهاردة هرجع بدري»… زي كل مرة؟',fx:'عائلة −3 · ضغط +4',say:'النهاردة هرجع بدري، وعد',apply:function(){lifeFx({family:-3,stress:4});return 'وعدت ورجعت للشغل. الوعد ده بقى دين عليك الليلة.';}},
   {title:'احجز خروجة للعائلة الجمعة',desc:'خطة ملموسة بدل وعود.',fx:'عائلة +7 · محفظة شخصية −4 آلاف',say:'الجمعة دي بتاعتكم',apply:function(){lifeFx({family:7});payPersonal(4000);return 'حجزت خروجة عائلية للجمعة من محفظتك الشخصية. الأطفال احتفلوا من دلوقتي، وزوجتك ابتسمت بجد.';}}]},
 {id:'m-quiet',title:'صباح هادي',scene:'البيت هادي، الأطفال لسه بيصحوا، والشمس داخلة من الشباك. يوم شغل عادي… لو في حاجة اسمها عادي.',
  choices:[
   {title:'قهوة في البلكونة مع زوجتك',desc:'عشر دقائق هدوء قبل الزحمة.',fx:'عائلة +6 · ضغط −6 · طاقة +4',say:'الهدوء ده نعمة',apply:function(){lifeFx({family:6,stress:-6,energy:4});return 'قهوة البلكونة مع زوجتك شحنتك بهدوء. نزلت الشركة وانت بني آدم مش ماكينة.';}},
   {title:'راجع جدول اليوم وخطط',desc:'أولويات واضحة من الصباح.',fx:'جودة +1.5 · ضغط −2',say:'النهاردة هنركز على الأهم',apply:function(){bump('quality',1.5);lifeFx({stress:-2});return 'رتبت أولوياتك: موقع، تحصيل، فريق. اليوم بقى له خريطة.';}},
   {title:'انزل بدري ولف على المواقع',desc:'حضورك بدري بيفرق مع العمال.',fx:'معنويات +3 · طاقة −4 · عائلة −2',say:'صباح الشغل يا رجالة',apply:function(){bump('morale',3);lifeFx({energy:-4,family:-2});S.life.visitedSiteDay=S.day;return 'وصلت الموقع مع أول وردية. العمال حسوا إن المدير شايف تعبهم.';}}]},
 {id:'m-kid-sick',title:'طفل تعبان',scene:'بنتك سخنة شوية وزوجتك قلقانة. الدكتور متاح الصبح بس، والشركة مستنياك.',
  choices:[
   {title:'روح الدكتور معاهم',desc:'الشغل يستنى، بنتك لا.',fx:'عائلة +9 · طاقة −4 · ضغط −3',say:'صحتها أهم من أي اجتماع',apply:function(){lifeFx({family:9,energy:-4,stress:-3});return 'الدكتور طمّنكم: دور برد بسيط. بنتك نامت في حضنك في العربية، وزوجتك حسّت إنها مش لوحدها.';}},
   {title:'زوجتك تروح وانت الشركة',desc:'تقسيم أدوار عملي… ومؤلم شوية.',fx:'عائلة −6 · ضغط +6',say:'طمنيني أول بأول',apply:function(){lifeFx({family:-6,stress:6});return 'قعدت في الاجتماع ودماغك عند الدكتور. كل رسالة من زوجتك كانت بتوقف قلبك ثانية.';}},
   {title:'اشتغل من البيت الصبح',desc:'مكالمات ومتابعة من جنب بنتك.',fx:'عائلة +5 · جودة −1 · ضغط +2',say:'هشتغل من هنا النهاردة',apply:function(){lifeFx({family:5,stress:2});bump('quality',-1);bumpAxis('delegation',3);return 'تابعت الشغل من البيت وبنتك نايمة جنبك. إنتاجية أقل، وإنسانية أكتر.';}}]},
 {id:'m-good-news',title:'خبر حلو الصبح',scene:'رسالة من عميل: «الشغل عجبنا وعايزين نكبر التعاقد». الأطفال بيحتفلوا معاك على الفطار.',cond:function(){return S.rep>62;},
  choices:[
   {title:'احتفل مع العائلة ووعد بعشاء',desc:'النجاح يتحتفل بيه في البيت الأول.',fx:'عائلة +7 · طاقة +5',say:'النجاح ده بتاعنا كلنا',apply:function(){lifeFx({family:7,energy:5,stress:-4});return 'البيت احتفل قبل الشركة. وعدت بعشاء الليلة، والوعد ده بقى حافز ليومك.';}},
   {title:'انزل اقفل التعاقد فورًا',desc:'الفرص ما بتستناش.',fx:'حصة +0.4 · عائلة −3',say:'هنقفل التعاقد النهاردة',apply:function(){bump('share',.4);lifeFx({family:-3});bumpAxis('risk',3);return 'نزلت تقفل التعاقد وانت في قمة حماسك. الشركة كبرت، والاحتفال اتأجل.';}},
   {title:'كافئ الفريق برسالة شكر',desc:'النجاح بتاعهم كمان.',fx:'معنويات +4 · عائلة +3',say:'الفريق يستاهل الشكر',apply:function(){bump('morale',4);lifeFx({family:3});bumpAxis('people',-3);return 'بعت شكر للفريق من على سفرة الفطار. المعنويات عليت قبل ما اليوم يبدأ.';}}]}
],
evening:[
 {id:'e-dinner',title:'رجعت البيت',scene:'زوجتك مجهزة العشاء والأطفال بيجروا عليك عند الباب. موبايل الشغل بيرن في جيبك.',
  choices:[
   {title:'عشاء عائلي والموبايل مقفول',desc:'ارجع بني آدم على السفرة.',fx:'عائلة +10 · ضغط −9 · طاقة +5',say:'أنا رجعت… والشغل بره الباب',apply:function(){S.life.dinnerToday=true;lifeFx({family:10,stress:-9,energy:5,health:2});return 'اتعشيت مع زوجتك والأطفال من غير موبايل. حكوا لك عن يومهم، والبيت استعادك.';}},
   {title:'عشاء سريع ورد على المكالمات',desc:'نص حاضر ونص في الشركة.',fx:'عائلة +2 · ضغط +3',say:'ثواني بس أرد على دي',apply:function(){S.life.dinnerToday=true;lifeFx({family:2,stress:3});return 'قعدت على السفرة جسمك بس. الأطفال بطلوا يحكوا بعد تاني مكالمة.';}},
   {title:'سهرة شغل في الشركة',desc:'ملفات متراكمة تنقذ بكره وتتعبك.',fx:'جودة +2 · تحصيل إضافي · طاقة −14 · عائلة −7 · أوفرتايم',say:'لسه في شغل لازم يخلص',overtime:true,apply:function(){var amt=Math.min(S.receivables,Math.round(S.sector.baseRev*.05));S.cash+=amt;S.receivables-=amt;bump('quality',2);lifeFx({energy:-14,family:-7,stress:6,health:-2});addLog('سهرت في الشركة وحصّلت <b>'+fmtK(amt)+'</b>. البيت اتعشى من غيرك.','');return 'سهرت وخلصت اللي كان هيعطّل بكره وحصّلت '+fmtK(amt)+'. رجعت البيت والأطفال نايمين.';}}]},
 {id:'e-kids-play',title:'الأطفال عايزين يلعبوا',scene:'ابنك جايب الكورة وبنتك عايزة ترسم معاك. جسمك تعبان ودماغك لسه في الموقع.',
  choices:[
   {title:'العب معاهم نص ساعة',desc:'تعب الجسم يروح، والذكرى تفضل.',fx:'عائلة +9 · طاقة −3 · ضغط −8',say:'يلا نلعب، أنا الحكم',apply:function(){lifeFx({family:9,energy:-3,stress:-8});return 'لعبت ورسمت وضحكت. الأطفال ناموا مبسوطين، وانت نمت وقلبك أخف من دماغك.';}},
   {title:'قصة قبل النوم بس',desc:'حضور هادي على قد طاقتك.',fx:'عائلة +7 · ضغط −6 · طاقة +3',say:'كان يا ما كان…',apply:function(){lifeFx({family:7,stress:-6,energy:3});return 'قريت لهم قصة وناموا على صوتك. زوجتك قالت: «هما بيستنوا اللحظة دي كل يوم».';}},
   {title:'اعتذر وادخل تنام',desc:'بطاريتك خلصت فعلًا.',fx:'طاقة +14 · عائلة −5',say:'بابا تعبان النهاردة',apply:function(){lifeFx({energy:14,family:-5,stress:-4});return 'نمت بدري وجسمك شكرك. الأطفال فهموا… بس زعلوا شوية.';}}]},
 {id:'e-wife-time',title:'وقت الزوجة',scene:'الأطفال ناموا، وزوجتك عاملة شاي وقاعدة مستنياك. بقالكم كتير ما قعدتوش سوا.',
  choices:[
   {title:'شاي وكلام من غير شغل',desc:'شريكة حياتك مش مديرة مكتبك.',fx:'عائلة +10 · ضغط −8',say:'احكيلي عن يومك انتي',apply:function(){lifeFx({family:10,stress:-8});return 'قعدتوا تتكلموا عن كل حاجة إلا الشركة. رجعتوا أصحاب قبل ما تكونوا أهل بيت.';}},
   {title:'فضفض عن ضغط الشركة',desc:'هي أقرب حد يفهمك.',fx:'عائلة +6 · ضغط −10',say:'السيولة مضغوطة وأنا قلقان',apply:function(){lifeFx({family:6,stress:-10});return 'حكيت لها عن ضغط السيولة فشالت معاك الهم بكلمة وطبطبة. الحمل خف لما اتقسم.';}},
   {title:'افتح اللابتوب جنبها',desc:'قاعدين سوا… نظريًا.',fx:'جودة +1.5 · عائلة −6 · أوفرتايم',say:'هخلص حاجة صغيرة بس',overtime:true,apply:function(){bump('quality',1.5);lifeFx({family:-6,stress:4,energy:-8});return 'الشاي برد وانت في اللابتوب. زوجتك دخلت تنام لوحدها.';}}]},
 {id:'e-phone-crisis',title:'مكالمة أزمة بالليل',scene:'مهندس الموقع بيتصل: مشكلة في الموقع بكره الصبح هتكبر لو ما اتحلتش الليلة.',cond:function(){return S.inbox.length>0||S.materialsLevel<35;},
  choices:[
   {title:'حلها بمكالمة قصيرة وارجع لعائلتك',desc:'قرار سريع وحضور في البيت.',fx:'ضغط +4 · عائلة +4',say:'اعمل كذا وكذا، ونتقابل الصبح',apply:function(){lifeFx({stress:4,family:4});bumpAxis('delegation',3);return 'حليتها بمكالمة واثقة ورجعت للعشاء. التفويض اشتغل لأن فريقك عارف حدوده.';}},
   {title:'انزل الموقع بنفسك الليلة',desc:'وجودك يحلها أسرع… وياخد الليلة.',fx:'جودة +3 · طاقة −12 · عائلة −8 · أوفرتايم',say:'أنا جاي الموقع دلوقتي',overtime:true,apply:function(){bump('quality',3);lifeFx({energy:-12,family:-8,stress:5});S.life.visitedSiteDay=S.day;return 'نزلت الموقع بالليل وحليت المشكلة بعينك. رجعت بعد نص الليل والبيت نايم.';}},
   {title:'أجلها لبكره الصبح',desc:'مش كل أزمة تستاهل ليلتك.',fx:'عائلة +7 · ضغط +3 · مخاطرة موقع',say:'بكره الصبح أول حاجة',apply:function(){lifeFx({family:7,stress:3});var p=S.projects[0];if(p)p.health=clamp(p.health-3,0,100);return 'قفلت الموبايل وكمّلت ليلتك مع عائلتك. المشكلة استنتك الصبح أكبر شوية.';}}]},
 {id:'e-study',title:'مذاكرة إدارة أعمال',scene:'البيت هدي، وكتاب النظريات على المكتب. نظرية واحدة تربطها بيومك ممكن تغيّر قرار بكره.',
  choices:[
   {title:'ذاكر نظرية واربطها بيومك',desc:'كل 3 ليالي مذاكرة تفتح بطاقة نظرية.',fx:'تقدم نحو بطاقة · جودة +1',say:'النظرية دي حصلت معايا النهارده',apply:function(){S.life.study++;bump('quality',1);lifeFx({energy:-2,stress:-2,family:-1});if(S.life.study%3===0){var locked=THEORIES.filter(function(t){return !S.theories[t.id];});if(locked.length){var t=pick(locked);unlockTheory(t.id);return 'ربطت مذاكرتك بيومك وفتحت بطاقة: <b>'+esc(t.name)+'</b>. دي إدارة أعمال بالممارسة.';}}return 'ذاكرت وربطت النظرية بقرار أخدته النهارده. ليلة مذاكرة '+S.life.study+' في رصيدك.';}},
   {title:'وقت عائلة بدل المذاكرة',desc:'الكتاب يستنى، الأطفال لا.',fx:'عائلة +8 · ضغط −7',say:'النهاردة للبيت',apply:function(){S.life.dinnerToday=true;lifeFx({family:8,stress:-7,energy:4});return 'قفلت الكتاب وقعدت مع عائلتك. بعض الدروس بتتعلّم على السفرة مش في الكتب.';}},
   {title:'راجع أرقام بكره',desc:'تحضير يقلل مفاجآت الصبح.',fx:'ثقة +1.5 · ضغط +3 · أوفرتايم خفيف',say:'بكره محتاج خطة',overtime:true,apply:function(){bump('trust',1.5);lifeFx({stress:3,energy:-6,family:-3});return 'جهزت خطة بكره بالأرقام. نمت ودماغك مرتبة… والبيت نام قبلك.';}}]},
 {id:'e-exhausted',title:'راجع مهدود',scene:'دخلت البيت وانت مش قادر تقف. زوجتك شافتك وقالت: «اقعد، أنا هعمل كل حاجة».',cond:function(){return S.life.energy<40;},
  choices:[
   {title:'عشاء خفيف ونوم بدري',desc:'الاسترداد قرار إداري.',fx:'طاقة +16 · عائلة +5 · ضغط −8',say:'محتاج أنام بدري النهارده',apply:function(){S.life.dinnerToday=true;S.life.sleptToday=true;lifeFx({energy:16,family:5,stress:-8,health:3});return 'اتعشيت خفيف مع عائلتك ونمت بدري. جسمك كان بيصرخ وانت أخيرًا سمعته.';}},
   {title:'سهرة شغل رغم التعب',desc:'الشركة فوق الجسم… لحد إمتى؟',fx:'جودة +2 · طاقة −16 · عائلة −7 · خطر احتراق',say:'هكمل غصب عني',overtime:true,apply:function(){bump('quality',2);lifeFx({energy:-16,family:-7,stress:9,health:-3});return 'كملت شغل وانت مهدود. الإنتاجية كانت ضعيفة والثمن غالي: ده طريق الاحتراق.';}},
   {title:'فوّض بكره لفريقك وارتاح',desc:'ثقة تنقذك وتنقذهم.',fx:'طاقة +10 · تفويض + · معنويات +3',say:'بكره بتاعكم يا فريق',apply:function(){lifeFx({energy:10,stress:-7,family:6});bump('morale',3);bumpAxis('delegation',5);return 'بعت خطة بكره لفريقك ونمت مطمئن. الشركة اللي تعيش من غير صاحبها يوم، تعيش سنين.';}}]},
 {id:'e-family-plan',title:'خطة العائلة',scene:'زوجتك والأطفال بيخططوا لإجازة الجمعة: خروجة ولا زيارة أهل ولا يوم بيت؟',
  choices:[
   {title:'شارك في التخطيط ووعد بالحضور',desc:'وعد ملموس يفرّح البيت كله.',fx:'عائلة +8 · ضغط −5',say:'الجمعة دي بتاعتنا',apply:function(){lifeFx({family:8,stress:-5});return 'خططتوا للجمعة سوا والأطفال عدّوا الأيام. الوعد بقى دين حلو عليك.';}},
   {title:'سيب التخطيط لزوجتك',desc:'«اعملوا اللي يعجبكم».',fx:'عائلة −2',say:'أي حاجة هتبسطكم',apply:function(){lifeFx({family:-2});return 'زوجتك خططت لوحدها. الأطفال حسوا إن حماسك ناقص.';}},
   {title:'حذّرهم إن الشغل ممكن يبوّظها',desc:'صدق مؤلم بدري.',fx:'عائلة −5 · ضغط +3',say:'مش عايز أوعد وأخلف',apply:function(){lifeFx({family:-5,stress:3});return 'كنت صادق، بس البيت نام زعلان. الشركة بتسرق حتى التوقعات.';}}]},
 {id:'e-late-home',title:'رجعت متأخر',scene:'الساعة عدت 9 والبيت هادي. العشاء اتشال والأطفال ناموا. زوجتك سايبة لك طبق في التلاجة.',cond:function(){return !!S.life.workedOvertimeToday;},
  choices:[
   {title:'كل لوحدك وادخل نام بهدوء',desc:'ليلة عدت، بكره تعويض.',fx:'طاقة +8 · عائلة −3',say:'بكره هعوضهم',apply:function(){lifeFx({energy:8,family:-3,stress:-3});return 'أكلت لوحدك في مطبخ هادي. الطبق كان حلو، والوحدة كانت مرة.';}},
   {title:'صحّي زوجتك واعتذر واتكلموا',desc:'اعتذار صادق يصلّح كتير.',fx:'عائلة +6 · ضغط −5',say:'آسف إني اتأخرت تاني',apply:function(){lifeFx({family:6,stress:-5});return 'اعتذرت من قلبك وسمعتك. ما صلّحش الليلة، بس صلّح حاجة أهم.';}},
   {title:'كمّل شغل من البيت',desc:'الأوفرتايم بيجر أوفرتايم.',fx:'جودة +1.5 · طاقة −10 · عائلة −6',say:'لسه مخلصتش',overtime:true,apply:function(){bump('quality',1.5);lifeFx({energy:-10,family:-6,stress:5});return 'كملت شغل لحد نص الليل. الشركة كسبت ساعة، والبيت خسر ليلة.';}}]}
],
friday:[
 {id:'f-outing',title:'جمعة: خروجة عائلية',scene:'الجمعة إجازتك الرئيسية. الأطفال صاحيين بدري من الحماس وزوجتك بتسأل: «هنروح فين النهاردة؟»',
  choices:[
   {title:'خروجة كاملة: حديقة وغداء بره',desc:'يوم عائلة بجد من أوله لآخره.',fx:'عائلة +14 · طاقة +6 · محفظة شخصية −9 آلاف · ضغط −12',say:'النهاردة يومكم يا أبطال',apply:function(){payPersonal(9000);lifeFx({family:14,energy:6,stress:-12,health:3});return 'يوم كامل بره من مالك الشخصي: لعب وضحك وغداء. الأطفال ناموا في العربية من التعب الحلو، وانت شحنت بطارية الأسبوع.';}},
   {title:'خروجة قصيرة وراحة في البيت',desc:'توازن بين العائلة وجسمك.',fx:'عائلة +10 · طاقة +10 · محفظة شخصية −4 آلاف',say:'خروجة حلوة ونرجع نرتاح',apply:function(){payPersonal(4000);lifeFx({family:10,energy:10,stress:-9});return 'خروجة قصيرة من محفظتك الشخصية وبعدها راحة في البيت. العائلة مبسوطة وجسمك شاكرك.';}},
   {title:'اعتذر واشتغل من البيت',desc:'الإجازة تتسرق تاني؟',fx:'جودة +2 · عائلة −12 · ضغط +6 · أوفرتايم',say:'عندي شغل ما يستناش',overtime:true,apply:function(){bump('quality',2);lifeFx({family:-12,stress:6,energy:-8});return 'قعدت على اللابتوب والأطفال بيلعبوا حواليك. الجمعة عدت وانت ما كنتش فيها.';}}]},
 {id:'f-family-visit',title:'جمعة: زيارة الأهل',scene:'أهلك وأهل زوجتك مستنيين زيارة الجمعة. الأطفال متحمسين لبيت جدتهم.',
  choices:[
   {title:'زيارة كاملة وغداء عائلي',desc:'صلة رحم وضحك وذكريات.',fx:'عائلة +13 · ضغط −10 · محفظة شخصية −5 آلاف',say:'يلا على بيت جدتكم',apply:function(){payPersonal(5000);lifeFx({family:13,stress:-10,energy:4});return 'غداء عائلي كبير من مالك الشخصي والأطفال اتدلعوا. رجعت البيت وقلبك مليان.';}},
   {title:'زيارة قصيرة وباقي اليوم راحة',desc:'واجب وراحة في يوم واحد.',fx:'عائلة +9 · طاقة +9',say:'زيارة حلوة ونرتاح بعدها',apply:function(){lifeFx({family:9,energy:9,stress:-8});return 'زرتوا الأهل ورجعتوا ترتاحوا. يوم متوازن نادر.';}},
   {title:'أجّل الزيارة عشان الشغل',desc:'الأهل هيزعلوا، والشركة هتكسب؟',fx:'عائلة −10 · جودة +2 · أوفرتايم',say:'الأسبوع الجاي إن شاء الله',overtime:true,apply:function(){lifeFx({family:-10,stress:5,energy:-7});bump('quality',2);return 'أجلت الزيارة واشتغلت. أمك قالت «ربنا يعينك» بصوت زعلان.';}}]},
 {id:'f-rest',title:'جمعة: يوم راحة',scene:'جسمك بيطلب هدنة. زوجتك بتقول: «النهاردة مفيش منبهات ولا اجتماعات».',
  choices:[
   {title:'نوم وفطار متأخر وفيلم عائلي',desc:'راحة حقيقية مع العائلة.',fx:'طاقة +18 · عائلة +11 · ضغط −13',say:'النهاردة يوم الراحة',apply:function(){lifeFx({energy:18,family:11,stress:-13,health:4});return 'نمت وفطرت متأخر واتفرجتوا على فيلم سوا. جسمك وبيتك اتشحنوا.';}},
   {title:'رياضة ووقت زوجة',desc:'صحة وعلاقة في يوم واحد.',fx:'طاقة +12 · صحة +6 · عائلة +9',say:'يومنا أنا وانتي',apply:function(){lifeFx({energy:12,health:6,family:9,stress:-10});return 'رياضة وقهوة مع زوجتك من غير أطفال شوية. رجعتوا لبعض.';}},
   {title:'راجع خطط الشركة بهدوء',desc:'تفكير استراتيجي من غير ضغط.',fx:'جودة +2 · ثقة +2 · عائلة −4',say:'تفكير هادي بس',apply:function(){bump('quality',2);bump('trust',2);lifeFx({family:-4,stress:-2});bumpAxis('risk',-2);return 'فكرت في الشركة بهدوء وطلعت بخطة. بس الجمعة نقصت حتة.';}}]},
 {id:'f-emergency',title:'جمعة: طارئ شغل',scene:'مكالمة من الموقع: مشكلة كبيرة والعميل غاضب. الأطفال لابسين ومستنيين الخروجة.',cond:function(){return S.inbox.some(function(d){return d.urgent;})||S.materialsLevel<30;},
  choices:[
   {title:'فوّض فريقك وكمل إجازتك',desc:'ثقة اتبنت لأيام زي دي.',fx:'عائلة +11 · تفويض + · مخاطرة صغيرة',say:'الفريق يقدر، أنا واثق',apply:function(){lifeFx({family:11,stress:-6});bumpAxis('delegation',6);bump('morale',3);return 'فريقك حل المشكلة من غيرك وكملت يومك مع عائلتك. دي شركة بتعيش من غير صاحبها.';}},
   {title:'انزل حلها وارجع بسرعة',desc:'نص يوم شغل ونص عائلة.',fx:'جودة +3 · عائلة −6 · طاقة −9 · أوفرتايم',say:'ساعتين وارجع لكم',overtime:true,apply:function(){bump('quality',3);lifeFx({family:-6,energy:-9,stress:5});S.life.visitedSiteDay=S.day;return 'حليت المشكلة بنفسك ورجعت متأخر. الخروجة بقت عشاء سريع.';}},
   {title:'أجل الحل للسبت',desc:'الإجازة خط أحمر… والمشكلة تكبر؟',fx:'عائلة +9 · ضغط +5 · موقع يتأثر',say:'السبت أول حاجة',apply:function(){lifeFx({family:9,stress:5});var p=S.projects[0];if(p)p.health=clamp(p.health-4,0,100);return 'حميت إجازتك والمشكلة استنتك أكبر يوم السبت.';}}]},
 {id:'f-kids-day',title:'جمعة الأطفال',scene:'الأطفال عاملين خطة: ملاهي أو بحر أو لعب في البيت. زوجتك بتضحك: «القرار عند بابا».',
  choices:[
   {title:'نفذ خطة الأطفال كاملة',desc:'يومهم هم، وانت ضيف الشرف.',fx:'عائلة +15 · محفظة شخصية −8 آلاف · طاقة −2 · ضغط −11',say:'النهاردة انتوا المديرين',apply:function(){payPersonal(8000);lifeFx({family:15,energy:-2,stress:-11});return 'الأطفال قادوا اليوم وانت نفذت من محفظتك الشخصية. ضحكهم كان أعلى من أي تقرير نجاح.';}},
   {title:'يوم لعب في البيت وطبخ سوا',desc:'بساطة تصنع ذكريات.',fx:'عائلة +12 · طاقة +6 · محفظة شخصية −2 ألف',say:'هنطبخ ونلعب سوا',apply:function(){payPersonal(2000);lifeFx({family:12,energy:6,stress:-10});return 'طبختوا ولعبتوا في البيت من مصروفك الشخصي. المطبخ اتبهدل والقلوب اتملت.';}},
   {title:'خروجة قصيرة وشغل خفيف بعدها',desc:'حل وسط عملي.',fx:'عائلة +6 · جودة +1.5',say:'خروجة وبعدين شغل بسيط',apply:function(){lifeFx({family:6,stress:-4,energy:-4});bump('quality',1.5);return 'خروجة قصيرة وبعدها ساعة شغل. الأطفال رضيوا بنص اليوم.';}}]},
 {id:'f-couple',title:'جمعة الزوجة',scene:'الأطفال عند جدتهم، والبيت هادي. زوجتك بتقول: «بقالنا شهور ما خرجناش لوحدنا».',
  choices:[
   {title:'خروجة زوجية كاملة',desc:'استثمار في أهم شراكة في حياتك.',fx:'عائلة +14 · ضغط −12 · محفظة شخصية −6 آلاف',say:'النهاردة أنا وانتي بس',apply:function(){payPersonal(6000);lifeFx({family:14,stress:-12,energy:5});return 'خرجتوا لوحدكم من محفظتك الشخصية واتكلمتوا وضحكتوا زي زمان. الشراكة دي هي أساس كل نجاح.';}},
   {title:'يوم بيت هادي سوا',desc:'راحة وكلام وقهوة.',fx:'عائلة +11 · طاقة +12',say:'بيتنا أحلى مكان',apply:function(){lifeFx({family:11,energy:12,stress:-11});return 'يوم هادي في البيت مع زوجتك. بطاريتكم اتشحنت سوا.';}},
   {title:'استغل الهدوء في الشغل',desc:'بيت فاضي = مكتب مثالي؟',fx:'جودة +2.5 · عائلة −11 · أوفرتايم',say:'فرصة أخلص الملفات',overtime:true,apply:function(){bump('quality',2.5);lifeFx({family:-11,stress:4,energy:-7});return 'خلصت ملفات كتير وخسرت يوم نادر مع زوجتك. هي ما قالتش حاجة، وده أصعب.';}}]}
],
saturday:[
 {id:'s-light',title:'سبت أخف',scene:'السبت يوم أخف: لا اجتماعات كاملة ولا إجازة كاملة. العائلة في البيت والشركة على وضع هادي.',
  choices:[
   {title:'صباح عائلي وشغل خفيف ساعتين',desc:'توازن السبت المثالي.',fx:'عائلة +8 · جودة +1.5 · طاقة +4',say:'سبت هادي ومتوازن',apply:function(){lifeFx({family:8,energy:4,stress:-6});bump('quality',1.5);return 'فطرت مع عائلتك وخلصت شغل خفيف. السبت عدى من غير ما يسرقك.';}},
   {title:'يوم عائلة كامل تاني',desc:'إجازة ممتدة تشحنك للأسبوع.',fx:'عائلة +12 · طاقة +12 · ضغط −11',say:'السبت كمان بتاعكم',apply:function(){lifeFx({family:12,energy:12,stress:-11,health:3});return 'يوم عائلة تاني كامل. هتدخل الأحد وانت إنسان جديد.';}},
   {title:'يوم شغل كامل في الشركة',desc:'سبت الشغل يكسب أسبوع… ويخسر بيت.',fx:'جودة +3 · معنويات −2 · عائلة −10 · أوفرتايم',say:'السبت ده للشركة',overtime:true,apply:function(){bump('quality',3);bump('morale',-2);lifeFx({family:-10,energy:-11,stress:6});return 'اشتغلت السبت كله. الشركة تقدمت، والبيت حس إن الإجازة يوم واحد بس.';}}]},
 {id:'s-errands',title:'سبت المشاوير',scene:'طلبات بيت ومشاوير أطفال وحاجات مؤجلة من الأسبوع. زوجتك معاها قائمة طويلة.',
  choices:[
   {title:'اخلص المشاوير مع العائلة',desc:'مشاوير تتحول لخروجة.',fx:'عائلة +9 · طاقة −3 · محفظة شخصية −5 آلاف',say:'يلا نخلص القائمة سوا',apply:function(){payPersonal(5000);lifeFx({family:9,energy:-3,stress:-5});return 'خلصتوا المشاوير سوا من مالك الشخصي وضحكتوا في الطريق. البيت بقى جاهز للأسبوع.';}},
   {title:'سيب المشاوير لزوجتك وارتاح',desc:'راحتك على حسابها؟',fx:'طاقة +10 · عائلة −7',say:'أنا مهدود، معلش',apply:function(){lifeFx({energy:10,family:-7});return 'ارتحت وزوجتك شالت اليوم كله. جسمك شكرك وضميرك لا.';}},
   {title:'مشاوير سريعة وباقي اليوم بيت',desc:'إنجاز وراحة.',fx:'عائلة +7 · طاقة +7',say:'نخلص بسرعة ونرجع',apply:function(){lifeFx({family:7,energy:7,stress:-7});return 'خلصتوا الأساسي ورجعتوا ترتاحوا في البيت. سبت عملي وحنين.';}}]},
 {id:'s-site-visit',title:'سبت الموقع الهادي',scene:'الموقع شغال بوردية خفيفة. زيارة سبت هادية ممكن تكشف مشاكل من غير زحمة الأسبوع.',
  choices:[
   {title:'زيارة موقع قصيرة مع الأطفال',desc:'أطفالك يشوفوا شغل بابا.',fx:'جودة +2 · عائلة +6 · طاقة −5',say:'تعالوا شوفوا بابا بيبني إيه',apply:function(){bump('quality',2);lifeFx({family:6,energy:-5});S.life.visitedSiteDay=S.day;return 'الأطفال لبسوا خوذ صغيرة وشافوا الموقع. فخرهم بيك كان يستاهل المشوار.';}},
   {title:'زيارة موقع لوحدك وتركيز',desc:'تفتيش هادي وعميق.',fx:'جودة +3 · عائلة −5 · طاقة −7',say:'تفتيش على رواقة',apply:function(){bump('quality',3);lifeFx({family:-5,energy:-7});S.life.visitedSiteDay=S.day;var p=S.projects[0];if(p)p.health=clamp(p.health+4,0,100);return 'فتشت الموقع بهدوء وكشفت ملاحظات مهمة. البيت استناك على الغداء.';}},
   {title:'لا موقع النهاردة',desc:'السبت للبيت.',fx:'عائلة +10 · طاقة +10 · ضغط −10',say:'الموقع يستنى الأحد',apply:function(){lifeFx({family:10,energy:10,stress:-10});return 'قفلت باب الشغل وقضيت السبت مع عائلتك. الموقع ما وقعش.';}}]},
 {id:'s-prep-week',title:'تحضير الأسبوع',scene:'بكره الأحد وبداية أسبوع شغل. تحضير هادي النهاردة يقلل فوضى بكره.',
  choices:[
   {title:'ساعة تحضير وباقي اليوم عائلة',desc:'خطة أسبوع واضحة.',fx:'ثقة +2 · عائلة +6 · ضغط −4',say:'أسبوع منظم من أوله',apply:function(){bump('trust',2);lifeFx({family:6,stress:-4});return 'حضرت أسبوعك في ساعة وقضيت باقي السبت مع عائلتك. الأحد هيبدأ أهدى.';}},
   {title:'لا تحضير، راحة كاملة',desc:'الأحد يحلها.',fx:'طاقة +13 · عائلة +9',say:'النهاردة راحة بس',apply:function(){lifeFx({energy:13,family:9,stress:-11});return 'راحة كاملة من غير تفكير في الشغل. جسمك وعائلتك كسبوا.';}},
   {title:'شغل تحضيري طول اليوم',desc:'أوفرتايم مقنّع.',fx:'جودة +2.5 · عائلة −9 · أوفرتايم',say:'هجهز كل حاجة النهاردة',overtime:true,apply:function(){bump('quality',2.5);lifeFx({family:-9,energy:-10,stress:5});return 'حضرت كل حاجة وخسرت السبت. الأحد هيبدأ منظم وانت تعبان.';}}]},
 {id:'s-friends',title:'سبت الأصحاب',scene:'أصحابك القدام عاملين قعدة. بقالك شهور بتعتذر بسبب الشغل.',
  choices:[
   {title:'روح القعدة مع زوجتك',desc:'حياة اجتماعية ترجع لك توازنك.',fx:'عائلة +7 · ضغط −11 · طاقة +4',say:'وحشتوني يا رجالة',apply:function(){lifeFx({family:7,stress:-11,energy:4});return 'قعدة أصحاب ضحكتك من قلبك. افتكرت إنك بني آدم قبل ما تكون رئيس تنفيذي.';}},
   {title:'اعتذر واقعد مع الأطفال',desc:'العائلة أولى النهاردة.',fx:'عائلة +10 · ضغط −8',say:'الأطفال أولى النهاردة',apply:function(){lifeFx({family:10,stress:-8,energy:6});return 'قضيت السبت مع أطفالك. الأصحاب فهموا، والأطفال كسبوا.';}},
   {title:'اعتذر واشتغل',desc:'الاعتذار بقى عادة.',fx:'جودة +2 · عائلة −6 · ضغط +4 · أوفرتايم',say:'معلش، الشغل ضاغط',overtime:true,apply:function(){bump('quality',2);lifeFx({family:-6,stress:4,energy:-8});return 'اعتذرت تاني واشتغلت. الأصحاب بطلوا يعزموا بنفس الحماس.';}}]}
]};
function poolForPhase(phase){
  if(phase==='morning') return STORY_POOLS.morning;
  if(phase==='evening') return STORY_POOLS.evening;
  if(phase==='weekend') return isFriday(S.day)?STORY_POOLS.friday:STORY_POOLS.saturday;
  return null;
}
function currentStory(){
  var L=S.life, pool=poolForPhase(L.phase);
  if(!pool) return null;
  var key=S.day+'|'+L.phase;
  if(L.storyKey===key && L.storyId){
    for(var i=0;i<pool.length;i++) if(pool[i].id===L.storyId) return pool[i];
  }
  /* Fresh story instance: shuffle display order once, keep it all phase. */
  L.storyOrder=null;
  var recent=L.recentStories||[];
  var cands=pool.filter(function(st){ return recent.indexOf(st.id)<0; });
  if(!cands.length) cands=pool.slice();
  // state-conditioned stories jump the queue; otherwise rotate by day
  var conditioned=cands.filter(function(st){ return st.cond && st.cond(); });
  var chosen=conditioned.length?conditioned[S.day%conditioned.length]
    : cands[(S.day*3+L.phase.length)%cands.length];
  L.storyKey=key; L.storyId=chosen.id;
  L.storyOrder=shuffledCopy(chosen.choices.map(function(c,i){ return i; }));
  return chosen;
}
function storyChoiceAt(story, displayIdx){
  var order=(S.life.storyOrder && S.life.storyOrder.length===story.choices.length)
    ? S.life.storyOrder : story.choices.map(function(c,i){ return i; });
  return story.choices[order[displayIdx]];
}

var worldInfoHtml = '';
var lastLifePhase = '', lastTravelKey = '';
function fmtHour(h){
  var hh=Math.floor(h), mm=Math.round((h-hh)*60);
  if(mm===60){hh++;mm=0;}
  var suffix=hh<12?'ص':'م', h12=hh%12; if(h12===0)h12=12;
  return h12+':'+(mm<10?'0':'')+mm+' '+suffix;
}
function snapshotDayStart(){
  var L=S.life;
  L.dayStart={day:S.day,cash:S.cash,morale:S.morale,rep:S.rep,family:L.family,
    energy:L.energy,stress:L.stress,progress:S.projects[0]?S.projects[0].progress:0,
    materials:S.materialsLevel};
  L.todayChoices=[]; L.workedOvertimeToday=false; L.weekendWorkBoost=false; L.sector='ceo';
  L.actionsDoneToday={};
  L.actionOrder=shuffledCopy(LIFE_ACTIONS.work.map(function(a,i){ return i; }));
}
function enterPhase(phase){
  var L=S.life;
  L.phase=phase;
  if(phase==='morning'){ L.hour=8; L.location='home'; }
  else if(phase==='work'){ L.hour=Math.max(L.hour,10.5); L.location='company'; L.sector='ceo'; }
  else if(phase==='weekend'){ L.hour=10; L.location='home'; }
  else if(phase==='evening'){ L.hour=Math.max(L.hour,19.5); L.location='home'; L.sector='ceo'; }
  else if(phase==='night'){ L.hour=22; L.location='home'; }
  L.view=SceneRouter.routeForPhase(phase); SceneRouter.enter(L.view); // work=company sectors, else home
  if(phase==='work' && typeof setOfficeCeoSector==='function') setOfficeCeoSector('ceo', true);
  setAvatarTarget(L.location);
  lastLifePhase=''; lastTravelKey='';
}
function advanceTime(hrs){
  var L=S.life, before=L.hour;
  L.hour=Math.min(22,L.hour+hrs);
  if(L.hour>20 && (L.phase==='work')) L.workedOvertimeToday=true;
  var ot=Math.max(0,L.hour-20)-Math.max(0,before-20);
  if(ot>0 && L.phase==='work') lifeFx({energy:-5*ot, family:-3*ot, stress:4*ot});
  // Clock alone never skips a story choice: it only closes the workday.
  if(L.phase==='work' && L.hour>=18) enterPhase('evening');
}
/* One story choice per home phase; it is the only way forward. */
function doStoryChoice(idx){
  if(!S || S.over || S.scenario) return;
  var L=S.life, story=currentStory();
  if(!story) return;
  var act=storyChoiceAt(story,idx); if(!act) return;
  if(act.overtime) L.workedOvertimeToday=true;
  if(L.phase==='weekend' && act.overtime) L.weekendWorkBoost=true;
  var result=act.apply()||'';
  L.recentStories=(L.recentStories||[]).concat([story.id]).slice(-6);
  L.todayChoices.push(story.title+': '+act.title);
  L.lastAction=result.replace(/<[^>]+>/g,'');
  worldInfoHtml=result;
  sayBubble(act.say,'avatar');
  if(L.phase==='morning') enterPhase(isWeekend(S.day)?'weekend':'work');
  else if(L.phase==='weekend') enterPhase('evening');
  else if(L.phase==='evening') enterPhase('night');
  renderAll();
  persistSave(true);
}
/* Sleep button: Daily Tick exactly once, then next morning. */
function sleepToNextDay(){
  var L=S.life;
  if(!S || S.over || L.phase!=='night' || L.sleeping) return;
  L.sleeping=true;
  var before={day:S.day,cash:S.cash,overtime:!!L.workedOvertimeToday,dinner:!!L.dinnerToday};
  // Sleep recovery depends on how the evening actually went (calibrated so chronic overtime leads to real fatigue)
  lifeFx({energy:before.overtime?8:21, stress:before.overtime?-2:-8, health:before.overtime?0:2,
          family:before.dinner?2:-1});
  var tick=null;
  if(!modalOpen) tick=tickDay();
  L.sleeping=false;
  if(S.over){ renderAll(); return; }
  if(S.over || S.awaitingSeasonTransition || modalOpen){ renderAll(); return; } /* season-end or board modal is open */
  L.daysLived=S.day; L.coffeeToday=false; L.dinnerToday=false; L.sleptToday=false;
  L.inspectedSiteToday=false; L.workedOvertimeToday=false; L.storyKey=''; L.storyId='';
  snapshotDayStart();
  enterPhase('morning');
  var trig=tick&&tick.delayedTriggered.length
    ? ' آثار مؤجلة استحقت وانت نايم: '+tick.delayedTriggered.map(function(e){return esc(deltaSummary(e.delta))+' — '+esc(e.msg);}).join(' · ')
    : '';
  var oblig=tick&&tick.obligations.length? ' التزامات خرجت: '+esc(tick.obligations.join(' · '))+'.':'';
  L.lastAction='صحيت في بيتك يوم '+weekdayOf(S.day)+(isFriday(S.day)?' — جمعة إجازة مع زوجتك والأطفال.':isSaturday(S.day)?' — سبت أخف.':'، والشركة اتحركت وانت نايم.');
  worldInfoHtml='<b>صباح يوم '+S.day+' ('+weekdayOf(S.day)+').</b> الكاش '+fmtK(before.cash)+' ← '+fmtK(S.cash)
    +' · سيولة ثابتة '+Math.floor(liquidityDays())+' يوم · متوقع 14 يوم '+fmtK(projectedCash(14))+'.'+oblig+trig
    +(before.overtime?' سهرك امبارح خصم من استرداد نومك.':' نومك كان في وقته فصحيت أصفى.');
  addLog('<b>يوم '+S.day+' ('+weekdayOf(S.day)+'):</b> صحيت في البيت. كاش '+fmtK(S.cash)+'، سيولة '+Math.floor(liquidityDays())+' يوم، متوقع 14 يوم '+fmtK(projectedCash(14))+'.','');
  renderAll();
  persistSave(true);
}
function revealPresence(place){
  // Being there reveals what reports hide, 5-7 days early
  if(place==='company'){
    S.life.visitedCompanyDay=S.day;
    var star=S.chars.star;
    if(S.cash<payroll()) return ' <b>شفتها بعينك:</b> المدير المالي متوتر — الكاش ما بيغطيش مرتبات شهر. دي إشارة بدري قبل أزمة يوم 25.';
    if(star && star.score<48) return ' <b>شفتها بعينك:</b> نجم الفريق بيقابل منافس في السر. لو ما اتكلمتش معاه قريب، الاستقالة جاية.';
    if(S.morale<45) return ' <b>شفتها بعينك:</b> المكاتب ساكتة زيادة عن اللزوم. المعنويات واقعة قبل ما تبان في أي تقرير.';
    return ' وجودك في الشركة رفع معنويات الناس اللي شافوك.';
  }
  if(place==='site1'||place==='site2'){
    var firstVisit=S.day-S.life.visitedSiteDay>3;
    S.life.visitedSiteDay=S.day;
    var p=S.projects[place==='site1'?0:1];
    if(p){
      p.health=clamp(p.health+3,0,100);
      if(p.daysLeft<0) return ' <b>شفتها بعينك:</b> الموقع متأخر والعميل غاضب. حضورك شدّ الفريق وقلّل خطر التأخير الجاي.';
      if(p.health<62) return ' <b>شفتها بعينك بدري:</b> خامات ناقصة وجودة بتتزحلق في '+esc(p.name)+'. لو ما جيتش، كانت هتبقى كارثة بعد أسبوع.';
      return ' جولتك في الموقع رفعت معنويات العمال'+(firstVisit?' وقلّلت خطر التأخير.':'.');
    }
  }
  if(place==='home' && S.life.family<38) return ' <b>شفتها بعينك:</b> البيت ساكت بزيادة. عائلتك حاسة إن الشركة خدتك منها.';
  return '';
}
function travelCost(from,to){
  if(from===to) return 0;
  var key=[from,to].sort().join('-');
  var base={'company-home':1,'company-site1':1,'company-site2':1.5,'home-site1':1.5,'home-site2':1.5,'site1-site2':1}[key]||1;
  var rush=(S.life.hour>=8&&S.life.hour<9.5)||(S.life.hour>=17&&S.life.hour<19.5);
  return clamp(base+(rush?.5:0),1,2);
}
function travelEnergyCost(hours){ return Math.round(hours*4); }
function isRushHour(){ return (S.life.hour>=8&&S.life.hour<9.5)||(S.life.hour>=17&&S.life.hour<19.5); }
function travelTo(place, infoHtml, free, stayCity){
  if(!S || !PLACES[place]) return;
  if(!free && !S.scenario && S.life.phase!=='work' && place!==S.life.location){
    toast(S.life.phase==='night'?'الليل للبيت والنوم — دوس «نام وابدأ اليوم اللي بعده».'
      :'كمّل اختيار '+(S.life.phase==='morning'?'الصباح':S.life.phase==='weekend'?'الإجازة':'المساء')+' الأول، وبعدين اتحرك.');
    return;
  }
  var from=S.life.location;
  var cost=free?0:travelCost(from,place);
  S.life.location = place;
  S.life.view = stayCity?'city':place; SceneRouter.enter(S.life.view);
  setAvatarTarget(place);
  var extra='';
  if(cost>0){
    var energyCost=travelEnergyCost(cost);
    lifeFx({energy:-energyCost, stress:Math.round(cost)});
    extra=' المشوار خد <b>'+cost+' ساعة</b> وطاقة <b>−'+energyCost+'</b>'+(isRushHour()?' (زحمة ذروة +0.5 ساعة)':'')+'.';
    advanceTime(cost);
  }
  extra+=revealPresence(place);
  if(infoHtml) worldInfoHtml = infoHtml+extra;
  else if(extra) worldInfoHtml = '<b>'+PLACES[place].label+'.</b>'+extra;
  lastTravelKey = '';
  renderLife();
  persistSave(true);
}
function setView(view){
  if(!S) return;
  SceneRouter.enter(view);
  S.life.view=view;
  lastTravelKey='';
  renderLife();
  persistSave(true);
}
function placeInfo(place){
  if(place==='home') return '<b>بيتك.</b> طاقتك '+Math.round(S.life.energy)+'%، علاقتك بعائلتك '+Math.round(S.life.family)+'%، وضغطك '+Math.round(S.life.stress)+'%. '+(S.life.family<35?'العائلة حاسة بغيابك — ده هيأثر على تركيزك.':S.life.energy<30?'انت مرهق. النوم مش رفاهية، ده قرار إداري.':'البيت هو محطة شحنك قبل معارك الشركة.');
  if(place==='company') return '<b>'+esc(S.name)+' — قطاعاتها الستة قدامك.</b> '+S.employees+' موظف، معنويات '+Math.round(S.morale)+'%. '+(totalAlertCount()? 'في <b>'+totalAlertCount()+' تنبيه</b> مستنيك في اجتماعات القطاعات.':'القطاعات هادية دلوقتي.')+(S.cash<0?' <b>الكاش بالسالب</b> — اجتماع المالية أولوية.':' الكاش '+fmtK(S.cash)+'.');
  var idx = place==='site1'?0:1, p = S.projects[idx];
  if(!p) return '<b>أرض فاضية.</b> مفيش شغل جاري هنا. زوّد التسويق أو اقبل عروض جديدة عشان الموقع يشتغل.';
  return '<b>'+esc(p.name)+'</b> — تقدم '+Math.round(p.progress)+'%، قيمة '+fmtK(p.value)+', '+(p.daysLeft<0?'<b>متأخر '+Math.abs(p.daysLeft)+' يوم</b> والغرامات شغالة.':'التسليم بعد '+p.daysLeft+' يوم.')+' صحة التنفيذ '+Math.round(p.health)+'%.';
}
/* ============================ SECTOR MEETINGS ============================
   Walking to a sector, sitting with its people and deciding there is
   the workday. Every act costs clock time and energy and leaves a
   visible reaction in the room; nothing is decided from a generic list. */
var sectorWalk = null; // {to, } while the CEO is visibly walking
function reducedMotion(){
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}
function presentInSector(sectorId){
  if(!S || S.life.phase!=='work') return false;
  if(S.life.location==='company' && S.life.view==='company' && S.life.sector===sectorId) return true;
  /* Ops/supply problems can also be settled on site, where they happen. */
  if((S.life.location==='site1'||S.life.location==='site2') &&
     (sectorId==='projects'||sectorId==='warehouse')) return true;
  return false;
}
function goSector(sectorId, silent){
  if(!S || S.over) return false;
  if(S.scenario){
    if(!silent) toast('كمّل خطوة اليوم 14 الأول — الاجتماع الجاي هيوديك لقطاعه بنفسه.');
    return false;
  }
  if(S.life.phase!=='work'){
    if(!silent) toast('اجتماعات القطاعات في وقت الشغل. كمّل اختيار '+(S.life.phase==='morning'?'الصباح':S.life.phase==='weekend'?'الإجازة':'المساء')+' الأول.');
    return false;
  }
  if(sectorWalk) return false;
  var sec=sectorOf(sectorId);
  if(S.life.location!=='company'){
    /* Come back from site/home/city first: the trip itself costs time. */
    travelTo('company', '<b>رجعت الشركة.</b> ماشي دلوقتي لقطاع '+esc(sec.name)+'.');
    if(S.life.phase!=='work') return false; /* trip ran into the evening */
  }
  S.life.view='company'; SceneRouter.enter('company');
  if(S.life.sector===sectorId){
    worldInfoHtml='<b>'+esc(sec.name)+'.</b> انت هنا أصلًا، والناس مستنياك على الطاولة.';
    lastLifePhase=''; renderLife(); persistSave(true);
    return true;
  }
  /* Non-blocking walk: update active sector immediately while the 3D CEO glides smoothly (~1.1s). */
  if(!silent && typeof __autoDirectedKey !== 'undefined'){
    if(typeof isBoardReviewDue === 'function' && isBoardReviewDue()) __autoDirectedKey = S.day + '|board';
    else if(S.inbox && S.inbox.length){
      var topDec = S.inbox.slice().sort(function(a,b){ return eventPriority(b) - eventPriority(a); })[0];
      __autoDirectedKey = S.day + '|dec|' + topDec.id;
    }
  }
  lifeFx({energy:-1});
  var from=sectorOf(S.life.sector);
  worldInfoHtml='<b>انتقلت من '+esc(from.name)+' إلى '+esc(sec.name)+'.</b> المشوار ربع ساعة من يومك.';
  if(typeof SFX!=='undefined') SFX.step();
  sectorWalk=null;
  S.life.sector=sectorId;
  setOfficeCeoSector(sectorId, reducedMotion());
  arriveSector(sectorId);
  advanceTime(.25);
  lastLifePhase=''; lastTravelKey='';
  renderAll(); persistSave(true);
  return true;
}
function arriveSector(sectorId){
  var sec=sectorOf(sectorId), dlg=sectorDialogue(sectorId);
  var nm=(typeof activeCharacterName==='function'&&sec.charId)?activeCharacterName(sec.charId):sec.leadShort;
  sayBubble(nm+': '+(alertCountForSector(sectorId)?'اقفل الباب يا ريس، في مستجد':'أهلًا بيك في '+sec.short),'avatar');
  worldInfoHtml='<b>وصلت '+esc(sec.name)+'.</b> '+esc(dlg.who)+': '+esc(dlg.text);
  lastLifePhase='';
}
function finishSectorWalk(){
  if(!sectorWalk) return;
  var to=sectorWalk.to; sectorWalk=null;
  if(!S || S.life.phase!=='work'){ renderAll(); return; }
  S.life.sector=to;
  arriveSector(to);
  renderAll(); persistSave(true);
}
function sectorFxLabel(text, good){
  var view=WORLD.officeInterior;
  if(!view.fx) view.fx=[];
  view.fx.push({text:text, sector:S.life.sector, life:2.6, good:good!==false});
  if(view.fx.length>4) view.fx.shift();
}
function meetingTimeLabel(hours){
  var start=S.life.hour, end=Math.min(22,start+hours);
  return fmtHour(start)+'–'+fmtHour(end)+(end>18?' · أوفرتايم':'');
}
function doMeetingChoice(decId, optIdx){
  if(!S || S.over || S.scenario || sectorWalk) return;
  var d=null;
  S.inbox.forEach(function(x){ if(x.id===decId) d=x; });
  if(!d) return;
  var sectorId=sectorOfDept(d.dept);
  if(!presentInSector(sectorId)){
    toast('القرار ده يتحسم في اجتماع '+sectorOf(sectorId).name+'، مش من بعيد. روح هناك بنفسك.');
    return;
  }
  var opt=d.opts[optIdx], title=d.title;
  lifeFx({energy:-3, stress:2});
  S.life.todayChoices.push('اجتماع '+sectorOf(sectorId).short+': '+opt.t);
  chooseOption(decId, optIdx); /* same economy, same effects as before */
  if(S.over) return;
  if(typeof SFX!=='undefined') SFX.cash();
  sectorFxLabel('اتحسم القرار ✓', true);
  sayBubble('اتفقنا. التنفيذ يبدأ دلوقتي','avatar');
  worldInfoHtml='<b>اجتماع '+esc(sectorOf(sectorId).name)+' خلص بقرار:</b> '+esc(opt.t)+' — في «'+esc(title)+'». الاجتماع خد ساعة من يومك وطاقة −3. '+worldInfoHtml;
  advanceTime(1);
  lastLifePhase='';
  renderAll(); persistSave(true);
}
function doMeetingSnooze(decId){
  if(!S || S.over || S.scenario || sectorWalk) return;
  var d=null;
  S.inbox.forEach(function(x){ if(x.id===decId) d=x; });
  if(!d) return;
  var sectorId=sectorOfDept(d.dept);
  if(!presentInSector(sectorId)){ toast('حتى التأجيل لازم تقوله للناس في اجتماع '+sectorOf(sectorId).name+'.'); return; }
  lifeFx({energy:-2});
  snoozeDecision(decId);
  if(S.over) return;
  sectorFxLabel('اتأجل الحسم', false);
  sayBubble('هنأجل… بس المهلة ثابتة','avatar');
  advanceTime(.5);
  lastLifePhase='';
  renderAll(); persistSave(true);
}
function doEarlyIntervention(decId){
  if(!S || S.over || S.scenario || sectorWalk) return;
  var d=null;
  S.telegraphs.forEach(function(x){ if(x.id===decId) d=x; });
  if(!d) return;
  var sectorId=sectorOfDept(d.dept);
  if(!presentInSector(sectorId)){ toast('التدخل المبكر معناه تحضر بنفسك في '+sectorOf(sectorId).name+'.'); return; }
  lifeFx({energy:-2});
  interveneEarly(decId);
  sectorFxLabel('تدخل مبكر −20%', true);
  sayBubble('شفتها بدري، هنحلها وهي صغيرة','avatar');
  advanceTime(.5);
  lastLifePhase='';
  renderAll(); persistSave(true);
}
function doBoardMeeting(){
  if(!S || S.over || S.scenario || sectorWalk) return;
  if(!presentInSector('ceo')){ toast('جلسة المجلس في مكتبك، على طاولة المجلس. ارجع مكتبك الأول.'); return; }
  if(!isBoardReviewDue()){ toast('مفيش جلسة مجلس مستحقة دلوقتي.'); return; }
  lifeFx({energy:-5, stress:3});
  S.life.todayChoices.push('جلسة مجلس الإدارة في مكتب المدير');
  sectorFxLabel('جلسة مجلس', true);
  S.life.hour=Math.min(17.75,S.life.hour+2);
  openBoardReviewSession();
  if(S.over) return;
  lastLifePhase='';
  renderAll(); persistSave(true);
}
function doSectorTalk(kind){
  /* Talking to your people: information in the room, no free economy. */
  if(!S || sectorWalk) return;
  var liq=liquiditySnapshot(), txt='';
  if(kind==='agenda'){
    var lines=COMPANY_SECTORS.map(function(sec){
      var n=alertCountForSector(sec.id), st=sectorStatus(sec.id);
      return esc(sec.name)+': '+(n?n+' تنبيه':'هادي')+' ('+(st.level==='ok'?'سليم':st.level==='warn'?'ضغط':'أزمة')+')';
    });
    txt='<b>أجندة القطاعات من مكتبك:</b> '+lines.join(' · ')+'. ابدأ بالأزمة، وسيب الهادي لآخر اليوم.';
  } else if(kind==='liquidity'){
    txt='<b>المدير المالي:</b> كاش '+fmtK(S.cash)+' · سيولة ثابتة '+Math.floor(liquidityDays())+' يوم ('+liqLevelAr(liq.level)+') · متوقع بعد 14 يوم '+fmtK(liq.projected14d)+' · مرتبات '+fmtK(payroll())+' · ديون '+fmtK(S.debt)+'. توزيع الأرباح '+(liq.level==='healthy'?'متاح بموافقة المجلس':'ممنوع والسيولة كده')+'.';
  } else if(kind==='star'){
    var star=S.chars.star;
    txt='<b>مدير الموارد البشرية:</b> '+esc(star.name)+' علاقته بينا '+Math.round(star.score)+'/100، والمعنويات العامة '+Math.round(S.morale)+'%. '+(star.score<48?'في عروض بره بتلف حواليه؛ اجتماع الفريق أو قرار ناس قريب هيفرق.':'مستقر دلوقتي، بس النجوم بتتخطف في صمت.');
  } else if(kind==='schedule'){
    txt='<b>م. سارة:</b> '+S.projects.map(function(pr){
      return esc(pr.name)+' '+Math.round(pr.progress)+'%'+(pr.daysLeft<0?' (متأخر '+Math.abs(pr.daysLeft)+' يوم)':' (تسليم بعد '+pr.daysLeft+' يوم)');
    }).join(' · ')+'. الجودة '+Math.round(S.quality)+'%.';
  } else if(kind==='market'){
    txt='<b>مدير المبيعات:</b> حصة '+S.share.toFixed(1)+'% · رضا '+Math.round(S.sat)+'% · سمعة '+Math.round(S.rep)+'% · منافس '+Math.round(S.competitor)+'%. العميل الكبير علاقته '+Math.round(S.chars.client.score)+'/100.';
  } else if(kind==='stock'){
    txt='<b>أمين المخزن:</b> خامات '+Math.round(S.materialsLevel)+'% · علاقة المورد '+Math.round(S.chars.supplier.score)+'/100. '+(S.materialsLevel<25?'الساحة خطر والصب ممكن يقف.':S.materialsLevel>=75?'الساحة مليانة، طلبية جديدة كاش مركون.':'المخزون يكفي شغل قريب، وطلبية في وقتها أرخص من طلبية طوارئ.');
  }
  if(txt){ worldInfoHtml=txt; sayBubble('تمام، الصورة وضحت','avatar'); renderLife(); }
}
function doLifeAction(id){
  if(!S || S.over || S.scenario || sectorWalk) return;
  if(S.life.phase!=='work'){ toast('اختيار القصة الأول، وبعدين الشغل.'); return; }
  var act=null;
  LIFE_ACTIONS.work.forEach(function(a){ if(a.id===id) act=a; });
  if(!act) return;
  /* The act happens in its sector, with its people — not from a menu. */
  if(id==='inspect'){
    if(S.life.location!=='site1' && S.life.location!=='site2'){
      if(!presentInSector('projects')){ toast('التفتيش يبدأ من اجتماع المشروعات أو من الموقع نفسه. روح المشروعات الأول.'); return; }
      travelTo('site1', '<b>نزلت من المشروعات لموقع العمل.</b> لابس الخوذة والسترة، والمهندس مستنيك عند الساحة.');
      if(S.life.phase!=='work') return;
    }
  } else if(!presentInSector(act.sector)){
    toast('«'+act.title+'» يتعمل في '+sectorOf(act.sector).name+' وبين ناسه. امشِ هناك الأول.');
    return;
  }
  if(!S.life.actionsDoneToday) S.life.actionsDoneToday={};
  if(S.life.actionsDoneToday[id]){ toast('عملت «'+act.title+'» النهارده خلاص. نوّع يومك بين القطاعات.'); return; }
  if(id==='materials' && S.materialsLevel>=75){ toast('ساحة الخامات مليانة ('+Math.round(S.materialsLevel)+'%). طلبية جديدة هتبقى كاش مركون.'); return; }
  if(id==='cashdesk' && S.receivables<20000){ toast('المستحقات صغيرة دلوقتي، مفيش حاجة تستاهل اجتماع تحصيل.'); return; }
  S.life.actionsDoneToday[id]=true;
  lifeFx({energy:-7, stress:3});
  if(S.life.energy<25) toast('طاقتك تحت 25%: قراراتك أخطر. المساء والنوم قربوا.');
  var hours=act.hours||3, when=meetingTimeLabel(hours);
  var result=act.apply()||'';
  S.life.todayChoices.push(act.title);
  S.life.lastAction=result.replace(/<[^>]+>/g,'');
  worldInfoHtml='<b>'+esc(act.title)+' ('+when+'):</b> '+result;
  sectorFxLabel(act.fxLabel||'خلص الاجتماع', true);
  sayBubble(act.say,'avatar');
  advanceTime(hours);
  if(S.life.phase==='work' && S.life.energy<20) toast('طاقتك واقعة ('+Math.round(S.life.energy)+'%). المساء في البيت بقى ضرورة مش رفاهية.');
  else if(S.life.phase==='work' && S.life.family<25) toast('عائلتك حاسة إن الشركة خدتك منها. التوازن مورد بيخلص.');
  lastLifePhase='';
  renderAll();
  persistSave(true);
}
/* ---- Day-14 acceptance scenario: one lived day, hour by hour ---- */
var SCENARIO_SECTORS = ['ceo','fin','hr','projects','ceo','warehouse','ceo'];
var SCENARIO_STEPS = [
 {place:'home', hour:8, title:'8:00 · البيت — قهوة عائلية',
  scene:'شريك حياتك: «ما تتأخرش النهاردة، متفقين نتعشى سوا 7:30». موبايلك بينوّر برسالة من المدير المالي: السيولة حمراء.',
  choices:[
   {title:'قهوة سريعة مع العائلة', desc:'نص ساعة بيت حقيقية قبل ما الشركة تاخدك.', fx:'عائلة +4 · طاقة +5 · خروج 8:30', say:'العشاء 7:30، وعد',
    apply:function(){ S.life.coffeeToday=true; lifeFx({family:4,energy:5}); return 'شربت القهوة مع عائلتك وخرجت 8:30. المشوار للمكتب نص ساعة في الزحمة وخصم من طاقتك.'; }},
   {title:'خروج فوري للشركة', desc:'السيولة ما بتستناش. البيت هيستنى… زي كل مرة.', fx:'عائلة −5 · ضغط +4 · وصول بدري', say:'لازم أنزل دلوقتي',
    apply:function(){ lifeFx({family:-5,stress:4,energy:-2}); bump('trust',1); return 'نزلت فورًا. وصلت بدري، بس وعد العشاء بقى أصعب من الأول.'; }},
   {title:'راجع الموبايل على الفطار', desc:'أرقام ورسائل وانت لسه في البيت.', fx:'ضغط +6 · عائلة −3 · صورة أوضح', say:'السيولة الثابتة 8 أيام بس?',
    apply:function(){ lifeFx({stress:6,family:-3}); bump('trust',1.5); return 'عرفت حجم أزمة السيولة قبل ما توصل. دماغك في الشركة وجسمك في البيت.'; }}
  ]},
 {place:'company', hour:9, title:'9:00 · قطاع المالية — مالي أحمر وكريم عند الشباك',
  scene:'المدير المالي بعلامة حمراء: مستخلص متأخر 120,000 والسيولة الثابتة 8 أيام (كاش 185,000 ÷ التزامات ثابتة 21,503/يوم = مرتبات وإيجار وفائدة ÷30، قبل التحصيل). تقدير المستخلص القادم 90,000 ج.م (نطاق 70,000–110,000). نقطة التعادل 84,000: لو القادم أكبر منها، فائدة السحب 18,000 أرخص من خصم مؤجل 10%؛ ولو أصغر، خصم التحصيل يكسب. علاقة المورد الآن 56/100، وحد مكسب التأجيل المتفاوض عليه 55. وعند الشباك كريم النجم في مكالمة متوترة.',
  choices:[
   {title:'خصم تحصيل 8% للمستخلص', desc:'العميل يدفع صافي 110,400 خلال يومين بدل 120,000 بعد أسابيع، لكنه سيطلب خصم 10% من المستخلص القادم المقدّر بـ90,000.', fx:'كاش +110,400 يوم 16 · كاش −9,000 وسمعة −1 يوم 55 · صافي 101,400 · طاقة −10 · ضغط +6', say:'هنخصم 8% ونتحرك', theory:'ccc',
    apply:function(){ var e=DAY14_ECONOMICS.receivable; lifeFx({energy:-10,stress:6});
      scheduleDelayedEffect({dueDay:S.day+e.discountDueInDays,delta:{cash:e.discountNet},msg:'المستخلص اتحصّل بعد خصم 8%: دخل 110,400 وأنقذ السيولة.',originDecisionId:'day14-collection-discount',originTitle:'مستخلص العميل المتأخر',originChoice:'خصم تحصيل 8%',originDay:S.day});
      scheduleDelayedEffect({dueDay:e.futureDiscountDueDay,delta:{cash:-e.futureDiscount,rep:-1},msg:'العميل طلب خصم 10% من المستخلص القادم المقدّر بـ90,000، فدفعت 9,000 ثمنًا لسابقة الخصم.',originDecisionId:'day14-collection-discount',originTitle:'مستخلص العميل المتأخر',originChoice:'خصم تحصيل 8%',originDay:S.day});
      S.scenario.flags.discount=true;
      return 'اتفقت على خصم 8%: <b>110,400</b> هتدخل يوم 16، و<b>−9,000</b> مجدولة يوم 55 (10% من التقدير المعروض 90,000). الصافي <b>101,400</b> من غير دين، لكن سابقة الخصم اتزرعت في سجل السببية.'; }},
   {title:'سحب على المكشوف', desc:'يدخل 120,000 الآن وتسدد 138,000 يوم 44؛ الفائدة 18,000، فيكون صافي قيمة المستخلص بعد الفائدة 102,000 من غير سابقة خصم.', fx:'كاش +120,000 وديون +120,000 الآن · كاش −138,000 وديون −120,000 يوم 44 · صافي بعد فائدة 102,000 · ثقة مجلس −2 · طاقة −8 · ضغط +8', say:'هنشتري وقت بالفايدة', theory:'wc',
    apply:function(){ var e=DAY14_ECONOMICS.receivable; lifeFx({energy:-8,stress:8}); S.cash+=e.overdraftPrincipal; S.debt+=e.overdraftPrincipal; bump('trust',-2);
      scheduleDelayedEffect({dueDay:e.overdraftDueDay,delta:{cash:-e.overdraftRepay,debt:-e.overdraftPrincipal},msg:'سداد السحب على المكشوف: أصل 120,000 + فائدة 18,000 = 138,000.',originDecisionId:'day14-overdraft',originTitle:'مستخلص العميل المتأخر',originChoice:'سحب على المكشوف',originDay:S.day});
      return 'دخل <b>120,000</b> فورًا، والسداد <b>138,000</b> مجدول يوم 44. الصافي بعد فائدة <b>18,000</b> هو <b>102,000</b> — أعلى من الخصم بـ600 عند تقدير 90,000، لكنه دين وضغط وثقة مجلس أقل.'; }},
   {title:'تأجيل دفعة مورد باتفاق مكتوب', desc:'تؤجل دفعة 70,000 لمدة 10 أيام من غير دين أو سابقة خصم. لأن علاقة المورد 56/100 فوق حد 55، يمنحك خصم حجم وتثبيت سعر 14,400؛ لو كانت العلاقة أضعف لكانت الغرامة 18,000 وجودة −4.', fx:'لا كاش فوري · رسم تأجيل −3,500 يوم 24 · مكسب علاقة +14,400 وجودة +2 يوم 38 · صافي +10,900 · علاقة مورد −6 · طاقة −6 · ضغط +5', say:'نتفق كتابةً ونحفظ العلاقة',
    apply:function(){ var e=DAY14_ECONOMICS.supplier, rel=S.chars.supplier.score; lifeFx({energy:-6,stress:5});
      if(rel>=e.relationshipThreshold){
        S.chars.supplier.score=clamp(rel-6,0,100);
        scheduleDelayedEffect({dueDay:e.feeDueDay,delta:{cash:-e.fee},msg:'رسم تأجيل دفعة المورد المتفق عليه كتابةً.',originDecisionId:'day14-supplier-delay',originTitle:'مستخلص العميل المتأخر',originChoice:'تأجيل دفعة مورد باتفاق',originDay:S.day});
        scheduleDelayedEffect({dueDay:e.strongRebateDueDay,delta:{cash:e.strongRebate,quality:2},msg:'علاقة المورد القوية حوّلت التأجيل المتفاوض عليه إلى خصم حجم وتثبيت سعر.',originDecisionId:'day14-supplier-delay',originTitle:'مستخلص العميل المتأخر',originChoice:'تأجيل دفعة مورد باتفاق',originDay:S.day});
        return 'علاقة المورد <b>'+Math.round(rel)+'/100</b> فوق حد '+e.relationshipThreshold+'، فالتأجيل بقى اتفاقًا لا هروبًا: رسم <b>−3,500</b> يوم 24 ومكسب <b>+14,400</b> وجودة +2 يوم 38، صافي <b>+10,900</b>. التمن: لا كاش فوري وعلاقة المورد نزلت 6 نقاط.';
      }
      S.chars.supplier.score=clamp(rel-12,0,100);
      scheduleDelayedEffect({dueDay:e.weakDueDay,delta:{cash:-e.weakPenalty,quality:-4},msg:'علاقة المورد أضعف من حد الاتفاق، ففرض غرامة تأجيل وخفّض أولوية التوريد.',originDecisionId:'day14-supplier-delay',originTitle:'مستخلص العميل المتأخر',originChoice:'تأجيل دفعة مورد باتفاق',originDay:S.day});
      return 'علاقة المورد <b>'+Math.round(rel)+'/100</b> تحت حد '+e.relationshipThreshold+'، فالتأجيل اتحول لغرامة <b>−18,000</b> وجودة −4 يوم 24. نفس الاختيار كان مكسبًا لو العلاقة أقوى.'; }}
  ]},
 {place:'company', hour:11, title:'11:00 · الموارد البشرية — كريم النجم',
  scene:'كريم خلّص مكالمته وباين عليه التوتر. لو ما كنتش موجود في المكتب، ما كنتش هتشوف الإشارة دي أصلًا. قارن التوقيت لا الرقم وحده: الزيادة أسرع معنويًا، والمكافأة تحفظ كاش اليوم لكن فاتورتها الكلية أعلى قليلًا.',
  choices:[
   {title:'جلسة 45 دقيقة + مكافأة إنجاز', desc:'تسمعه وتكشف عرض المنافس، وتدفع 8,000 الآن ومكافأة محددة 24,000 عند تسليم المشروع يوم 44.', fx:'كاش −8,000 الآن · معنويات +7 · كاش −24,000 ومعنويات +3 يوم 44 · إجمالي −32,000 ومعنويات +10 · طاقة −6', say:'كريم، تعالى نتكلم على رواقة',
    apply:function(){ var e=DAY14_ECONOMICS.karim; lifeFx({energy:-6,stress:-2}); S.cash-=e.bonusNow; bump('morale',e.bonusMorale);
      S.chars.star.score=clamp(S.chars.star.score+16,0,100); S.scenario.flags.karim=true;
      scheduleDelayedEffect({dueDay:e.dueDay,delta:{cash:-e.bonusLater,morale:e.bonusLaterMorale},msg:'مكافأة إنجاز كريم المتفق عليها عند تسليم المشروع.',originDecisionId:'day14-karim-bonus',originTitle:'عرض منافس لكريم',originChoice:'جلسة ومكافأة إنجاز',originDay:S.day});
      return 'كريم اعترف بعرض المنافس، وجلستك ادّتك <b>7 أيام إضافية</b>. دفعت <b>8,000</b> الآن ومعنويات +7، ومكافأة <b>24,000</b> مجدولة يوم 44 مع معنويات +3. الإجمالي <b>−32,000/+10</b>: أغلى قليلًا من الزيادة، لكنه يحفظ 14,000 من كاش اليوم.'; }},
   {title:'زيادة وترقية فورية', desc:'تحسم الاحتفاظ بكريم الآن بـ22,000 ومعنويات +12، لكن عدالة الفريق ستكلف 8,000 ومعنويات −2 يوم 44.', fx:'كاش −22,000 الآن · معنويات +12 · كاش −8,000 ومعنويات −2 يوم 44 · إجمالي −30,000 ومعنويات +10 · طاقة −4', say:'هظبطلك مرتبك وترقيتك',
    apply:function(){ var e=DAY14_ECONOMICS.karim; lifeFx({energy:-4}); S.cash-=e.raiseNow; bump('morale',e.raiseMorale);
      S.chars.star.score=clamp(S.chars.star.score+22,0,100); S.scenario.flags.karim=true;
      scheduleDelayedEffect({dueDay:e.dueDay,delta:{cash:-e.raiseLaterCost,morale:e.raiseLaterMorale},msg:'مطالبات عدالة من باقي الفريق بعد زيادة كريم وترقيته.',originDecisionId:'day14-karim-raise',originTitle:'عرض منافس لكريم',originChoice:'زيادة وترقية فورية',originDay:S.day});
      return 'كريم ثبت فورًا ومعنويات الفريق قفزت <b>+12</b>، لكن الكاش نزل <b>22,000</b> في يوم سيولة حمراء. مطالبات العدالة <b>−8,000</b> ومعنويات −2 مجدولة يوم 44؛ الإجمالي <b>−30,000/+10</b>، أرخص إجمالًا وأسرع، وأقسى على سيولة اليوم.'; }},
   {title:'تجاهل وركّز في الأرقام', desc:'تحفظ الكاش والطاقة الآن، لكنك تترك عرض المنافس يعمل في صمت.', fx:'كاش محفوظ · معنويات −4 · علاقة كريم −12 · خطر استقالة وتفويض أضعف', say:'بعدين يا كريم',
    apply:function(){ bump('morale',-4); S.chars.star.score=clamp(S.chars.star.score-12,0,100);
      return 'حفظت الكاش والطاقة، لكن كريم رجع لمكالمة المنافس ومعنويات الفريق نزلت 4. الإشارة كانت قدامك وعدّيتها.'; }}
  ]},
 {place:'company', hour:12, title:'12:00 · قطاع المشروعات — م. سارة ومول التجمع',
  scene:'سارة تعرض تشطيب مول التجمع: دفعة مقدمة 90,000 وقيمة مشروع 420,000 على 240 يوم، لكن معنويات الفريق 46 وموقع المدرسة 38% وخاماته 18%. صافي الكاش متقارب بين الخيارات؛ الفرق الحقيقي توقيت السيولة والمعنويات والجودة والاعتماد على غيرك. موثوقية مقاول الباطن 62/100 واعتمادك الحالي عليه 35/100.',
  choices:[
   {title:'قبول وتنفيذ داخلي بأوفرتايم', desc:'تاخد الدفعة كاملة الآن وتضغط فريقك الحالي فوق طاقته.', fx:'كاش +90,000 الآن · معنويات −10 · جودة −4 · إعادة عمل −58,000 ومعنويات −4 وسمعة −5 يوم 42 · صافي كاش +32,000 · طاقة −10 · ضغط +10', say:'هناخد المول ونضغط', theory:'pareto',
    apply:function(){ var e=DAY14_ECONOMICS.mall, a=e.inHouse; lifeFx({energy:-10,stress:10}); S.cash+=e.advance; bump('morale',a.morale); bump('quality',a.quality);
      S.projects.push({id:uid++,name:'تشطيب مول التجمع',value:e.projectValue,progress:0,daysTotal:e.projectDays,daysLeft:e.projectDays,health:62});
      scheduleDelayedEffect({dueDay:S.day+a.delayedDays,delta:{cash:-a.rework,morale:a.delayedMorale,rep:a.delayedRep},msg:'إعادة عمل وغرامات جودة في مول التجمع بعد قبول فوق طاقة الفريق.',originDecisionId:'mall-inhouse-overtime',originTitle:'مشروع مول التجمع',originChoice:'تنفيذ داخلي بأوفرتايم',originDay:S.day});
      return 'دخلت <b>90,000</b> الآن وأنقذت سيولة اليوم، لكن معنويات الفريق نزلت 10 والجودة 4. إعادة عمل <b>−58,000</b> مجدولة يوم 42؛ صافي الكاش <b>+32,000</b>، الأعلى رقميًا والأقسى على الناس والسمعة.'; }},
   {title:'قبول بمقاول باطن وإشرافك', desc:'مقاول الباطن ياخد أغلب الهامش، وانت تحتفظ بجزء وتشرف على الجودة.', fx:'كاش +38,000 الآن · مرحلة +34,000 وإشراف/إعادة −26,000 وجودة −3 وسمعة −2 يوم 49 · تجديد اعتماد −18,000 وسمعة −1 يوم 70 · صافي +28,000 · اعتماد +18 · طاقة −7', say:'مقاول باطن… وتحت عيني', theory:'pareto',
    apply:function(){ var e=DAY14_ECONOMICS.mall, a=e.subcontract; lifeFx({energy:-7,stress:6}); S.cash+=a.advanceKept; bump('morale',a.morale); bump('quality',a.quality);
      S.subcontractor.dependency=clamp(S.subcontractor.dependency+a.dependencyGain,0,100);
      S.projects.push({id:uid++,name:'تشطيب مول التجمع — مقاول باطن',value:e.projectValue,progress:0,daysTotal:e.projectDays,daysLeft:e.projectDays,health:72});
      scheduleDelayedEffect({dueDay:S.day+a.milestoneDays,delta:{cash:a.milestoneKept-a.supervision,quality:a.milestoneQuality,rep:a.milestoneRep},msg:'مرحلة مول التجمع: احتفظت بـ34,000 ودفعت 26,000 إشراف وإعادة عمل بسبب جودة مقاول الباطن (موثوقية 62/100).',originDecisionId:'mall-subcontract',originTitle:'مشروع مول التجمع',originChoice:'مقاول باطن مع إشراف',originDay:S.day});
      scheduleDelayedEffect({dueDay:S.day+a.renewalDays,delta:{cash:-a.renewalCost,rep:a.renewalRep},msg:'مقاول الباطن رفع سعر التجديد لأن اعتمادك عليه زاد إلى '+Math.round(S.subcontractor.dependency)+'/100.',originDecisionId:'mall-subcontract',originTitle:'مشروع مول التجمع',originChoice:'مقاول باطن مع إشراف',originDay:S.day});
      return 'احتفظت بـ<b>38,000</b> من الدفعة وحميت فريقك نسبيًا. لكن الهامش اتقسم: صافي مرحلة <b>+8,000</b> يوم 49 ثم تجديد اعتماد <b>−18,000</b> يوم 70؛ الصافي الكلي <b>+28,000</b> مع جودة وسمعة أقل واعتماد أعلى.'; }},
   {title:'اعتذار بلباقة والتركيز على المدرسة', desc:'ترفض دفعة مغرية عشان طاقتك الحالية ما تكفيش مشروعين بجودة محترمة.', fx:'لا كاش فوري · سمعة +5 · معنويات +4 · جودة +3 · موقع مدرسة +1.5% · إحالة +28,000 وسمعة +3 ورضا +3 يوم 56 · صافي مؤجل +28,000 · طاقة −4', say:'مش هنبيع طاقة مش عندنا', theory:'pareto',
    apply:function(){ var e=DAY14_ECONOMICS.mall, a=e.decline; lifeFx({energy:-4,stress:-2}); bump('rep',a.rep); bump('morale',a.morale); bump('quality',a.quality);
      S.projects[0].progress=clamp(S.projects[0].progress+a.progress,0,100); S.projects[0].health=clamp(S.projects[0].health+6,0,100);
      scheduleDelayedEffect({dueDay:S.day+a.referralDays,delta:{cash:a.referralCash,rep:a.referralRep,sat:a.referralSat},msg:'عميل مول التجمع احترم صراحتك وأحال إليك عملًا أصغر يناسب طاقتك.',originDecisionId:'mall-decline-focus',originTitle:'مشروع مول التجمع',originChoice:'اعتذار والتركيز على المدرسة',originDay:S.day});
      return 'رفضت <b>90,000</b> فورية في يوم سيولة حمراء، لكن سمعتك ومعنويات فريقك وموقع المدرسة اتحسنوا. إحالة <b>+28,000</b> مجدولة يوم 56؛ نفس صافي مقاول الباطن تقريبًا، لكن متأخر ومن غير اعتماد أو إرهاق.'; }}
  ]},
 {place:'company', hour:13, title:'1:00 · مكتبك — مفترق وقت وعلامة الموقع',
  scene:'بعد قرار المول، علامة صفراء على موقع المدرسة وساحة خامات شبه فارغة في الصور. وقتك ما يكفيش مكتب وموقع معًا بجودة كاملة.',
  choices:[
   {title:'نزول موقع المدرسة بنفسك', desc:'شوف الشغل بعينك بدل التقارير.', fx:'مشوار شركة→موقع 1 ساعة · طاقة سفر −4 + تفتيش −4 = −8 · كشف مبكر', say:'نازل الموقع بنفسي',
    apply:function(){ lifeFx({energy:-8,stress:2}); S.scenario.flags.site=true;
      S.life.inspectedSiteToday=true; S.life.visitedSiteDay=S.day; return 'المشوار خد ساعة وطاقة سفر −4، ووصلت الموقع 2:00 لابس الخوذة والسترة لتفتيش بنفسك.'; }},
   {title:'بقاء في المكتب للمناقصة', desc:'عرض سعر ممكن يجيب شغل جديد.', fx:'حصة +0.4 · الموقع من غير عينك', say:'المناقصة أولى النهارده', next:6,
    apply:function(){ lifeFx({energy:-7,stress:4}); bump('share',.4);
      S.projects[0].health=clamp(S.projects[0].health-7,0,100);
      return 'خلّصت عرض المناقصة، بس علامة الموقع الصفراء فضلت من غير ما حد يشوف سببها.'; }},
   {title:'مكالمة مهندس الموقع', desc:'حل عن بعد: أرخص وقتًا، أضعف معلومة.', fx:'طاقة −3 · معلومة ناقصة', say:'طمني على الموقع', next:6,
    apply:function(){ lifeFx({energy:-3,stress:3});
      return 'المهندس قال «كله تمام». التقارير بتقول كده دايمًا. الحقيقة كانت محتاجة عينك هناك.'; }}
  ]},
 {place:'site1', hour:14, title:'2:00 · موقع المدرسة — عجز خامات مخفي',
  scene:'ساحة الخامات 18% بس و4 عمال واقفين بلا شغل. حضورك كشف الحقيقة: المورد ورّد أقل 20% من الفاتورة والتقرير خبّاها. علاقة المورد وحدّها 55 وجودة شركتك وحدّها 60 هيحددوا نتيجة المواجهة والبديل الرخيص — الأرقام قدامك قبل الاختيار.',
  choices:[
   {title:'شراء طوارئ +25% وملء الساحة', desc:'خامات فورية بسعر أعلى عشان الشغل ما يقفش، من غير أي مكافأة تعوّض التكلفة.', fx:'كاش −24,000 الآن · خامات 18%←85% · تقدم +1.5% · صحة موقع +12 · سمعة +3 · معنويات +3 · علاوة طوارئ −9,000 وجودة −1 يوم 42 · صافي كاش −33,000 · طاقة −12', say:'هاتوا الخامات دلوقتي', theory:'toc',
    apply:function(){ var e=DAY14_ECONOMICS.materials.emergency; lifeFx({energy:-12,stress:6}); S.cash-=e.cost; S.materialsLevel=e.level;
      S.projects[0].progress=clamp(S.projects[0].progress+e.progress,0,100);
      S.projects[0].health=clamp(S.projects[0].health+e.health,0,100);
      bump('rep',e.rep); bump('morale',e.morale); S.life.visitedSiteDay=S.day;
      scheduleDelayedEffect({dueDay:S.day+e.delayedDays,delta:{cash:-e.premium,quality:e.delayedQuality},msg:'مورد الطوارئ ثبّت علاوة السعر العاجل على الطلبية التالية؛ لا مكافأة تعوّض الشراء الطارئ.',originDecisionId:'materials-emergency-buy',originTitle:'عجز خامات موقع المدرسة',originChoice:'شراء طوارئ +25%',originDay:S.day});
      celebrate(778,300,'الموقع رجع يشتغل');
      return 'امتلأت ساحة الخامات إلى <b>85%</b> والعمال رجعوا، والموقع بقى <b>'+S.projects[0].progress.toFixed(1)+'%</b>. لكن الصافي <b>−33,000</b> بعد علاوة يوم 42: أسرع حل وأفضل للسمعة، وليس حلًا مجانيًا.'; }},
   {title:'مواجهة المورد ووقف جزئي موثق', desc:'حقك واضح، لكن العمال الواقفين بيكلفوك والعميل هيخصم تأخير. التعويض مشروط بعلاقة المورد.', fx:'أجور تعطل −12,000 الآن · خامات ←55% · صحة −2 · سمعة −2 · معنويات −5 · يوم 35: غرامة توقف −20,000 + تعويض 28,000 لو علاقة ≥55 (صافي كلي −4,000) أو تعويض 6,000 لو أضعف (صافي −26,000) · طاقة −10', say:'الفاتورة مش مطابقة للتوريد', theory:'toc',
    apply:function(){ var e=DAY14_ECONOMICS.materials.confront, rel=S.chars.supplier.score, strong=rel>=e.threshold;
      lifeFx({energy:-10,stress:7}); S.cash-=e.idleCost; S.materialsLevel=e.level;
      S.projects[0].health=clamp(S.projects[0].health+e.health,0,100);
      bump('rep',e.rep); bump('morale',e.morale);
      S.chars.supplier.score=clamp(rel-e.relationshipLoss,0,100); S.life.visitedSiteDay=S.day;
      var compensation=strong?e.strongCompensation:e.weakCompensation;
      scheduleDelayedEffect({dueDay:S.day+e.delayedDays,delta:{cash:compensation-e.stoppagePenalty,quality:strong?2:-3,rep:strong?1:-2},msg:'تسوية عجز الخامات: تعويض مورد '+fmt(compensation)+' ناقص غرامة توقف '+fmt(e.stoppagePenalty)+'؛ علاقة المورد كانت '+Math.round(rel)+'/100 وحد المكسب '+e.threshold+'.',originDecisionId:'materials-confront-supplier',originTitle:'عجز خامات موقع المدرسة',originChoice:'مواجهة المورد ووقف جزئي',originDay:S.day});
      return 'واجهت المورد بالأدلة وعلاقته كانت <b>'+Math.round(rel)+'/100</b> ('+(strong?'فوق':'تحت')+' حد '+e.threshold+'). دفعت تعطلًا <b>−12,000</b> الآن، وتسوية يوم 35 صافيها <b>'+fmt(compensation-e.stoppagePenalty)+'</b>؛ الصافي الكلي <b>'+fmt(strong?e.strongNetCash:e.weakNetCash)+'</b> مع موقع أبطأ ومعنويات أقل.'; }},
   {title:'بديل رخيص أسرع من الانتظار', desc:'خامة بديلة أرخص تملأ الساحة جزئيًا، لكن الاستشاري هيفحصها بعد أسابيع.', fx:'كاش −8,000 الآن · خامات ←70% · تقدم +0.9% · جودة −4 · سمعة −3 · يوم 49 إعادة عمل −18,000 لو جودة ≥60 (صافي −26,000) أو −40,000 وسمعة إضافية لو أضعف (صافي −48,000) · طاقة −6', say:'ركّب البديل وكمل', theory:'toc',
    apply:function(){ var e=DAY14_ECONOMICS.materials.cheap, strong=S.quality>=e.qualityThreshold;
      lifeFx({energy:-6,stress:8}); S.cash-=e.cost; S.materialsLevel=e.level;
      S.projects[0].progress=clamp(S.projects[0].progress+e.progress,0,100);
      S.projects[0].health=clamp(S.projects[0].health+e.health,0,100);
      bump('quality',e.quality); bump('rep',e.rep); bump('morale',e.morale); S.life.visitedSiteDay=S.day;
      var rework=strong?e.strongRework:e.weakRework;
      scheduleDelayedEffect({dueDay:S.day+e.delayedDays,delta:{cash:-rework,quality:strong?-2:-4,rep:strong?-2:-6},msg:'الاستشاري فحص الخامة البديلة وفرض إعادة عمل؛ جودة الشركة وقت القرار كانت '+Math.round(S.quality)+'/100 وحد الاحتواء '+e.qualityThreshold+'.',originDecisionId:'materials-cheap-substitute',originTitle:'عجز خامات موقع المدرسة',originChoice:'بديل رخيص',originDay:S.day});
      return 'الساحة بقت <b>70%</b> والموقع اتحرك، لكن جودة شركتك <b>'+Math.round(S.quality)+'/100</b> '+(strong?'فوق':'تحت')+' حد '+e.qualityThreshold+'، فإعادة العمل المجدولة يوم 49 هي <b>−'+fmt(rework)+'</b>. الصافي <b>'+fmt(strong?e.strongNetCash:e.weakNetCash)+'</b>: توفير اليوم مخاطرة محسوبة، مش مجانية.'; }}
  ]},
 {place:'company', hour:17.5, title:'5:30 · مكتبك — هاتف المساء',
  scene:'عميل كبير بيطلب تعديل عرض سعر قبل بكره. والعشاء العائلي 7:30. سهرة شغل في المكتب، ولا تفويض وبيت؟',
  choices:[
   {title:'فوّض كريم وارجع البيت', desc:'ثقة في فريقك وعشاء عائلي زي ما وعدت.', fx:'عائلة +12 · نوم يعيد الطاقة · اعتماد على كريم', say:'كريم، العرض ده بتاعك الليلة',
    apply:function(){ var ok=S.scenario.flags.karim; S.life.dinnerToday=true; S.life.sleptToday=true;
      lifeFx({family:12,stress:-8});
      if(ok){ bump('morale',3); bump('sat',2); return 'كريم خلّص تعديل العرض بامتياز لأنه حس بثقتك من جلسة الصبح. وانت اتعشيت مع عائلتك ونمت 10. التفويض اشتغل لأنك استثمرت في الإنسان قبل ما تحتاجه.'; }
      bump('sat',-3); return 'فوّضت كريم من غير ما تبني ثقة الصبح، فالعرض طلع ناقص والعميل زعل. بس رجعت البيت واتعشيت مع عائلتك.'; }},
   {title:'سهرة مكتب لحد 9:30', desc:'تخلّص العرض بنفسك وتضيّع العشاء.', fx:'رضا عميل +3 · عائلة −10 · ضغط +8 · طاقة −12', say:'هسهر أخلّص العرض بنفسي',
    apply:function(){ lifeFx({family:-10,stress:8,energy:-12}); bump('sat',3); bump('share',.2);
      return 'العرض خلص ممتاز والعميل مبسوط. والعشاء العائلي فات، وجسمك دفع التمن.'; }},
   {title:'تجاهل العميل لحد بكره', desc:'لا شغل ولا تفويض. راحة كاملة بمخاطرة.', fx:'رضا −5 · عائلة +8', say:'بكره يحلها ألف حلال',
    apply:function(){ S.life.dinnerToday=true; S.life.sleptToday=true; lifeFx({family:8,stress:-4}); bump('sat',-5);
      return 'رجعت البيت وارتحت، والعميل نام زعلان. بكره هيبدأ بمكالمة غاضبة.'; }}
  ]}
];
function scenarioChoiceAt(step, displayIdx){
  var order=(S.scenario && S.scenario.order && S.scenario.order.length===step.choices.length)
    ? S.scenario.order : step.choices.map(function(c,i){ return i; });
  return step.choices[order[displayIdx]];
}
function doScenarioChoice(idx){
  var sc=S.scenario; if(!sc) return;
  if(typeof SFX!=='undefined') SFX.click();
  var step=SCENARIO_STEPS[sc.step], act=scenarioChoiceAt(step,idx);
  if(!act) return;
  var result=act.apply()||'';
  S.life.lastAction=result.replace(/<[^>]+>/g,'');
  sayBubble(act.say,'avatar');
  var next=(act.next!=null?act.next:sc.step+1);
  sc.step=next;
  sc.order=shuffledCopy([0,1,2]);
  if(act.theory){ showTheoryCard(act.theory); worldInfoHtml=result+'<hr style="border-color:var(--line)">'+worldInfoHtml; }
  else worldInfoHtml=result;
  if(sc.step>=SCENARIO_STEPS.length){ finishScenario(result); return; }
  var ns=SCENARIO_STEPS[sc.step];
  S.life.hour=ns.hour;
  S.life.phase=ns.place==='home'?(ns.hour<12?'morning':'evening'):(ns.hour>=17.5?'evening':'work');
  S.life.sector=SCENARIO_SECTORS[sc.step]||'ceo';
  travelTo(ns.place, worldInfoHtml, true); // enter the room where this hour happens
  if(ns.place==='company') setOfficeCeoSector(S.life.sector, true);
  lastLifePhase='';
  renderAll();
  persistSave(true);
}
function finishScenario(lastResult){
  var sc=S.scenario, st=sc.start;
  var energyBeforeSleep=Math.round(S.life.energy);
  lifeFx({energy:49,stress:-4}); // sleep recovery: burnout is not inevitable
  S.scenario=null;
  S.life.phase='morning'; S.life.hour=8; S.life.location='home'; S.life.view='home'; SceneRouter.enter('home'); S.life.daysLived=15;
  S.life.coffeeToday=false; S.life.dinnerToday=false; S.life.sleptToday=false; S.life.inspectedSiteToday=false; S.life.overtimeToday=false;
  setAvatarTarget('home', true);
  tickDay(); // Daily Tick: the company moves overnight
  snapshotDayStart();
  spawnDecision(true); spawnDecision(false);
  var summary='<b>حصيلة اليوم 14:</b> كاش '+fmtK(st.cash)+' ← '+fmtK(S.cash)
    +(sc.flags.discount?' (+110,400 يوم 16، و−9,000 يوم 55 في سجل السببية)':'')
    +' · معنويات '+st.morale+' ← '+Math.round(S.morale)
    +' · موقع المدرسة '+st.progress+'% ← '+Math.round(S.projects[0].progress)+'%'
    +' · طاقة '+st.energy+' ← '+energyBeforeSleep+' ثم نوم ← '+Math.round(S.life.energy)
    +' · ضغط '+st.stress+' ← '+Math.round(S.life.stress)
    +' · عائلة '+st.family+' ← '+Math.round(S.life.family)
    +' · خامات '+Math.round(S.materialsLevel)+'% · سيولة ثابتة '+Math.floor(liquidityDays())+' يوم (التزامات '+fmt(Math.round(dailyFixedCost()))+'/يوم).';
  worldInfoHtml=summary+'<br><b>أنقذت اليوم… وزرعت مشكلة لبكرة.</b> '+(sc.flags.discount?'خصم التحصيل هيرجع بفاتورة −9,000 يوم 55، ظاهرة الآن في سجل السببية.':'قراراتك المؤجلة هترجع في سجل السببية.');
  addLog(summary,'good');
  celebrate(null,null,'يوم 14 خلص… ولسه واقف');
  lastLifePhase=''; lastTravelKey='';
  renderAll();
  showModal('<div class="stage-meta"><span class="stage-no">حصيلة اليوم 14</span><span class="chip">يوم كامل عشته</span></div>'
    +'<h2>أنقذت اليوم، وزرعت مشكلة لبكرة</h2>'
    +'<p class="sub">'+summary+'</p>'
    +'<div class="verdict">من بكره اللعبة مفتوحة: يومك 8ص–10م بين البيت والشركة والموقع، إشارات مبكرة قبل الأزمات بـ5–7 أيام، وقرار رئيسي كل يوم. كمل السنة الأولى: 12 شهرًا و20 مادة و40 نظرية و60 هدف تعلم.</div>'
    +'<button class="btn primary" id="scenarioDone" style="width:100%">ابدأ يوم 15</button>');
  persistSave(true);
  document.getElementById('scenarioDone').addEventListener('click', function(){
    hideModal(); setSpeed(1); renderAll();
  });
}
/* ---- Slice 2: Named Staff Motives/Red Lines, CEO Voice, Text Diet & Daily Thread ---- */
var STAFF_PROFILES = {
  ceo:       { name:'أ. طارق', role:'رئيس المجلس', motive:'نمو آمن وبلا مفاجآت', redLine:'خلط ذمم أو خسارة مخفية' },
  board:     { name:'أ. طارق', role:'رئيس المجلس', motive:'نمو آمن وبلا مفاجآت', redLine:'خلط ذمم أو خسارة مخفية' },
  fin:       { name:'أ. شريف', role:'المدير المالي', motive:'سيولة آمنة ودين محسوب', redLine:'كاش سالب أو توزيع بلا غطاء' },
  projects:  { name:'م. سارة', role:'مديرة المشروعات', motive:'تسليم بالموعد وجودة', redLine:'قبول مشروع فوق الطاقة' },
  ops:       { name:'م. سارة', role:'مديرة المشروعات', motive:'تسليم بالموعد وجودة', redLine:'قبول مشروع فوق الطاقة' },
  hr:        { name:'أ. نادية', role:'الموارد البشرية', motive:'فريق ثابت بلا احتراق', redLine:'تجاهل النجم أو سهر مزمن' },
  sales:     { name:'أ. هاني', role:'المبيعات', motive:'حصة سوقية ورضا عملاء', redLine:'خسارة عميل كبير بلا بديل' },
  client:    { name:'أ. هاني', role:'المبيعات', motive:'حصة سوقية ورضا عملاء', redLine:'خسارة عميل كبير بلا بديل' },
  warehouse: { name:'عم صلاح', role:'أمين المخزن', motive:'خامات جاهزة قبل التوقف', redLine:'توقف الصب أو بديل رديء' },
  supply:    { name:'عم صلاح', role:'أمين المخزن', motive:'خامات جاهزة قبل التوقف', redLine:'توقف الصب أو بديل رديء' }
};
var currentDetailModalHtml = '';
function clampCopy(str, max){
  var s = String(str || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  if(s.length <= max) return s;
  var cut = s.slice(0, max - 1);
  var sp = cut.lastIndexOf(' ');
  if(sp > Math.floor(max * 0.55)) cut = cut.slice(0, sp);
  return cut.replace(/[،,.·:؛\-]+$/, '').trim() + '…';
}
function trimNoEllipsis(str, max){
  var s = String(str || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  if(s.length <= max) return s;
  var clause = s.split(/[،؛.]/)[0].trim();
  if(clause && clause.length <= max && clause.length >= 6) return clause;
  var cut = s.slice(0, max);
  var sp = cut.lastIndexOf(' ');
  if(sp > Math.floor(max * 0.45)) cut = cut.slice(0, sp);
  return cut.replace(/[،,.·:؛\-]+$/, '').trim();
}
function shortTagLabel(str, max){
  var s = String(str || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  if(s.length <= max) return s;
  var byComma = s.split(/[،؛·]/)[0].trim();
  if(byComma && byComma.length <= max) return byComma;
  var words = s.split(' ').filter(Boolean);
  var out = '';
  for(var i = 0; i < words.length; i++){
    var cand = out ? (out + ' ' + words[i]) : words[i];
    if(cand.length > max) break;
    out = cand;
  }
  return out || s.slice(0, max);
}
function compactFxShort(rawFx){
  var parts = String(rawFx || '').replace(/<[^>]+>/g, '').split('·').map(function(x){
    return x.replace(/000\b/g, 'أ').replace(/,000\b/g, 'أ').replace(/\s+/g, ' ').trim();
  }).filter(Boolean);
  if(!parts.length) return '';
  var first = parts[0];
  if(parts.length > 1 && (first + ' · ' + parts[1]).length <= 21) return first + ' · ' + parts[1];
  return trimNoEllipsis(first, 21);
}
function ceoPersonaVoice(){
  var per = (typeof activePersona === 'function') ? activePersona() : null;
  if(per){
    return {
      id: per.id,
      label: per.name,
      shortName: per.shortName,
      voice: per.voiceMotto,
      pref: per.pref || 'quality'
    };
  }
  var dom = dominantStyle();
  var map = {
    cash:    { label:'حارس السيولة', voice:'الكاش أولًا قبل التوسع', pref:'cash' },
    quality: { label:'باني الجودة', voice:'سمعة التنفيذ أهم من العجلة', pref:'quality' },
    people:  { label:'قائد الفريق', voice:'الشركة بتعيش بناسها', pref:'people' },
    growth:  { label:'مهاجم السوق', voice:'الفرص لا تنتظر المتردد', pref:'growth' },
    price:   { label:'مناور السعر', voice:'نحمي الحصة بالمرونة', pref:'price' }
  };
  return map[dom] || map.quality;
}
function staffFor(key){ return STAFF_PROFILES[key] || STAFF_PROFILES.ceo; }
function choiceAttributionAndConsistency(opt, decDeptOrKind){
  var voice = ceoPersonaVoice();
  var title = String(opt.title || opt.t || '');
  var fxStr = String(opt.fx || '');
  var staff = staffFor(decDeptOrKind || (opt.overtime ? 'hr' : 'ceo'));
  var optStyle = opt.style || null;
  if(!optStyle){
    if(/عائلة|فطار|نوم|راحة|أطفال|زوج/.test(title) || /عائلة \+/.test(fxStr)) optStyle = 'people';
    else if(/كاش|خصم|تحصيل|سيولة|سداد/.test(title) || /كاش \+/.test(fxStr)) optStyle = 'cash';
    else if(/مناقصة|قبول|مول|توسع|توظيف/.test(title)) optStyle = 'growth';
    else if(/جودة|تفتيش|مواجهة|خامات/.test(title)) optStyle = 'quality';
    else if(/أوفرتايم|سهر|خروج فوري|تجاهل/.test(title) || opt.overtime) optStyle = 'growth';
  }
  var warn = false, cue = '';
  if(opt.overtime || /تجاهل|عائلة −|بديل رخيص/.test(title + ' ' + fxStr)){
    warn = true;
    cue = clampCopy(opt.overtime ? '⚠ ضد وعد البيت' : '⚠ خط ' + staff.name, 20);
  } else if(optStyle && optStyle === voice.pref){
    cue = clampCopy('✓ يوافق طباعك', 20);
  } else if(optStyle && optStyle !== voice.pref){
    warn = true;
    cue = clampCopy('⚡ يخالف ' + voice.label.split(' ')[1], 20);
  } else {
    cue = clampCopy('رأى ' + staff.name, 20);
  }
  return {
    proposer: staff.name,
    role: staff.role,
    motive: staff.motive,
    redLine: staff.redLine,
    cue: cue,
    warn: warn
  };
}
function dailyStoryThreadCue(){
  if(!S) return '';
  var L = S.life;
  if(S.scenario) return 'يوم 14: البيت الصبح ← صدام السيولة والموقع ← العودة للبيت';
  if(isWeekend(S.day)) return (isFriday(S.day) ? 'قوس الجمعة: ' : 'قوس السبت: ') + 'البيت أولًا قبل أسبوع جديد';
  var sec = sectorOf(L.sector || 'ceo').short;
  if(L.phase === 'morning') return 'إعداد الصبح ← صدام ' + sec + ' ← صدى الليل في البيت';
  if(L.phase === 'work') return 'صباحك تم ← الآن صدام ' + sec + ' ← العودة للبيت 6م';
  if(L.phase === 'evening') return L.workedOvertimeToday ? 'صدى اليوم: رجعت متأخر بعد أوفرتايم ← وقت عائلتك' : 'صدى اليوم: رجعت بموعدك ← استعادة التوازن بالبيت';
  return 'ختام يوم ' + S.day + ' ← نم لتبدأ يوم ' + (S.day + 1);
}
function shortScenarioScene(stepIdx){
  var shorts = [
    'زوجتك تنتظر العشاء 7:30، والمالية ترسل إنذار سيولة حمراء الآن.',
    'مستخلص متأخر 120 ألف وسيولة 8 أيام؛ قارن الخصم بالسحب وتأجيل المورد.',
    'كريم النجم في مكالمة عرض منافس؛ تبقيه الآن أم تؤجل وتخاطر برحيله؟',
    'م. سارة تعرض تشطيب مول التجمع؛ هل تقبل بأوفرتايم أم مقاول باطن أم تعتذر؟',
    'إشارة صفراء في موقع المدرسة؛ تنزل بنفسك أم تبقى للمناقصة؟',
    'خامات الموقع 18% والمورد ورّد أقل؛ شراء طوارئ أم مواجهة أم بديل رخيص؟',
    'وصلت البيت مساءً بعد يوم مضغوط؛ كيف تختم ليلتك؟'
  ];
  return clampCopy(shorts[stepIdx] || (SCENARIO_STEPS[stepIdx] && SCENARIO_STEPS[stepIdx].scene) || '', 155);
}
function setSceneDetail(title, html){
  currentDetailModalHtml = html || '';
  var btn = document.getElementById('detailInfoBtn');
  if(!btn) return;
  btn.hidden = !currentDetailModalHtml;
  btn.setAttribute('aria-label', 'تفاصيل ' + (title || 'الموقف'));
}
(function wireDetailInfoBtn(){
  var btn = document.getElementById('detailInfoBtn');
  if(!btn) return;
  btn.addEventListener('click', function(){
    if(!currentDetailModalHtml) return;
    showModal(currentDetailModalHtml + '<button type="button" class="btn primary" id="modalOk" style="width:100%" autofocus>رجوع للمشهد</button>');
    pauseForModal();
  });
})();
/* ---- Sector bar + meeting panel (the workday surface) ---- */
var lastMeetingKey='';
function avatarSvg(name, role, color){
  var txt = String(name||'') + ' ' + String(role||'');
  var isFemale = /سارة|مديرة|السكرتارية|زوجتك|امرأة/.test(txt);
  var isSite = /مهندس|موقع|عمال|مورد|خامات|سلامة/.test(txt);
  var isBoard = /مجلس|رئيس|مالي|حسابات|بنك/.test(txt);
  var isHero = /انت|المدير العام/.test(txt);
  var skin = isFemale ? '#ebc2a2' : (isSite ? '#cf9469' : '#dfb089');
  var hair = isFemale ? '#3b2418' : (isBoard ? '#4a4642' : '#1e1914');
  var suit = color || (isHero ? '#24457e' : '#3a4654');
  var headGear = '';
  if(isSite && !isFemale){
    headGear = '<path d="M12 18c0-7 5-11 10-11s10 4 10 11v2H12v-2z" fill="#e0a33e"/><rect x="10" y="18" width="24" height="3" rx="1.5" fill="#f2be66"/>';
  } else if(isFemale){
    headGear = '<path d="M10 24c0-9 5-15 12-15s12 6 12 15v9c-3 2-7 3-12 3s-9-1-12-3v-9z" fill="'+suit+'" opacity=".95"/><path d="M14 22c0-5 3.5-9 8-9s8 4 8 9" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="1"/>';
  } else {
    headGear = '<path d="M13 18c0-6 4-10 9-10s9 4 9 10c-2-2-5-3-9-3s-7 1-9 3z" fill="'+hair+'"/>';
  }
  var glasses = (isBoard || isHero) ? '<g stroke="#f3ece0" stroke-width="1.2" fill="none" opacity=".88"><rect x="16" y="21" width="5" height="3.5" rx="1"/><rect x="23" y="21" width="5" height="3.5" rx="1"/><line x1="21" y1="22.5" x2="23" y2="22.5"/></g>' : '';
  var tie = (!isFemale && !isSite) ? '<path d="M22 33l-2.5 3 2.5 7 2.5-7-2.5-3z" fill="#e0a33e"/>' : '';
  var vest = (isSite && !isFemale) ? '<path d="M14 34h16v10H14z" fill="#e0a33e"/><path d="M17 34v10M27 34v10" stroke="#f3ece0" stroke-width="1.6" opacity=".85"/>' : '';
  return '<svg viewBox="0 0 44 44" width="38" height="38" aria-hidden="true">'
    + '<rect width="44" height="44" rx="22" fill="#231d17"/>'
    + '<circle cx="22" cy="22" r="21" fill="none" stroke="'+suit+'" stroke-width="2" opacity=".75"/>'
    + '<path d="M9 44c1-8 6-12 13-12s12 4 13 12z" fill="'+suit+'"/>'
    + vest
    + '<path d="M19 30h6v5c-1.5 1.5-4.5 1.5-6 0v-5z" fill="'+skin+'"/>'
    + tie
    + (isFemale ? headGear : '')
    + '<circle cx="22" cy="21" r="8.2" fill="'+skin+'"/>'
    + (!isFemale ? headGear : '')
    + '<circle cx="19" cy="22.2" r="1" fill="#1e1914"/><circle cx="25" cy="22.2" r="1" fill="#1e1914"/>'
    + glasses
    + '<path d="M19.5 26c1.5 1.2 3.5 1.2 5 0" fill="none" stroke="#8a5a44" stroke-width="1.2" stroke-linecap="round"/>'
    + '</svg>';
}
function attendeeHtml(name, role, color, score){
  return '<span class="attendee"><span class="av av-svg">'+avatarSvg(name, role, color)+'</span>'
    + '<span>'+esc(name)+'<small>'+esc(role)+(score!=null?' · علاقة '+Math.round(score)+'/100':'')+'</small></span></span>';
}
function openTheoryDetailModal(theoryId, contextLink, ceoNote){
  var t = (typeof theoryObjById === 'function') ? theoryObjById(theoryId) : null;
  if(!t){
    for(var i=0;i<THEORIES.length;i++) if(THEORIES[i].id===theoryId) t=THEORIES[i];
  }
  if(!t) return;
  if(typeof unlockTheory === 'function') unlockTheory(theoryId, true);
  var rich = (typeof RICH_THEORY_CARDS !== 'undefined' && RICH_THEORY_CARDS[theoryId]) || null;
  var ex = (typeof THEORY_EXAMPLES !== 'undefined' && THEORY_EXAMPLES[theoryId]) || '';
  var mastered = !!(S && S.curriculum && S.curriculum.masteredTheories && S.curriculum.masteredTheories[theoryId]);
  var statusPill = mastered
    ? '<span class="theory-status-pill mastered">مُتقَنة ★</span>'
    : '<span class="theory-status-pill">مُختبَرة · تُتقن بإعادة اختبار</span>';
  var richHtml = '';
  if(rich){
    richHtml = '<div class="theory-rich-grid">'
      + '<div><b>الدليل الواقعي</b><p>'+esc(rich.evidence)+'</p></div>'
      + '<div><b>حدود النظرية</b><p>'+esc(rich.limits)+'</p></div>'
      + '<div><b>سوء الاستخدام الشائع</b><p>'+esc(rich.misuse)+'</p></div>'
      + '<div><b>في سوق المقاولات</b><p>'+esc(rich.localLink)+'</p></div>'
      + '</div>';
  } else if(ex){
    richHtml = '<div class="verdict"><b>مثال واقعي:</b> '+esc(ex)+'</div>';
  }
  var extraCtx = '';
  if(contextLink || ceoNote){
    extraCtx = '<div class="verdict">'
      + (contextLink ? '<b>ربطها بالموقف الحالي:</b> '+esc(contextLink) : '')
      + (ceoNote ? (contextLink?'<br>':'')+'<b>زاوية شخصيتك:</b> '+esc(ceoNote) : '')
      + '</div>';
  }
  showModal(
    '<div class="stage-meta"><span class="stage-no">'+esc(t.subj||'إدارة أعمال')+'</span>'
    +'<span class="chip"><bdi dir="ltr">'+esc(t.en||'')+'</bdi></span>'
    +statusPill+'</div>'
    +'<h1>'+esc(t.name)+'</h1>'
    +'<p class="sub">'+esc(t.desc)+'</p>'
    +richHtml
    +extraCtx
    +'<button type="button" class="btn primary" id="modalOk" style="width:100%" autofocus>رجوع للمشهد</button>'
  );
  pauseForModal();
}
function theoryChipHtml(theoryId, theoryLink, maxLen){
  var t = (typeof theoryObjById === 'function') ? theoryObjById(theoryId) : null;
  var name = t ? String(t.name).trim() : 'مبدأ إداري';
  var rawLink = String(theoryLink || (t ? t.desc : '')).replace(/^شارة\s*«[^»]+»\s*[—\-]?\s*/, '').trim();
  var budget = Math.max(maxLen || 96, 96);
  var rem = Math.max(36, budget - name.length - 3);
  var cleanLink = trimNoEllipsis(rawLink, rem);
  return '<button type="button" class="theory-chip" data-open-theory="'+esc(theoryId||'')+'" data-theory-link="'+esc(rawLink)+'">'
    +'<b>📘 '+esc(name)+'</b> <span>— '+esc(cleanLink)+'</span></button>';
}
function bindTheoryChips(root){
  if(!root) return;
  var chips = root.querySelectorAll('[data-open-theory]');
  for(var i=0;i<chips.length;i++){
    chips[i].addEventListener('click', function(ev){
      ev.stopPropagation();
      openTheoryDetailModal(this.getAttribute('data-open-theory'), this.getAttribute('data-theory-link')||'', this.getAttribute('data-ceo-note')||'');
    });
  }
}
function updateHudWarnDot(){
  var dot = document.getElementById('hudWarnDot');
  if(!dot || !S) return;
  var L = S.life || {};
  var danger = L.energy<30 || L.family<35 || L.stress>70 || L.health<45 || S.cash<0 || S.trust<35 || liquidityDays()<10;
  dot.hidden = !danger;
}
function armDecisionGuard(scopeEl){
  window.__decisionMountedAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  if(!scopeEl) return;
  scopeEl.classList.add('is-arming');
  clearTimeout(window.__decisionArmTimer);
  window.__decisionArmTimer = setTimeout(function(){
    if(scopeEl) scopeEl.classList.remove('is-arming');
  }, 350);
}
function isDecisionTapDebounced(ev){
  if(!ev || !ev.isTrusted) return false;
  var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  return (now - (window.__decisionMountedAt || 0)) < 350;
}
function setSheetState(state){
  var wp = document.getElementById('worldPanel');
  if(!wp) return;
  wp.setAttribute('data-sheet-state', state);
  if(typeof syncAutoCameraMode === 'function') syncAutoCameraMode(state);
}
function agendaDecisionHtml(d){
  var sec=sectorOf(sectorOfDept(d.dept)), left=d.deadline-S.day;
  var staff = staffFor(d.dept);
  var sp = (!d.blueLineId && typeof storyPackForDecision === 'function') ? storyPackForDecision(d) : null;
  var spkLabel = d.blueLineId ? (d.speakerName || staff.name) : (sp ? sp.speaker : staff.name);
  var sceneText = d.blueLineId ? d.body : (sp ? expandStoryTokens(sp.lines.join(' ')) : d.body);
  var bodyShort = clampCopy(sceneText, 122);
  var thLink = d.blueLineId
    ? String(d.theoryBadge||'').replace(/^شارة\s*«[^»]+»\s*[—\-]?\s*/,'').trim()
    : (sp ? sp.theoryLink : ((theoryObjById(d.theory)||{}).desc||''));
  var spkNote = '';
  if(d.blueLineId && S.ceoProfile && d.ceoVariations && d.ceoVariations[S.ceoProfile.id]){
    spkNote = d.ceoVariations[S.ceoProfile.id];
  }
  var thChip = theoryChipHtml(d.theory, thLink, 96).replace('data-open-theory=', (spkNote?'data-ceo-note="'+esc(spkNote)+'" ':'')+'data-open-theory=');
  var optsHtml = d.opts.slice(0,3).map(function(o,i){
    var attr = choiceAttributionAndConsistency(o, d.dept);
    var op = (!d.blueLineId && typeof storyOptPackForDecision === 'function') ? storyOptPackForDecision(d, o) : null;
    var dispTitle = d.blueLineId ? o.t : (op && op.voice ? op.voice : o.t);
    var dispLogic = (d.blueLineId && o.logic) ? o.logic : (op && op.logic ? op.logic : attr.cue);
    var titleShort = trimNoEllipsis(dispTitle, 44);
    var tagShort = shortTagLabel(dispLogic, 16);
    var fxShort = compactFxShort(fxSummary(o, d));
    return '<button type="button" class="opt" data-meeting-dec="'+d.id+'" data-opt="'+i+'">'
      + '<span class="opt-title">'+esc(titleShort)+'</span>'
      + '<span class="opt-meta"><span class="opt-fx-short">'+bdiSigned(esc(fxShort))+'</span>'
      + '<span class="consistency-tag'+(attr.warn?' warn':'')+'">'+esc(tagShort)+'</span></span></button>';
  }).join('');
  var snoozeHeaderBtn = d.escalated
    ? '<button type="button" class="snooze-chip-btn" disabled title="لا تأجيل بعد التصعيد">مُصعّد</button>'
    : '<button type="button" class="snooze-chip-btn" data-meeting-snooze="'+d.id+'" title="تأجيل القرار ('+((d.snoozed||0)+1)+' من 2)">أجّل</button>';
  var cleanTitle = sp && sp.title ? expandStoryTokens(sp.title) : d.title;
  return '<article class="agenda-item'+(d.urgent||left<=3?' urgent':'')+'">'
    + '<div class="meta">'
    + '<div class="meta-tags">'
    + '<span class="dept-tag" style="background:'+sec.color+'22;color:'+sec.color+'">'+esc(shortTagLabel(spkLabel, 20))+'</span>'
    + (d.blueLineStage ? '<span class="dept-tag" style="background:rgba(96,165,250,.18);color:#93c5fd">Q'+d.blueLineStage+'</span>' : '')
    + '<span class="deadline '+(left<=3?'down':left<=7?'warn':'')+'">'+left+'ي</span>'
    + '</div>'
    + snoozeHeaderBtn
    + '</div>'
    + '<h2>'+esc(trimNoEllipsis(cleanTitle, 52))+'</h2>'
    + '<p>'+esc(bodyShort)+'</p>'
    + thChip
    + '<div class="opts">'+optsHtml+'</div></article>';
}
function agendaTelegraphHtml(d){
  var sec=sectorOf(sectorOfDept(d.dept)), left=Math.max(0,d.warnUntil-S.day);
  var staff=staffFor(d.dept);
  return '<article class="agenda-item" style="border-style:dashed">'
    + '<div class="meta"><span class="dept-tag" style="background:var(--panel);color:var(--orange)">'+esc(staff.name)+' · إشارة مبكرة</span>'
    + '<span class="deadline warn">'+left+' أيام</span></div>'
    + '<h4>'+esc(clampCopy(d.title, 48))+'</h4>'
    + '<div class="opts"><button type="button" class="opt" data-meeting-early="'+d.id+'">'
    + '<span class="opt-title">تدخل مبكر الآن</span>'
    + '<span class="opt-meta"><span class="opt-fx-short">أرخص 20% · طاقة −2</span><span class="consistency-tag">✓ وقائي</span></span></button></div></article>';
}
function routineButtonHtml(act){
  var done=(act.id==='inspect'&&S.life.inspectedSiteToday) || !!(S.life.actionsDoneToday&&S.life.actionsDoneToday[act.id]);
  var blocked=(act.id==='materials'&&S.materialsLevel>=75) || (act.id==='cashdesk'&&S.receivables<20000);
  var titleShort = clampCopy(act.title, 26) + (done?' ✓':'');
  var fxShort = compactFxShort(act.fx);
  return '<button type="button" class="life-action" data-action="'+act.id+'"'+(done||blocked?' disabled':'')+'>'
    + '<b>'+esc(titleShort)+'</b>'
    + '<span class="opt-meta"><span class="opt-fx-short">'+bdiSigned(esc(fxShort))+'</span></span></button>';
}
function talkButtonHtml(kind, title, desc){
  return '<button type="button" class="life-action" data-talk="'+kind+'"><b>'+esc(clampCopy(title, 26))+'</b>'
    + '<span class="opt-meta"><span class="opt-fx-short">مراجعة سريعة</span></span></button>';
}
function leaveRowHtml(currentSectorId){
  var btns='';
  if(currentSectorId!=='ceo' && S.life.location==='company') btns+='<button type="button" class="btn" data-gosector="ceo">ارجع مكتبك · ربع ساعة</button>';
  if(S.life.location==='company') btns+='<button type="button" class="btn" data-leave="site">انزل الموقع · ساعة</button>';
  else btns+='<button type="button" class="btn" data-leave="company">ارجع قطاعات الشركة · ساعة</button>';
  btns+='<button type="button" class="btn" data-leave="city">اخرج لمدينة الشركة</button>';
  btns+='<button type="button" class="btn" data-leave="home">روح البيت · ساعة</button>';
  return '<div class="leave-row">'+btns+'</div>';
}
function meetingPanelHtml(){
  var L=S.life;
  if(S.scenario || L.phase!=='work') return '';
  if(sectorWalk){
    var dest=sectorOf(sectorWalk.to);
    return '<div class="meeting"><div class="meeting-head"><h4>ماشي إلى '+esc(dest.name)+'…</h4>'
      + '<span class="when">'+fmtHour(L.hour)+'</span></div>'
      + '<p style="margin:0;color:var(--muted);line-height:1.85">'+esc(dest.leadShort)+' والناس هناك شايفينك جاي على الطاولة. المشوار ربع ساعة من يومك.</p></div>';
  }
  if(L.location==='site1'||L.location==='site2'){
    var idx=L.location==='site1'?0:1, proj=S.projects[idx];
    var decs=decisionsForSector('projects').concat(decisionsForSector('warehouse'));
    var teles=telegraphsForSector('projects').concat(telegraphsForSector('warehouse'));
    var inspect=null, materials=null;
    LIFE_ACTIONS.work.forEach(function(a){ if(a.id==='inspect')inspect=a; if(a.id==='materials')materials=a; });
    return '<div class="meeting"><div class="meeting-head"><h4>اجتماع الموقع — '+esc(proj?proj.name:'موقع العمل')+'</h4>'
      + '<p>المشروعات والمخازن على الطبيعة</p><span class="when">'+fmtHour(L.hour)+'</span></div>'
      + '<div class="attendees">'
      + attendeeHtml(S.heroName,'انت · المدير العام','#e0a33e',null)
      + attendeeHtml('مهندس الموقع','الجدول والجودة والسلامة','#c96f2e',null)
      + attendeeHtml('عمال الموقع','التنفيذ على الطبيعة','#3b82c4',null)
      + attendeeHtml(sectorPersonName(sectorOf('warehouse').people[1]),'المورد الرئيسي','#4a5a6b',S.chars.supplier.score)
      + '</div>'
      + '<div class="dialogue"><b>مهندس الموقع:</b> تقدم '+(proj?Math.round(proj.progress):0)+'% وخامات '+Math.round(S.materialsLevel)+'% وجودة '+Math.round(S.quality)+'%. '+(S.materialsLevel<25?'الساحة خطر والشغل ممكن يقف.':'الشغل ماشي، وحضورك بيشد الفريق.')+'</div>'
      + teles.map(agendaTelegraphHtml).join('')
      + decs.map(agendaDecisionHtml).join('')
      + '<div class="meeting-actions">'+routineButtonHtml(inspect)+routineButtonHtml(materials)
      + talkButtonHtml('schedule','راجع جدول المشروعات','مواعيد التسليم والتأخير من المهندس')
      + talkButtonHtml('stock','اسأل عن المخزون','حالة الخامات وعلاقة المورد')
      + '</div>'+leaveRowHtml('projects')+'</div>';
  }
  if(L.location!=='company' || L.view!=='company'){
    return '<div class="meeting"><div class="meeting-head"><h4>انت بره قطاعات الشركة</h4>'
      + '<span class="when">'+fmtHour(L.hour)+'</span></div>'
      + '<p style="margin:0 0 12px;color:var(--muted);line-height:1.85">القرارات ما بتتحسمش من المدينة ولا من البيت. ادخل الشركة وامشِ للقطاع اللي فيه المشكلة، واقعد مع ناسه.</p>'
      + '<div class="leave-row"><button type="button" class="btn primary" data-gosector="ceo" style="flex:1 1 180px">ادخل الشركة وروح مكتبك</button>'
      + '<button type="button" class="btn" data-leave="site">انزل الموقع</button></div></div>';
  }
  var sec=sectorOf(L.sector), st=sectorStatus(sec.id), dlg=sectorDialogue(sec.id);
  var decs2=decisionsForSector(sec.id), teles2=telegraphsForSector(sec.id);
  var routine=null;
  LIFE_ACTIONS.work.forEach(function(a){ if(a.sector===sec.id) routine=a; });
  var talk={ceo:['agenda','راجع أجندة القطاعات','السكرتارية تعرض تنبيهات كل قطاع'],
    fin:['liquidity','راجع السيولة مع المدير المالي','كاش ومتوقع 14 يوم ومرتبات'],
    hr:['star','اسأل عن النجم والفريق','علاقة النجم وخطر الاستقالة'],
    projects:['schedule','راجع جدول المشروعات','تسليم وتأخير وجودة كل مشروع'],
    sales:['market','راجع السوق والعميل الكبير','حصة ورضا وضغط المنافس'],
    warehouse:['stock','اسأل أمين المخزن','خامات وعلاقة مورد وساحة موقع']}[sec.id];
  var boardHtml='';
  if(sec.id==='ceo' && isBoardReviewDue()){
    boardHtml='<article class="agenda-item urgent"><div class="meta"><span class="dept-tag" style="background:var(--amber);color:#241a02">مجلس الإدارة</span>'
      + '<span class="deadline down">جلسة مستحقة · اجتماع ساعتين · طاقة −5</span></div>'
      + '<h2>جلسة مجلس الإدارة على طاولتك</h2><p>رئيس المجلس مستنيك بتقارير الربع. الحكم ثقة وحرية إدارة، مش كاش مكافأة.</p>'
      + '<div class="opts"><button type="button" class="opt" data-board-meeting="1">ابدأ جلسة المجلس دلوقتي'
      + '<span class="fx">'+esc(meetingTimeLabel(2))+' · تقييم ربع كامل قدام المجلس</span></button></div></article>';
  }
  if(sec.id==='fin' && liquiditySnapshot().needsEmergencyValve){
    boardHtml+='<article class="agenda-item urgent"><div class="meta"><span class="dept-tag" style="background:var(--red);color:#241a02">سيولة حرجة</span>'
      + '<span class="deadline down">صمام طوارئ ('+(S.valveUses+1)+' من 3)</span></div>'
      + '<h2>الخزينة في المنطقة الحمراء الحرجة</h2><p>تقدر تفك الاختناق دلوقتي بتسييل مستخلصات بخصم 15% أو سحب طوارئ قبل ما توصل لحد الإفلاس.</p>'
      + '<div class="opts"><button type="button" class="opt" data-open-valve="1">افتح صمام سيولة الطوارئ'
      + '<span class="fx">حل إنقاذ مكلف · متاح '+(3-S.valveUses)+' مرات في السنة</span></button></div></article>';
  }
  var quietHtml='';
  if(!S.inbox.length && !isBoardReviewDue()){
    quietHtml='<div class="quiet-day-bar"><span>'
      +(S.telegraphs.length?'عندك '+S.telegraphs.length+' إشارة مبكرة.':'لا أزمات الآن.')
      +'</span><button type="button" class="btn small primary" data-finish-work="1">إنهاء اليوم (6م)</button></div>';
  }
  var staff = staffFor(sec.id);
  var hasActiveCard = decs2.length > 0;
  var wp = document.querySelector('#game .world-panel');
  if(wp) wp.classList.toggle('is-decision-open', hasActiveCard);
  if(hasActiveCard || boardHtml || teles2.length) setSheetState('decision');
  else if(Date.now() < (window.__outcomeBeatUntil || 0)) setSheetState('dialogue');
  else setSheetState('watch');
  return '<div class="meeting"><div class="meeting-head'+(hasActiveCard?' is-compact':'')+'"><h3>'+esc(sec.name)+' · '+esc(staff.name)+'</h3>'
    + '<span class="when">'+fmtHour(L.hour)+'</span></div>'
    + quietHtml
    + (decs2.length ? decs2.slice(0,1).map(agendaDecisionHtml).join('') : (boardHtml || teles2.slice(0,1).map(agendaTelegraphHtml).join('')))
    + (!decs2.length ? '<div class="meeting-actions">'
      + (routine?routineButtonHtml(routine):'')
      + talkButtonHtml(talk[0],talk[1],talk[2])
      + '</div>' : '')
    + '</div>';
}
function sectorBarHtml(){
  if(S.scenario || S.life.phase!=='work') return '';
  return COMPANY_SECTORS.map(function(sec){
    var st=sectorStatus(sec.id);
    var here=S.life.location==='company' && S.life.view==='company' && S.life.sector===sec.id && !sectorWalk;
    var walking=sectorWalk && sectorWalk.to===sec.id;
    return '<button type="button" class="sector-chip'+(here||walking?' on':'')+'" data-gosector="'+sec.id+'"'
      + (sectorWalk?' disabled':'')+' aria-label="امشِ إلى '+esc(sec.name)+'">'
      + '<b><span class="dot '+st.level+'"></span>'+esc(sec.name)
      + (st.alerts?'<span class="alert-count">'+st.alerts+'</span>':'')+'</b>'
      + '<span>'+esc(sec.people.map(function(pr){return pr.short;}).join(' · '))
      + (here?' · انت هنا':walking?' · ماشي لهناك…':' · امشِ ربع ساعة')+'</span></button>';
  }).join('');
}
function bindMeetingPanel(){
  var root=document.getElementById('meetingPanel');
  var bar=document.getElementById('sectorBar');
  bindTheoryChips(root);
  [root,bar].forEach(function(scope){
    if(!scope) return;
    var chips=scope.querySelectorAll('[data-gosector]');
    for(var i=0;i<chips.length;i++) chips[i].addEventListener('click', function(){
      goSector(this.getAttribute('data-gosector'));
    });
  });
  if(!root) return;
  var decs=root.querySelectorAll('[data-meeting-dec]');
  for(var a=0;a<decs.length;a++) decs[a].addEventListener('click', function(ev){
    if(isDecisionTapDebounced(ev)) return;
    window.__outcomeBeatUntil = Date.now() + 2400;
    doMeetingChoice(parseInt(this.getAttribute('data-meeting-dec'),10), parseInt(this.getAttribute('data-opt'),10));
  });
  var snz=root.querySelectorAll('[data-meeting-snooze]');
  for(var b=0;b<snz.length;b++) snz[b].addEventListener('click', function(){
    doMeetingSnooze(parseInt(this.getAttribute('data-meeting-snooze'),10));
  });
  var early=root.querySelectorAll('[data-meeting-early]');
  for(var c=0;c<early.length;c++) early[c].addEventListener('click', function(){
    doEarlyIntervention(parseInt(this.getAttribute('data-meeting-early'),10));
  });
  var acts=root.querySelectorAll('[data-action]');
  for(var d=0;d<acts.length;d++) acts[d].addEventListener('click', function(){
    doLifeAction(this.getAttribute('data-action'));
  });
  var talks=root.querySelectorAll('[data-talk]');
  for(var e=0;e<talks.length;e++) talks[e].addEventListener('click', function(){
    doSectorTalk(this.getAttribute('data-talk'));
  });
  var board=root.querySelector('[data-board-meeting]');
  if(board) board.addEventListener('click', doBoardMeeting);
  var valveTrigger=root.querySelector('[data-open-valve]');
  if(valveTrigger) valveTrigger.addEventListener('click', openEmergencyValveModal);
  var finishWork=root.querySelector('[data-finish-work]');
  if(finishWork) finishWork.addEventListener('click', function(){
    if(!S || S.over || S.life.phase!=='work') return;
    if(typeof SFX!=='undefined') SFX.step();
    advanceTime(Math.max(0.25, 18 - S.life.hour));
    renderAll(); persistSave(true);
  });
  var leaves=root.querySelectorAll('[data-leave]');
  for(var f=0;f<leaves.length;f++) leaves[f].addEventListener('click', function(){
    var dest=this.getAttribute('data-leave');
    if(dest==='city'){ setView('city'); worldInfoHtml='<b>مدينة الشركة.</b> بيتك وشركتك بقطاعاتها وموقعا المقاولات قدامك. اضغط معلم عشان تروح له.'; renderLife(); return; }
    if(dest==='site'){ travelTo('site1', placeInfo('site1')); return; }
    if(dest==='home'){ travelTo('home', placeInfo('home')); return; }
    if(dest==='company'){
      travelTo('company', '<b>رجعت الشركة من الموقع.</b> دخلت من المخازن، وباقي القطاعات قدامك.');
      if(S.life.phase==='work'){ S.life.sector='warehouse'; setOfficeCeoSector('warehouse', true); lastLifePhase=''; renderAll(); persistSave(true); }
      return;
    }
  });
}
function renderSectorMeeting(){
  var bar=document.getElementById('sectorBar'), panel=document.getElementById('meetingPanel');
  if(!bar||!panel) return;
  var L=S.life;
  var key=[S.day,L.phase,L.view,L.location,L.sector,sectorWalk?sectorWalk.to:'',
    Math.floor(L.hour),S.inbox.map(function(d){return d.id;}).join(','),
    S.telegraphs.map(function(d){return d.id;}).join(','),
    Object.keys(L.actionsDoneToday||{}).join(','),
    isBoardReviewDue()?'board':'',Math.round(S.materialsLevel),Math.round(S.morale),
    Math.round(S.cash/1000),Math.round(S.trust),Math.round(S.sat),Math.round(S.quality),
    S.projects.map(function(pr){return Math.round(pr.progress)+'/'+Math.round(pr.health)+'/'+pr.daysLeft;}).join(','),
    S.scenario?'scenario':''].join('|');
  if(key===lastMeetingKey) return;
  lastMeetingKey=key;
  var barHtml=sectorBarHtml();
  bar.innerHTML=barHtml;
  bar.style.display=barHtml?'flex':'none';
  panel.innerHTML=meetingPanelHtml();
  bindMeetingPanel();
  if(panel.querySelector('[data-meeting-dec]')) armDecisionGuard(panel);
}
function renderLife(){
  if(!S) return;
  var L=S.life, info=PHASE_INFO[L.phase];
  function miniMeter(lab, val, color, warn){
    var pct = clamp(val,0,100);
    return '<div class="hud-meter'+(warn?' is-warn':'')+'">'
      + '<div class="hm-top"><span>'+lab+'</span><b class="mono">'+Math.round(val)+'</b></div>'
      + '<div class="hm-bar"><i style="width:'+pct+'%;background:'+color+'"></i></div></div>';
  }
  document.getElementById('worldHud').innerHTML =
    '<div class="hud-meters">'
    + miniMeter('طاقة', L.energy, '#9dbb7a', L.energy<30)
    + miniMeter('عائلة', L.family, '#c98888', L.family<35)
    + miniMeter('ضغط', L.stress, L.stress>70?'#dd8a76':'#e0a33e', L.stress>70)
    + miniMeter('صحة', L.health, '#8fa6bd', L.health<45)
    + '</div>';
  var lighting=lightingForHour(L.hour);
  updateHudWarnDot();
  var inspPer = document.getElementById('inspectPersona');
  if(inspPer && typeof activePersona === 'function'){
    var ap = activePersona();
    inspPer.innerHTML = '<b>'+esc(ap.name)+'</b> · <span>'+esc(ap.voiceMotto)+'</span>'
      + '<small>'+esc(ap.advantage)+' | '+esc(ap.separationRule)+'</small>';
  }
  document.getElementById('cityBackBtn').style.display =
    (L.view==='city')?'none':'inline-flex';
  var stripEl = document.getElementById('companyStrip');
  var valveBtn=document.getElementById('btnValve');
  if(valveBtn) valveBtn.style.display = liquiditySnapshot().needsEmergencyValve?'':'none';
  var placeLabel=L.location==='company' ? sectorOf(L.sector).name
    : (L.location==='site1'||L.location==='site2') && S.projects[L.location==='site1'?0:1]
      ? S.projects[L.location==='site1'?0:1].name.split('—')[0].trim()
      : PLACES[L.location].label;
  document.getElementById('worldClock').innerHTML =
    '<b class="mono">'+fmtHour(L.hour)+'</b>'
    + '<span class="wc-sep">·</span>'
    + '<span class="wc-day">ي'+S.day+'</span>'
    + '<span class="wc-light">'+lighting.label+'</span>';
  var mainProject=S.projects[0];
  if(stripEl){
    stripEl.innerHTML =
      '<span class="tchip">كاش <b class="'+(S.cash<0?'bad':'')+'">'+fmtK(S.cash)+'</b></span>'
      + '<span class="tchip">سيولة ثابتة <b class="'+(liquidityDays()<15?'bad':'')+'">'+Math.floor(liquidityDays())+' يوم</b></span>'
      + '<span class="tchip">سمعة <b>'+Math.round(S.rep)+'</b></span>'
      + '<span class="tchip">معنويات <b>'+Math.round(S.morale)+'</b></span>'
      + '<span class="tchip">الموقع <b>'+(mainProject?mainProject.progress.toFixed(1)+'%':'—')+'</b></span>'
      + '<span class="tchip">خامات <b class="'+(S.materialsLevel<35?'bad':'')+'">'+Math.round(S.materialsLevel)+'%</b></span>'
      + '<span class="tchip">تنبيهات <b class="'+(totalAlertCount()>=3?'bad':'')+'">'+totalAlertCount()+'</b></span>'
      + '<span class="tchip">محفظة شخصية <b>'+fmtK(personalTotal())+'</b></span>';
  }
  var story=S.scenario?null:currentStory();
  var voice=ceoPersonaVoice();
  var threadEl=document.getElementById('threadCue');
  if(threadEl) threadEl.textContent=dailyStoryThreadCue();
  if(S.scenario){
    var step=SCENARIO_STEPS[S.scenario.step];
    var scPack=(typeof storyPackForDay14==='function')?storyPackForDay14(S.scenario.step):null;
    var scShort=scPack?clampCopy(scPack.lines.join(' '), 155):shortScenarioScene(S.scenario.step);
    document.getElementById('lifeTitle').textContent = clampCopy((S.scenario.step+1)+'/7 · '+step.title.replace(/^\d+:\d+\s*·\s*/,''), 44);
    var lsEl=document.getElementById('lifeScene');
    lsEl.textContent = scShort;
    var oldScChip=document.getElementById('lifeTheoryChip');
    if(oldScChip) oldScChip.remove();
    if(scPack && scPack.theoryId){
      var tmpDiv=document.createElement('div');
      tmpDiv.id='lifeTheoryChip';
      tmpDiv.innerHTML=theoryChipHtml(scPack.theoryId, scPack.theoryLink, 46);
      lsEl.parentNode.appendChild(tmpDiv);
      bindTheoryChips(tmpDiv);
    }
    var wpSc=document.querySelector('#game .world-panel');
    if(wpSc) wpSc.classList.remove('is-decision-open');
    var scStaff = staffFor(SCENARIO_SECTORS[S.scenario.step]||'ceo');
    setSceneDetail(step.title, '<h1>'+esc(step.title)+'</h1><p class="sub">'+esc(step.scene)+'</p>'
      +'<div class="verdict"><b>المسؤول:</b> '+esc(scStaff.name)+' ('+esc(scStaff.role)+')<br>'
      +'<b>الدافع:</b> '+esc(scStaff.motive)+'<br><b>الخط الأحمر:</b> '+esc(scStaff.redLine)+'<br>'
      +'<b>أسلوبك الحالي:</b> '+esc(voice.label)+' — '+esc(voice.voice)+'</div>');
  } else if(story){
    var oldScChip2=document.getElementById('lifeTheoryChip');
    if(oldScChip2) oldScChip2.remove();
    var wpSt=document.querySelector('#game .world-panel');
    if(wpSt) wpSt.classList.remove('is-decision-open');
    var famConf = (S.familyMemory && S.familyMemory.pendingConfrontation && L.phase==='evening') ? S.familyMemory.pendingConfrontation : null;
    var spPool = (typeof storyPackForPool==='function')?storyPackForPool(story.id):null;
    var storyLine = famConf ? famConf.scene : (spPool ? spPool.lines.join(' ') : story.scene);
    document.getElementById('lifeTitle').textContent = clampCopy(info.label+' · '+story.title, 44);
    document.getElementById('lifeScene').textContent = clampCopy(storyLine, 155);
    setSceneDetail(story.title, '<h1>'+esc(story.title)+'</h1><p class="sub">'+esc(story.scene)+'</p>'
      +'<div class="verdict"><b>خيط اليوم:</b> '+esc(dailyStoryThreadCue())+'<br>'
      +'<b>صوتك القيادي:</b> '+esc(voice.label)+' — '+esc(voice.voice)+'</div>');
  } else {
    var oldScChip3=document.getElementById('lifeTheoryChip');
    if(oldScChip3) oldScChip3.remove();
    document.getElementById('lifeTitle').textContent = clampCopy(placeLabel+' · '+voice.label, 44);
    var workShort = L.phase==='work'
      ? (totalAlertCount()?totalAlertCount()+' تنبيه ينتظرك. المس أي غرفة للانتقال.':'القطاعات هادية. المس أي غرفة أو أسرع الزمن.')
      : info.scene;
    document.getElementById('lifeScene').textContent = clampCopy(workShort, 155);
    var curStaff = staffFor(L.sector||'ceo');
    setSceneDetail(placeLabel, '<h1>'+esc(placeLabel)+'</h1><p class="sub">'+esc(info.scene)+'</p>'
      +'<div class="verdict"><b>'+esc(curStaff.name)+':</b> '+esc(curStaff.motive)+' · خط أحمر: '+esc(curStaff.redLine)+'<br>'
      +'<b>أسلوبك:</b> '+esc(voice.label)+' — '+esc(voice.voice)+'</div>');
  }
  // Day steps: morning home -> work/weekend -> evening home -> night
  var steps=isWeekend(S.day)
    ? [['morning','صباح البيت'],['weekend',isFriday(S.day)?'قصة الجمعة':'سبت أخف'],['evening','مساء العائلة'],['night','ليل ونوم']]
    : [['morning','صباح البيت'],['work','الشغل'],['evening','مساء العائلة'],['night','ليل ونوم']];
  var order={morning:0,work:1,weekend:1,evening:2,night:3};
  document.getElementById('daySteps').innerHTML=steps.map(function(st,i){
    var idx=order[L.phase]!=null?order[L.phase]:0;
    var cls=idx===i?'on':idx>i?'done':'';
    return '<span class="'+cls+'">'+st[1]+'</span>';
  }).join('');
  var travelKey = L.location+'|'+L.view+'|'+L.sector+'|'+(sectorWalk?sectorWalk.to:'')+'|'+Math.floor(L.hour*2)+'|'+totalAlertCount()+'|'+S.inbox.length+'|'+S.telegraphs.length+'|'+(S.scenario?S.scenario.step:'free')+'|'+S.projects.map(function(p){return p.id;}).join(',');
  if(travelKey!==lastTravelKey){
    lastTravelKey=travelKey;
    var names={home:'البيت',company:'الشركة · القطاعات',
      site1:S.projects[0]?'موقع: '+S.projects[0].name.split('—')[0].trim():'موقع العمل 1',
      site2:S.projects[1]?'موقع: '+S.projects[1].name.split('—')[0].trim():'موقع العمل 2'};
    var alerts=totalAlertCount();
    document.getElementById('travelBar').innerHTML =
      '<button type="button" data-view="city" class="'+(L.view==='city'?'on':'')+'" aria-label="مدينة الشركة، '+alerts+' تنبيه حقيقي">مدينة الشركة'
      +(alerts?'<span class="alert-count" title="قرارات نشطة وإشارات مبكرة فقط">'+alerts+'</span>':'')+'</button>'
      + ['home','company','site1','site2'].map(function(k){
        var c=travelCost(L.location,k), placeAlerts=alertCountForPlace(k);
        return '<button type="button" data-place="'+k+'" class="'+(L.location===k&&L.view!=='city'?'on':'')+'">'
          +esc(names[k])+(c?' · '+c+' ساعة · طاقة −'+travelEnergyCost(c)+(isRushHour()?' · ذروة':''):' · هنا')
          +(placeAlerts?'<span class="alert-count">'+placeAlerts+'</span>':'')+'</button>';
      }).join('');
    var tbs=document.querySelectorAll('#travelBar button');
    for(var i=0;i<tbs.length;i++) tbs[i].addEventListener('click', function(){
      var v=this.getAttribute('data-view');
      if(v){ setView(v); worldInfoHtml='<b>مدينة الشركة.</b> الفيلا وبرج الشركة وموقعا المقاولات على شبكة طرق واحدة. اضغط على أي معلم: المشوار بيستهلك وقت وطاقة، ووجودك هناك بيكشف اللي التقارير بتخفيه.'; renderLife(); return; }
      var p=this.getAttribute('data-place');
      if(S.scenario && p!==S.life.location){ toast('كمّل خطوة اليوم 14 الأول — اضغط على المعلم المضيء في المدينة عشان تدخل المشهد.'); return; }
      onSelectLandmark(p);
    });
  }
  var actionKey = S.scenario ? 'sc'+S.scenario.step : S.day+'|'+L.phase+'|'+(story?story.id:'')+'|'+L.location+'|'+Math.floor(L.hour)+'|'+L.inspectedSiteToday+'|'+L.todayChoices.length;
  if(actionKey!==lastLifePhase){
    lastLifePhase=actionKey;
    if(S.scenario){
      var curStep = SCENARIO_STEPS[S.scenario.step];
      var scSec = SCENARIO_SECTORS[S.scenario.step]||'ceo';
      document.getElementById('lifeActions').innerHTML = curStep.choices.map(function(_,i){
        var a=scenarioChoiceAt(curStep,i);
        var cp=(typeof storyChoicePackForDay14==='function')?storyChoicePackForDay14(S.scenario.step, a):null;
        var attr=choiceAttributionAndConsistency(a, scSec);
        var dispT=(cp&&cp.voice)?cp.voice:a.title;
        var dispTag=(cp&&cp.logic)?cp.logic:attr.cue;
        return '<button type="button" class="life-action" data-scenario="'+i+'">'
          +'<b>'+esc(trimNoEllipsis(dispT, 40))+'</b>'
          +'<span class="opt-meta"><span class="opt-fx-short">'+bdiSigned(esc(compactFxShort(a.fx)))+'</span>'
          +'<span class="consistency-tag'+(attr.warn?' warn':'')+'">'+esc(shortTagLabel(dispTag, 18))+'</span></span></button>';
      }).join('');
      var sbs=document.querySelectorAll('#lifeActions [data-scenario]');
      for(var k=0;k<sbs.length;k++) sbs[k].addEventListener('click', function(ev){
        if(isDecisionTapDebounced(ev)) return;
        doScenarioChoice(parseInt(this.getAttribute('data-scenario'),10));
      });
      armDecisionGuard(document.getElementById('lifeActions'));
    } else if(story){
      document.getElementById('lifeActions').innerHTML = story.choices.map(function(_,i){
        var a=storyChoiceAt(story,i);
        var cp2=(typeof storyChoicePackForPool==='function')?storyChoicePackForPool(story, a):null;
        var attr=choiceAttributionAndConsistency(a, L.phase==='work'?L.sector:'ceo');
        var dispT2=(cp2&&cp2.voice)?cp2.voice:a.title;
        var dispTag2=(cp2&&cp2.logic)?cp2.logic:attr.cue;
        return '<button type="button" class="life-action" data-story="'+i+'">'
          +'<b>'+esc(trimNoEllipsis(dispT2, 40))+'</b>'
          +'<span class="opt-meta"><span class="opt-fx-short">'+bdiSigned(esc(compactFxShort(a.fx)))+'</span>'
          +'<span class="consistency-tag'+(attr.warn?' warn':'')+'">'+esc(shortTagLabel(dispTag2, 16))+'</span></span></button>';
      }).join('');
      var sbs2=document.querySelectorAll('#lifeActions [data-story]');
      for(var k2=0;k2<sbs2.length;k2++) sbs2[k2].addEventListener('click', function(ev){
        if(isDecisionTapDebounced(ev)) return;
        doStoryChoice(parseInt(this.getAttribute('data-story'),10));
      });
      armDecisionGuard(document.getElementById('lifeActions'));
    } else if(L.phase==='work'){
      document.getElementById('lifeActions').innerHTML='';
    } else {
      document.getElementById('lifeActions').innerHTML='';
    }
  }
  renderSectorMeeting();
  var nightPanel=document.getElementById('nightPanel');
  if(!S.scenario && L.phase==='night'){
    var ds=L.dayStart||{cash:S.cash,morale:S.morale,rep:S.rep,family:L.family,energy:L.energy,stress:L.stress,progress:0,materials:S.materialsLevel};
    nightPanel.className='night-panel show';
    nightPanel.innerHTML='<h3>حصيلة يوم '+S.day+' ('+weekdayOf(S.day)+')</h3>'
      +'<p>'+esc(clampCopy((L.workedOvertimeToday?'سهرة أوفرتايم ستخصم من استرداد النوم. ':'رجعت بموعدك. ')+(S.delayed.length?S.delayed.length+' عواقب مؤجلة في السببية.':'لا عواقب قريبة.'), 140))+'</p>'
      +'<div class="recap">'
      +'<div>كاش<b>'+fmtK(ds.cash)+'←'+fmtK(S.cash)+'</b></div>'
      +'<div>عائلة/طاقة<b>'+Math.round(L.family)+' / '+Math.round(L.energy)+'</b></div>'
      +'<div>خامات<b>'+Math.round(S.materialsLevel)+'%</b></div>'
      +'</div>'
      +'<button type="button" class="btn primary sleep-btn" id="sleepBtn">نام وابدأ يوم جديد ('+weekdayOf(S.day+1)+')</button>';
    document.getElementById('sleepBtn').addEventListener('click', sleepToNextDay);
  } else {
    nightPanel.className='night-panel'; nightPanel.innerHTML='';
  }
  if(S.scenario || story) setSheetState('decision');
  else if(!S.scenario && L.phase==='night') setSheetState('night');
  else if(L.phase!=='work') setSheetState(Date.now() < (window.__outcomeBeatUntil || 0) ? 'dialogue' : 'watch');
  if(worldInfoHtml) document.getElementById('worldInfo').innerHTML = worldInfoHtml;
}

