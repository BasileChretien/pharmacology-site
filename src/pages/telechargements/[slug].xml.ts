// A lesson's practice questions as a Moodle XML question bank.
import type { APIRoute, GetStaticPaths } from 'astro';
import { lessonCredit } from '../../lib/about';
import { visibleLessons, type LessonBundle } from '../../lib/lessons';
import { toMoodleXml } from '../../lib/moodle-xml';

export const getStaticPaths: GetStaticPaths = async () => {
  const lessons = await visibleLessons();
  return lessons
    .filter((lesson) => lesson.questions.length > 0)
    .map((lesson) => ({ params: { slug: lesson.slug }, props: { lesson } }));
};

export const GET: APIRoute = ({ props, site }) => {
  const lesson = props.lesson as LessonBundle;
  const xml = toMoodleXml(
    {
      slug: lesson.slug,
      title: lesson.entry.data.title,
      draft: lesson.problems.length > 0,
      sources: lesson.entry.data.sources,
      credit: lessonCredit(lesson.slug, site, import.meta.env.BASE_URL),
    },
    lesson.questions,
  );
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
