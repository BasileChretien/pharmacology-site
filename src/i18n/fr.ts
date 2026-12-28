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
    auc: 'mg·h/L',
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
  factorDecline: {
    xAxis: "Temps depuis l'arrêt de la production (h)",
    yAxis: 'Facteur restant, en % du départ',
    percent: '{value} %',
    underOne: 'moins de 1 %',
    range: 'de {low} à {high} %',
    controls: { t: 'Moment observé' },
    readouts: {
      outFast: 'Facteur VII et protéine C',
      outSlow: 'Facteurs X et II',
    },
    legend: {
      fast: 'Trait plein : facteur VII et protéine C (demi-vie de 6 h)',
      slow: 'Bande entre deux tirets : facteurs X et II (demi-vie de 2 à 3 jours)',
      mark: 'Repères : valeurs au moment observé',
    },
    formula: ['\\text{reste} = 100 \\times \\left(\\frac{1}{2}\\right)^{t / t_{1/2}}'],
    formulaNote:
      "Simplification : la production des facteurs actifs s'arrête entièrement au temps 0. En réalité, une antivitamine K la freine sans la supprimer, et il lui faut à elle aussi du temps pour agir.",
    describe: {
      main: 'À {t} h, il reste {fast} du facteur VII et de la protéine C, et {slow} des facteurs X et II.',
      start: 'Tous les facteurs sont encore là.',
      early: 'Le facteur VII baisse déjà nettement ; les facteurs X et II baissent beaucoup plus lentement.',
      gap: "L'écart est grand : le facteur le plus rapide a presque disparu, alors que plus de la moitié des facteurs X ou II peut encore circuler.",
      late: 'Les facteurs lents ont baissé à leur tour : ils sont à la moitié du départ ou au-dessous.',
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
      "Toutes les valeurs sont fictives. Le médicament associé est actif par lui-même, métabolisé par cette seule enzyme, et sa dose ne change pas. Simplification : sa concentration suit l'activité de l'enzyme sans délai. Seule l'allure vient de la leçon : l'induction s'installe et disparaît lentement, l'inhibition agit vite. L'échelle de temps est raccourcie.",
    describe: {
      reading:
        "Au jour {t} : l'activité de l'enzyme est à {a} % de son niveau de base, et la concentration du médicament associé à {c} % de son niveau de départ.",
      inducer: {
        intro: 'Un inducteur enzymatique est commencé au jour {start} et arrêté au jour {stop}.',
        before: "L'inducteur n'est pas encore commencé.",
        during:
          "L'induction s'installe lentement, parce qu'il faut fabriquer de nouvelles protéines : le métabolisme du médicament associé s'accélère et sa concentration baisse.",
        after:
          "L'inducteur est arrêté, mais l'activité de l'enzyme met du temps à revenir à son niveau de base, en réalité jusqu'à plusieurs semaines : la concentration du médicament associé remonte peu à peu.",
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
  firstPass: {
    yAxis: 'Quantité de médicament encore intacte (mg)',
    stages: [
      'Dose avalée',
      'Quantité résorbée',
      "Après les cellules de l'intestin",
      'Après le foie : circulation générale',
    ],
    controls: {
      absorbed: 'Part de la dose qui est résorbée',
      gut: "Part transformée dans les cellules de l'intestin",
      liver: 'Part transformée dans le foie',
    },
    readouts: {
      outAbsorbed: 'Résorbé',
      outGut: "Après l'intestin",
      outReach: 'Arrive intact dans la circulation générale',
      outF: 'Biodisponibilité',
    },
    legend: {
      left: 'Rectangle plein : ce qui reste intact',
      lost: "Rectangle vide à bord en tirets : ce qui a été perdu à cette étape",
    },
    formula: [
      'F = f_{1} \\times f_{2} \\times f_{3}',
    ],
    formulaNote:
      "f1 : part de la dose qui est résorbée ; f2 : part épargnée par les cellules de l'intestin ; f3 : part épargnée par le foie. Valeurs fictives, pour une dose avalée de 100 mg. Les pertes se suivent : chaque étape s'applique à ce que la précédente a laissé.",
    describe: {
      main: "Sur {dose} mg avalés, {absorbed} mg sont résorbés. Les cellules de l'intestin en transforment {gutLost} mg, puis le foie {liverLost} mg : {reach} mg arrivent intacts dans la circulation générale. La biodisponibilité est de {f} %.",
      large:
        "L'effet de premier passage est important : pour un tel médicament, la dose orale doit être nettement plus élevée que la dose intraveineuse.",
      none: "Sans effet de premier passage, seule une résorption incomplète réduit la biodisponibilité.",
    },
  },
  bioavailability: {
    xAxis: 'Temps après la prise (h)',
    yAxis: 'Concentration plasmatique (mg/L)',
    speeds: { slow: 'lente', medium: 'moyenne', fast: 'rapide' },
    controls: {
      f: 'Biodisponibilité orale',
      ka: "Vitesse d'absorption",
    },
    readouts: {
      outOralDose: 'Dose orale',
      outAucIv: 'ASC par voie intraveineuse',
      outAucOral: 'ASC par voie orale',
      outCmax: 'Concentration maximale (Cmax)',
      outTmax: 'Délai du pic (Tmax)',
      outCmaxRef: 'Concentration maximale, référence',
      outTmaxRef: 'Délai du pic, référence',
    },
    legend: {
      oral: {
        measure: 'Trait plein et surface colorée : voie orale, avec son aire sous la courbe',
        relay: 'Trait plein et surface colorée : voie orale, avec son aire sous la courbe',
        relative: 'Trait plein et surface colorée : forme étudiée, avec son aire sous la courbe',
        release: 'Trait plein et surface colorée : la forme telle que vous la réglez',
      },
      reference: {
        measure: 'Tirets : voie intraveineuse',
        relay: 'Tirets : voie intraveineuse',
        relative: 'Tirets : forme de référence, par la même voie',
        release: "Tirets : la forme telle qu'elle est conçue, à absorption lente",
      },
      peak: 'Point : pic de concentration de la courbe en trait plein',
    },
    formula: {
      measure: ['F = \\frac{ASC_{\\text{orale}} \\times \\text{dose}_{\\text{IV}}}{ASC_{\\text{IV}} \\times \\text{dose}_{\\text{orale}}}'],
      relay: ['\\text{dose}_{\\text{orale}} = \\frac{\\text{dose}_{\\text{IV}}}{F}'],
      relative: ['C(t) = \\frac{F \\times D \\times k_a}{V_d \\times (k_a - k_e)} \\left(e^{-k_e t} - e^{-k_a t}\\right)'],
      release: ['C(t) = \\frac{F \\times D \\times k_a}{V_d \\times (k_a - k_e)} \\left(e^{-k_e t} - e^{-k_a t}\\right)'],
    },
    formulaNote:
      "Valeurs fictives : dose intraveineuse 100 mg en injection rapide, volume de distribution 50 L, clairance 5 L/h. Modèle à un compartiment. Les aires sous la courbe sont calculées jusqu'à élimination complète, au-delà des 24 h du graphique.",
    describe: {
      measure:
        "La même dose de {ivDose} mg est donnée par voie intraveineuse et par voie orale. Biodisponibilité orale {f} % : l'aire sous la courbe est de {aucOral} mg·h/L par voie orale, contre {aucIv} mg·h/L par voie intraveineuse. Le rapport des deux aires redonne F.",
      relay:
        "Dose intraveineuse {ivDose} mg, biodisponibilité orale {f} % : la dose orale qui donne la même exposition est de {ivDose} / {fraction} = {oralDose} mg. Les deux aires sous la courbe sont égales, {aucOral} mg·h/L, mais les courbes n'ont pas la même forme.",
      relative:
        'Deux formes orales du même médicament fictif, à la même dose de {ivDose} mg. Forme de référence : biodisponibilité {fRef} %, pic de {cmaxRef} mg/L vers {tmaxRef} h. Forme étudiée : biodisponibilité {f} %, absorption {speed}, pic de {cmax} mg/L vers {tmax} h. Son aire sous la courbe vaut {ratio} % de celle de la référence.',
      same: 'La quantité absorbée et la vitesse sont les mêmes : les deux courbes se superposent.',
      release:
        "La même dose de {ivDose} mg du même médicament fictif. En tirets, la forme telle qu'elle est conçue, à absorption lente : pic de {cmaxRef} mg/L vers {tmaxRef} h. En trait plein, absorption {speed} : pic de {cmax} mg/L vers {tmax} h.",
      faster: 'Une résorption plus rapide donne un pic de concentration plus précoce et plus élevé.',
      asDesigned: 'Les deux courbes se superposent.',
      speed:
        "Absorption {speed} : le pic par voie orale est de {cmax} mg/L, vers {tmax} h. La vitesse d'absorption change la hauteur et le délai du pic, pas l'aire sous la courbe.",
    },
  },
  variability: {
    xAxis: 'Temps après la prise (h)',
    concentrationAxis: 'Concentration (mg/L)',
    effectAxis: "Effet (% de l'effet maximal)",
    controls: {
      cause: 'Ce qui diffère chez le second patient',
      level: 'Le second patient',
      profile: 'Profil du second patient',
    },
    options: {
      cause: {
        pk: 'Le devenir du médicament (cause pharmacocinétique)',
        pd: 'La réponse de la cible (cause pharmacodynamique)',
      },
      profile: {
        slow: 'Métaboliseur lent',
        intermediate: 'Métaboliseur intermédiaire',
        rapid: 'Métaboliseur rapide',
        ultrarapid: 'Métaboliseur ultrarapide',
      },
    },
    levels: {
      pk: ['élimine deux fois moins vite', 'élimine comme le patient de référence', 'élimine deux fois plus vite'],
      pd: ['est deux fois plus sensible', 'répond comme le patient de référence', 'est deux fois moins sensible'],
    },
    readouts: {
      outCRef: 'Concentration à 12 h, patient de référence',
      outC: 'Concentration à 12 h, second patient',
      outERef: 'Effet à 12 h, patient de référence',
      outE: 'Effet à 12 h, second patient',
    },
    legend: {
      second: 'Trait plein : second patient',
      reference: 'Tirets : patient de référence',
      cursor: 'Trait vertical : moment où les deux patients sont comparés',
    },
    formula: [
      'C(t) = \\frac{F \\times D \\times k_a}{V_d \\times (k_a - k_e)} \\left(e^{-k_e t} - e^{-k_a t}\\right)',
      'E = E_{max} \\times \\frac{C}{CE_{50} + C}',
    ],
    formulaNote:
      "Toutes les valeurs sont fictives. Patient de référence : dose orale unique de 100 mg, F = 1, k_a = 1 par heure, V_d = 50 L, clairance 5 L/h, E_max = 100 %, CE50 = 1 mg/L. Chez le second patient, seule la clairance ou seule la CE50 change. Clairances des profils, par rapport au métaboliseur rapide : lent, 10 fois plus basse ; intermédiaire, 2 fois plus basse ; ultrarapide, 3 fois plus haute. Seul l'ordre de grandeur du métaboliseur lent vient de la leçon.",
    describe: {
      pk: [
        'Les deux patients reçoivent la même dose de {dose} mg. Le second élimine le médicament deux fois moins vite : la cause est pharmacocinétique.',
        'Les deux patients reçoivent la même dose de {dose} mg et le second élimine le médicament comme le premier.',
        'Les deux patients reçoivent la même dose de {dose} mg. Le second élimine le médicament deux fois plus vite : la cause est pharmacocinétique.',
      ],
      pd: [
        'Les deux patients reçoivent la même dose de {dose} mg. Le second est deux fois plus sensible au médicament : la cause est pharmacodynamique.',
        'Les deux patients reçoivent la même dose de {dose} mg et le second y répond comme le premier.',
        'Les deux patients reçoivent la même dose de {dose} mg. Le second est deux fois moins sensible au médicament : la cause est pharmacodynamique.',
      ],
      profile: {
        slow: 'Même dose de {dose} mg chez un métaboliseur rapide, pris comme référence, et chez un métaboliseur lent, dont la clairance est ici 10 fois plus basse.',
        intermediate:
          'Même dose de {dose} mg chez un métaboliseur rapide, pris comme référence, et chez un métaboliseur intermédiaire.',
        rapid:
          "Même dose de {dose} mg chez deux métaboliseurs rapides : malgré ce nom, l'enzyme fonctionne normalement.",
        ultrarapid:
          'Même dose de {dose} mg chez un métaboliseur rapide, pris comme référence, et chez un métaboliseur ultrarapide, qui élimine beaucoup plus vite.',
      },
      concentration: {
        higher: 'Sa concentration monte plus haut et reste élevée plus longtemps : {at} h après la prise, {c} mg/L, contre {cRef} mg/L.',
        lower: 'Sa concentration monte moins haut et baisse plus vite : {at} h après la prise, {c} mg/L, contre {cRef} mg/L.',
        same: 'Les deux courbes de concentration sont les mêmes : {at} h après la prise, {c} mg/L.',
      },
      effect: {
        higher: "L'effet est alors plus fort : {e} % de l'effet maximal, contre {eRef} %.",
        lower: "L'effet est alors plus faible : {e} % de l'effet maximal, contre {eRef} %.",
        same: "L'effet est alors le même : {e} % de l'effet maximal.",
      },
    },
  },
  creatinine: {
    xAxis: 'Âge (années)',
    yAxis: 'Clairance de la créatinine estimée (mL/min)',
    units: { years: 'ans', kg: 'kg', creatinine: 'µmol/L', clearance: 'mL/min' },
    sexes: { male: 'Homme', female: 'Femme' },
    controls: {
      sex: 'Sexe',
      age: 'Âge',
      weight: 'Poids',
      creatinine: 'Créatininémie',
    },
    options: {
      sex: { male: 'Homme', female: 'Femme' },
    },
    readouts: {
      outClearance: 'Clairance de la créatinine estimée',
    },
    legend: {
      line: "Trait plein : l'estimation selon l'âge, à poids et créatininémie égaux",
      mark: 'Point : le patient fictif',
    },
    formula: ['CL_{cr} = K \\times \\frac{(140 - \\text{âge}) \\times \\text{poids}}{\\text{créatininémie}}'],
    formulaNote:
      "Formule de Cockcroft et Gault. Clairance en mL/min, âge en années, poids en kg, créatininémie en µmol/L. K = 1,23 pour l'homme. Pour la femme, la source de la leçon donne 1,04 et 1,05 : le schéma utilise 1,04. Patient fictif : ce schéma ne sert pas à adapter un traitement.",
    describe:
      "{sex} de {age} ans, {weight} kg, créatininémie {creatinine} µmol/L, K = {k} : la clairance de la créatinine est estimée à {clearance} mL/min. À poids et créatininémie égaux, l'estimation baisse quand l'âge augmente.",
  },
  doseCalc: {
    units: {
      mg: 'mg',
      g: 'g',
      mL: 'mL',
      kg: 'kg',
      h: 'h',
      min: 'min',
      percent: '%',
      mgPerMl: 'mg/mL',
      mgPerKg: 'mg/kg',
      mgPerH: 'mg/h',
      mLPerH: 'mL/h',
      dropsPerMin: 'gouttes/min',
    },
    about: '≈ {value}',
    duration: '{hours} h {minutes} min',
    barAxis: 'Volume (mL)',
    controls: {
      volume: {
        amount: "Quantité de médicament dans l'ampoule",
        ampoule: "Volume de l'ampoule",
        dose: 'Dose prescrite',
      },
      weight: {
        perKg: 'Dose prescrite par kg et par prise',
        weight: "Poids de l'enfant",
        strength: 'Concentration de la solution buvable',
      },
      percent: {
        percent: 'Concentration en pourcentage',
        ampoule: "Volume de l'ampoule",
      },
      dilution: {
        amount: "Quantité de médicament dans l'ampoule",
        ampoule: "Volume de l'ampoule",
        final: 'Volume final de la seringue',
      },
      flow: {
        syringe: 'Volume de la seringue',
        hours: 'Durée prescrite',
      },
      drip: {
        set: 'Matériel',
        bag: 'Volume de la poche',
        hours: 'Durée prescrite',
      },
      rate: {
        strength: 'Concentration dans la seringue',
        perHour: 'Dose prescrite par heure',
        syringe: 'Volume de la seringue',
      },
    },
    options: {
      set: {
        standard: 'Perfuseur, soluté isotonique : 20 gouttes par mL',
        blood: 'Transfuseur, sang : 15 gouttes par mL',
        precise: 'Perfuseur de précision, pédiatrie : 60 gouttes par mL',
      },
    },
    readouts: {
      volume: { outConcentration: "Concentration de l'ampoule", outVolume: 'Volume à prélever' },
      weight: { outDose: "Dose d'une prise", outVolume: 'Volume à donner à chaque prise' },
      percent: { outAmount: "Quantité de produit actif dans l'ampoule" },
      dilution: { outAdded: 'Volume de soluté à ajouter', outConcentration: 'Concentration finale' },
      flow: { outFlow: 'Débit' },
      drip: { outMinutes: 'Durée en minutes', outDrops: 'Débit' },
      rate: { outFlow: 'Débit à régler', outDuration: 'Durée de la seringue' },
    },
    legend: {
      whole: {
        volume: "Cadre en tirets : le volume de l'ampoule",
        weight: 'Cadre en tirets : une échelle de 0 à 30 mL',
        percent: 'Cadre en tirets : 100 mL de produit',
        dilution: 'Cadre en tirets : la seringue une fois complétée',
        flow: 'Cadre en tirets : le volume de la seringue',
        drip: 'Cadre en tirets : le volume de la poche',
        rate: 'Cadre en tirets : le volume de la seringue',
      },
      part: {
        volume: 'Partie pleine : le volume à prélever',
        weight: "Partie pleine : le volume d'une prise",
        percent: "Partie pleine : le volume de l'ampoule",
        dilution: "Partie pleine : le volume de l'ampoule de médicament",
        flow: 'Partie pleine : ce qui passe en une heure',
        drip: 'Partie pleine : ce qui passe en une heure',
        rate: 'Partie pleine : ce qui passe en une heure',
      },
    },
    formula: {
      volume: ["V = \\frac{\\text{dose prescrite} \\times \\text{volume de l'ampoule}}{\\text{quantité dans l'ampoule}}"],
      weight: [
        '\\text{dose par prise} = \\text{dose par kg} \\times \\text{poids}',
        'V = \\frac{\\text{dose par prise}}{\\text{concentration}}',
      ],
      percent: ['\\text{quantité (g)} = \\frac{x \\times \\text{volume (mL)}}{100}'],
      dilution: [
        'V_{\\text{soluté}} = V_{\\text{final}} - V_{\\text{ampoule}}',
        'C_{\\text{finale}} = \\frac{\\text{quantité}}{V_{\\text{final}}}',
      ],
      flow: ['\\text{débit (mL/h)} = \\frac{\\text{volume (mL)}}{\\text{durée (h)}}'],
      drip: ['\\text{gouttes/min} = \\frac{\\text{mL} \\times \\text{gouttes par mL}}{\\text{minutes}}'],
      rate: [
        '\\text{débit (mL/h)} = \\frac{\\text{dose (mg/h)}}{\\text{concentration (mg/mL)}}',
        '\\text{durée (h)} = \\frac{\\text{volume (mL)}}{\\text{débit (mL/h)}}',
      ],
    },
    formulaNote:
      "Exercice sur une prescription inventée : ce schéma ne donne aucune dose à administrer. Les résultats sont arrondis au centième, les gouttes et les minutes à l'unité ; un 5 final est arrondi vers le haut.",
    describe: {
      volume:
        "Ampoule de {amount} mg dans {ampoule} mL, soit {concentration} mg par mL. Pour une dose prescrite de {dose} mg, le volume à prélever est de {volume} mL. Le cadre représente l'ampoule ; la partie pleine, le volume à prélever.",
      weight:
        "{perKg} mg par kg pour un enfant de {weight} kg : la dose d'une prise est de {dose} mg. Avec une solution à {strength} mg par mL, le volume à donner à chaque prise est de {volume} mL.",
      percent:
        "Un produit à {percent} % contient {percent} g pour 100 mL. Une ampoule de {ampoule} mL en contient donc {grams} g. Le cadre représente 100 mL ; la partie pleine, l'ampoule.",
      dilution:
        "Ampoule de {amount} mg dans {ampoule} mL, soit {before} mg par mL. On complète à {final} mL : il faut ajouter {added} mL de soluté. La quantité de médicament ne change pas, et la concentration finale est de {concentration} mg par mL.",
      flow: 'Une seringue de {syringe} mL doit passer en {hours} h : le débit est de {flow} mL par heure. La partie pleine représente ce qui passe en une heure.',
      drip: "{set}. Une poche de {bag} mL doit passer en {hours} h, soit {minutes} min : le débit est d'environ {drops} gouttes par minute.",
      rate: 'Seringue de {syringe} mL à {strength} mg par mL, prescription de {perHour} mg par heure : le débit à régler est de {flow} mL par heure, et la seringue dure {duration}.',
    },
  },
  riskGrid: {
    points: '{value} pour 100',
    controls: {
      baseline: 'Risque sans traitement',
      reduction: 'Réduction relative du risque',
    },
    readouts: {
      outTreated: 'Risque avec traitement',
      outRelative: 'Réduction relative (RRR)',
      outAbsolute: 'Réduction absolue (RRA)',
      outNnt: 'Nombre de sujets à traiter (NST)',
    },
    legend: {
      event: "Disque plein : a l'événement malgré le traitement",
      spared: "Disque épais et clair : l'événement est évité grâce au traitement",
      free: "Petit cercle fin : n'aurait pas eu l'événement, même sans traitement",
    },
    formula: [
      'RRA = R_{\\text{sans}} - R_{\\text{avec}}',
      'RRR = \\frac{RRA}{R_{\\text{sans}}}',
      'NST = \\frac{1}{RRA}',
    ],
    formulaNote:
      "Essai inventé. Le nombre de sujets à traiter est arrondi à l'entier supérieur. Le dessin compte des personnes en moyenne : on ne sait jamais laquelle a évité l'événement.",
    describe:
      "100 personnes traitées. Événements sans traitement : {baseline}. Avec le traitement : {treated}. Événements évités : {spared}. Le risque baisse de {reduction} % en valeur relative, mais de {spared} pour 100 en valeur absolue. Pour les {unchanged} autres, le traitement ne change rien à cet événement. Il faut traiter {nnt} personnes pour en éviter un.",
  },
  trialInterval: {
    points: '{value} points',
    range: 'de {low} à {high}',
    xAxis: "Baisse du risque sous traitement (points de pourcentage) ; à gauche de 0, le traitement fait moins bien",
    controls: {
      size: 'Personnes dans chaque groupe',
      effect: 'Baisse observée',
    },
    readouts: {
      outEffect: 'Baisse observée',
      outInterval: 'Intervalle de confiance à 95 %',
    },
    legend: {
      point: "Point : la baisse observée dans l'essai",
      interval: 'Trait plein : intervalle de confiance à 95 %',
      none: 'Tirets : 0, aucune différence',
      relevance: 'Pointillés : 5 points, seuil choisi ici pour dire que la baisse compte pour les patients',
    },
    formula: [
      'IC_{95} = d \\pm 1{,}96 \\times \\sqrt{\\frac{p_1(1-p_1)}{n} + \\frac{p_2(1-p_2)}{n}}',
    ],
    formulaNote:
      "Essai inventé : l'événement touche 20 % des personnes du groupe témoin. d : différence observée ; p1 et p2 : risque dans chaque groupe ; n : personnes par groupe. Le seuil de 5 points est fictif : dans un vrai essai, il se discute maladie par maladie.",
    describe:
      "{size} personnes par groupe. L'événement touche {control} % des témoins et {treated} % des personnes traitées, soit {effect} points de moins. Intervalle de confiance à 95 % : de {low} à {high} points.",
    verdicts: {
      unsure:
        "Il contient 0 : la différence n'est pas statistiquement significative. L'essai ne prouve pas l'effet, et il ne prouve pas non plus l'absence d'effet.",
      small:
        "Il ne contient pas 0 : la différence est statistiquement significative. Mais tout l'intervalle est sous {relevance} points : la baisse est trop petite pour compter, selon le seuil choisi.",
      possible:
        "Il ne contient pas 0 : la différence est statistiquement significative. Mais il passe de part et d'autre du seuil de {relevance} points : la baisse compte peut-être, ce n'est pas certain.",
      relevant:
        "Il ne contient pas 0, et il est tout entier au-dessus du seuil de {relevance} points : la différence est statistiquement significative et compte pour les patients, selon le seuil choisi.",
    },
  },
  doseDrill: {
    choose: 'Types de calcul',
    chooseOne: 'Cochez au moins un type de calcul.',
    start: 'Commencer la série',
    kinds: {
      injection: {
        title: 'Une injection',
        prescription:
          'Médicament fictif A : {dose} mg en injection sous-cutanée, une fois. L\'ampoule contient {amount} mg dans {ampoule} mL.',
        steps: {
          volume: {
            ask: 'Quel volume prélevez-vous, en mL ?',
            solution:
              '{amount} mg sont dans {ampoule} mL. Pour {dose} mg : {dose} × {ampoule} ÷ {amount} = {volume} mL. Il en faut moins qu\'une ampoule : c\'est logique, la dose est plus petite.',
          },
        },
      },
      tablets: {
        title: 'Des comprimés',
        prescription:
          'Médicament fictif B : {grams} g par jour par la bouche, en {intakes} prises égales, pendant {days} jours. Les comprimés sont à {strength} mg, on peut les couper en deux, et la boîte en contient {box}.',
        steps: {
          perIntake: {
            ask: 'Combien de mg à chaque prise ?',
            solution:
              '1 g = 1 000 mg. {grams} g par jour, partagés en {intakes} prises : {grams} × 1 000 ÷ {intakes} = {perIntake} mg.',
          },
          tablets: {
            ask: 'Combien de comprimés à chaque prise ?',
            solution:
              'Un comprimé apporte {strength} mg. {perIntake} ÷ {strength} = {tablets}.',
          },
          total: {
            ask: 'Combien de comprimés pour tout le traitement ?',
            solution:
              '{tablets} par prise × {intakes} prises × {days} jours = {total} comprimés.',
          },
          boxes: {
            ask: 'Combien de boîtes entières faut-il ?',
            solution:
              '{total} ÷ {box}, arrondi à la boîte au-dessus : {boxes}.',
          },
        },
      },
      child: {
        title: 'La dose d\'un enfant',
        prescription:
          'Médicament fictif C, solution buvable à {strength} mg/mL : {perKg} mg/kg par jour, en {intakes} prises égales. L\'enfant pèse {weight} kg.',
        steps: {
          daily: {
            ask: 'Quelle dose par jour, en mg ?',
            solution:
              '{perKg} mg pour chaque kilo : {perKg} × {weight} = {daily} mg par jour.',
          },
          perIntake: {
            ask: 'Quelle dose par prise, en mg ?',
            solution:
              '{daily} ÷ {intakes} prises = {perIntake} mg par prise.',
          },
          volume: {
            ask: 'Quel volume par prise, en mL ?',
            solution:
              '1 mL apporte {strength} mg. Il faut {perIntake} mg : {perIntake} ÷ {strength} = {volume} mL.',
          },
        },
      },
      percent: {
        title: 'Un pourcentage',
        prescription:
          'Électrolyte fictif D : {grams} g à ajouter dans une poche. Les ampoules contiennent {ampoule} mL à {percent} %.',
        steps: {
          inAmpoule: {
            ask: 'Combien de grammes dans une ampoule ?',
            solution:
              '{percent} % veut dire {percent} g dans 100 mL. Dans {ampoule} mL : {percent} × {ampoule} ÷ 100 = {inAmpoule} g.',
          },
          volume: {
            ask: 'Quel volume prélevez-vous, en mL ?',
            solution:
              '{percent} g sont dans 100 mL. Pour {grams} g : {grams} × 100 ÷ {percent} = {volume} mL.',
          },
          ampoules: {
            ask: 'Combien d\'ampoules ouvrez-vous ?',
            solution:
              '{volume} ÷ {ampoule}, arrondi à l\'ampoule au-dessus : {ampoules}.',
          },
        },
      },
      powder: {
        title: 'Une poudre à dissoudre',
        prescription:
          'Médicament fictif E : {dose} mg dans une poche, à passer en {minutes} minutes. Le flacon contient {vial} g de poudre. Une fois la poudre dissoute, la solution fait {solvent} mL en tout. La poche prête à passer contient {bag} mL en tout.',
        steps: {
          strength: {
            ask: 'Combien de mg dans 1 mL de la solution du flacon ?',
            solution:
              '{vial} g = {vial} × 1 000 mg, dans {solvent} mL. On divise par {solvent} : {strength} mg dans 1 mL.',
          },
          volume: {
            ask: 'Quel volume de solution prélevez-vous dans le flacon, en mL ?',
            solution:
              '1 mL apporte {strength} mg. Il faut {dose} mg : {dose} ÷ {strength} = {volume} mL.',
          },
          perHour: {
            ask: 'Quel débit réglez-vous sur la pompe, en mL/h ?',
            solution:
              '{bag} mL passent en {minutes} minutes. Une heure fait 60 minutes : {bag} × 60 ÷ {minutes} = {perHour} mL/h.',
          },
        },
      },
      drip: {
        title: 'Une perfusion au goutte-à-goutte',
        prescription:
          'Soluté : {bag} mL à passer en {hours} h. Le perfuseur donne 20 gouttes par mL.',
        steps: {
          perHour: {
            ask: 'Quel débit, en mL/h, arrondi à l\'unité ?',
            solution:
              '{bag} ÷ {hours} ≈ {perHour} mL/h.',
          },
          drops: {
            ask: 'Combien de gouttes par minute, arrondi à l\'unité ?',
            solution:
              'Nombre de gouttes : {bag} × 20. Nombre de minutes : {hours} × 60. Le premier divisé par le second : ≈ {drops} gouttes/min. On calcule avec {bag} mL, pas avec le débit déjà arrondi.',
          },
        },
      },
      remaining: {
        title: 'Une perfusion en retard',
        prescription:
          'Soluté : {bag} mL à passer en {hours} h. Après {elapsed} h, la perfusion s\'arrête pendant {pause} h. Le médecin demande de finir à l\'heure prévue au départ, avec un débit plus rapide.',
        steps: {
          perHour: {
            ask: 'Quel était le débit de départ, en mL/h ?',
            solution:
              '{bag} ÷ {hours} = {perHour} mL/h.',
          },
          left: {
            ask: 'Quel volume reste-t-il dans la poche au moment de l\'arrêt, en mL ?',
            solution:
              '{perHour} × {elapsed} sont déjà passés. {bag} moins ce volume = {left} mL.',
          },
          newRate: {
            ask: 'Quel nouveau débit, en mL/h ?',
            solution:
              'Temps restant : {hours} − {elapsed} − {pause} heures. {left} divisé par ce temps = {newRate} mL/h. On n\'accélère jamais une perfusion sans accord : certains produits ne le permettent pas.',
          },
        },
      },
      units: {
        title: 'Des unités internationales',
        prescription:
          'Médicament fictif F : {daily} UI sur 24 h, à la seringue électrique. Le flacon contient 25 000 UI dans 5 mL. On met la dose des 24 heures dans la seringue, puis on complète à {syringe} mL avec du sérum physiologique. La seringue passe en 24 h.',
        steps: {
          drawn: {
            ask: 'Quel volume prélevez-vous dans le flacon, en mL ?',
            solution:
              '25 000 ÷ 5 = 5 000 UI dans 1 mL. {daily} ÷ 5 000 = {drawn} mL.',
          },
          unitsPerHour: {
            ask: 'Combien d\'UI par heure ?',
            solution:
              '{daily} ÷ 24 = {unitsPerHour} UI/h.',
          },
          flow: {
            ask: 'Quel débit, en mL/h ?',
            solution:
              '{syringe} mL en 24 h : {syringe} ÷ 24 = {flow} mL/h.',
          },
        },
      },
      syringe: {
        title: 'Une seringue électrique',
        prescription:
          'Médicament fictif G : {perHour} mg par heure. L\'ampoule contient {amount} mg dans {ampoule} mL. On met toute l\'ampoule dans la seringue, puis on complète à {final} mL.',
        steps: {
          added: {
            ask: 'Quel volume de solvant ajoutez-vous, en mL ?',
            solution:
              '{final} mL en tout, dont {ampoule} viennent de l\'ampoule : {final} − {ampoule} = {added} mL.',
          },
          strength: {
            ask: 'Quelle est la concentration dans la seringue, en mg/mL ?',
            solution:
              '{amount} mg dans {final} mL : {amount} ÷ {final} = {strength} mg dans 1 mL.',
          },
          flow: {
            ask: 'Quel débit, en mL/h ?',
            solution:
              '1 mL apporte {strength} mg. Il faut {perHour} mg par heure : {perHour} ÷ {strength} = {flow} mL/h.',
          },
          hours: {
            ask: 'Combien d\'heures dure la seringue ?',
            solution:
              '{final} mL à {flow} mL/h : {final} ÷ {flow} = {hours} h.',
          },
        },
      },
      microgram: {
        title: 'Des microgrammes par kg et par minute',
        prescription:
          'Médicament fictif H : {perKgMin} µg/kg/min. Le patient pèse {weight} kg. La seringue contient {amount} mg dans {final} mL en tout.',
        steps: {
          mgPerHour: {
            ask: 'Quelle dose par heure, en mg/h ?',
            solution:
              'Par minute : {perKgMin} × {weight} µg. Par heure : × 60. Puis ÷ 1 000 pour passer des µg aux mg. {perKgMin} × {weight} × 60 ÷ 1 000 = {mgPerHour} mg/h.',
          },
          strength: {
            ask: 'Quelle est la concentration dans la seringue, en mg/mL ?',
            solution:
              '{amount} ÷ {final} = {strength} mg dans 1 mL.',
          },
          flow: {
            ask: 'Quel débit, en mL/h ?',
            solution:
              '1 mL apporte {strength} mg. {mgPerHour} ÷ {strength} = {flow} mL/h.',
          },
        },
      },
    },
    slips: {
      right: 'Exact.',
      'tenfold-high':
        'Votre résultat est au moins 10 fois trop grand : une virgule ou une conversion. C\'est l\'erreur la plus dangereuse.',
      'tenfold-low': 'Votre résultat est au moins 10 fois trop petit : une virgule ou une conversion.',
      sixty: 'Il y a un facteur 60 : des heures et des minutes mélangées.',
      other: 'Ce n\'est pas le bon résultat.',
      unreadable: 'Saisissez seulement le nombre, sans unité ni texte.',
    },
    expected: 'Réponse attendue : {value}.',
    counter: 'Prescription {n} sur {total}',
    check: 'Valider',
    next: 'Prescription suivante',
    finish: 'Voir le bilan',
    yourAnswer: 'Votre réponse',
    answerAll: 'Répondez à toutes les questions de la prescription avant de valider.',
    summary: '{right} prescriptions sans erreur sur {total}.',
    summaryOne: '{right} prescription sans erreur sur {total}.',
    allRight: 'Aucune erreur. Refaites la série : les nombres changent à chaque fois.',
    toRedo: 'À retravailler',
    again: 'Nouvelle série',
    againMissed: 'Refaire les types manqués',
  },
  explorer: {
    choose: 'Choisir',
    drugOff: 'Sans médicament',
    drugOn: 'Avec médicament',
    drugLegend: 'Dans le dessin',
  },
};

export type Strings = typeof fr;
