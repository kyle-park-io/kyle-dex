// The example chain's history: which transactions happened, which events
// they emitted, and the balances and reserves that result. Times are counted
// back from `now`, so a fresh start always shows "a few minutes ago" and
// "29 days ago". Amounts vary with a fixed-seed generator, so every start
// shows the same data.
import { ZeroAddress, MaxUint256 } from 'ethers';
import { exampleAddress } from './example-contracts';

export type ExampleMode = 'seed' | 'empty';
export type ExampleNetworkName = 'hardhat' | 'sepolia' | 'amoy';

export interface ExampleEvent {
  address: string;
  artifact: 'Factory' | 'Pair' | 'Token';
  name: string;
  args: unknown[];
}

export interface ExampleTx {
  hash: string;
  blockNumber: number;
  blockHash: string;
  timestamp: number;
  from: string;
  to: string;
  events: ExampleEvent[];
}

export interface ExampleAccount {
  name: string;
  address: string;
  eth: bigint;
}

export interface ExampleContract {
  name: string;
  address: string | null;
  eventList?: string[];
}

export interface ExamplePair {
  address: string;
  token0: string;
  token1: string;
}

export interface ExampleNetwork {
  network: ExampleNetworkName;
  chainId: number;
  // false: every RPC request fails, like an RPC endpoint that is down.
  reachable: boolean;
  contracts: ExampleContract[];
  accounts: ExampleAccount[];
  txs: ExampleTx[];
  pairs: ExamplePair[];
  // token or pair address -> holder -> amount
  balances: Map<string, Map<string, bigint>>;
  totalSupply: Map<string, bigint>;
  reserves: Map<string, { reserve0: bigint; reserve1: bigint; at: number }>;
  allowances: Set<string>;
}

const DAY = 86_400;
const HOUR = 3_600;
const E18 = 10n ** 18n;
const MINIMUM_LIQUIDITY = 1000n;

export const EXAMPLE = {
  DexCalc: exampleAddress('c1'),
  Factory: exampleAddress('c2'),
  WETH: exampleAddress('c3'),
  Router: exampleAddress('c4'),
  tokenA: exampleAddress('a1'),
  tokenB: exampleAddress('a2'),
  tokenC: exampleAddress('a3'),
  tokenD: exampleAddress('a4'),
  alice: exampleAddress('1'),
  bob: exampleAddress('2'),
  carol: exampleAddress('3'),
  // calcPair answers this for two tokens that have no pair yet.
  undeployedPair: exampleAddress('dead'),
};

export const EXAMPLE_ACCOUNTS: ExampleAccount[] = [
  { name: 'example-alice', address: EXAMPLE.alice, eth: 100n * E18 },
  { name: 'example-bob', address: EXAMPLE.bob, eth: 25n * E18 },
  // carol has never traded: the "no LP tokens" and "no balances" screens.
  { name: 'example-carol', address: EXAMPLE.carol, eth: 0n },
];

const TOKEN_NAMES = ['tokenA', 'tokenB', 'tokenC', 'tokenD'] as const;

// Same names and event lists as network.<name>.contracts in config/common.yaml.
function contractList(
  addresses: Partial<Record<string, string>>,
): ExampleContract[] {
  const list: ExampleContract[] = [
    { name: 'DexCalc', address: null },
    { name: 'Factory', address: null, eventList: ['PairCreated'] },
    { name: 'WETH', address: null },
    { name: 'Router', address: null },
    { name: 'Token', address: null, eventList: ['Transfer', 'Approval'] },
    ...TOKEN_NAMES.map((name) => ({ name, address: null })),
    {
      name: 'Pair',
      address: null,
      eventList: ['Sync', 'Mint', 'Burn', 'Swap', 'Transfer', 'Approval'],
    },
  ];
  return list.map((c) => ({ ...c, address: addresses[c.name] ?? null }));
}

const DEPLOYED: Record<string, string> = {
  DexCalc: EXAMPLE.DexCalc,
  Factory: EXAMPLE.Factory,
  WETH: EXAMPLE.WETH,
  Router: EXAMPLE.Router,
  tokenA: EXAMPLE.tokenA,
  tokenB: EXAMPLE.tokenB,
  tokenC: EXAMPLE.tokenC,
  tokenD: EXAMPLE.tokenD,
};

