# Plan: free pharmacology learning site for French health students

Written 2026-12-04. Facts marked "to confirm" were not verified in a primary
source. The curriculum data is in [curriculum/curriculum.yaml](../curriculum/curriculum.yaml).

## 1. Goal and priorities

1. **Priority:** a free, open, very good site that teaches pharmacology to French
   health students in every track, by active learning.
2. **Channel:** exportable to Moodle so that pharmacology teachers can use it in
   their own courses, as a flipped-classroom complement to lectures.
3. **Secondary, parked:** paid continuing education for professionals. See section 10.

Working method: Claude drafts lessons from primary sources; Basile checks
everything; pharmacology colleagues check again; nothing unchecked is published.

## 2. What makes it different

- No French-language interactive pharmacokinetics simulator was found. The
  reference site (pharmacomedicale.org) is static text plus a question bank, and
  Hypocampus is paid EDN preparation.
- One site for all tracks, organised by each track's official framework.
- Built-in spaced repetition and exam-format practice, free.
- Nursing has a new framework since September 2026 (prescribing competency,
  graded dose calculations) that existing resources are unlikely to cover yet.

## 3. Structure of the site

```
/etudiants/                 track > cycle > official code or theme
/etudiants/<track>/         coverage page: what exists, what is coming
/lecons/<slug>/             one lesson, shown with the reader's track blocks
/revision/                  spaced-repetition queue
/examens/                   exam simulators, filtered by track
/outils/                    teaching calculators
/enseignants/               Moodle downloads, evidence, how to adopt
/a-propos/                  sources, review process, AI use, legal notices
```

### 3.1 Curriculum map

The map is a data file, versioned, with a source and a verification status for
every entry. The filter uses an official code where the national text has one
and a theme where it does not.

| Track | Framework in force | What the filter uses |
| --- | --- | --- |
| Medicine, 1st cycle | Arrêté 22 March 2011 | Themes (content is set per faculty) |
| Medicine, 2nd cycle | Arrêté 24 July 2023 (367 items, rang A/B) | Items 321 to 330, 177, 146, 337 and 21 related items; 24 situations de départ |
| Pharmacy, 1st cycle | Arrêté 22 March 2011 | Themes (no national codes) |
| Pharmacy, 2nd cycle | Annex rewritten 31 December 2025 | Named units (Dispensation I and II, Suivi pharmaceutique et biologique, etc.) |
| Pharmacy, internship exam | Arrêté 12 April 2012 | Section V "Sciences du médicament", items 1 to 59 |
| Nursing, entrants from 2026 | Arrêté 20 February 2026 | UE B.1, UE B.3, competency 4 |
| Nursing, earlier cohorts | Arrêté 31 July 2009 (repealed 30 June 2030) | UE 2.11 S1, S3, S5 |
| Advanced practice nurses | Arrêté 18 July 2018, annexes 2021 | Themes |
| Midwifery | Arrêtés 3 July 2024 and 11 February 2026 | "Pharmacologie générale" objectives, competencies C11 and C17, the prescribing list |
| Dentistry | Arrêtés 22 March 2011 and 8 April 2013 | Named themes of the annexes |
| Physiotherapy | Arrêté 2 September 2015 | UE 3, UE 18 |
| Podiatry | Arrêté 5 July 2012 | UE 1.15, UE 1.16 (to confirm) |

Corrections to the original plan that the research produced:

- Medicine: the therapeutics block is items 321 to 330; item 329 is blood products.
- Nursing: UE 2.11 has no equivalent in the 2026 framework. Both frameworks are
  mapped until 2030.
- Pharmacy: the third-cycle reform is enacted (from September 2026). The exam
  format is EPOS, not ECOS. The official vocabulary is "dispensation" and
  "suivi pharmaceutique et biologique".
- Midwifery: the official text has no item on drugs in pregnancy or
  breastfeeding. That module is kept as an editorial theme and labelled as such.
- ECOS is a national exam only in medicine. Elsewhere it is local.

### 3.2 Lesson model

A lesson has a shared core and track-specific blocks. Blocks and cards carry
track tags and curriculum ids, so one lesson serves several tracks.

```yaml
id: clairance-demi-vie
curriculum: [core-pk, med-r2c:322, pha-g-scpharma, ide-b1, mai-socle-pharmaco]
review:
  status: drafted            # drafted | author-checked | peer-checked
  author_checked: null       # name, date
  peer_checked: null         # name, date
blocks:
  - tracks: [all]            # shared core: prose, sandbox, checkpoints
  - tracks: [medecine, pharmacie]   # renal dose adjustment
  - tracks: [infirmier]             # infusion rates, sampling times
cards:
  - tier: 1
    tracks: [all]
    front: ...
    back: ...
    sources: [...]
assessments: [...]
```

