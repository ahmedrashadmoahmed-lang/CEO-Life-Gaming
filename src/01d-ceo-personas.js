/* ============================ 6 CEO PERSONA PROFILES & EVENTS ============================
   Canonical IDs match docs/BLUE_LINE_CHARACTER_MAP.md & Muse 2D:
   heir, connector, engineer, accountant, gambler, street.
   ZERO RNG calls. ZERO laundry/hotel/furnishings terms.
============================================================================================= */

var CEO_PERSONA_PROFILES = {
  engineer: {
    id: 'engineer',
    name: 'المهندس المؤسس',
    shortName: 'المهندس',
    tagline: 'جودة تنفيذ وانضباط مواقع',
    advantage: 'جودة أعلى وتنفيذ مواقع أسرع وهالك أقل.',
    disadvantage: 'مبيعات وتفاوض أبطأ وإرهاق ميداني أعلى.',
    personalResource: 'كفاءة فنية ورصيد ثقة الموقع',
    separationRule: 'يفصل الذمة، لكنه يبالغ في الإنفاق على الجودة.',
    voiceMotto: 'سمعة التنفيذ أهم من العجلة',
    pref: 'quality',
    lookIdx: 0,
    startMods: {
      cashDelta: 0, debtDelta: 0, trustDelta: 0, moraleDelta: 0,
      repDelta: 0, satDelta: 0, qualityDelta: 0, shareDelta: 0,
      supplierDelta: 0, clientDelta: 0,
      personalCash: 95000, personalSavings: 0, personalDebt: 0,
      monthlySalary: 32000, monthlyFamilyExpenses: 22000, ownerInjectCap: 60000
    },
    simMods: {
      demandMul: 1.0, cogsMul: 1.0, collectMul: 1.0, interestMul: 1.0,
      volMul: 1.0, sitePaceMul: 1.0, dailyOverheadAdd: 0, workDrainAdd: 0.15,
      comminglingTrustMul: 1.0
    }
  },
  heir: {
    id: 'heir',
    name: 'الوريث الغني',
    shortName: 'الوريث',
    tagline: 'احتياطي شخصي وشرعية محل اختبار',
    advantage: 'سيولة عائلية ضخمة تتيح ضخ تمويل مساهم موثق.',
    disadvantage: 'ثقة مجلس وفريق أضعف وتكلفة تشغيل أعلى قليلًا.',
    personalResource: 'ثروة عائلية واحتياطي شخصي مرتفع',
    separationRule: 'الضخ الشخصي قرض مساهم موثق لا إيراد تشغيلي.',
    voiceMotto: 'أثبت جدارتي قبل الاعتماد على اسم العائلة',
    pref: 'cash',
    lookIdx: 3,
    startMods: {
      cashDelta: 55000, debtDelta: 0, trustDelta: -6, moraleDelta: -3,
      repDelta: -2, satDelta: 0, qualityDelta: -1, shareDelta: 0,
      supplierDelta: 0, clientDelta: 0,
      personalCash: 260000, personalSavings: 180000, personalDebt: 0,
      monthlySalary: 20000, monthlyFamilyExpenses: 24000, ownerInjectCap: 220000
    },
    simMods: {
      demandMul: 1.0, cogsMul: 1.008, collectMul: 0.99, interestMul: 0.95,
      volMul: 1.0, sitePaceMul: 0.99, dailyOverheadAdd: 0, workDrainAdd: 0,
      comminglingTrustMul: 1.25
    }
  },
  connector: {
    id: 'connector',
    name: 'رجل العلاقات',
    shortName: 'العلاقات',
    tagline: 'أبواب مفتوحة وضغط مظاهر',
    advantage: 'طلب أعلى وتحصيل مستخلصات أسرع وعلاقات عملاء قوية.',
    disadvantage: 'مصروفات ضيافة ومظاهر يومية أعلى وخطر تضارب مصالح.',
    personalResource: 'شبكة معارف ونفوذ تجاري واسع',
    separationRule: 'مراقبة صارمة لمصروفات العلاقات والهدايا الرمادية.',
    voiceMotto: 'العلاقة القوية تفتح الباب والالتزام يحفظه',
    pref: 'growth',
    lookIdx: 1,
    startMods: {
      cashDelta: 0, debtDelta: 0, trustDelta: 0, moraleDelta: 0,
      repDelta: 6, satDelta: 5, qualityDelta: -2, shareDelta: 1.0,
      supplierDelta: 4, clientDelta: 8,
      personalCash: 105000, personalSavings: 20000, personalDebt: 0,
      monthlySalary: 34000, monthlyFamilyExpenses: 28000, ownerInjectCap: 80000
    },
    simMods: {
      demandMul: 1.08, cogsMul: 1.002, collectMul: 1.08, interestMul: 1.0,
      volMul: 1.0, sitePaceMul: 1.0, dailyOverheadAdd: 350, workDrainAdd: 0.1,
      comminglingTrustMul: 1.15
    }
  },
  accountant: {
    id: 'accountant',
    name: 'المحاسب الحذر',
    shortName: 'المحاسب',
    tagline: 'انضباط مالي وتردد بالنمو',
    advantage: 'دين أقل وفائدة أرخص وثقة مجلس وسيولة مضبوطة.',
    disadvantage: 'نمو أبطأ وحذر مفرط يؤخر اقتناص المناقصات.',
    personalResource: 'رصيد ثقة بنكية ومراجع حسابات',
    separationRule: 'أشد فصل ذمة ممكن؛ أزمته في الجمود لا الاختلاط.',
    voiceMotto: 'الأرقام الصافية تحمي الشركة قبل الوعود',
    pref: 'cash',
    lookIdx: 2,
    startMods: {
      cashDelta: 0, debtDelta: -25000, trustDelta: 6, moraleDelta: 0,
      repDelta: 2, satDelta: 0, qualityDelta: 1, shareDelta: -1.5,
      supplierDelta: 2, clientDelta: 0,
      personalCash: 115000, personalSavings: 60000, personalDebt: 0,
      monthlySalary: 30000, monthlyFamilyExpenses: 20000, ownerInjectCap: 90000
    },
    simMods: {
      demandMul: 0.94, cogsMul: 0.992, collectMul: 1.0, interestMul: 0.92,
      volMul: 0.92, sitePaceMul: 0.96, dailyOverheadAdd: 0, workDrainAdd: 0,
      comminglingTrustMul: 1.35
    }
  },
  gambler: {
    id: 'gambler',
    name: 'المغامر',
    shortName: 'المغامر',
    tagline: 'نمو جريء ورافعة مالية عالية',
    advantage: 'نمو ومناقصات أسرع وإيقاع تنفيذ طموح.',
    disadvantage: 'دين أعلى وفائدة أثقل وتقلب سوق مضاعف.',
    personalResource: 'شهية مخاطرة ومصداقية مع الممولين',
    separationRule: 'ممنوع استخدام الكاش الشخصي وكاش الشركة كوقود واحد.',
    voiceMotto: 'الفرصة الكبيرة لا تنتظر المترددين',
    pref: 'growth',
    lookIdx: 3,
    startMods: {
      cashDelta: 45000, debtDelta: 35000, trustDelta: -4, moraleDelta: 2,
      repDelta: 0, satDelta: 0, qualityDelta: -1, shareDelta: 2.0,
      supplierDelta: 0, clientDelta: 2,
      personalCash: 75000, personalSavings: 0, personalDebt: 40000,
      monthlySalary: 34000, monthlyFamilyExpenses: 24000, ownerInjectCap: 50000
    },
    simMods: {
      demandMul: 1.12, cogsMul: 1.0, collectMul: 1.02, interestMul: 1.05,
      volMul: 1.22, sitePaceMul: 1.04, dailyOverheadAdd: 0, workDrainAdd: 0.2,
      comminglingTrustMul: 1.1
    }
  },
  street: {
    id: 'street',
    name: 'ابن السوق',
    shortName: 'ابن السوق',
    tagline: 'حس تجاري وتوثيق أضعف',
    advantage: 'تحصيل أسرع وعلاقات موردين وعملاء ممتازة.',
    disadvantage: 'فوضى توثيق وهالك أعلى وثقة مجلس حذرة.',
    personalResource: 'سمعة شفهية وثقة سوق محلية',
    separationRule: 'نقل التعاملات من دفتر الجيب لخزينة موثقة.',
    voiceMotto: 'الميدان بيكشف قبل الورق والتوثيق يحفظ الحق',
    pref: 'people',
    lookIdx: 1,
    startMods: {
      cashDelta: 0, debtDelta: 0, trustDelta: -6, moraleDelta: 2,
      repDelta: 3, satDelta: 3, qualityDelta: -4, shareDelta: 0.5,
      supplierDelta: 12, clientDelta: 8,
      personalCash: 110000, personalSavings: 25000, personalDebt: 0,
      monthlySalary: 32000, monthlyFamilyExpenses: 23000, ownerInjectCap: 80000
    },
    simMods: {
      demandMul: 1.03, cogsMul: 1.022, collectMul: 1.10, interestMul: 1.02,
      volMul: 1.05, sitePaceMul: 1.0, dailyOverheadAdd: 0, workDrainAdd: 0,
      comminglingTrustMul: 1.2
    }
  }
};

