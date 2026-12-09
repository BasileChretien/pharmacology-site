// Every word the interactive diagrams show or speak that does not belong to one lesson.
// A site in another language translates this file and the lesson files, nothing else.
// Templates take {name} placeholders, filled by fill() in src/lib/diagram.ts.
// Formulas are TeX: symbols such as CE50 change with the language.
export const fr = {
  /** BCP 47 tag: sets how numbers are written. */
  locale: 'fr-FR',
  diagram: {
    label: 'Schéma interactif',
    fictitious: 'médicament fictif',
    reset: 'Revenir aux réglages de départ',
    formula: 'Formule utilisée',
    legend: 'Légende',
    stateLabel: 'Ce que montre le schéma',
    noScript: 'Les curseurs demandent JavaScript. Le schéma montre les réglages de départ.',
  },
  units: {
    concentration: 'mg/L',
    dose: 'mg',
    hours: 'h',
    litres: 'L',
    clearance: 'L/h',
    rate: 'mg/h',
    percent: '%',
    times: '× {value}',
    withUnit: '{value} {unit}',
  },
  effectCurve: {
    xAxis: 'Concentration (mg/L), échelle logarithmique',
    yAxis: "Effet, en % de l'effet maximal possible sur ce récepteur",
    controls: {
      emax: 'Effet maximal (Emax)',
      ec50: 'Concentration efficace 50 (CE50)',
      hill: 'Coefficient de Hill (pente)',
      c: 'Concentration observée',
      alpha: 'Activité intrinsèque de B (α)',
      ec50b: 'CE50 de B',
      type: "Type d'antagoniste",
      ratio: "Quantité d'agoniste nécessaire pour le même effet",
      blocked: 'Récepteurs bloqués',
    },
    options: {
      type: {
        none: 'Aucun (agoniste seul)',
        competitive: 'Compétitif réversible',
        irreversible: 'Irréversible, sans récepteurs de réserve',
      },
    },
    legend: {
      current: 'Trait plein : réglages actuels',
      start: 'Tirets : réglages de départ',
      ec50: 'Point : CE50',
      probe: 'Losange : concentration observée',
      drugB: 'Trait plein : médicament B',
      drugA: 'Tirets : agoniste entier A, pour comparer',
      withAntagonist: "Trait plein : agoniste en présence de l'antagoniste",
      alone: 'Tirets : agoniste seul',
    },
    formulas: {
      shape: ['E = \\frac{E_{max} \\times C^{\\gamma}}{CE_{50}^{\\gamma} + C^{\\gamma}}'],
      agonist: ['E_B = \\alpha \\times E_{max} \\times \\frac{C}{CE_{50} + C}'],
      antagonist: [
        "\\text{compétitif : } CE_{50}' = r \\times CE_{50}",
        "\\text{irréversible : } E_{max}' = (1 - q) \\times E_{max}",
      ],
    },
    formulaNotes: {
      shape: '',
      agonist: "E_max est l'effet maximal possible sur ce récepteur ; le coefficient de Hill vaut 1.",
      antagonist:
        "r est le nombre de fois où il faut augmenter la concentration d'agoniste ; q est la part des récepteurs bloqués. Modèle simplifié, sans récepteurs de réserve.",
    },
    describe: {
      shape:
        "Effet maximal : {emax} %. CE50 : {ec50} mg/L. Coefficient de Hill : {hill}. À {c} mg/L, l'effet vaut {effect} %.",
      ec50Lower:
        "La CE50 est plus basse qu'au départ : la courbe est décalée vers la gauche, le médicament est plus puissant.",
      ec50Higher:
        "La CE50 est plus haute qu'au départ : la courbe est décalée vers la droite, le médicament est moins puissant.",
      emaxLower: "Le plateau est plus bas qu'au départ : l'efficacité est moindre.",
      hillHigher: "La pente est plus forte qu'au départ : l'effet se rapproche d'un tout ou rien.",
      hillLower: "La pente est plus faible qu'au départ.",
      agonist:
        "Activité intrinsèque de B : {alpha}. {kind} Effet maximal de B : {emax} % de l'effet maximal possible sur ce récepteur.",
      kindFull: 'B est un agoniste entier.',
      kindPartial: 'B est un agoniste partiel.',
      kindAntagonist: "B est un antagoniste : il n'a aucun effet propre.",
      affinitySame: 'CE50 de B : {ec50} mg/L, comme A : même affinité.',
      affinityHigher:
        'CE50 de B : {ec50} mg/L, plus basse que celle de A : affinité plus forte, courbe décalée vers la gauche.',
      affinityLower:
        'CE50 de B : {ec50} mg/L, plus haute que celle de A : affinité plus faible, courbe décalée vers la droite.',
      none: "Agoniste seul : effet maximal {emax} %, CE50 {ec50} mg/L. Choisissez un antagoniste pour voir ce qu'il fait à cette courbe.",
      competitive:
        "Antagoniste compétitif réversible : il faut {ratio} fois plus d'agoniste pour le même effet. La courbe est décalée vers la droite (CE50 apparente : {ec50} mg/L). Le plateau reste à {emax} % : l'antagonisme est surmontable.",
      irreversible:
        "Antagoniste irréversible, sans récepteurs de réserve : {blocked} % des récepteurs sont bloqués. Le plateau baisse à {emax} %, et augmenter la concentration d'agoniste ne le rétablit pas. La CE50 reste à {ec50} mg/L.",
    },
  },
  timeCourse: {
    xAxis: 'Temps après la prise (h)',
    concentrationAxis: 'Concentration (mg/L)',
    effectAxis: "Effet (% de l'effet maximal)",
    controls: {
      dose: 'Dose unique',
      t: 'Moment observé',
    },
    readouts: {
      time: 'Temps après la prise',
      concentration: 'Concentration',
      effect: 'Effet',
    },
    legend: {
      cursor: 'Trait vertical : moment observé',
    },
    formula: [
      'C(t) = \\frac{F \\times D \\times k_a}{V_d \\times (k_a - k_e)} \\left(e^{-k_e t} - e^{-k_a t}\\right)',
      'E = E_{max} \\times \\frac{C}{CE_{50} + C}',
    ],
    formulaNote:
      "Valeurs fictives : F = 1, k_a = 1 par heure, V_d = 50 L, clairance = 5 L/h (k_e = 0,1 par heure), E_max = 100 %, CE50 = 1 mg/L. Modèle simplifié : l'effet suit la concentration sans délai.",
    describe:
      "Dose unique de {dose} mg. {t} h après la prise : concentration {c} mg/L, effet {effect} % de l'effet maximal. Le pic de concentration, {cmax} mg/L, survient vers {tmax} h. La même dose donne un effet différent selon le moment.",
  },
  partition: {
    zones: {
      binding: ['Lié aux protéines du plasma', 'Libre'],
      volume: ['Plasma', 'Tissus'],
    },
    vdAxis: 'Volume de distribution (L), échelle logarithmique',
    controls: {
      bound: 'Liaison aux protéines',
      total: 'Concentration totale',
      share: 'Part du médicament fixée dans les tissus',
      dose: 'Dose injectée',
    },
    readouts: {
      outTotal: 'Concentration totale',
      outBound: 'Forme liée',
      outFree: 'Forme libre',
      outPlasma: 'Quantité restée dans le plasma',
      outConcentration: 'Concentration plasmatique',
      outVd: 'Volume de distribution',
    },
    legend: {
      drug: 'Gélule : une part du médicament (chacune vaut 5 %)',
      protein: 'Forme claire : protéine du plasma',
      vd: 'Losange : volume de distribution',
      plasma: 'Trait plein : volume du plasma du modèle, {plasma} L',
      water: "Tirets : eau de l'organisme, environ {water} L",
    },
    formulas: {
      binding: ['C_{libre} = C_{totale} \\times (1 - \\text{liaison})'],
      volume: [
        'C = \\frac{\\text{dose} \\times (1 - \\text{part dans les tissus})}{V_{plasma}}',
        'V_d = \\frac{\\text{dose}}{C}',
      ],
    },
    formulaNotes: {
      binding: '',
      volume:
        "Modèle simplifié à deux boîtes : un plasma de 4 L et les tissus, juste après une injection intraveineuse et avant toute élimination. Les gélules montrent la répartition à 5 % près.",
    },
    describe: {
      binding:
        'Liaison aux protéines : {bound} %. Sur {total} mg/L au total, {boundC} mg/L sont liés et {freeC} mg/L sont libres. Seule la forme libre peut gagner sa cible.',
      strong: "Au-delà de {limit} %, on parle de médicament fortement lié : c'est le cas ici.",
      volume:
        'Dose de {dose} mg, dont {share} % fixés dans les tissus. Il reste {inPlasma} mg dans les {plasma} L de plasma : la concentration plasmatique est de {c} mg/L. Volume de distribution : {dose} / {c} = {vd} L.',
      plasmaOnly: 'Ce volume est celui du plasma : le médicament y est resté.',
      beyondPlasma:
        'Ce volume dépasse celui du plasma : cela laisse penser que le médicament a gagné un autre compartiment que le sang.',
      beyondWater:
        "Ce volume dépasse même les {water} L d'eau de l'organisme : ce n'est pas un volume réel, d'où le mot « apparent ».",
    },
  },
  decline: {
    xAxis: "Temps après l'injection (h)",
    yAxis: 'Concentration plasmatique (mg/L)',
    controls: {
      model: 'Modèle',
      t: 'Moment observé',
    },
    options: {
      model: { one: 'Un compartiment', two: 'Deux compartiments' },
    },
    legend: {
      band: 'Bande : phase de distribution',
      cursor: 'Trait vertical : moment observé',
    },
    formula: ['C(t) = A \\times e^{-\\alpha t} + B \\times e^{-\\beta t}'],
    formulaNote:
      "Valeurs fictives : A = 6 mg/L, α = 2 par heure, B = 4 mg/L, β = 0,15 par heure. Avec un seul compartiment : C(t) = 10 × e^(−0,15 t). Dans ce schéma, la phase de distribution s'arrête, par convention, quand le premier terme ne représente plus que 5 % de la concentration.",
    describe: {
      one: "Un compartiment : la concentration baisse d'un seul mouvement, parce que le médicament quitte l'organisme. À {t} h : {c} mg/L.",
      two: 'Deux compartiments : la courbe montre deux temps. À {t} h : {c} mg/L.',
      distribution:
        "C'est la phase de distribution : la concentration baisse surtout parce que le médicament quitte le plasma pour les tissus.",
      elimination:
        "C'est la phase d'élimination : la concentration baisse parce que le médicament quitte l'organisme.",
    },
  },
  clearance: {
    xAxis: 'Clairance (L/h)',
    yAxis: 'Concentration plasmatique (mg/L)',
    controls: {
      renal: 'Clairance rénale',
      other: 'Clairance hépatique et autres',
      c: 'Concentration plasmatique',
    },
    readouts: {
      outTotal: 'Clairance totale',
      outRate: "Vitesse d'élimination",
    },
    legend: {
      renal: 'Rectangle plein : part du rein',
      other: 'Rectangle à bord en tirets : part du foie et des autres organes',
      area: "Surface totale : quantité éliminée par heure",
    },
    formula: ["\\text{vitesse d'élimination} = Cl \\times C", 'Cl = Cl_{rénale} + Cl_{hépatique} + Cl_{autres}'],
    formulaNote: '',
    describe:
      "Clairance rénale {renal} L/h, clairance hépatique et autres {other} L/h : la clairance totale est de {total} L/h. À une concentration de {c} mg/L, le médicament est éliminé à la vitesse de {total} × {c} = {rate} mg/h, dont {renalRate} mg/h par le rein.",
  },
  halfLife: {
    xAxis: 'Temps (h)',
    yAxis: 'Concentration restante, en % de la concentration de départ',
    controls: {
      cl: 'Clairance',
      vd: 'Volume de distribution',
    },
    readouts: {
      outHalfLife: 'Demi-vie',
      outFive: 'Cinq demi-vies',
    },
    legend: {
      current: 'Trait plein : réglages actuels',
      start: 'Tirets : réglages de départ',
      mark: 'Points : une demi-vie de plus à chaque point',
    },
    formula: ['t_{1/2} = \\frac{\\ln 2 \\times V_d}{Cl} \\approx \\frac{0{,}693 \\times V_d}{Cl}'],
    formulaNote: 'Modèle à un compartiment.',
    describe: {
      main: "Clairance {cl} L/h et volume de distribution {vd} L : la demi-vie est de {halfLife} h. À chaque demi-vie, la moitié de ce qui reste est éliminée ; au bout de cinq demi-vies, soit {five} h, environ 97 % sont éliminés.",
      longer: "La demi-vie est plus longue qu'au départ : la courbe descend moins vite.",
      shorter: "La demi-vie est plus courte qu'au départ : la courbe descend plus vite.",
      beyond: 'Les cinq demi-vies dépassent les {duration} h du graphique.',
    },
  },
  interaction: {
    xAxis: 'Temps (jours)',
    activityAxis: "Activité de l'enzyme (% du niveau de base)",
    concentrationAxis: 'Concentration du médicament associé (% du départ)',
    dayValue: 'jour {value}',
    controls: {
      kind: 'Médicament ajouté au traitement',
      t: 'Moment observé',
    },
    options: {
      kind: { inducer: 'Un inducteur enzymatique', inhibitor: 'Un inhibiteur enzymatique' },
    },
    readouts: {
      outDay: 'Moment observé',
      outActivity: "Activité de l'enzyme",
      outConcentration: 'Concentration du médicament associé',
    },
    legend: {
      start: "Tirets verticaux : début de l'inducteur ou de l'inhibiteur",
      stop: "Pointillés verticaux : arrêt de l'inducteur",
      cursor: 'Trait vertical plein : moment observé',
    },
    formula: ['C = \\frac{C_{\\text{départ}}}{\\text{activité de l\'enzyme}}'],
    formulaNote:
      "Toutes les valeurs sont fictives. Le médicament associé est actif par lui-même, métabolisé par cette seule enzyme, et sa dose ne change pas. Simplification : sa concentration suit l'activité de l'enzyme sans délai. Seule l'allure vient de la leçon : l'induction s'installe et disparaît lentement, l'inhibition agit vite.",
    describe: {
      reading:
        "Au jour {t} : l'activité de l'enzyme est à {a} % de son niveau de base, et la concentration du médicament associé à {c} % de son niveau de départ.",
      inducer: {
        intro: 'Un inducteur enzymatique est commencé au jour {start} et arrêté au jour {stop}.',
        before: "L'inducteur n'est pas encore commencé.",
        during:
          "L'induction s'installe lentement, parce qu'il faut fabriquer de nouvelles protéines : le métabolisme du médicament associé s'accélère et sa concentration baisse.",
        after:
          "L'inducteur est arrêté, mais l'activité de l'enzyme met encore quelques jours à revenir à son niveau de base : la concentration du médicament associé remonte peu à peu.",
      },
      inhibitor: {
        intro: 'Un inhibiteur enzymatique est commencé au jour {start} et poursuivi.',
        before: "L'inhibiteur n'est pas encore commencé.",
        during:
          "L'inhibition agit vite, parce que l'enzyme est bloquée directement : le métabolisme du médicament associé ralentit et sa concentration monte.",
        after: '',
      },
    },
  },
  explorer: {
    choose: 'Choisir',
    drugOff: 'Sans médicament',
    drugOn: 'Avec médicament',
    drugLegend: 'Dans le dessin',
  },
};

export type Strings = typeof fr;
