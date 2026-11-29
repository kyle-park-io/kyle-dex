import { formatUnits } from 'ethers';

// The server sends every amount in base units (wei) as a decimal string:
// account balances, token balances and LP balances. The DEX's tokens, its
// LP tokens and the native coins of hardhat, sepolia and amoy all have 18
// decimals (kyle-project-contracts: contracts/dex/KyleERC20.sol and the
// OpenZeppelin ERC20 default of contracts/dex/Token.sol).
export const DEFAULT_DECIMALS = 18;

// Shows a base-unit amount in whole units with thousands separators and at
// most `fractionDigits` decimals. Extra decimals are cut, not rounded, so a
// balance never shows more than the account holds. A non-zero amount too
// small to show reads "< 0.0001" instead of "0". A value that is not a whole
// number comes back as it is.
export function formatAmount(
  baseUnits: string | undefined,
  decimals: number = DEFAULT_DECIMALS,
  fractionDigits = 4,
): string {
  if (baseUnits === undefined) return '';
  if (!/^-?[0-9]+$/.test(baseUnits)) return baseUnits;
  const negative = baseUnits.startsWith('-');
  const [whole, fraction = ''] = formatUnits(
    negative ? baseUnits.slice(1) : baseUnits,
    decimals,
  ).split('.');
  const cut = fraction.slice(0, fractionDigits).replace(/0+$/, '');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  let text = cut === '' ? grouped : `${grouped}.${cut}`;
  if (text === '0' && /[1-9]/.test(fraction)) {
    text = `< 0.${'0'.repeat(fractionDigits - 1)}1`;
  }
  return negative && text !== '0' ? `-${text}` : text;
}

// The native coin's symbol on each network. metamask/add-chain-params.ts
// adds amoy to MetaMask with this symbol, so the wallet and the account
// screen agree.
// Amoy's gas token is POL: Polygon replaced MATIC with POL as the gas and
// staking token, and lists Amoy (chain ID 80002) with "Gas token POL"
// (https://docs.polygon.technology/pos/reference/rpc-endpoints and
// https://docs.polygon.technology/pos/concepts/tokens/pol, read 2026-11-29).
export function nativeSymbol(network: string | undefined): string {
  if (network === 'amoy') return 'POL';
  return 'ETH';
}