var CEO_PERSONA_LIST = [
  CEO_PERSONA_PROFILES.engineer,
  CEO_PERSONA_PROFILES.heir,
  CEO_PERSONA_PROFILES.connector,
  CEO_PERSONA_PROFILES.accountant,
  CEO_PERSONA_PROFILES.gambler,
  CEO_PERSONA_PROFILES.street
];

/* 12 Persona-Specific Contracting Events (2 per canonical CEO persona).
   All options follow strict non-dominated trade-offs with delayed aftermath. */
var PERSONA_EVENTS = [
  /* ---- engineer ---- */
  {
    id: 'PER-ENG-01', kind: 'persona', personaId: 'engineer', quarter: 1,
    course: 'القيادة والتفويض', concept: 'فخ التفاصيل الهندسية',
    dept: 'ops', speakerId: 'ops', location: 'الموقع', theoryId: 'delegation',
    theoryBadge: 'شارة «التفويض» — انغماس المدير بالتفاصيل يعطّل القرار الأكبر.',
    scene: 'م. سارة: «انت بتراجع بند العزل بنفسك وملف مستخلص 3 واقف على توقيعك من يومين.»',
    aftermath: 'الفرق يتعلم التفويض حين يرى حدود دور المدير بوضوح.',
    opts: [
      {
        t: '«أفوّض سارة بالعزل وأراجع المستخلص فورًا.»', logic: 'تفويض وسيولة',
        outcome: 'توقّع المستخلص بالموعد وسارة أدارت العزل بثقة.',
        fx: { cash: 45000, trust: 4, quality: -5 },
        later: { days: 22, fx: { morale: 3 }, msg: 'تفويضك رفع استقلالية فريق الموقع.' }
      },
      {
        t: '«أكمّل مراجعة العزل وأأجل المستخلص لبكرة.»', logic: 'جودة مقابل سيولة',
        outcome: 'العزل طلع ممتاز لكن العميل أجّل الصرف أسبوعًا.',
        fx: { quality: 5, trust: 2, cash: -34000 },
        later: { days: 20, fx: { rep: 2 }, msg: 'الجودة منعت ملاحظات الاستشاري لاحقًا.' }
      },
      {
        t: '«أقسّم الوقت مع كريم ونغلق الملفين الليلة.»', logic: 'موازنة بجهد شخصي',
        outcome: 'أغلقتم البندين لكن الإرهاق ظهر على ملامحك.',
        fx: { cash: 20000, quality: 2, energy: -3, stress: 2 },
        later: { days: 18, fx: { morale: -2 }, msg: 'تكرار السهر ضغط على طاقة الفريق.' }
      }
    ]
  },
  {
    id: 'PER-ENG-02', kind: 'persona', personaId: 'engineer', quarter: 3,
    course: 'المبيعات والتسعير', concept: 'التسعير مقابل الجودة',
    dept: 'sales', speakerId: 'sales', location: 'المكتب', theoryId: 'clv',
    theoryBadge: 'شارة «قيمة العميل» — الجودة الفائقة بلا تسعيرها تأكل الهامش.',
    scene: 'أ. هاني: «عرضك الفني أعلى بـ 14% من المنافس لأنك زودت مواصفات مش مطلوبة بالعقد.»',
    aftermath: 'المنافسة الذكية تفصل بين ما يطلبه العقد وما يدفع له العميل.',
    opts: [
      {
        t: '«نلتزم بمواصفة العقد وننزل بالهامش 6%.»', logic: 'اقتناص وتوازن',
        outcome: 'العميل رجع يتفاوض لكن الهامش بقى أضيق.',
        fx: { cash: 52000, quality: -3, rep: -1 },
        later: { days: 25, fx: { sat: 2 }, msg: 'التزامك بمواصفة العقد أرضى العميل.' }
      },
      {
        t: '«نحتفظ بالمواصفة العالية ونشرح تكلفتها.»', logic: 'قيمة طويلة المدى',
        outcome: 'المفاوضات طولت والعميل طلب وقتًا للتفكير.',
        fx: { quality: 4, rep: 4, cash: -35000 },
        later: { days: 28, fx: { cash: 24000 }, msg: 'استشاري العميل فضّل عرضك الفني المضمون.' }
      },
      {
        t: '«نقدّم بديلًا فنيًا ذكيًا بخامات أرخص 8%.»', logic: 'هندسة قيمة',
        outcome: 'البديل شد العميل لكن المراجعة الفنية كلّفت وقتًا.',
        fx: { cash: 25000, rep: 1, quality: -1, stress: 4 },
        later: { days: 24, fx: { cash: -12000 }, msg: 'اختبارات البديل أضافت تكلفة إشراف.' }
      }
    ]
  },

  /* ---- heir ---- */
  {
    id: 'PER-HEIR-01', kind: 'persona', personaId: 'heir', quarter: 1,
    course: 'الحوكمة وأخلاقيات الأعمال', concept: 'إثبات الشرعية وفصل الذمة',
    dept: 'board', speakerId: 'chair', location: 'المكتب', theoryId: 'agency',
    theoryBadge: 'شارة «نظرية الوكالة» — المال العائلي لا يشتري شرعية الإدارة.',
    scene: 'أ. طارق: «الفريق بيهمس إنك بتغطي أي عجز من فلوس العيلة، ومحدش بيحترم الميزانية.»',
    aftermath: 'فصل الذمة العلني يغيّر سلوك الفريق قبل أرقام الميزانية.',
    opts: [
      {
        t: '«أعلن وقف الضخ غير الموثق وأربط الصرف بالأداء.»', logic: 'حوكمة وشرعية',
        outcome: 'الفريق تفاجأ ثم احترم الجدية، لكن السيولة ضاقت.',
        fx: { trust: 6, morale: 2, cash: -44000 },
        later: { days: 24, fx: { rep: 3 }, msg: 'الالتزام بالميزانية حسّن تقييم المراجع.' }
      },
      {
        t: '«أوثق قرض مساهم رسمي بفائدة سوقية معلنة.»', logic: 'شفافية مالية',
        outcome: 'أ. شريف وثّق العقد والمجلس تحفظ على زيادة الدين.',
        fx: { cash: 68000, trust: 3, debt: 60000 },
        later: { days: 28, fx: { cash: -18000 }, msg: 'سداد قسط قرض المساهم ظهر في الدفاتر.' }
      },
      {
        t: '«أجمع الفريق وأعرض خطة تشغيل بتكلفة مضبوطة.»', logic: 'قيادة بالموقف',
        outcome: 'اللقاء هدأ الهمس لكن التنفيذ ضغط على وقتك.',
        fx: { morale: 4, trust: 2, energy: -4, stress: 3 },
        later: { days: 20, fx: { quality: 2 }, msg: 'الشفافية رفعت التزام مشرفي المواقع.' }
      }
    ]
  },
  {
    id: 'PER-HEIR-02', kind: 'persona', personaId: 'heir', quarter: 3,
    course: 'الإدارة الاستراتيجية', concept: 'تدخل العائلة في التعاقدات',
    dept: 'sales', speakerId: 'chair', location: 'المكتب', theoryId: 'ethics',
    theoryBadge: 'شارة «تكلفة الاختصار» — مجاملة العائلة قد تضرب استقلالية الشركة.',
    scene: 'أ. طارق: «أخوك رشّح مقاول باطن بدون مناقصة، وسعره أعلى 11% من السوق.»',
    aftermath: 'الاستقلالية في التعاقد تُختبر عند أول مجاملة عائلية.',
    opts: [
      {
        t: '«يدخل المناقصة مثل غيره، وبسعر السوق.»', logic: 'حوكمة وعدالة',
        outcome: 'المجلس أيّدك والبيت سمع عتابًا في المساء.',
        fx: { trust: 5, rep: 3, family: -5 },
        later: { days: 26, fx: { cash: 22000 }, msg: 'المنافسة العادلة خفضت تكلفة الباطن.' }
      },
      {
        t: '«نعطيه بندًا صغيرًا بتقييم أداء مكتوب.»', logic: 'احتواء محسوب',
        outcome: 'تجنبت صدامًا عائليًا وتحمّلت فرق سعر محدود.',
        fx: { family: 4, morale: -2, cash: -24000 },
        later: { days: 22, fx: { quality: -1 }, msg: 'مراقبة المقاول احتاجت إشرافًا إضافيًا.' }
      },
      {
        t: '«نعتذر بلباقة ونكلّفه بملف مستقل خارج الشركة.»', logic: 'فصل مصالح',
        outcome: 'الأسرة ارتاحت جزئيًا لكنك فقدت خصمًا مؤقتًا.',
        fx: { trust: 3, cash: -14000, stress: 4 },
        later: { days: 24, fx: { rep: 2 }, msg: 'الموردون قدروا وضوح معايير التعاقد.' }
      }
    ]
  },

  /* ---- connector ---- */
  {
    id: 'PER-CON-01', kind: 'persona', personaId: 'connector', quarter: 1,
    course: 'الحوكمة وأخلاقيات الأعمال', concept: 'فصل الضيافة عن الميزانية',
    dept: 'fin', speakerId: 'cfo', location: 'المكتب', theoryId: 'ethics',
    theoryBadge: 'شارة «تكلفة الاختصار» — مصروف المظاهر بلا عائد يأكل السيولة.',
    scene: 'أ. شريف: «فواتير الضيافة والعربيات وصلت 55 ألف هذا الشهر من غير ربط بعقد.»',
    aftermath: 'العلاقات أصل حقيقي فقط حين تُدار بعائد موثق وميزانية محددة.',
    opts: [
      {
        t: '«نضع سقفًا للضيافة ونحوّل الزائد على المحفظة.»', logic: 'فصل ذمة صارم',
        outcome: 'الدفاتر نظفت بسرعة لكنك خسرت دعوة عميل مهم.',
        fx: { trust: 6, rep: 2, cash: -18000, sat: -3 },
        later: { days: 22, fx: { cash: 18000 }, msg: 'ضبط الضيافة أنقذ جزءًا من الكاش.' }
      },
      {
        t: '«نستمر بنفس الوتيرة لحين إغلاق صفقة الكورنيش.»', logic: 'رهان علاقات',
        outcome: 'العميل رحّب باللقاء لكن السيولة انخفضت بشدة.',
        fx: { cash: -44000, sat: 5, rep: 4 },
        later: { days: 26, fx: { cash: 48000 }, msg: 'توقيع الصفقة غطى تكلفة الضيافة لاحقًا.' }
      },
      {
        t: '«نربط كل مصروف ضيافة بملف عميل وعائد متوقع.»', logic: 'حوكمة تجارية',
        outcome: 'وفرت نصف الفاتورة لكن المتابعة أرهقت أ. هاني.',
        fx: { trust: 3, cash: -22000, morale: -2 },
        later: { days: 20, fx: { rep: 2 }, msg: 'الانضباط أقنع البنك باستمرار التسهيل.' }
      }
    ]
  },
  {
    id: 'PER-CON-02', kind: 'persona', personaId: 'connector', quarter: 3,
    course: 'التفاوض وإدارة الصراعات', concept: 'الولاء المتبادل وتضارب المصالح',
    dept: 'sales', speakerId: 'client', location: 'المكتب', theoryId: 'agency',
    theoryBadge: 'شارة «نظرية الوكالة» — الهدايا الرمادية تتحول لدَين تفاوضي.',
    scene: 'ممثل العميل: «لو مرّرت خصم 7% لصديقنا في المشتريات، المستخلص القادم يتحرك بسرعة.»',
    aftermath: 'الاختصار الأخلاقي يسرّع يومًا ويكلف سمعة سنوات.',
    opts: [
      {
        t: '«نرفض الخصم الخاص ونعتمد خصم حجم رسمي.»', logic: 'شفافية تعاقدية',
        outcome: 'المستخلص تأخر قليلًا لكن عقدك صار محميًا.',
        fx: { trust: 5, rep: 3, cash: -48000 },
        later: { days: 28, fx: { trust: 3 }, msg: 'لجنة المراجعة أشادت بسلامة ملف الشركة.' }
      },
      {
        t: '«نقبل خصمًا سريعًا مقابل تحصيل فوري 100%.»', logic: 'سيولة عاجلة',
        outcome: 'الكاش دخل أسرع لكن هامش الربح والمصداقية تراجعا.',
        fx: { cash: 75000, rep: 2, trust: -4, sat: -3 },
        later: { days: 25, fx: { rep: -3 }, msg: 'منافسون سربوا شروط الخصم لعملاء آخرين.' }
      },
      {
        t: '«نحول التفاوض لملف تعاقدي رسمي مع القانونية.»', logic: 'إجراء محايد',
        outcome: 'الطرفان هدأا لكن المفاوضات استهلكت وقتًا وطاقة.',
        fx: { trust: 2, rep: 1, cash: -18000, stress: 2 },
        later: { days: 24, fx: { cash: 22000 }, msg: 'التحصيل انتظم على جدول مكتوب.' }
      }
    ]
  },

  /* ---- accountant ---- */
  {
    id: 'PER-ACC-01', kind: 'persona', personaId: 'accountant', quarter: 1,
    course: 'الإدارة الاستراتيجية', concept: 'تكلفة الفرصة البديلة للتحفظ',
    dept: 'sales', speakerId: 'sales', location: 'المكتب', theoryId: 'npv',
    theoryBadge: 'شارة «صافي القيمة الحالية» — الأمان المفرط قد يفوّت نموًا مربحًا.',
    scene: 'أ. هاني: «مناقصة المخزن اللوجستي جاهزة بهامش 19%، وتجميدك للتوسع هيسيبها للمنافس.»',
    aftermath: 'السيولة تحمي اليوم، لكن الفرص المدروسة تبني العام القادم.',
    opts: [
      {
        t: '«نقدّم العرض بمقدم 25% يغطي البداية.»', logic: 'نمو متحوّط',
        outcome: 'دخلنا المنافسة بشروط آمنة وتكلفة إعداد عاجلة.',
        fx: { cash: -26000, rep: 3, sat: 2 },
        later: { days: 28, fx: { cash: 56000 }, msg: 'الفوز بالمناقصة رفع تدفقات الربع التالي.' }
      },
      {
        t: '«نؤجلها لحين ارتفاع الكاش لحد الأمان.»', logic: 'تحوط كامل',
        outcome: 'السيولة بقيت مرتاحة والمنافس أخذ العميل.',
        fx: { cash: 24000, trust: 4, rep: -5 },
        later: { days: 25, fx: { sat: -3 }, msg: 'فقدان المناقصة قلل حصتنا في السوق.' }
      },
      {
        t: '«ندخل شراكة جزئية مع مقاول لتقاسم المخاطر.»', logic: 'تنويع مخاطر',
        outcome: 'المخاطرة هبطت لكن التنسيق ضغط على فريقنا.',
        fx: { cash: -12000, trust: 2, morale: -1 },
        later: { days: 24, fx: { cash: 26000 }, msg: 'الشراكة حققت هامشًا معتدلًا بلا ضغط.' }
      }
    ]
  },
  {
    id: 'PER-ACC-02', kind: 'persona', personaId: 'accountant', quarter: 3,
    course: 'السلوك التنظيمي', concept: 'الرقابة الخانقة والروح المعنوية',
    dept: 'hr', speakerId: 'hr', location: 'المكتب', theoryId: 'mcgregor',
    theoryBadge: 'شارة «نظرية X وY» — التدقيق في كل إيصال يبطئ الناس ويخنق المبادرة.',
    scene: 'أ. نادية: «المهندسون بيوقفوا الشغل عشان يأخذوا موافقة على مصروف ألفين جنيه.»',
    aftermath: 'الرقابة الجيدة تحكم المخاطر الكبيرة وتترك للفرق سرعة القرار.',
    opts: [
      {
        t: '«نعتمد سلفة موقع بسقف ومراجعة شهرية.»', logic: 'ثقة مع ضوابط',
        outcome: 'الإيقاع تحسّن فورًا وتحملت احتمال هدر محدود.',
        fx: { morale: 5, quality: 3, cash: -48000 },
        later: { days: 22, fx: { cash: 16000 }, msg: 'سرعة التوريد وفرت أيام تعطل بالموقع.' }
      },
      {
        t: '«نحافظ على الاعتماد المسبق لمنع أي تسريب.»', logic: 'انضباط صرف',
        outcome: 'الخزينة ثابتة لكن المعنويات وتقدم الموقع تراجعا.',
        fx: { cash: 32000, trust: 3, morale: -3 },
        later: { days: 20, fx: { quality: -3 }, msg: 'تأخير الاعتماد سبّب توقفات متكررة.' }
      },
      {
        t: '«نرفع السقف للمشاريع الحرجة فقط بحدود واضحة.»', logic: 'مرونة انتقائية',
        outcome: 'خف الضغط عن المواقع الكبيرة بتكلفة متابعة إضافية.',
        fx: { morale: 3, cash: -10000, stress: 2 },
        later: { days: 18, fx: { trust: 2 }, msg: 'التوازن أرضى الفريق والمراجع معًا.' }
      }
    ]
  },

  /* ---- gambler ---- */
  {
    id: 'PER-GAM-01', kind: 'persona', personaId: 'gambler', quarter: 1,
    course: 'التمويل المؤسسي', concept: 'فخ الرافعة المالية',
    dept: 'fin', speakerId: 'bank', location: 'المكتب', theoryId: 'wc',
    theoryBadge: 'شارة «رأس المال العامل» — الدين يضاعف الربح كما يضاعف الخسارة.',
    scene: 'ممثل البنك: «نفتح لك تسهيل 300 ألف للتوسع بشرط رهن مستخلصاتك ورفع الفائدة 2%.»',
    aftermath: 'التمويل المرن يبني الشركة حين يقترن بقدرة سداد لا بتفاؤل فقط.',
    opts: [
      {
        t: '«نقبل نصف التسهيل فقط لتمويل المشاريع الجارية.»', logic: 'رافعة محسوبة',
        outcome: 'أمنت السيولة المطلوبة وقلّلت عبء الفائدة.',
        fx: { cash: 55000, debt: 55000, trust: -2 },
        later: { days: 28, fx: { cash: -24000 }, msg: 'سداد قسط التسهيل الجزئي استحق هذا الشهر.' }
      },
      {
        t: '«نرفض الرهن ونعتمد على التحصيل الداخلي.»', logic: 'حماية الأصول',
        outcome: 'تفاديت الفائدة المرتفعة لكن الكاش انضغط بشدة.',
        fx: { trust: 5, debt: -15000, cash: -30000 },
        later: { days: 24, fx: { rep: 2 }, msg: 'عدم الرهن حفظ مرونتنا أمام المجلس.' }
      },
      {
        t: '«نأخذ التسهيل كاملًا لخطف عقدين متزامنين.»', logic: 'نمو هجومي',
        outcome: 'السيولة فارت مؤقتًا والمديونية قفزت لمستوى خطر.',
        fx: { cash: 85000, debt: 95000, trust: -6 },
        later: { days: 30, fx: { cash: -48000 }, msg: 'أول قسط مرتفع ضغط على خزينة الشركة.' }
      }
    ]
  },
  {
    id: 'PER-GAM-02', kind: 'persona', personaId: 'gambler', quarter: 4,
    course: 'إدارة المشاريع والمخاطر', concept: 'تصحيح مسار بعد اندفاع',
    dept: 'ops', speakerId: 'ops', location: 'الموقع', theoryId: 'risk',
    theoryBadge: 'شارة «إدارة المخاطر» — التوقف الذكي يحفظ الشركة من الانهيار.',
    scene: 'م. سارة: «قبلنا ثلاثة مواقع مرة واحدة والطاقم والمعدات مش مكفيين الجدول الزمني.»',
    aftermath: 'الجرأة بدون سعة تشغيلية تتحول إلى غرامات تأخير.',
    opts: [
      {
        t: '«نؤجل أضعف موقع بالتراضي ونركز على الكبيرين.»', logic: 'تركيز وحماية',
        outcome: 'الجودة والمواعيد تحسنت وخسرت دفعة مقدمة.',
        fx: { quality: 5, morale: 4, cash: -38000 },
        later: { days: 26, fx: { rep: 3 }, msg: 'تسليم الموقعين الكبيرين أنقذ سمعة الشركة.' }
      },
      {
        t: '«نضغط الطاقم أوفرتايم لتسليم الثلاثة معًا.»', logic: 'رهان بالجهد',
        outcome: 'الإيراد تحرك لكن الإرهاق والشكاوى ارتفعوا.',
        fx: { cash: 48000, morale: -6, energy: -10, stress: 7 },
        later: { days: 22, fx: { quality: -4 }, msg: 'الإجهاد سبّب عيوب تشطيب احتاجت إصلاحًا.' }
      },
      {
        t: '«نستأجر مقاول باطن موثوق لسد الفجوة.»', logic: 'مرونة تشغيلية',
        outcome: 'حفظت العقود الثلاثة مقابل هامش أضعف وتنسيق صعب.',
        fx: { cash: -24000, rep: 3, trust: 2 },
        later: { days: 25, fx: { cash: 18000 }, msg: 'تسليم الموقع الثالث أضاف سيولة متأخرة.' }
      }
    ]
  },

  /* ---- street ---- */
  {
    id: 'PER-STR-01', kind: 'persona', personaId: 'street', quarter: 1,
    course: 'المحاسبة المالية', concept: 'دفتر الجيب مقابل الدفتر الرسمي',
    dept: 'fin', speakerId: 'warehouse_keeper', location: 'المخزن', theoryId: 'accrual',
    theoryBadge: 'شارة «الاستحقاق والنقدية» — التعاملات الشفهية تُفقدك حقك أمام الضرائب.',
    scene: 'عم صلاح: «في تلات طلبيات حديد دخلت باتفاق تليفون ودفعت نقدي من غير فاتورة ضريبية.»',
    aftermath: 'المرونة الميدانية لا تغني عن مستند يحمي الشركة وقت الفحص.',
    opts: [
      {
        t: '«نوقف النقدي بلا فاتورة ونراجع كل الدفاتر فورًا.»', logic: 'مأسسة وتوثيق',
        outcome: 'المراجع اطمأن لكن بعض الموردين رفعوا أسعارهم.',
        fx: { trust: 6, rep: 2, cash: -32000 },
        later: { days: 26, fx: { rep: 3 }, msg: 'الملفات النظيفة خففت ملاحظات الفحص الضريبي.' }
      },
      {
        t: '«نكمّل بنفس الطريقة مؤقتًا لحماية سرعة الموقع.»', logic: 'سرعة مقابل امتثال',
        outcome: 'وفّرت فرق السعر لكن خطر المراجعة الضريبية ارتفع.',
        fx: { cash: 36000, trust: -6, rep: -3 },
        later: { days: 28, fx: { cash: -32000 }, msg: 'تسوية غرامة فواتير ناقصة ضربت السيولة.' }
      },
      {
        t: '«نبدأ فواتير رسمية مع الموردين الكبار تدريجيًا.»', logic: 'تحوّل متدرج',
        outcome: 'بنيت نظامًا دون توقف الساحة بتكلفة محاسبية بسيطة.',
        fx: { trust: 3, cash: -16000, quality: 2 },
        later: { days: 22, fx: { trust: 2 }, msg: 'انخفاض الفجوة الدفترية عزّز ثقة البنك.' }
      }
    ]
  },
  {
    id: 'PER-STR-02', kind: 'persona', personaId: 'street', quarter: 3,
    course: 'سلاسل الإمداد والمشتريات', concept: 'العلاقات الشخصية مقابل العقود',
    dept: 'supply', speakerId: 'supplier', location: 'المخزن', theoryId: 'ccc',
    theoryBadge: 'شارة «دورة تحويل الكاش» — الثقة الشفهية لا تمنع رفع السعر وقت الأزمة.',
    scene: 'المورد الرئيسي: «السوق ولّع يا معلم؛ لو مفيش عقد مكتوب هحسب الدفعة الجديدة بسعر اليوم.»',
    aftermath: 'خبرة السوق تُكسبك المبادرة، والعقد المكتوب يثبّت المكسب.',
    opts: [
      {
        t: '«نثبّت عقد توريد مكتوب لربع سنة مع دفعة مقدمة.»', logic: 'تثبيت تكلفة',
        outcome: 'السعر استقر لكن خرج جزء من الكاش الآن كمقدم.',
        fx: { cash: -34000, materials: 14, trust: 3 },
        later: { days: 28, fx: { cash: 32000 }, msg: 'ثبات السعر وفّر فرق الزيادة في السوق.' }
      },
      {
        t: '«نشتري على المكشوف ونراهن إن السعر هيهبط.»', logic: 'مرونة ومخاطرة',
        outcome: 'حفظت الكاش الآن لكن المخزن بقى حساسًا لتقلب السعر.',
        fx: { cash: 26000, materials: -10, quality: -2 },
        later: { days: 24, fx: { cash: -24000 }, msg: 'قفزة سعر مفاجئة رفعت فاتورة الطلبية.' }
      },
      {
        t: '«نوزّع الطلبية بين موردين بعقود صغيرة واضحة.»', logic: 'تنويع توريد',
        outcome: 'خفّت سيطرة المورد الواحد لكن تكلفة النقل ارتفعت.',
        fx: { cash: -18000, rep: 2, trust: 2 },
        later: { days: 26, fx: { quality: 2 }, msg: 'تنويع الموردين منع تعطل الصب في الموقع.' }
      }
    ]
  }
];

