/**
 * Waits for `work`, but no longer than `limitMs`. True once it is over, whatever its outcome;
 * false when it still runs. Never fails, and does not stop the work.
 */
export async function overWithin(work: Promise<unknown>, limitMs: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), limitMs);
  });
  const over = work.then(
    () => true,
    () => true,
  );
  const result = await Promise.race([over, limit]);
  clearTimeout(timer);
  return result;
}
