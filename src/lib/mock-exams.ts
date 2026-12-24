// The exam simulators as the pages see them: sources resolved from the lessons, and the
// same publish gate as the lessons.
import { getCollection } from 'astro:content';
import type { LessonRef } from './coverage';
import { allLessons, draftsVisible, visibleLessons, type LessonBundle } from './lessons';
import type { Exam } from './mock-exam-schema';
import { publishProblems } from './review';
import type { Lesson } from './schemas';

export type Source = Lesson['sources'][number];

export interface ExamBundle {
  slug: string;
  exam: Exam;
  /** By "lesson-slug#source-id". */
  sources: Map<string, Source>;
  /** Only those with a page: a draft has none in the public build. */
  lessons: { slug: string; title: string }[];
  problems: string[];
}

function sourcesOf(lessons: readonly LessonBundle[]): Map<string, Source> {
  return new Map(lessons.flatMap((l) => l.entry.data.sources.map((s) => [`${l.slug}#${s.id}`, s] as const)));
}

export async function visibleExams(): Promise<ExamBundle[]> {
  const [entries, lessons, open] = await Promise.all([getCollection('exams'), allLessons(), visibleLessons()]);
  const known = sourcesOf(lessons);
  const bundles = entries.map(({ id, data }): ExamBundle => {
    const items = data.steps.flatMap((step) => step.items);
    const used = [...new Set(items.flatMap((item) => item.sources))].filter((ref) => known.has(ref));
    return {
      slug: id,
      exam: data,
      sources: new Map(used.map((ref) => [ref, known.get(ref)!])),
      lessons: data.lessons.flatMap((slug) => {
        const lesson = open.find((l) => l.slug === slug);
        return lesson ? [{ slug, title: lesson.entry.data.title }] : [];
      }),
      problems: publishProblems({ review: data.review, sources: used.map((id) => ({ id })) }, items),
    };
  });
  const shown = draftsVisible() ? bundles : bundles.filter((b) => b.problems.length === 0);
  return shown.sort((a, b) => a.exam.title.localeCompare(b.exam.title, 'fr'));
}

/** The exams as the coverage count reads them. */
export function examRefs(exams: readonly ExamBundle[]): LessonRef[] {
  return exams.map(({ slug, exam }) => ({
    slug,
    title: exam.title,
    tracks: exam.tracks,
    curriculum: exam.curriculum,
    exam: true,
  }));
}
