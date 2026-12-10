import { describe, expect, it } from 'vitest';
import {
  countDue,
  summarize,
  summarizeByLesson,
  summaryLabel,
} from '../src/lib/progress-summary';
import { newProgress, review, type CardProgress, type Progress } from '../src/lib/srs';

const now = new Date('2026-12-10T10:00:00Z');
const days = (n: number): Date => new Date(now.getTime() + n * 86_400_000);

/** Answered correctly until it counts as mastered. */
function mastered(dueAt: Date): CardProgress {
  const start = days(-60);
  let p = review(newProgress(start), 'good', start);
  for (let i = 0; i < 4; i += 1) p = review(p, 'good', new Date(p.dueAt));
  return { ...p, dueAt: dueAt.toISOString() };
}

/** Seen once and answered wrongly: started, not mastered. */
function learning(dueAt: Date): CardProgress {
  return { ...review(newProgress(now), 'again', now), dueAt: dueAt.toISOString() };
}

const card = (id: string, lesson: string, tracks: string[] = ['all']) => ({
  id,
  lesson,
  lessonTitle: `Leçon ${lesson}`,
  tracks,
});

const deck = [
  card('a/1', 'a'),
  card('a/2', 'a'),
  card('a/3', 'a', ['infirmier']),
  card('b/1', 'b', ['medecine']),
];
const progress: Progress = {
  'a/1': mastered(days(-1)),
  'a/2': learning(days(2)),
  'b/1': mastered(days(5)),
};

describe('summarize', () => {
  it('counts started, mastered and due cards', () => {
    expect(summarize(deck, progress, '', now)).toEqual({ total: 4, started: 3, mastered: 2, due: 1 });
  });

  it('counts only the cards of the chosen track', () => {
    expect(summarize(deck, progress, 'infirmier', now)).toEqual({
      total: 3,
      started: 2,
      mastered: 1,
      due: 1,
    });
  });

  it('counts a card due at this very moment as due', () => {
    expect(summarize([deck[0]!], { 'a/1': mastered(now) }, '', now).due).toBe(1);
  });

  it('ignores saved progress of a card that is not in the list', () => {
    expect(summarize([deck[1]!], progress, '', now).started).toBe(1);
  });
});

describe('summarizeByLesson', () => {
  it('gives one line per lesson, in the order of the deck', () => {
    const lines = summarizeByLesson(deck, progress, '', now);
    expect(lines.map((l) => [l.lesson, l.lessonTitle, l.total, l.started, l.due])).toEqual([
      ['a', 'Leçon a', 3, 2, 1],
      ['b', 'Leçon b', 1, 1, 0],
    ]);
  });

  it('leaves out a lesson with no card for the track', () => {
    expect(summarizeByLesson(deck, progress, 'infirmier', now).map((l) => l.lesson)).toEqual(['a']);
  });
});

describe('countDue', () => {
  it('counts the started cards whose date has passed, without the deck', () => {
    expect(countDue(progress, now)).toBe(1);
    expect(countDue(progress, days(3))).toBe(2);
    expect(countDue({}, now)).toBe(0);
  });
});

describe('summaryLabel', () => {
  it('says that nothing is started', () => {
    expect(summaryLabel({ total: 30, started: 0, mastered: 0, due: 0 })).toBe(
      '30 cartes de révision, aucune commencée.',
    );
  });

  it('gives the three counts, with singular and plural', () => {
    expect(summaryLabel({ total: 30, started: 12, mastered: 1, due: 3 })).toBe(
      '30 cartes de révision : 12 commencées, 1 maîtrisée, 3 à revoir maintenant.',
    );
    expect(summaryLabel({ total: 1, started: 1, mastered: 0, due: 0 })).toBe(
      '1 carte de révision : 1 commencée, 0 maîtrisée, 0 à revoir maintenant.',
    );
  });
});
