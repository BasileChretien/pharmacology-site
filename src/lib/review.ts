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

export function publishProblems(lesson: Reviewable, items: readonly SourcedItem[]): string[] {
  const { status, author_checked, peer_checked } = lesson.review;
  const problems: string[] = [];

  if (status === 'drafted') problems.push('The lesson is still a draft.');
  if (status !== 'drafted' && !author_checked) {
    problems.push(`Status "${status}" needs a named author check.`);
  }
  if (status === 'peer-checked' && !peer_checked) {
    problems.push('Status "peer-checked" needs a named peer check.');
  }
  if (lesson.sources.length === 0) problems.push('The lesson lists no source.');

  const known = new Set(lesson.sources.map((s) => s.id));
  for (const item of items) {
    if (item.sources.length === 0) problems.push(`${item.id} has no source.`);
    for (const ref of item.sources.filter((s) => !known.has(s))) {
      problems.push(`${item.id} cites "${ref}", which is not in the lesson's sources.`);
    }
  }
  return problems;
}

export function isPublishable(lesson: Reviewable, items: readonly SourcedItem[]): boolean {
  return publishProblems(lesson, items).length === 0;
}
