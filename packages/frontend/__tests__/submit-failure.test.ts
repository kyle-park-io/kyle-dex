import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import { submitFailureMessage } from '../src/dex/services/submit-failure.ts';

// An axios error as the browser gets it from the example backend.
function answered(status: number, message: string): AxiosError {
  const config = { headers: new AxiosHeaders() };
  const response: AxiosResponse = {
    status,
    statusText: '',
    headers: {},
    config,
    data: { statusCode: status, message },
  };
  return new AxiosError(
    `Request failed with status code ${status}`,
    'ERR_BAD_RESPONSE',
    config,
    {},
    response,
  );
}

function noAnswer(): AxiosError {
  return new AxiosError('Network Error', 'ERR_NETWORK', {
    headers: new AxiosHeaders(),
  });
}

void test('no answer before the swap call says nothing was sent', () => {
  assert.equal(
    submitFailureMessage(noAnswer(), 'swap', 'approval'),
    'The DEX server did not answer, so the swap was not sent. Close this window and try again.',
  );
});

void test('no answer to the swap call says it may have been sent', () => {
  assert.equal(
    submitFailureMessage(noAnswer(), 'swap', 'main'),
    'The DEX server did not answer, so it is not known whether the swap was sent. Check your balances in the Balance panel before you try again.',
  );
});

void test('an account without a server wallet gets a next step, not the server sentence', () => {
  const message = submitFailureMessage(
    answered(
      500,
      'wallet is not existed, address : 0x000000000000000000000000000000000000dEaD',
    ),
    'swap',
    'approval',
  );
  assert.equal(
    message,
    'The server has no wallet for this account, so the swap was not sent. Choose another account in the header and try again.',
  );
  assert.doesNotMatch(message, /existed|0x/);
});

void test('a known revert reason reads in plain words', () => {
  assert.equal(
    submitFailureMessage(
      answered(500, 'execution reverted: "Router: INSUFFICIENT_OUTPUT_AMOUNT"'),
      'swap',
      'main',
    ),
    'The contract refused the swap, and no tokens moved: the swap would return less than the minimum amount. Enter a smaller amount or choose another path.',
  );
  assert.match(
    submitFailureMessage(
      answered(
        500,
        'execution reverted: "TransferHelper::transferFrom: transferFrom failed"',
      ),
      'liquidity',
      'main',
    ),
    /^The contract refused the liquidity deposit, and no tokens moved: the account does not hold enough/,
  );
});

void test('an unknown revert reason is quoted with a next step', () => {
  assert.equal(
    submitFailureMessage(
      answered(500, 'execution reverted: "Pair: LOCKED"'),
      'swap',
      'main',
    ),
    'The contract refused the swap, and no tokens moved. The contract gave the reason "Pair: LOCKED". Check the tokens and the amounts, and try again.',
  );
});

void test('any other server failure says whether the call could have been sent', () => {
  assert.equal(
    submitFailureMessage(
      answered(500, 'example amoy RPC is not reachable'),
      'liquidity',
      'main',
    ),
    'The server could not finish the request, so it is not known whether the liquidity deposit was sent. Check your balances in the Balance panel before you try again.',
  );
  assert.equal(
    submitFailureMessage(answered(404, 'router not found'), 'swap', 'prepare'),
    'The server could not finish the request, so the swap was not sent. Close this window and try again.',
  );
  assert.equal(
    submitFailureMessage(
      answered(400, 'Bad Request Exception'),
      'swap',
      'main',
    ),
    'The server did not accept the request, so the swap was not sent. Reload the page and try again.',
  );
});
