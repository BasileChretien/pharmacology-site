// SCORM 1.2 run-time: finding the platform's API and telling it how the learner did.
// Nothing here touches the page, so it can be tested without a browser.

export interface ScormApi {
  LMSInitialize(parameter: string): string;
  LMSSetValue(element: string, value: string): string;
  LMSGetValue(element: string): string;
  LMSCommit(parameter: string): string;
  LMSFinish(parameter: string): string;
}

/** The parts of a browser window the search looks at. */
export interface ApiHolder {
  API?: ScormApi;
  parent?: ApiHolder;
  opener?: ApiHolder | null;
}

export type LessonStatus = 'incomplete' | 'completed';

export interface Outcome {
  status: LessonStatus;
  /** Share of correct checks out of all checks, 0 to 100; null before any answer. */
  score: number | null;
}

const MAX_FRAME_DEPTH = 10;

function apiInFrames(start: ApiHolder): ScormApi | null {
  let current: ApiHolder | undefined = start;
  for (let depth = 0; current && depth < MAX_FRAME_DEPTH; depth += 1) {
    if (current.API) return current.API;
    const parent: ApiHolder | undefined = current.parent;
    if (!parent || parent === current) return null;
    current = parent;
  }
  return null;
}

/** The platform exposes its API on a parent frame, or on the window that opened this one. */
export function findApi(start: ApiHolder): ScormApi | null {
  try {
    return apiInFrames(start) ?? (start.opener ? apiInFrames(start.opener) : null);
  } catch {
    // A frame from another site cannot be read: there is no API to reach.
    return null;
  }
}

export function outcome(totalChecks: number, results: readonly boolean[]): Outcome {
  if (totalChecks <= 0) return { status: 'completed', score: null };
  const correct = results.filter(Boolean).length;
  return {
    status: results.length >= totalChecks ? 'completed' : 'incomplete',
    score: results.length === 0 ? null : Math.round((100 * correct) / totalChecks),
  };
}

export function report(api: ScormApi, result: Outcome): void {
  api.LMSSetValue('cmi.core.lesson_status', result.status);
  if (result.score !== null) {
    api.LMSSetValue('cmi.core.score.min', '0');
    api.LMSSetValue('cmi.core.score.max', '100');
    api.LMSSetValue('cmi.core.score.raw', String(result.score));
  }
  api.LMSCommit('');
}

export function formatSessionTime(milliseconds: number): string {
  const totalSeconds = Math.max(0, milliseconds) / 1000;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number, width: number): string => String(value).padStart(width, '0');
  return `${pad(hours, 4)}:${pad(minutes, 2)}:${seconds.toFixed(2).padStart(5, '0')}`;
}
