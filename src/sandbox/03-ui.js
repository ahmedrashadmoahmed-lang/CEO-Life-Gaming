/* ============================ CEO EMPIRE (R1) — MOBILE-FIRST UI CONTROLLER ============================
   Zero-scroll 100dvh shell, native <dialog closedby="any"> + Safari fallback, 3 native range sliders
   with RTL fill sync, Weekly Causal Report with clickable MBA theory chips, Ledger & 40-Theory Drawer.
======================================================================================================== */

(function () {
  var toastTimer = null;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3200);
  }

  /* ---------- Mandatory Modern Web Guidance Light-Dismiss Fallback for Safari ---------- */
  function wireLightDismissFallback(dlg) {
    if (!dlg || ('closedBy' in HTMLDialogElement.prototype)) return;
    dlg.addEventListener('click', function (event) {
      if (event.target !== dlg) return;
      var rect = dlg.getBoundingClientRect();
      var inside = rect.top <= event.clientY && event.clientY <= rect.top + rect.height &&
                   rect.left <= event.clientX && event.clientX <= rect.left + rect.width;
      if (!inside && dlg.getAttribute('closedby') !== 'none') dlg.close();
    });
  }

  function openDialog(id) {
    var dlg = document.getElementById(id);
    if (!dlg) return;
    if (!dlg.open) {
      if (typeof dlg.showModal === 'function') {
        try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); }
      } else {
        dlg.setAttribute('open', '');
      }
    }
    MAP3D.throttled = true;
  }

  function closeDialog(id) {
    var dlg = document.getElementById(id);
    if (!dlg) return;
    if (dlg.open) {
      try { dlg.close(); } catch (e) { dlg.removeAttribute('open'); }
    }
    syncThrottleFlag();
  }

  function closeAllDialogs() {
    var dlgs = document.querySelectorAll('dialog');
    for (var i = 0; i < dlgs.length; i++) {
      if (dlgs[i].open && dlgs[i].id !== 'quarterEndDialog') {
        try { dlgs[i].close(); } catch (e) { dlgs[i].removeAttribute('open'); }
      }
    }
    syncThrottleFlag();
  }

  function syncThrottleFlag() {
    var anyOpen = false;
    var dlgs = document.querySelectorAll('dialog');
    for (var i = 0; i < dlgs.length; i++) if (dlgs[i].open) anyOpen = true;
    MAP3D.throttled = anyOpen;
    if (!anyOpen) setCameraMode('OVERVIEW');
  }

  /* ---------- HUD, Pins & Command Bar Rendering ---------- */
  function renderHud() {
    if (!S) return;
    document.getElementById('hudWeekVal').textContent = 'أ' + Math.min(S.week, S.maxWeeks) + '/' + S.maxWeeks;
    document.getElementById('hudAgeVal').textContent = S.age + 'س';
    document.getElementById('hudApVal').textContent = S.ap.current + '/' + S.ap.max;
    document.getElementById('hudEnergyVal').textContent = S.energy + '%';
    document.getElementById('hudCompanyVal').textContent = fmtMoney(S.companyCash);
    document.getElementById('hudPersonalVal').textContent = fmtMoney(S.personalCash);

    var chip = document.getElementById('mapStatusChip');
    if (chip) {
      var act = activeSites();
      var ps = priorityInspectSite();
      if (S.gameOver) {
        chip.textContent = S.outcome === 'bankruptcy' ? 'تعثر مالي — راجع الملخص' : 'انتهى الربع الأول بنجاح';
      } else if (ps && ps.unbilledScope > 0) {
        chip.textContent = 'تنبيه: ' + fmtMoney(ps.unbilledScope) + ' أعمال شفوية غير موثقة بالموقع';
      } else if (ps && !ps.materialsBought) {
        chip.textContent = '«' + ps.name + '» بانتظار شراء الخامات';
      } else if (S.energy < 30) {
        chip.textContent = 'طاقتك منخفضة (' + S.energy + '%) — توجه للشقة للراحة';
      } else if (activeCampaignBonus() > 0) {
        chip.textContent = 'حملة التسويق نشطة: قبول العملاء +18% · مشاريع: ' + act.length + '/' + S.capacity;
      } else {
        chip.textContent = 'مشاريع نشطة: ' + act.length + '/' + S.capacity + ' · سمعة ' + S.reputation + '% · مدير: ' + (S.staff.managerHired ? 'مُعيّن' : 'لا');
      }
    }
  }

  function renderMapPins() {
    var wrap = document.getElementById('mapPins');
    if (!wrap) return;
    wrap.innerHTML = SANDBOX_NODES.map(function (nd) {
      return '<button type="button" class="map-pin" data-node-id="' + esc(nd.id) + '" title="' + esc(nd.name) + '">' +
        '<span class="pin-dot" style="background:' + esc(nd.color) + '"></span>' +
        '<span>' + esc(nd.shortLabel) + '</span>' +
        '<span class="pin-pip" hidden></span>' +
        '</button>';
    }).join('');
    var btns = wrap.querySelectorAll('.map-pin');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () {
        openNodeSheet(this.getAttribute('data-node-id'));
      });
    }
  }

  function renderCommandBar() {
    var bar = document.getElementById('commandBar');
    if (!bar) return;
    var doorsHtml = SANDBOX_DOORS.map(function (d) {
      return '<button type="button" class="door-btn" data-door-id="' + esc(d.id) + '" aria-label="' + esc(d.label) + '">' +
        '<span class="d-ico" aria-hidden="true">' + d.icon + '</span>' +
        '<span class="d-lbl">' + esc(d.label) + '</span>' +
        '</button>';
    }).join('');
    bar.innerHTML = doorsHtml +
      '<button type="button" id="endTurnBtn" class="end-turn-btn" aria-label="إنهاء الأسبوع">▶ إنهاء الأسبوع</button>';

    var dbtns = bar.querySelectorAll('.door-btn');
    for (var i = 0; i < dbtns.length; i++) {
      dbtns[i].addEventListener('click', function () {
        openDoorSheet(this.getAttribute('data-door-id'));
      });
    }
    document.getElementById('endTurnBtn').addEventListener('click', handleEndTurn);
  }

  /* ---------- Action Sheets (Node or Door) ---------- */
  function buildActionCardHtml(actionId) {
    var a = getActionDef(actionId);
    if (!a) return '';
    if (actionId === 'buy_materials') {
      var canCash = canPerformAction('buy_materials', { mode: 'cash' });
      var canCred = canPerformAction('buy_materials', { mode: 'credit' });
      var ms = unboughtMaterialSite();
      var costTxt = ms ? fmtMoney(ms.materialsNeeded) : '0';
      return '<div class="action-card">' +
        '<div class="action-card-top"><span class="action-title">' + a.icon + ' ' + esc(a.name) + '</span><span class="action-cost">' + a.ap + ' AP</span></div>' +
        '<span class="action-desc">' + (ms ? ('الموقع: ' + esc(ms.name) + ' — نقدًا ' + costTxt + ' أو آجل +6%') : esc(canCred.reason)) + '</span>' +
        '<div class="action-row-btns">' +
        '<button type="button" class="btn small primary" data-run-action="buy_materials" data-mode="cash"' + (canCash.ok ? '' : ' disabled') + '>دفع نقدي (' + costTxt + ')</button>' +
        '<button type="button" class="btn small" data-run-action="buy_materials" data-mode="credit"' + (canCred.ok ? '' : ' disabled') + '>آجل 3 أسابيع (+6%)</button>' +
        '</div></div>';
    }
    if (actionId === 'second_hq') {
      var canL = canPerformAction('second_hq', { mode: 'lease' });
      var canB = canPerformAction('second_hq', { mode: 'buy' });
      var statusTxt = S.secondHq.status !== 'available'
        ? (S.secondHq.status === 'owned' ? 'مملوك بالفعل — السعة مشروعان.' : 'مؤجر بالفعل — السعة مشروعان.')
        : esc(a.desc);
      return '<div class="action-card">' +
        '<div class="action-card-top"><span class="action-title">' + a.icon + ' ' + esc(a.name) + '</span><span class="action-cost">' + a.ap + ' AP</span></div>' +
        '<span class="action-desc">' + statusTxt + '</span>' +
        '<div class="action-row-btns">' +
        '<button type="button" class="btn small" data-run-action="second_hq" data-mode="lease"' + (canL.ok ? '' : ' disabled') + '>استئجار (20K)</button>' +
        '<button type="button" class="btn small primary" data-run-action="second_hq" data-mode="buy"' + (canB.ok ? '' : ' disabled') + '>شراء (75K)</button>' +
        '</div></div>';
    }
    if (actionId === 'owner_loan') {
      var canIn = canPerformAction('owner_loan', { direction: 'inject', amount: 10000 });
      var canOut = canPerformAction('owner_loan', { direction: 'repay', amount: 10000 });
      return '<div class="action-card">' +
        '<div class="action-card-top"><span class="action-title">' + a.icon + ' ' + esc(a.name) + '</span><span class="action-cost">' + a.ap + ' AP · رصيد القرض ' + fmtMoney(S.ownerLoanBalance) + '</span></div>' +
        '<span class="action-desc">تحويل موثق بين الحساب الشخصي وحساب الشركة داخل دفتر الذمم.</span>' +
        '<div class="action-row-btns">' +
        '<button type="button" class="btn small primary" data-run-action="owner_loan" data-dir="inject" data-amt="10000"' + (canIn.ok ? '' : ' disabled') + '>ضخ للشركة (10K)</button>' +
        '<button type="button" class="btn small" data-run-action="owner_loan" data-dir="repay" data-amt="10000"' + (canOut.ok ? '' : ' disabled') + '>سحب موثق (10K)</button>' +
        '</div></div>';
    }
    var chk = canPerformAction(actionId);
    return '<button type="button" class="action-card" data-run-action="' + esc(actionId) + '"' + (chk.ok ? '' : ' disabled') + '>' +
      '<span class="action-card-top"><span class="action-title">' + a.icon + ' ' + esc(a.name) + '</span><span class="action-cost">' + a.ap + ' AP · ' + esc(a.costLabel) + '</span></span>' +
      '<span class="action-desc">' + esc(chk.ok ? a.desc : chk.reason) + '</span>' +
      '</button>';
  }

  function wireActionListHandlers(container) {
    var els = container.querySelectorAll('[data-run-action]');
    for (var i = 0; i < els.length; i++) {
      els[i].addEventListener('click', function () {
        var id = this.getAttribute('data-run-action');
        if (id === 'negotiate_deal') {
          closeDialog('actionDialog');
          openNegotiationDialog();
          return;
        }
        var payload = {};
        if (this.getAttribute('data-mode')) payload.mode = this.getAttribute('data-mode');
        if (this.getAttribute('data-dir')) payload.direction = this.getAttribute('data-dir');
        if (this.getAttribute('data-amt')) payload.amount = Number(this.getAttribute('data-amt'));
        executeActionAndRefresh(id, payload);
      });
    }
  }

  function openNodeSheet(nodeId) {
    var nd = getNodeDef(nodeId);
    moveCeoToNode(nodeId);
    setCameraMode('NODE_ZOOM', nodeId);
    document.getElementById('actionDialogKicker').textContent = 'عقدة المدينة · ' + nd.shortLabel;
    document.getElementById('actionDialogTitle').textContent = nd.name;
    document.getElementById('actionDialogDesc').textContent = nd.desc;
    var list = document.getElementById('actionDialogList');
    list.innerHTML = nd.actionIds.map(buildActionCardHtml).join('');
    wireActionListHandlers(list);
    openDialog('actionDialog');
  }

  function openDoorSheet(doorId) {
    var door = null;
    for (var i = 0; i < SANDBOX_DOORS.length; i++) if (SANDBOX_DOORS[i].id === doorId) door = SANDBOX_DOORS[i];
    if (!door) return;
    if (door.actionIds.length === 1 && door.actionIds[0] === 'negotiate_deal') {
      openNegotiationDialog();
      return;
    }
    var leadAction = getActionDef(door.actionIds[0]);
    if (leadAction) {
      moveCeoToNode(leadAction.nodeId);
      setCameraMode('NODE_ZOOM', leadAction.nodeId);
    }
    document.getElementById('actionDialogKicker').textContent = 'باب القيادة · ' + door.label;
    document.getElementById('actionDialogTitle').textContent = door.icon + ' ' + door.label;
    document.getElementById('actionDialogDesc').textContent = 'نقاط الحركة المتبقية: ' + S.ap.current + '/' + S.ap.max + ' AP · اختر خطوتك القادمة.';
    var list = document.getElementById('actionDialogList');
    list.innerHTML = door.actionIds.map(buildActionCardHtml).join('');
    wireActionListHandlers(list);
    openDialog('actionDialog');
  }

  function executeActionAndRefresh(actionId, payload) {
    var def = getActionDef(actionId);
    var res = performAction(actionId, payload);
    if (!res.ok) {
      showToast(res.msg);
      return res;
    }
    saveSandboxState();
    closeDialog('actionDialog');
    if (def) {
      moveCeoToNode(def.nodeId);
      setCameraMode('FOLLOW', def.nodeId);
    }
    renderHud();
    showToast(res.msg);
    return res;
  }

  /* ---------- Interactive 3-Slider Negotiation Dialog ---------- */
  function syncSliderVisual(input) {
    if (!input) return;
    input.style.setProperty('--attr-min', input.min || '0');
    input.style.setProperty('--attr-max', input.max || '100');
    input.style.setProperty('--control-value', input.value);
  }

  function updateNegotiationPreview() {
    var pEl = document.getElementById('negPrice');
    var dEl = document.getElementById('negDeposit');
    var cEl = document.getElementById('negCollect');
    syncSliderVisual(pEl);
    syncSliderVisual(dEl);
    syncSliderVisual(cEl);

    var terms = {
      price: Number(pEl.value),
      depositPct: Number(dEl.value),
      collectWeeks: Number(cEl.value)
    };
    pEl.setAttribute('aria-valuetext', Math.round(terms.price / 1000) + ' ألف جنيه');
    dEl.setAttribute('aria-valuetext', terms.depositPct + ' بالمئة');
    cEl.setAttribute('aria-valuetext', terms.collectWeeks + ' أسابيع');

    document.getElementById('negPriceOut').textContent = fmtMoney(terms.price) + ' ج';
    document.getElementById('negDepositOut').textContent = terms.depositPct + '%';
    document.getElementById('negCollectOut').textContent = terms.collectWeeks + ' أسابيع';

    var ev = evaluateNegotiation(S, terms);
    document.getElementById('negProbVal').textContent = ev.acceptProb + '%';
    document.getElementById('negDepAmtVal').textContent = fmtMoney(ev.depositAmount);
    document.getElementById('negMarginVal').textContent = ev.estimatedNetMargin + '%';
    document.getElementById('negRiskNote').textContent = ev.riskNote;
  }

  function openNegotiationDialog() {
    var chk = canPerformAction('negotiate_deal');
    if (!chk.ok) { showToast(chk.reason); return; }
    moveCeoToNode('client');
    setCameraMode('NEGOTIATION', 'client');
    updateNegotiationPreview();
    openDialog('negotiateDialog');
  }

  /* ---------- End Turn & Weekly Causal Report (<= 3 lines + MBA chips) ---------- */
  function handleEndTurn() {
    var res = endTurn();
    if (!res.ok) return;
    saveSandboxState();
    renderHud();

    document.getElementById('reportKicker').textContent = 'تقرير نهاية الأسبوع · عمر ' + S.age + 'س';
    document.getElementById('reportTitle').textContent = 'حصيلة الأسبوع ' + res.weekEnded;
    var linesEl = document.getElementById('reportLines');
    linesEl.innerHTML = res.report.slice(0, 3).map(function (item) {
      var th = getTheoryObj(item.theoryId);
      return '<div class="report-item ' + esc(item.severity) + '">' +
        '<p><strong>' + esc(item.causeTag) + ':</strong> ' + esc(item.text) + '</p>' +
        '<button type="button" class="theory-chip" data-open-theory="' + esc(item.theoryId) + '">📘 ' + esc(th.name) + '</button>' +
        '</div>';
    }).join('');
    var chips = linesEl.querySelectorAll('[data-open-theory]');
    for (var i = 0; i < chips.length; i++) {
      chips[i].addEventListener('click', function () {
        openTheoryModal(this.getAttribute('data-open-theory'));
      });
    }
    document.getElementById('reportStats').innerHTML =
      '<div class="stat-box"><span>كاش الشركة</span><strong>' + fmtMoney(S.companyCash) + '</strong></div>' +
      '<div class="stat-box"><span>الشخصي</span><strong>' + fmtMoney(S.personalCash) + '</strong></div>' +
      '<div class="stat-box"><span>صافي القيمة</span><strong>' + fmtMoney(computeNetEquity()) + '</strong></div>';

    var nextBtn = document.getElementById('reportNextBtn');
    nextBtn.textContent = res.gameOver ? 'عرض ملخص الجولة' : 'متابعة للأسبوع ' + S.week;
    openDialog('reportDialog');
  }

  /* ---------- Rich 4-Part Theory Card Modal ---------- */
  function openTheoryModal(theoryId) {
    var th = getTheoryObj(theoryId);
    var rich = getRichCard(theoryId);
    document.getElementById('theorySubj').textContent = th.subj + ' · ' + th.en;
    document.getElementById('theoryTitle').textContent = th.name;
    document.getElementById('theoryDesc').textContent = th.desc;
    var grid = document.getElementById('theoryRichGrid');
    if (rich) {
      grid.innerHTML =
        '<div><h3>الدليل الواقعي</h3><p>' + esc(rich.evidence) + '</p></div>' +
        '<div><h3>حدود النظرية</h3><p>' + esc(rich.limits) + '</p></div>' +
        '<div><h3>سوء الاستخدام الشائع</h3><p>' + esc(rich.misuse) + '</p></div>' +
        '<div><h3>في سوق المقاولات</h3><p>' + esc(rich.localLink) + '</p></div>';
    } else {
      grid.innerHTML = '<div><h3>في سوق المقاولات</h3><p>' + esc(th.desc) + '</p></div>';
    }
    openDialog('theoryDialog');
  }

  /* ---------- Ledger & 40-Theory Drawer ---------- */
  function renderDrawerContent() {
    var lp = document.getElementById('panelLedger');
    var rows = (S.ledger || []).map(function (entry) {
      var acct = entry.account === 'personal' ? 'شخصي' : 'شركة';
      var cls = entry.amount >= 0 ? 'lg-pos' : 'lg-neg';
      var sign = entry.amount >= 0 ? '+' : '';
      return '<div class="ledger-row">' +
        '<div><span class="lg-note">' + esc(entry.note) + '</span>' +
        '<span class="lg-meta">أسبوع ' + entry.week + ' · ' + acct + '</span></div>' +
        '<strong class="' + cls + '">' + sign + fmtMoney(entry.amount) + '</strong></div>';
    }).join('');
    lp.innerHTML =
      '<div class="theory-summary"><span>🏢 شركة: <b>' + fmtMoney(S.companyCash) + '</b></span>' +
      '<span>👤 شخصي: <b>' + fmtMoney(S.personalCash) + '</b></span>' +
      '<span>قرض: <b>' + fmtMoney(S.ownerLoanBalance) + '</b></span></div>' +
      rows;

    var tp = document.getElementById('panelTheories');
    var sum = curriculumSummary();
    var list = (typeof ACTIVE_THEORIES_40 !== 'undefined') ? ACTIVE_THEORIES_40 : [];
    var cards = list.map(function (id) {
      var t = getTheoryObj(id);
      var seen = S.curriculum && S.curriculum.seenTheories && S.curriculum.seenTheories[id];
      var mast = S.curriculum && S.curriculum.masteredTheories && S.curriculum.masteredTheories[id];
      var pill = mast ? 'مُتقَنة ★' : (seen ? 'مُختبَرة' : 'جاهزة للاستكشاف');
      return '<button type="button" class="theory-card-btn' + (seen ? ' seen' : '') + '" data-drawer-theory="' + esc(id) + '">' +
        '<span class="tc-top"><span>' + esc(t.subj) + '</span><span>' + pill + '</span></span>' +
        '<span class="tc-name">' + esc(t.name) + '</span>' +
        '<span class="tc-desc">' + esc(t.desc) + '</span></button>';
    }).join('');
    tp.innerHTML =
      '<div class="theory-summary"><span>النظريات: <b>' + sum.seen + '/' + sum.total + '</b></span>' +
      '<span>مُتقَنة: <b>' + sum.mastered + '</b></span>' +
      '<span>أهداف MBA: <b>' + sum.objDone + '/' + sum.objTotal + '</b></span></div>' +
      cards;
    var tBtns = tp.querySelectorAll('[data-drawer-theory]');
    for (var i = 0; i < tBtns.length; i++) {
      tBtns[i].addEventListener('click', function () {
        openTheoryModal(this.getAttribute('data-drawer-theory'));
      });
    }
  }

  function openDrawer() {
    renderDrawerContent();
    openDialog('drawerDialog');
  }

  function showQuarterEnd() {
    var rankLabels = {
      legendary: 'قائد إمبراطورية استثنائي ★',
      thriving: 'نمو متوازن ومزدهر',
      stable: 'شركة مستقرة قابلة للتوسع',
      survived: 'نجوت لكن بهامش حرج',
      failed: 'تعثر مالي — ابدأ بخطة أذكى'
    };
    document.getElementById('qeKicker').textContent = S.outcome === 'bankruptcy' ? 'نهاية مبكرة' : 'اكتمل الربع الأول (12 أسبوعًا)';
    document.getElementById('qeTitle').textContent = rankLabels[S.rank] || 'ملخص الجولة';
    document.getElementById('qeSummary').textContent = S.outcome === 'bankruptcy'
      ? 'نفدت السيولة أو تضررت السمعة بشدة نتيجة إهمال الخامات أو التفتيش أو الفصل المالي.'
      : 'أتممت الربع الأول بصافي قيمة ' + fmtFullMoney(S.finalEquity) + ' ومشاريع منجزة ' + S.stats.sitesCompleted + '.';
    document.getElementById('qeMetrics').innerHTML =
      '<div class="stat-box"><span>صافي القيمة</span><strong>' + fmtMoney(S.finalEquity) + '</strong></div>' +
      '<div class="stat-box"><span>مشاريع منجزة</span><strong>' + S.stats.sitesCompleted + '</strong></div>' +
      '<div class="stat-box"><span>السمعة</span><strong>' + S.reputation + '%</strong></div>';
    openDialog('quarterEndDialog');
  }

  /* ---------- Start / Resume Flow ---------- */
  function enterGame(state) {
    S = state;
    document.getElementById('startScreen').hidden = true;
    document.getElementById('game').hidden = false;
    renderMapPins();
    renderCommandBar();
    renderHud();
    initCityMap(document.getElementById('world'), openNodeSheet);
    if (MAP3D.ready) resizeCityMap();
    if (S.gameOver) showQuarterEnd();
  }

  function wireEvents() {
    var dlgs = document.querySelectorAll('dialog');
    for (var i = 0; i < dlgs.length; i++) {
      wireLightDismissFallback(dlgs[i]);
      dlgs[i].addEventListener('close', syncThrottleFlag);
    }
    var closeBtns = document.querySelectorAll('[data-close-dlg]');
    for (var cb = 0; cb < closeBtns.length; cb++) {
      closeBtns[cb].addEventListener('click', function () {
        closeDialog(this.getAttribute('data-close-dlg'));
      });
    }

    document.getElementById('startNewBtn').addEventListener('click', function () {
      var st = newSandboxGame();
      saveSandboxState();
      enterGame(st);
    });
    document.getElementById('resumeBtn').addEventListener('click', function () {
      var saved = loadSandboxState();
      enterGame(saved || newSandboxGame());
    });
    document.getElementById('qeRestartBtn').addEventListener('click', function () {
      closeDialog('quarterEndDialog');
      clearSandboxSave();
      var st = newSandboxGame();
      saveSandboxState();
      enterGame(st);
    });

    document.getElementById('openDrawerBtn').addEventListener('click', openDrawer);
    document.getElementById('camZoomIn').addEventListener('click', function () { adjustCameraZoom(0.22); });
    document.getElementById('camZoomOut').addEventListener('click', function () { adjustCameraZoom(-0.22); });
    document.getElementById('camReset').addEventListener('click', resetCameraView);

    ['negPrice', 'negDeposit', 'negCollect'].forEach(function (id) {
      document.getElementById(id).addEventListener('input', updateNegotiationPreview);
    });
    document.getElementById('negSubmitBtn').addEventListener('click', function () {
      var payload = {
        price: Number(document.getElementById('negPrice').value),
        depositPct: Number(document.getElementById('negDeposit').value),
        collectWeeks: Number(document.getElementById('negCollect').value)
      };
      closeDialog('negotiateDialog');
      executeActionAndRefresh('negotiate_deal', payload);
    });

    document.getElementById('reportNextBtn').addEventListener('click', function () {
      closeDialog('reportDialog');
      if (S.gameOver) showQuarterEnd();
    });

    document.getElementById('tabLedgerBtn').addEventListener('click', function () {
      this.classList.add('active'); this.setAttribute('aria-selected', 'true');
      var t2 = document.getElementById('tabTheoriesBtn');
      t2.classList.remove('active'); t2.setAttribute('aria-selected', 'false');
      document.getElementById('panelLedger').hidden = false;
      document.getElementById('panelTheories').hidden = true;
    });
    document.getElementById('tabTheoriesBtn').addEventListener('click', function () {
      this.classList.add('active'); this.setAttribute('aria-selected', 'true');
      var t1 = document.getElementById('tabLedgerBtn');
      t1.classList.remove('active'); t1.setAttribute('aria-selected', 'false');
      document.getElementById('panelTheories').hidden = false;
      document.getElementById('panelLedger').hidden = true;
    });

    // Safe Capacitor Android back-button handler if available
    if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
      try {
        window.Capacitor.Plugins.App.addListener('backButton', function () {
          closeAllDialogs();
        });
      } catch (e) {}
    }

    if (hasSavedSandbox()) {
      document.getElementById('resumeBtn').hidden = false;
    }
  }

  /* Public deterministic inspection handle for E2E & bots */
  window.__sandbox = {
    getState: function () { return S; },
    newGame: function (seed) { var st = newSandboxGame(seed); saveSandboxState(); enterGame(st); return st; },
    performAction: function (id, payload) { return executeActionAndRefresh(id, payload); },
    endTurn: function () { handleEndTurn(); return S; },
    openNode: openNodeSheet,
    openDoor: openDoorSheet,
    openNegotiate: openNegotiationDialog,
    openDrawer: openDrawer,
    openTheory: openTheoryModal,
    closeAll: closeAllDialogs,
    visualRngCheck: runVisualRngSmokeCheck,
    nodesCount: function () { return SANDBOX_NODES.length; },
    actionsCount: function () { return SANDBOX_ACTIONS.length; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wireEvents);
  } else {
    wireEvents();
  }
})();
