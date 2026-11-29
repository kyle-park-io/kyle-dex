// The example chain behind example:// RPC URLs. It answers the JSON-RPC
// requests ethers sends, from the example history in memory, and never opens
// a connection. It refuses raw transactions; example accounts use
// ExampleSigner, which checks a call against the example state and returns a
// receipt-like object without signing anything.
import {
  AbstractSigner,
  Interface,
  JsonRpcProvider,
  Network,
  ZeroAddress,
  MaxUint256,
  toQuantity,
  getAddress,
  type JsonRpcPayload,
  type JsonRpcResult,
  type JsonRpcError,
  type Provider,
  type TransactionRequest,
  type TransactionResponse,
  type TypedDataDomain,
  type TypedDataField,
  type Result,
} from 'ethers';
import { exampleInterfaces, artifactOf } from './example-contracts';
import {
  buildExampleNetwork,
  getAmountOut,
  EXAMPLE,
  type ExampleMode,
  type ExampleNetwork,
  type ExampleNetworkName,
} from './example-history';

export const EXAMPLE_URL_PREFIX = 'example://';
const ERROR_ABI = new Interface(['error Error(string)']);
const ZERO32 = `0x${'0'.repeat(64)}`;

class Revert extends Error {
  constructor(readonly reason: string | null) {
    super(reason ?? 'execution reverted');
  }
}

export function exampleModeFromEnv(): ExampleMode | null {
  const value = process.env.DEX_EXAMPLES;
  if (value === undefined || value === '') return null;
  if (value === 'seed' || value === 'empty') return value;
  throw new Error(
    `DEX_EXAMPLES is "${value}". Use "seed" or "empty", or leave it unset to run against real networks.`,
  );
}

export class ExampleChainProvider extends JsonRpcProvider {
  private readonly contracts = new Map<
    string,
    { name: string; iface: Interface }
  >();

  constructor(readonly chain: ExampleNetwork) {
    const network = new Network(`example-${chain.network}`, chain.chainId);
    super(undefined, network, { staticNetwork: network, batchMaxCount: 1 });
    for (const c of chain.contracts) {
      if (c.address === null || c.name === 'Token' || c.name === 'Pair') {
        continue;
      }
      this.contracts.set(c.address, {
        name: c.name,
        iface: exampleInterfaces[artifactOf(c.name)],
      });
    }
    for (const p of chain.pairs) {
      this.contracts.set(p.address, {
        name: 'Pair',
        iface: exampleInterfaces.Pair,
      });
    }
  }

  async _send(
    payload: JsonRpcPayload | JsonRpcPayload[],
  ): Promise<JsonRpcResult[]> {
    if (!this.chain.reachable) {
      throw new Error(
        `example ${this.chain.network} RPC is not reachable (the example of a disconnected source)`,
      );
    }
    const list = Array.isArray(payload) ? payload : [payload];
    // ethers reads { error } entries too; its type only names results.
    return list.map((p): JsonRpcResult => {
      const failed = (error: JsonRpcError['error']): JsonRpcResult =>
        ({ id: p.id, error }) as unknown as JsonRpcResult;
      try {
        return {
          id: p.id,
          result: this.answer(p.method, (p.params ?? []) as unknown[]),
        };
      } catch (err) {
        if (err instanceof Revert) {
          return failed({
            code: 3,
            message:
              err.reason === null
                ? 'execution reverted'
                : `execution reverted: ${err.reason}`,
            data:
              err.reason === null
                ? '0x'
                : ERROR_ABI.encodeErrorResult('Error', [err.reason]),
          });
        }
        return failed({ code: -32603, message: (err as Error).message });
      }
    });
  }

  private latest(): number {
    return this.chain.txs.length;
  }

  private block(n: number): Record<string, unknown> | null {
    const now = Math.floor(Date.now() / 1000);
    if (n === 0) {
      return this.blockJson(
        0,
        `0x${'b1'.padEnd(64, '0')}`,
        now - 31 * 86_400,
        [],
      );
    }
    const tx = this.chain.txs[n - 1];
    if (tx === undefined) return null;
    return this.blockJson(n, tx.blockHash, tx.timestamp, [tx.hash]);
  }

  private blockJson(
    n: number,
    hash: string,
    timestamp: number,
    txs: string[],
  ): Record<string, unknown> {
    return {
      hash,
      parentHash:
        n === 0 ? ZERO32 : (this.chain.txs[n - 2]?.blockHash ?? ZERO32),
      number: toQuantity(n),
      timestamp: toQuantity(timestamp),
      nonce: '0x0000000000000000',
      difficulty: '0x0',
      gasLimit: toQuantity(30_000_000),
      gasUsed: '0x0',
      miner: ZeroAddress,
      extraData: '0x',
      baseFeePerGas: '0x0',
      transactions: txs,
    };
  }

