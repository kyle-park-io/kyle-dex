import assert from 'node:assert/strict';
import { test } from 'node:test';
import axios, {
  AxiosError,
  AxiosHeaders,
  type InternalAxiosRequestConfig,
} from 'axios';
import * as submitApi from '../src/dex/axios/Dex.axios.submit.ts';
import { submitFailureMessage } from '../src/dex/services/submit-failure.ts';

// A submission the server never answers used to keep the modal on
// "submitting" for as long as the browser kept the request open (axios
// waits forever by default). Both submit requests must give up after
// SUBMIT_TIMEOUT_MS, and the modal must then say that it is not known
// whether the swap or deposit was sent.

void test('both submit requests give up after the submit timeout', async () => {
  const seen: Array<number | undefined> = [];
  const before = axios.defaults.adapter;
  axios.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    seen.push(config.timeout);
    return { data: {}, status: 201, statusText: '', headers: {}, config };
  };
  try {
    await submitApi.submit('/api', {});
    await submitApi.submitWithETH('/api', {});
  } finally {
    axios.defaults.adapter = before;
  }
  assert.equal(submitApi.SUBMIT_TIMEOUT_MS, 24_000);
  assert.deepEqual(seen, [24_000, 24_000]);
});

function timedOut(): AxiosError {
  // what axios 1.x raises when config.timeout passes
  return new AxiosError('timeout of 24000ms exceeded', 'ECONNABORTED', {
    headers: new AxiosHeaders(),
  });
}

void test('a swap call that timed out says it is not known whether it was sent', () => {
  assert.equal(
    submitFailureMessage(timedOut(), 'swap', 'main'),
    'The DEX server did not answer within 24 seconds, so it is not known whether the swap was sent. Check your balances in the Balance panel before you try again.',
  );
});

void test('an approval that timed out says the deposit was not sent', () => {
  assert.equal(
    submitFailureMessage(timedOut(), 'liquidity', 'approval'),
    'The DEX server did not answer within 24 seconds, so the liquidity deposit was not sent. Close this window and try again.',
  );
});
