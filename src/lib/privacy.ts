// What the privacy page (/confidentialite/) says that depends on a decision or on the code.
// tests/privacy.test.ts holds the two lists to the code: a new table, or a storage key written
// as a KEY constant or passed as text to the storage, fails there until it is described here.

export interface MailProvider {
  name: string;
  /** Where it processes the messages, as a complement: "en France". */
  place: string;
  /** What it keeps and for how long, as a full sentence. */
  keeps: string;
  /** Its own page on the matter, which the two fields above are taken from. */
  policy: string;
}

export interface PrivacyFacts {
  /** The controller: who decides why and how the data are used. */
  controller: string;
  /** Published contact address. Null until Basile has created and given it. */
  contact: string | null;
  /** The service that sends the sign-in messages. Null until chosen. */
  mailProvider: MailProvider | null;
  /**
   * True only once supabase/migrations/20261225000000_unused_accounts.sql has been run on the
   * live database and its daily job seen there: the page then promises the deletion.
   */
  autoDeletion: boolean;
  /** True once the processing agreement with Supabase is confirmed. */
  processingAgreement: boolean;
  minimumAge: number;
  /** Date from which this version of the notice is published. */
  updated: string;
}

export const PRIVACY: PrivacyFacts = {
  controller: 'Basile Chrétien',
  // Forwarded by Name.com; a message arrived through it on 2026-12-30.
  contact: 'contact@pharmacocampus.app',
  // From Scaleway's page (`policy`), read on 2026-12-28: "Data retention" and "Data transfers".
  mailProvider: {
    name: 'Scaleway',
    place: 'en France',
    keeps:
      "Le contenu d'un message est effacé dès sa remise, ou après l'échec de l'envoi, et ses sauvegardes chiffrées au bout de 7 jours. Votre adresse e-mail, l'objet et la date de chaque message sont gardés tant que le site utilise ce service, même après la suppression du compte.",
    policy: 'https://www.scaleway.com/en/docs/transactional-email/reference-content/data-privacy/',
  },
  autoDeletion: true,
  // Part of Supabase's terms, without a separate signature, in the version that
  // applies to existing accounts from 2027-01-01 (read on 2026-12-30): not to publish before.
  processingAgreement: true,
  minimumAge: 15,
  updated: '2027-01-01',
};

export interface StoredItem {
  /** Storage keys or table names in the code. */
  names: readonly string[];
  /** The sentence on the page. */
  says: string;
}

/** What the site writes in the browser. */
export const DEVICE_ITEMS: readonly StoredItem[] = [
  {
    names: ['progression-v1'],
    says: 'votre progression : pour chaque carte commencée, ses dates et ses réglages de révision ;',
  },
  { names: ['partiel-v1'], says: 'votre partiel : sa date et les leçons cochées ;' },
  {
    names: ['filiere', 'mode-revision', 'theme'],
    says: 'vos réglages : filière, mode de révision, thème clair ou sombre ;',
  },
  {
    names: ['pharmaco:maj-plus-tard'],
    says: "le fait d'avoir fermé le message de mise à jour, jusqu'à la fermeture de l'onglet ;",
  },
  {
    names: ['parcours-compositions'],
    says: "les parcours que vous composez, jusqu'à la fermeture de l'onglet ;",
  },
  {
    names: ['compte-synchronise', 'compte-dernier'],
    says: "si vous synchronisez cet appareil : l'identifiant technique du compte synchronisé et du dernier compte utilisé ;",
  },
  {
    // Written by the Supabase library itself, under a name made from the project's address.
    names: ['sb-<project>-auth-token'],
    says: 'si vous êtes connecté : votre session, avec votre adresse e-mail ;',
  },
  {
    // The service worker's cache (see astro.config.mjs).
    names: ['service-worker-cache'],
    says: 'une copie des pages du site, pour les lire sans connexion.',
  },
];

