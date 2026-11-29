import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { addChainParams } from '../src/metamask/add-chain-params.ts';

// Polygon lists Amoy with "RPC endpoint https://polygon-amoy.drpc.org" and
// "Block Explorer https://amoy.polygonscan.com/"
// (https://docs.polygon.technology/pos/reference/rpc-endpoints, read
// 2026-11-29). MetaMask keeps the rpcUrls and blockExplorerUrls it gets from
// wallet_addEthereumChain, so the values the DEX sends must be those.
void test('MetaMask gets the Amoy RPC and explorer that Polygon documents', () => {
  const amoy = addChainParams('amoy');
  assert.ok(amoy !== undefined);
  assert.equal(amoy.chainId, '0x13882'); // 80002
  assert.deepEqual(amoy.rpcUrls, ['https://polygon-amoy.drpc.org']);
  assert.deepEqual(amoy.blockExplorerUrls, ['https://amoy.polygonscan.com/']);
  assert.equal(amoy.nativeCurrency.symbol, 'POL');
});

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(dir, entry.name))
      : [join(dir, entry.name)],
  );
}

// The endpoints used before, which Polygon's page no longer lists.
void test('nothing in the repository names the old Amoy RPC or explorer', () => {
  const repo = new URL('../../../', import.meta.url).pathname;
  const places = [
    ...files(join(repo, 'packages/frontend/src')),
    ...files(join(repo, 'packages/backend/src')),
    ...files(join(repo, 'packages/backend/config')),
    join(repo, 'README.md'),
    join(repo, 'packages/backend/README.md'),
    join(repo, 'packages/frontend/README.md'),
  ];
  const hits = places
    .flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .map((line, i) => [file.slice(repo.length), i + 1, line] as const)
        .filter(([, , line]) =>
          /rpc-amoy\.polygon\.technology|oklink/.test(line),
        ),
    )
    .map(([file, n, line]) => `${file}:${n}: ${line.trim()}`);
  assert.deepEqual(hits, []);
});
