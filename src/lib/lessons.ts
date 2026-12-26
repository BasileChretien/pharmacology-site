// Lessons as the pages see them: joined with their cards and questions, and
// filtered by the publish gate outside development.
import { getCollection, type CollectionEntry } from 'astro:content';
import type { LessonRef } from './coverage';
import { publishProblems } from './review';
import type { Card, Question } from './schemas';

export interface LessonBundle {
  slug: string;
  entry: CollectionEntry<'lessons'>;
  cards: Card[];
  questions: Question[];
  problems: string[];
}

export async function allLessons(): Promise<LessonBundle[]> {
  const [lessons, cards, questions] = await Promise.all([
    getCollection('lessons'),
    getCollection('cards'),
    getCollection('questions'),
  ]);
  return lessons.map((entry) => {
    const lessonCards = cards.find((c) => c.id === entry.id)?.data.cards ?? [];
    const lessonQuestions = questions.find((q) => q.id === entry.id)?.data.questions ?? [];
    return {
      slug: entry.id,
      entry,
      cards: lessonCards,
      questions: lessonQuestions,
      problems: publishProblems(entry.data, [...lessonCards, ...lessonQuestions]),
    };
  });
}

/** True in development, and in a review build made with SHOW_DRAFTS=1. */
export function draftsVisible(): boolean {
  return import.meta.env.DEV || process.env.SHOW_DRAFTS === '1';
}

/** The model to copy when writing a lesson: it teaches nothing, so no built site shows or counts it. */
const MODEL_LESSON = 'demo-format';

/** Only checked and fully sourced lessons, unless drafts are visible. */
export async function visibleLessons(): Promise<LessonBundle[]> {
  const lessons = (await allLessons()).filter(({ slug }) => import.meta.env.DEV || slug !== MODEL_LESSON);
  return draftsVisible() ? lessons : lessons.filter((l) => l.problems.length === 0);
}

/** The lessons as the coverage count reads them. */
export function lessonRefs(lessons: readonly LessonBundle[]): LessonRef[] {
  return lessons.map(({ slug, entry }) => ({
    slug,
    title: entry.data.title,
    tracks: entry.data.tracks,
    curriculum: entry.data.curriculum,
  }));
}
