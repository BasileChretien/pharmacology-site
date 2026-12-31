/**
 * To call before a button is disabled, as it then loses the focus. The function returned gives
 * the focus to that button, to press it again, unless the reader has moved to something else since.
 */
export function keepFocusFor(button: HTMLElement): () => void {
  const before = document.activeElement;
  return () => {
    const current = document.activeElement;
    if (current === null || current === document.body || current === before) button.focus();
  };
}
