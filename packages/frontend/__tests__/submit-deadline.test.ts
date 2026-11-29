import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// The router's swap and liquidity functions take a deadline as their last
// argument, the Unix time after which the transaction fails, so one that
// waits too long to confirm does not trade at a price the user no longer
// sees. Deadline 0 is already past: a router that checks it (Uniswap V2's
// ensure) refuses the call, and one that does not lets it wait forever.
function routerCalls(): Array<{ where: string; deadline: string }> {
  return ['Swap.tsx', 'Staking.tsx'].flatMap((name) => {
    const text = readFileSync(
      new URL(`../src/dex/components/${name}`, import.meta.url),
      'utf8',
    );
    const calls = text.matchAll(
      /function: '((?:swapExact|addLiquidity)\w*)',\s*args: \[([^\]]*)\]/g,
    );
    return [...calls].map((m) => {
      const args = m[2]
        .split(',')
        .map((a) => a.trim())
        .filter((a) => a !== '');
      const line = text.slice(0, m.index).split('\n').length;
      return { where: `${name}:${line} ${m[1]}`, deadline: args.at(-1) ?? '' };
    });
  });
}

void test('every router call in the swap and staking screens sends a deadline after now', () => {
  const calls = routerCalls();
  // two swaps (with ETH, with a token) and three deposits
  assert.equal(calls.length, 5);
  assert.deepEqual(
    calls.filter((c) => c.deadline !== 'submitDeadline()'),
    [],
  );
});

void test('the deadline is 20 minutes after now, in whole seconds', async () => {
  const { submitDeadline, DEADLINE_MINUTES } =
    await import('../src/dex/services/deadline.ts');
  assert.equal(DEADLINE_MINUTES, 20);
  assert.equal(
    submitDeadline(1_700_000_000_999),
    String(1_700_000_000 + 20 * 60),
  );
});
