// The words of every lesson, for the search box of the lessons page.
import type { APIRoute } from 'astro';
import { buildWordIndex } from '../../lib/lesson-text';
import { visibleLessons } from '../../lib/lessons';

export const GET: APIRoute = async () => {
  const lessons = await visibleLessons();
  const index = buildWordIndex(lessons.map(({ slug, entry }) => ({ slug, source: entry.body ?? '' })));
  return new Response(JSON.stringify(index), { headers: { 'Content-Type': 'application/json' } });
};
