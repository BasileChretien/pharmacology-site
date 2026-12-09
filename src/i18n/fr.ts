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
  explorer: {
    choose: 'Choisir',
    drugOff: 'Sans médicament',
    drugOn: 'Avec médicament',
    drugLegend: 'Dans le dessin',
  },
};

export type Strings = typeof fr;
