import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

// The screens must show and compare the WETH address of the network they
// show (src/dex/services/weth.ts), not the build's hardhat constant, which
// is wrong on sepolia and amoy.
function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(dir, entry.name))
      : /\.tsx?$/.test(entry.name)
        ? [join(dir, entry.name)]
        : [],
  );
}

void test('no screen reads the hardhat WETH constant', () => {
  const root = new URL('../src/', import.meta.url).pathname;
  const hits = ['dex', 'layout', 'account', 'app']
    .flatMap((dir) => files(join(root, dir)))
    .flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .map((line, i) => [file.slice(root.length), i + 1, line] as const)
        .filter(([, , line]) => line.includes('hardhat_weth_address')),
    )
    .map(([file, n, line]) => `${file}:${n}: ${line.trim()}`);
  assert.deepEqual(hits, []);
});
