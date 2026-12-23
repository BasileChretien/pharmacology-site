# Interactive diagrams

A lesson can hold diagrams the student plays with. This page says how they are built, so that a
new one fits the others and so that the site can be translated.

## Parts

| Part | Place | Holds |
| --- | --- | --- |
| Model | `src/lib/pd.ts`, `src/lib/pk-oral.ts`, `src/lib/pk.ts` | The pharmacology: pure functions, unit-tested |
| Geometry | `src/lib/plot.ts` | Scales and paths of a chart |
| View | `src/lib/effect-curve.ts`, `time-course.ts`, `partition.ts`, `decline.ts`, `clearance.ts`, `half-life.ts`, `interaction.ts`, `first-pass.ts`, `bioavailability.ts`, `variability.ts`, `creatinine.ts`, `dose-calc.ts`, `trial.ts` | From the position of the controls to a `View`: paths, texts, attributes, what is shown, and the description |
| Wiring | `src/lib/diagram-dom.ts` | Browser only, shared by all diagrams: reads the controls, calls the view, applies it |
| Markup | `src/components/*.astro` | The SVG and the controls, drawn at build time from the same view |
| Words | `src/i18n/fr.ts` and the lesson | Everything a reader sees or hears |
| Look | `src/styles/diagrams.css` | Uses the tokens of `global.css`, no colour of its own |

The view function runs twice: at build time, to draw the starting state into the page, and in the
browser, at each change. Without JavaScript the reader keeps the picture and its description.

## Components

- `<EffectCurve mode="shape | agonist | antagonist" title="…" task="…" />`: concentration-effect
  curve (Hill equation) with sliders.
- `<TimeCourse title="…" task="…" />`: concentration and effect over time after a single dose.
- `<Partition mode="binding | volume" title="…" task="…" />`: twenty capsules shared between two
  zones (bound and free; plasma and tissues, with the volume of distribution).
- `<Decline title="…" task="…" />`: concentration falling after an intravenous dose, with one
  or two compartments.
- `<FactorDecline title="…" task="…" />`: how fast each clotting factor falls when the liver stops
  making active ones, with a slider on the time elapsed.
- `<Clearance title="…" task="…" />`: clearance as an area (width = clearance, height =
  concentration, area = amount eliminated per hour).
- `<HalfLife title="…" task="…" />`: what remains over time, from clearance and volume of
  distribution, with a mark at each half-life.
- `<Interaction title="…" task="…" kind="inducer|inhibitor" />`: an enzyme inducer or inhibitor is
  added (`kind` says which one is shown first, the inducer by default); enzyme activity and the concentration of the associated drug over fourteen days.
- `<FirstPass title="…" task="…" />`: what is left of an oral dose after absorption, the gut
  wall and the liver, as four bars.
- `<RiskGrid title="…" task="…" />`: 100 treated people, for the same relative risk reduction on
  different starting risks (relative and absolute reduction, number needed to treat).
- `<TrialInterval title="…" task="…" />`: the difference found by a trial with its 95 % confidence
  interval, against zero and against a threshold of clinical relevance.
- `<Bioavailability mode="measure|relay|relative|release" title="…" task="…" />`: the oral curve
  against a reference. `measure` gives F from the areas and `relay` the oral dose of equal
  exposure, both against the intravenous curve; `relative` compares with another oral form;
  `release` compares a slow form with the same form absorbed faster.
- `<Variability mode="cause|metaboliser" title="…" task="…" />`: the same dose in two patients,
  concentration above and effect below; the second patient differs by clearance, by
  sensitivity, or by genetic profile of metabolism.
- `<CreatinineClearance title="…" task="…" />`: the Cockcroft and Gault estimate against age,
  for a fictitious patient.
- `<DoseCalc mode="volume|weight|percent|dilution|flow|drip|rate" title="…" task="…" />`: one dose
  calculation on a fictitious prescription, as a frame (an ampoule, a syringe, a bag) and the
  part the calculation gives: volume to draw, dose by weight, percent, dilution, flow in mL/h,
  drops per minute, and mg/h to mL/h. Each mode starts on a worked example of the lesson.
