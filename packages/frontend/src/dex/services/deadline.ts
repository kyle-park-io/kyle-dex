// The deadline the swap and staking screens send with every router call:
// the Unix time, in seconds, after which the transaction fails, so one that
// waits too long to confirm does not trade at a price the user no longer
// sees. Deadline 0 is already past (Uniswap V2's Router refuses it with
// EXPIRED).
//
// 20 minutes follows the Uniswap V2 SDK guide "Swapping", read on
// 2026-11-29 at https://docs.uniswap.org/sdk/v2/guides/trading (now
// https://developers.uniswap.org/docs/sdks/v2/guides/swapping):
// "const deadline = Math.floor(Date.now() / 1000) + 60 * 20 // 20 minutes
// from the current Unix time".
export const DEADLINE_MINUTES = 20;

// A decimal string, so it goes out as JSON as the other arguments do.
export function submitDeadline(nowMs: number = Date.now()): string {
  return String(Math.floor(nowMs / 1000) + DEADLINE_MINUTES * 60);
}
