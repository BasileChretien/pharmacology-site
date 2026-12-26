// The deck of review cards, built from the lessons the site may show.
import { frenchSpacing } from './french-spacing';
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
      // Shown by a script, so the pass over the built pages does not see this text.
      front: frenchSpacing(card.front),
      back: frenchSpacing(card.back),
      sources: card.sources.flatMap((id) => {
        const source = sources.get(id);
        return source ? [{ title: source.title, url: source.url }] : [];
      }),
    }));
  });
}
