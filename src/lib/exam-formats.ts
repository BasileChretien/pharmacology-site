// What each exam format is called, how it runs, and where its rules come from.
import type { ExamFormat } from './mock-exam-schema';
import type { ExamItem, ItemType } from './mock-exam';

interface FormatInfo {
  label: string;
  /** One question at a time, locked once validated. */
  progressive: boolean;
  rules: string[];
  /** Introduces the lines of `MARKING`, the rules taken from the EDN. */
  marking: string;
}

/** How the EDN mark each kind of question; a paper shows only the lines of the kinds it holds. */
const MARKING: readonly { applies: (item: MarkedItem) => boolean; text: string }[] = [
  { applies: (item) => item.type === 'qru', text: 'Une seule réponse possible : tout ou rien.' },
  {
    applies: (item) => item.type === 'qrm',
    text: 'Plusieurs réponses : une erreur (bonne réponse oubliée, ou mauvaise cochée) laisse la moitié du point, deux erreurs un cinquième, trois erreurs rien.',
  },
  {
    applies: (item) => ['qrp', 'qrp-longue', 'zone'].includes(item.type),
    text: 'Nombre de réponses annoncé : chaque bonne réponse compte à parts égales.',
  },
  { applies: hasPartial, text: 'Réponse courte : une réponse incomplète peut valoir la moitié.' },
  {
    applies: (item) => (item.options ?? []).some((option) => option.mark !== undefined),
    text: 'Certaines propositions sont indispensables ou inacceptables : une seule faute sur elles met la question à zéro.',
  },
];
/** Rules of the site or of one paper: they stay apart from the paragraph that quotes the EDN. */
const NUMERIC_MARKING = 'Réponse numérique : tout ou rien. Cette règle est celle du site.';
const EXACT_SHORT_ANSWER = "Réponse courte : tout ou rien dans cette épreuve, qui n'accepte pas de réponse incomplète.";
type MarkedItem = Pick<ExamItem, 'type' | 'options' | 'partial'>;

function hasPartial(item: MarkedItem): boolean {
  return item.type === 'qroc' && (item.partial ?? []).length > 0;
}

const EDN_MARKING = 'Cotation des EDN.';
const SITE_MARKING = "Ici, même cotation qu'aux EDN.";
const LOCKED = 'Les questions arrivent une par une. Une réponse validée ne se change plus.';
const SELF_MARKING =
  "Vous écrivez votre réponse, puis vous la corrigez vous-même : cochez dans la grille ce qui s'y trouve vraiment. La grille est celle du site, pas celle d'un jury.";
const WHOLE_PAPER = "À l'examen, le sujet entier est sous vos yeux : lisez-le d'abord.";

export const FORMATS: Record<ExamFormat, FormatInfo> = {
  'questions-isolees': {
    label: 'Questions isolées',
    progressive: false,
    rules: ["Les questions sont indépendantes. Vous pouvez changer une réponse jusqu'à la fin."],
    marking: EDN_MARKING,
  },
  'dossier-progressif': {
    label: 'Dossier progressif',
    progressive: true,
    rules: [LOCKED],
    marking: EDN_MARKING,
  },
  exercice: {
    label: "Exercice d'application",
    progressive: true,
    rules: [
      "À l'internat en pharmacie, cinq exercices sont à faire en 2 heures, notés chacun sur 40 points.",
      LOCKED,
      WHOLE_PAPER,
      'Donnez les nombres seuls, sans unité.',
    ],
    marking: SITE_MARKING,
  },
  'dossier-therapeutique': {
    label: 'Dossier thérapeutique et biologique',
    progressive: true,
    rules: [
      "À l'internat en pharmacie, cinq dossiers sont à faire en 3 heures, notés chacun sur 60 points.",
      LOCKED,
      WHOLE_PAPER,
      SELF_MARKING,
    ],
    marking: SITE_MARKING,
  },
  dispensation: {
    label: 'Dispensation et suivi pharmaceutique',
    progressive: true,
    rules: [
      'Entraînement au certificat de synthèse et aux EPOS. Leur forme exacte dépend de votre faculté.',
      LOCKED,
      SELF_MARKING,
    ],
    marking: SITE_MARKING,
  },
  'lecture-critique': {
    label: "Lecture critique d'article",
    progressive: true,
    rules: [
      'Aux EDN, chaque article donne 13 à 17 questions en 1 h 30. Ici, vous lisez seulement un résumé, et il est fictif.',
      LOCKED,
    ],
    marking: EDN_MARKING,
  },
  ordonnance: {
    label: "Rédaction d'une ordonnance",
    progressive: true,
    rules: ["La forme de l'épreuve dépend de votre faculté ou de votre école.", LOCKED, SELF_MARKING],
    marking: SITE_MARKING,
  },
  consultation: {
    label: 'Consultation avec prescription',
    progressive: true,
    rules: ["La forme de l'épreuve dépend de votre établissement.", LOCKED, SELF_MARKING],
    marking: SITE_MARKING,
  },
  station: {
    label: 'Station de 8 minutes',
    progressive: false,
    rules: [
      'Aux ECOS nationaux, une station dure 8 minutes, lecture de la consigne comprise.',
      "À deux, c'est mieux : une personne lit la fiche du patient et répond. Seul, dites tout à voix haute.",
      SELF_MARKING,
    ],
    marking: SITE_MARKING,
  },
};

/** The rules shown before a paper: those of its format, then the marking of the questions it holds. */
export function paperRules(format: ExamFormat, items: readonly MarkedItem[]): string[] {
  const { rules, marking } = FORMATS[format];
  const lines = MARKING.filter(({ applies }) => items.some(applies)).map(({ text }) => text);
  const holds = (type: ItemType): boolean => items.some((item) => item.type === type);
  return [
    ...rules,
    ...(lines.length > 0 ? [[marking, ...lines].join(' ')] : []),
    ...(holds('qroc') && !items.some(hasPartial) ? [EXACT_SHORT_ANSWER] : []),
    ...(holds('calcul') ? [NUMERIC_MARKING] : []),
  ];
}

export const ITEM_HINTS: Record<ItemType, (expected: number) => string> = {
  qru: () => 'Une seule réponse',
  qrm: () => 'Une ou plusieurs réponses',
  qrp: (n) => `${n} réponses attendues`,
  'qrp-longue': (n) => `${n} réponses attendues`,
  zone: (n) => `Pointez ${n} ligne${n > 1 ? 's' : ''}`,
  qroc: () => 'Réponse courte, 5 mots au plus',
  calcul: () => 'Réponse numérique : le nombre seul, sans unité',
  redaction: () => 'Réponse rédigée',
};
