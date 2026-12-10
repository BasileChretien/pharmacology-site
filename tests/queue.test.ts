import { describe, expect, it } from 'vitest';
import { buildQueue, NEW_PER_DAY, type DeckCard, type QueueOptions } from '../src/lib/queue';
import { newProgress, review, type CardProgress, type Progress } from '../src/lib/srs';

const now = new Date('2026-12-04T10:00:00Z');
const minutes = (n: number): Date => new Date(now.getTime() + n * 60_000);
const days = (n: number): Date => new Date(now.getTime() + n * 86_400_000);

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

/** A card answered correctly until it counts as mastered, last reviewed long before `now`. */
function mastered(): CardProgress {
  const start = days(-60);
  let p = review(newProgress(start), 'good', start);
  for (let i = 0; i < 4; i += 1) p = review(p, 'good', new Date(p.dueAt));
  return p;
}

const options = (over: Partial<QueueOptions> = {}): QueueOptions => ({
  track: '',
  mode: 'guided',
  now,
  ...over,
});

describe('buildQueue: which cards a reader sees', () => {
  const deck = [
    card('a'),
    card('b', { tracks: ['infirmier'] }),
    card('c', { tracks: ['medecine', 'pharmacie'] }),
  ];

  it('offers every card when no track is chosen', () => {
    expect(buildQueue(deck, {}, options()).fresh.map((c) => c.id)).toEqual(['a', 'b', 'c']);
  });

  it('keeps shared cards and the chosen track only', () => {
    const q = buildQueue(deck, {}, options({ track: 'infirmier' }));
    expect(q.fresh.map((c) => c.id)).toEqual(['a', 'b']);
  });
});

describe('buildQueue: one lesson', () => {
  const deck = [card('a'), card('b', { lesson: 'l2' }), card('c', { lesson: 'l2' })];

  it('keeps the cards of the lesson asked for', () => {
    const q = buildQueue(deck, {}, options({ lesson: 'l2' }));
    expect(q.fresh.map((c) => c.id)).toEqual(['b', 'c']);
  });

  it('leaves due cards of other lessons out of the session', () => {
    const progress: Progress = { a: { ...mastered(), dueAt: days(-1).toISOString() } };
    const q = buildQueue(deck, progress, options({ lesson: 'l2' }));
    expect(q.due).toEqual([]);
    expect(q.nextDue).toBeNull();
  });

  it('counts the cards introduced today in other lessons against the daily limit', () => {
    const today = Array.from({ length: NEW_PER_DAY }, (_, i) => card(`t${i}`));
    const learning = { ...review(newProgress(now), 'good', now), dueAt: days(2).toISOString() };
    const progress: Progress = Object.fromEntries(today.map((c) => [c.id, learning]));
    const q = buildQueue([...today, ...deck], progress, options({ lesson: 'l2' }));
    expect(q.fresh).toEqual([]);
    expect(q.waiting).toBe(2);
  });

  it('counts the cards introduced today for another track against the daily limit', () => {
    const today = Array.from({ length: NEW_PER_DAY }, (_, i) => card(`t${i}`, { tracks: ['infirmier'] }));
    const learning = { ...review(newProgress(now), 'good', now), dueAt: days(2).toISOString() };
    const progress: Progress = Object.fromEntries(today.map((c) => [c.id, learning]));
    const q = buildQueue([...today, ...deck], progress, options({ track: 'medecine' }));
    expect(q.fresh).toEqual([]);
  });

  it('takes every lesson when none is asked for', () => {
    expect(buildQueue(deck, {}, options({ lesson: '' })).fresh).toHaveLength(3);
  });
});

