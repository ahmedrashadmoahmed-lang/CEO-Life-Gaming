/* ============================ STATE ============================ */
var S = null;         // game state
var selectedSector = SECTORS[0];
var selectedPersonaId = 'engineer';
var timer = null, speed = 1;
var uid = 1;

/* Seeded Mulberry32 PRNG for deterministic, reproducible gameplay runs.
   Visual-only ambient animations stay separate so FPS never shifts sim RNG. */
var fallbackRngState = 20261220;
function nextRand(){
  var t;
  if(S && typeof S.rngState==='number'){
    S.rngState = (S.rngState + 0x6D2B79F5) | 0;
    t = S.rngState;
  } else {
    fallbackRngState = (fallbackRngState + 0x6D2B79F5) | 0;
    t = fallbackRngState;
  }
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function rnd(a,b){ return a + nextRand()*(b-a); }
function ri(a,b){ return Math.floor(rnd(a,b+1)); }
function pick(arr){ return arr[Math.floor(nextRand()*arr.length)]; }
/* Option order is shuffled per instance so position never teaches the
   answer: bot runs showed first-choice winning 97% before this. The
   shuffled order lives on the instance (decision opts are saved as-is,
   story order is saved beside storyId), so reloads keep the same order. */
function shuffledCopy(arr){
  var a=arr.slice();
  for(var i=a.length-1;i>0;i--){ var j=Math.floor(nextRand()*(i+1)); var t=a[i]; a[i]=a[j]; a[j]=t; }
  return a;
}
function clamp(v,lo,hi){ return Math.max(lo, Math.min(hi, v)); }
function fmt(n){
  var neg = n<0; n = Math.abs(Math.round(n));
  var s = n.toLocaleString('en-US');
  return (neg?'−':'') + s;
}
function fmtK(n){
  if(Math.abs(n)>=1000000) return (n/1000000).toFixed(2).replace(/\.?0+$/,'') + ' مليون';
  if(Math.abs(n)>=1000) return Math.round(n/1000) + ' ألف';
  return fmt(n);
}
function esc(s){ return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
/* Signed figures stay LTR inside Arabic lines, so the sign never jumps sides. */
function bdiSigned(html){ return String(html).replace(/([+\u2212-]\d[\d,]*(?:\.\d+)?%?)/g,'<bdi dir="ltr">$1</bdi>'); }

/* Event economics are data, not presentation copy. Scenario/inbox rendering reads
   these numbers; the engine schedules the same numbers in the Causal Ledger. */
var DAY14_ECONOMICS = {
  receivable:{
    current:120000, discountRate:.08, discountNet:110400, discountDueInDays:2,
    nextEstimate:90000, nextRange:[70000,110000], futureDiscountRate:.10,
    futureDiscount:9000, futureDiscountDueDay:55,
    overdraftPrincipal:120000, overdraftInterest:18000, overdraftNet:102000,
    overdraftRepay:138000, overdraftDueDay:44, breakEvenNext:84000
  },
  supplier:{
    invoiceDelayed:70000, delayDays:10, relationshipThreshold:55,
    fee:3500, feeDueDay:24, strongRebate:14400, strongRebateDueDay:38,
    weakPenalty:18000, weakDueDay:24
  },
  karim:{
    raiseNow:22000, raiseMorale:12, raiseLaterCost:8000, raiseLaterMorale:-2,
    bonusNow:8000, bonusMorale:7, bonusLater:24000, bonusLaterMorale:3,
    dueDay:44
  },
  mall:{
    advance:90000, projectValue:420000, projectDays:240,
    inHouse:{morale:-10,quality:-4,delayedDays:28,rework:58000,delayedMorale:-4,delayedRep:-5,netCash:32000},
    subcontract:{advanceKept:38000,morale:-2,quality:-2,reliability:62,dependencyGain:18,
      milestoneDays:35,milestoneKept:34000,supervision:26000,milestoneQuality:-3,milestoneRep:-2,
      renewalDays:56,renewalCost:18000,renewalRep:-1,netCash:28000},
    decline:{rep:5,morale:4,quality:3,progress:1.5,referralDays:42,referralCash:28000,referralRep:3,referralSat:3,netCash:28000}
  },
  materials:{
    shortagePct:20, startingLevel:18,
    emergency:{cost:24000,level:85,progress:1.5,health:12,rep:3,morale:3,delayedDays:28,premium:9000,delayedQuality:-1,netCash:-33000},
    confront:{idleCost:12000,level:55,progress:0,health:-2,rep:-2,morale:-5,relationshipLoss:4,threshold:55,
      delayedDays:21,stoppagePenalty:20000,strongCompensation:28000,weakCompensation:6000,
      strongNetCash:-4000,weakNetCash:-26000},
    cheap:{cost:8000,level:70,progress:.9,health:6,quality:-4,rep:-3,morale:-2,qualityThreshold:60,
      delayedDays:35,strongRework:18000,weakRework:40000,strongNetCash:-26000,weakNetCash:-48000}
  }
};
function cloneDelta(delta){
  var out={}; if(!delta) return out;
  for(var k in delta) out[k]=delta[k];
  return out;
}
function deltaSummary(delta, scaleMoney){
  if(!delta) return 'من غير أثر رقمي';
  var ms=scaleMoney?moneyScale():1, parts=[];
  function money(lab,v){ if(v) parts.push(lab+' '+(v>0?'+':'−')+fmt(Math.abs(v*ms))+' ج.م'); }
  function pts(lab,v){ if(v) parts.push(lab+' '+(v>0?'+':'−')+fmt(Math.abs(v))); }
  money('كاش',delta.cash); money('ديون',delta.debt); money('مستحقات',delta.receivable);
  pts('معنويات',delta.morale); pts('سمعة',delta.rep); pts('جودة',delta.quality);
  pts('رضا عملاء',delta.sat); pts('ثقة مجلس',delta.trust); pts('حصة سوقية',delta.share);
  if(delta.emp) parts.push('فريق '+(delta.emp>0?'+':'−')+fmt(Math.abs(delta.emp)));
  return parts.length?parts.join(' · '):'من غير أثر رقمي';
}
function evalConditionRule(rule){
  // Declarative, serializable ConditionRule over MetricPaths (no functions)
  if(!rule) return true;
  if(Array.isArray(rule)) return rule.every(evalConditionRule);
  var liqLevel=typeof liquiditySnapshot==='function'?liquiditySnapshot().level:'healthy';
  var paths={cash:S.cash,debt:S.debt,morale:S.morale,rep:S.rep,quality:S.quality,
    trust:S.trust,boardTrust:S.trust,materials:S.materialsLevel,receivables:S.receivables,
    'liquidity.level':liqLevel,liquidityLevel:liqLevel,
    family:S.life.family,energy:S.life.energy,stress:S.life.stress,day:S.day};
  var v=paths[rule.metric]; if(v==null) return true;
  if(rule.op==='>=') return v>=rule.value;
  if(rule.op==='<=') return v<=rule.value;
  if(rule.op==='>') return v>rule.value;
  if(rule.op==='<') return v<rule.value;
  if(rule.op==='!='||rule.op==='!==') return v!==rule.value;
  return v===rule.value;
}
function scheduleDelayedEffect(effect){
  var cond=effect.condition||(Array.isArray(effect.successConditions)&&effect.successConditions.length?effect.successConditions:null);
  var item={
    dueDay:effect.dueDay, // always decisionDay + dueInDays offset
    delta:cloneDelta(effect.delta),
    chance:effect.chance, fallbackDelta:effect.fallbackDelta?cloneDelta(effect.fallbackDelta):null,
    condition:cond, fallbackMsg:effect.fallbackMsg||effect.fallbackText||null,
    msg:effect.msg,
    originDecisionId:effect.originDecisionId,
    originTitle:effect.originTitle,
    originChoice:effect.originChoice,
    originDay:effect.originDay==null?S.day:effect.originDay
  };
  S.delayed.push(item);
  S.delayed.sort(function(a,b){ return a.dueDay-b.dueDay; });
  if(typeof renderCausalLedger==='function') renderCausalLedger();
  return item;
}
/* One liquidity basis everywhere: fixed obligations only (payroll + rent + bank
   interest) spread over 30 days. Collections and variable COGS are excluded, so
   the badge is a conservative runway, not a forecast. Actual cash still leaves
   on calendar dates (rent day 1, bank day 15, payroll day 25) — no double count. */
function fixedMonthlyObligations(){ return payroll()+S.sector.rent+monthlyInterest(); }
function dailyFixedCost(){ return fixedMonthlyObligations()/30; }
function liquidityDays(){ return S.cash>0 ? S.cash/dailyFixedCost() : 0; }
function liquidityLabel(){ return Math.floor(liquidityDays())+' يوم سيولة ثابتة'; }
/* Week calendar shown in UI: day 1 = Monday, so Friday is the main family
   holiday and Saturday a lighter optional day (Ahmed's actual weekend). */
var WEEKDAYS=['الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت','الأحد'];
function weekdayOf(day){ return WEEKDAYS[((day-1)%7+7)%7]; }
function isFriday(day){ return ((day-1)%7)===4; }
function isSaturday(day){ return ((day-1)%7)===5; }
function isWeekend(day){ return isFriday(day)||isSaturday(day); }
/* Liquidity forecast aware of near flows (v2 concept): cash + expected
   collections - calendar obligations inside the horizon. */
function projectedCash(horizon){
  var net=S.cash, dt=dateOf(S.day);
  net += S.receivables*Math.min(.85, horizon/Math.max(14,S.sector.recvDays))*.8;
  for(var d=1;d<=horizon;d++){
    var nd=dateOf(S.day+d);
    if(nd.d===1) net-=S.sector.rent;
    if(nd.d===15) net-=monthlyInterest()+Math.min(S.debt,S.debt*.012+8000);
    if(nd.d===25) net-=payroll();
  }
  S.delayed.forEach(function(e){ var due=e.dueDay==null?e.day:e.dueDay;
    if(due>S.day && due<=S.day+horizon && e.delta && e.delta.cash) net+=e.delta.cash; });
  return Math.round(net);
}
function liqLevelAr(level){
  return {healthy:'سيولة آمنة',yellow:'سيولة حذرة',red:'سيولة خطرة',critical:'سيولة حرجة'}[level]||'سيولة حذرة';
}
function liquiditySnapshot(){
  var projected14d=projectedCash(14), days=liquidityDays(), level='healthy';
  if(S.cash<0 || projected14d<-50000) level='critical';
  else if(projected14d<0 || days<14) level='red';
  else if(projected14d<60000 || days<30) level='yellow';
  return {level:level, projected14d:projected14d, liquidityDays:days,
    needsEmergencyValve:level==='critical' && S.valveUses<3};
}
/* ---- Personal wallet: separate legal/financial personality ----
   CEO salary is carved out of the existing payroll obligation (no double
   company cost): on payroll day the company pays total payroll as before,
   and the salary slice lands in the personal wallet. Household costs,
   savings, personal loans and car/house goals never touch company cash.
   Owner drawings are the explicit exception: costly, taxed, partly
   repayable, and damaging to board trust/governance. */
var PERSONAL_GOALS={
  car:{label:'عربية عائلية',price:300000,down:60000,installment:9500,termMonths:30,householdAdd:2000},
  house:{label:'بيت أكبر للعائلة',price:700000,down:85000,installment:14000,termMonths:60,householdAdd:4000}
};
function personalTotal(){ return S.personal.personalCash+S.personal.personalSavings; }
function householdMonthly(){
  return S.personal.monthlyFamilyExpenses+(S.personal.assets.carTier>0?PERSONAL_GOALS.car.householdAdd:0)
    +(S.personal.assets.homeTier>1?PERSONAL_GOALS.house.householdAdd:0);
}
function personalInstallments(){
  var loans=S.personal.loans||{};
  return ((loans.car||0)>0?PERSONAL_GOALS.car.installment:0)
    +((loans.house||0)>0?PERSONAL_GOALS.house.installment:0);
}
function personalPressure(){
  var P=S.personal;
  if(P.personalDebt>250000||personalTotal()<30000) return 'high';
  if(P.personalDebt>80000||personalTotal()<90000) return 'medium';
  return 'low';
}
function payPersonal(amount){
  var P=S.personal, fromWallet=Math.min(P.personalCash,amount);
  P.personalCash-=fromWallet; amount-=fromWallet;
  var fromSavings=Math.min(P.personalSavings,amount);
  P.personalSavings-=fromSavings; amount-=fromSavings;
  if(amount>0){ P.personalDebt+=amount; lifeFx({stress:6,family:-3}); }
  return amount;
}
function processPersonalFinance(dt,tickSnapshot){
  var P=S.personal;
  // Owner-drawing repayments due back to the company
  for(var i=P.obligations.length-1;i>=0;i--){
    if(S.day>=P.obligations[i].dueDay){
      var ob=P.obligations[i];
      payPersonal(ob.amount); S.cash+=ob.amount;
      tickSnapshot.obligations.push('رد سحب مالك للشركة +'+fmt(ob.amount));
      addLog('<b>رد سحب مالك:</b> رجّعت <b>'+fmtK(ob.amount)+'</b> من مالك الشخصي لخزينة الشركة في معاد الالتزام. فصل الذمة مش كلام.');
      P.obligations.splice(i,1);
    }
  }
  if(dt.d===30){
    // Day 30: CEO salary leaves the company into personalCash, then the
    // family budget leaves personalCash. Two wallets, two ledgers.
    S.cash-=P.monthlySalary; P.personalCash+=P.monthlySalary;
    tickSnapshot.obligations.push('مرتبك كرئيس تنفيذي +'+fmt(P.monthlySalary));
    var hh=householdMonthly(), short=payPersonal(hh);
    tickSnapshot.obligations.push('مصروفات عائلة شخصية −'+fmt(hh));
    if(S.day-P.lastDrawingDay>=30){
      P.separationMonths++;
      S.trust=clamp(S.trust+.5,0,100); S.rep=clamp(S.rep+.25,0,100); bumpAxis('ethics',1);
      addLog('<b>يوم 30 — مرتب ومصروفات عائلة:</b> مرتبك <b>'+fmtK(P.monthlySalary)+'</b> دخل محفظتك الشخصية وخرجت مصروفات بيت <b>'+fmtK(hh)+'</b> منها، من غير خلط ذمم. فصل الذمة شهر '+P.separationMonths+': حوكمة وسمعة وثقة مجلس بتتحسن.','good');
    } else {
      addLog('<b>يوم 30 — مرتب ومصروفات عائلة:</b> مرتبك <b>'+fmtK(P.monthlySalary)+'</b> دخل محفظتك وخرجت مصروفات بيت <b>'+fmtK(hh)+'</b>. خلط الذمم الأخير لسه مكسّر التزام الفصل قدام المجلس.');
    }
    if(short>0) addLog('<b>ضغط شخصي:</b> مصروفات العائلة غطاها دين شخصي. البيت حس إن مرتبك مش مكفي أسلوب حياتكم.','bad');
  }
  if(dt.d===10 && personalInstallments()>0){
    var inst=personalInstallments();
    if(!P.loans) P.loans={car:0,house:0};
    if(P.loans.car>0) P.loans.car--;
    if(P.loans.house>0) P.loans.house--;
    payPersonal(inst); P.personalDebt=Math.max(0,P.personalDebt-inst*.85);
    tickSnapshot.obligations.push('أقساط شخصية −'+fmt(inst));
    addLog('<b>أقساط شخصية:</b> دفعت <b>'+fmtK(inst)+'</b> من مالك الشخصي. الدين الشخصي المتبقي '+fmtK(P.personalDebt)+'.');
  }
}
function officialDividend(amount){
  var P=S.personal;
  if(liquiditySnapshot().level!=='healthy'){ toast('توزيع الأرباح الرسمي متاح فقط عند سيولة آمنة'); return false; }
  if(S.trust<58){ toast('مجلس الإدارة رفض توزيع الأرباح: ثقة المجلس '+Math.round(S.trust)+'% أقل من حد الموافقة 58%'); return false; }
  if(S.day-P.lastDividendDay<90){ toast('توزيع أرباح رسمي واحد كل ربع سنة، بعد موافقة المجلس ومراجعة السيولة'); return false; }
  var received=Math.round(amount*.90);
  S.cash-=amount; P.personalCash+=received; P.lastDividendDay=S.day;
  S.trust=clamp(S.trust-1,0,100); bumpAxis('ethics',3);
  scheduleDelayedEffect({dueDay:S.day+30,delta:{trust:2,rep:1},
    condition:{metric:'liquidity.level',op:'==',value:'healthy'},
    fallbackDelta:{trust:-4},fallbackMsg:'اجتماع المجلس التالي: التوزيع حصل وبعدين السيولة اتدهورت، فالمجلس شدد شروط التوزيع الجاي.',
    msg:'اجتماع المجلس التالي راجع توزيع الأرباح الرسمي: التوزيع كان موثقًا والسيولة فضلت آمنة، فالثقة زادت.',
    originDecisionId:'dividend-'+S.day,originTitle:'توزيع أرباح رسمي',originChoice:'توزيع '+fmt(amount),originDay:S.day});
  addLog('<b>توزيع أرباح رسمي:</b> وافق المجلس لأن السيولة آمنة وثقته '+Math.round(S.trust)+'%. خرج <b>'+fmtK(amount)+'</b> من الشركة ووصلك '+fmtK(received)+' بعد ضريبة 10%، من غير خلط ذمم ولا التزام رد.','good');
  hideModal(); renderAll(); persistSave(true); return true;
}
function ownerDrawing(amount){
  if(!S||S.over) return false;
  var P=S.personal, tier=amount>=300000?3:amount>=150000?2:1;
  var received=Math.round(amount*.92), repay=Math.round(amount*.70);
  S.cash-=amount; P.personalCash+=received;
  P.drawings+=amount; P.comminglingCount++; P.lastDrawingDay=S.day; P.separationMonths=0;
  var perTrustMul = (typeof activePersona === 'function' && activePersona().simMods) ? (activePersona().simMods.comminglingTrustMul || 1) : 1;
  if(P.comminglingCount>=2){ S.trust=clamp(S.trust-4*perTrustMul,0,100); addLog('<b>مخالفة متكررة:</b> ده خلط الذمم رقم '+P.comminglingCount+'. المجلس بقى شايف نمط مش غلطة، وثقته نزلت إضافيًا والمراجع هيوسع الفحص.','bad'); }
  S.trust=clamp(S.trust-[0,3,6,10][tier]*perTrustMul,0,100);
  S.rep=clamp(S.rep-[0,1,3,5][tier],0,100);
  bumpAxis('ethics',-[0,6,12,20][tier]); lifeFx({stress:3*tier});
  P.obligations.push({dueDay:S.day+60,amount:repay});
  scheduleDelayedEffect({dueDay:S.day+22,delta:{trust:-3*tier-(P.comminglingCount>=2?5:0),rep:-tier-(P.comminglingCount>=2?3:0)},
    msg:(P.comminglingCount>=2?'مراجع الحسابات فعّل وضع المخالفة المتكررة: خلط الذمم اتكرر '+P.comminglingCount+' مرات، فطلب خطة تصحيح ومراجعة موسعة قدام المجلس.':'مراجع الحسابات اكتشف خلط الذمم رقم '+P.comminglingCount+' وطلب تفسيرًا مكتوبًا من المجلس.'),
    originDecisionId:'commingling-audit-'+S.day+'-'+P.comminglingCount,originTitle:'خلط ذمم بسحب مباشر',
    originChoice:'سحب '+fmt(amount),originDay:S.day});
  scheduleDelayedEffect({dueDay:S.day+35,delta:{cash:-Math.round(amount*.03),trust:-2*tier},
    msg:'البنك لاحظ سحب المالك فرفع تكلفة المتابعة وشدد شروط التمويل.',
    originDecisionId:'commingling-bank-'+S.day+'-'+P.comminglingCount,originTitle:'خلط ذمم بسحب مباشر',
    originChoice:'سحب '+fmt(amount),originDay:S.day});
  scheduleDelayedEffect({dueDay:S.day+30,delta:{cash:-Math.round(amount*.05),trust:-tier},
    msg:'ضريبة ورسوم خلط الذمم '+fmt(amount)+' ظهرت في مراجعة الحوكمة.',
    originDecisionId:'commingling-'+S.day+'-'+P.comminglingCount,originTitle:'سحب مالك من الشركة',
    originChoice:'سحب '+fmt(amount),originDay:S.day});
  addLog('<b>خلط ذمم (سحب مباشر رقم '+P.comminglingCount+'):</b> خرج <b>'+fmtK(amount)+'</b> من كاش الشركة، وصلك شخصيًا '+fmtK(received)+' بعد خصم 8%. ثقة المجلس والسمعة والحوكمة دفعوا التمن، وملتزم ترد '+fmtK(repay)+' للشركة بعد 60 يوم.','bad');
  hideModal(); renderAll();
  if(!checkTerminalAfterAction()) persistSave(true);
  return true;
}
function buyPersonalGoal(kind,useLoan){
  var P=S.personal,g=PERSONAL_GOALS[kind];
  if(!g||(kind==='car'?P.assets.carTier>0:P.assets.homeTier>1)) return false;
  var need=useLoan?g.down:g.price;
  if(P.personalCash<need){
    var short=need-P.personalCash;
    toast('عجز شخصي '+fmtK(short)+': محفظتك الجارية '+fmtK(P.personalCash)+' لا تكفي '+(useLoan?'مقدم':'ثمن')+' '+g.label+' ('+fmtK(need)+'). أجل الشراء أو اسحب من مدخراتك الشخصية أولًا — كاش الشركة مش محفظتك.');
    addLog('<b>تأجيل شراء '+g.label+':</b> فصل الذمة منع الشراء لأن محفظتك الشخصية ناقصة '+fmtK(short)+' عن '+(useLoan?'المقدم':'الثمن')+'. لا خلط ولا شراء بالعافية.');
    renderAll(); return false;
  }
  P.personalCash-=need;
  var totalCost=useLoan?g.down+g.installment*g.termMonths:g.price;
  if(useLoan){ P.personalDebt+=g.price-g.down; if(!P.loans) P.loans={car:0,house:0}; P.loans[kind]=g.termMonths; }
  if(kind==='car') P.assets.carTier=1; else P.assets.homeTier=2;
  if(kind==='car') lifeFx({family:6,stress:-4,energy:2});
  else lifeFx({family:12,stress:-8,health:3});
  scheduleDelayedEffect({dueDay:S.day+30,delta:{trust:2,rep:1},
    condition:{metric:'boardTrust',op:'>=',value:40},
    fallbackDelta:{trust:-1},fallbackMsg:'المجلس لاحظ شراءك الشخصي وسأل عن مصدره، وثقتك المهتزة خلت الإجابة أصعب.',
    msg:'المجلس عرف إن '+g.label+' اتشرت من مالك الشخصي بفصل ذمة كامل، فثقته في حوكمتك زادت.',
    originDecisionId:'separation-'+kind+'-'+S.day,originTitle:'شراء شخصي بفصل ذمة',
    originChoice:g.label+(useLoan?' بمقدم وقسط شخصي':' كاش شخصي'),originDay:S.day});
  addLog('<b>'+g.label+':</b> اشتريتها من محفظتك الشخصية'+(useLoan?' بمقدم '+fmtK(g.down)+' + قسط '+fmtK(g.installment)+'/شهر لمدة '+g.termMonths+' شهر (إجمالي تكلفة '+fmtK(totalCost)+')':' كاش '+fmtK(g.price))+'. كاش الشركة ما اتلمسش.','good');
  celebrate(null,null,kind==='car'?'عربية جديدة للعائلة':'بيتنا كبر');
  renderAll(); persistSave(true); return true;
}
function openGoalEvent(kind){
  var P=S.personal,g=PERSONAL_GOALS[kind];
  var short=Math.max(0,g.down-P.personalCash);
  var totalCost=g.down+g.installment*g.termMonths;
  showModal('<h2>حدث شراء: '+g.label+' — 3 مسارات</h2>'
    +'<p class="sub">الثمن '+fmtK(g.price)+' · مقدم '+fmtK(g.down)+' + قسط '+fmtK(g.installment)+'/شهر × '+g.termMonths+' شهر · إجمالي تكلفة التقسيط '+fmtK(totalCost)+'. محفظتك الجارية '+fmtK(P.personalCash)+(short?' · <b>عجز مقدم '+fmtK(short)+'</b>':'')+'. أي مسار من الشركة يمر أولًا على محفظتك الشخصية ثم الشراء منها.</p>'
    +'<div class="focus-grid">'
    +'<button class="focus-btn" data-goal-path="separation"><b>1) فصل ذمة: مقدم + قسط شخصي</b><span>'+(short?'عجز '+fmtK(short)+' — هيتأجل الشراء لحد ما مرتبك/مدخراتك تكفي':'من محفظتك الشخصية مباشرة، وكاش الشركة ما يتلمسش')+'</span></button>'
    +'<button class="focus-btn" data-goal-path="dividend"><b>2) توزيع أرباح رسمي ثم شراء</b><span>فقط عند سيولة آمنة وموافقة مجلس؛ يدخل محفظتك الشخصية بعد ضريبة 10% ثم تشتري</span></button>'
    +'<button class="focus-btn" data-goal-path="commingling"><b>3) خلط ذمم: سحب مباشر ثم شراء</b><span>يدخل محفظتك الشخصية بعد خصم 8%، مع تسجيل خلط ذمم وآثار مراجع وبنك وضريبة وثقة والتزام رد</span></button>'
    +'<button class="focus-btn" id="goalEventCancel"><b>تأجيل الشراء</b><span>البيت يستنى، والسيولة والحوكمة أهم النهاردة</span></button>'
    +'</div>');
  pauseForModal();
  var btns=document.querySelectorAll('[data-goal-path]');
  for(var i=0;i<btns.length;i++) btns[i].addEventListener('click',function(){
    var path=this.getAttribute('data-goal-path');
    hideModal();
    if(path==='separation') buyPersonalGoal(kind,true);
    else if(path==='dividend'){ if(officialDividend(100000)) buyPersonalGoal(kind,true); }
    else if(path==='commingling'){ ownerDrawing(150000); buyPersonalGoal(kind,true); }
    if(modalPausedSpeed!=null){setSpeed(modalPausedSpeed);modalPausedSpeed=null;}
  });
  document.getElementById('goalEventCancel').addEventListener('click',function(){
    hideModal();
    addLog('<b>تأجيل '+g.label+':</b> أجلت الشراء بدل خلط الذمم. فصل الذمة قرار بيتاخد وقت الإغراء.','good');
    if(modalPausedSpeed!=null){setSpeed(modalPausedSpeed);modalPausedSpeed=null;}
    renderAll();
  });
}
function renderPersonalWallet(){
  var el=document.getElementById('personalWallet');
  if(!el||!S) return;
  var P=S.personal,total=personalTotal();
  function goalHtml(kind){
    var g=PERSONAL_GOALS[kind],owned=kind==='car'?P.assets.carTier>0:P.assets.homeTier>1;
    var pct=owned?100:clamp(total/g.price*100,0,100);
    var short=Math.max(0,g.down-P.personalCash);
    return '<div class="goal"><div class="wallet-row"><span>هدف: '+g.label+' ('+fmtK(g.price)+')</span><b>'
      +(owned?'اتحقق':'محفظتك '+Math.round(pct)+'%')+'</b></div>'
      +'<div class="goalbar"><i style="width:'+pct+'%"></i></div>'
      +(owned?'':'<div class="hint">مقدم '+fmtK(g.down)+' + قسط '+fmtK(g.installment)+'/شهر × '+g.termMonths+' شهر · إجمالي '+fmtK(g.down+g.installment*g.termMonths)+(short?' · عجز مقدم '+fmtK(short):'')+'</div>'
        +'<div class="wallet-actions">'
        +'<button type="button" class="btn small" data-personal="event-'+kind+'">حدث الشراء: 3 مسارات</button>'
        +'<button type="button" class="btn small" data-personal="buy-'+kind+'-cash" '+(P.personalCash<g.price?'disabled':'')+'>شراء كاش شخصي</button>'
        +'<button type="button" class="btn small" data-personal="buy-'+kind+'-loan" '+(short?'disabled':'')+'>مقدم '+fmtK(g.down)+' + قسط شخصي</button></div>')
      +'</div>';
  }
  var liq=liquiditySnapshot(), installments=personalInstallments();
  var monthlyCommitment=householdMonthly()+installments;
  var monthlyNet=P.monthlySalary-monthlyCommitment;
  var personalDeficit=P.personalCash<0||monthlyNet<0;
  var auditBadge=P.comminglingCount>0
    ? '<span class="badge" style="color:#e8a48f;border-color:#7a4a38">شارة تدقيق: خلط ذمم ×'+P.comminglingCount+'</span>'
    : '<span class="badge" style="color:#c3d4a8">ذمة مفصولة · '+P.separationMonths+' شهر بلا سحوبات</span>';
  el.innerHTML='<h3>محفظتان منفصلتان '+auditBadge+'</h3>'
    +'<p class="hint">3 مسارات لعربية/بيت: فصل ذمة من مدخراتك أو تقسيط شخصي، أو توزيع أرباح رسمي فقط عند سيولة آمنة وموافقة مجلس، أو خلط ذمم بسحب مباشر يسيب أثر مراجع وبنك وضريبة وثقة.</p>'
    +'<div class="wallet-grid">'
    +'<div class="wallet-box"><h4>كاش الشركة</h4>'
    +'<div class="wallet-row"><span>الكاش</span><b>'+fmtK(S.cash)+'</b></div>'
    +'<div class="wallet-row"><span>ديون الشركة</span><b>'+fmtK(S.debt)+'</b></div>'
    +'<div class="wallet-row"><span>سيولة ثابتة</span><b>'+Math.floor(liquidityDays())+' يوم</b></div>'
    +'<div class="wallet-row"><span>سحوبات مالك متراكمة</span><b>'+fmtK(P.drawings)+'</b></div>'
    +'<div class="wallet-row"><span>مرات خلط الذمم</span><b>'+P.comminglingCount+'</b></div></div>'
    +'<div class="wallet-box"><h4>محفظتك الشخصية</h4>'
    +'<div class="wallet-row"><span>محفظة جارية</span><b>'+fmtK(P.personalCash)+'</b></div>'
    +'<div class="wallet-row"><span>مدخرات شخصية</span><b>'+fmtK(P.personalSavings)+'</b></div>'
    +'<div class="wallet-row"><span>دين شخصي</span><b>'+fmtK(P.personalDebt)+'</b></div>'
    +'<div class="wallet-row"><span>مرتبك الشهري (جزء من مرتبات الشركة)</span><b>'+fmtK(P.monthlySalary)+'</b></div>'
    +'<div class="wallet-row"><span>التزام شهري: بيت '+fmtK(householdMonthly())+(installments?' + أقساط شخصية '+fmtK(installments):'')+'</span><b>'+fmtK(monthlyCommitment)+'</b></div>'
    +'<div class="wallet-row"><span>صافي شخصي شهري (مرتب − التزام)</span><b style="color:'+(monthlyNet<0?'#e8a48f':'#c3d4a8')+'">'+(monthlyNet>=0?'+':'')+fmtK(monthlyNet)+'</b></div>'
    +(personalDeficit?'<div class="wallet-row"><span style="color:#e8a48f">عجز شخصي: الصافي أو المحفظة بالسالب — الحل من مرتبك/مدخراتك، مش كاش الشركة</span><b style="color:#e8a48f">تنبيه</b></div>':'')
    +'<div class="wallet-row"><span>فصل ذمة بلا سحوبات</span><b>'+P.separationMonths+' شهر</b></div>'
    +goalHtml('car')+goalHtml('house')
    +'</div></div>'
    +'<div class="wallet-actions">'
    +'<button type="button" class="btn small" data-personal="save" '+(P.personalCash<20000?'disabled':'')+'>حوّل 20 ألف للمدخرات</button>'
    +'<button type="button" class="btn small" data-personal="unsave" '+(P.personalSavings<20000?'disabled':'')+'>اسحب 20 ألف من المدخرات</button>'
    +'<button type="button" class="btn small" data-personal="dividend" '+(liq.level!=='healthy'?'disabled title="ممنوع قبل القرار: سيولة الشركة '+liqLevelAr(liq.level)+' — التوزيع الرسمي عند سيولة آمنة فقط"':'') +'>توزيع أرباح رسمي'+(liq.level!=='healthy'?' (ممنوع: '+liqLevelAr(liq.level)+')':' بموافقة المجلس')+'</button>'
    +'<button type="button" class="btn small" data-personal="owner-inject" '+(P.personalCash<25000?'disabled':'')+'>ضخ تمويل مالك موثق (قرض مساهم)</button>'
    +'<button type="button" class="btn small danger" data-personal="drawing">خلط ذمم: سحب مباشر</button>'
    +'</div>';
}
function bumpAxis(k,v){ if(S.axes) S.axes[k]=clamp(S.axes[k]+v,-100,100); }
function alertCountForPlace(place){
  if(!S) return 0;
  if(S.scenario){
    // Real unresolved crises in the lived day; coffee/dinner are not alerts.
    var byStep={1:'company',2:'company',3:'company',5:'site1'};
    var n=0;
    for(var i=S.scenario.step;i<SCENARIO_STEPS.length;i++) if(byStep[i]===place) n++;
    return n;
  }
  var count=0;
  S.inbox.concat(S.telegraphs).forEach(function(d){ if(d.place===place) count++; });
  (S.snoozed||[]).forEach(function(x){ if(x.d && x.d.place===place) count++; });
  return count;
}
function totalAlertCount(){
  return ['home','company','site1','site2'].reduce(function(a,k){return a+alertCountForPlace(k);},0);
}
function lightingForHour(hour){
  if(hour<11) return {id:'morning',label:'صباح',sky:['#7fb6dd','#f6cf9a','#f9e3bd'],window:'#ffe1a0',tint:'rgba(255,190,90,.05)',dark:false};
  if(hour<16.5) return {id:'noon',label:'ظهر',sky:['#5fb2e8','#bfe6f7','#e8f7ee'],window:'#cfeeff',tint:'rgba(255,255,255,0)',dark:false};
  if(hour<19.5) return {id:'sunset',label:'غروب',sky:['#4a4a86','#c96f4a','#f2a65a'],window:'#ffd98a',tint:'rgba(251,120,50,.10)',dark:true};
  return {id:'night',label:'ليل',sky:['#101c34','#26345c','#4a3a5c'],window:'#ffd98a',tint:'rgba(10,18,40,.18)',dark:true};
}

/* ============================ START SCREEN ============================ */
function renderSectors(){
  var g = document.getElementById('sectorGrid');
  g.innerHTML = SECTORS.map(function(s){
    var locked = s.id!=='contracting'; // MVP scope: contracting only
    return '<button class="sector'+(s===selectedSector?' sel':'')+'" data-id="'+s.id+'" aria-pressed="'+(s===selectedSector)+'"'+(locked?' disabled style="opacity:.45;cursor:not-allowed"':'')+'>'
      + '<span class="ic" style="background:'+s.color+'22;color:'+s.color+'">'+ICONS[s.icon]+'</span>'
      + '<h3>'+s.name+(locked?' <span style="font-size:.76rem;color:var(--faint)">· موسم قادم</span>':' <span style="font-size:.76rem;color:var(--amber2)">· الموسم الأول</span>')+'</h3><div class="role">'+s.role+'</div><p>'+s.desc+'</p>'
      + '<span class="stats">'
      + '<span>كاش البداية <b>'+fmtK(s.cash)+'</b></span>'
      + '<span>فريق <b>'+s.employees+'</b></span>'
      + '<span>ديون <b>'+fmtK(s.debt)+'</b></span>'
      + '<span>تحصيل <b>'+s.recvDays+' يوم</b></span>'
      + '</span></button>';
  }).join('');
  var btns = g.querySelectorAll('.sector');
  for(var i=0;i<btns.length;i++){
    btns[i].addEventListener('click', function(){
      var id = this.getAttribute('data-id');
      for(var j=0;j<SECTORS.length;j++) if(SECTORS[j].id===id) selectedSector = SECTORS[j];
      renderSectors();
    });
  }
}

/* ============================ GAME INIT ============================ */
function generatePlaySeed(){
  try{
    if(typeof crypto!=='undefined' && crypto && typeof crypto.getRandomValues==='function'){
      var buf=new Uint32Array(1);
      crypto.getRandomValues(buf);
      return (buf[0] >>> 0) || 20261221;
    }
  }catch(e){}
  return ((Date.now() ^ 0x9e3779b9) >>> 0) || 20261221;
}
function newGame(explicitSeed, explicitPersonaId){
  var s = selectedSector;
  var name = document.getElementById('companyName').value.trim() || ('شركة ' + s.name.replace('شركة ',''));
  var heroName = document.getElementById('heroName').value.trim() || 'أنت';
  var diff = selectedDiff;
  var hasExplicitSeed = (explicitSeed!==undefined && explicitSeed!==null && explicitSeed!=='' && isFinite(Number(explicitSeed)));
  var runSeed = hasExplicitSeed ? ((Number(explicitSeed) >>> 0) || 1) : generatePlaySeed();
  var per = (typeof personaOf === 'function')
    ? personaOf((explicitPersonaId && String(explicitPersonaId)) || selectedPersonaId || 'engineer')
    : { id:'engineer', name:'المهندس المؤسس', startMods:null };
  var pm = per.startMods || {};
  var startCashInit = Math.round(s.cash*diff.cashMul);
  uid = 1;
  S = {
    schemaVersion:3,
    seed:runSeed, rngState:(runSeed | 0),
    sector:s, name:name, diff:diff,
    day:1, // absolute day count across live seasons (no hard 360 cap)
    seasonNumber:1, quarterInSeason:1, absoluteQuarter:1,
    seasonGoalsMet:0, seasonCompleted:0, awaitingSeasonTransition:null,
    seasonHistory:[],
    entities:[{
      id:'primary', name:name, sectorId:s.id, role:'parent',
      ownershipPct:100, acquiredSeason:1, acquiredDay:1, active:true,
      bookValue:startCashInit, debt:s.debt, status:'operating'
    }],
    ma:{unlocked:false, pipeline:[], completedDeals:[], synergyBonus:0, integrationDebt:0},
    ceoProfile:{id:per.id, name:heroName},
    personaEventsSeen:{},
    curriculum:{seenTheories:{}, masteredTheories:{}, objectivesDone:{}, seenMasteryIds:{}},
    blueLine:{seenIds:{}, stage:0, flags:{}, departedChars:{}, replacements:{}, arcLog:[], pendingConfrontation:null},
    promises:[],
    familyMemory:{kept:0, broken:0, history:[], seenLifeIds:{}, pendingConfrontation:null},
    cash:startCashInit, debt:s.debt, employees:s.employees,
    morale:s.morale, rep:s.rep, quality:s.quality, sat:60, share:s.share, trust:65,
    price:1.0, marketing:1, training:1, hiringPace:0,
    receivables: s.baseRev * s.recvDays/30 * .7,
    competitor: clamp(45+diff.comp,15,92),
    demandBoost:0,
    inbox:[], telegraphs:[], snoozed:[], recentCats:[], delayed:[], log:[], theories:{},
    monthRev:0, monthCost:0, monthProfit:0,
    yearRev:0, yearProfit:0, totalRev:0, totalProfit:0,
    history:[], decisionsMade:0, decisionsIgnored:0,
    projects:[], over:false, warnedCash:false, warnedBankruptcy:false, insolvencyDays:0,
    lastSpawnDay:0, spawnEvery: diff.spawn,
    stage:1, stageRev:0, stageProfit:0, stageStartShare:s.share, focus:null,
    goalsMet:0, exitPath:null, minCash:s.cash, everNegative:false,
    collectCooldown:0, qualityCooldown:0, loanCooldown:0, onceUsed:{},
    style:{price:0, quality:0, people:0, cash:0, ethics:0, growth:0},
    chars:{},
    heroName:heroName, look:LOOKS[selectedLook],
    life:{energy:78, family:70, stress:35, health:84, phase:'morning', location:'home', view:'home', sector:'ceo',
          hour:8, visitedSiteDay:-99, visitedCompanyDay:-99, study:0, daysLived:14,
          coffeeToday:false, dinnerToday:false, sleptToday:false, inspectedSiteToday:false,
          workedOvertimeToday:false, todayChoices:[], recentStories:[], dayStart:null, sleeping:false, actionsDoneToday:{},
          lastAction:'اليوم 14، 8 الصبح في بيتك. شريك حياتك بيقول: «ما تتأخرش النهاردة، متفقين نتعشى سوا 7:30».'},
    personal:{personalCash:95000,personalSavings:0,monthlySalary:32000,
      monthlyFamilyExpenses:22000,personalDebt:0,comminglingCount:0,
      drawings:0,lastDrawingDay:-999,separationMonths:0,lastDividendDay:-999,
      ownerInjections:[],
      assets:{carTier:0,homeTier:1},loans:{car:0,house:0},obligations:[]},
    materialsLevel:DAY14_ECONOMICS.materials.startingLevel,
    subcontractor:{reliability:DAY14_ECONOMICS.mall.subcontract.reliability,dependency:35},
    lastTick:null, suppressEodModal:false,
    axes:{risk:0,people:0,ethics:20,delegation:0},
    valveUses:0, burnoutDays:0, burnoutCount:0, recentTpls:[], materialsCooldown:0,
    quarterPlan:createInitialQuarterPlan(), bankrupt:false, terminalReason:null, endingId:null,
    scenario:null
  };
  S.spawnEvery = diff.spawn + ri(0,4);
  CHAR_DEFS.forEach(function(def){
    var nm = def.sectorStaff? s.staff[0] : def.sectorClient? s.clients[0] : def.sectorSupplier? s.suppliers[0] : def.name;
    S.chars[def.id] = {name:nm, score:def.start, warned:false};
  });
  for(var i=0;i<3;i++) S.projects.push(initProjectDays(makeProject(true)));
  // Day-14 acceptance scenario: exact 185k on 'manager', scaled on trainee/ceo + CEO persona start modifiers
  var startCash = (diff.id==='trainee' ? 275000 : diff.id==='ceo' ? 155000 : 185000) + (pm.cashDelta || 0);
  S.day=14; S.cash=startCash; S.debt=Math.max(0, S.debt + (pm.debtDelta || 0));
  S.morale=clamp(46 + (pm.moraleDelta || 0), 10, 95);
  S.trust=clamp(S.trust + (pm.trustDelta || 0), 15, 95);
  S.rep=clamp(S.rep + (pm.repDelta || 0), 10, 95);
  S.sat=clamp(S.sat + (pm.satDelta || 0), 10, 95);
  S.quality=clamp(S.quality + (pm.qualityDelta || 0), 15, 95);
  S.share=clamp(S.share + (pm.shareDelta || 0), 1, 60);
  if(S.chars.supplier) S.chars.supplier.score=clamp(S.chars.supplier.score + (pm.supplierDelta || 0), 10, 95);
  if(S.chars.client) S.chars.client.score=clamp(S.chars.client.score + (pm.clientDelta || 0), 10, 95);
  if(pm.personalCash!=null) S.personal.personalCash=pm.personalCash;
  if(pm.personalSavings!=null) S.personal.personalSavings=pm.personalSavings;
  if(pm.personalDebt!=null) S.personal.personalDebt=pm.personalDebt;
  if(pm.monthlySalary!=null) S.personal.monthlySalary=pm.monthlySalary;
  if(pm.monthlyFamilyExpenses!=null) S.personal.monthlyFamilyExpenses=pm.monthlyFamilyExpenses;
  S.minCash=startCash;
  if(S.entities && S.entities[0]){ S.entities[0].bookValue = startCash; S.entities[0].debt = S.debt; }
  S.receivables=Math.max(S.receivables,240000);
  S.chars.star.name='كريم — مهندس الموقع النجم'; S.chars.star.score=44;
  S.projects[0].name='مدرسة حكومية — الجيزة'; S.projects[0].progress=38; S.projects[0].health=58; S.projects[0].daysTotal=240; initProjectDays(S.projects[0]);
  S.projects[1].name='مول تجاري — الطريق الصحراوي'; S.projects[1].progress=24; S.projects[1].health=71; S.projects[1].daysTotal=240; initProjectDays(S.projects[1]);
  if(S.projects[2]){ S.projects[2].daysTotal=300; initProjectDays(S.projects[2]); }
  S.scenario={step:0, flags:{}, order:shuffledCopy([0,1,2]),
    start:{cash:S.cash,morale:S.morale,progress:38,energy:78,stress:35,family:70}};
  document.getElementById('start').style.display='none';
  document.getElementById('game').style.display='flex';
  document.getElementById('coName').textContent = name;
  document.getElementById('coSub').textContent = s.role + ' · الموسم 1 (12 شهرًا)';
  document.getElementById('workTitle').textContent = s.workLabel;
  document.getElementById('workHint').textContent = s.workHint;
  buildLevers(); renderTheories();
  initWorld();
  addLog('<b>اليوم 14 — خريطة النار.</b> صحيت في بيتك 8 الصبح. الكاش <b>'+fmtK(S.cash)+'</b> والسيولة الثابتة حمراء (<b>'+liquidityLabel()+'</b>؛ التزامات ثابتة '+fmt(Math.round(dailyFixedCost()))+' ج.م/يوم من مرتبات وإيجار وفائدة، قبل أي تحصيل)، المعنويات 46، وموقع المدرسة عند 38% وخاماته '+S.materialsLevel+'%. شريك حياتك مستنيك على العشاء 7:30.', 'bad');
  beginStage(1);
  roadmapRenderedKey='';
  renderAll();
  setSpeed(1); // auto-flow enabled; timer stays gated during S.scenario & modalOpen
  window.scrollTo(0,0);
  openingModal();
  persistSave(true);
}
window.newGame = newGame;

function makeProject(initial){
  var s = S.sector;
  var used = S.projects.map(function(p){return p.name;});
  var pool = s.works.filter(function(w){ return used.indexOf(w)<0; });
  var name = pool.length? pick(pool) : pick(s.works);
  var value = Math.round(s.baseRev * rnd(.35,.9));
  return {
    id:uid++, name:name, value:value,
    progress: initial? ri(15,65) : 0,
    daysTotal: ri(180,320), daysLeft: 0,
    health: ri(72,96)
  };
}
function initProjectDays(p){ p.daysLeft = Math.round(p.daysTotal * (1 - p.progress/100)); p.lastMilestone=Math.floor(clamp(p.progress,0,99)/25)*25; return p; }

/* ============================ DECISIONS ============================ */
function fill(t){
  var s = S.sector;
  return t.replace(/\{staff\}/g, pick(s.staff))
          .replace(/\{client\}/g, pick(s.clients))
          .replace(/\{supplier\}/g, pick(s.suppliers))
          .replace(/\{work\}/g, S.projects.length? pick(S.projects).name : pick(s.works));
}
/* Event Director: telegraph 5-7 days -> priority queue -> active -> snooze/escalate */
var DEPT_CATEGORY={fin:'finance',hr:'hr',ops:'ops',sales:'client',client:'client',supply:'ops',board:'finance'};
var DEPT_PLACE={fin:'company',hr:'company',sales:'company',board:'company',ops:'site1',client:'company',supply:'site1'};
function eventPriority(d){
  var p=d.basePriority||50;
  if(S.life && (S.life.location===d.place || (d.place==='site1'&&S.life.location==='site2'))) p+=15; // LocationBonus
  var fatigued=S.recentCats.some(function(r){ return r.cat===d.category && S.day-r.day<=3 && r.id!==d.id; });
  if(fatigued) p-=25; // CategoryFatigue
  p+=Math.max(0,14-(d.deadline-S.day));
  if(d.snoozed) p+=20*d.snoozed;
  return p;
}
function spawnDecision(force){
  if(S.inbox.length+S.telegraphs.length>=6) return;
  var qIn = quarterInSeason();
  var sn = seasonNumber();
  var s2Pool = [];
  if(sn >= 2 && typeof SEASON2_DECISIONS !== 'undefined' && SEASON2_DECISIONS.length){
    var absQWrapped = ((absoluteQuarter() - 5) % 4) + 5;
    s2Pool = SEASON2_DECISIONS.filter(function(t){ return t.stages && absQWrapped>=t.stages[0] && absQWrapped<=t.stages[1]; });
  }
  var stagePool = DECISIONS.filter(function(t){ return t.stages && qIn>=t.stages[0] && qIn<=t.stages[1]; });
  var pool;
  if(s2Pool.length && nextRand() < .72){
    pool = s2Pool;
  } else {
    pool = (stagePool.length && nextRand()<.68) ? stagePool : DECISIONS.filter(function(t){ return !t.stages; });
  }
  // Founding seeds join the bank as distinct mechanicTags, never as the
  // whole year: eligible seeds are ~1 in 4 spawns, fatigue still applies.
  var eligibleSeeds=FOUNDING_SEEDS.filter(seedEligible);
  if(eligibleSeeds.length && nextRand()<.28 && !s2Pool.length) pool=eligibleSeeds;
  // CategoryFatigue: avoid repeating a category that fired in the last 3 days
  var fresh=pool.filter(function(t){
    return !S.recentCats.some(function(r){ return r.cat===DEPT_CATEGORY[t.dept] && S.day-r.day<=3; })
      && !(S.recentTpls||[]).some(function(r){ return r.title===t.title && S.day-r.day<24; }) // CoreFatigue
      && !(t.once && S.onceUsed && S.onceUsed[t.title]); // one-off windfalls never repeat
  });
  if(fresh.length) pool=fresh;
  var tpl = pick(pool);
  for(var k=0;k<6;k++){
    var dup=false;
    S.inbox.concat(S.telegraphs).forEach(function(x){ if(x.tpl===tpl) dup=true; });
    if(!dup) break;
    tpl = pick(pool);
  }
  var warningDays=ri(5,7);
  var _tplIdx = DECISIONS.indexOf(tpl);
  var _seedIdx = typeof FOUNDING_SEEDS !== 'undefined' ? FOUNDING_SEEDS.indexOf(tpl) : -1;
  var _perEv = (typeof pickPersonaEvent === 'function' && S.day >= 25 && nextRand() < 0.28) ? pickPersonaEvent() : null;
  var _mastMax = sn === 1 ? 3 : 5;
  var _mastSeen = (S.curriculum && S.curriculum.seenMasteryIds) ? Object.keys(S.curriculum.seenMasteryIds).length : 0;
  var _mastEv = (!_perEv && typeof pickMasteryEvent === 'function' && S.decisionsMade >= 4 && _mastSeen < _mastMax && nextRand() < (sn === 1 ? 0.14 : 0.22)) ? pickMasteryEvent() : null;
  var _blEv = _perEv || _mastEv || ((sn === 1 && typeof pickBlueLineEvent === 'function') ? pickBlueLineEvent() : null);
  if(_blEv){
    if(_perEv){ if(!S.personaEventsSeen) S.personaEventsSeen={}; S.personaEventsSeen[_perEv.id] = S.day; }
    else if(_mastEv){ ensureCurriculumState(); S.curriculum.seenMasteryIds[_mastEv.id] = S.day; }
    else { S.blueLine.seenIds[_blEv.id] = S.day; }
    var blSpeaker = activeCharacterName(_blEv.speakerId);
    var blOpts = _blEv.opts.map(function(o){
      return {
        t: o.t, logic: o.logic, outcome: o.outcome, fx: cloneDelta(o.fx),
        later: o.later ? { days: o.later.days, fx: cloneDelta(o.later.fx), msg: o.later.msg } : null,
        promise: o.promise || null,
        ownerInjectionEligible: !!o.ownerInjectionEligible
      };
    });
    var dBl = {
      id: uid++, blueLineId: _blEv.id, blueLineStage: _blEv.blueLineStage || 0,
      isMasteryRetest: !!_mastEv, masteryId: _mastEv ? _mastEv.id : null, objectiveId: _mastEv ? _mastEv.objectiveId : null,
      tpl: _blEv, tplIdx: -1, seedIdx: null, dept: _blEv.dept === 'life' ? 'hr' : _blEv.dept,
      theory: _blEv.theoryId, theoryBadge: _blEv.theoryBadge,
      speakerId: _blEv.speakerId, speakerName: blSpeaker, location: _blEv.location,
      aftermath: _blEv.aftermath, ceoVariations: _blEv.ceoVariations,
      urgent: _blEv.blueLineStage > 0, category: _blEv.course,
      place: DEPT_PLACE[_blEv.dept] || 'company',
      channel: (_blEv.dept === 'ops' || _blEv.dept === 'supply') ? 'site' : 'office',
      basePriority: _blEv.blueLineStage > 0 ? ri(76, 94) : ri(48, 76),
      warningDays: warningDays, warnUntil: S.day + warningDays, maxSnooze: 2, snoozed: 0,
      state: 'TELEGRAPHED', from: blSpeaker,
      title: _blEv.concept,
      body: _blEv.scene,
      opts: shuffledCopy(blOpts),
      deadline: S.day + warningDays + Math.max(5, ri(12, 18) + S.diff.deadline),
      born: S.day
    };
    if(S.blueLine.departedChars && S.blueLine.departedChars[_blEv.speakerId]){
      dBl.speakerId = S.blueLine.departedChars[_blEv.speakerId].replacementId || 'star_alt';
      dBl.speakerName = activeCharacterName(dBl.speakerId);
      dBl.from = dBl.speakerName;
      dBl.replacementNote = 'البديل لا يرث معرفة أو تاريخ من سبقه.';
    }
    if(force || dBl.basePriority > 90){ dBl.state = 'ACTIVE'; S.inbox.unshift(dBl); }
    else { S.telegraphs.push(dBl); }
    if(!force) renderInbox();
    return;
  }
  var d = {
    id:uid++, tpl:tpl, tplIdx:_tplIdx, seedIdx:_seedIdx>=0?_seedIdx:null, dept:tpl.dept, theory:tpl.theory, urgent:!!tpl.urgent,
    category:tpl.subject||DEPT_CATEGORY[tpl.dept]||'ops', place:DEPT_PLACE[tpl.dept]||'company',
    mechanicTag:tpl.mechanicTag||null, theoryMeta:tpl.theoryMeta||null,
    channel:(tpl.dept==='ops'||tpl.dept==='supply')?'site':'office',
    basePriority: tpl.urgent? ri(78,96) : ri(42,72),
    warningDays:warningDays, warnUntil:S.day+warningDays, maxSnooze:2, snoozed:0,
    state:'TELEGRAPHED',
    from:fill(tpl.from), title:fill(tpl.title), body:fill(tpl.body),
    opts:shuffledCopy(tpl.opts), deadline: S.day + warningDays + Math.max(4, (tpl.urgent? ri(6,9) : ri(12,20)) + S.diff.deadline),
    born:S.day
  };
  if(tpl.once){ if(!S.onceUsed) S.onceUsed={}; S.onceUsed[tpl.title]=S.day; }
  S.recentCats.push({cat:d.category,day:S.day,id:d.id});
  S.recentTpls.push({title:tpl.title,day:S.day}); if(S.recentTpls.length>16) S.recentTpls.shift();
  if(S.recentCats.length>14) S.recentCats.shift();
  if(force || d.basePriority>90){
    d.state='ACTIVE'; S.inbox.unshift(d);
  } else {
    S.telegraphs.push(d);
    addLog('<b>إشارة مبكرة ('+warningDays+' أيام) في '+esc(sectorOf(sectorOfDept(d.dept)).name)+':</b> '+esc(d.title)+' — روح اجتماع القطاع وتدخل بدري أرخص، أو استنى لما تبقى أزمة أغلى.','');
  }
  if(!force) renderInbox();
}
function interveneEarly(id){
  for(var i=0;i<S.telegraphs.length;i++){
    if(S.telegraphs[i].id===id){
      var d=S.telegraphs.splice(i,1)[0];
      d.state='ACTIVE'; d.early=true; d.deadline=Math.max(d.deadline,S.day+7);
      S.inbox.unshift(d);
      addLog('<b>تدخل مبكر:</b> شفت «'+esc(d.title)+'» قبل ما تكبر، فالحل أرخص 20%. الحضور بيوفّر فلوس.','good');
      renderAll();
      persistSave(true);
      return;
    }
  }
}
// Slice 1 + Blue Line 100% calibration: moderate per-decision swing so operating P&L dominates
// while disciplined/balanced outshine random/cash across both gate and independent seeds.
function moneyScale(){ return 0.18 * (1 + (quarterInSeason()-1)/10) * seasonEconomyProfile(seasonNumber()).moneyScaleMul; }
function applyFx(fx, silent, negScale, exactMoney){
  if(!fx) return;
  var ms = exactMoney?1:moneyScale(), ns = negScale||1;
  function adj(v,isDebt){ return (v<0 || (isDebt&&v>0)) ? v*ns : v; }
  /* Positive soft-stat gains diminish near the ceiling (same rule as
     bump/lifeFx); losses always land in full. */
  function soft(key,v,cap){
    var d=adj(v);
    /* Gains fade to zero at the ceiling: no stat pins at 100 and stays. */
    if(d>0) d*=clamp((cap-S[key])/60,0,1);
    S[key]=clamp(S[key]+d,key==='share'?1:0,cap);
  }
  if(fx.cash) S.cash += adj(fx.cash)*ms;
  if(fx.debt) S.debt = Math.max(0, S.debt + adj(fx.debt,true)*ms);
  if(fx.emp) S.employees = Math.max(5, S.employees + adj(fx.emp));
  if(fx.morale) soft('morale',fx.morale,100);
  if(fx.rep) soft('rep',fx.rep,100);
  if(fx.quality) soft('quality',fx.quality,100);
  if(fx.sat) soft('sat',fx.sat,100);
  if(fx.share) soft('share',fx.share,60);
  if(fx.trust) soft('trust',fx.trust,100);
  if(fx.exit) S.exitPath = fx.exit;
  if(fx.materials){ // ScopedStateDelta: event_project | lowest_materials | highest_value
    S.materialsLevel=clamp(S.materialsLevel+fx.materials,0,100);
    var target=S.projects[0];
    if(fx.scope==='lowest_materials') S.projects.forEach(function(pr){ if(!target||pr.health<target.health) target=pr; });
    if(fx.scope==='highest_value') S.projects.forEach(function(pr){ if(!target||pr.value>target.value) target=pr; });
    if(target){ target.health=clamp(target.health+4,0,100); target.progress=clamp(target.progress+.3,0,100); }
  }
  if(fx.receivable) S.receivables=Math.max(0,S.receivables+fx.receivable);
  if(fx.addProject){
    S.projects.push(initProjectDays({id:uid++,name:fx.addProject.name,
      value:fx.addProject.value,progress:0,daysTotal:fx.addProject.days,
      daysLeft:fx.addProject.days,health:70}));
  }
}
function chooseOption(decId, optIdx){
  var idx=-1;
  for(var i=0;i<S.inbox.length;i++) if(S.inbox[i].id===decId) idx=i;
  if(idx<0) return;
  var d = S.inbox[idx], o = d.opts[optIdx];
  S.inbox.splice(idx,1);
  S.decisionsMade++;
  // RemotePenalty / escalation make costs 25% heavier; early presence makes them 20% lighter
  var presentNow = S.life && (typeof presentInSector==='function'
    ? presentInSector(sectorOfDept(d.dept))
    : (S.life.location===d.place || (d.place==='site1'&&S.life.location==='site2')));
  var negScale = d.early ? .8 : (d.remote && !presentNow) || d.escalated ? 1.25 : 1;
  applyFx(o.fx, false, negScale);
  var outcome = '';
  if(o.chance!=null){
    if(nextRand() < o.chance){
      if(o.okFx) applyFx(o.okFx, false, negScale);
      outcome = o.okMsg || 'القرار نجح.';
    } else {
      if(o.failFx) applyFx(o.failFx, false, negScale);
      outcome = o.failMsg || 'القرار ما نجحش زي ما توقعت.';
    }
  }
  var later=o.later;
  if(o.conditionalLater){
    var rel=S.chars[o.conditionalLater.relationship]?S.chars[o.conditionalLater.relationship].score:0;
    later=rel>=o.conditionalLater.threshold?o.conditionalLater.strong:o.conditionalLater.weak;
    outcome=(outcome?outcome+' ':'')+'علاقة المورد '+Math.round(rel)+'/100، فانطبق '+(rel>=o.conditionalLater.threshold?'مسار المكسب المشروط':'مسار الغرامة')+'.';
  }
  var laterList=[];
  if(later) laterList.push(later);
  if(o.laterList) laterList=laterList.concat(o.laterList);
  laterList.forEach(function(item){
    // Causal Ledger: dueDay + numeric delta + originDecisionId, never text alone.
    var scheduledDelta=cloneDelta(item.fx), stageMoney=moneyScale();
    if(scheduledDelta.cash) scheduledDelta.cash=Math.round(scheduledDelta.cash*stageMoney);
    if(scheduledDelta.debt) scheduledDelta.debt=Math.round(scheduledDelta.debt*stageMoney);
    scheduleDelayedEffect({dueDay:S.day+item.days, delta:scheduledDelta, msg:item.msg,
      chance:item.chance, fallbackDelta:item.fallbackFx, condition:item.condition, fallbackMsg:item.fallbackMsg,
      originDecisionId:d.id, originTitle:d.title, originChoice:o.t, originDay:S.day});
  });
  // Physical presence: solving it where it happens works better than by phone
  var present = S.life && typeof presentInSector==='function' && presentInSector(sectorOfDept(d.dept));
  if(present){ bump('morale',.6); }
  // your management style forms, and characters notice that you decided
  if(d.blueLineId && typeof ensureBlueLineState === 'function'){
    ensureBlueLineState();
    if(d.blueLineStage && d.blueLineStage > S.blueLine.stage){
      S.blueLine.stage = d.blueLineStage;
    }
    S.blueLine.arcLog.push({ id: d.blueLineId, day: S.day, choice: o.t, stage: d.blueLineStage || 0 });
    if(S.blueLine.arcLog.length > 40) S.blueLine.arcLog.shift();
    if(o.outcome) outcome = o.outcome + (outcome ? ' ' + outcome : '');
    if(o.promise){
      recordPromise({
        domain: o.promise.domain || 'company',
        charId: d.speakerId || o.promise.charId || 'cfo',
        text: o.promise.text,
        dueInDays: o.promise.dueInDays || 14,
        statusHint: o.promise.statusHint || 'open'
      });
    }
  }
  if(/خصم|خفض السعر|طابق الخصم|حرب أسعار/.test(o.t)) S.style.price+=2;
  if(o.style && S.style[o.style]!=null) S.style[o.style]+=2;
  else {
    if(o.fx && o.fx.morale>0) S.style.people++;
    if(o.fx && (o.fx.quality>0 || o.fx.rep>0)) S.style.quality++;
    if(o.fx && o.fx.share>0) S.style.growth++;
    if(o.fx && o.fx.cash>0 && !o.fx.debt) S.style.cash++;
    if(o.fx && o.fx.debt>0) S.style.growth++;
  }
  bumpChar(d.dept, 2.5);
  if(o.fx && o.fx.debt>0) bumpAxis('risk',4);
  if(o.fx && o.fx.cash<0 && ((o.fx.morale||0)>0||(o.fx.quality||0)>0)) bumpAxis('people',-3);
  if(o.style==='ethics') bumpAxis('ethics',4);
  if(/فوّض|تفويض|قيادات صف تاني/.test(o.t)) bumpAxis('delegation',4);
  if(d.dept==='sales') S.chars.competitor.score = clamp(S.chars.competitor.score+1,0,100);
  addLog('<b>اجتماع '+esc(sectorOf(sectorOfDept(d.dept)).name)+': '+esc(d.title)+'</b> — اخترت: '+esc(o.t)+'.'+(outcome?' '+esc(outcome):'')+(present?' حسمتها وانت قاعد مع ناس القطاع، فالتنفيذ بدأ قدامك.':''), outcome && o.chance!=null ? '' : '');
  showTheoryCard(d.theory);
  if(typeof recordCurriculumProgress === 'function') recordCurriculumProgress(d, o);
  if(d.theoryMeta){
    worldInfoHtml += '<br><b>تجربة واقعية:</b> '+esc(d.theoryMeta.evidence)
      + '<br><b>حدودها:</b> '+esc(d.theoryMeta.limits)
      + '<br><b>المؤشر اللي تراقبه:</b> '+esc(d.theoryMeta.metric)
      + '<br><b>سوء استخدام شائع:</b> '+esc(d.theoryMeta.misuse)
      ;
  }
  var won = (o.chance!=null && outcome===o.okMsg) || (o.fx && ((o.fx.rep||0)+(o.fx.morale||0)+(o.fx.sat||0)+(o.fx.trust||0))>=5);
  if(won) celebrate(null,null,'قرار صح… الشركة اتنفست');
  renderAll();
  if(!checkTerminalAfterAction()) persistSave(true);
}
function snoozeDecision(decId){
  for(var i=0;i<S.inbox.length;i++){
    if(S.inbox[i].id===decId){
      var d=S.inbox[i], maxSnooze=d.maxSnooze||2;
      if(d.escalated){
        toast('لا تأجيل بعد التصعيد: القرار ده لازم يتحسم أو هينتهي بمهلته.');
        return;
      }
      S.inbox.splice(i,1);
      d.snoozed=(d.snoozed||0)+1;
      if(d.snoozed>maxSnooze){
        d.escalated=true; d.urgent=true; d.state='ESCALATED';
        d.title='تصعيد: '+d.title.replace(/^تصعيد: /,'');
        d.deadline=Math.min(d.deadline,S.day+5);
        S.trust=clamp(S.trust-3,0,100);
        if(S.life) S.life.stress=clamp(S.life.stress+8,0,100);
        S.inbox.unshift(d);
        addLog('<b>تصعيد:</b> استنفدت حد التأجيل ('+maxSnooze+' مرات) في «'+esc(d.title)+'» فبقى أشد وأغلى 25%، والمهلة لم تتمدد. التأجيل قرار برضه.','bad');
        toast('الحدث اتصعّد: أشد وأغلى 25%، ومفيش تأجيل تاني.');
        if(checkTerminalAfterAction()) return;
      } else {
        var first=d.snoozed===1, returnIn=first?3:2;
        var trustCost=first?1:2, stressCost=first?3:6;
        S.trust=clamp(S.trust-trustCost,0,100);
        if(S.life) S.life.stress=clamp(S.life.stress+stressCost,0,100);
        d.state='SNOOZED';
        // Deadline does not move: snoozing buys attention, not calendar time.
        S.snoozed.push({d:d, returnDay:Math.min(S.day+returnIn,Math.max(S.day+1,d.deadline-1))});
        addLog('<b>أجّلت قرار ('+d.snoozed+'/'+maxSnooze+'):</b> '+esc(d.title)+' — هيرجع بعد '+returnIn+' أيام بأولوية أعلى، ثقة مجلس −'+trustCost+' وضغطك +'+stressCost+'، والمهلة الأصلية ثابتة.','bad');
        toast('أجّلت القرار '+returnIn+' أيام ('+d.snoozed+'/'+maxSnooze+'). التكلفة بتتصاعد والمهلة ثابتة.');
      }
      renderAll();
      if(!checkTerminalAfterAction()) persistSave(true);
      return;
    }
  }
}
function expireDecision(d){
  S.decisionsIgnored++;
  var penalty = {morale:-3.5, rep:-3.5, trust:-7, cash:-80000};
  applyFx(penalty);
  bumpChar(d.dept, -6);
  addLog('<b>تجاهلت:</b> '+esc(d.title)+' — الشركة اتصرفت من غيرك بتمن أغلى، وثقة المجلس اهتزت.', 'bad');
}

/* ============================ THEORIES ============================ */
function unlockTheory(id, silent){
  if(!id || S.theories[id]) return;
  S.theories[id]=true;
  var t=null;
  for(var i=0;i<THEORIES.length;i++) if(THEORIES[i].id===id) t=THEORIES[i];
  if(t && !silent) toast('بطاقة نظرية جديدة: '+t.name);
  renderTheories();
}
function showTheoryCard(id){
  if(!id) return;
  var wasNew = !S.theories[id];
  unlockTheory(id, true);
  var t=null;
  for(var i=0;i<THEORIES.length;i++) if(THEORIES[i].id===id) t=THEORIES[i];
  if(!t) return;
  worldInfoHtml = '<b>بطاقة إدارة أعمال '+(wasNew?'جديدة':'من قرارك')+': '+esc(t.name)+'</b> <span style="color:var(--muted)">('+esc(t.subj)+' · <bdi dir="ltr">'+esc(t.en)+'</bdi>)</span><br>'+esc(t.desc);
  toast('بطاقة إدارة أعمال: '+t.name+' — عشتها في شركتك، مش حفظتها.');
}
var MVP_THEORIES = ['wc','ccc','pareto','breakeven','stp','clv','elasticity','herzberg','tuckman','bsc','swot','toc'];
function activeTheoryList(){
  return (typeof ACTIVE_THEORIES_40 !== 'undefined' && Array.isArray(ACTIVE_THEORIES_40) && ACTIVE_THEORIES_40.length)
    ? ACTIVE_THEORIES_40 : MVP_THEORIES;
}
function ensureCurriculumState(){
  if(!S) return { seenTheories:{}, masteredTheories:{}, objectivesDone:{}, seenMasteryIds:{} };
  if(!S.curriculum || typeof S.curriculum !== 'object' || Array.isArray(S.curriculum)){
    S.curriculum = { seenTheories:{}, masteredTheories:{}, objectivesDone:{}, seenMasteryIds:{} };
  }
  ['seenTheories','masteredTheories','objectivesDone','seenMasteryIds'].forEach(function(k){
    if(!S.curriculum[k] || typeof S.curriculum[k] !== 'object' || Array.isArray(S.curriculum[k])) S.curriculum[k] = {};
  });
  return S.curriculum;
}
function recordCurriculumProgress(d){
  if(!S || !d || !d.theory) return;
  var cur = ensureCurriculumState();
  unlockTheory(d.theory, true);
  cur.seenTheories[d.theory] = (cur.seenTheories[d.theory] || 0) + 1;
  if(d.isMasteryRetest || cur.seenTheories[d.theory] >= 2){
    cur.masteredTheories[d.theory] = true;
  }
  if(typeof MBA_OBJECTIVES !== 'undefined' && Array.isArray(MBA_OBJECTIVES)){
    var evId = d.masteryId || d.blueLineId || '';
    MBA_OBJECTIVES.forEach(function(obj){
      if(obj.id === d.objectiveId || (evId && Array.isArray(obj.eventIds) && obj.eventIds.indexOf(evId) >= 0)){
        cur.objectivesDone[obj.id] = true;
      } else if(obj.theoryId === d.theory && (obj.tier === 'apply' || (cur.masteredTheories[d.theory] && obj.tier === 'master'))){
        cur.objectivesDone[obj.id] = true;
      }
    });
  }
  renderTheories();
}
function pickMasteryEvent(){
  if(!S || typeof CURRICULUM_MASTERY_EVENTS === 'undefined' || !Array.isArray(CURRICULUM_MASTERY_EVENTS)) return null;
  var cur = ensureCurriculumState();
  var q = quarterInSeason();
  var queued = {};
  (S.inbox || []).concat(S.telegraphs || []).forEach(function(d){ if(d && d.blueLineId) queued[d.blueLineId] = true; });
  var unseenQ = CURRICULUM_MASTERY_EVENTS.filter(function(ev){
    return ev.quarter === q && !cur.seenMasteryIds[ev.id] && !queued[ev.id];
  });
  if(!unseenQ.length) return null;
  var unmastered = unseenQ.filter(function(ev){ return !cur.masteredTheories[ev.theoryId]; });
  var pool = unmastered.length ? unmastered : unseenQ;
  return pick(pool);
}
function renderTheories(){
  var activeIds = activeTheoryList();
  var list = THEORIES.filter(function(t){ return activeIds.indexOf(t.id)>=0; });
  var cur = S ? ensureCurriculumState() : { masteredTheories:{}, objectivesDone:{} };
  var got = S ? list.filter(function(t){ return !!S.theories[t.id]; }).length : 0;
  var masteredCount = S ? list.filter(function(t){ return !!cur.masteredTheories[t.id]; }).length : 0;
  var objTotal = (typeof MBA_OBJECTIVES !== 'undefined' && Array.isArray(MBA_OBJECTIVES)) ? MBA_OBJECTIVES.length : 60;
  var objDone = S ? Object.keys(cur.objectivesDone || {}).length : 0;
  var tb = document.getElementById('theoryBadge');
  if (tb) { tb.textContent = String(got); tb.style.display = got ? '' : 'none'; }
  var box = document.getElementById('theories');
  if(!box) return;
  var summaryHtml = '<div class="curriculum-summary">'
    + '<span>النظريات النشطة: <b>'+got+' / '+list.length+'</b></span>'
    + '<span>مُتقَنة: <b>'+masteredCount+'</b></span>'
    + '<span>أهداف المنهج: <b>'+objDone+' / '+objTotal+'</b></span>'
    + '</div>';
  box.innerHTML = summaryHtml + list.map(function(t){
    var has = S && S.theories[t.id];
    var mast = S && !!cur.masteredTheories[t.id];
    var pill = mast ? '<span class="theory-status-pill mastered">مُتقَنة ★</span>'
      : (has ? '<span class="theory-status-pill">مُختبَرة</span>' : '<span class="theory-status-pill">مقفولة</span>');
    if(has){
      return '<button type="button" class="theory got'+(mast?' mastered':'')+'" data-open-theory="'+esc(t.id)+'">'
        + '<span class="subj"><span>'+esc(t.subj)+'</span>'+pill+'</span>'
        + '<span class="theory-title">'+esc(t.name)+'</span>'
        + '<span class="en">'+esc(t.en)+'</span>'
        + '<span class="theory-desc">'+esc(t.desc)+'</span></button>';
    }
    return '<div class="theory">'
      + '<div class="subj"><span>'+esc(t.subj)+'</span>'+pill+'</div>'
      + '<span class="theory-title">؟؟؟</span>'
      + '<div class="en">لسه مقفولة</div>'
      + '<p>تُفتح عند مواجهة الموقف في شركتك واتخاذ القرار.</p></div>';
  }).join('');
  if(typeof bindTheoryChips === 'function') bindTheoryChips(box);
}

/* ============================ LEVERS ============================ */
var LEVERS = [
 {id:'price', label:'مستوى الأسعار', desc:'سعر أعلى = هامش أعلى وطلب أقل. مرونة الطلب في قطاعك هتحكم.',
  options:[{v:.85,t:'خصومات'},{v:.95,t:'أقل شوية'},{v:1,t:'السوق'},{v:1.1,t:'أعلى شوية'},{v:1.22,t:'فاخر'}],
  fmt:function(v){return Math.round(v*100)+'% من السوق';}},
 {id:'marketing', label:'إنفاق التسويق', desc:'بيجيب طلب وحصة، لكن لو العمليات ضعيفة الطلب الزيادة يتحول لشكاوى.',
  options:[{v:0,t:'إيقاف'},{v:1,t:'عادي'},{v:2,t:'قوي'},{v:3,t:'هجومي'}],
  fmt:function(v){return ['متوقف','عادي','قوي','هجومي'][v];}},
 {id:'training', label:'التدريب والتطوير', desc:'بيكلف النهارده ويرفع الجودة والمعنويات بعدين. أول حاجة بتتقطع في الأزمات، وغلط.',
  options:[{v:0,t:'إيقاف'},{v:1,t:'عادي'},{v:2,t:'مكثف'}],
  fmt:function(v){return ['متوقف','عادي','مكثف'][v];}}
];
function buildLevers(){
  var html = LEVERS.map(function(l){
    return '<div class="lever"><div class="row"><label>'+l.label+'</label><span class="cur" id="cur-'+l.id+'"></span></div>'
      + '<p>'+l.desc+'</p><div class="seg" data-lever="'+l.id+'">'
      + l.options.map(function(o){ return '<button data-v="'+o.v+'">'+o.t+'</button>'; }).join('')
      + '</div></div>';
  }).join('');
  html += '<div class="lever"><div class="row"><label>تمويل وفريق</label></div>'
    + '<p>قرض سريع بينقذ السيولة وبيكلف فائدة. التوظيف بيوسع الطاقة ويرفع المرتبات الشهرية.</p>'
    + '<div class="btnrow">'
    + '<button class="btn small" id="btnLoan">قرض تشغيلي</button>'
    + '<button class="btn small" id="btnRepay">سداد دين</button>'
    + '</div><div class="btnrow" style="margin-top:7px">'
    + '<button class="btn small" id="btnHire">توظيف 5</button>'
    + '<button class="btn small danger" id="btnLayoff">تسريح 5</button>'
    + '</div><div class="btnrow" style="margin-top:7px">'
    + '<button class="btn small danger" id="btnValve" style="display:none">صمام سيولة طوارئ</button>'
    + '<button class="btn small" id="btnCollect">حملة تحصيل مكثفة</button>'
    + '<button class="btn small" id="btnQuality">استثمار جودة 80 ألف</button>'
    + '</div><p style="margin-top:7px">التحصيل بيحوّل 30% من المستحقات لكاش بخصم 3% ويزعّل بعض العملاء. استثمار الجودة بيرفع الجودة والسمعة. لكل إجراء فترة تهدئة شهر.</p></div>';
  document.getElementById('levers').innerHTML = html;
  var segs = document.querySelectorAll('[data-lever]');
  for(var i=0;i<segs.length;i++){
    (function(seg){
      var id = seg.getAttribute('data-lever');
      var btns = seg.querySelectorAll('button');
      for(var j=0;j<btns.length;j++){
        btns[j].addEventListener('click', function(){
          S[id] = parseFloat(this.getAttribute('data-v'));
          if(id==='price'){ unlockTheory('elasticity'); if(S.price<1) S.style.price++; else if(S.price>1) S.style.quality++; }
          if(id==='marketing') unlockTheory('4ps');
          renderLevers();
        });
      }
    })(segs[i]);
  }
  document.getElementById('btnLoan').addEventListener('click', function(){
    if(S.day<(S.loanCooldown||0)){ toast('البنك مش هيوافق على قرض تشغيلي تاني قبل يوم '+S.loanCooldown+'.'); return; }
    var amt=Math.round(300000*moneyScale());
    S.cash+=amt; S.debt+=amt; S.trust=clamp(S.trust-2,0,100);
    S.loanCooldown=S.day+30;
    addLog('أخدت قرض <b>'+fmtK(amt)+'</b>. السيولة اتنفست، والفائدة الشهرية زادت.'); renderAll();
  });
  document.getElementById('btnRepay').addEventListener('click', function(){
    var amt = Math.min(Math.round(200000*moneyScale()), S.debt, Math.max(0,S.cash));
    if(amt<=0){ toast('مفيش كاش أو دين يكفي للسداد دلوقتي'); return; }
    S.cash-=amt; S.debt-=amt; S.trust=clamp(S.trust+2,0,100);
    addLog('سددت <b>'+fmtK(amt)+'</b> من الديون. البنك والمجلس لاحظوا الانضباط.','good'); renderAll();
  });
  document.getElementById('btnHire').addEventListener('click', function(){
    S.employees+=5; S.cash-=25000; S.morale=clamp(S.morale+2,0,100);
    addLog('وظّفت <b>5</b> جداد. الطاقة هتزيد بعد ما يتعلموا الشغل، والمرتبات زادت من الشهر ده.');
    unlockTheory('tuckman'); renderAll();
  });
  document.getElementById('btnLayoff').addEventListener('click', function(){
    if(S.employees<=10){ toast('الفريق صغير أصلًا، التسريح هيوقف الشغل'); return; }
    S.employees-=5; S.cash-=40000; S.morale=clamp(S.morale-11,0,100); S.rep=clamp(S.rep-2,0,100);
    addLog('سرّحت <b>5</b> موظفين. المرتبات خفّت، لكن معنويات الباقيين وقعت والخوف انتشر.','bad');
    unlockTheory('maslow'); renderAll();
  });
  document.getElementById('btnValve').addEventListener('click', openEmergencyValveModal);
  document.getElementById('btnCollect').addEventListener('click', function(){
    if(S.day<S.collectCooldown){ toast('حملة التحصيل في فترة تهدئة لحد يوم '+S.collectCooldown); return; }
    var amt = S.receivables*.30;
    if(amt<20000){ toast('المستحقات صغيرة، مفيش حاجة تستاهل حملة تحصيل'); return; }
    S.receivables-=amt; S.cash+=amt*.97; S.sat=clamp(S.sat-2,0,100);
    S.collectCooldown=S.day+30;
    addLog('حملة تحصيل مكثفة حوّلت <b>'+fmtK(amt*.97)+'</b> من المستحقات لكاش فوري بخصم 3%.','good');
    unlockTheory('ccc'); renderAll();
  });
  document.getElementById('btnQuality').addEventListener('click', function(){
    if(S.day<S.qualityCooldown){ toast('استثمار الجودة في فترة تهدئة لحد يوم '+S.qualityCooldown); return; }
    S.cash-=80000; S.quality=clamp(S.quality+4,0,100); S.rep=clamp(S.rep+1.5,0,100);
    S.qualityCooldown=S.day+30;
    addLog('استثمرت <b>80 ألف</b> في الجودة: تدريب ومعدات ومراجعة أخطاء. الجودة والسمعة بيتحسنوا.');
    unlockTheory('sixsigma'); renderAll();
  });
  renderLevers();
}
function openEmergencyValveModal(){
  if(!S || S.over) return;
  if(!liquiditySnapshot().needsEmergencyValve){
    toast(S.valveUses>=3?'استنفدت صمامات طوارئ السيولة (3 مرات)':'صمام الطوارئ يظهر فقط عند سيولة حرجة'); return;
  }
  showModal('<h1>صمام سيولة طوارئ ('+(S.valveUses+1)+' من 3)</h1>'
    +'<p class="sub">الكاش '+fmtK(S.cash)+' والسيولة الثابتة '+Math.floor(liquidityDays())+' يوم، ومتوقع 14 يوم '+fmtK(projectedCash(14))+'. الصمام بينقذك من الإفلاس بتمن غالي، مش حل مجاني.</p>'
    +'<div class="focus-grid">'
    +'<button type="button" class="focus-btn" id="valveFactor" autofocus><b>تسييل مستخلصات بخصم 15%</b><span>تحويل جزء من المستحقات لكاش فوري بخصم قاسٍ، وضغط وثقة مجلس أقل.</span></button>'
    +'<button type="button" class="focus-btn" id="valveOverdraft"><b>سحب طوارئ 200 ألف</b><span>كاش +200 ألف الآن، وسداد 244 ألف مجدول بعد 30 يوم في سجل السببية.</span></button>'
    +'</div><button type="button" class="btn" id="valveCancel" style="width:100%;margin-top:12px">إلغاء</button>');
  pauseForModal();
  document.getElementById('valveCancel').addEventListener('click',function(){hideModal();if(modalPausedSpeed!=null){setSpeed(modalPausedSpeed);modalPausedSpeed=null;}});
  document.getElementById('valveFactor').addEventListener('click',function(){
    var amt=Math.min(S.receivables,240000);
    if(amt<30000){ toast('مفيش مستحقات كفاية للتسييل'); return; }
    S.receivables-=amt; S.cash+=Math.round(amt*.85); S.valveUses++;
    bump('trust',-4); lifeFx({stress:8});
    addLog('<b>صمام طوارئ:</b> سيّلت مستخلصات '+fmtK(amt)+' بخصم 15% فدخل '+fmtK(amt*.85)+'. نجاة غالية.','bad');
    hideModal(); renderAll(); persistSave(true);
  });
  document.getElementById('valveOverdraft').addEventListener('click',function(){
    S.cash+=200000; S.debt+=200000; S.valveUses++;
    bump('trust',-10); bump('rep',-4); lifeFx({stress:12});
    scheduleDelayedEffect({dueDay:S.day+30,delta:{cash:-244000,debt:-200000},
      msg:'سداد سحب الطوارئ: أصل 200,000 + تكلفة 44,000.',
      originDecisionId:'emergency-valve-'+S.day,originTitle:'صمام سيولة طوارئ',originChoice:'سحب طوارئ',originDay:S.day});
    addLog('<b>صمام طوارئ:</b> سحب +200 ألف الآن وسداد 244 ألف بعد 30 يوم. ثقة المجلس دفعت التمن.','bad');
    hideModal(); renderAll(); persistSave(true);
  });
}
function renderLevers(){
  LEVERS.forEach(function(l){
    var cur = document.getElementById('cur-'+l.id);
    if(cur) cur.textContent = l.fmt(S[l.id]);
    var seg = document.querySelector('[data-lever="'+l.id+'"]');
    if(!seg) return;
    var btns = seg.querySelectorAll('button');
    for(var i=0;i<btns.length;i++){
      btns[i].classList.toggle('on', Math.abs(parseFloat(btns[i].getAttribute('data-v')) - S[l.id]) < .001);
    }
  });
}

/* ============================ SIMULATION ============================ */
function dateOf(day){
  var y = Math.floor((day-1)/360)+1;
  var m = Math.floor(((day-1)%360)/30)+1;
  var d = ((day-1)%30)+1;
  return {y:y,m:m,d:d};
}
function payroll(){ return S.employees * S.sector.wage; }
// Slice 1 calibration (MF2G): debt carry cost rewards disciplined debt repayment over debt-heavy play.
function monthlyInterest(){
  var pMul = (typeof activePersona === 'function' && activePersona().simMods) ? (activePersona().simMods.interestMul || 1) : 1;
  return S.debt * 0.046 * pMul;
}

function tickDay(){
  if(!S || S.over || modalOpen) return null;
  var s = S.sector, dt = dateOf(S.day);
  var tickSnapshot={day:S.day,cashBefore:S.cash,moraleBefore:S.morale,repBefore:S.rep,
    progressBefore:S.projects[0]?S.projects[0].progress:0,materialsBefore:S.materialsLevel,
    fixedDaily:dailyFixedCost(),delayedTriggered:[],obligations:[]};

  /* --- demand & revenue --- */
  var season = 1 + s.season * Math.sin((dt.m-1)/12*Math.PI*2 - 1.2);
  var priceEffect = Math.pow(1/S.price, 1.35);               // elasticity
  var repEffect = .80 + S.rep/100*.30;
  var mktEffect = 1 + S.marketing*.09;
  var compEffect = 1 - (S.competitor-45)/100*.55;
  var shareEffect = .85 + S.share/90;
  var pmSim = (typeof activePersona === 'function' && activePersona().simMods) ? activePersona().simMods : {};
  var noise = 1 + rnd(-s.vol, s.vol)*.45*(pmSim.volMul||1);
  var mods = stageMods();
  var qm = S.qMacro || {demand:1, cost:1, recv:1};
  var focusDemand = S.focus==='growth'?1.09 : S.focus==='liquidity'?.97 : 1;
  var demand = s.baseRev/30 * season * priceEffect * repEffect * mktEffect * compEffect * shareEffect * noise * mods[0] * qm.demand * focusDemand * (pmSim.demandMul||1);
  // capacity: employees & quality & morale cap how much demand you can serve
  var capacity = s.baseRev/30 * (S.employees/s.employees) * (.6 + S.quality/100*.45) * (.75 + S.morale/100*.35);
  var served = Math.min(demand, capacity*1.12);
  var revenue = served * S.price;
  var overload = demand > capacity*1.45;

  /* --- costs --- */
  // People/morale directly govern rework and site waste: motivated teams cut real COGS,
  // while squeezed/low-morale teams bleed money through delays, waste, and rework.
  var peopleEff = clamp((S.morale - 50) / 100, 0.00, 0.12);
  var cogs = revenue * s.cogs * (1.084 - S.quality/100*.16 - peopleEff*.06) * (pmSim.cogsMul||1);
  var mktCost = S.marketing * s.baseRev * .028 / 30;
  var trainCost = S.training * S.employees * 55 / 30 * 10;
  var dailyCost = (cogs + mktCost + trainCost + (pmSim.dailyOverheadAdd||0)) * mods[1] * qm.cost * (S.focus==='quality'?1.04 : S.focus==='growth'?1.03 : S.focus==='people'?1.02 : 1);

  /* --- cash vs receivables: profit on paper != cash --- */
  // Satisfied clients, strong reputation, and motivated teams speed up certificate sign-off.
  var trustCollectMul = clamp(1.03 + ((S.sat + S.rep + S.morale) / 300) * 0.14, 1.04, 1.17);
  var collectRate = 33/Math.max(7,s.recvDays*mods[3]*qm.recv) * trustCollectMul * (S.focus==='liquidity'?1.35:1) * (pmSim.collectMul||1); // stage + macro + trust + focus + persona move collection speed
  var collected = S.receivables * collectRate/30 * rnd(.8,1.2);
  var cashSalesShare = s.recvDays<=14 ? .75 : .25;
  S.cash += revenue*cashSalesShare + collected - dailyCost;
  S.receivables += revenue*(1-cashSalesShare) - collected;
  if(S.receivables<0) S.receivables=0;

  S.monthRev += revenue; S.yearRev += revenue; S.totalRev += revenue; S.stageRev += revenue;
  var dailyProfit = revenue - dailyCost - payroll()/30 - s.rent/30 - monthlyInterest()/30;
  S.monthProfit += dailyProfit; S.yearProfit += dailyProfit; S.totalProfit += dailyProfit; S.stageProfit += dailyProfit;
  if(S.cash<S.minCash) S.minCash=S.cash;
  if(S.cash<0) S.everNegative=true;
  S.monthCost += dailyCost;

  /* --- slow-moving state --- */
  var satTarget = clamp(22 + S.quality*.5 + (overload?-10:6) - (S.price-1)*55 + (S.focus==='quality'?7:0), 5, 98);
  S.sat += (satTarget - S.sat)*.03;
  var repTarget = clamp(S.sat*.8 + S.quality*.25 - 4, 3, 98);
  S.rep += (repTarget - S.rep)*.012;
  var moraleTarget = clamp(47 + S.training*6 - (overload?9:0) - (S.cash<0?8:0) + (S.focus==='people'?10:0) - (S.focus==='growth'?6:0) + (S.life.energy>65?3:S.life.energy<30?-5:0), 8, 95);
  S.morale += (moraleTarget - S.morale)*.02;
  var qualityTarget = clamp(36 + S.training*6 + S.morale*.20 - (overload?8:0) + (S.focus==='quality'?8:0) + (S.life.energy<28?-7:S.life.stress>82?-4:0), 15, 97);
  S.quality += (qualityTarget - S.quality)*.015;
  S.competitor = clamp(S.competitor + rnd(-.35,.38) + (S.share>20?(S.share-20)*.008:0) + mods[2]*.012 + (dominantStyle()==='price'?.03:0), 15, 92);
  S.share = clamp(S.share + (S.sat-58)*.0009 + S.marketing*.0007 - (S.competitor-50)*.0012, 1, 60);
  // attrition when morale is low
  if(S.morale<35 && nextRand()<.05 && S.employees>8){
    S.employees--; S.quality=clamp(S.quality-1.5,0,100);
    addLog('موظف كفء استقال بسبب ضغط الشغل وانخفاض المعنويات.','bad');
  }

  /* --- your personal life drifts with the company --- */
  var urgentCount = S.inbox.filter(function(d){ return d.urgent || d.deadline-S.day<=3; }).length;
  var workDrain = (isWeekend(S.day) ? 1.2 : 3.6) + (pmSim.workDrainAdd||0);
  var stressTarget = clamp(26 + urgentCount*12 + (S.cash<0?24:S.cash<payroll()?12:0) + (S.morale<42?10:0) + (S.life.workedOvertimeToday?16:0) - (S.life.family>75?7:0), 8, 98);
  S.life.stress += (stressTarget - S.life.stress)*.065;
  S.life.energy = clamp(S.life.energy - workDrain - urgentCount*1.0 - (overload?1.5:0) - (S.cash<0?1.2:0), 0, 100);
  S.life.family = clamp(S.life.family - (isWeekend(S.day)?0.2:0.55) - (S.life.workedOvertimeToday?1.2:0), 0, 100);
  S.life.health = clamp(S.life.health + ((S.life.energy>55 && S.life.stress<62)? .12 : -.28), 5, 100);
  if(S.life.family<25 && nextRand()<.03){
    S.life.stress=clamp(S.life.stress+7,0,100);
    addLog('<b>أزمة شخصية:</b> عائلتك وصلت لآخرها من غيابك. المشكلة بقت بتستهلك وقتك وتركيزك في الشغل.','bad');
  }
  if(S.burnoutDays>0){
    S.burnoutDays--;
    lifeFx({energy:22,stress:-18,health:2});
    if(S.burnoutDays===0) addLog('<b>رجعت من الراحة الإجبارية.</b> الشركة عاشت من غيرك '+(S.axes.delegation>=20?'كويس لأنك بنيت قيادات تفوّضها.':'بالعافية، لأن كل حاجة كانت مربوطة بيك.'),'good');
  } else if(S.life.stress>=86 || S.life.energy<=10){
    S.burnoutCount++;
    var teamCarries=(S.morale>65 && S.axes.delegation>=10);
    S.morale=clamp(S.morale-(teamCarries?3:8),0,100);
    S.trust=clamp(S.trust-(teamCarries?1:5),0,100);
    S.life.family=clamp(S.life.family-4,0,100);
    /* Repeated severe burnout is its own ending, separate from bankruptcy. */
    var severeBurnout=(S.life.stress>=92 && S.life.energy<=12)
      || (S.burnoutCount>=3 && (S.life.stress>=86 || S.life.energy<=12 || S.life.health<=38));
    if(S.burnoutCount>=3 && severeBurnout){
      S.burnoutDays=0; S.terminalReason='burnout';
      addLog('<b>انهيار بالاحتراق الوظيفي:</b> ده الاحتراق رقم '+S.burnoutCount+' وبشدة قصوى (ضغط '+Math.round(S.life.stress)+' · طاقة '+Math.round(S.life.energy)+' · صحة '+Math.round(S.life.health)+'). جسمك أنهى المسيرة قبل ما الشركة تنهار.','bad');
      toast('انهيار بالاحتراق الوظيفي: المسيرة وقفت صحيًا.');
    } else {
      S.burnoutDays=3;
      addLog('<b>احتراق وظيفي رقم '+S.burnoutCount+':</b> جسمك وقّفك 3 أيام راحة إجبارية، مفيش قرارات جديدة وانت غايب. '+(teamCarries?'فريقك وتفويضك شالوا الشركة.':'الشركة اتعثرت لأنها مربوطة بيك شخصيًا.')+(S.burnoutCount>=2?' <b>تحذير:</b> احتراق شديد تالت ممكن ينهي مسيرتك صحيًا، حتى لو الشركة واقفة.':''),'bad');
      toast('احتراق وظيفي: 3 أيام راحة إجبارية. الشركة بتدار من غيرك.');
    }
  }

  /* --- projects --- */
  for(var i=S.projects.length-1;i>=0;i--){
    var p = S.projects[i];
    // SitePresenceBonus: visiting every 3-5 days cuts delay risk; >10 days away hides errors
    var sinceVisit = S.day - S.life.visitedSiteDay;
    var presence = sinceVisit<=5 ? 1.12 : sinceVisit>10 ? .88 : 1;
    var materialsFactor = S.materialsLevel<=1 ? .10 : .60 + clamp(S.materialsLevel,0,100)/100*.50; // empty yard stalls the site
    var weekendFactor = isWeekend(S.day) ? (S.life.weekendWorkBoost?1:.45) : 1;
    var autopilotFactor = S.burnoutDays>0 ? (S.axes.delegation>=20?.9:.6) : 1;
    // 12-month pacing: a 240-day school moves ~0.2-0.3%/day, not several %/day.
    var pace = (100/p.daysTotal) * (.6 + S.morale/100*.55) * (.7 + S.quality/100*.45) * presence * materialsFactor * weekendFactor * autopilotFactor * .78 * (pmSim.sitePaceMul||1) * rnd(.88,1.12);
    p.progress += pace; p.daysLeft--;
    // Milestone billing (v2): crossing 25/50/75% issues a receivable;
    // the final 25% is paid on delivery, so nothing is billed twice.
    var milestone=Math.floor(clamp(p.progress,0,99)/25)*25;
    if(milestone>(p.lastMilestone||0)){
      p.lastMilestone=milestone;
      var bill=Math.round(p.value*.25);
      S.receivables+=bill;
      addLog('<b>مستخلص مرحلة '+milestone+'%:</b> '+esc(p.name)+' أصدر مستخلص <b>'+fmtK(bill)+'</b> دخل المستحقات — الكاش لما العميل يدفع، والمورد بيستحق قبلها.','good');
    }
    p.health = clamp(p.health + rnd(-1.2,1) + (S.quality-60)*.02 + (sinceVisit<=5?.25:sinceVisit>10?-.35:0), 20, 100);
    if(p.progress>=100){
      var late = p.daysLeft<0;
      var pay = p.value*.25 * (late? .88 : 1); // final milestone only; earlier 75% already billed
      S.receivables += pay;
      if(late){ S.rep=clamp(S.rep-3,0,100); addLog('سلّمت <b>'+esc(p.name)+'</b> متأخر. غرامة تأخير، والدفعة <b>'+fmtK(pay)+'</b> دخلت المستحقات.','bad'); }
      else { S.rep=clamp(S.rep+2,0,100); S.sat=clamp(S.sat+2,0,100); addLog('سلّمت <b>'+esc(p.name)+'</b> في معاده. دفعة <b>'+fmtK(pay)+'</b> في المستحقات — الكاش لما العميل يدفع.','good');
        celebrate(i===0?778:958,300,'سلّمنا في المعاد'); toast('سلّمت '+p.name+' في معاده. الفريق بيحتفل في الموقع.'); }
      S.projects.splice(i,1);
      if(nextRand()<.85) S.projects.push(initProjectDays(makeProject(false)));
    }
  }
  if(S.projects.length<2 && nextRand()<.1) S.projects.push(initProjectDays(makeProject(false)));
  if(S.projects.length) S.materialsLevel=clamp(S.materialsLevel-2.1,0,100);
  // Materials reorder: payable lands in 8 days, before the receivable it feeds
  if(S.materialsLevel<22 && S.projects.length && S.day>=S.materialsCooldown && S.cash>-50000){
    S.materialsCooldown=S.day+20;
    S.materialsLevel=clamp(S.materialsLevel+48,0,100);
    scheduleDelayedEffect({dueDay:S.day+8,delta:{cash:-62000},
      msg:'فاتورة خامات الموقع: دفعت للمورد قبل ما مستخلص العميل يتحصّل — دي دورة التحويل النقدي على الطبيعة.',
      originDecisionId:'materials-reorder-'+S.day,originTitle:'طلبية خامات تلقائية',originChoice:'إعادة طلب عند انخفاض الساحة',originDay:S.day});
    addLog('<b>طلبية خامات:</b> الساحة كانت '+Math.round(S.materialsLevel-48)+'% فطلبنا خامات رفعتها لـ'+Math.round(S.materialsLevel)+'%. الفاتورة <b>62 ألف</b> تستحق بعد 8 أيام في سجل السببية.');
  }

  /* --- calendar obligations --- */
  if(dt.d===1){
    S.cash -= s.rent; tickSnapshot.obligations.push('إيجار −'+fmt(s.rent));
    addLog('إيجار الشهر اتخصم: <b>'+fmtK(s.rent)+'</b>.');
  }
  if(dt.d===15 && S.debt>0){
    var interest = monthlyInterest();
    var principal = Math.min(S.debt, S.debt*.012 + 8000);
    S.cash -= interest + principal; S.debt -= principal;
    tickSnapshot.obligations.push('قسط بنك −'+fmt(Math.round(interest+principal)));
    addLog('قسط البنك: فائدة <b>'+fmtK(interest)+'</b> + أصل <b>'+fmtK(principal)+'</b>.');
  }
  if(dt.d===25){
    // Total payroll obligation is unchanged; the CEO salary slice is paid
    // separately on day 30 into the personal wallet (no double cost).
    var pay2 = Math.max(0,payroll()-S.personal.monthlySalary);
    S.cash -= pay2; tickSnapshot.obligations.push('مرتبات موظفين −'+fmt(pay2));
    if(S.cash<0){ S.morale=clamp(S.morale-8,0,100); addLog('مرتبات الموظفين (<b>'+fmtK(pay2)+'</b>) اتدفعت والكاش دخل في السالب. الفريق حس بالخطر.','bad'); }
    else addLog('مرتبات الموظفين اتدفعت: <b>'+fmtK(pay2)+'</b> لـ'+S.employees+' موظف. مرتبك الشخصي يوم 30.');
  }
  processPersonalFinance(dt,tickSnapshot);
  if(dt.d===28 && dt.m%3===0){
    var tax = Math.max(0, S.stageProfit*.225);
    if(tax>5000){ S.cash-=tax; addLog('ضرائب ربع سنوية (22.5%): <b>'+fmtK(tax)+'</b>.'); }
  }

  /* --- delayed consequences land --- */
  for(var j=S.delayed.length-1;j>=0;j--){
    var due=S.delayed[j], dueDay=due.dueDay==null?due.day:due.dueDay, delta=due.delta||due.fx;
    if(S.day+1>=dueDay){ // dueDay = morning it lands, visible that day
      var condOk=evalConditionRule(due.condition);
      var chanceOk=due.chance==null || nextRand()<due.chance;
      if(!condOk || !chanceOk){
        delta=due.fallbackDelta||{};
        due.msg=due.fallbackMsg||(due.msg+' (الشرط/الاحتمال ما اتحققش، فالأثر اختلف)');
      }
      applyFx(delta,false,1,true);
      tickSnapshot.delayedTriggered.push({dueDay:dueDay,delta:cloneDelta(delta),msg:due.msg,originDecisionId:due.originDecisionId});
      addLog('<b>نتيجة مؤجلة استحقت يوم '+dueDay+':</b> '+esc(deltaSummary(delta))+' — '+esc(due.msg)+(due.originTitle?' <span style="color:var(--faint)">(المصدر: يوم '+due.originDay+'، «'+esc(due.originChoice)+'» في: '+esc(due.originTitle)+')</span>':''), '');
      S.delayed.splice(j,1);
    }
  }

  /* --- Event Director: telegraphs mature, snoozes return --- */
  for(var ti=S.telegraphs.length-1;ti>=0;ti--){
    if(S.day>=S.telegraphs[ti].warnUntil){
      var td=S.telegraphs.splice(ti,1)[0];
      td.state='ACTIVE';
      var thereNow=S.life.location===td.place || (td.place==='site1'&&S.life.location==='site2');
      if(!thereNow && td.channel!=='phone'){ td.channel='phone'; td.remote=true; }
      S.inbox.unshift(td);
      addLog('<b>الإشارة بقت أزمة:</b> '+esc(td.title)+(td.remote?' — ما رحتش مكانها، فبقت مكالمة هاتفية بحل أغلى 25%.':'.'),'bad');
    }
  }
  for(var si2=S.snoozed.length-1;si2>=0;si2--){
    if(S.day>=S.snoozed[si2].returnDay){
      var sd=S.snoozed.splice(si2,1)[0].d;
      sd.state='ACTIVE'; /* deadline intentionally unchanged by snooze */
      S.inbox.unshift(sd);
      addLog('<b>رجع القرار المؤجل:</b> '+esc(sd.title)+' — بأولوية أعلى من الأول.','bad');
    }
  }
  // No silent weekend bonus: Friday/Saturday recovery comes from the
  // choices you actually live in the weekend story.

  /* --- inbox expiry --- */
  for(var k=S.inbox.length-1;k>=0;k--){
    if(S.day>S.inbox[k].deadline){
      expireDecision(S.inbox[k]);
      S.inbox.splice(k,1);
    }
  }

  /* --- spawn new simultaneous problems --- */
  if(S.burnoutDays<=0 && S.day - S.lastSpawnDay >= S.spawnEvery && !(isFriday(S.day) && nextRand()<.7)){
    S.lastSpawnDay = S.day;
    S.spawnEvery = S.diff.spawn + ri(0,5);
    spawnDecision();
    if(nextRand()<.35) spawnDecision();       // problems collide
    if(S.cash < payroll()*.6 && nextRand()<.7) unlockTheory('wc');
  }

  /* --- overdraft & board trust ---
     Trust is not a trophy that stays on the shelf: it drifts daily
     toward what current performance justifies (reputation, liquidity,
     profit, debt load, commingling), and the board's bar rises each
     quarter. Explicit wins push it above the anchor; time pulls it
     back, so 95-100 has to be re-earned, never parked. */
  if(S.cash<0){
    S.cash += S.cash*.0010; // overdraft interest (more negative, softened slightly for recovery)
    S.trust = clamp(S.trust-.20,0,100);
    if(!S.warnedCash){ S.warnedCash=true; unlockTheory('wc'); }
    if(S.cash<-200000 && !S.warnedBankruptcy){
      S.warnedBankruptcy=true;
      addLog('<b>إنذار مبكر قبل الإفلاس:</b> الكاش وصل <b>'+fmtK(S.cash)+'</b> مع مستحقات قائمة <b>'+fmtK(S.receivables)+'</b> والتزام ثابت '+fmt(Math.round(dailyFixedCost()))+' ج.م/يوم. لسه تقدر تتعافى: فعّل حملة التحصيل، راجع صمام السيولة، أو خفّف الصرف المؤجل قبل ما تدخل مهلة التعثر.','bad');
      toast('إنذار سيولة مبكر: راجع حملة التحصيل أو صمام الطوارئ قبل الإفلاس.');
      unlockTheory('wc');
    }
  } else {
    S.warnedCash=false;
    S.warnedBankruptcy=false;
  }
  if(S.cash<-520000){
    S.insolvencyDays=(S.insolvencyDays||0)+1;
    var leftDays=Math.max(0, 12-S.insolvencyDays);
    if(S.insolvencyDays===1 || S.insolvencyDays===6 || S.insolvencyDays===9){
      addLog('<b>مهلة تعافٍ من التعثر:</b> متبقٍ <b>'+leftDays+'</b> يومًا لرفع الكاش فوق −420 ألف قبل إعلان الإفلاس (الحالي '+fmtK(S.cash)+').','bad');
    }
  } else if((S.insolvencyDays||0)>0 && S.cash>=-420000){
    S.insolvencyDays=0;
    addLog('<b>تعافي سيولة:</b> رجعت الكاش فوق منطقة التعثر وتصفّر عداد الإفلاس. انضباط التحصيل أنقذ الشركة.','good');
  }
  var trustAnchor = clamp(40 + S.rep*.32
    + (S.cash>=payroll()?10 : S.cash>=0?3 : -16)
    + (S.monthProfit>0?5 : -5)
    - clamp(S.debt/Math.max(1,S.sector.baseRev),0,2)*7
    - (S.personal?S.personal.comminglingCount*5:0)
    - (quarterInSeason()-1)*2
    - Math.min(6, (seasonNumber()-1)*2), 5, 90);
  S.trust = clamp(S.trust + (trustAnchor-S.trust)*.005, 0, 100);

  /* --- month end --- */
  if(dt.d===30){
    S.history.push({cash:S.cash, rev:S.monthRev, debt:S.debt, profit:S.monthProfit});
    if(S.history.length>120) S.history.shift();
    var verdict = S.monthProfit>0
      ? 'شهر رابح على الورق ('+fmtK(S.monthProfit)+'). '+(S.cash<payroll()?'بس الكاش ضيق — الربح مش سيولة.':'والكاش في أمان نسبي.')
      : 'شهر خاسر ('+fmtK(S.monthProfit)+'). راجع التسعير والتكاليف والطاقة.';
    addLog('<b>تقرير شهر '+dt.m+' — سنة '+dt.y+':</b> إيراد '+fmtK(S.monthRev)+'، '+verdict, S.monthProfit>0?'good':'bad');
    if(S.monthProfit<0) unlockTheory('breakeven');
    driftChars();
    S.monthRev=0; S.monthCost=0; S.monthProfit=0;
  }

  /* Quarter end is judged by the board queue after the day increments
     below, so a jump can never skip a session. */

  tickSnapshot.cashAfter=S.cash; tickSnapshot.moraleAfter=S.morale; tickSnapshot.repAfter=S.rep;
  tickSnapshot.progressAfter=S.projects[0]?S.projects[0].progress:0;
  tickSnapshot.materialsAfter=S.materialsLevel;
  tickSnapshot.liquidityDays=liquidityDays();
  S.lastTick=tickSnapshot;
  if(typeof resolveDuePromises === 'function') resolveDuePromises();
  S.day++;
  var activeSeason = S.seasonNumber || seasonOfDay(Math.max(1, S.day-1));
  S.quarterInSeason = quarterInSeasonOf(S.day);
  S.absoluteQuarter = absoluteQuarterOfDay(S.day);
  syncBoardReviewQueue();
  var term=terminalReason();
  if(term){ if(term==='bankrupt') S.bankrupt=true; endGame(term); return tickSnapshot; }
  if(S.day > activeSeason*360){
    /* The season-end board sits before season conclusion / transition. */
    if(!openBoardReviewSession()) completeSeason(activeSeason);
    return tickSnapshot;
  }
  persistSave(true);
  openBoardReviewSession();
  return tickSnapshot;
}

function valuation(){
  var annualRev = S.history.length? S.history.slice(-12).reduce(function(a,h){return a+h.rev;},0) : S.sector.baseRev*12;
  var mult = .55 + S.rep/100*.9 + S.share/40;
  return Math.max(0, annualRev*mult + S.cash - S.debt);
}

function yearEnd(y){
  var val = valuation();
  var title, msg;
  if(S.yearProfit> S.sector.baseRev*1.2){ title='سنة نمو حقيقية'; msg='المجلس مبسوط، بس النمو بيجيب مشاكل أكبر: طاقة وفريق وسيولة. السنة الجاية أصعب.'; }
  else if(S.yearProfit>0){ title='سنة رابحة بهدوء'; msg='الشركة بتكسب وبتتبني. السؤال: هل بتبني ميزة صعبة التقليد ولا بس بتدير اليوم بيومه؟'; }
  else if(S.yearProfit> -S.sector.baseRev){ title='سنة صعبة'; msg='خسارة محدودة ممكن تتعوض، لكن المجلس بيعدّ. راجع أين بيروح الكاش فعلًا.'; }
  else { title='سنة نزيف'; msg='الخسائر بتاكل رأس المال وثقة المجلس. من غير تغيير جذري، النهاية قربت.'; }
  if(y>=5) unlockTheory('bsc');
  showModal(
    '<h2>نهاية السنة '+y+' من 10 — '+title+'</h2>'
    + '<p class="sub">'+msg+'</p>'
    + '<div class="report-grid">'
    + '<div><div class="lab">إيراد السنة</div><div class="val">'+fmtK(S.yearRev)+'</div></div>'
    + '<div><div class="lab">ربح السنة</div><div class="val '+(S.yearProfit>=0?'up':'down')+'">'+fmtK(S.yearProfit)+'</div></div>'
    + '<div><div class="lab">الكاش الآن</div><div class="val '+(S.cash>=0?'':'down')+'">'+fmtK(S.cash)+'</div></div>'
    + '<div><div class="lab">الديون</div><div class="val">'+fmtK(S.debt)+'</div></div>'
    + '<div><div class="lab">قيمة الشركة التقديرية</div><div class="val">'+fmtK(val)+'</div></div>'
    + '<div><div class="lab">ثقة المجلس</div><div class="val">'+Math.round(S.trust)+'%</div></div>'
    + '</div>'
    + '<div class="verdict">قرارات اتخذتها: <b>'+S.decisionsMade+'</b> · قرارات تجاهلتها: <b>'+S.decisionsIgnored+'</b> · بطاقات نظريات جمعتها: <b>'+Object.keys(S.theories).filter(function(id){return activeTheoryList().indexOf(id)>=0;}).length+' / '+activeTheoryList().length+'</b></div>'
    + '<button class="btn primary" id="modalOk" style="width:100%">كمّل السنة '+(y+1)+'</button>'
  );
  S.yearRev=0; S.yearProfit=0;
  pauseForModal();
}

function completeSeason(seasonNum){
  if(!S || S.over) return false;
  var sn = Math.max(1, Math.floor(seasonNum || S.seasonNumber || seasonOfDay(Math.max(1, S.day-1))));
  var completedDay = sn * 360;
  S.seasonNumber = sn;
  S.seasonCompleted = Math.max(S.seasonCompleted || 0, sn);
  S.awaitingSeasonTransition = sn;
  var profile = classifyEndingProfile('completed', sn);
  S.endingId = profile.id;
  setSpeed(0); modalPausedSpeed = null;
  var qp = ensureQuarterPlan();
  var val = valuation();
  var lifeScore = lifeScoreOf();
  var comm = S.personal ? S.personal.comminglingCount : 0;
  if(!Array.isArray(S.seasonHistory)) S.seasonHistory = [];
  var rec = {
    seasonNumber:sn, completedDay:completedDay,
    endingId:profile.id, endingTitle:profile.title,
    valuation:Math.round(val), cash:Math.round(S.cash), debt:Math.round(S.debt),
    revenue:Math.round(S.yearRev), profit:Math.round(S.yearProfit),
    goalsMet:S.goalsMet, seasonGoalsMet:S.seasonGoalsMet||0,
    boardReviewsCompleted:qp?qp.boardReviewsCompleted:0,
    lastBoardScore:qp?qp.lastScore:null,
    lifeScore:lifeScore, comminglingCount:comm,
    entityCount:Array.isArray(S.entities)?S.entities.length:1
  };
  var existingIdx = -1;
  for(var i=0;i<S.seasonHistory.length;i++){
    if(S.seasonHistory[i] && S.seasonHistory[i].seasonNumber===sn){ existingIdx=i; break; }
  }
  if(existingIdx>=0) S.seasonHistory[existingIdx]=rec;
  else S.seasonHistory.push(rec);
  if(Array.isArray(S.entities) && S.entities[0]){
    S.entities[0].bookValue = Math.round(S.cash);
    S.entities[0].debt = Math.round(S.debt);
    S.entities[0].name = S.name;
  }
  var _actTh = activeTheoryList();
  var got = Object.keys(S.theories||{}).filter(function(id){return _actTh.indexOf(id)>=0;}).length;
  var grade = got>=28?'إتقان نظريات ممتاز':got>=16?'فهم عملي قوي':got>=8?'بداية كويسة':'لسه في أول الطريق';
  var dom = dominantStyle();
  persistSave(true); /* live seasonal game: NEVER delete save on season completion */
  showModal(
    '<div class="stage-meta"><span class="stage-no">ختام الموسم '+sn+'</span>'
        +'<span class="chip">يوم '+completedDay+' · '+esc(yearTheme(sn))+'</span></div>'
    +'<h2>'+esc(profile.title)+'</h2><p class="sub">'+esc(profile.narrative)
    +' أسلوبك الغالب كان: '+esc(STYLE_LABELS[dom])+'. تقدّمك ومحفظتك وعلاقاتك وذاكرة قراراتك محفوظة للانتقال للموسم '+(sn+1)+'.</p>'
    +'<div class="report-grid">'
    +'<div><div class="lab">قيمة الشركة بنهاية الموسم</div><div class="val">'+fmtK(val)+'</div></div>'
    +'<div><div class="lab">إيرادات الموسم '+sn+'</div><div class="val">'+fmtK(S.yearRev)+'</div></div>'
    +'<div><div class="lab">الكاش / الديون</div><div class="val">'+fmtK(S.cash)+' / '+fmtK(S.debt)+'</div></div>'
    +'<div><div class="lab">ثقة المجلس / السمعة</div><div class="val">'+Math.round(S.trust)+'% / '+Math.round(S.rep)+'%</div></div>'
    +'<div><div class="lab">جلسات مجلس مكتملة</div><div class="val">'+(qp?qp.boardReviewsCompleted:0)
    +(qp&&qp.lastScore!=null?' · آخر تقييم '+qp.lastScore+'/100':'')+'</div></div>'
    +'<div><div class="lab">أهداف أرباع الموسم / الإجمالي</div><div class="val">'+(S.seasonGoalsMet||0)+' / 4 · إجمالي '+S.goalsMet+'</div></div>'
    +'<div><div class="lab">قرارات اتخذتها / تجاهلتها</div><div class="val">'+S.decisionsMade+' / '+S.decisionsIgnored+'</div></div>'
    +'<div><div class="lab">توازن حياتك (عائلة/صحة/طاقة/ضغط)</div><div class="val '+(lifeScore>=60?'up':lifeScore<38?'down':'warn')+'">'+lifeScore+' / 100</div></div>'
    +'<div><div class="lab">محفظتك الشخصية / خلط ذمم</div><div class="val">'+fmtK(personalTotal())+' · ×'+comm+'</div></div>'
    +'<div><div class="lab">الكيانات المملوكة</div><div class="val">'+(Array.isArray(S.entities)?S.entities.length:1)+'</div></div>'
    +'</div>'
    +'<div class="verdict">بطاقات نظريات إدارة الأعمال: <b>'+got+' / '+_actTh.length+'</b> — '+grade+'. '
    +'اللعبة ممتدة بمواسم سنوية: تقدر تكمل للموسم '+(sn+1)+' بنفس الشركة والحفظ بدون فقدان أي تقدم.</div>'
    +'<button type="button" class="btn primary" id="continueNextSeason" style="width:100%;margin-bottom:8px">انتقل إلى الموسم '+(sn+1)+' بنفس المسيرة والحفظ</button>'
    +'<button type="button" class="btn" id="modalCopyReport" style="width:100%;margin-bottom:8px">نسخ ملخص مسيرتك للاختبار</button>'
    +'<button type="button" class="btn" id="modalRestart" style="width:100%">إنهاء المسيرة والبدء من جديد</button>'
  );
  var nextSeasonBtn = document.getElementById('continueNextSeason');
  if(nextSeasonBtn) nextSeasonBtn.addEventListener('click', function(){
    hideModal();
    transitionToNextSeason();
  });
  var copyRepBtn = document.getElementById('modalCopyReport');
  if(copyRepBtn) copyRepBtn.addEventListener('click', function(){ copyPlaytestReport(); });
  var restartBtn = document.getElementById('modalRestart');
  if(restartBtn) restartBtn.addEventListener('click', function(){
    hideModal();
    clearSave(true);
    S.over = true;
    document.getElementById('game').style.display='none';
    document.getElementById('start').style.display='flex';
    renderContinueBar();
    window.scrollTo(0,0);
  });
  renderAll();
  return true;
}
function transitionToNextSeason(){
  if(!S || S.over) return false;
  var prevSeason = S.awaitingSeasonTransition || S.seasonNumber || seasonOfDay(Math.max(1, S.day-1));
  var targetStartDay = prevSeason * 360 + 1;
  if(S.day < targetStartDay) S.day = targetStartDay;
  S.awaitingSeasonTransition = null;
  S.endingId = null;
  S.seasonNumber = seasonOfDay(S.day);
  S.quarterInSeason = quarterInSeasonOf(S.day);
  S.absoluteQuarter = absoluteQuarterOfDay(S.day);
  S.yearRev = 0; S.yearProfit = 0; S.seasonGoalsMet = 0;
  var subEl = document.getElementById('coSub');
  if(subEl) subEl.textContent = S.sector.role + ' · الموسم '+S.seasonNumber+' (12 شهرًا)';
  beginStage(S.absoluteQuarter);
  roadmapRenderedKey = '';
  if(S.life){
    S.life.daysLived = S.day;
    S.life.coffeeToday = false; S.life.dinnerToday = false; S.life.sleptToday = false;
    S.life.inspectedSiteToday = false; S.life.workedOvertimeToday = false; S.life.weekendWorkBoost = false;
    S.life.storyKey = ''; S.life.storyId = '';
    snapshotDayStart();
    enterPhase('morning');
  }
  addLog('<b>انطلاق الموسم '+S.seasonNumber+' ('+esc(yearTheme(S.seasonNumber))+'):</b> انتقلت بنفس الشركة، المحفظة الشخصية، الطاقم، وذاكرة القرارات. ضغوط السوق وتكاليفه ارتفعت تدريجيًا عن الموسم السابق.','good');
  showModal(stageModalHtml(S.absoluteQuarter,
    '<div class="verdict">تم الانتقال للموسم '+S.seasonNumber+' بنجاح مع الحفاظ الكامل على سجل الموسم '+prevSeason+' وكافة الأصول والعلاقات.</div>'));
  setSpeed(1); // Season 2+ auto-flows at 1× once the intro modal closes
  pauseForModal();
  bindFocusButtons();
  renderAll();
  persistSave(true);
  return true;
}
window.completeSeason = completeSeason;
window.transitionToNextSeason = transitionToNextSeason;

function endGame(reason){
  if(!S || S.over) return;
  var sn = S.seasonNumber || seasonOfDay(Math.max(1, S.day));
  var dayInS = dayInSeasonOf(Math.max(1, S.day));
  S.over=true; S.awaitingSeasonTransition=null; setSpeed(0); modalPausedSpeed=null;
  if(reason==='bankrupt') S.bankrupt=true;
  var profile=classifyEndingProfile(reason);
  S.endingId=profile.id;
  var qp=ensureQuarterPlan();
  var val=valuation();
  var _actTh = activeTheoryList();
  var got=Object.keys(S.theories).filter(function(id){return _actTh.indexOf(id)>=0;}).length;
  var grade=got>=28?'إتقان نظريات ممتاز':got>=16?'فهم عملي قوي':got>=8?'بداية كويسة':'لسه في أول الطريق';
  var lifeScore=lifeScoreOf();
  var dom=dominantStyle();
  clearSave(true); /* a finished run does not resurrect from Continue */
  showModal(
    '<div class="stage-meta"><span class="stage-no">نهاية من 7</span>'
        +'<span class="chip">الموسم '+sn+' · يوم '+dayInS+' من 360 (الإجمالي '+S.day+')</span></div>'
    +'<h2>'+esc(profile.title)+'</h2><p class="sub">'+esc(profile.narrative)
    +' أسلوبك الغالب كان: '+esc(STYLE_LABELS[dom])+'.</p>'
    +'<div class="report-grid">'
    +'<div><div class="lab">قيمة الشركة النهائية</div><div class="val">'+fmtK(val)+'</div></div>'
    +'<div><div class="lab">إجمالي الإيرادات التراكمية</div><div class="val">'+fmtK(S.totalRev)+'</div></div>'
    +'<div><div class="lab">الكاش / الديون</div><div class="val">'+fmtK(S.cash)+' / '+fmtK(S.debt)+'</div></div>'
    +'<div><div class="lab">ثقة المجلس / السمعة</div><div class="val">'+Math.round(S.trust)+'% / '+Math.round(S.rep)+'%</div></div>'
    +'<div><div class="lab">جلسات مجلس مكتملة</div><div class="val">'+qp.boardReviewsCompleted
    +(qp.lastScore!=null?' · آخر تقييم '+qp.lastScore+'/100':'')+'</div></div>'
    +'<div><div class="lab">أهداف أرباع محققة</div><div class="val">'+S.goalsMet+'</div></div>'
    +'<div><div class="lab">قرارات اتخذتها / تجاهلتها</div><div class="val">'+S.decisionsMade+' / '+S.decisionsIgnored+'</div></div>'
    +'<div><div class="lab">أدنى كاش وصلت له</div><div class="val '+(S.minCash<0?'down':'')+'">'+fmtK(S.minCash)+'</div></div>'
    +'<div><div class="lab">توازن حياتك (عائلة/صحة/طاقة/ضغط)</div><div class="val '+(lifeScore>=60?'up':lifeScore<38?'down':'warn')+'">'+lifeScore+' / 100</div></div>'
    +'<div><div class="lab">محفظتك الشخصية / خلط ذمم</div><div class="val">'+fmtK(personalTotal())+' · ×'+S.personal.comminglingCount+'</div></div>'
    +'</div>'
    +'<div class="verdict">بطاقات نظريات إدارة الأعمال: <b>'+got+' / '+_actTh.length+'</b> — '+grade+'. '
    +(reason==='completed'
      ?'أنهيت الموسم '+sn+' كاملًا وحضرت حكم مجلس يوم '+(sn*360)+'.'
      :'المسيرة وقفت في الموسم '+sn+' (يوم '+S.day+'). العب تاني وحاول تبني شركة تعيش من غيرك.')
    +'</div>'
    +'<button type="button" class="btn" id="modalCopyReport" style="width:100%;margin-bottom:8px">نسخ ملخص مسيرتك للاختبار</button>'
    +'<button class="btn primary" id="modalRestart" style="width:100%">العب من جديد</button>'
  );
  var copyRepBtn = document.getElementById('modalCopyReport');
  if(copyRepBtn) copyRepBtn.addEventListener('click', function(){ copyPlaytestReport(); });
  document.getElementById('modalRestart').addEventListener('click',function(){
    hideModal();
    document.getElementById('game').style.display='none';
    document.getElementById('start').style.display='flex';
    renderContinueBar();
    window.scrollTo(0,0);
  });
  renderAll();
}

function buildPlaytestReport(){
  if(!S) return '';
  var qp = ensureQuarterPlan();
  var _actIds = activeTheoryList();
  var unlocked = Object.keys(S.theories||{}).filter(function(id){ return _actIds.indexOf(id)>=0; });
  var status = S.over ? ('منتهية — ' + (S.endingId||'completed')) : (S.awaitingSeasonTransition ? ('ختام موسم ' + S.awaitingSeasonTransition) : ('جارية — ' + (S.life?S.life.phase:'work')));
  var comm = S.personal ? S.personal.comminglingCount : 0;
  var sn = S.seasonNumber || seasonOfDay(S.day);
  return [
    'ملخص جلسة اختبار — عشر سنين CEO (v3.2-playtest)',
    'البذرة: ' + S.seed + ' | الشخصية: ' + ((typeof activePersona==='function')?activePersona().name+' ('+activePersona().id+')':'engineer') + ' | الصعوبة: ' + (S.diff?S.diff.id:'manager') + ' | القطاع: ' + (S.sector?S.sector.id:'contracting'),
    'الموسم: ' + sn + ' | اليوم: ' + dayInSeasonOf(S.day) + '/360 (إجمالي ' + S.day + ') | الربع: ' + quarterInSeason() + '/4 (مطلق ' + absoluteQuarter() + ') | الحالة: ' + status,
    'المالية: كاش ' + Math.round(S.cash) + ' | دين ' + Math.round(S.debt) + ' | مستحقات ' + Math.round(S.receivables) + ' | أدنى كاش ' + Math.round(S.minCash) + ' | قيمة ' + Math.round(valuation()),
    'المؤشرات: سمعة ' + Math.round(S.rep) + ' | ثقة مجلس ' + Math.round(S.trust) + ' | معنويات ' + Math.round(S.morale) + ' | جودة ' + Math.round(S.quality) + ' | رضا ' + Math.round(S.sat) + ' | حصة ' + S.share.toFixed(1) + '%',
    'الحياة والحوكمة: توازن حياة ' + lifeScoreOf() + '/100 | احتراق ×' + (S.burnoutCount||0) + ' | خلط ذمم ×' + comm,
    'القرارات: قرارات محسومة ' + S.decisionsMade + ' | متجاهَلة ' + S.decisionsIgnored + ' | صمام طوارئ ' + (S.valveUses||0) + '/3 | جلسات مجلس ' + (qp?qp.boardReviewsCompleted:0) + ' | أهداف أرباع ' + S.goalsMet,
    'النظريات المفتوحة (' + unlocked.length + '/' + _actIds.length + '): ' + (unlocked.length ? unlocked.join(', ') : 'لا يوجد بعد')
  ].join('\n');
}
function copyPlaytestReport(){
  if(!S){ toast('ابدأ مسيرة الأول عشان تنسخ ملخصها.'); return false; }
  var txt = buildPlaytestReport();
  function fallbackCopy(){
    var ta = document.createElement('textarea');
    ta.value = txt;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch(e){}
    document.body.removeChild(ta);
    if(ok) toast('تم نسخ ملخص الجلسة — ابعته في رسالة الاختبار!');
    else toast('تعذر النسخ التلقائي — افتح تصدير ملف الحفظ من القائمة.');
    return ok;
  }
  if(navigator.clipboard && typeof navigator.clipboard.writeText === 'function'){
    navigator.clipboard.writeText(txt).then(function(){
      toast('تم نسخ ملخص الجلسة — ابعته في رسالة الاختبار!');
    }).catch(fallbackCopy);
    return true;
  }
  return fallbackCopy();
}
window.buildPlaytestReport = buildPlaytestReport;
window.copyPlaytestReport = copyPlaytestReport;


/* ============================ STAGE & SEASON ENGINE ============================
   Post-Season-1 quarter rule (explicit split between progression & operating cadence):
   - absoluteQuarter (1, 2, ...; wraps STAGES mod 40):
       Drives cross-season narrative progression and board scheduling:
       stageData() title/scene/pressures/theories, goalProgress(), roadmap display,
       and board review schedule (scheduledDay = absoluteQuarter * 90: 90, 180, ..., 450, ...).
   - quarterInSeason (1..4 repeating each 360-day season) + seasonEconomyProfile(seasonNumber):
       Drives repeating annual operating cadence and economy multipliers:
       stageMods() uses calibrated STAGES[0..3][8] (because STAGES[4+] often carry null mods)
       multiplied by seasonEconomyProfile(), moneyScale(), spawnDecision() filtering
       (DECISIONS tagged 1..4 until Slice 4), beginStage() macro cycle amplitude,
       board trust drift, and HUD quarter/month display. */
function seasonOfDay(day){ return Math.max(1, Math.floor((Math.max(1, day) - 1) / 360) + 1); }
function dayInSeasonOf(day){ return ((Math.max(1, day) - 1) % 360) + 1; }
function absoluteQuarterOfDay(day){ return Math.max(1, Math.floor((Math.max(1, day) - 1) / 90) + 1); }
function quarterInSeasonOf(day){ return ((absoluteQuarterOfDay(day) - 1) % 4) + 1; }
function seasonNumber(){
  if(!S) return 1;
  if(S.awaitingSeasonTransition) return S.awaitingSeasonTransition;
  if(S.seasonNumber && S.day === (S.seasonNumber * 360 + 1)) return S.seasonNumber;
  return seasonOfDay(S.day);
}
function quarterInSeason(){ return S ? quarterInSeasonOf(S.day) : 1; }
function absoluteQuarter(){ return S ? absoluteQuarterOfDay(S.day) : 1; }
function isBoardDay(d){ return typeof d==='number' && isFinite(d) && d>=90 && d%90===0; }
function yearTheme(seasonNum){ return YEAR_THEMES[(Math.max(1, seasonNum) - 1) % YEAR_THEMES.length]; }
function seasonEconomyProfile(seasonNum){
  var sn = Math.max(1, Math.floor(seasonNum || 1));
  if(sn <= 1) return {demandMul:1, costMul:1, compAdd:0, recvMul:1, moneyScaleMul:1, valBarMul:1};
  var sIdx = sn - 1;
  return {
    demandMul: 1 + Math.min(0.32, sIdx * 0.16),
    costMul: Math.max(0.94, 1 - sIdx * 0.04),
    compAdd: Math.min(4, sIdx * 1.0),
    recvMul: Math.max(0.86, 1 - sIdx * 0.08),
    moneyScaleMul: 1 + Math.min(0.24, sIdx * 0.04),
    valBarMul: 1 + Math.min(0.24, sIdx * 0.06)
  };
}
function currentStage(){ return absoluteQuarter(); }
function stageData(n){
  var idx = (Math.max(1, Math.floor(n || 1)) - 1) % STAGES.length;
  return STAGES[idx];
}
function stageMods(){
  var q = quarterInSeason();
  var sn = seasonNumber();
  var base = (STAGES[q - 1] && STAGES[q - 1][8]) || [1,1,0,1];
  if(sn <= 1) return base;
  var p = seasonEconomyProfile(sn);
  return [
    base[0] * p.demandMul,
    base[1] * p.costMul,
    base[2] + p.compAdd,
    base[3] * p.recvMul
  ];
}
function goalValue(type){
  var s=S.sector;
  switch(type){
    case 'cashRunway': return S.cash/Math.max(1,payroll());
    case 'morale': return S.morale;
    case 'rep': return S.rep;
    case 'sat': return S.sat;
    case 'quality': return S.quality;
    case 'trust': return S.trust;
    case 'debtRatio': return S.debt/s.baseRev;
    case 'receivables': return S.receivables/s.baseRev;
    case 'revQ': return S.stageRev/s.baseRev;
    case 'profitQ': return S.stageProfit/s.baseRev;
    case 'shareGain': return S.share - S.stageStartShare;
    case 'valuation': return valuation()/s.baseRev;
  }
  return 0;
}
function goalProgress(n){
  var st = stageData(n), type=st[3], target=st[4], val=goalValue(type);
  var inverse = (type==='debtRatio' || type==='receivables');
  var pct = inverse ? (val<=target?100: clamp(target/Math.max(val,.01)*100,0,100))
                    : clamp(val/target*100,0,100);
  var now;
  if(type==='cashRunway') now = 'الكاش الحالي يغطي '+val.toFixed(2)+' شهر مرتبات';
  else if(type==='debtRatio') now = 'الديون الآن '+val.toFixed(2)+'× الإيراد الأساسي ('+fmtK(S.debt)+')';
  else if(type==='receivables') now = 'المستحقات الآن '+val.toFixed(2)+'× الإيراد الأساسي ('+fmtK(S.receivables)+')';
  else if(type==='revQ') now = 'إيراد الربع حتى الآن '+fmtK(S.stageRev);
  else if(type==='profitQ') now = 'ربح الربع حتى الآن '+fmtK(S.stageProfit);
  else if(type==='shareGain') now = 'الحصة اتحركت '+(val>=0?'+':'')+val.toFixed(1)+' نقطة (الآن '+S.share.toFixed(1)+'%)';
  else if(type==='valuation') now = 'قيمة الشركة الآن '+fmtK(valuation());
  else now = 'القيمة الحالية '+Math.round(val)+'%';
  return {pct:pct, val:val, target:target, met: inverse? val<=target : val>=target, now:now,
          label: GOAL_LABELS[type](target)};
}
function beginStage(n){
  var absQ = Math.max(1, Math.floor(n || 1));
  var sn = Math.ceil(absQ / 4);
  var q = ((absQ - 1) % 4) + 1;
  S.stage = absQ;
  S.absoluteQuarter = absQ;
  S.seasonNumber = sn;
  S.quarterInSeason = q;
  S.stageRev = 0; S.stageProfit = 0;
  S.stageStartShare = S.share;
  S.focus = null;
  // Seeded quarterly market regime: contracting cycles swing demand, costs, and collections.
  var amp = q === 1 ? 0.45 : (q === 2 ? 0.85 : 1.15);
  var cyc = rnd(-1, 1) * amp;
  S.qMacro = {
    demand: clamp(1 + cyc * 0.14, 0.80, 1.18),
    cost: clamp(1 - cyc * 0.14, 0.84, 1.22),
    recv: clamp(1 - cyc * 0.18, 0.78, 1.28)
  };
  var mktLabel = cyc > 0.25 ? 'سوق نشط' : (cyc < -0.25 ? 'سوق منكمش وخامات أغلى' : 'سوق مستقر');
  var qp=ensureQuarterPlan();
  if(qp){ qp.currentQuarter=q; qp.focus=null; }
  var st = stageData(absQ);
  addLog('<b>الموسم '+sn+' · الربع '+q+' من 4 — '+esc(st[1])+'</b> ('+yearTheme(sn)+' · '+mktLabel+'). هدف الربع: '+esc(GOAL_LABELS[st[3]](st[4]))+'.','');
}
function focusName(id){
  for(var i=0;i<FOCUSES.length;i++) if(FOCUSES[i].id===id) return FOCUSES[i].name.replace('تركيز: ','');
  return 'لسه ما اخترتش';
}
function chooseFocus(id, resume){
  S.focus = id;
  var qp=ensureQuarterPlan(); if(qp) qp.focus=id;
  if(id==='liquidity') S.style.cash+=2;
  if(id==='growth') S.style.growth+=2;
  if(id==='quality') S.style.quality+=2;
  if(id==='people') S.style.people+=2;
  addLog('تركيزك الاستراتيجي للربع ده: <b>'+esc(focusName(id))+'</b>.');
  hideModal();
  if(resume && modalPausedSpeed!=null){ setSpeed(modalPausedSpeed); modalPausedSpeed=null; }
  renderAll();
  persistSave(true);
}
function bindFocusButtons(){
  var btns = document.querySelectorAll('.focus-btn');
  for(var i=0;i<btns.length;i++){
    btns[i].addEventListener('click', function(){
      chooseFocus(this.getAttribute('data-focus'), true);
    });
  }
}
function focusGridHtml(){
  return '<h3 style="margin:14px 0 2px;font-size:1rem">اختار تركيزك الاستراتيجي للربع ده</h3>'
    + '<p class="sub" style="margin-bottom:8px">تركيز واحد بس: الشركة ما تقدرش تعمل كل حاجة في نفس الوقت. ده جوهر الاستراتيجية.</p>'
    + '<div class="focus-grid">'
    + shuffledCopy(FOCUSES).map(function(f){
        return '<button class="focus-btn" data-focus="'+f.id+'"><b>'+f.name+'</b><span>'+f.desc+'</span></button>';
      }).join('')
    + '</div>';
}
function stageModalHtml(n, prevReport){
  var absQ = Math.max(1, Math.floor(n || 1));
  var st = stageData(absQ);
  var year = Math.ceil(absQ / 4);
  var q = ((absQ - 1) % 4) + 1;
  var pressures = st[5].split(',').map(function(p){return '<span class="chip pressure">'+esc(p)+'</span>';}).join('');
  var theories = st[6].split(',').map(function(id){
    var t=null; for(var i=0;i<THEORIES.length;i++) if(THEORIES[i].id===id) t=THEORIES[i];
    return t? '<span class="chip theory-chip">'+esc(t.name)+'</span>' : '';
  }).join('');
  return (prevReport||'')
    + '<div class="stage-meta"><span class="stage-no">الربع '+q+' من 4</span>'
    + '<span class="chip">الموسم '+year+': '+esc(yearTheme(year))+'</span></div>'
    + '<h1>'+esc(st[1])+'</h1>'
    + '<p class="sub">'+esc(st[2])+'</p>'
    + '<div class="verdict">هدف الربع: <b>'+esc(GOAL_LABELS[st[3]](st[4]))+'</b><br>'
    + 'ضغوط متزامنة: '+pressures+'<br>نظريات هتعيشها: '+theories+'</div>'
    + focusGridHtml();
}
function openingModal(){
  showModal(
    '<div class="stage-meta"><span class="stage-no">اليوم 14 · 8:00 الصبح · البيت</span><span class="chip">الربع 1 من 4 · خريطة النار</span></div>'
    + '<h1>قهوة في البيت… وسيولة حمراء في الشركة</h1>'
    + '<p class="sub">شريك حياتك بيقول: «ما تتأخرش النهاردة، متفقين نتعشى سوا 7:30». '
    + 'وفي الشركة: كاش <b>'+fmtK(S.cash)+'</b> وسيولة ثابتة <b>'+Math.floor(liquidityDays())+' أيام</b> بس ('+fmt(S.cash)+' ÷ '+fmt(Math.round(dailyFixedCost()))+' ج.م التزامات ثابتة/يوم، قبل التحصيل)، معنويات 46، وموقع المدرسة عند 38% وخاماته 18%. '
    + 'طاقتك 78 وضغطك 35 وعائلتك 70 — وكلهم موارد هتصرف منها النهارده زي الكاش بالظبط.</p>'
    + '<div class="stage-meta"><span class="chip pressure">سيولة حمراء</span><span class="chip pressure">كريم النجم متوتر</span><span class="chip pressure">خامات موقع بتنقص</span><span class="chip">عشاء عائلي 7:30</span></div>'
    + '<div class="verdict">هتعيش اليوم ساعة بساعة: بيت ← شركة ← موقع عمل ← بيت. وجودك بنفسك هيكشف اللي التقارير بتخفيه، وكل قرار 3 خيارات بتكلفة ظاهرة — وبعضها هيزرع مشكلة لبكرة.</div>'
    + focusGridHtml()
  );
  pauseForModal();
  bindFocusButtons();
}
/* ============================ STAGE 5: GOVERNANCE ============================
   Quarters + strategic focus already drive the daily engine above; this
   layer adds the board itself. Filtered rules, deliberately small:
   - Board sessions are scheduled for days 90/180/270/360 and queued in
     dueBoardDays, so a day jump or an old save can never skip one.
   - A session is due once its day has been fully lived (morning of
     day 91 for the day-90 session; a jump to day 185 queues 90+180).
   - No magic money: neither quarter focus nor a board verdict creates
     cash. Focus only moves demand/cost/collection of money that already
     exists; the board moves trust by -7..+2 and nothing else.
   - Exactly 7 endings, with bankruptcy / no-confidence / burnout as
     separate terminal states, in that priority when they coincide. */
var BOARD_DAYS = [90,180,270,360];
var BOARD_VERDICTS = {
  commendation:{label:'إشادة واعتماد', trustDelta:2,
    summary:'أداء متوازن وحوكمة منضبطة. المجلس وسّع حريتك في الإدارة، من غير ما يضخ كاش مكافأة في الخزينة.'},
  probation:{label:'اعتماد بمتابعة لصيقة', trustDelta:0,
    summary:'تقدم مقبول، والمجلس هيتابع دورة التحويل النقدي والمواعيد عن قرب في الربع الجاي.'},
  warning:{label:'إنذار رسمي', trustDelta:-4,
    summary:'إنذار رسمي بسبب ضغط السيولة أو ملاحظات الحوكمة. الربع الجاي اختبار ثقة حقيقي.'},
  no_confidence:{label:'سحب ثقة وشيك', trustDelta:-7,
    summary:'المجلس على حافة سحب الثقة. أي إخفاق إضافي في السيولة أو الحوكمة يفتح باب الإقالة.'}
};
function createInitialQuarterPlan(){
  return {currentQuarter:1, focus:null, boardReviewsCompleted:0,
    lastReviewDay:0, nextBoardDay:90, dueBoardDays:[],
    lastScore:null, lastVerdict:null, history:[]};
}
function mapFocusId(id){
  var map={liquidity:'liquidity',growth:'growth',quality:'quality',people:'people',
    cash_harvest:'liquidity',site_velocity:'growth',quality_moat:'quality',people_scale:'people'};
  return map[id]||null;
}
function sanitizeQuarterPlan(st, restoreFocus){
  if(!st.quarterPlan || typeof st.quarterPlan!=='object') st.quarterPlan={};
  var qp=st.quarterPlan;
  qp.currentQuarter=clamp(Math.floor(typeof qp.currentQuarter==='number'&&isFinite(qp.currentQuarter)?qp.currentQuarter:1),1,4);
  if(!mapFocusId(st.focus) && restoreFocus) st.focus=mapFocusId(qp.focus);
  st.focus=mapFocusId(st.focus);
  qp.focus=st.focus;
  if(!Array.isArray(qp.history)) qp.history=[];
  qp.history=qp.history.filter(function(h){
    return h && isBoardDay(h.scheduledDay) && BOARD_VERDICTS[h.verdict];
  }).map(function(h){
    var absQ = Math.round(h.scheduledDay / 90);
    var sn = Math.ceil(absQ / 4);
    var qIn = ((absQ - 1) % 4) + 1;
    return {scheduledDay:h.scheduledDay, quarter:qIn, absoluteQuarter:absQ, seasonNumber:sn,
      score:clamp(Math.round(typeof h.score==='number'&&isFinite(h.score)?h.score:0),0,100),
      verdict:h.verdict,
      trustDelta:typeof h.trustDelta==='number'&&isFinite(h.trustDelta)?h.trustDelta:BOARD_VERDICTS[h.verdict].trustDelta,
      goalMet:!!h.goalMet};
  });
  var done={}, seen={};
  qp.history.forEach(function(h){ done[h.scheduledDay]=1; });
  /* Legacy plans recorded completion without a history array: sessions
     up to lastReviewDay are done and must never be re-queued. */
  if(!qp.history.length && isBoardDay(qp.lastReviewDay)){
    for(var ld=90; ld<=qp.lastReviewDay; ld+=90) done[ld]=1;
  }
  if(!Array.isArray(qp.dueBoardDays)) qp.dueBoardDays=[];
  qp.dueBoardDays=qp.dueBoardDays.filter(function(d){
    if(!isBoardDay(d) || done[d] || seen[d]) return false;
    seen[d]=1; return true;
  }).sort(function(a,b){return a-b;});
  qp.boardReviewsCompleted=Math.max(qp.history.length,
    Math.max(0, Math.floor(typeof qp.boardReviewsCompleted==='number'&&isFinite(qp.boardReviewsCompleted)?qp.boardReviewsCompleted:0)));
  qp.lastReviewDay=qp.history.length?qp.history[qp.history.length-1].scheduledDay
    :(isBoardDay(qp.lastReviewDay)?qp.lastReviewDay:0);
  if(qp.history.length){
    qp.lastScore=qp.history[qp.history.length-1].score;
    qp.lastVerdict=qp.history[qp.history.length-1].verdict;
  } else {
    qp.lastScore=(typeof qp.lastScore==='number'&&isFinite(qp.lastScore))?clamp(Math.round(qp.lastScore),0,100):null;
    qp.lastVerdict=BOARD_VERDICTS[qp.lastVerdict]?qp.lastVerdict:null;
  }
  if(!isBoardDay(qp.nextBoardDay) || done[qp.nextBoardDay] || qp.dueBoardDays.indexOf(qp.nextBoardDay)>=0){
    var startNext = Math.max(90, (qp.lastReviewDay || 0) + 90);
    while(done[startNext] || qp.dueBoardDays.indexOf(startNext)>=0) startNext += 90;
    qp.nextBoardDay = startNext;
  }
  return qp;
}
function ensureQuarterPlan(){
  if(!S) return null;
  return sanitizeQuarterPlan(S,false);
}
function syncBoardReviewQueue(){
  var qp=ensureQuarterPlan();
  if(!qp) return [];
  var completedDays=S.day-1; /* sessions fall due after their day is lived */
  var done={};
  qp.history.forEach(function(h){ done[h.scheduledDay]=1; });
  while(qp.nextBoardDay<=completedDays){
    if(!done[qp.nextBoardDay] && qp.dueBoardDays.indexOf(qp.nextBoardDay)<0)
      qp.dueBoardDays.push(qp.nextBoardDay);
    qp.nextBoardDay+=90;
  }
  qp.dueBoardDays.sort(function(a,b){return a-b;});
  return qp.dueBoardDays;
}
function isBoardReviewDue(){
  return !!S && syncBoardReviewQueue().length>0;
}
function boardStatusText(){
  var qp=ensureQuarterPlan();
  if(!qp) return '';
  var due=syncBoardReviewQueue();
  if(due.length) return 'جلسة مجلس مستحقة الآن: يوم '+due.join(' ويوم ')+' — مش هتتخطى حتى لو قفزت بالأيام.';
  var last=qp.lastVerdict?' آخر حكم: '+BOARD_VERDICTS[qp.lastVerdict].label+' ('+qp.lastScore+'/100) يوم '+qp.lastReviewDay+'.':'';
  return 'جلسة المجلس الجاية يوم '+qp.nextBoardDay+' (بعد '+Math.max(0,qp.nextBoardDay-S.day+1)+' يوم من النهارده).'+last;
}
/* Drains exactly one queued session and applies its effect exactly once.
   Returns null when nothing is due, so a repeat call can never re-apply
   trust or goal effects. Cash is never touched here. */
function evaluateBoardReview(){
  if(!S || S.over) return null;
  var qp=ensureQuarterPlan();
  syncBoardReviewQueue();
  var scheduledDay=qp.dueBoardDays.shift();
  if(scheduledDay===undefined) return null;
  var absQ=Math.round(scheduledDay/90);
  var seasonNum=Math.ceil(scheduledDay/360);
  var quarter=((absQ-1)%4)+1;
  var st=stageData(absQ);
  var g=goalProgress(absQ);
  var liq=liquiditySnapshot();
  var trustBefore=S.trust;
  var commingling=S.personal?S.personal.comminglingCount:0;
  var liqPts=liq.level==='healthy'?20:liq.level==='yellow'?13:liq.level==='red'?6:0;
  var parts=[
    {label:'السيولة', score:liqPts, max:20,
     note:liqLevelAr(liq.level)+' · سيولة ثابتة '+Math.floor(liquidityDays())+' يوم · متوقع 14 يوم '+fmtK(liq.projected14d)},
    {label:'هدف الربع', score:g.met?20:Math.min(19,Math.round(clamp(g.pct,0,100)/100*20)), max:20,
     note:g.label+' — '+(g.met?'اتحقق':'وصلت '+Math.round(g.pct)+'% منه')},
    {label:'جودة التنفيذ', score:Math.round(S.quality*.12), max:12, note:'جودة '+Math.round(S.quality)+'%'},
    {label:'السمعة ورضا العملاء', score:Math.round(S.rep*.13), max:13,
     note:'سمعة '+Math.round(S.rep)+'% · رضا '+Math.round(S.sat)+'%'},
    {label:'ثقة المجلس قبل الجلسة', score:Math.round(trustBefore*.10), max:10, note:'ثقة '+Math.round(trustBefore)+'% — المجلس ما بيكافئش نفسه على ثقته فيك'},
    {label:'النمو والحصة السوقية', score:Math.round(clamp((S.share-10)/6,0,5)), max:5,
     note:'حصة سوقية '+S.share.toFixed(1)+'% — الأمان من غير نمو ركود في عين المجلس'},
    {label:'فصل الذمة المالية', score:commingling===0?10:Math.max(0,10-4*commingling), max:10,
     note:commingling===0?'لا سحوبات مالك؛ ذمة مفصولة قدام المراجع والمجلس':'خلط ذمم ×'+commingling+' تحت مراجعة المراجع'},
    {label:'الأسرة والتوازن', score:Math.round(S.life.family*.10), max:10,
     note:'عائلة '+Math.round(S.life.family)+'% · طاقة '+Math.round(S.life.energy)+'% · ضغط '+Math.round(S.life.stress)+'%'}
  ];
  var score=clamp(parts.reduce(function(a,x){return a+x.score;},0),0,100);
  var verdict=score>=78?'commendation':score>=56?'probation':score>=36?'warning':'no_confidence';
  var trustDelta=BOARD_VERDICTS[verdict].trustDelta;
  S.trust=clamp(S.trust+trustDelta,0,100);
  if(g.met){ S.goalsMet++; S.seasonGoalsMet=(S.seasonGoalsMet||0)+1; }
  st[6].split(',').forEach(function(id){ unlockTheory(id,true); });
  qp.boardReviewsCompleted++;
  qp.lastReviewDay=scheduledDay;
  qp.lastScore=score;
  qp.lastVerdict=verdict;
  qp.currentQuarter=quarter;
  var outcome={scheduledDay:scheduledDay, quarter:quarter, absoluteQuarter:absQ, seasonNumber:seasonNum,
    score:score, verdict:verdict,
    verdictLabel:BOARD_VERDICTS[verdict].label, trustDelta:trustDelta,
    goalMet:g.met, goalLabel:g.label, goalPct:g.pct, parts:parts,
    summary:BOARD_VERDICTS[verdict].summary, liquidityLevel:liq.level,
    comminglingCount:commingling, stageTitle:st[1]};
  qp.history.push({scheduledDay:scheduledDay, quarter:quarter, absoluteQuarter:absQ, seasonNumber:seasonNum,
    score:score, verdict:verdict, trustDelta:trustDelta, goalMet:g.met});
  addLog('<b>جلسة مجلس يوم '+scheduledDay+' (الموسم '+seasonNum+' · الربع '+quarter+'):</b> تقييم <b>'+score+'/100</b> — '
    +outcome.verdictLabel+'. ثقة المجلس '+(trustDelta>=0?'+':'')+trustDelta
    +' (من '+Math.round(trustBefore)+'% لـ'+Math.round(S.trust)+'%). لا مكافأة نقدية؛ الكاش بييجي من التحصيل والتشغيل بس.',
    verdict==='commendation'||verdict==='probation'?'good':'bad');
  if(scheduledDay%360!==0){
    if(S.stage<absQ+1) beginStage(absQ+1);
    /* Timely session: the new quarter's pressures arrive together, as
       before. A catch-up session after a jump does not stack spawns. */
    if(S.day-scheduledDay<=7){
      spawnDecision(true); spawnDecision(true);
      if(S.diff.id==='ceo' || nextRand()<.5) spawnDecision(true);
    }
  }
  return outcome;
}
function openBoardReviewSession(){
  if(!S || S.over || modalOpen) return false;
  if(!isBoardReviewDue()) return false;
  var outcome=evaluateBoardReview();
  if(!outcome) return false;
  var qp=ensureQuarterPlan();
  var remaining=qp.dueBoardDays.slice();
  var isSeasonEnd=(outcome.scheduledDay%360===0);
  var term=terminalReason();
  var catchUp=S.day-outcome.scheduledDay>7;
  var partsHtml=outcome.parts.map(function(x){
    return '<div class="board-part"><span class="lab">'+esc(x.label)+'</span>'
      +'<span class="pts">'+x.score+' / '+x.max+'</span>'
      +'<span class="note">'+esc(x.note)+'</span>'
      +'<span class="bar"><i style="width:'+clamp(x.max?x.score/x.max*100:0,0,100)+'%"></i></span></div>';
  }).join('');
  var actionHtml;
  if(term){
    actionHtml='<button type="button" class="btn primary" id="boardFinish" style="width:100%">اعتمد الحكم واعرض النهاية</button>';
  } else if(isSeasonEnd){
    actionHtml='<button type="button" class="btn primary" id="boardFinish" style="width:100%">اعتمد الحكم واعرض ختام الموسم '+outcome.seasonNumber+'</button>';
  } else if(remaining.length){
    actionHtml='<div class="verdict">لسه في جلسة مجلس متراكمة مستحقة (يوم '+remaining[0]+'). هتتعقد دلوقتي بعد اعتماد دي، بترتيبها، من غير تكرار أي أثر.</div>'
      +'<button type="button" class="btn primary" id="boardNext" style="width:100%">اعتمد وافتح جلسة يوم '+remaining[0]+'</button>';
  } else {
    actionHtml=stageModalHtml(outcome.absoluteQuarter+1,
      '<div class="verdict">الربع اللي جاي يبدأ بتركيز استراتيجي واحد. التركيز بيحرّك طلب وتكلفة وتحصيل موجودين أصلًا، وما بيخلقش كاش من الهوا.</div>');
  }
  showModal(
    '<div class="stage-meta"><span class="stage-no">جلسة مجلس · يوم '+outcome.scheduledDay+'</span>'
    +'<span class="chip">الموسم '+outcome.seasonNumber+' · الربع '+outcome.quarter+' من 4 · '+esc(outcome.stageTitle)+'</span>'
    +(catchUp?'<span class="chip pressure">جلسة متراكمة اتعقدت بعد قفزة أيام</span>':'')
    +'<span class="chip">تقييم '+outcome.score+'/100</span></div>'
    +'<h2>مجلس الإدارة: '+esc(outcome.verdictLabel)+'</h2>'
    +'<p class="sub">'+esc(outcome.summary)+'</p>'
    +'<div class="report-grid">'
    +'<div><div class="lab">التقييم الكلي</div><div class="val">'+outcome.score+' / 100</div></div>'
    +'<div><div class="lab">أثر الجلسة</div><div class="val">ثقة مجلس '+(outcome.trustDelta>=0?'+':'')+outcome.trustDelta+'</div></div>'
    +'<div><div class="lab">هدف الربع</div><div class="val">'+(outcome.goalMet?'اتحقق':'ما اتحققش')+'</div></div>'
    +'<div><div class="lab">الكاش / السيولة</div><div class="val">'+fmtK(S.cash)+' · '+esc(liqLevelAr(outcome.liquidityLevel))+'</div></div>'
    +'</div>'
    +'<div class="board-parts">'+partsHtml+'</div>'
    +'<div class="verdict">المجلس ما بيوزعش مكافأة نقدية من الخزينة. الاعتماد بيتحول لثقة وحرية إدارة؛ أي كاش جديد لازم ييجي من تحصيل مستخلصات وتشغيل حقيقي.</div>'
    +actionHtml
  );
  if(typeof SFX!=='undefined') SFX.board();
  pauseForModal();
  renderAll();
  persistSave(true);
  var nextBtn=document.getElementById('boardNext');
  if(nextBtn) nextBtn.addEventListener('click',function(){
    hideModal();
    openBoardReviewSession();
  });
  var finishBtn=document.getElementById('boardFinish');
  if(finishBtn) finishBtn.addEventListener('click',function(){
    hideModal();
    if(term) endGame(term);
    else completeSeason(outcome.seasonNumber);
  });
  if(!term && !isSeasonEnd && !remaining.length) bindFocusButtons();
  return true;
}
/* Kept for the old call site: a finished quarter now means its board
   session is queued and opened, never judged twice or paid in cash. */
function stageTransition(finished){
  syncBoardReviewQueue();
  return openBoardReviewSession();
}

/* ---- Terminal states + the 7 endings ---- */
function isNoConfidenceTerminal(){
  if(!S) return false;
  var qp=S.quarterPlan;
  return S.trust<=10 || (!!qp && qp.lastVerdict==='no_confidence' && S.trust<=15);
}
function isBurnoutTerminal(){
  if(!S) return false;
  if(S.terminalReason==='burnout') return true;
  return (S.burnoutCount||0)>=3 && S.life && S.life.stress>=95 && S.life.energy<=10;
}
function terminalReason(){
  if(!S) return null;
  if(S.bankrupt || S.cash<-880000 || (S.cash<-520000 && (S.insolvencyDays||0)>=12)) return 'bankrupt';
  if(isNoConfidenceTerminal() || S.rep<=4) return S.rep<=4 && !isNoConfidenceTerminal() ? 'reputation' : 'fired';
  if(isBurnoutTerminal()) return 'burnout';
  return null;
}
function checkTerminalAfterAction(){
  if(!S || S.over || modalOpen) return false;
  var term=terminalReason();
  if(!term) return false;
  if(term==='bankrupt') S.bankrupt=true;
  endGame(term);
  return true;
}
function lifeScoreOf(){
  return Math.round((S.life.family+S.life.health+S.life.energy+(100-S.life.stress))/4);
}
function classifyEndingProfile(reason, explicitSeasonNum){
  var evalSeason = (explicitSeasonNum!=null && isFinite(explicitSeasonNum) && explicitSeasonNum>=1)
    ? Math.floor(explicitSeasonNum) : seasonNumber();
  var val=valuation(), lifeScore=lifeScoreOf();
  var commingling=S.personal?S.personal.comminglingCount:0;
  var familyNote=lifeScore<38?' بس دفعت التمن من صحتك وعائلتك؛ على الورق الشركة واقفة، وفي البيت انت غايب.'
    :lifeScore>=65?' وعملت ده من غير ما تخسر بيتك وصحتك.':'';
  var commingleNote=commingling>0?' وخلط الذمم ×'+commingling+' فضل علامة في ملف الحوكمة لآخر يوم.':'';
  if(reason==='bankrupt' || S.bankrupt || S.cash<-880000 || (S.cash<-520000 && (S.insolvencyDays||0)>=12))
    return {id:'bankruptcy_cash', title:'تعثر سيولة وإفلاس', tier:'bad',
      narrative:'توقفت دورة التشغيل تحت ضغط الالتزامات وفجوة التحصيل. الدرس الأقسى في إدارة الأعمال: الربح رأي، لكن الكاش حقيقة.'};
  if(reason==='fired' || reason==='reputation' || isNoConfidenceTerminal() || S.rep<=4)
    return {id:'no_confidence_ousted', title:'إقالة وسحب ثقة المجلس', tier:'bad',
      narrative:(reason==='reputation'||S.rep<=4)
        ?'السمعة انهارت والعملاء هربوا، فالمجلس سحب الثقة وأنهى تكليفك. السمعة بتتبني في سنين وتقع في أيام.'
        :'قرّر مجلس الإدارة إنهاء تكليفك بعد تآكل الثقة والحوكمة. الإدارة مش أرقام بس — دي علاقة ثقة مع المالكين.'};
  if(reason==='burnout' || isBurnoutTerminal())
    return {id:'burnout_collapse', title:'انهيار بالاحتراق الوظيفي', tier:'bad',
      narrative:'استنزفت طاقتك بالكامل تحت ضغط متواصل فاضطررت للتنحي صحيًا. الشركة ممكن تعيش، بس انت وقعت — والقيادة المستدامة مش رفاهية.'};
  /* Bot runs: the old bar (baseRev*12) was already passed on day 14, so
     every survivor was "legendary". The bar now sits above a merely
     good year; disciplined/maverick/survivor carry the rest. */
  var valBarMul = seasonEconomyProfile(evalSeason).valBarMul;
  var hasSeasonGoals = (evalSeason <= 1) ? ((S.seasonGoalsMet||0)>=3 || S.goalsMet>=3) : ((S.seasonGoalsMet||0)>=3);
  if(val>=S.sector.baseRev*21.0*valBarMul && S.rep>=72 && S.trust>=70 && S.morale>=68 && S.quality>=68
      && commingling===0 && lifeScore>=60 && hasSeasonGoals && S.debt<=S.sector.baseRev*.58)
    return {id:'legendary_ceo', title:'رئيس تنفيذي أسطوري', tier:'legendary',
      narrative:'جمعت بين قيمة شركة كبيرة وسمعة وثقة مجلس وفريق واقف وفصل ذمة كامل وتحقيق أهداف الأرباع.'+familyNote};
  /* Discipline + growth: low debt, clean separation, healthy trust/reputation, and real growth. */
  if(S.debt<=S.sector.baseRev*.58 && commingling===0 && S.cash>=0 && S.trust>=60
      && S.rep>=64 && val>=S.sector.baseRev*18*valBarMul && S.share>=15.5)
    return {id:'disciplined_builder', title:'معماري منضبط', tier:'good',
      narrative:'بنيت كيانًا مقاومًا للأزمات بديون محسوبة ونمو حقيقي في القيمة والحصة، وفصل ذمة نظيف. انضباط بيبني، مش أمان بيجمّد.'+familyNote};
  if((S.debt>S.sector.baseRev*.8 || S.share>=34) && (S.cash>0 || val>=S.sector.baseRev*8*valBarMul))
    return {id:'risk_maverick', title:'مغامر السوق', tier:'mixed',
      narrative:'راهنت على الفرص الثقيلة وخرجت بمكاسب رغم تقلبات الحوكمة. نفس الأسلوب في سوق تاني كان ممكن يقتلك.'+familyNote+commingleNote};
  var stagnationNote=(S.debt<=S.sector.baseRev*.45 && S.share<15)
    ?' حميت الشركة من الدين، لكن حصتها في السوق ما كبرتش معاك؛ الأمان وحده ما بيبنيش شركة.':'';
  return {id:'crisis_survivor', title:'ناجٍ من العواصف', tier:'mixed',
    narrative:'أنهيت الموسم '+evalSeason+' والشركة لسه واقفة وسط تحديات متلاحقة، مع دروس تشغيلية ومالية واضحة.'+stagnationNote+familyNote+commingleNote};
}

/* ============================ LOCAL SAVE ============================
   One envelope on this device: {version, currentScene, state}.
   Migration never rejects an older shape outright: missing or broken
   deep fields are sanitized to safe defaults, the quarter plan and
   personal wallet are rebuilt when absent, and currentScene is
   restored explicitly. A finished run clears its save. */
var SAVE_KEY='ten_years_ceo_save_v3';
var SAVE_BACKUP_KEY='ten_years_ceo_save_v3_backup';
var LEGACY_SAVE_KEY='ten_years_ceo_save_v2_1_s5';
var MUSE_2D_SAVE_KEYS=['ten_years_ceo_save','ten_years_ceo_save_backup'];
var SAVE_VERSION='3.0-s3';
var VALID_SCENES={city:1,home:1,company:1,office:1,site:1,site1:1,site2:1};
function cleanPlainText(val, maxLen){
  var s = typeof val === 'string' ? val.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim() : '';
  return maxLen && s.length > maxLen ? s.slice(0, maxLen) : s;
}
function currentSceneId(){
  return (S && S.life && VALID_SCENES[S.life.view]) ? S.life.view : 'city';
}
function sceneLabel(scene){
  return {city:'المدينة',home:'البيت',company:'مقر الشركة',office:'مقر الشركة',
    site:'موقع العمل',site1:'موقع العمل 1',site2:'موقع العمل 2'}[scene]||'المدينة';
}
function buildSaveEnvelope(){
  ensureQuarterPlan();
  syncBoardReviewQueue();
  var copy=JSON.parse(JSON.stringify(S,function(k,v){ return k==='tpl'?undefined:v; }));
  return {
    version:SAVE_VERSION, schemaVersion:3,
    currentScene:currentSceneId(), savedDay:S.day,
    seasonNumber:S.seasonNumber||seasonOfDay(S.day),
    quarterInSeason:quarterInSeasonOf(S.day),
    absoluteQuarter:absoluteQuarterOfDay(S.day),
    state:copy
  };
}
function persistSave(silent){
  if(!S || S.over) return false;
  try{
    var payload = JSON.stringify(buildSaveEnvelope());
    try{
      var prev = localStorage.getItem(SAVE_KEY);
      if(prev){ JSON.parse(prev); localStorage.setItem(SAVE_BACKUP_KEY, prev); }
      else { localStorage.setItem(SAVE_BACKUP_KEY, payload); }
    }catch(eBk){}
    localStorage.setItem(SAVE_KEY, payload);
    if(!silent) toast('اتحفظت المسيرة: الموسم '+seasonNumber()+' · يوم '+S.day+' · '+sceneLabel(currentSceneId())+'. الحفظ على الجهاز ده بس.');
    var startEl=document.getElementById('start');
    if(!startEl || startEl.style.display!=='none') renderContinueBar();
    return true;
  }catch(e){
    if(!silent) toast('الحفظ المحلي مش متاح في المتصفح ده دلوقتي.');
    return false;
  }
}
function clearSave(silent){
  try{
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(SAVE_BACKUP_KEY);
    localStorage.removeItem(LEGACY_SAVE_KEY);
    MUSE_2D_SAVE_KEYS.forEach(function(k){ localStorage.removeItem(k); });
  }catch(e){}
  if(!silent) toast('اتحذف الحفظ المحلي.');
  renderContinueBar();
}
function readSaveRaw(){
  var keys = [SAVE_KEY, SAVE_BACKUP_KEY, LEGACY_SAVE_KEY].concat(MUSE_2D_SAVE_KEYS);
  for(var i=0;i<keys.length;i++){
    try{
      var raw = localStorage.getItem(keys[i]);
      if(!raw) continue;
      var parsed = JSON.parse(raw);
      if(parsed && typeof parsed === 'object') return parsed;
    }catch(e){}
  }
  return null;
}
function saveNum(v,fallback,lo,hi){
  var n=(typeof v==='number'&&isFinite(v))?v:fallback;
  if(lo!=null) n=Math.max(lo,n);
  if(hi!=null) n=Math.min(hi,n);
  return n;
}
function sanitizeState(st){
  var sector=null,diff=null,i;
  for(i=0;i<SECTORS.length;i++) if(st.sector && SECTORS[i].id===st.sector.id) sector=SECTORS[i];
  st.sector=sector||SECTORS[0];
  for(i=0;i<DIFFS.length;i++) if(st.diff && DIFFS[i].id===st.diff.id) diff=DIFFS[i];
  st.diff=diff||DIFFS[1];
  if(!st.look || typeof st.look.jacket!=='string') st.look=LOOKS[0];
  st.name=cleanPlainText(st.name, 48)||'شركة المقاولات';
  st.heroName=cleanPlainText(st.heroName, 32)||'أنت';
  st.seed=(typeof st.seed==='number'&&isFinite(st.seed))?(st.seed>>>0):20261220;
  st.rngState=(typeof st.rngState==='number'&&isFinite(st.rngState))?(st.rngState|0):(st.seed|0);
  st.day=Math.max(1, Math.floor(saveNum(st.day,14,1)));
  st.cash=saveNum(st.cash,185000); st.debt=saveNum(st.debt,st.sector.debt,0);
  st.employees=Math.round(saveNum(st.employees,st.sector.employees,5,1000));
  st.morale=saveNum(st.morale,50,0,100); st.rep=saveNum(st.rep,55,0,100);
  st.quality=saveNum(st.quality,58,0,100); st.sat=saveNum(st.sat,60,0,100);
  st.share=saveNum(st.share,st.sector.share,1,60); st.trust=saveNum(st.trust,65,0,100);
  st.price=saveNum(st.price,1,.5,2); st.marketing=saveNum(st.marketing,1,0,3);
  st.training=saveNum(st.training,1,0,2); st.receivables=saveNum(st.receivables,0,0);
  st.competitor=saveNum(st.competitor,45,15,92); st.demandBoost=saveNum(st.demandBoost,0);
  st.materialsLevel=saveNum(st.materialsLevel,50,0,100);
  if(!st.qMacro || typeof st.qMacro!=='object'){
    st.qMacro={demand:1,cost:1,recv:1};
  } else {
    st.qMacro={
      demand:saveNum(st.qMacro.demand,1,0.80,1.18),
      cost:saveNum(st.qMacro.cost,1,0.84,1.22),
      recv:saveNum(st.qMacro.recv,1,0.78,1.28)
    };
  }
  ['monthRev','monthCost','monthProfit','yearRev','yearProfit','totalRev','totalProfit',
   'stageRev','stageProfit','stageStartShare','minCash'].forEach(function(k){ st[k]=saveNum(st[k],0); });
  ['decisionsMade','decisionsIgnored','goalsMet','collectCooldown','qualityCooldown','loanCooldown',
   'valveUses','burnoutDays','burnoutCount','materialsCooldown','lastSpawnDay','insolvencyDays'].forEach(function(k){
     st[k]=Math.max(0,Math.floor(saveNum(st[k],0))); });
  if(!st.onceUsed||typeof st.onceUsed!=='object'||Array.isArray(st.onceUsed)) st.onceUsed={};
  st.spawnEvery=Math.max(4,Math.floor(saveNum(st.spawnEvery,16)));
  st.schemaVersion=3;
  var awaitingSn = (typeof st.awaitingSeasonTransition==='number' && isFinite(st.awaitingSeasonTransition) && st.awaitingSeasonTransition>=1)
    ? Math.floor(st.awaitingSeasonTransition) : null;
  st.awaitingSeasonTransition = awaitingSn;
  st.seasonGoalsMet = Math.max(0, Math.floor(saveNum(st.seasonGoalsMet, 0)));
  st.seasonCompleted = Math.max(0, Math.floor(saveNum(st.seasonCompleted, 0)));
  var boundarySeason = (st.day > 1 && (st.day - 1) % 360 === 0) ? Math.floor((st.day - 1) / 360) : 0;
  var savedSeasonNum = (typeof st.seasonNumber==='number' && isFinite(st.seasonNumber) && st.seasonNumber>=1)
    ? Math.floor(st.seasonNumber) : 0;
  var awaitingBoundary = (!awaitingSn && boundarySeason > 0 && st.seasonCompleted < boundarySeason
    && (savedSeasonNum === 0 || savedSeasonNum <= boundarySeason));
  st.seasonNumber = awaitingSn || (awaitingBoundary ? boundarySeason : seasonOfDay(st.day));
  st.absoluteQuarter = absoluteQuarterOfDay(st.day);
  st.quarterInSeason = quarterInSeasonOf(st.day);
  st.stage = Math.max(1, Math.floor(saveNum(st.stage, st.absoluteQuarter, 1)));
  if(!Array.isArray(st.seasonHistory)) st.seasonHistory=[];
  st.seasonHistory=st.seasonHistory.filter(function(h){
    return h && typeof h==='object' && typeof h.seasonNumber==='number' && isFinite(h.seasonNumber) && h.seasonNumber>=1;
  }).map(function(h){
    return {
      seasonNumber:Math.floor(h.seasonNumber),
      day:Math.max(1,Math.floor(saveNum(h.day,360,1))),
      endingId:cleanPlainText(h.endingId,40)||'completed',
      endingTitle:cleanPlainText(h.endingTitle,80)||'',
      cash:Math.round(saveNum(h.cash,0)),
      debt:Math.round(saveNum(h.debt,0,0)),
      valuation:Math.round(saveNum(h.valuation,0)),
      lifeScore:Math.round(saveNum(h.lifeScore,50,0,100)),
      goalsMet:Math.max(0,Math.floor(saveNum(h.goalsMet,0)))
    };
  });
  if(!Array.isArray(st.entities)) st.entities=[];
  st.entities=st.entities.filter(function(e){
    return e && typeof e==='object' && typeof e.id==='string' && typeof e.name==='string';
  }).map(function(e){
    return {
      id:cleanPlainText(e.id,40)||'entity',
      name:cleanPlainText(e.name,60)||st.name,
      sectorId:cleanPlainText(e.sectorId,32)||st.sector.id,
      role:cleanPlainText(e.role,24)||'subsidiary',
      ownershipPct:saveNum(e.ownershipPct,100,0,100),
      acquiredSeason:Math.max(1,Math.floor(saveNum(e.acquiredSeason,1,1))),
      acquiredDay:Math.max(1,Math.floor(saveNum(e.acquiredDay,1,1))),
      active:e.active!==false,
      bookValue:Math.round(saveNum(e.bookValue,0)),
      debt:Math.round(saveNum(e.debt,0,0)),
      status:cleanPlainText(e.status,24)||'operating'
    };
  });
  if(!st.entities.length){
    st.entities=[{
      id:'primary', name:st.name, sectorId:st.sector.id, role:'parent',
      ownershipPct:100, acquiredSeason:1, acquiredDay:1, active:true,
      bookValue:Math.round(st.cash), debt:Math.round(st.debt), status:'operating'
    }];
  }
  if(!st.ma || typeof st.ma!=='object'){
    st.ma={unlocked:false, pipeline:[], completedDeals:[], synergyBonus:0, integrationDebt:0};
  } else {
    st.ma.unlocked=!!st.ma.unlocked;
    if(!Array.isArray(st.ma.pipeline)) st.ma.pipeline=[];
    if(!Array.isArray(st.ma.completedDeals)) st.ma.completedDeals=[];
    st.ma.synergyBonus=saveNum(st.ma.synergyBonus,0);
    st.ma.integrationDebt=saveNum(st.ma.integrationDebt,0,0);
  }
  if(!st.ceoProfile || typeof st.ceoProfile!=='object'){
    st.ceoProfile={id:'engineer', name:st.heroName};
  } else {
    var safePid = (typeof personaOf === 'function') ? personaOf(cleanPlainText(st.ceoProfile.id,32)).id : 'engineer';
    st.ceoProfile={id:safePid, name:cleanPlainText(st.ceoProfile.name,32)||st.heroName};
  }
  if(!st.personaEventsSeen || typeof st.personaEventsSeen!=='object' || Array.isArray(st.personaEventsSeen)){
    st.personaEventsSeen={};
  }
  if(!st.curriculum || typeof st.curriculum!=='object' || Array.isArray(st.curriculum)){
    st.curriculum={seenTheories:{}, masteredTheories:{}, objectivesDone:{}, seenMasteryIds:{}};
  }
  ['seenTheories','masteredTheories','objectivesDone','seenMasteryIds'].forEach(function(k){
    if(!st.curriculum[k] || typeof st.curriculum[k]!=='object' || Array.isArray(st.curriculum[k])) st.curriculum[k]={};
  });
  if(!st.blueLine || typeof st.blueLine!=='object'){
    st.blueLine={seenIds:{}, stage:0, flags:{}, departedChars:{}, replacements:{}, arcLog:[], pendingConfrontation:null};
  }
  if(!Array.isArray(st.promises)) st.promises=[];
  if(!st.familyMemory || typeof st.familyMemory!=='object'){
    st.familyMemory={kept:0, broken:0, history:[], seenLifeIds:{}, pendingConfrontation:null};
  }
  if(st.personal && !Array.isArray(st.personal.ownerInjections)) st.personal.ownerInjections=[];
  st.over=!!st.over; st.warnedCash=!!st.warnedCash; st.warnedBankruptcy=!!st.warnedBankruptcy; st.everNegative=!!st.everNegative;
  st.bankrupt=!!st.bankrupt;
  st.terminalReason=['bankrupt','fired','reputation','burnout'].indexOf(st.terminalReason)>=0?st.terminalReason:null;
  st.endingId=typeof st.endingId==='string'?st.endingId:null;
  st.exitPath=typeof st.exitPath==='string'?st.exitPath:null;
  st.suppressEodModal=!!st.suppressEodModal;
  if(!st.subcontractor||typeof st.subcontractor!=='object') st.subcontractor={reliability:62,dependency:35};
  st.subcontractor.reliability=saveNum(st.subcontractor.reliability,62,0,100);
  st.subcontractor.dependency=saveNum(st.subcontractor.dependency,35,0,100);
  if(!st.theories||typeof st.theories!=='object') st.theories={};
  if(!st.style||typeof st.style!=='object') st.style={};
  ['price','quality','people','cash','ethics','growth'].forEach(function(k){ st.style[k]=Math.max(0,saveNum(st.style[k],0)); });
  if(!st.axes||typeof st.axes!=='object') st.axes={};
  st.axes.risk=saveNum(st.axes.risk,saveNum(st.axes.riskAppetite,0),-100,100);
  st.axes.people=saveNum(st.axes.people,0,-100,100);
  st.axes.ethics=saveNum(st.axes.ethics,20,-100,100);
  st.axes.delegation=saveNum(st.axes.delegation,0,-100,100);
  if(!st.chars||typeof st.chars!=='object') st.chars={};
  CHAR_DEFS.forEach(function(def){
    var c=st.chars[def.id];
    if(!c||typeof c!=='object') c=st.chars[def.id]={name:def.name,score:def.start,warned:false};
    c.name=typeof c.name==='string'&&c.name?c.name:def.name;
    c.score=saveNum(c.score,def.start,0,100); c.warned=!!c.warned;
  });
  if(!Array.isArray(st.history)) st.history=[];
  st.history=st.history.filter(function(h){return h&&typeof h==='object';}).slice(-120).map(function(h){
    return {cash:saveNum(h.cash,0),rev:saveNum(h.rev,0),debt:saveNum(h.debt,0),profit:saveNum(h.profit,0)};
  });
  if(!Array.isArray(st.log)) st.log=[];
  st.log=st.log.filter(function(l){return l&&typeof l.html==='string';}).slice(0,60).map(function(l){
    return {html:l.html,cls:typeof l.cls==='string'?l.cls:'',when:typeof l.when==='string'?l.when:''};
  });
  if(!Array.isArray(st.projects)) st.projects=[];
  st.projects=st.projects.filter(function(p){return p&&typeof p==='object';}).map(function(p,idx){
    return {id:Math.floor(saveNum(p.id,idx+1,1)),name:typeof p.name==='string'&&p.name?p.name:'مشروع جارٍ',
      value:saveNum(p.value,300000,0),progress:saveNum(p.progress,0,0,100),
      daysTotal:Math.max(1,Math.floor(saveNum(p.daysTotal,240))),
      daysLeft:Math.floor(saveNum(p.daysLeft,120)),
      health:saveNum(p.health,70,0,100),
      lastMilestone:clamp(Math.floor(saveNum(p.lastMilestone,0)/25)*25,0,75)};
  });
  function cleanDecision(d){
    if(!d||typeof d!=='object'||!Array.isArray(d.opts)||!d.opts.length) return null;
    d.opts=d.opts.filter(function(o){return o&&typeof o.t==='string';});
    if(!d.opts.length) return null;
    d.id=Math.floor(saveNum(d.id,1,1));
    d.dept=typeof d.dept==='string'?d.dept:'ops';
    d.title=typeof d.title==='string'?d.title:'قرار مستني ردك';
    d.body=typeof d.body==='string'?d.body:'';
    d.from=typeof d.from==='string'?d.from:'';
    d.place=PLACES[d.place]?d.place:'company';
    d.deadline=Math.floor(saveNum(d.deadline,st.day+7));
    d.warnUntil=Math.floor(saveNum(d.warnUntil,st.day));
    d.snoozed=Math.max(0,Math.floor(saveNum(d.snoozed,0)));
    d.maxSnooze=Math.max(0,Math.floor(saveNum(d.maxSnooze,2)));
    d.basePriority=saveNum(d.basePriority,50);
    d.category=typeof d.category==='string'?d.category:'ops';
    d.tpl=null;
    return d;
  }
  ['inbox','telegraphs'].forEach(function(k){
    if(!Array.isArray(st[k])) st[k]=[];
    st[k]=st[k].map(cleanDecision).filter(function(d){return !!d;});
  });
  if(!Array.isArray(st.snoozed)) st.snoozed=[];
  st.snoozed=st.snoozed.filter(function(x){return x&&cleanDecision(x.d);}).map(function(x){
    return {d:x.d,returnDay:Math.floor(saveNum(x.returnDay,st.day+1))};
  });
  if(!Array.isArray(st.delayed)) st.delayed=[];
  st.delayed=st.delayed.filter(function(e){return e&&typeof e==='object';}).map(function(e){
    return {dueDay:Math.floor(saveNum(e.dueDay!=null?e.dueDay:e.day,st.day+1)),
      delta:(e.delta&&typeof e.delta==='object')?e.delta:((e.fx&&typeof e.fx==='object')?e.fx:{}),
      chance:(typeof e.chance==='number'&&isFinite(e.chance))?clamp(e.chance,0,1):null,
      fallbackDelta:(e.fallbackDelta&&typeof e.fallbackDelta==='object')?e.fallbackDelta:null,
      condition:(e.condition&&typeof e.condition==='object')?e.condition:(Array.isArray(e.successConditions)&&e.successConditions.length?e.successConditions:null),
      fallbackMsg:typeof e.fallbackMsg==='string'?e.fallbackMsg:(typeof e.fallbackText==='string'?e.fallbackText:null),
      msg:typeof e.msg==='string'?e.msg:'أثر مؤجل استحق.',
      originDecisionId:e.originDecisionId!=null?e.originDecisionId:'restored',
      originTitle:typeof e.originTitle==='string'?e.originTitle:'قرار سابق',
      originChoice:typeof e.originChoice==='string'?e.originChoice:'اختيار سابق',
      originDay:Math.floor(saveNum(e.originDay,st.day))};
  });
  if(!Array.isArray(st.recentCats)) st.recentCats=[];
  if(!Array.isArray(st.recentTpls)) st.recentTpls=[];
  /* personal wallet: rebuilt when an old save predates it */
  if(!st.personal||typeof st.personal!=='object') st.personal={};
  var P=st.personal;
  P.personalCash=saveNum(P.personalCash,95000); P.personalSavings=saveNum(P.personalSavings,0,0);
  P.monthlySalary=saveNum(P.monthlySalary,32000,0);
  P.monthlyFamilyExpenses=saveNum(P.monthlyFamilyExpenses,22000,0);
  P.personalDebt=saveNum(P.personalDebt,0,0);
  P.comminglingCount=Math.max(0,Math.floor(saveNum(P.comminglingCount,0)));
  P.drawings=saveNum(P.drawings,0,0);
  P.lastDrawingDay=Math.floor(saveNum(P.lastDrawingDay,-999));
  P.separationMonths=Math.max(0,Math.floor(saveNum(P.separationMonths,0)));
  P.lastDividendDay=Math.floor(saveNum(P.lastDividendDay,-999));
  if(!P.assets||typeof P.assets!=='object') P.assets={};
  P.assets.carTier=clamp(Math.floor(saveNum(P.assets.carTier,0)),0,3);
  P.assets.homeTier=clamp(Math.floor(saveNum(P.assets.homeTier,1)),1,3);
  if(!P.loans||typeof P.loans!=='object') P.loans={};
  P.loans.car=Math.max(0,Math.floor(saveNum(P.loans.car,0)));
  P.loans.house=Math.max(0,Math.floor(saveNum(P.loans.house,0)));
  if(!Array.isArray(P.obligations)) P.obligations=[];
  P.obligations=P.obligations.filter(function(o){
    return o&&typeof o.dueDay==='number'&&typeof o.amount==='number';
  }).map(function(o){ return {dueDay:Math.floor(o.dueDay),amount:o.amount}; });
  /* lived day */
  if(!st.life||typeof st.life!=='object') st.life={};
  var L=st.life;
  L.energy=saveNum(L.energy,78,0,100); L.family=saveNum(L.family,70,0,100);
  L.stress=saveNum(L.stress,35,0,100); L.health=saveNum(L.health,84,0,100);
  L.phase=['morning','work','weekend','evening','night'].indexOf(L.phase)>=0?L.phase:'morning';
  L.location=PLACES[L.location]?L.location:'home';
  L.sector=(typeof COMPANY_SECTORS!=='undefined' && COMPANY_SECTORS.some(function(x){return x.id===L.sector;}))?L.sector:'ceo';
  L.view=VALID_SCENES[L.view]?L.view:'home';
  L.hour=saveNum(L.hour,8,0,23); L.study=saveNum(L.study,0,0);
  L.daysLived=Math.max(0,Math.floor(saveNum(L.daysLived,st.day)));
  L.visitedSiteDay=Math.floor(saveNum(L.visitedSiteDay,-99));
  L.visitedCompanyDay=Math.floor(saveNum(L.visitedCompanyDay,-99));
  ['coffeeToday','dinnerToday','sleptToday','inspectedSiteToday','workedOvertimeToday','weekendWorkBoost'].forEach(function(k){ L[k]=!!L[k]; });
  L.sleeping=false;
  if(!Array.isArray(L.todayChoices)) L.todayChoices=[];
  if(!Array.isArray(L.recentStories)) L.recentStories=[];
  if(!L.dayStart||typeof L.dayStart!=='object') L.dayStart=null;
  L.lastAction=typeof L.lastAction==='string'?L.lastAction:'';
  L.storyKey=typeof L.storyKey==='string'?L.storyKey:'';
  L.storyId=typeof L.storyId==='string'?L.storyId:'';
  L.storyOrder=(Array.isArray(L.storyOrder)&&L.storyOrder.length===3
    && L.storyOrder.every(function(v){return v===0||v===1||v===2;})
    && L.storyOrder[0]!==L.storyOrder[1]&&L.storyOrder[1]!==L.storyOrder[2]&&L.storyOrder[0]!==L.storyOrder[2])
    ? L.storyOrder.slice() : null;
  if(!L.actionsDoneToday||typeof L.actionsDoneToday!=='object'||Array.isArray(L.actionsDoneToday)) L.actionsDoneToday={};
  L.actionOrder=(Array.isArray(L.actionOrder)&&L.actionOrder.length===LIFE_ACTIONS.work.length
    && L.actionOrder.every(function(v){return typeof v==='number'&&v>=0&&v<LIFE_ACTIONS.work.length;})
    && L.actionOrder.filter(function(v,i){return L.actionOrder.indexOf(v)===i;}).length===LIFE_ACTIONS.work.length)
    ? L.actionOrder.slice() : null;
  if(st.scenario){
    var step=st.scenario.step;
    if(st.day!==14 || typeof step!=='number' || step<0 || step>=SCENARIO_STEPS.length
        || !st.scenario.flags || typeof st.scenario.flags!=='object'
        || !st.scenario.start || typeof st.scenario.start!=='object') st.scenario=null;
    else if(!(Array.isArray(st.scenario.order)&&st.scenario.order.length===3
        && st.scenario.order.every(function(v){return v===0||v===1||v===2;})
        && st.scenario.order[0]!==st.scenario.order[1]&&st.scenario.order[1]!==st.scenario.order[2]&&st.scenario.order[0]!==st.scenario.order[2]))
      st.scenario.order=null;
  }
  st.lastTick=(st.lastTick&&typeof st.lastTick==='object')?st.lastTick:null;
  sanitizeQuarterPlan(st,true);
  return st;
}
function migrateSaveEnvelope(raw){
  if(!raw||typeof raw!=='object') return null;
  var state=raw.state||raw.S||(typeof raw.day==='number'?raw:null);
  if(!state||typeof state!=='object'||typeof state.day!=='number'||!isFinite(state.day)) return null;
  /* Neon-style envelopes kept these beside the state, not inside it. */
  if(raw.personalFinance&&!state.personal) state.personal=raw.personalFinance;
  if(raw.quarterPlan&&!state.quarterPlan) state.quarterPlan=raw.quarterPlan;
  /* In the Neon envelope the quarter plan is the governance source. */
  if(raw.quarterPlan&&mapFocusId(raw.quarterPlan.focus)) state.focus=mapFocusId(raw.quarterPlan.focus);
  if(raw.cycle&&typeof raw.cycle==='object'){
    if(!state.life) state.life={};
    if(typeof raw.cycle.phase==='string'&&!state.life.phase) state.life.phase=raw.cycle.phase;
    if(typeof raw.cycle.hour==='number'&&state.life.hour==null) state.life.hour=raw.cycle.hour;
  }
  /* Muse 2D save contract unification (ceoCharId, seasons[], mergers{}) */
  if(typeof state.ceoCharId==='string' && (!state.ceoProfile || !state.ceoProfile.id)){
    state.ceoProfile={id:cleanPlainText(state.ceoCharId,32), name:cleanPlainText(state.heroName,32)||'أنت'};
  }
  if(Array.isArray(state.seasons) && (!Array.isArray(state.seasonHistory) || !state.seasonHistory.length)){
    state.seasonHistory=state.seasons.map(function(sn,idx){
      return (sn && typeof sn==='object') ? {
        seasonNumber: typeof sn.seasonNumber==='number' ? sn.seasonNumber : (idx+1),
        day: typeof sn.day==='number' ? sn.day : (idx+1)*360,
        endingId: cleanPlainText(sn.endingId || sn.ending || 'completed', 40),
        endingTitle: cleanPlainText(sn.endingTitle || sn.title || '', 80),
        cash: saveNum(sn.cash, 0), debt: saveNum(sn.debt, 0, 0),
        valuation: saveNum(sn.valuation, 0), lifeScore: saveNum(sn.lifeScore, 50, 0, 100),
        goalsMet: saveNum(sn.goalsMet, 0, 0)
      } : null;
    }).filter(Boolean);
  }
  if(state.mergers && typeof state.mergers==='object' && (!state.ma || typeof state.ma!=='object')){
    state.ma={
      unlocked:true,
      pipeline:Array.isArray(state.mergers.targets)?state.mergers.targets:[],
      completedDeals:Array.isArray(state.mergers.history)?state.mergers.history:[],
      synergyBonus:0, integrationDebt:0
    };
  }
  sanitizeState(state);
  var scene=VALID_SCENES[raw.currentScene]?raw.currentScene
    :(state.life&&VALID_SCENES[state.life.view]?state.life.view:'city');
  state.life.view=scene;
  return {version:SAVE_VERSION,schemaVersion:3,currentScene:scene,savedDay:state.day,state:state,
    migratedFrom:typeof raw.version==='string'?raw.version:'legacy'};
}
function renderContinueBar(){
  var bar=document.getElementById('continueBar');
  if(!bar) return;
  var env=migrateSaveEnvelope(readSaveRaw());
  if(!env||env.state.over){ bar.className='continue-bar'; bar.innerHTML=''; return; }
  var st=env.state, qp=st.quarterPlan;
  bar.className='continue-bar show';
  var perLabel = (typeof personaOf==='function' && st.ceoProfile) ? personaOf(st.ceoProfile.id).name : 'المهندس المؤسس';
  bar.innerHTML='<div class="txt"><b>عندك مسيرة محفوظة على الجهاز ده</b>'
    +'<span>الموسم '+st.seasonNumber+' · '+esc(perLabel)+' · يوم '+dayInSeasonOf(st.day)+' (إجمالي '+st.day+') · الربع '+st.quarterInSeason
    +' · '+esc(sceneLabel(env.currentScene))+' · كاش الشركة '+fmtK(st.cash)
    +' · جلسات مجلس خلصت '+qp.boardReviewsCompleted
    +(qp.dueBoardDays.length?' · جلسة مستحقة يوم '+qp.dueBoardDays[0]:'')
    +'. الحفظ محلي ومش بيتنقل لجهاز تاني.</span></div>'
    +'<button type="button" class="btn primary" id="continueBtn">أكمل المسيرة</button>'
    +'<button type="button" class="btn danger" id="deleteSaveBtn">احذف الحفظ</button>';
  document.getElementById('continueBtn').addEventListener('click',restoreSave);
  document.getElementById('deleteSaveBtn').addEventListener('click',function(){ confirmClearSave(); });
}
function confirmClearSave(){
  showModal('<h2>حذف الحفظ المحلي؟</h2>'
    +'<p class="sub">المسيرة المحفوظة على الجهاز ده هتتمسح ومش هتعرف ترجع لها. اللعبة الحالية المفتوحة مش هتتأثر لحد ما تحفظ من جديد.</p>'
    +'<div class="focus-grid">'
    +'<button type="button" class="focus-btn" id="clearSaveYes"><b>احذف الحفظ</b><span>مسح نهائي من الجهاز ده</span></button>'
    +'<button type="button" class="focus-btn" id="clearSaveNo"><b>خليه زي ما هو</b><span>ارجع من غير حذف</span></button>'
    +'</div>');
  pauseForModal();
  document.getElementById('clearSaveYes').addEventListener('click',function(){
    hideModal();
    if(modalPausedSpeed!=null){ setSpeed(modalPausedSpeed); modalPausedSpeed=null; }
    clearSave(false);
  });
  document.getElementById('clearSaveNo').addEventListener('click',function(){
    hideModal();
    if(modalPausedSpeed!=null){ setSpeed(modalPausedSpeed); modalPausedSpeed=null; }
  });
}
function restoreSave(){
  var env=migrateSaveEnvelope(readSaveRaw());
  if(!env||env.state.over){ toast('مفيش مسيرة محفوظة صالحة على الجهاز ده.'); renderContinueBar(); return false; }
  S=env.state;
  selectedSector=S.sector; selectedDiff=S.diff;
  uid=1;
  S.projects.concat(S.inbox,S.telegraphs).forEach(function(x){ if(x.id>=uid) uid=x.id+1; });
  S.snoozed.forEach(function(x){ if(x.d&&x.d.id>=uid) uid=x.d.id+1; });
  document.getElementById('start').style.display='none';
  document.getElementById('game').style.display='flex';
  document.getElementById('coName').textContent=S.name;
  document.getElementById('coSub').textContent=S.sector.role+' · الموسم '+seasonNumber()+' (12 شهرًا)';
  document.getElementById('workTitle').textContent=S.sector.workLabel;
  document.getElementById('workHint').textContent=S.sector.workHint;
  buildLevers(); renderTheories();
  initWorld();
  SceneRouter.current=null;
  SceneRouter.enter(env.currentScene);
  S.life.view=env.currentScene;
  setAvatarTarget(S.life.location,true);
  if(typeof setOfficeCeoSector==='function') setOfficeCeoSector(S.life.sector||'ceo', true);
  roadmapRenderedKey=''; lastLifePhase=''; lastTravelKey='';
  worldInfoHtml='<b>رجعنا لمسيرتك المحفوظة.</b> الموسم '+seasonNumber()+' · يوم '+S.day+' في '+esc(sceneLabel(env.currentScene))
    +'، وكاش الشركة '+fmtK(S.cash)+'. '+esc(boardStatusText());
  renderAll();
  setSpeed(1); // resumed saves auto-flow at 1×; modal gates pause automatically
  window.scrollTo(0,0);
  persistSave(true); /* writes the migrated envelope back */
  var term=terminalReason();
  if(term){ endGame(term); return true; }
  if(S.awaitingSeasonTransition){
    completeSeason(S.awaitingSeasonTransition);
    return true;
  }
  if(S.day > (S.seasonNumber||1)*360){
    if(!openBoardReviewSession()) completeSeason(S.seasonNumber||1);
    return true;
  }
  openBoardReviewSession();
  toast('رجعنا للموسم '+seasonNumber()+' · يوم '+S.day+' · '+sceneLabel(env.currentScene));
  return true;
}

/* ============================ BLUE LINE RUNTIME: TRIGGERS, PROMISES, DEPARTED STAFF & CAPITAL ============================ */
function ensureBlueLineState(){
  if(!S) return null;
  if(!S.blueLine || typeof S.blueLine !== 'object'){
    S.blueLine = { seenIds:{}, stage:0, flags:{}, departedChars:{}, replacements:{}, arcLog:[], pendingConfrontation:null };
  }
  if(!Array.isArray(S.promises)) S.promises = [];
  if(!S.familyMemory || typeof S.familyMemory !== 'object'){
    S.familyMemory = { kept:0, broken:0, history:[], seenLifeIds:{}, pendingConfrontation:null };
  }
  if(S.personal && !Array.isArray(S.personal.ownerInjections)) S.personal.ownerInjections = [];
  return S.blueLine;
}

/* Strict personal vs company money separation: shareholder injection NEVER alters revenue or profit! */
function recordOwnerCapitalInjection(amount, reason){
  if(!S) return false;
  ensureBlueLineState();
  var amt = Math.max(0, Math.round(Number(amount) || 0));
  if(!amt || !S.personal || S.personal.personalCash < amt) return false;
  S.personal.personalCash -= amt;
  S.cash += amt;
  var entry = {
    id: 'INJ-' + S.day + '-' + (S.personal.ownerInjections.length + 1),
    day: S.day, amount: amt, type: 'shareholder_loan_separate',
    reason: String(reason || 'ضخ سيولة شخصي موثق')
  };
  S.personal.ownerInjections.push(entry);
  addLog('<b>ضخ مال شخصي موثق (منفصل عن الإيرادات):</b> '+fmtK(amt)+' — '+esc(entry.reason)+'. لم يُسجّل كإيراد أو كاش تشغيلي.','');
  return entry;
}

function activeCharacterName(charId){
  if(!S) return charId;
  ensureBlueLineState();
  var dep = S.blueLine.departedChars && S.blueLine.departedChars[charId];
  if(dep){
    var repId = dep.replacementId || 'star_alt';
    var repDef = (typeof BLUE_LINE_CHARACTERS !== 'undefined' && BLUE_LINE_CHARACTERS[repId]);
    return repDef ? repDef.name : 'المهندس البديل';
  }
  if(S.chars && S.chars[charId] && S.chars[charId].name) return S.chars[charId].name;
  var def = (typeof BLUE_LINE_CHARACTERS !== 'undefined' && BLUE_LINE_CHARACTERS[charId]);
  return def ? def.name : charId;
}

function departCharacter(charId, reason){
  if(!S || !charId) return false;
  ensureBlueLineState();
  if(S.blueLine.departedChars[charId]) return false;
  var repId = (typeof BLUE_LINE_CHARACTERS !== 'undefined' && BLUE_LINE_CHARACTERS[charId] && BLUE_LINE_CHARACTERS[charId].replacementId) || 'star_alt';
  S.blueLine.departedChars[charId] = {
    day: S.day,
    reason: String(reason || 'مغادرة بعد كسر وعود متكرر'),
    replacementId: repId
  };
  /* Replacement starts fresh with ZERO inherited knowledge or history */
  S.blueLine.replacements[repId] = { hiredDay: S.day, replaces: charId, inheritedKnowledge: false, history: [], score: 50 };
  if(S.chars && S.chars[charId]){
    S.chars[charId].departed = true;
    S.chars[charId].name = activeCharacterName(charId);
    S.chars[charId].score = 50;
  }
  addLog('<b>مغادرة موظف:</b> غادر '+esc(charId)+' ('+esc(reason||'تراكم الخلاف')+'). وصل بديل جديد بدون وراثة تاريخه أو معرفته.','bad');
  return true;
}

function recordPromise(opts){
  if(!S || !opts) return null;
  ensureBlueLineState();
  var domain = opts.domain === 'family' ? 'family' : 'company';
  var status = opts.statusHint === 'kept' ? 'kept' : 'open';
  var p = {
    id: 'PRM-' + (S.promises.length + 1) + '-' + S.day,
    domain: domain,
    charId: opts.charId || (domain === 'family' ? 'family' : 'cfo'),
    text: String(opts.text || 'التزام متفق عليه'),
    createdDay: S.day,
    dueDay: S.day + Math.max(1, Number(opts.dueInDays) || 10),
    status: status,
    relationDelta: 0
  };
  S.promises.push(p);
  if(status === 'kept' && domain === 'family'){
    S.familyMemory.kept++;
    S.familyMemory.history.push({ id: p.id, day: S.day, status: 'kept', text: p.text });
  }
  return p;
}

function resolvePromiseStatus(promiseId, kept){
  if(!S) return false;
  ensureBlueLineState();
  var p = null;
  for(var i=0;i<S.promises.length;i++) if(S.promises[i].id === promiseId) { p = S.promises[i]; break; }
  if(!p || p.status !== 'open') return false;
  p.status = kept ? 'kept' : 'broken';
  if(p.domain === 'family'){
    if(kept){
      S.familyMemory.kept++;
      p.relationDelta = 2;
      S.life.family = clamp(S.life.family + 2, 0, 100);
    } else {
      S.familyMemory.broken++;
      p.relationDelta = S.familyMemory.broken >= 2 ? -5 : -2;
      S.life.family = clamp(S.life.family + p.relationDelta, 0, 100);
      S.familyMemory.pendingConfrontation = {
        promiseId: p.id, text: p.text, day: S.day,
        scene: 'البيت: «إنت مش بس اتأخرت — الوعد ('+p.text+') اتكسر للمرة '+S.familyMemory.broken+'.»'
      };
    }
    S.familyMemory.history.push({ id: p.id, day: S.day, status: p.status, text: p.text });
  } else {
    if(S.chars && S.chars[p.charId]){
      p.relationDelta = kept ? 3 : -5;
      S.chars[p.charId].score = clamp(S.chars[p.charId].score + p.relationDelta, 0, 100);
    }
    if(!kept){
      S.blueLine.pendingConfrontation = {
        promiseId: p.id, charId: p.charId, text: p.text, day: S.day,
        scene: activeCharacterName(p.charId)+': «الوعد المكتوب ('+p.text+') عدّى ميعاده من غير تنفيذ.»'
      };
      if(p.charId === 'star'){
        var starBroken = S.promises.filter(function(x){ return x.charId === 'star' && x.status === 'broken'; }).length;
        if(starBroken >= 2) departCharacter('star', 'تكرار كسر وعود الاحتفاظ');
      }
    }
  }
  return true;
}

function resolveDuePromises(){
  if(!S) return;
  ensureBlueLineState();
  S.promises.forEach(function(p){
    if(p.status === 'open' && S.day >= p.dueDay){
      resolvePromiseStatus(p.id, false);
    }
  });
}

function blueLineTriggerMatches(ev){
  if(!S || !ev || !ev.trigger) return false;
  var tr = ev.trigger;
  var q = quarterInSeason();
  if(tr.quarter && tr.quarter !== q) return false;
  if(tr.minBlueLineStage != null && (S.blueLine.stage || 0) < tr.minBlueLineStage) return false;
  if(tr.cashPressure && S.cash >= payroll() * 1.35) return false;
  if(tr.lowMorale && S.morale >= 65) return false;
  if(tr.materialsLow && S.materialsLevel >= 55) return false;
  if(tr.duePromise){
    var hasDue = (S.promises || []).some(function(p){ return p.status === 'open' || p.status === 'broken'; });
    if(!hasDue) return false;
  }
  return true;
}

function pickBlueLineEvent(){
  if(!S || typeof BLUE_LINE_BANK === 'undefined' || !BLUE_LINE_BANK.adminEvents) return null;
  ensureBlueLineState();
  var q = quarterInSeason();
  var queuedIds = {};
  (S.inbox || []).concat(S.telegraphs || []).forEach(function(d){
    if(d && d.blueLineId) queuedIds[d.blueLineId] = true;
  });
  var seenCourses = {};
  BLUE_LINE_BANK.adminEvents.forEach(function(ev){
    if(S.blueLine.seenIds[ev.id] || queuedIds[ev.id]) seenCourses[ev.course] = true;
  });
  var unseenQ = BLUE_LINE_BANK.adminEvents.filter(function(ev){
    return ev.quarter === q && !S.blueLine.seenIds[ev.id] && !queuedIds[ev.id];
  });
  if(!unseenQ.length) return null;
  var matched = unseenQ.filter(blueLineTriggerMatches);
  var pool = matched.length ? matched : unseenQ;
  /* 1) Priority for Blue Line arc progression events inside current quarter */
  var arcCandidates = pool.filter(function(ev){ return ev.blueLineStage === q; });
  if(arcCandidates.length) return arcCandidates[0];
  /* 2) Priority for MBA courses not yet seen in Season 1 */
  var newCoursePool = pool.filter(function(ev){ return !seenCourses[ev.course]; });
  if(newCoursePool.length) return pick(newCoursePool);
  return pick(pool);
}

function pickBlueLineLifeMoment(){
  if(!S || typeof BLUE_LINE_BANK === 'undefined' || !BLUE_LINE_BANK.lifeEvents) return null;
  ensureBlueLineState();
  var q = quarterInSeason();
  var unseen = BLUE_LINE_BANK.lifeEvents.filter(function(ev){
    return ev.quarter === q && !S.familyMemory.seenLifeIds[ev.id];
  });
  if(!unseen.length) return null;
  var matched = unseen.filter(blueLineTriggerMatches);
  return (matched.length ? matched[0] : unseen[0]);
}

window.ensureBlueLineState = ensureBlueLineState;
window.recordOwnerCapitalInjection = recordOwnerCapitalInjection;
window.activeCharacterName = activeCharacterName;
window.departCharacter = departCharacter;
window.recordPromise = recordPromise;
window.resolvePromiseStatus = resolvePromiseStatus;
window.resolveDuePromises = resolveDuePromises;
window.pickBlueLineEvent = pickBlueLineEvent;
window.pickBlueLineLifeMoment = pickBlueLineLifeMoment;
window.ensureCurriculumState = ensureCurriculumState;
window.recordCurriculumProgress = recordCurriculumProgress;
window.pickMasteryEvent = pickMasteryEvent;


