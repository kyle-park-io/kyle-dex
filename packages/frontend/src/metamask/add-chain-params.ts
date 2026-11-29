import { nativeSymbol } from '../global/format-amount.ts';

// What wallet_addEthereumChain (EIP-3085) sends to MetaMask for a network
// that MetaMask may not know yet. MetaMask keeps these RPC and explorer URLs
// for the network, so they must be the ones the network documents.
export interface AddChainParams {
  chainId: string;
  chainName: string;
  nativeCurrency: { name: string; symbol: string; decimals: number };
  rpcUrls: string[];
  blockExplorerUrls: string[];
}

export function addChainParams(
  network: string | undefined,
): AddChainParams | undefined {
  switch (network) {
    case 'sepolia':
      return {
        chainId: '0xaa36a7',
        chainName: 'Sepolia',
        nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
        rpcUrls: ['https://rpc.sepolia.org'],
        blockExplorerUrls: ['https://sepolia.etherscan.io/'],
      };
    case 'amoy':
      return {
        chainId: '0x13882', // 80002
        chainName: 'Amoy',
        nativeCurrency: {
          name: 'POL',
          symbol: nativeSymbol('amoy'), // POL, Amoy's gas token
          decimals: 18,
        },
        // Polygon's Amoy table: "RPC endpoint https://polygon-amoy.drpc.org",
        // "Block Explorer https://amoy.polygonscan.com/"
        // (https://docs.polygon.technology/pos/reference/rpc-endpoints,
        // read 2026-11-29).
        rpcUrls: ['https://polygon-amoy.drpc.org'],
        blockExplorerUrls: ['https://amoy.polygonscan.com/'],
      };
    default:
      return undefined;
  }
}
