// Integrity of the lesson files on disk: schema, curriculum references, sources.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { collectIds, loadCurriculum, unknownRefs } from "../src/lib/curriculum";
import { publishProblems } from "../src/lib/review";
import {
  cardsFileSchema,
  lessonSchema,
  questionsFileSchema,
} from "../src/lib/schemas";

const LESSONS_DIR = join(process.cwd(), "content", "lessons");
const ids = collectIds(loadCurriculum());
const trackIds = new Set(loadCurriculum().tracks.map((t) => t.id));

function frontmatter(file: string): unknown {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, "utf8"));
  if (!match) throw new Error(`No frontmatter in ${file}`);
  return parse(match[1]);
}

function readYaml(file: string): unknown {
  return existsSync(file) ? parse(readFileSync(file, "utf8")) : undefined;
}

const slugs = readdirSync(LESSONS_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

describe("lesson files", () => {
  it("finds at least one lesson", () => {
    expect(slugs.length).toBeGreaterThan(0);
  });

  describe.each(slugs)("%s", (slug) => {
    const dir = join(LESSONS_DIR, slug);
    const lesson = lessonSchema.parse(frontmatter(join(dir, "index.mdx")));
    const cards = cardsFileSchema.parse(
      readYaml(join(dir, "cards.yaml")) ?? { cards: [] },
    ).cards;
    const questions = questionsFileSchema.parse(
      readYaml(join(dir, "questions.yaml")) ?? { questions: [] },
    ).questions;

    it("numbers each citation by the position of its source", () => {
      const text = readFileSync(join(dir, "index.mdx"), "utf8");
      const order = lesson.sources.map((s) => s.id);
      const wrong = [...text.matchAll(/\[\[(\d+)\]\]\(#source-([\w-]+)\)/g)]
        .filter(([, number, id]) => order.indexOf(id) + 1 !== Number(number))
        .map(([citation]) => citation);
      expect(wrong).toEqual([]);
    });

    it("links to other lessons by a relative address that exists", () => {
      const text = readFileSync(join(dir, "index.mdx"), "utf8");
      const targets = [...text.matchAll(/\]\(\.\.\/([^/)#]+)/g)].map(
        (m) => m[1],
      );
      expect(targets.filter((t) => !slugs.includes(t))).toEqual([]);
      // A link that is neither "../slug/", an anchor, nor a web address leads nowhere.
      expect(
        text.match(/\]\((?!\.\.\/|#|https?:|mailto:)[^)]*\)/g) ?? [],
      ).toEqual([]);
    });

    it("references only ids that exist in the curriculum map", () => {
      expect(unknownRefs(lesson.curriculum, ids)).toEqual([]);
    });

    it("links to other pages with relative addresses", () => {
      // A link that starts with a slash skips the base path of the published site and breaks there.
      const text = readFileSync(join(dir, "index.mdx"), "utf8");
      expect(text.match(/\]\(\/[^)]*\)/g) ?? []).toEqual([]);
    });

    it("has no unfinished citation marker", () => {
      const text = readFileSync(join(dir, "index.mdx"), "utf8");
      expect(text.match(/\{\{[a-z][a-z0-9, -]*\}\}/g) ?? []).toEqual([]);
    });

    it("has no table row cut off from its header by a blank line", () => {
      const lines = readFileSync(join(dir, "index.mdx"), "utf8").split(/\r?\n/);
      const orphans = lines.filter(
        (line, i) =>
          line.startsWith("|") &&
          !(lines[i - 1] ?? "").startsWith("|") &&
          !/^\|[\s:|-]+$/.test(lines[i + 1] ?? ""),
      );
      expect(orphans).toEqual([]);
    });

    it("has no Markdown emphasis in cards and questions, which are shown as plain text", () => {
      const text = JSON.stringify([cards, questions]);
      expect(text.match(/\*[A-Za-zÀ-ÿ][^*"]*\*/g) ?? []).toEqual([]);
    });

    it("uses only known tracks", () => {
      const used = [lesson, ...cards, ...questions].flatMap((x) => x.tracks);
      expect(used.filter((t) => t !== "all" && !trackIds.has(t))).toEqual([]);
    });

    it("has unique card and question ids", () => {
      const all = [...cards, ...questions].map((x) => x.id);
      expect(new Set(all).size).toBe(all.length);
    });

    it("is fully sourced once it is marked as checked", () => {
      if (lesson.review.status === "drafted") return;
      expect(publishProblems(lesson, [...cards, ...questions])).toEqual([]);
    });
  });
});