// splitmix64: the same seed always gives the same number.
function pick(seed: number): bigint {
  const mask = (1n << 64n) - 1n;
  let z = (BigInt(seed) + 0x9e3779b97f4a7c15n) & mask;
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & mask;
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & mask;
  return z ^ (z >> 31n);
}

function sqrt(value: bigint): bigint {
  if (value < 2n) return value;
  let x = value;
  let y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (x + value / x) / 2n;
  }
  return x;
}

function hash(prefix: string, n: number): string {
  return `0x${prefix}${n.toString(16).padStart(64 - prefix.length, '0')}`;
}

type Action =
  | { at: number; kind: 'mintTokens' }
  | { at: number; kind: 'approve'; user: string }
  | { at: number; kind: 'create'; pair: number }
  | {
      at: number;
      kind: 'add';
      pair: number;
      user: string;
      amount0?: bigint;
      amount1?: bigint;
      share?: bigint;
    }
  | {
      at: number;
      kind: 'swap';
      pair: number;
      user: string;
      zeroForOne: boolean;
      amountIn: bigint;
    }
  | { at: number; kind: 'burn'; pair: number; user: string; percent: bigint };

class HistoryBuilder {
  readonly txs: ExampleTx[] = [];
  readonly pairs: ExamplePair[] = [];
  readonly balances = new Map<string, Map<string, bigint>>();
  readonly totalSupply = new Map<string, bigint>();
  readonly reserves = new Map<
    string,
    { reserve0: bigint; reserve1: bigint; at: number }
  >();

  readonly allowances = new Set<string>();

  constructor(private readonly pairTokens: Array<[string, string]>) {}

  balance(token: string, holder: string): bigint {
    return this.balances.get(token)?.get(holder) ?? 0n;
  }

  private setBalance(token: string, holder: string, value: bigint): void {
    let holders = this.balances.get(token);
    if (holders === undefined) {
      holders = new Map<string, bigint>();
      this.balances.set(token, holders);
    }
    holders.set(holder, value);
  }

  // A Transfer on a token or a pair. WETH emits nothing the backend listens
  // to, so its transfers only change balances.
  private transfer(
    token: string,
    from: string,
    to: string,
    value: bigint,
  ): ExampleEvent[] {
    if (from === ZeroAddress) {
      this.totalSupply.set(token, (this.totalSupply.get(token) ?? 0n) + value);
    } else {
      const before = this.balance(token, from);
      if (before < value) {
        throw new Error(`example history overdraws ${from} on ${token}`);
      }
      this.setBalance(token, from, before - value);
    }
    if (to === ZeroAddress && from !== ZeroAddress) {
      this.totalSupply.set(token, (this.totalSupply.get(token) ?? 0n) - value);
    } else {
      this.setBalance(token, to, this.balance(token, to) + value);
    }
    if (token === EXAMPLE.WETH) return [];
    const artifact = this.pairs.some((p) => p.address === token)
      ? 'Pair'
      : 'Token';
    return [
      { address: token, artifact, name: 'Transfer', args: [from, to, value] },
    ];
  }

  private sync(pair: ExamplePair, at: number): ExampleEvent {
    const reserve0 = this.balance(pair.token0, pair.address);
    const reserve1 = this.balance(pair.token1, pair.address);
    this.reserves.set(pair.address, { reserve0, reserve1, at });
    return {
      address: pair.address,
      artifact: 'Pair',
      name: 'Sync',
      args: [reserve0, reserve1],
    };
  }

  private push(
    at: number,
    from: string,
    to: string,
    events: ExampleEvent[],
  ): void {
    const n = this.txs.length + 1;
    this.txs.push({
      hash: hash('7e', n),
      blockNumber: n,
      blockHash: hash('b1', n),
      timestamp: at,
      from,
      to,
      events,
    });
  }

