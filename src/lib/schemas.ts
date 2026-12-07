// Shapes of the authored files. Used by Astro's content collections and by the tests.
import { z } from 'astro/zod';
import { parseNumber } from './quiz';

const tracks = z.array(z.string().min(1)).min(1).default(['all']);

const reviewCheck = z.object({
  name: z.string().min(1),
  date: z.coerce.date(),
});

const source = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  publisher: z.string().optional(),
  url: z.url().optional(),
  accessed: z.coerce.date().optional(),
});

export const lessonSchema = z.object({
  title: z.string().min(1),
  summary: z.string().min(1),
  level: z.enum(['cycle-1', 'cycle-2']),
  tracks,
  /** Ids from curriculum/curriculum.yaml, e.g. "core-pk" or "med-r2c:330". */
  curriculum: z.array(z.string().min(1)).min(1),
  review: z.object({
    status: z.enum(['drafted', 'author-checked', 'peer-checked']),
    author_checked: reviewCheck.optional(),
    peer_checked: reviewCheck.optional(),
  }),
  sources: z.array(source).default([]),
  updated: z.coerce.date(),
});

export const cardSchema = z.object({
  id: z.string().min(1),
  /** 1 fundamentals, 2 classes and prototypes, 3 clinical traps and populations. */
  tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  tracks,
  front: z.string().min(1),
  back: z.string().min(1),
  /** Ids of the lesson's sources. */
  sources: z.array(z.string().min(1)).default([]),
});

const option = z.object({ text: z.string().min(1), correct: z.boolean().default(false) });

/**
 * True when a word of the answer is a number on its own, as in "1,5", "INR 2-3" or "−70 mV".
 * A digit inside a name ("α1-bloquant", "5-HT3", "COX-2") does not count.
 */
export function hasBareNumber(answer: string): boolean {
  return answer.split(/\s+/).some((word) => /\p{N}/u.test(word) && !/\p{L}/u.test(word));
}

export const questionSchema = z
  .object({
    id: z.string().min(1),
    type: z.enum(['qru', 'qrm', 'qroc', 'calcul']),
    tracks,
    stem: z.string().min(1),
    options: z.array(option).optional(),
    /** Expected answer for "qroc" and "calcul". */
    answer: z.string().optional(),
    explanation: z.string().min(1),
    sources: z.array(z.string().min(1)).default([]),
  })
  .superRefine((q, ctx) => {
    const choice = q.type === 'qru' || q.type === 'qrm';
    const correct = (q.options ?? []).filter((o) => o.correct).length;
    if (choice && (q.options?.length ?? 0) < 2) {
      ctx.addIssue({ code: 'custom', message: `${q.id}: a choice question needs options.` });
    }
    if (q.type === 'qru' && correct !== 1) {
      ctx.addIssue({ code: 'custom', message: `${q.id}: a QRU has exactly one correct option.` });
    }
    if (q.type === 'qrm' && correct < 1) {
      ctx.addIssue({ code: 'custom', message: `${q.id}: a QRM has at least one correct option.` });
    }
    if (!choice && !q.answer) {
      ctx.addIssue({ code: 'custom', message: `${q.id}: this question type needs an answer.` });
    }
    // Short text is compared as words: a sign, a fraction or a large number is not graded
    // reliably there. A numeric answer belongs in a "calcul" question.
    if (q.type === 'qroc' && q.answer && hasBareNumber(q.answer)) {
      ctx.addIssue({
        code: 'custom',
        message: `${q.id}: a short-answer (qroc) answer cannot hold a number on its own; use type "calcul", with the number alone as the answer and its unit in the stem.`,
      });
    }
    // A reply to a calculation is read as a plain number, so the answer must be one too:
    // with "-70 mV" or "1/2" no reply would ever be marked right.
    if (q.type === 'calcul' && q.answer && parseNumber(q.answer) === null) {
      ctx.addIssue({
        code: 'custom',
        message: `${q.id}: a calculation (calcul) answer must be a number alone, such as "6,9" or "-70"; put the unit in the stem.`,
      });
    }
  });

export const cardsFileSchema = z.object({ cards: z.array(cardSchema).default([]) });
export const questionsFileSchema = z.object({ questions: z.array(questionSchema).default([]) });

export type Lesson = z.infer<typeof lessonSchema>;
export type Card = z.infer<typeof cardSchema>;
export type Question = z.infer<typeof questionSchema>;
