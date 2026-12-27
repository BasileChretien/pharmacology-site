// What the page "À propos" (/a-propos/) says that depends on a decision of Basile or on the lessons.
// A null is a decision not taken yet: the page lists it as open and never presents it as settled.
import { PRIVACY, punctuated } from './privacy';
import type { ReviewStatus } from './review';

export interface AboutFacts {
  author: string;
  /** Published contact address, the same as on the privacy page. */
  contact: string | null;
  /** The licence of the lessons (texts, cards, questions and diagrams), once confirmed. */
  licence: { name: string; url: string } | null;
  /**
   * 'non-professional' only once Basile confirms that he publishes the site as such and that the
   * host holds his identity: law 2004-575, article 1-1, II, then asks for the host alone. A
   * professional publisher must give a home address and a telephone number instead.
   */
  publisher: 'non-professional' | null;
  /** The author's statement on their links with companies that sell health products. */
  interests: string | null;
}

export const ABOUT: AboutFacts = {
  author: PRIVACY.controller,
  contact: PRIVACY.contact,
  // Confirmed by Basile on 2026-12-27.
  licence: { name: 'CC BY-NC-SA 4.0', url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/deed.fr' },
  publisher: null,
  interests: null,
};

/** The host, as named in its privacy statement (docs.github.com, version of 27 April 2026). */
export const HOST = {
  name: 'GitHub, Inc.',
  address: '88 Colin P. Kelly Jr. St., San Francisco, CA 94107, États-Unis',
} as const;

/** What a downloaded file says about the lesson it comes from, so that it can be cited without the site. */
export interface LessonCredit {
  author: string;
  licence: AboutFacts['licence'];
  /** Public address of the lesson; null when the build has none (SITE_URL unset). */
  url: string | null;
}

export function lessonCredit(slug: string, site: URL | undefined, base: string, facts: AboutFacts = ABOUT): LessonCredit {
  return {
    author: facts.author,
    licence: facts.licence,
    url: site ? new URL(`${base}lecons/${slug}/`, site).href : null,
  };
}

export function openAboutPoints(facts: AboutFacts): string[] {
  return punctuated([
    facts.contact === null && "l'adresse de contact",
    facts.licence === null && 'la licence, qui dira comment réutiliser les leçons',
    facts.publisher === null && "les mentions légales de l'éditeur",
    facts.interests === null && "la déclaration des liens d'intérêts de l'auteur",
  ]);
}

export function publisherText(facts: AboutFacts): string {
  return facts.publisher === 'non-professional'
    ? `${facts.author} édite ce site à titre non professionnel. Comme la loi le permet dans ce cas (loi n° 2004-575 du 21 juin 2004, article 1-1), seules les coordonnées de l'hébergeur sont publiées.`
    : `${facts.author} édite ce site à titre personnel. Les autres mentions exigées de l'éditeur ne sont pas encore fixées : elles seront publiées ici avant l'ouverture du site aux étudiants.`;
}

export function interestsText(facts: AboutFacts): string {
  return (
    facts.interests ??
    "L'auteur n'a pas encore publié sa déclaration de liens d'intérêts avec les entreprises de santé. Elle figurera ici avant l'ouverture du site aux étudiants."
  );
}

const lessonCount = (n: number): string => `${n} leçon${n > 1 ? 's' : ''}`;

/** How far the review has got, counted from the lessons this build shows. */
export function reviewText(statuses: readonly ReviewStatus[]): string {
  if (statuses.length === 0) {
    return "Aucune leçon n'est encore publiée : toutes attendent la relecture de l'auteur.";
  }
  const peer = statuses.filter((status) => status === 'peer-checked').length;
  const read = statuses.filter((status) => status !== 'drafted').length;
  const shown = `Cette version du site montre ${lessonCount(statuses.length)}.`;
  if (read === 0) {
    return `${shown} Aucune n'a encore été relue par l'auteur : ce sont des brouillons, à ne pas utiliser pour réviser.`;
  }
  const byAuthor = `L'auteur en a relu ${read}`;
  const byPeer = peer === 0 ? "aucune n'a encore été relue par un confrère" : `un confrère en a relu ${peer}`;
  const left = statuses.length - read;
  const drafts =
    left === 0
      ? ''
      : ` ${left === 1 ? 'La dernière est un brouillon' : `Les ${left} autres sont des brouillons`}, à ne pas utiliser pour réviser.`;
  return `${shown} ${byAuthor} ; ${byPeer}.${drafts}`;
}
