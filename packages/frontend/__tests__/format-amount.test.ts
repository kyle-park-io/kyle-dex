import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { formatAmount, nativeSymbol } from '../src/global/format-amount.ts';
import { addChainParams } from '../src/metamask/add-chain-params.ts';

void test('an account balance in wei reads in ETH', () => {
  // example-alice on the example hardhat chain
  assert.equal(formatAmount('100000000000000000000'), '100');
  assert.equal(formatAmount('25000000000000000000'), '25');
  assert.equal(formatAmount('0'), '0');
});

void test('a 24-digit token balance reads as a short number', () => {
  // example-alice's tokenA balance, which the Balance panel printed raw
  assert.equal(formatAmount('909731547103417312054961'), '909,731.5471');
  assert.equal(formatAmount('250000000000000000000000'), '250,000');
  // an LP balance
  assert.equal(formatAmount('1999999999999999000'), '1.9999');
});

void test('decimals are cut, not rounded up', () => {
  assert.equal(formatAmount('1999999999999999999'), '1.9999');
});

void test('a balance too small to show is not shown as zero', () => {
  assert.equal(formatAmount('1000'), '< 0.0001');
  assert.equal(formatAmount('100000000000000'), '0.0001');
});

void test('a value that is not a whole number comes back unchanged', () => {
  assert.equal(formatAmount(undefined), '');
  assert.equal(formatAmount('not a number'), 'not a number');
});

void test('the native coin symbol follows the network', () => {
  assert.equal(nativeSymbol('hardhat'), 'ETH');
  assert.equal(nativeSymbol('sepolia'), 'ETH');
  // Polygon replaced MATIC with POL as the gas token; Amoy's is POL
  // (docs.polygon.technology/pos/reference/rpc-endpoints, 2026-11-29).
  assert.equal(nativeSymbol('amoy'), 'POL');
});

void test('MetaMask adds amoy with the symbol the account screen shows', () => {
  const amoy = addChainParams('amoy');
  assert.ok(amoy !== undefined, 'addChainParams has no amoy entry');
  assert.deepEqual(amoy.nativeCurrency, {
    name: 'POL',
    symbol: nativeSymbol('amoy'),
    decimals: 18,
  });
  const text = readFileSync(
    new URL('../src/metamask/add-chain-params.ts', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(text, /MATIC|Matic/);
});