/** What the server keeps for an account. */
export const SERVER_ITEMS: readonly StoredItem[] = [
  {
    names: ['auth.users', 'auth.sessions', 'account_activity'],
    says: "votre adresse e-mail, les dates de création du compte, de connexion et de dernière déconnexion et, pour chaque appareil connecté, l'adresse IP et le type de navigateur ;",
  },
  {
    names: ['progress'],
    says: "si vous synchronisez : pour chaque carte commencée, son identifiant, ses dates et ses réglages de révision, ainsi que la date du dernier envoi et le nombre d'envois. « Tout effacer », depuis un appareil connecté et synchronisé, en retire les cartes : il reste un enregistrement vide, avec sa date, jusqu'au prochain envoi ou à la suppression du compte. Un autre appareil synchronisé qui a encore ces cartes les renvoie ;",
  },
  {
    names: ['profiles', 'friend_codes'],
    says: 'si vous utilisez les défis : votre pseudonyme tiré au sort, sa date de création et votre code ami ;',
  },
  { names: ['friendships'], says: 'la liste de vos amis et la date de chaque amitié ;' },
  {
    names: ['duels'],
    says: 'pour chaque duel : les deux joueurs, la leçon, la filière, les questions, les réponses justes ou fausses de chacun, les dates de création et de réponse ;',
  },
  {
    names: ['friend_code_misses'],
    says: "si vous avez saisi des codes ami inconnus : leur nombre et l'heure du premier, pour empêcher de deviner un code.",
  },
];

/** How long an account is kept, without promising a deletion that nothing performs. */
export function retentionText(facts: PrivacyFacts): string {
  return facts.autoDeletion
    ? "Un compte sans activité depuis deux ans est supprimé automatiquement, avec tout ce qui lui est rattaché. Aucun message ne vous prévient avant. Pour le garder, il suffit de vous connecter ou, en étant connecté, d'ouvrir la page Défis ou, sur un appareil synchronisé, la page Révision."
    : "La durée retenue est de deux ans sans activité, mais la suppression automatique n'est pas encore en service : aujourd'hui, un compte inutilisé reste sur le serveur tant que vous ne le supprimez pas.";
}

/** The sentence on the contact; once there is an address, the page ends it with the link. */
export function contactText(facts: PrivacyFacts): string {
  return facts.contact
    ? 'Pour toute question sur vos données, écrivez à '
    : "L'adresse de contact n'est pas encore fixée. Elle sera publiée ici avant l'ouverture du site aux étudiants.";
}

/** What becomes of a message sent to the contact address; approved by Basile on 2026-12-30. */
export const CONTACT_MESSAGES =
  "Si vous écrivez à l'adresse de contact, votre adresse e-mail et votre message servent uniquement à vous répondre et, si vous signalez une erreur, à corriger le site (intérêt légitime, article 6, paragraphe 1, point f, du RGPD). Name.com transmet le message à une boîte Gmail (Google) ; ces deux services peuvent le traiter aux États-Unis, et déclarent adhérer au cadre de protection des données entre l'Union européenne et les États-Unis. Il est effacé au plus tard un an après le dernier échange.";

/** Where the two services say so, read on 2026-12-30. */
export const CONTACT_POLICIES = {
  forwarder: 'https://www.name.com/privacy-policy',
  mailbox: 'https://policies.google.com/privacy/frameworks?hl=fr',
} as const;

export function mailText(facts: PrivacyFacts): string {
  return facts.mailProvider
    ? `${facts.mailProvider.name} envoie les messages de connexion et reçoit pour cela votre adresse e-mail. Il les traite ${facts.mailProvider.place}.`
    : "Le service qui enverra les messages de connexion n'est pas encore choisi. Il recevra votre adresse e-mail et sera nommé ici avant l'ouverture. D'ici là, l'envoi passe par le service d'essai de Supabase.";
}

/** The points that are left, each with the punctuation of its place in a list. */
export function punctuated(points: ReadonlyArray<string | false>): string[] {
  return points
    .filter((point): point is string => point !== false)
    .map((point, i, all) => `${point}${i === all.length - 1 ? '.' : ' ;'}`);
}

/** What is still open, in the reader's words; empty once everything is settled. */
export function openPoints(facts: PrivacyFacts): string[] {
  return punctuated([
    facts.contact === null && "l'adresse de contact",
    facts.mailProvider === null && "le service d'envoi des messages de connexion",
    !facts.autoDeletion && 'la mise en service de la suppression automatique des comptes inutilisés',
    !facts.processingAgreement && "la confirmation de l'accord de traitement des données avec Supabase",
  ]);
}