  private nonceOf(address: string): number {
    return this.chain.txs.filter((t) => t.from === address).length;
  }

  private answer(method: string, params: unknown[]): unknown {
    switch (method) {
      case 'eth_chainId':
        return toQuantity(this.chain.chainId);
      case 'net_version':
        return String(this.chain.chainId);
      case 'eth_blockNumber':
        return toQuantity(this.latest());
      case 'eth_getBlockByNumber': {
        const tag = String(params[0]);
        const n =
          tag === 'latest' || tag === 'pending' ? this.latest() : Number(tag);
        return this.block(n);
      }
      case 'eth_getBlockByHash': {
        const tx = this.chain.txs.find((t) => t.blockHash === params[0]);
        return tx === undefined ? null : this.block(tx.blockNumber);
      }
      case 'eth_getTransactionByHash': {
        const tx = this.chain.txs.find((t) => t.hash === params[0]);
        if (tx === undefined) return null;
        return {
          hash: tx.hash,
          blockHash: tx.blockHash,
          blockNumber: toQuantity(tx.blockNumber),
          transactionIndex: '0x0',
          type: '0x0',
          from: tx.from,
          to: tx.to,
          nonce: toQuantity(
            this.chain.txs.filter(
              (t) => t.from === tx.from && t.blockNumber < tx.blockNumber,
            ).length,
          ),
          gas: toQuantity(300_000),
          gasPrice: '0x0',
          input: '0x',
          value: '0x0',
          chainId: toQuantity(this.chain.chainId),
          // Not a signature: example transactions are never signed.
          v: '0x1b',
          r: ZERO32,
          s: ZERO32,
        };
      }
      case 'eth_getBalance': {
        const address = getAddress(String(params[0]));
        const account = this.chain.accounts.find((a) => a.address === address);
        return toQuantity(account?.eth ?? 0n);
      }
      case 'eth_getTransactionCount':
        return toQuantity(this.nonceOf(getAddress(String(params[0]))));
      case 'eth_gasPrice':
      case 'eth_maxPriorityFeePerGas':
        return '0x0';
      case 'eth_estimateGas':
        return toQuantity(300_000);
      case 'eth_getCode': {
        const address = getAddress(String(params[0]));
        return this.contracts.has(address) ? '0x60806040' : '0x';
      }
      case 'eth_call':
        return this.ethCall(
          params[0] as {
            to?: string;
            from?: string;
            data?: string;
            value?: string;
          },
        );
      // Listeners poll these. The history is fed in by seedExamples, so no
      // log is ever new.
      case 'eth_newFilter':
      case 'eth_newBlockFilter':
        return '0x1';
      case 'eth_getFilterChanges':
      case 'eth_getFilterLogs':
      case 'eth_getLogs':
        return [];
      case 'eth_uninstallFilter':
        return true;
      case 'eth_sendRawTransaction':
      case 'eth_sendTransaction':
        throw new Error('the example chain does not take transactions');
      default:
        throw new Error(`the example chain does not answer ${method}`);
    }
  }

  private ethCall(tx: {
    to?: string;
    from?: string;
    data?: string;
    value?: string;
  }): string {
    if (tx.to === undefined || tx.to === null) {
      throw new Revert(null);
    }
    const contract = this.contracts.get(getAddress(tx.to));
    // No code at that address: a real node returns empty data too.
    if (contract === undefined) return '0x';
    const parsed = contract.iface.parseTransaction({
      data: tx.data ?? '0x',
      value: tx.value ?? 0n,
    });
    if (parsed === null) throw new Revert(null);
    const from = tx.from === undefined ? ZeroAddress : getAddress(tx.from);
    const values = this.run(
      contract.name,
      getAddress(tx.to),
      parsed.name,
      parsed.args,
      from,
      BigInt(tx.value ?? 0),
    );
    return contract.iface.encodeFunctionResult(parsed.fragment, values);
  }

  private balance(token: string, holder: string): bigint {
    return this.chain.balances.get(token)?.get(holder) ?? 0n;
  }

  private pairOf(a: string, b: string): string | undefined {
    return this.chain.pairs.find(
      (p) =>
        (p.token0 === a && p.token1 === b) ||
        (p.token0 === b && p.token1 === a),
    )?.address;
  }

  private reservesFor(a: string, b: string): [bigint, bigint] {
    const address = this.pairOf(a, b);
    if (address === undefined) throw new Revert(null);
    const pair = this.chain.pairs.find((p) => p.address === address);
    const r = this.chain.reserves.get(address);
    if (pair === undefined || r === undefined) throw new Revert(null);
    return pair.token0 === a
      ? [r.reserve0, r.reserve1]
      : [r.reserve1, r.reserve0];
  }