  apply(action: Action): void {
    switch (action.kind) {
      case 'mintTokens': {
        const events: ExampleEvent[] = [];
        for (const name of TOKEN_NAMES) {
          const token = DEPLOYED[name];
          events.push(
            ...this.transfer(
              token,
              ZeroAddress,
              EXAMPLE.alice,
              1_000_000n * E18,
            ),
            ...this.transfer(token, ZeroAddress, EXAMPLE.bob, 250_000n * E18),
          );
        }
        this.setBalance(EXAMPLE.WETH, EXAMPLE.alice, 50n * E18);
        this.setBalance(EXAMPLE.WETH, EXAMPLE.bob, 10n * E18);
        this.totalSupply.set(EXAMPLE.WETH, 60n * E18);
        this.push(action.at, EXAMPLE.alice, EXAMPLE.tokenA, events);
        return;
      }
      case 'approve': {
        const events: ExampleEvent[] = TOKEN_NAMES.map((name) => {
          this.allowances.add(`${DEPLOYED[name]}:${action.user}`);
          return {
            address: DEPLOYED[name],
            artifact: 'Token',
            name: 'Approval',
            args: [action.user, EXAMPLE.Router, MaxUint256],
          };
        });
        this.allowances.add(`${EXAMPLE.WETH}:${action.user}`);
        this.push(action.at, action.user, EXAMPLE.Router, events);
        return;
      }
      case 'create': {
        const [a, b] = this.pairTokens[action.pair];
        const [token0, token1] =
          a.toLowerCase() < b.toLowerCase() ? [a, b] : [b, a];
        const address = exampleAddress((0xb01 + action.pair).toString(16));
        const pair = { address, token0, token1 };
        this.pairs.push(pair);
        this.totalSupply.set(address, 0n);
        this.reserves.set(address, {
          reserve0: 0n,
          reserve1: 0n,
          at: action.at,
        });
        this.push(action.at, EXAMPLE.alice, EXAMPLE.Factory, [
          {
            address: EXAMPLE.Factory,
            artifact: 'Factory',
            name: 'PairCreated',
            args: [token0, token1, address, BigInt(this.pairs.length - 1)],
          },
        ]);
        return;
      }
      case 'add': {
        const pair = this.pairFor(action.pair);
        const r = this.reserves.get(pair.address) ?? {
          reserve0: 0n,
          reserve1: 0n,
        };
        const supply = this.totalSupply.get(pair.address) ?? 0n;
        let amount0: bigint;
        let amount1: bigint;
        if (action.share !== undefined) {
          // Add at the current price, as the Router's quote() would.
          amount0 = (r.reserve0 * action.share) / 100n;
          amount1 = (r.reserve1 * action.share) / 100n;
        } else {
          amount0 = action.amount0 ?? 0n;
          amount1 = action.amount1 ?? 0n;
        }
        const events: ExampleEvent[] = [
          ...this.transfer(pair.token0, action.user, pair.address, amount0),
          ...this.transfer(pair.token1, action.user, pair.address, amount1),
        ];
        let liquidity: bigint;
        if (supply === 0n) {
          liquidity = sqrt(amount0 * amount1) - MINIMUM_LIQUIDITY;
          events.push(
            ...this.transfer(
              pair.address,
              ZeroAddress,
              ZeroAddress,
              MINIMUM_LIQUIDITY,
            ),
          );
        } else {
          const l0 = (amount0 * supply) / r.reserve0;
          const l1 = (amount1 * supply) / r.reserve1;
          liquidity = l0 < l1 ? l0 : l1;
        }
        events.push(
          ...this.transfer(pair.address, ZeroAddress, action.user, liquidity),
          this.sync(pair, action.at),
          {
            address: pair.address,
            artifact: 'Pair',
            name: 'Mint',
            args: [EXAMPLE.Router, amount0, amount1],
          },
        );
        this.push(action.at, action.user, EXAMPLE.Router, events);
        return;
      }
      case 'swap': {
        const pair = this.pairFor(action.pair);
        const r = this.reserves.get(pair.address);
        if (r === undefined) throw new Error('swap before the pair exists');
        const [tokenIn, tokenOut, reserveIn, reserveOut] = action.zeroForOne
          ? [pair.token0, pair.token1, r.reserve0, r.reserve1]
          : [pair.token1, pair.token0, r.reserve1, r.reserve0];
        const amountOut = getAmountOut(action.amountIn, reserveIn, reserveOut);
        const events: ExampleEvent[] = [
          ...this.transfer(tokenIn, action.user, pair.address, action.amountIn),
          ...this.transfer(tokenOut, pair.address, action.user, amountOut),
          this.sync(pair, action.at),
          {
            address: pair.address,
            artifact: 'Pair',
            name: 'Swap',
            args: action.zeroForOne
              ? [
                  EXAMPLE.Router,
                  action.amountIn,
                  0n,
                  0n,
                  amountOut,
                  action.user,
                ]
              : [
                  EXAMPLE.Router,
                  0n,
                  action.amountIn,
                  amountOut,
                  0n,
                  action.user,
                ],
          },
        ];
        this.push(action.at, action.user, EXAMPLE.Router, events);
        return;
      }
      case 'burn': {
        const pair = this.pairFor(action.pair);
        const liquidity =
          (this.balance(pair.address, action.user) * action.percent) / 100n;
        const supply = this.totalSupply.get(pair.address) ?? 0n;
        const amount0 =
          (liquidity * this.balance(pair.token0, pair.address)) / supply;
        const amount1 =
          (liquidity * this.balance(pair.token1, pair.address)) / supply;
        const events: ExampleEvent[] = [
          ...this.transfer(pair.address, action.user, pair.address, liquidity),
          ...this.transfer(pair.address, pair.address, ZeroAddress, liquidity),
          ...this.transfer(pair.token0, pair.address, action.user, amount0),
          ...this.transfer(pair.token1, pair.address, action.user, amount1),
          this.sync(pair, action.at),
          {
            address: pair.address,
            artifact: 'Pair',
            name: 'Burn',
            args: [EXAMPLE.Router, amount0, amount1, action.user],
          },
        ];
        this.push(action.at, action.user, EXAMPLE.Router, events);
      }
    }
  }