Every factual claim carries a source. The build refuses to publish a lesson
whose status is `drafted`.

### 3.3 The three-stage loop

**Stage 1, lesson with micro-simulations.** Checkpoints of 30 to 90 seconds:

- curve sandbox (predict, then manipulate, then explain);
- single-trap micro-prescription (medicine, pharmacy, midwifery, dentistry);
- dose-calculation and administration checks (nursing);
- teaching calculators embedded in the lesson.

**Stage 2, spaced repetition.** Three tiers, unlocked in order in guided mode:

1. Fundamentals: mechanisms, pharmacokinetic rules, dosage forms, units.
2. Classes and prototypes: stems, indications, hallmark adverse effects,
   contraindications, each profession's prescribing limits.
3. Clinical traps and populations: interactions, renal and hepatic adjustment,
   pregnancy and breastfeeding, brand names.

Two modes with equal standing: guided path (prerequisites, daily queue) and free
revision (everything open, misses still feed the queue). Scheduling uses FSRS
(ts-fsrs, MIT licence), not a fixed "four correct answers" rule.

As built: ts-fsrs 6 with its default FSRS-7 settings (90 % target retention).
A card is "mastered" once its interval reaches 7 days; a tier opens when 80 %
of each lower tier of the same lesson is mastered; the guided path introduces
10 new cards a day. These three numbers are constants in `src/lib/srs.ts` and
`src/lib/queue.ts`, to be tuned with real students.

**Stage 3, exam simulators,** in order of authoring cost:

| Order | Simulator | Track | Official format |
| --- | --- | --- | --- |
| 1 | Dose calculations on a prescription | Nursing | Mandatory graded act, UE B.3 |
| 2 | Isolated questions and progressive cases (QRU, QRM, QRP, QROC, zones) | Medicine | EDN |
| 3 | Therapeutic and biological cases, exercises | Pharmacy | Internship exam |
| 4 | Dispensing and pharmaceutical follow-up case | Pharmacy | Certificat de synthèse, EPOS |
| 5 | Critical appraisal pad (absolute and relative risk reduction, number needed to treat) | Medicine | LCA, item 323 |
| 6 | Prescription writing on a clinical case | Dentistry, midwifery | CSCT; local formats |
| 7 | Scripted station, 8 minutes, one situation de départ | Medicine first | ECOS, 11 domains |

As built: a paper is one file of `content/exams/`, read by `src/lib/mock-exam-schema.ts`. Every
question cites a source of a lesson (`lesson-slug#source-id`); the tests check that the source exists,
and only a reader can check that it supports the sentence. Marking follows the rules published by the Centre national de gestion for the EDN
(`src/lib/mock-exam.ts`). Dose calculations are drawn from tables of values that divide cleanly, except
the drip rates, rounded to the unit, and the numbers of boxes and ampoules, rounded up
(`src/lib/dose-drill.ts`). Script concordance questions are left out: their marking needs the answers
of a real panel of experts.

### 3.4 Studying for a local, current-year exam

Local programmes differ (first cycles are set per faculty; the 2026 nursing
framework fixes no hours or semester for pharmacology), and there are too many
faculties and institutes to map by hand. The site does not try to know each
local programme. It lets the people who know it describe it.

1. **Lessons are small and topic-based,** so any local course can be rebuilt
   from them. Search and a topic index work without choosing a track.
2. **"Je prépare un partiel" mode:** the student ticks the topics on their own
   syllabus and gives the exam date. The site builds the revision set and
   schedules the cards to peak on that date. Nothing about the university is
   needed.
3. **Shareable parcours:** an ordered selection of lessons saved as a link
   ("Pharmacologie DFGSM3, Caen, semestre 1"). A class representative or a
   teacher builds it once and the whole year group uses it.
4. **Teacher-verified parcours:** a teacher's selection gets a badge and the
   Moodle export. This is the same step as adopting the site in a course.
5. **Pilot faculties first:** curated parcours for Caen and for the reviewing
   colleagues' faculties, then growth through items 3 and 4.

As built (item 2): the exam mode of `/revision/`. The choice is by lesson. Cards never
seen are spread over the days that remain except the last three, fundamentals first; in
the last three days every started card comes back once. These rules are in
`src/lib/exam.ts`, to be tuned with real students.

