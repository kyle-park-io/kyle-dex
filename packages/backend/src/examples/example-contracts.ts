// Example contracts for example mode (script/server). Every address here is
// made up (0x000...) so nobody mistakes the example chain for a deployment.
// The ABIs are the fragments of kyle-project-contracts that this backend and
// the frontend call; script/setup writes them as artifacts/<Name>.json, the
// same files push2gke_artifact.sh copies from hardhat, so FsService.getAbi
// reads them through its usual path.
import { getAddress, Interface } from 'ethers';

export function exampleAddress(suffix: string): string {
  return getAddress(`0x${suffix.padStart(40, '0')}`);
}

export const ARTIFACT_ABIS: Record<string, string[]> = {
  DexCalc: [
    'function calcPair(address factory, address tokenA, address tokenB) pure returns (address)',
  ],
  Factory: [
    'event PairCreated(address indexed token0, address indexed token1, address pair, uint256 index)',
    'function allPairsLength() view returns (uint256)',
    'function getPair(address tokenA, address tokenB) view returns (address pair)',
  ],
  Router: [
    'function WETH() view returns (address)',
    'function factory() view returns (address)',
    'function addLiquidity(address tokenA, address tokenB, uint256 amountADesired, uint256 amountBDesired, uint256 amountAMin, uint256 amountBMin, address to, uint256 deadline) returns (uint256 amountA, uint256 amountB, uint256 liquidity)',
    'function addLiquidityETH(address token, uint256 amountTokenDesired, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline) payable returns (uint256 amountToken, uint256 amountETH, uint256 liquidity)',
    'function swapExactTokensForTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline) returns (uint256[] amounts)',
    'function swapExactETHForTokens(uint256 amountOutMin, address[] path, address to, uint256 deadline) payable returns (uint256[] amounts)',
  ],
  Token: [
    'event Transfer(address indexed from, address indexed to, uint256 value)',
    'event Approval(address indexed owner, address indexed spender, uint256 value)',
    'function name() view returns (string)',
    'function symbol() view returns (string)',
    'function decimals() view returns (uint8)',
    'function totalSupply() view returns (uint256)',
    'function balanceOf(address account) view returns (uint256)',
    'function allowance(address owner, address spender) view returns (uint256)',
    'function approve(address spender, uint256 value) returns (bool)',
    // scripts/dev/*.sh hand tokens to the user with transfer
    'function transfer(address to, uint256 value) returns (bool)',
  ],
  WETH: [
    'function balanceOf(address account) view returns (uint256)',
    'function totalSupply() view returns (uint256)',
    'function approve(address spender, uint256 value) returns (bool)',
  ],
  Pair: [
    'event Transfer(address indexed from, address indexed to, uint256 value)',
    'event Approval(address indexed owner, address indexed spender, uint256 value)',
    'event Mint(address indexed sender, uint256 amount0, uint256 amount1)',
    'event Burn(address indexed sender, uint256 amount0, uint256 amount1, address indexed to)',
    'event Swap(address indexed sender, uint256 amount0In, uint256 amount1In, uint256 amount0Out, uint256 amount1Out, address indexed to)',
    'event Sync(uint112 reserve0, uint112 reserve1)',
    'function token0() view returns (address)',
    'function token1() view returns (address)',
    'function totalSupply() view returns (uint256)',
    'function balanceOf(address account) view returns (uint256)',
    'function getReserves() view returns (uint112 _reserve0, uint112 _reserve1, uint32 _blockTimestampLast)',
    'function approve(address spender, uint256 value) returns (bool)',
  ],
};

export const exampleInterfaces: Record<string, Interface> = Object.fromEntries(
  Object.entries(ARTIFACT_ABIS).map(([name, abi]) => [
    name,
    new Interface(abi),
  ]),
);

// The artifact file the example contract's ABI comes from.
export function artifactOf(contractName: string): string {
  return contractName.includes('token') ? 'Token' : contractName;
}
