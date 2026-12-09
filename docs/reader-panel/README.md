# Reader panel

Every lesson is read by two kinds of simulated reader before it goes to Basile: students, who
say what was unclear and what they wished to know, and a pharmacology professor, who says what
is missing, doubtful or badly ordered. Their feedback is then taken into account. Basile asked
for this on 2026-12-09, for the lessons already written and for every new one.

## When

After the lesson's draft passes `npm run check` and the tests, and before its pull request is
opened. Run it again on a lesson only when its text changes substantially.

## How

1. Start two agents per lesson, in parallel, each given one brief from this folder and the
   lesson folder (`content/lessons/<slug>/`):
   - `brief-student.md`: a smaller model is enough (`sonnet`, effort `medium`).
   - `brief-professor.md`: the session's model, effort `medium`.
   The agents read the three lesson files and change nothing; the professor may also read
   the curriculum entries of the lesson's ids.
2. Sort every point they raise into one of three groups:
   - **Wording and order** (an undefined term, a dense sentence, a missing step, a section in
     the wrong place, an ambiguous card or question): fix it, using only what the lesson's
     sources already say.
   - **Missing or doubtful content** (a concept to add, a statement to qualify): check it
     against a listed source, or read a new primary source and add it to the lesson. A reader's
     word is never a source: nothing is added or corrected from the panel's memory, or from
     Claude's.
   - **Set aside**: out of the lesson's scope, belongs to another lesson, contradicted by
     the source, or neither confirmed nor contradicted by any source read. Keep one line
     saying why, and list the last kind for Basile: it is never applied on the reader's word.
3. Apply the first two groups, run the checks, and look at the page at 375 px.
4. Put the three groups in the pull request description under "Reader panel", so Basile sees
   what the readers asked for, what changed and what was left.

## Length

Never drop or shorten what students are taught to keep a lesson short (Basile, 2026-12-09).
When a revised lesson has grown too long to read in one sitting, propose splitting it into
sub-lessons instead.

## Limits

The readers are models, not students or colleagues. They find unclear writing and gaps well;
they do not replace Basile's own read, and the lesson stays `drafted` until he sets
`author-checked`.
