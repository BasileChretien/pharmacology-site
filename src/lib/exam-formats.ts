// What each exam format is called, how it runs, and where its rules come from.
import type { ExamFormat } from './mock-exam-schema';
import type { ItemType } from './mock-exam';

interface FormatInfo {
  label: string;
  /** One question at a time, locked once validated. */
  progressive: boolean;
  rules: string[];
}

const MARKING =
  'Une seule réponse possible : tout ou rien. Plusieurs réponses : une erreur (bonne réponse oubliée, ou mauvaise cochée) laisse la moitié du point, deux erreurs un cinquième, trois erreurs rien. Nombre de réponses annoncé : chaque bonne réponse compte à parts égales. Réponse courte : une réponse incomplète peut valoir la moitié. Certaines propositions sont indispensables ou inacceptables : une seule faute sur elles met la question à zéro.';
const EDN_MARKING = `Cotation des EDN. ${MARKING}`;
const SITE_MARKING = `Questions à choix, cotées ici comme aux EDN. ${MARKING}`;
const LOCKED = 'Les questions arrivent une par une. Une réponse validée ne se change plus.';
const SELF_MARKING =
  "Vous écrivez votre réponse, puis vous la corrigez vous-même : cochez dans la grille ce qui s'y trouve vraiment. La grille est celle du site, pas celle d'un jury.";
const WHOLE_PAPER = "À l'examen, le sujet entier est sous vos yeux : lisez-le d'abord.";

export const FORMATS: Record<ExamFormat, FormatInfo> = {
  'questions-isolees': {
    label: 'Questions isolées',
    progressive: false,
    rules: ["Les questions sont indépendantes. Vous pouvez changer une réponse jusqu'à la fin.", EDN_MARKING],
  },
  'dossier-progressif': {
    label: 'Dossier progressif',
    progressive: true,
    rules: [LOCKED, EDN_MARKING],
  },
  exercice: {
    label: "Exercice d'application",
    progressive: true,
    rules: [
      "À l'internat en pharmacie, cinq exercices sont à faire en 2 heures, notés chacun sur 40 points.",
      LOCKED,
      WHOLE_PAPER,
      'Donnez les nombres seuls, sans unité.',
      SITE_MARKING,
    ],
  },
  'dossier-therapeutique': {
    label: 'Dossier thérapeutique et biologique',
    progressive: true,
    rules: [
      "À l'internat en pharmacie, cinq dossiers sont à faire en 3 heures, notés chacun sur 60 points.",
      LOCKED,
      WHOLE_PAPER,
      SELF_MARKING,
      SITE_MARKING,
    ],
  },
  dispensation: {
    label: 'Dispensation et suivi pharmaceutique',
    progressive: true,
    rules: [
      'Entraînement au certificat de synthèse et aux EPOS. Leur forme exacte dépend de votre faculté.',
      LOCKED,
      SELF_MARKING,
      SITE_MARKING,
    ],
  },
  'lecture-critique': {
    label: "Lecture critique d'article",
    progressive: true,
    rules: [
      'Aux EDN, chaque article donne 13 à 17 questions en 1 h 30. Ici, vous lisez seulement un résumé, et il est fictif.',
      LOCKED,
      EDN_MARKING,
    ],
  },
  ordonnance: {
    label: "Rédaction d'une ordonnance",
    progressive: true,
    rules: ["La forme de l'épreuve dépend de votre faculté ou de votre école.", LOCKED, SELF_MARKING, SITE_MARKING],
  },
  consultation: {
    label: 'Consultation avec prescription',
    progressive: true,
    rules: ["La forme de l'épreuve dépend de votre établissement.", LOCKED, SELF_MARKING, SITE_MARKING],
  },
  station: {
    label: 'Station de 8 minutes',
    progressive: false,
    rules: [
      'Aux ECOS nationaux, une station dure 8 minutes, lecture de la consigne comprise.',
      "À deux, c'est mieux : une personne lit la fiche du patient et répond. Seul, dites tout à voix haute.",
      SELF_MARKING,
    ],
  },
};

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