  private amountsOut(amountIn: bigint, path: string[]): bigint[] {
    if (path.length < 2) throw new Revert('Library: INVALID_PATH');
    const amounts = [amountIn];
    for (let i = 0; i < path.length - 1; i++) {
      const [reserveIn, reserveOut] = this.reservesFor(path[i], path[i + 1]);
      if (amounts[i] <= 0n)
        throw new Revert('Library: INSUFFICIENT_INPUT_AMOUNT');
      if (reserveIn <= 0n || reserveOut <= 0n) {
        throw new Revert('Library: INSUFFICIENT_LIQUIDITY');
      }
      amounts.push(getAmountOut(amounts[i], reserveIn, reserveOut));
    }
    return amounts;
  }

  private requireFunds(token: string, from: string, amount: bigint): void {
    if (this.balance(token, from) < amount) {
      throw new Revert('TransferHelper::transferFrom: transferFrom failed');
    }
  }

  private run(
    name: string,
    address: string,
    fn: string,
    args: Result,
    from: string,
    value: bigint,
  ): unknown[] {
    const a = args.toArray();
    // Uniswap V2's Router runs ensure(deadline) on every swap and liquidity
    // function: require(deadline >= block.timestamp, 'UniswapV2Router:
    // EXPIRED') (UniswapV2Router02.sol line 19 of Uniswap/v2-periphery
    // master, read 2026-11-29). The deadline is the last argument of each. The Router of
    // kyle-project-contracts has this require commented out; the example
    // keeps it, so a screen that sends a past deadline fails here. The
    // block of the call is the next one, mined now.
    if (
      artifactOf(name) === 'Router' &&
      /^(swap|addLiquidity|removeLiquidity)/.test(fn)
    ) {
      const deadline = BigInt(a[a.length - 1]);
      if (deadline < BigInt(Math.floor(Date.now() / 1000))) {
        throw new Revert('Router: EXPIRED');
      }
    }
    switch (`${artifactOf(name)}.${fn}`) {
      case 'Router.WETH':
        return [EXAMPLE.WETH];
      case 'Router.factory':
        return [EXAMPLE.Factory];
      case 'DexCalc.calcPair': {
        if (a[1] === a[2]) throw new Revert('KyleDex: IDENTICAL_ADDRESSES');
        if (a[1] === ZeroAddress || a[2] === ZeroAddress) {
          throw new Revert('KyleDex: ZERO_ADDRESS');
        }
        return [this.pairOf(a[1], a[2]) ?? EXAMPLE.undeployedPair];
      }
      case 'Factory.allPairsLength':
        return [BigInt(this.chain.pairs.length)];
      case 'Factory.getPair':
        return [this.pairOf(a[0], a[1]) ?? ZeroAddress];
      case 'Token.name':
        return [`example-${name}`];
      case 'Token.symbol':
        return [`EX${name.slice(-1).toUpperCase()}`];
      case 'Token.decimals':
        return [18n];
      case 'Token.totalSupply':
      case 'WETH.totalSupply':
      case 'Pair.totalSupply':
        return [this.chain.totalSupply.get(address) ?? 0n];
      case 'Token.balanceOf':
      case 'WETH.balanceOf':
      case 'Pair.balanceOf':
        return [this.balance(address, getAddress(a[0]))];
      case 'Token.allowance':
        return [
          this.chain.allowances.has(`${address}:${getAddress(a[0])}`) &&
          getAddress(a[1]) === EXAMPLE.Router
            ? MaxUint256
            : 0n,
        ];
      case 'Token.transfer': {
        // kyle-project-contracts' Token is OpenZeppelin's ERC20 (5.3.0 in
        // its yarn.lock), whose _update runs "revert
        // ERC20InsufficientBalance(from, fromBalance, value)" when the
        // sender has too little (contracts/token/ERC20/ERC20.sol line 189
        // at v5.3.0, read 2026-11-29).
        if (this.balance(address, from) < a[1]) {
          throw new Revert('ERC20InsufficientBalance');
        }
        return [true];
      }
      case 'Token.approve':
      case 'WETH.approve':
      case 'Pair.approve':
        return [true];
      case 'Pair.token0':
      case 'Pair.token1': {
        const pair = this.chain.pairs.find((p) => p.address === address);
        if (pair === undefined) throw new Revert(null);
        return [fn === 'token0' ? pair.token0 : pair.token1];
      }
      case 'Pair.getReserves': {
        const r = this.chain.reserves.get(address);
        return [r?.reserve0 ?? 0n, r?.reserve1 ?? 0n, BigInt(r?.at ?? 0)];
      }
      case 'Router.addLiquidity': {
        const [tokenA, tokenB, amountA, amountB] = a;
        if (this.pairOf(tokenA, tokenB) === undefined) {
          throw new Revert(
            'the example chain only adds liquidity to pairs that exist',
          );
        }
        this.requireFunds(tokenA, from, amountA);
        this.requireFunds(tokenB, from, amountB);
        return [amountA, amountB, 0n];
      }
      case 'Router.addLiquidityETH': {
        const [token, amountToken] = a;
        if (this.pairOf(token, EXAMPLE.WETH) === undefined) {
          throw new Revert(
            'the example chain only adds liquidity to pairs that exist',
          );
        }
        this.requireFunds(token, from, amountToken);
        return [amountToken, value, 0n];
      }
      case 'Router.swapExactTokensForTokens': {
        const [amountIn, amountOutMin, path] = a;
        const amounts = this.amountsOut(amountIn, path);
        if (amounts[amounts.length - 1] < amountOutMin) {
          throw new Revert('Router: INSUFFICIENT_OUTPUT_AMOUNT');
        }
        this.requireFunds(path[0], from, amountIn);
        return [amounts];
      }
      case 'Router.swapExactETHForTokens': {
        const [amountOutMin, path] = a;
        if (path[0] !== EXAMPLE.WETH) throw new Revert('Router: INVALID_PATH');
        const amounts = this.amountsOut(value, path);
        if (amounts[amounts.length - 1] < amountOutMin) {
          throw new Revert('Router: INSUFFICIENT_OUTPUT_AMOUNT');
        }
        return [amounts];
      }
      default:
        throw new Revert(`the example chain does not run ${name}.${fn}`);
    }
  }

