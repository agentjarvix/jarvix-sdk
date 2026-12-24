const second = 1_000;
const minute = 60 * second;
const hour = 60 * minute;

/** How long to wait after each failed attempt: eight attempts in about 28 hours, the first one immediate. */
const delays = [
  5 * second,
  5 * minute,
  30 * minute,
  2 * hour,
  5 * hour,
  10 * hour,
  10 * hour,
];

/** When to try again, or null when there are no more attempts and the event stays to be fetched. */
export function nextWebhookAttempt(failedAttempts: number, failedAt: Date): Date | null
{
  if (!Number.isSafeInteger(failedAttempts) || failedAttempts < 1)
  {
    throw new RangeError("The next attempt follows at least one that failed");
  }
  const delay = delays[failedAttempts - 1];
  return delay === undefined ? null : new Date(failedAt.getTime() + delay);
}
