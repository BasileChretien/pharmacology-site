import { describe, expect, it } from 'vitest';
import {
  buildExamQueue,
  clearPlan,
  daysUntil,
  EXAM_KEY,
  FINAL_DAYS,
  loadPlan,
  localDay,
  newCardsToday,
  planLabel,
  readPlan,
  savePlan,
  type ExamPlan,
} from '../src/lib/exam';
import type { DeckCard } from '../src/lib/queue';
import { newProgress, review, type CardProgress, type Progress } from '../src/lib/srs';

// Local time on purpose: the plan's day is the reader's own.
const now = new Date(2026, 11, 10, 10, 0);
const days = (n: number): Date => new Date(now.getTime() + n * 86_400_000);
const isoDay = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plan = (inDays: number, lessons = ['l1']): ExamPlan => ({ lessons, date: isoDay(days(inDays)) });

function card(id: string, over: Partial<DeckCard> = {}): DeckCard {
  return {
    id,
    lesson: 'l1',
    lessonTitle: 'Leçon 1',
    tier: 1,
    tracks: ['all'],
    front: `Q ${id}`,
    back: `R ${id}`,
    sources: [],
    ...over,
  };
}

/** Seen for the first time on `first`, last reviewed on `last`, due on `due`. */
function seen(first: Date, last: Date, due: Date): CardProgress {
  return {
    ...review(newProgress(first), 'good', first),
    lastReviewAt: last.toISOString(),
    dueAt: due.toISOString(),
  };
}

function memoryStore(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  } as Storage;
}

describe('the exam day', () => {
  it('reads a date and refuses what is not one', () => {
    expect(localDay('2026-12-24')?.getDate()).toBe(24);
    expect(localDay('2026-02-31')).toBeNull();
    expect(localDay('24/12/2026')).toBeNull();
  });

  it('counts whole days, whatever the hour', () => {
    expect(daysUntil(plan(0), now)).toBe(0);
    expect(daysUntil(plan(14), now)).toBe(14);
    expect(daysUntil(plan(1), new Date(2026, 11, 10, 23, 59))).toBe(1);
    expect(daysUntil(plan(-2), now)).toBe(-2);
  });
});

describe('new cards per day', () => {
  it('spreads the unseen cards over the days before the last ones', () => {
    expect(newCardsToday(100, 10 + FINAL_DAYS)).toBe(10);
    expect(newCardsToday(101, 10 + FINAL_DAYS)).toBe(11);
  });

  it('gives everything at once when only the last days remain', () => {
    expect(newCardsToday(40, FINAL_DAYS)).toBe(40);
    expect(newCardsToday(40, 0)).toBe(40);
  });
});

