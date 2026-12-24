import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { examSchema } from './lib/mock-exam-schema';
import { cardsFileSchema, lessonSchema, questionsFileSchema } from './lib/schemas';

const base = './content/lessons';
// One folder per lesson; the folder name is the lesson's slug.
const slug = ({ entry }: { entry: string }): string => entry.split('/')[0];

export const collections = {
  lessons: defineCollection({
    loader: glob({ pattern: '*/index.mdx', base, generateId: slug }),
    schema: lessonSchema,
  }),
  cards: defineCollection({
    loader: glob({ pattern: '*/cards.yaml', base, generateId: slug }),
    schema: cardsFileSchema,
  }),
  questions: defineCollection({
    loader: glob({ pattern: '*/questions.yaml', base, generateId: slug }),
    schema: questionsFileSchema,
  }),
  // One file per exam simulator; the file name is its slug.
  exams: defineCollection({
    loader: glob({ pattern: '*.yaml', base: './content/exams' }),
    schema: examSchema,
  }),
};