  private pairFor(index: number): ExamplePair {
    const [a, b] = this.pairTokens[index];
    const pair = this.pairs.find(
      (p) =>
        (p.token0 === a && p.token1 === b) ||
        (p.token0 === b && p.token1 === a),
    );
    if (pair === undefined) throw new Error(`pair ${index} is not created yet`);
    return pair;
  }
}

export function getAmountOut(
  amountIn: bigint,
  reserveIn: bigint,
  reserveOut: bigint,
): bigint {
  const withFee = amountIn * 997n;
  return (withFee * reserveOut) / (reserveIn * 1000n + withFee);
}

// Pairs of the hardhat example, in the order the Factory creates them.
const PAIR_TOKENS: Array<[string, string]> = [
  [EXAMPLE.tokenA, EXAMPLE.tokenB], // 0: busy, more than 50 events
  [EXAMPLE.tokenA, EXAMPLE.tokenC],
  [EXAMPLE.tokenB, EXAMPLE.tokenC], // 2: bob removes half his liquidity
  [EXAMPLE.tokenA, EXAMPLE.WETH], // 3: a WETH pair
  [EXAMPLE.tokenB, EXAMPLE.WETH],
  [EXAMPLE.tokenC, EXAMPLE.WETH],
  [EXAMPLE.tokenA, EXAMPLE.tokenD],
  [EXAMPLE.tokenB, EXAMPLE.tokenD],
  [EXAMPLE.tokenD, EXAMPLE.WETH],
  [EXAMPLE.tokenC, EXAMPLE.tokenD], // 9: created 2 hours ago, no liquidity
];