describe('buildExamQueue', () => {
  const deck = [
    ...Array.from({ length: 20 }, (_, i) => card(`a${i}`, { tier: i < 10 ? 2 : 1 })),
    card('other', { lesson: 'l2' }),
  ];

  it('keeps the lessons of the exam and plans the new cards, fundamentals first', () => {
    const q = buildExamQueue(deck, {}, { track: '', plan: plan(10 + FINAL_DAYS), now });
    expect(q.perDay).toBe(2);
    expect(q.fresh.map((c) => c.id)).toEqual(['a10', 'a11']);
    expect(q.waiting).toBe(18);
    expect(q.locked).toBe(0);
    expect(q.session.map((c) => c.id)).toEqual(['a10', 'a11']);
  });

  it('does not offer more new cards once the share of the day is seen', () => {
    const today = seen(now, now, days(2));
    const progress: Progress = { a10: today, a11: today };
    const q = buildExamQueue(deck, progress, { track: '', plan: plan(10 + FINAL_DAYS), now });
    expect(q.perDay).toBe(2);
    expect(q.fresh).toEqual([]);
    expect(q.waiting).toBe(18);
  });

  it('ignores cards seen today in lessons outside the exam', () => {
    const progress: Progress = { other: seen(now, now, days(2)) };
    const q = buildExamQueue(deck, progress, { track: '', plan: plan(10 + FINAL_DAYS), now });
    expect(q.fresh).toHaveLength(2);
  });

  it('keeps the cards of the chosen track', () => {
    const mixed = [card('n', { tracks: ['infirmier'] }), card('m', { tracks: ['medecine'] })];
    const q = buildExamQueue(mixed, {}, { track: 'medecine', plan: plan(FINAL_DAYS), now });
    expect(q.fresh.map((c) => c.id)).toEqual(['m']);
  });

  it('leaves the cards of another track out of the last review and of the count of the day', () => {
    const mixed = [card('n', { tracks: ['infirmier'] }), card('m', { tracks: ['medecine'] })];
    const old: Progress = { n: seen(days(-20), days(-10), days(30)) };
    expect(buildExamQueue(mixed, old, { track: 'medecine', plan: plan(2), now }).last).toEqual([]);
    const today: Progress = { n: seen(now, now, days(2)) };
    const q = buildExamQueue(mixed, today, { track: 'medecine', plan: plan(FINAL_DAYS + 1), now });
    expect(q.fresh.map((c) => c.id)).toEqual(['m']);
  });

  it('starts the last days at midnight by the calendar', () => {
    const exam = days(2);
    const start = new Date(exam.getFullYear(), exam.getMonth(), exam.getDate() - FINAL_DAYS);
    const before = new Date(start.getTime() - 60_000);
    const progress: Progress = {
      a0: seen(days(-20), before, days(30)),
      a1: seen(days(-20), start, days(30)),
    };
    const q = buildExamQueue(deck, progress, { track: '', plan: plan(2), now });
    expect(q.last.map((c) => c.id)).toEqual(['a0']);
  });

  it('puts due cards first, as in any review', () => {
    const progress: Progress = { a0: seen(days(-9), days(-8), days(-1)) };
    const q = buildExamQueue(deck, progress, { track: '', plan: plan(10 + FINAL_DAYS), now });
    expect(q.due.map((c) => c.id)).toEqual(['a0']);
    expect(q.session[0]?.id).toBe('a0');
    expect(q.last).toEqual([]);
  });

  it('brings back, in the last days, a card not reviewed since they began', () => {
    const progress: Progress = {
      a0: seen(days(-20), days(-10), days(30)),
      a1: seen(days(-20), days(-1), days(30)),
    };
    const q = buildExamQueue(deck, progress, { track: '', plan: plan(2), now });
    // The last days began yesterday: a1 was reviewed inside them, a0 was not.
    expect(q.last.map((c) => c.id)).toEqual(['a0']);
    expect(q.session[0]?.id).toBe('a0');
    expect(q.fresh).toHaveLength(18);
  });

  it('brings no card back before the last days', () => {
    const progress: Progress = { a0: seen(days(-20), days(-10), days(30)) };
    const q = buildExamQueue(deck, progress, { track: '', plan: plan(FINAL_DAYS + 1), now });
    expect(q.last).toEqual([]);
  });
});

describe('the saved plan', () => {
  it('refuses a plan with no lesson or no real date', () => {
    expect(readPlan({ lessons: [], date: '2026-12-24' })).toBeNull();
    expect(readPlan({ lessons: ['l1'], date: 'demain' })).toBeNull();
    expect(readPlan('l1')).toBeNull();
    expect(readPlan({ lessons: ['l1', 'l1'], date: '2026-12-24' })?.lessons).toEqual(['l1']);
    expect(readPlan({ lessons: ['l1', 3], date: '2026-12-24' })).toEqual({
      lessons: ['l1'],
      date: '2026-12-24',
    });
  });

  it('is saved, read back and erased', () => {
    const store = memoryStore();
    expect(loadPlan(store)).toBeNull();
    expect(savePlan(store, plan(5))).toBe(true);
    expect(loadPlan(store)).toEqual(plan(5));
    clearPlan(store);
    expect(loadPlan(store)).toBeNull();
  });

  it('reads nothing from a stored value that is not a plan', () => {
    const store = memoryStore();
    store.setItem(EXAM_KEY, '{not json');
    expect(loadPlan(store)).toBeNull();
  });
});

describe('planLabel', () => {
  const deck = Array.from({ length: 20 }, (_, i) => card(`a${i}`));

  it('gives the days left, the lessons and the new cards of the day', () => {
    const q = buildExamQueue(deck, {}, { track: '', plan: plan(13), now });
    expect(planLabel(q, 1)).toBe("Partiel dans 13 jours · 1 leçon · 2 nouvelles cartes aujourd'hui.");
  });

  it('announces the last days and the cards never seen', () => {
    const q = buildExamQueue(deck, {}, { track: '', plan: plan(1), now });
    expect(planLabel(q, 3)).toBe(
      'Partiel dans 1 jour · 3 leçons · derniers jours : chaque carte repasse une fois, 20 jamais vues.',
    );
  });

  it('says so when every card has been seen', () => {
    const progress: Progress = Object.fromEntries(
      deck.map((c) => [c.id, seen(days(-5), days(-5), days(20))]),
    );
    const q = buildExamQueue(deck, progress, { track: '', plan: plan(13), now });
    expect(planLabel(q, 2)).toBe('Partiel dans 13 jours · 2 leçons · toutes les cartes ont été vues.');
  });
});