As built (item 3): the page `/parcours/`. The selection, its name and an optional exam date are
held in the link itself, after the `#`, so the server keeps and receives nothing. A reader turns
the parcours into their own exam plan in one click.

Questions are tagged by topic, difficulty and format, not by university. Past
exam papers are not hosted: they belong to the faculties.

## 4. Technology

| Need | Choice | Reason |
| --- | --- | --- |
| Site generator | Astro with MDX and content collections | Schema-validated lesson files, interactive components loaded only where used, extra build outputs |
| Math | KaTeX at build time | |
| Interactive widgets | Small TypeScript components, plain SVG | No heavy dependency; the same code runs in the SCORM package |
| Spaced repetition | ts-fsrs in the browser, state in localStorage | Works with no account |
| Sync (optional) | Supabase, Paris region, row-level security | Free tier: 50,000 monthly users, 500 MB |
| Sign-in | Google or email one-time code | Needs a custom SMTP provider: the built-in sender is limited to 2 messages an hour |
| Hosting | Cloudflare Pages (or GitHub Pages) | Free; GitHub Pages terms exclude commercial use |
| Phone application | Installable web app (`@vite-pwa/astro`): manifest and service worker | No store, no fee, one codebase; a store listing (Trusted Web Activity) can come later |
| Analytics | Consent-exempt audience measurement only | CNIL conditions: no cross-site tracking |

The site works fully without an account. The account only adds phone and laptop
sync, with data export and account deletion in one click.

As built: the account section of `/revision/` syncs the review progress (one row per
account, merged card by card, the state reviewed last wins). It is the duels account.
Not yet tried against a real Supabase project.

Supabase pauses free projects after a week of low activity. Real use prevents
this; if the site gets traction, the paid plan (25 USD a month) replaces any
keep-alive job.

## 5. Moodle and teachers

One lesson source, three outputs:

1. **Question bank in Moodle XML:** imports natively; first thing to offer.
2. **SCORM 1.2 package per lesson:** the interactive lesson with completion and
   score sent to the gradebook; static files, no server. SCORM 2004 is not
   supported by Moodle and is not a target.
3. **LTI 1.3:** sign-on and grade return from the live site. Needs a server on
   our side; deferred until a faculty asks.

A plain link or iframe always works, without grades.

