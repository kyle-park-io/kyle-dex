import axios from 'axios';
import { SUBMIT_TIMEOUT_MS } from '../axios/Dex.axios.submit.ts';

// What the swap and staking modals say when a submission fails. The server
// answers a failed submission with 500 and its own sentence ("wallet is not
// existed, address : 0x…", 'execution reverted: "Router: …"'), and the modals
// used to print that sentence as it was, or nothing at all when the server
// did not answer. Each message here says what happened, whether anything was
// sent, and what to do next.

// Which request failed: the router lookup before anything is sent, one of
// the token approvals, or the swap or liquidity call itself.
export type SubmitStage = 'prepare' | 'approval' | 'main';

// "swap" or "liquidity", as the modal names the action.
export type SubmitAction = 'swap' | 'liquidity';

const NOUN: Record<SubmitAction, string> = {
  swap: 'swap',
  liquidity: 'liquidity deposit',
};

// Revert reasons of the DEX contracts (Router, Library, Pair, TransferHelper)
// in plain words, each with what to change.
const REVERTS: Array<[RegExp, string]> = [
  [
    /INSUFFICIENT_OUTPUT_AMOUNT/,
    'the swap would return less than the minimum amount. Enter a smaller amount or choose another path.',
  ],
  [
    /INSUFFICIENT_LIQUIDITY/,
    'a pair on this path has no liquidity. Choose a path through pairs that have liquidity on the chart.',
  ],
  [
    /INSUFFICIENT_INPUT_AMOUNT/,
    'the amount is too small to swap. Enter a larger amount.',
  ],
  [
    /INSUFFICIENT_[AB]_AMOUNT/,
    "the two amounts do not match the pair's price. Use the calculated amounts and try again.",
  ],
  [
    /INVALID_PATH/,
    'the token path is not valid for this swap. Choose the tokens again.',
  ],
  [
    /IDENTICAL_ADDRESSES/,
    'the path has the same token twice in a row. Choose two different tokens for each step.',
  ],
  [
    /transferFrom failed|TRANSFER_FROM_FAILED/i,
    'the account does not hold enough of the token it pays with. Enter a smaller amount.',
  ],
  [/EXPIRED/, 'the deadline of the transaction passed. Try again.'],
];

function serverSentence(err: unknown): string | undefined {
  if (!axios.isAxiosError(err)) return undefined;
  const message = err.response?.data?.message;
  return typeof message === 'string' ? message : undefined;
}

export function submitFailureMessage(
  err: unknown,
  action: SubmitAction,
  stage: SubmitStage,
): string {
  const noun = NOUN[action];
  const notSent =
    stage === 'main'
      ? `it is not known whether the ${noun} was sent`
      : `the ${noun} was not sent`;
  const nextStep =
    stage === 'main'
      ? 'Check your balances in the Balance panel before you try again.'
      : 'Close this window and try again.';

  // No answer within SUBMIT_TIMEOUT_MS: the request may still reach the
  // chain, so after the main call it is not known whether it was sent.
  if (
    axios.isAxiosError(err) &&
    err.response === undefined &&
    (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT')
  ) {
    const seconds = SUBMIT_TIMEOUT_MS / 1000;
    return `The DEX server did not answer within ${seconds} seconds, so ${notSent}. ${nextStep}`;
  }

  // No answer at all: the server is down, the connection broke, or the
  // browser is offline.
  if (!axios.isAxiosError(err) || err.response === undefined) {
    return `The DEX server did not answer, so ${notSent}. ${nextStep}`;
  }

  const sentence = serverSentence(err) ?? '';
  if (sentence.startsWith('wallet is not existed')) {
    return `The server has no wallet for this account, so the ${noun} was not sent. Choose another account in the header and try again.`;
  }
  if (sentence.startsWith('execution reverted')) {
    const reason = /"([^"]*)"/.exec(sentence)?.[1] ?? '';
    const plain = REVERTS.find(([pattern]) => pattern.test(reason))?.[1];
    if (plain !== undefined) {
      return `The contract refused the ${noun}, and no tokens moved: ${plain}`;
    }
    const given =
      reason === '' ? 'gave no reason' : `gave the reason "${reason}"`;
    return `The contract refused the ${noun}, and no tokens moved. The contract ${given}. Check the tokens and the amounts, and try again.`;
  }
  if (err.response.status === 400) {
    return `The server did not accept the request, so the ${noun} was not sent. Reload the page and try again.`;
  }
  return `The server could not finish the request, so ${notSent}. ${nextStep}`;
}