  // What ExampleSigner returns instead of a broadcast transaction. Every
  // value is a string so it goes out as JSON (no bigint).
  exampleReceipt(
    tx: TransactionRequest,
    from: string,
  ): Record<string, unknown> {
    const n = this.latest() + 1;
    return {
      _type: 'ExampleTransaction',
      example: true,
      note: 'Checked against the example chain. Nothing was signed or sent, and the example data does not change.',
      hash: `0x${'e0'}${n.toString(16).padStart(62, '0')}`,
      from,
      to: tx.to === undefined || tx.to === null ? null : String(tx.to),
      data: tx.data ?? '0x',
      value: BigInt(tx.value ?? 0).toString(),
      nonce: String(this.nonceOf(from)),
      chainId: String(this.chain.chainId),
      blockNumber: null,
    };
  }
}

// An account of the example chain. It has no private key: it can call and
// "send" (a checked call), and every signing method throws.
export class ExampleSigner extends AbstractSigner {
  constructor(
    readonly address: string,
    readonly exampleProvider: ExampleChainProvider,
  ) {
    super(exampleProvider);
  }

  async getAddress(): Promise<string> {
    return this.address;
  }

  connect(provider: Provider | null): ExampleSigner {
    if (!(provider instanceof ExampleChainProvider)) {
      throw new Error('example accounts only connect to the example chain');
    }
    return new ExampleSigner(this.address, provider);
  }

  async sendTransaction(tx: TransactionRequest): Promise<TransactionResponse> {
    await this.call(tx);
    const receipt = this.exampleProvider.exampleReceipt(tx, this.address);
    // CommonService only calls toJSON() on what sendTransaction returns.
    return {
      ...receipt,
      toJSON: () => receipt,
    } as unknown as TransactionResponse;
  }

  async signTransaction(): Promise<string> {
    throw new Error('example accounts never sign transactions');
  }

  async signMessage(): Promise<string> {
    throw new Error('example accounts never sign messages');
  }

  async signTypedData(
    _domain: TypedDataDomain,
    _types: Record<string, TypedDataField[]>,
    _value: Record<string, unknown>,
  ): Promise<string> {
    throw new Error('example accounts never sign typed data');
  }
}

const chains = new Map<string, ExampleChainProvider>();

// One example chain per URL for the life of the process, so the history the
// seed feeds in and the state calls read are the same.
export function exampleChainFor(url: string): ExampleChainProvider {
  const mode = exampleModeFromEnv();
  if (mode === null) {
    throw new Error(
      `${url} is an example RPC URL, but DEX_EXAMPLES is not set. Example URLs only work under script/server.`,
    );
  }
  const name = url.slice(EXAMPLE_URL_PREFIX.length) as ExampleNetworkName;
  if (!['hardhat', 'sepolia', 'amoy'].includes(name)) {
    throw new Error(`unknown example network in ${url}`);
  }
  let chain = chains.get(name);
  if (chain === undefined) {
    chain = new ExampleChainProvider(
      buildExampleNetwork(name, mode, Math.floor(Date.now() / 1000)),
    );
    chains.set(name, chain);
  }
  return chain;
}

export function destroyExampleChains(): void {
  for (const chain of chains.values()) chain.destroy();
  chains.clear();
}