As built: outputs 1 and 2 exist. The SCORM score is the share of in-lesson
checks answered correctly; the graded quiz is the question bank. Both still
need a first import into a real Moodle (a teacher's sandbox course is enough).

To ask directly: whether UNESS (the medicine platform, Moodle-based) accepts
SCORM packages, and how a public course gets validated by a deans' conference.
Nursing institutes mostly use their partner university's Moodle (to confirm).

Evidence page for teachers: Freeman 2014 (doi:10.1073/pnas.1319030111), Hew and
Lo 2018 (doi:10.1186/s12909-018-1144-z), Trumble 2024
(doi:10.1007/s10459-023-10274-3), Rayamajhi 2024 (doi:10.1016/j.nedt.2024.106295).

## 6. Authoring and review

1. Pick the lesson and its curriculum ids.
2. Collect primary sources: official programme text, product characteristics
   summaries, HAS and ANSM publications, the reference recommendations.
3. Claude drafts the lesson, cards and questions, each claim with its source.
4. Basile checks claim against source, then sets `author-checked`.
5. A colleague checks, then `peer-checked`. The page shows reviewers and date.
6. Each published lesson has a "report an error" link and a review date; a
   lesson not re-reviewed within a set period is flagged.

Source rules:

- Renal dose adjustment is taught from the CKD-EPI estimate: the HAS (2021,
  updated 2023) says to stop using Cockcroft-Gault for this. A Cockcroft-Gault
  calculator is therefore not built as a default tool.
- Interactions cite the product characteristics summaries. The ANSM
  interactions thesaurus stopped at September 2023 and goes offline in June 2027.
- HAS content and the public medicines database are reusable with attribution.
- The CRAT forbids reuse: cite and link only.
- pharmacomedicale.org, the Collège textbook and Vidal are all rights reserved:
  no copying.
- LiSA sheets sit behind a login with unknown terms; the item titles come from
  the Journal officiel instead.

## 7. Legal

- **Data protection:** email and learning progress are ordinary personal data.
  Needed: privacy notice, processing agreement with Supabase, Paris region,
  export and deletion. Consent rules for under-15s rarely apply to this audience.
- **Calculators:** kept outside medical-device scope by a stated teaching
  purpose everywhere, fictitious cases, visible formula and working, no dose
  recommendation, no saving of patient values, and the mention "not for patient
  care". A disclaimer alone is not enough.
- **Licence:** CC BY-NC-SA 4.0 for the lessons (confirmed by Basile on 2026-12-27); the author
  keeps commercial rights. Every downloaded file names the author, the licence and the lesson's
  address (when the build knows it: `SITE_URL`). No licence is chosen for the source code or the practice exams.
- **AI use:** stated openly on the site. Keep drafts and revision history as
  evidence of authorship.
- **Legal notices:** law 2004-575, article 1-1 (read in the adopted text of law 2024-449,
  article 48; to confirm in the consolidated version). A non-professional publisher may give
  the host's name and address only, if the host holds the publisher's identity. Otherwise:
  name, home address, telephone, director of publication, and the host with its telephone.
  The page `/a-propos/` lists what is not decided (`src/lib/about.ts`).

## 8. Build order

The lessons left to write, batch by batch, are listed in [ROADMAP.md](ROADMAP.md).

**Milestone 0, foundations**
- Human re-read of the curriculum map against Legifrance.
- Repository, Astro project, lesson schema with review fields, build gate.

**Milestone 1, one lesson end to end**
- Lesson "Clairance, volume de distribution, demi-vie" with the curve sandbox,
  blocks for every track, tier 1 and 2 cards, ten questions.
- Review queue in the browser. Moodle XML and SCORM 1.2 outputs.
- Test with about 20 students and two teachers.

**Milestone 2, shared first-cycle core**
- Pharmacokinetics, pharmacodynamics, autonomic nervous system, variability,
  adverse effects and pharmacovigilance, prescribing rules.
- Track coverage pages for all tracks. Optional account and sync.

**Milestone 3, one flagship per track**
- Anticoagulants across tracks: medicine item 330 and SDD 248, pharmacy
  dispensing and follow-up, nursing UE B.1 and surveillance, dental bleeding risk.
  Drafted as four lessons: haemostasis and the three families, heparins, vitamin K antagonists,
  direct oral anticoagulants.
- Nursing dose-calculation trainer.
- Nurse and midwife prescribing lists as lessons.

**Milestone 4, breadth and exams**
- The 17 classes of item 330, anti-infectives (177), analgesics (135).
- Simulators 2 to 5 of section 3.3.

**Milestone 5, evaluation and adoption**
- Controlled evaluation of one module with a partner faculty, for publication.
- Approach the Collège national de pharmacologie médicale and the SFPT.
- Simulators 6 and 7; LTI if asked.

## 9. Open points

To verify before relying on them:

Closed on 2026-12-04 from the documents in `sources/`: medicine first-cycle
annex, the official situations de départ, the 59 internship items, the full
2025 pharmacy annex, the nurse prescribing annexes, the midwife prescribing
list (annex 41-4, version of 30 October 2026), the advanced-practice
prescribing lists, the podiatry prescribing list.

- Nursing 2009 annex V: unit sheets for UE 2.11 (S1, S3, S5) and UE 4.4.
- Advanced practice nurses: the 2025 arrêté was read in its initial version;
  check for later amendments and the outcome of the Conseil d'État challenge.
- Podiatry: annexes of the 2012 arrêté (the two pharmacology units), published
  separately in the Bulletin officiel Santé 2012/06.
- Medicine: LiSA sheets and their terms of use (no access); the ECOS scoring
  grid (the candidate guide does not give it).
- Dentistry: current status of the 2015 and 2013 recommendations.

To decide:

- Site name and domain. Decide before telling students to install the application: an
  installed copy and its progress are tied to the address it was installed from.
- Sign-in method: decided on 2026-12-09 for the duels page, e-mail link or one-time code,
  no password. Since 2026-12-28, the code only: mail filters use up the links. The sync account should reuse it.
- Which colleagues review, and for which tracks.

## 10. Continuing education (parked)

- The 2027 social security financing bill (article 33) would abolish the ANDPC
  and replace the DPC obligation with periodic certification for the seven
  professions with an ordre. Not adopted as of 1 December 2026; new reading from
  8 December.
- No text was found on what a hospital practitioner on leave must declare for a
  private activity. Ask the CNG and the hospital director in writing before
  creating a company.
- A paid offer could not be hosted on GitHub Pages.

Revisit once the law is final.