- `<Explorer title="…" task="…" items={[…]} />`: things to look at one by one. An item with a
  `scene` (the names are listed in `Scene.astro`, `SceneAutonomic.astro`, `SceneAbsorption.astro`, `SceneVariability.astro`, `SceneCourse.astro`, `SceneVigilance.astro`, `ScenePrescribing.astro`, `SceneDispensing.astro`, `SceneAdministration.astro`, `SceneHemostasis.astro`, `ScenePain.astro`, `SceneInflammation.astro`, `SceneHeart.astro`, `SceneHeartCare.astro`, `SceneMetabolism.astro`, `SceneMind.astro`, `SceneBrain.astro`, `SceneGerms.astro`, `SceneMicrobes.astro` and `SceneLungsGut.astro`, `SceneBirth.astro`, `SceneSleep.astro`, `SceneImmune.astro`, `SceneCancer.astro`, `SceneTox.astro`, `SceneCare.astro`, `SceneForms.astro`, `SceneEvidence.astro`, `SceneAccess.astro`) shows a pictogram with a switch between its
  two states, and needs `off` and `on` sentences; `states` names the two states when they are
  not "without the drug" and "with the drug". `variant="scale"` lays the items along
  a scale, each with a `tick`. It works with CSS alone, up to eight items. With a single item
  there is no choice to make: only its picture and its switch show.

## Words and languages

A site in another language translates the lessons and `src/i18n/fr.ts`, nothing else.

- No wording in a component or a `src/lib` module of a diagram: no visible text, no `aria-label`,
  no unit. `tests/i18n.test.ts` fails otherwise.
- What belongs to one lesson (title, task, the text of each item) is a prop written in the lesson.
  What is shared (names of controls, axes, units, legends, description templates, formulas) is in
  `src/i18n/fr.ts`. Templates use `{name}` placeholders, filled by `fill()`.
- Formulas are TeX in the strings file, because symbols change with the language (CE50, EC50).
- Numbers go through `numberFormatter(strings.locale)`: never `toFixed` into a text.
- Pictograms hold no letters. Shapes carry the meaning: capsule for the drug, dot for an ion, a message of the body or a small chemical group,
  square for a substrate, diamond for a protein.
- Pictograms are drawn to be recognised, in the manner of a plain textbook plate: the digestive
  wall is a row of cells over a capillary with red cells, the intestine a coiled tube, the liver
  has its lobes. `SceneAbsorption.astro` is the model: every shape is a path built in the
  frontmatter, and the colours of living tissue are the `--o-` tokens of `global.css`, with dark
  values. The drawing is original, and its sizes stay arbitrary: the text beside it says so.
- To add a language: copy `fr.ts`, translate it, and point `src/i18n/index.ts` at it. The type
  `Strings` makes the build fail on a missing entry.

## Accessibility

- Controls are native inputs (range, radio): keyboard use and focus ring come with them. A slider
  that moves along a list of values carries its real value in `aria-valuetext`.
- The SVG is an image named by the diagram's title and described by the description paragraph.
  That paragraph is a polite live region, refreshed shortly after the reader stops moving.
- Nothing is told by colour alone: the reference curve is dashed, marks differ in shape, the
  chosen item is filled and underlined, and the legend names each mark in words.
- Animations sit inside `prefers-reduced-motion: no-preference` and stop by themselves within
  five seconds.

## Content

A diagram follows the rules of the text. It shows only what the lesson's cited sources support,
with the same hedges ("in this drawing", "the case of an agonist"); the lead-in sentence in the
lesson carries the citation. It is never redrawn from a figure of pharmacomedicale.org, the
Collège textbook, Vidal or the CRAT. Its drug is fictitious, its formula is shown under
"Formule utilisée", and it recommends no dose.

## Adding a diagram

1. Write the model as pure functions, with tests.
2. Write the view: `(state, strings) => View`, with tests of what it says in each state.
3. Add its words to `src/i18n/fr.ts`.
4. Write the component: markup drawn from the view, `data-path`, `data-text`, `data-attrs` and
   `data-show` names on what changes, `<DiagramControls>`, and a script that calls `mountDiagram`.
5. Register it in `src/components/LessonArticle.astro`, and add it to `tests/i18n.test.ts`.

## Track blocks

Each block under "Selon votre filière" ends with one diagram, placed inside the `<Bloc>` so it
shows and hides with its track. A block reuses a chart or a pictogram of the lesson when its
text supports it, with a title and a task of its own; `SceneCourse.astro` holds the pictograms
drawn for the blocks. A block is narrower than the page: check its diagram at 320 px.
