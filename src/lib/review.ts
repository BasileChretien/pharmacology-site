// Publish gate: a lesson goes live only once a named person has checked it
// and every card and question points to a source listed in the lesson.

export type ReviewStatus = 'drafted' | 'author-checked' | 'peer-checked';

export interface ReviewCheck {
  name: string;
  date: string | Date;
}

export interface Reviewable {
  review: {
    status: ReviewStatus;
    author_checked?: ReviewCheck;
    peer_checked?: ReviewCheck;
  };
  sources: ReadonlyArray<{ id: string }>;
}

export interface SourcedItem {
  id: string;
  sources: readonly string[];
}

// The reasons are in French: the lesson page shows them to readers of a review build.
export function publishProblems(lesson: Reviewable, items: readonly SourcedItem[]): string[] {
  const { status, author_checked, peer_checked } = lesson.review;
  const problems: string[] = [];

  if (status === 'drafted') problems.push('La leçon est encore un brouillon.');
  if (status !== 'drafted' && !author_checked) {
    problems.push(`Le statut « ${status} » exige une relecture de l'auteur, avec son nom.`);
  }
  if (status === 'peer-checked' && !peer_checked) {
    problems.push('Le statut « peer-checked » exige une relecture par un pair, avec son nom.');
  }
  if (lesson.sources.length === 0) problems.push('La leçon ne liste aucune source.');

  const known = new Set(lesson.sources.map((s) => s.id));
  for (const item of items) {
    if (item.sources.length === 0) problems.push(`${item.id} : aucune source.`);
    for (const ref of item.sources.filter((s) => !known.has(s))) {
      problems.push(`${item.id} : la source « ${ref} » est absente des sources de la leçon.`);
    }
  }
  return problems;
}

export function isPublishable(lesson: Reviewable, items: readonly SourcedItem[]): boolean {
  return publishProblems(lesson, items).length === 0;
}
