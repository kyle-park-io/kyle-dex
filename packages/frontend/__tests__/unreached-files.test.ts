import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

// Every file under packages/frontend/src and packages/backend/src must be
// reached by an import from the entry points (src/index.tsx, src/main.ts),
// a test, a .d.ts that tsconfig includes, or a path that a build config or
// script names. scripts/unreached-files.mjs builds that graph and prints
// the files it does not reach.
void test('no source file is unreached from the entry points', () => {
  const script = new URL(
    '../../../scripts/unreached-files.mjs',
    import.meta.url,
  ).pathname;
  const run = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(run.stderr, '');
  assert.deepEqual(
    run.stdout.split('\n').filter((line) => line !== ''),
    [],
  );
  assert.equal(run.status, 0);
});
