import { describe, expect, it } from 'vitest';
import { isPublishable, publishProblems, type Reviewable, type SourcedItem } from '../src/lib/review';

const check = { name: 'B. Chrétien', date: '2026-12-10' };
const source = { id: 's1', title: 'Texte officiel' };

const lesson = (over: Partial<Reviewable> = {}): Reviewable => ({
  review: { status: 'peer-checked', author_checked: check, peer_checked: check },
  sources: [source],
  ...over,
});
const item = (over: Partial<SourcedItem> = {}): SourcedItem => ({
  id: 'c1',
  sources: ['s1'],
  ...over,
});

describe('publish gate', () => {
  it('accepts a peer-checked lesson whose items are all sourced', () => {
    expect(publishProblems(lesson(), [item()])).toEqual([]);
    expect(isPublishable(lesson(), [item()])).toBe(true);
  });

  it('accepts an author-checked lesson', () => {
    const l = lesson({ review: { status: 'author-checked', author_checked: check } });
    expect(isPublishable(l, [item()])).toBe(true);
  });

  it('refuses a drafted lesson', () => {
    const l = lesson({ review: { status: 'drafted' } });
    expect(isPublishable(l, [item()])).toBe(false);
  });

  it('refuses a status that lacks its named reviewer', () => {
    expect(isPublishable(lesson({ review: { status: 'author-checked' } }), [])).toBe(false);
    expect(
      isPublishable(lesson({ review: { status: 'peer-checked', author_checked: check } }), []),
    ).toBe(false);
  });

  it('refuses a lesson with no source', () => {
    expect(isPublishable(lesson({ sources: [] }), [])).toBe(false);
  });

  it('refuses an item with no source or an unknown source', () => {
    expect(isPublishable(lesson(), [item({ sources: [] })])).toBe(false);
    const problems = publishProblems(lesson(), [item({ id: 'q7', sources: ['ghost'] })]);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('q7');
    expect(problems[0]).toContain('ghost');
  });
});
