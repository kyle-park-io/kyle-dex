import axios from 'axios';

// How long the swap and staking modals wait for one submission before they
// say it is not known whether it was sent (services/submit-failure.ts).
// axios waits forever by default, which left the modal on "submitting".
//
// Measured 2026-11-29 in example mode (script/server, curl from the same
// laptop, 20 runs each): approve min 4.7 ms, max 35.4 ms;
// swapExactTokensForTokens max 7.9 ms; swapExactETHForTokens (submitWithETH)
// max 8.4 ms. The example chain answers from memory, so these are the
// server's own time, not a chain's. The server's submit is ethers'
// wallet.sendTransaction: a few RPC calls and a broadcast, without waiting
// for the block. Sepolia and amoy could not be measured here (no outside
// network); the backend logs each submit's time ("submit ... took") for
// that. The timeout is two Ethereum slots, the slower of the two chains:
// "In Ethereum, time is divided up into twelve second units called
// 'slots'" (https://ethereum.org/en/developers/docs/blocks/, read
// 2026-11-29). Amoy is a Polygon PoS testnet with shorter blocks.
export const SUBMIT_TIMEOUT_MS = 2 * 12_000;

export async function submit(url: string, param: any): Promise<any> {
  const res = await axios.post(`${url}/common/submit`, param, {
    timeout: SUBMIT_TIMEOUT_MS,
  });
  return res.data;
}
export async function submitWithETH(url: string, param: any): Promise<any> {
  const res = await axios.post(`${url}/common/submitWithETH`, param, {
    timeout: SUBMIT_TIMEOUT_MS,
  });
  return res.data;
}
