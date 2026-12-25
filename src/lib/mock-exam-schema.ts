// Shape of the authored exam simulators (content/exams/*.yaml). A source is written
// "lesson-slug#source-id": it points to a source already listed in a lesson. The
// tests check that it exists, not that it supports the sentence.
import { z } from 'astro/zod';
import { ITEM_TYPES, isChoice } from './mock-exam';
import { parseNumber } from './quiz';
import { hasFormattedNumber } from './schemas';

export const EXAM_FORMATS = [
  'questions-isolees',
  'dossier-progressif',
  'exercice',
  'dossier-therapeutique',
  'dispensation',
  'lecture-critique',
  'ordonnance',
  'consultation',
  'station',
] as const;
export type ExamFormat = (typeof EXAM_FORMATS)[number];

const text = z.string().min(1);
const sourceRef = z.string().regex(/^[a-z0-9-]+#[a-z0-9-]+$/, 'A source is written "lesson-slug#source-id".');

const option = z.object({
  text,
  correct: z.boolean().default(false),
  mark: z.enum(['indispensable', 'inacceptable']).optional(),
});

/** Longest short answer of the national exams, in words. */
export const SHORT_ANSWER_WORDS = 5;
const OPTION_COUNT: Partial<Record<(typeof ITEM_TYPES)[number], [number, number]>> = {
  qru: [4, 5],
  qrm: [4, 5],
  qrp: [4, 5],
  'qrp-longue': [10, 25],
  zone: [4, 12],
};

export const examItemSchema = z
  .object({
    id: text,
    type: z.enum(ITEM_TYPES),
    stem: text,
    points: z.number().positive().default(1),
    options: z.array(option).optional(),
    answer: text.optional(),
    accept: z.array(text).optional(),
    partial: z.array(text).optional(),
    criteria: z.array(z.object({ text, points: z.number().positive().default(1) })).optional(),
    model: text.optional(),
    explanation: text,
    sources: z.array(sourceRef).default([]),
  })
  .superRefine((item, ctx) => {
    const fail = (message: string): void => ctx.addIssue({ code: 'custom', message: `${item.id}: ${message}` });
    if (item.partial && item.type !== 'qroc') fail('only a short answer accepts incomplete answers.');
    if (isChoice(item.type)) {
      const [min, max] = OPTION_COUNT[item.type]!;
      const options = item.options ?? [];
      const correct = options.filter((o) => o.correct).length;
      if (options.length < min || options.length > max)
        fail(`"${item.type}" needs ${min} to ${max} options, not ${options.length}.`);
      if (item.type === 'qru' && correct !== 1) fail('a QRU has exactly one correct option.');
      if (correct < 1 || (item.type !== 'qrm' && correct > 5)) fail('needs 1 to 5 correct options.');
      if (options.some((o) => (o.mark === 'indispensable' && !o.correct) || (o.mark === 'inacceptable' && o.correct))) {
        fail('a required option is correct and a forbidden one is not.');
      }
      if (item.type === 'qrp-longue' && options.some((o) => o.mark))
        fail('a long QRP has no required or forbidden option.');
      return;
    }
    if (item.type === 'redaction') {
      if ((item.criteria ?? []).length < 2) fail('a written answer needs at least two criteria.');
      if (!item.model) fail('a written answer needs a model answer.');
      return;
    }
    if (!item.answer) return fail('needs an answer.');
    if (item.type === 'calcul' && parseNumber(item.answer) === null) fail('the answer must be a number alone.');
    if (item.type === 'qroc') {
      const all = [item.answer, ...(item.accept ?? []), ...(item.partial ?? [])];
      if (all.some(hasFormattedNumber)) fail('a short answer cannot hold a decimal, a range or a long number.');
      if (item.answer.split(/\s+/).length > SHORT_ANSWER_WORDS)
        fail(`a short answer has at most ${SHORT_ANSWER_WORDS} words.`);
    }
  });

export const examSchema = z.object({
  title: text,
  summary: text,
  format: z.enum(EXAM_FORMATS),
  tracks: z.array(text).min(1),
  /** Ids from curriculum/curriculum.yaml. */
  curriculum: z.array(text).min(1),
  /** Time allowed, in minutes. */
  minutes: z.number().int().positive(),
  /** Lessons to go back to, by slug. */
  lessons: z.array(text).min(1),
  review: z.object({
    status: z.enum(['drafted', 'author-checked', 'peer-checked']),
    author_checked: z.object({ name: text, date: z.coerce.date() }).optional(),
    peer_checked: z.object({ name: text, date: z.coerce.date() }).optional(),
  }),
  updated: z.coerce.date(),
  /** The case, or the door notice of a station; paragraphs. */
  intro: z.array(text).default([]),
  /** A document given with the case: a prescription, results, an abstract. */
  documents: z.array(z.object({ title: text, lines: z.array(text).min(1) })).default([]),
  /** What the person playing the patient knows; for a station. */
  role: z
    .object({
      who: text,
      says: z.array(z.object({ ask: text, answer: text })).min(1),
    })
    .optional(),
  steps: z
    .array(
      z.object({
        text: text.optional(),
        items: z.array(examItemSchema).min(1),
      }),
    )
    .min(1),
});

export type Exam = z.infer<typeof examSchema>;