function personaOf(id) {
  return CEO_PERSONA_PROFILES[id] || CEO_PERSONA_PROFILES.engineer;
}

function activePersona() {
  var id = (typeof S !== 'undefined' && S && S.ceoProfile && S.ceoProfile.id) ? S.ceoProfile.id : 'engineer';
  return personaOf(id);
}

function pickPersonaEvent() {
  if (typeof S === 'undefined' || !S || S.day < 25) return null;
  var pid = activePersona().id;
  var seen = (S.personaEventsSeen && typeof S.personaEventsSeen === 'object') ? S.personaEventsSeen : {};
  var qIn = (typeof quarterInSeason === 'function') ? quarterInSeason() : 1;
  var candidates = PERSONA_EVENTS.filter(function (ev) {
    return ev.personaId === pid && !seen[ev.id] && ev.quarter <= qIn;
  });
  return candidates.length ? candidates[0] : null;
}

if (typeof window !== 'undefined') {
  window.CEO_PERSONA_PROFILES = CEO_PERSONA_PROFILES;
  window.CEO_PERSONA_LIST = CEO_PERSONA_LIST;
  window.PERSONA_EVENTS = PERSONA_EVENTS;
  window.personaOf = personaOf;
  window.activePersona = activePersona;
  window.pickPersonaEvent = pickPersonaEvent;
}