function hardhatActions(now: number): Action[] {
  const actions: Action[] = [
    { at: now - 30 * DAY, kind: 'mintTokens' },
    { at: now - 30 * DAY + HOUR, kind: 'approve', user: EXAMPLE.alice },
    { at: now - 30 * DAY + 2 * HOUR, kind: 'approve', user: EXAMPLE.bob },
    // pair 0: alice opens it, bob joins later, both trade for four weeks
    { at: now - 29 * DAY, kind: 'create', pair: 0 },
    {
      at: now - 29 * DAY + 600,
      kind: 'add',
      pair: 0,
      user: EXAMPLE.alice,
      amount0: 50_000n * E18,
      amount1: 100_000n * E18,
    },
    { at: now - 10 * DAY, kind: 'add', pair: 0, user: EXAMPLE.bob, share: 10n },
    // pair 1
    { at: now - 20 * DAY, kind: 'create', pair: 1 },
    {
      at: now - 20 * DAY + 600,
      kind: 'add',
      pair: 1,
      user: EXAMPLE.alice,
      amount0: 20_000n * E18,
      amount1: 20_000n * E18,
    },
    // pair 2: bob provides, trades, and takes half out
    { at: now - 15 * DAY, kind: 'create', pair: 2 },
    {
      at: now - 15 * DAY + 600,
      kind: 'add',
      pair: 2,
      user: EXAMPLE.bob,
      amount0: 30_000n * E18,
      amount1: 10_000n * E18,
    },
    {
      at: now - 2 * DAY,
      kind: 'burn',
      pair: 2,
      user: EXAMPLE.bob,
      percent: 50n,
    },
    // pair 3: WETH pair
    { at: now - 12 * DAY, kind: 'create', pair: 3 },
    {
      at: now - 12 * DAY + 600,
      kind: 'add',
      pair: 3,
      user: EXAMPLE.alice,
      amount0: 10_000n * E18,
      amount1: 5n * E18,
    },
    // pair 9: created, nobody added liquidity yet
    { at: now - 2 * HOUR, kind: 'create', pair: 9 },
  ];

  // pairs 4 to 8: one deposit and one trade each
  for (let i = 4; i <= 8; i++) {
    const day = now - (13 - i) * DAY;
    const hasWeth = PAIR_TOKENS[i].includes(EXAMPLE.WETH);
    actions.push(
      { at: day, kind: 'create', pair: i },
      {
        at: day + 600,
        kind: 'add',
        pair: i,
        user: EXAMPLE.alice,
        amount0: (hasWeth ? 2n : 5_000n) * E18,
        amount1: (hasWeth ? 2n : 5_000n) * E18,
      },
      {
        at: day + HOUR,
        kind: 'swap',
        pair: i,
        user: EXAMPLE.alice,
        zeroForOne: true,
        amountIn: hasWeth ? E18 / 10n : 50n * E18,
      },
    );
  }

  // pair 0: 48 trades spread over four weeks, the last about 10 minutes ago
  const span = 28 * DAY;
  for (let k = 0; k < 48; k++) {
    const r = pick(1000 + k);
    const at =
      now - span + Math.floor((span * (k + 1)) / 48) - 600 - Number(r % 1800n);
    actions.push({
      at,
      kind: 'swap',
      pair: 0,
      user: k % 3 === 1 ? EXAMPLE.bob : EXAMPLE.alice,
      zeroForOne: r % 2n === 0n,
      amountIn: (100n + (r % 900n)) * E18,
    });
  }
  // pairs 1 to 3: a few trades
  const few: Array<[number, number, string]> = [
    [1, 6, EXAMPLE.alice],
    [2, 3, EXAMPLE.bob],
    [3, 4, EXAMPLE.alice],
  ];
  for (const [pair, count, user] of few) {
    for (let k = 0; k < count; k++) {
      const r = pick(pair * 100 + k);
      actions.push({
        at: now - (count - k) * 9 * HOUR - 3 * DAY,
        kind: 'swap',
        pair,
        user,
        // pair 3: only the token side goes in, WETH has no Token events
        zeroForOne: pair === 3 ? true : r % 2n === 0n,
        amountIn: (10n + (r % 90n)) * E18,
      });
    }
  }
  // stable sort keeps same-second actions in the order written
  return actions
    .map((a, i) => ({ a, i }))
    .sort((x, y) => (x.a.at !== y.a.at ? x.a.at - y.a.at : x.i - y.i))
    .map((x) => x.a);
}

export function buildExampleNetwork(
  network: ExampleNetworkName,
  mode: ExampleMode,
  now: number,
): ExampleNetwork {
  const builder = new HistoryBuilder(PAIR_TOKENS);
  if (network === 'hardhat' && mode === 'seed') {
    for (const action of hardhatActions(now)) builder.apply(action);
  }
  const base = {
    txs: builder.txs,
    pairs: builder.pairs,
    balances: builder.balances,
    totalSupply: builder.totalSupply,
    reserves: builder.reserves,
    allowances: builder.allowances,
  };
  switch (network) {
    case 'hardhat':
      return {
        ...base,
        network,
        chainId: 31337,
        reachable: true,
        contracts: contractList(DEPLOYED),
        accounts: EXAMPLE_ACCOUNTS,
      };
    case 'sepolia':
      // Reachable, nothing deployed: the "no token contracts" screens.
      return {
        ...base,
        network,
        chainId: 11155111,
        reachable: true,
        contracts: contractList({}),
        accounts: [],
      };
    case 'amoy':
      // Deployed but the RPC endpoint is down: the failure screens.
      return {
        ...base,
        network,
        chainId: 80002,
        reachable: false,
        contracts: contractList({
          DexCalc: exampleAddress('d1'),
          Factory: exampleAddress('d2'),
          WETH: exampleAddress('d3'),
          Router: exampleAddress('d4'),
          tokenA: exampleAddress('e1'),
          tokenB: exampleAddress('e2'),
        }),
        accounts: [],
      };
  }
}
