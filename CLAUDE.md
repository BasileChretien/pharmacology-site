# Pharmacology_site

Free French-language site teaching pharmacology to health students of every track
(medicine, pharmacy, nursing, midwifery, dentistry, rehabilitation), by active learning.
Static site built with Astro 7. Site text is in French; code, comments and docs are in English.

## Commands

- `npm run dev`: dev server on http://localhost:4321 (drafts are visible)
- `npm test`: unit and content-integrity tests (vitest)
- `npm run check`: type check (`astro check`)
- `npm run build`: static build into `dist/` (drafts are excluded), then SCORM packaging
- `npm run build:review`: same, with drafts included and marked.
- Deployment: `.github/workflows/deploy.yml` publishes the review build to GitHub Pages on
  every push to `main`, as a preview (Basile's decision, 2026-12-05). The public launch must
  switch that workflow to `npm run build`.
- `.github/workflows/supabase-keepalive.yml` calls the Supabase projects twice a day so the
  Free plan does not pause them. It reads `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_KEY` and
  `SUPABASE_KEEPALIVE_PROJECTS` (other projects): renaming these breaks it.
- `npm run features`: redraw `docs/features.svg` from `docs/features.yaml`

## Layout

- `curriculum/curriculum.yaml`: official programme of each track, with source and status
  (P primary, S secondary, U unverified). Lessons reference its ids.
- `curriculum/themes.yaml`: the lessons by theme, in reading order. Add every new lesson to it.
- `content/lessons/<slug>/`: `index.mdx` (frontmatter and text), `cards.yaml`, `questions.yaml`.
- `content/exams/<slug>.yaml`: one mock exam paper; its questions cite `lesson-slug#source-id`.
- `src/lib/`: `schemas.ts` (file shapes), `curriculum.ts` (ids), `review.ts` (publish gate),
  `lessons.ts` (what pages see), `pk.ts` (curve model), `srs.ts` and `queue.ts` (review
  scheduling and queue rules), `progress-store.ts` (progress in the browser). Files named
  `*-dom.ts` wire a page and run in the browser only.
- `supabase/migrations/`: the friends and duels database (page `/defis/`); its access rules
  are tested in `tests/social-sql.test.ts`. Setup: `docs/supabase-setup.md`. In development,
  `/defis/?demo` runs the page on a pretend server.
- `sources/`: official texts as PDF, with text extracts in `sources/text/`.
- `src/i18n/fr.ts`: every word the interactive diagrams show that does not belong to one lesson.
- `docs/diagrams.md`: how the interactive diagrams are built and how to add one.
- `docs/PLAN.md`: goals, build order, open points. Read it before planning new work.
- `docs/features.yaml`: the feature map; `npm run features` draws its picture.

## Rules

- Medical content is drafted from primary sources, never from memory. Every card and question
  cites a source listed in its lesson.
- When sources disagree, the order of the concours de l'internat settles: AMM (RCP), then HAS and
  ANSM, then French learned societies. How to apply it: `docs/source-order.md`.
- A lesson stays `drafted` until Basile sets `author-checked` with his name and date. Never
  set a review status on his behalf.
- A curriculum entry is written from the official text. Mark what was not read as `U`.
- Before the pull request of a new or substantially changed lesson, run the reader panel
  (students and a professor) and act on it: `docs/reader-panel/README.md`.
- Do not copy from pharmacomedicale.org, the Collège textbook, Vidal or the CRAT (cite and
  link only). HAS and public medicines database content needs attribution.
- Calculators are teaching tools: fictitious cases, visible formula, no dose recommendation.
- Interactive diagrams hold no wording: a component or `src/lib` module of a diagram takes every
  label, unit, description and formula from `src/i18n` or from props written in the lesson, and
  formats numbers with the locale of `src/i18n`. `tests/i18n.test.ts` checks it.
- A diagram states only what its lesson's cited sources support, with the same hedges, and is
  never redrawn from a figure of a source. Its text alternative changes with its state.
- New ids in `curriculum.yaml` follow the scheme in `collectIds`: `framework:n` for items,
  `framework:sdd-n` for situations de départ.
- Astro 7 defaults to the Sätteri Markdown processor, which does not render KaTeX. Keep the
  `unified` processor in `astro.config.mjs`.
- ts-fsrs 6: use `DefaultScheduler()` (async, FSRS-7), not the deprecated `fsrs()` API. Saved
  progress stores the scheduler's card as is; changing its shape needs a new storage version.
- Never write a JSON escape such as backslash-u003c through a heredoc or a tool parameter: it
  is decoded on the way. Build it from parts, as in `src/lib/deck-json.ts`.
- Long Legifrance file names break tools on Windows: give files in `sources/` short names.
