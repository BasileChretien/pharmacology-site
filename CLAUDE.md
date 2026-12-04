# Pharmacology_site

Free French-language site teaching pharmacology to health students of every track
(medicine, pharmacy, nursing, midwifery, dentistry, rehabilitation), by active learning.
Static site built with Astro 7. Site text is in French; code, comments and docs are in English.

## Commands

- `npm run dev`: dev server on http://localhost:4321 (drafts are visible)
- `npm test`: unit and content-integrity tests (vitest)
- `npm run check`: type check (`astro check`)
- `npm run build`: static build into `dist/` (drafts are excluded)
- `npm run features`: redraw `docs/features.svg` from `docs/features.yaml`

## Layout

- `curriculum/curriculum.yaml`: official programme of each track, with source and status
  (P primary, S secondary, U unverified). Lessons reference its ids.
- `content/lessons/<slug>/`: `index.mdx` (frontmatter and text), `cards.yaml`, `questions.yaml`.
- `src/lib/`: `schemas.ts` (file shapes), `curriculum.ts` (ids), `review.ts` (publish gate),
  `lessons.ts` (what pages see).
- `sources/`: official texts as PDF, with text extracts in `sources/text/`.
- `docs/PLAN.md`: goals, build order, open points. Read it before planning new work.
- `docs/features.yaml`: the feature map; `npm run features` draws its picture.

## Rules

- Medical content is drafted from primary sources, never from memory. Every card and question
  cites a source listed in its lesson.
- A lesson stays `drafted` until Basile sets `author-checked` with his name and date. Never
  set a review status on his behalf.
- A curriculum entry is written from the official text. Mark what was not read as `U`.
- Do not copy from pharmacomedicale.org, the Collège textbook, Vidal or the CRAT (cite and
  link only). HAS and public medicines database content needs attribution.
- Calculators are teaching tools: fictitious cases, visible formula, no dose recommendation.
- New ids in `curriculum.yaml` follow the scheme in `collectIds`: `framework:n` for items,
  `framework:sdd-n` for situations de départ.
- Astro 7 defaults to the Sätteri Markdown processor, which does not render KaTeX. Keep the
  `unified` processor in `astro.config.mjs`.
- Long Legifrance file names break tools on Windows: give files in `sources/` short names.