describe('buildQueue: due and new cards', () => {
  it('puts due cards first, oldest due date first, then new cards', () => {
    const deck = [card('a'), card('b'), card('c')];
    const progress: Progress = {
      b: { ...mastered(), dueAt: days(-1).toISOString() },
      c: { ...mastered(), dueAt: days(-3).toISOString() },
    };
    const q = buildQueue(deck, progress, options());
    expect(q.due.map((c) => c.id)).toEqual(['c', 'b']);
    expect(q.fresh.map((c) => c.id)).toEqual(['a']);
    expect(q.session.map((c) => c.id)).toEqual(['c', 'b', 'a']);
  });

  it('leaves out cards that are not due yet and reports the next due date', () => {
    const due = days(3).toISOString();
    const q = buildQueue([card('a')], { a: { ...mastered(), dueAt: due } }, options());
    expect(q.session).toEqual([]);
    expect(q.nextDue).toBe(due);
  });

  it('shows a card in a learning step that is due within twenty minutes', () => {
    const learning = review(newProgress(now), 'again', now);
    expect(learning.scheduleStatus).toBe('learning');
    const soon: Progress = { a: { ...learning, dueAt: minutes(10).toISOString() } };
    const far: Progress = { a: { ...learning, dueAt: minutes(45).toISOString() } };
    expect(buildQueue([card('a')], soon, options()).due.map((c) => c.id)).toEqual(['a']);
    expect(buildQueue([card('a')], far, options()).due).toEqual([]);
  });

  it('shows new cards before a learning card that is not due yet', () => {
    const learning = review(newProgress(now), 'again', now);
    const progress: Progress = { a: { ...learning, dueAt: minutes(1).toISOString() } };
    const q = buildQueue([card('a'), card('b')], progress, options());
    expect(q.session.map((c) => c.id)).toEqual(['b', 'a']);
  });

  it('limits new cards per day in guided mode, counting those already introduced today', () => {
    const deck = Array.from({ length: NEW_PER_DAY + 5 }, (_, i) => card(`c${i}`));
    expect(buildQueue(deck, {}, options()).fresh).toHaveLength(NEW_PER_DAY);

    const learning = review(newProgress(now), 'good', now);
    const progress: Progress = { c0: { ...learning, dueAt: days(2).toISOString() } };
    const q = buildQueue(deck, progress, options());
    expect(q.fresh).toHaveLength(NEW_PER_DAY - 1);
    expect(q.waiting).toBe(5);
  });

  it('does not limit new cards in free mode', () => {
    const deck = Array.from({ length: NEW_PER_DAY + 5 }, (_, i) => card(`c${i}`));
    expect(buildQueue(deck, {}, options({ mode: 'free' })).fresh).toHaveLength(NEW_PER_DAY + 5);
  });
});

describe('buildQueue: tiers', () => {
  const deck = [
    card('t1a'),
    card('t1b'),
    card('t1c'),
    card('t1d'),
    card('t1e'),
    card('t3a', { tier: 3 }),
    card('other', { lesson: 'l2', tier: 3 }),
  ];
  const allMastered = (ids: string[]): Progress =>
    Object.fromEntries(ids.map((id) => [id, { ...mastered(), dueAt: days(30).toISOString() }]));

  it('locks a higher tier until the lower tiers of the same lesson are mastered', () => {
    const q = buildQueue(deck, {}, options());
    expect(q.fresh.map((c) => c.id)).not.toContain('t3a');
    expect(q.locked).toBe(1);
  });

  it('does not lock a tier when the lesson has no lower tier', () => {
    expect(buildQueue(deck, {}, options()).fresh.map((c) => c.id)).toContain('other');
  });

  it('unlocks the tier once four lower cards out of five are mastered', () => {
    const three = buildQueue(deck, allMastered(['t1a', 't1b', 't1c']), options());
    expect(three.fresh.map((c) => c.id)).not.toContain('t3a');
    const four = buildQueue(deck, allMastered(['t1a', 't1b', 't1c', 't1d']), options());
    expect(four.fresh.map((c) => c.id)).toContain('t3a');
    expect(four.locked).toBe(0);
  });

  it('judges mastery on the cards of the reader\'s own track', () => {
    const mixed = [card('x', { tracks: ['medecine'] }), card('y', { tier: 3, tracks: ['infirmier'] })];
    const q = buildQueue(mixed, {}, options({ track: 'infirmier' }));
    expect(q.fresh.map((c) => c.id)).toEqual(['y']);
  });

  it('keeps a started card in the queue even if its tier is locked again', () => {
    const progress: Progress = { t3a: { ...mastered(), dueAt: days(-1).toISOString() } };
    expect(buildQueue(deck, progress, options()).due.map((c) => c.id)).toEqual(['t3a']);
  });

  it('opens every tier in free mode', () => {
    const q = buildQueue(deck, {}, options({ mode: 'free' }));
    expect(q.fresh.map((c) => c.id)).toContain('t3a');
    expect(q.locked).toBe(0);
  });
});
