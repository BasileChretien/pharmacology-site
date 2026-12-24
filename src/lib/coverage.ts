// What a track's programme has a lesson or a practice exam for, and what is still to come.
// An entry counts as soon as one of them is filed under it: that says something exists for it,
// not that the whole entry is taught.
import { frameworkEntries, type CurriculumEntry, type Framework, type FrameworkEntry, type Track } from './curriculum';

/** The part of a lesson, or of a practice exam, that the count needs. */
export interface LessonRef {
  slug: string;
  title: string;
  /** Track ids, or 'all'. */
  tracks: readonly string[];
  /** Curriculum ids the lesson is filed under. */
  curriculum: readonly string[];
  /** A practice exam: it covers entries, but is not one of the track's lessons. */
  exam?: boolean;
}

export interface CoveredEntry extends FrameworkEntry {
  lessons: LessonRef[];
}

export interface Tally {
  /** Entries with at least one lesson. */
  covered: number;
  total: number;
}

export interface FrameworkCoverage extends Tally {
  framework: Framework;
  entries: CoveredEntry[];
}

export interface TrackCoverage {
  /** Lessons a reader of this track sees. */
  lessons: LessonRef[];
  /** The editorial themes shared by every track's first cycle. */
  core: CoveredEntry[];
  coreTally: Tally;
  frameworks: FrameworkCoverage[];
  /** Every entry of the official frameworks together. */
  programme: Tally;
}

function tally(entries: readonly CoveredEntry[]): Tally {
  return {
    covered: entries.filter((e) => e.lessons.length > 0).length,
    total: entries.length,
  };
}

export function trackCoverage(
  track: Track,
  sharedCore: readonly CurriculumEntry[],
  allLessons: readonly LessonRef[],
): TrackCoverage {
  const seen = allLessons.filter((l) => l.tracks.some((t) => t === 'all' || t === track.id));
  const lessons = seen.filter((l) => !l.exam);
  const withLessons = (entry: FrameworkEntry): CoveredEntry => ({
    ...entry,
    lessons: seen.filter((l) => l.curriculum.includes(entry.id)),
  });

  const core = sharedCore
    .flatMap((e): FrameworkEntry[] =>
      typeof e.id === 'string' && typeof e.title === 'string' ? [{ id: e.id, title: e.title }] : [],
    )
    .map(withLessons);
  const frameworks = track.frameworks.map((framework) => {
    const entries = frameworkEntries(framework).map(withLessons);
    return { framework, entries, ...tally(entries) };
  });
  return {
    lessons,
    core,
    coreTally: tally(core),
    frameworks,
    programme: tally(frameworks.flatMap((f) => f.entries)),
  };
}

/** "5 sur 39", for a count shown beside its label. */
export function tallyLabel({ covered, total }: Tally): string {
  return `${covered} sur ${total}`;
}

/** The sentence under a framework's heading. */
export function tallySentence({ covered, total }: Tally): string {
  if (covered === 0) {
    return total > 1
      ? `Aucune des ${total} entrées n'a encore de leçon ni d'épreuve.`
      : "L'entrée n'a pas encore de leçon ni d'épreuve.";
  }
  const verb = covered > 1 ? 'ont' : 'a';
  return `${covered} ${covered > 1 ? 'entrées' : 'entrée'} sur ${total} ${verb} au moins une leçon ou une épreuve.`;
}
