// Runs inside a SCORM package: counts the lesson's checks and reports to the platform.
// Outside a platform (no API found) the lesson simply works without reporting.
import { findApi, formatSessionTime, outcome, report, type ApiHolder, type ScormApi } from './scorm';

/** Sent by the in-lesson checks (Verif, BacASable) when the reader has answered. */
export const CHECK_EVENT = 'verification';
const CHECK_SELECTOR = 'section.verif, section.bac';

export function mountScorm(): void {
  const started = Date.now();
  const results: boolean[] = [];
  let api: ScormApi | null = null;
  let finished = false;

  function connect(): ScormApi | null {
    if (api) return api;
    const found = findApi(window as unknown as ApiHolder);
    if (found && found.LMSInitialize('') !== 'false') api = found;
    return api;
  }

  /** Checks inside a part hidden for the reader's track do not count. */
  function totalChecks(): number {
    return [...document.querySelectorAll<HTMLElement>(CHECK_SELECTOR)].filter(
      (check) => !check.closest('[hidden]'),
    ).length;
  }

  function send(): void {
    const platform = connect();
    if (platform) report(platform, outcome(totalChecks(), results));
  }

  function finish(): void {
    if (finished || !api) return;
    finished = true;
    api.LMSSetValue('cmi.core.session_time', formatSessionTime(Date.now() - started));
    api.LMSCommit('');
    api.LMSFinish('');
  }

  document.addEventListener(CHECK_EVENT, (event) => {
    const detail = (event as CustomEvent<{ correct?: boolean }>).detail;
    results.push(detail?.correct === true);
    send();
  });
  window.addEventListener('pagehide', finish);
  send();
}
