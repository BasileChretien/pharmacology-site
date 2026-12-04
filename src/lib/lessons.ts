// Lessons as the pages see them: joined with their cards and questions, and
// filtered by the publish gate outside development.
import { getCollection, type CollectionEntry } from 'astro:content';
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

/** Everything in development; only checked and fully sourced lessons in a build. */
export async function visibleLessons(): Promise<LessonBundle[]> {
  const lessons = await allLessons();
  return import.meta.env.DEV ? lessons : lessons.filter((l) => l.problems.length === 0);
}

export function lessonsFor(lessons: readonly LessonBundle[], trackId: string): LessonBundle[] {
  return lessons.filter(({ entry }) =>
    entry.data.tracks.some((t) => t === 'all' || t === trackId),
  );
}
