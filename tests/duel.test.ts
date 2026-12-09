import { describe, expect, it } from 'vitest';
import {
  DUEL_SIZE,
  compare,
  draw,
  inviteMessage,
  pendingLabel,
  eligible,
  outcomeMessage,
  resolve,
  scoreLine,
} from '../src/lib/duel';
import type { Question } from '../src/lib/schemas';

const question = (id: string, tracks: string[]): Question => ({
  id,
  type: 'qroc',
  tracks,
  stem: `Question ${id} ?`,
  answer: 'oui',
  explanation: 'Parce que.',
  sources: [],
});

const shared = Array.from({ length: 12 }, (_, i) => question(`q-${i}`, ['all']));
const nursing = question('q-ide', ['infirmier']);
const medicine = question('q-med', ['medecine', 'pharmacie']);
const all = [...shared, nursing, medicine];

/** A random source that always answers the same: the draw is then predictable. */
const fixed = (value: number) => (): number => value;

describe('eligible', () => {
  it('keeps a question for the tracks it lists, and a shared question for everyone', () => {
    expect(eligible(nursing, 'infirmier')).toBe(true);
    expect(eligible(nursing, 'medecine')).toBe(false);
    expect(eligible(shared[0]!, 'medecine')).toBe(true);
  });

  it('keeps only shared questions when no track is chosen', () => {
    expect(eligible(shared[0]!, '')).toBe(true);
    expect(eligible(nursing, '')).toBe(false);
  });
});

describe('draw', () => {
  it('draws ten different questions by default', () => {
    const ids = draw(all, 'medecine', Math.random);
    expect(ids).toHaveLength(DUEL_SIZE);
    expect(new Set(ids).size).toBe(DUEL_SIZE);
  });

  it('never draws a question written for another track', () => {
    for (let round = 0; round < 50; round++) {
      expect(draw(all, 'medecine', Math.random)).not.toContain('q-ide');
      expect(draw(all, '', Math.random)).not.toContain('q-med');
    }
  });

  it('draws every eligible question when there are fewer than ten', () => {
    const few = [shared[0]!, shared[1]!, nursing];
    expect(draw(few, 'infirmier', Math.random).sort()).toEqual(['q-0', 'q-1', 'q-ide']);
    expect(draw(few, 'medecine', Math.random).sort()).toEqual(['q-0', 'q-1']);
  });

  it('depends on the random source only', () => {
    expect(draw(all, 'medecine', fixed(0))).toEqual(draw(all, 'medecine', fixed(0)));
    expect(draw(all, 'medecine', fixed(0))).not.toEqual(draw(all, 'medecine', fixed(0.99)));
  });

  it('leaves its input as it was', () => {
    const before = all.map((q) => q.id);
    draw(all, 'medecine', Math.random);
    expect(all.map((q) => q.id)).toEqual(before);
  });
});

describe('resolve', () => {
  it('returns the questions in the order of the duel', () => {
    expect(resolve(['q-3', 'q-1'], all).map((q) => q?.id)).toEqual(['q-3', 'q-1']);
  });

  it('marks a question that the lesson no longer has', () => {
    expect(resolve(['q-3', 'q-gone'], all)).toEqual([shared[3], null]);
  });
});

describe('compare', () => {
  it('counts right answers on both sides and names the outcome', () => {
    expect(compare([true, true, false], [true, false, false])).toEqual({
      mine: 2,
      theirs: 1,
      total: 3,
      outcome: 'won',
    });
    expect(compare([false, false], [true, false]).outcome).toBe('lost');
    expect(compare([true, false], [false, true]).outcome).toBe('tied');
  });

  it('waits when the other player has not answered', () => {
    expect(compare([true, false], null)).toEqual({ mine: 1, theirs: null, total: 2, outcome: 'waiting' });
  });
});

describe('messages', () => {
  it('writes the score in French, with the plural where needed', () => {
    expect(scoreLine(1, 10)).toBe('1 bonne réponse sur 10');
    expect(scoreLine(7, 10)).toBe('7 bonnes réponses sur 10');
    expect(scoreLine(0, 10)).toBe('0 bonne réponse sur 10');
  });

  it('has a kind sentence for every outcome, and never blames the loser', () => {
    for (const outcome of ['won', 'lost', 'tied', 'waiting'] as const) {
      const message = outcomeMessage(outcome, 'Gélule intrépide');
      expect(message.length).toBeGreaterThan(10);
      expect(message).not.toMatch(/nul|mauvais|raté|honte/i);
    }
    expect(outcomeMessage('lost', 'Gélule intrépide')).toContain('Gélule intrépide');
  });
});

describe('telling the friend', () => {
  it('says plainly that the friend has not played yet, and that the site sends no notification', () => {
    const message = outcomeMessage('waiting', 'Fiole zen');
    expect(message).toContain('En attente de Fiole zen');
    expect(message).toMatch(/notification/);
  });

  it('writes a message the student can send, with the lesson and the address of the page', () => {
    const message = inviteMessage('Pharmacodynamie', 'https://exemple.fr/defis/');
    expect(message).toContain('Pharmacodynamie');
    expect(message).toContain('https://exemple.fr/defis/');
  });

  it('counts the duels that wait for the student, or says nothing when there is none', () => {
    expect(pendingLabel([])).toBe('');
    expect(pendingLabel(['Fiole zen'])).toBe('Fiole zen vous a lancé un défi.');
    expect(pendingLabel(['Fiole zen', 'Fiole zen', 'Goutte sage'])).toBe('3 défis vous attendent.');
  });
});
