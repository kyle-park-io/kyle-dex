import { createSignal } from 'solid-js';
import { getWETH } from '../axios/Dex.axios.token';
import { globalState } from '../../global/constants';

// The WETH address of the network the screens show, as the server's config
// has it (GET utils/getWETH). The swap, staking and chart screens used the
// build's hardhat WETH constant instead, so on sepolia and amoy the WETH
// slot showed hardhat's address and the "is this WETH" checks (ETH swaps,
// ETH liquidity, WETH pair badges) compared against the wrong address.
// Empty until the server has answered for the current network.
const [wethAddress, setWethAddress] = createSignal('');

export { wethAddress };

export async function loadWeth(network: string): Promise<string> {
  setWethAddress('');
  const address: string = await getWETH(globalState.api_url, { network });
  setWethAddress(address);
  return address;
}

export function isWeth(address: string | undefined): boolean {
  const weth = wethAddress();
  return (
    weth !== '' &&
    address !== undefined &&
    address.toLowerCase() === weth.toLowerCase()
  );
}
