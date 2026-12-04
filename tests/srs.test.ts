import { describe, expect, it } from 'vitest';
import { isMastered, MASTERY_DAYS, newProgress, previewDueDates, review } from '../src/lib/srs';

const t0 = new Date('2026-12-04T10:00:00Z');
const later = (iso: string): Date => new Date(iso);

describe('newProgress', () => {
  it('is due at once, never reviewed, and remembers when it was introduced', () => {
    const p = newProgress(t0);
    expect(p.dueAt).toBe(t0.toISOString());
    expect(p.reps).toBe(0);
    expect(p.lastReviewAt).toBeNull();
    expect(p.introduced).toBe(t0.toISOString());
  });
});

describe('review', () => {
  it('schedules the card later after a correct answer and counts the review', () => {
    const p = review(newProgress(t0), 'good', t0);
    expect(later(p.dueAt).getTime()).toBeGreaterThan(t0.getTime());
    expect(p.reps).toBe(1);
    expect(p.lastReviewAt).toBe(t0.toISOString());
  });

  it('grows the interval over successive correct answers', () => {
    const first = review(newProgress(t0), 'good', t0);
    const second = review(first, 'good', later(first.dueAt));
    const third = review(second, 'good', later(second.dueAt));
    expect(third.scheduledDays).toBeGreaterThan(second.scheduledDays);
    expect(second.scheduledDays).toBeGreaterThan(first.scheduledDays);
  });

  it('brings the card back soon and counts a lapse after a failure', () => {
    const first = review(newProgress(t0), 'good', t0);
    const second = review(first, 'good', later(first.dueAt));
    const failed = review(second, 'again', later(second.dueAt));
    expect(failed.lapses).toBe(1);
    expect(failed.scheduledDays).toBeLessThan(second.scheduledDays);
    expect(isMastered(failed)).toBe(false);
  });

  it('schedules "easy" further away than "hard"', () => {
    const p = newProgress(t0);
    expect(later(review(p, 'easy', t0).dueAt).getTime()).toBeGreaterThan(
      later(review(p, 'hard', t0).dueAt).getTime(),
    );
  });

  it('does not change its input and keeps the introduction date', () => {
    const p = newProgress(t0);
    const copy = { ...p };
    const next = review(p, 'good', later('2026-12-05T10:00:00Z'));
    expect(p).toEqual(copy);
    expect(next.introduced).toBe(p.introduced);
  });

  it('survives a JSON round trip', () => {
    const p = review(newProgress(t0), 'good', t0);
    const restored = JSON.parse(JSON.stringify(p));
    expect(review(restored, 'good', later(p.dueAt))).toEqual(review(p, 'good', later(p.dueAt)));
  });
});

describe('previewDueDates', () => {
  it('gives a due date for each of the four answers, in order', () => {
    const preview = previewDueDates(newProgress(t0), t0);
    const times = (['again', 'hard', 'good', 'easy'] as const).map((r) => later(preview[r]).getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(preview.good).toBe(review(newProgress(t0), 'good', t0).dueAt);
  });
});

describe('isMastered', () => {
  it('is false for a new or freshly learned card', () => {
    expect(isMastered(newProgress(t0))).toBe(false);
    expect(isMastered(review(newProgress(t0), 'good', t0))).toBe(false);
  });

  it('is true once the card is in review with an interval of at least a week', () => {
    let p = review(newProgress(t0), 'good', t0);
    for (let i = 0; i < 5 && !isMastered(p); i += 1) p = review(p, 'good', later(p.dueAt));
    expect(isMastered(p)).toBe(true);
    expect(p.scheduledDays).toBeGreaterThanOrEqual(MASTERY_DAYS);
  });

  it('is lost after a failure', () => {
    let p = review(newProgress(t0), 'good', t0);
    for (let i = 0; i < 5 && !isMastered(p); i += 1) p = review(p, 'good', later(p.dueAt));
    expect(isMastered(review(p, 'again', later(p.dueAt)))).toBe(false);
  });
});
