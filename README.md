# Pharmacology site

A free site for learning pharmacology, written for French health students and organised by
each track's official programme. Work in progress: no lesson is published yet.

## Run it

```
npm install
npm run dev
```

Then open http://localhost:4321. In development, draft lessons are shown with a notice. A
build (`npm run build`) leaves out every lesson that has not been checked by a named person
or that has an unsourced card or question.

## Write a lesson

Copy `content/lessons/demo-format/` to a new folder; the folder name becomes the address.
That model lesson is shown in development only.

- `index.mdx`: the header lists the curriculum ids the lesson covers, its review status and
  its sources. The text below is Markdown, with LaTeX formulas and `<Bloc filieres="...">`
  parts shown only to the tracks they name.
- `cards.yaml`: review cards in three tiers.
- `questions.yaml`: practice questions.

`npm test` checks that every curriculum id exists and that a checked lesson is fully sourced.

## Licence

The lessons (texts, cards, questions and diagrams) are published under
[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), credited to Basile
Chrétien. This covers a lesson as the site shows it and as its downloaded files contain it,
diagrams included. No licence has been chosen for the source code of this repository, nor for
the practice exams. The documents in `sources/` keep the terms of their authors.

## More

- [docs/PLAN.md](docs/PLAN.md): the plan and what is still unverified.
- [docs/features.svg](docs/features.svg): what works, what is partial, what is planned.
- [curriculum/curriculum.yaml](curriculum/curriculum.yaml): the programme of each track.
