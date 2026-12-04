// The deck of review cards, built from the lessons the site may show.
import { visibleLessons } from './lessons';
import type { DeckCard } from './queue';

export async function buildDeck(): Promise<DeckCard[]> {
  const lessons = await visibleLessons();
  return lessons.flatMap(({ slug, entry, cards }) => {
    const sources = new Map(entry.data.sources.map((s) => [s.id, s]));
    return cards.map((card) => ({
      id: `${slug}/${card.id}`,
      lesson: slug,
      lessonTitle: entry.data.title,
      tier: card.tier,
      tracks: card.tracks,
      front: card.front,
      back: card.back,
      sources: card.sources.flatMap((id) => {
        const source = sources.get(id);
        return source ? [{ title: source.title, url: source.url }] : [];
      }),
    }));
  });
}
