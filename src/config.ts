// Site-wide constants. The name is a placeholder until one is chosen.
export const SITE_NAME = 'Pharmacologie';
export const SITE_TAGLINE = 'Apprendre la pharmacologie en la manipulant';
export const REPOSITORY_URL = 'https://github.com/BasileChretien/pharmacology-site';
export const TRACK_STORAGE_KEY = 'filiere';

export const REVIEW_LABELS = {
  drafted: 'Brouillon, non relu',
  'author-checked': "Relu par l'auteur",
  'peer-checked': 'Relu par un pair',
} as const;

export const LEVEL_LABELS = {
  'cycle-1': '1er cycle',
  'cycle-2': '2e cycle',
} as const;

export const STATUS_LABELS = {
  P: 'Vérifié dans le texte officiel',
  S: 'Source secondaire',
  U: 'À vérifier',
} as const;
