/* eslint-disable @typescript-eslint/no-explicit-any */
// Starts the backend in example mode, seeds it as script/server does, and
// checks through the HTTP API that the example data produces every state the
// frontend screens tell apart. A screen state with no example fails here.
// Adding a state to a screen means adding it to SEEDED_STATES or EMPTY_STATES
// and to the example history.
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import { type INestApplication } from '@nestjs/common';
import { EXAMPLE } from './example-history';

interface Reply {
  status: number;
  body: any;
}

interface ScreenState {
  screen: string;
  state: string;
  check: (call: Call) => Promise<void>;
}

type Call = (
  method: 'GET' | 'POST',
  route: string,
  body?: Record<string, unknown>,
) => Promise<Reply>;

const E18 = 10n ** 18n;
const BACKEND = path.resolve(__dirname, '..', '..');
const execFileAsync = promisify(execFile);

// The deadline the swap and staking screens send (frontend
// src/dex/services/deadline.ts).
function inTwentyMinutes(): string {
  return String(Math.floor(Date.now() / 1000) + 20 * 60);
}

function list(reply: Reply): any[] {
  return typeof reply.body === 'string' ? JSON.parse(reply.body) : reply.body;
}

function expectStatus(reply: Reply, status: number): void {
  if (reply.status !== status) {
    throw new Error(
      `expected HTTP ${status}, got ${reply.status}: ${JSON.stringify(reply.body)}`,
    );
  }
}

const SEEDED_STATES: ScreenState[] = [
  {
    screen: 'chart',
    state: 'many pairs (more than one screen of the pair list)',
    check: async (call) => {
      const reply = await call('POST', 'chart/getPairList', {
        network: 'hardhat',
      });
      expectStatus(reply, 201);
      expect(list(reply).length).toBeGreaterThanOrEqual(10);
    },
  },
  {
    screen: 'chart',
    state: 'a pair just created, with no liquidity (reserve 0)',
    check: async (call) => {
      const reply = await call('POST', 'chart/getPairsCurrentReserve', {
        network: 'hardhat',
      });
      expectStatus(reply, 201);
      const zero = list(reply).filter(
        (r) => r.eventData.reserve0 === '0' && r.eventData.reserve1 === '0',
      );
      expect(zero.length).toBe(1);
    },
  },
  {
    screen: 'chart',
    state: 'a pair with more events than the 50 the list shows',
    check: async (call) => {
      const pairs = list(
        await call('POST', 'chart/getPairList', { network: 'hardhat' }),
      );
      const reply = await call('POST', 'chart/getPairEventAll', {
        network: 'hardhat',
        pairAddress: pairs[0].eventData.pair,
      });
      expectStatus(reply, 201);
      expect(list(reply).length).toBeGreaterThan(50);
      const kinds = new Set(list(reply).map((e) => e.event));
      for (const kind of ['PairCreated', 'Mint', 'Swap', 'Sync', 'Transfer']) {
        expect(kinds).toContain(kind);
      }
    },
  },
  {
    screen: 'chart',
    state: 'a pair with a Burn (liquidity removed)',
    check: async (call) => {
      const pairs = list(
        await call('POST', 'chart/getPairList', { network: 'hardhat' }),
      );
      let burns = 0;
      for (const p of pairs) {
        const events = list(
          await call('POST', 'chart/getPairEventAll', {
            network: 'hardhat',
            pairAddress: p.eventData.pair,
          }),
        );
        burns += events.filter((e) => e.event === 'Burn').length;
      }
      expect(burns).toBeGreaterThan(0);
    },
  },
  {
    screen: 'chart',
    state: 'a WETH pair (the isWeth branch)',
    check: async (call) => {
      const pairs = list(
        await call('POST', 'chart/getPairList', { network: 'hardhat' }),
      );
      const weth = pairs.filter(
        (p) =>
          p.eventData.token0 === EXAMPLE.WETH ||
          p.eventData.token1 === EXAMPLE.WETH,
      );
      expect(weth.length).toBeGreaterThan(0);
      const reply = await call('POST', 'chart/getPairProperty', {
        network: 'hardhat',
        pairAddress: weth[0].eventData.pair,
      });
      expectStatus(reply, 201);
    },
  },
  {
    screen: 'chart (one pair)',
    state: 'reserve history with several Sync points',
    check: async (call) => {
      const pairs = list(
        await call('POST', 'chart/getPairList', { network: 'hardhat' }),
      );
      const reply = await call('POST', 'chart/getPairReserveAll', {
        network: 'hardhat',
        pairAddress: pairs[0].eventData.pair,
      });
      expectStatus(reply, 201);
      expect(list(reply).length).toBeGreaterThan(10);
    },
  },
  {
    screen: 'chart (my pairs)',
    state: 'an account with LP tokens',
    check: async (call) => {
      const reply = await call('POST', 'chart/getClientPairsEvent', {
        network: 'hardhat',
        userAddress: EXAMPLE.alice,
      });
      expectStatus(reply, 201);
      expect(list(reply).some((e) => e.event === 'Transfer')).toBe(true);
    },
  },
  {
    screen: 'chart (my pairs)',
    state: 'an account without LP tokens (404)',
    check: async (call) => {
      const reply = await call('POST', 'chart/getClientPairsEvent', {
        network: 'hardhat',
        userAddress: EXAMPLE.carol,
      });
      expectStatus(reply, 404);
    },
  },
  {
    screen: 'header',
    state: 'account list',
    check: async (call) => {
      const reply = await call('GET', 'client/getClientList?network=hardhat');
      expectStatus(reply, 200);
      expect(reply.body.map((a) => a.name)).toEqual([
        'example-alice',
        'example-bob',
        'example-carol',
      ]);
    },
  },
  {
    screen: 'header',
    state: 'balances of an account that traded',
    check: async (call) => {
      const reply = await call('POST', 'client/getClientBalanceOf', {
        network: 'hardhat',
        userAddress: EXAMPLE.alice,
      });
      expectStatus(reply, 201);
      const balances = list(reply);
      expect(balances.some((b) => b.type === 'pair')).toBe(true);
      expect(balances.some((b) => b.type === 'token')).toBe(true);
    },
  },
  {
    // The first transaction mints every token to alice and to bob (two
    // Transfer events of one token), a first deposit mints LP tokens to the
    // zero address and to the provider, and a withdrawal moves LP tokens to
    // the pair and burns them. A listener that keeps only the first event of
    // a kind per transaction loses the second, and the store drifts from the
    // chain.
    screen: 'header',
    state:
      'a transaction with two events of the same kind from one contract (both kept)',
    check: async (call) => {
      for (const user of [EXAMPLE.alice, EXAMPLE.bob]) {
        const reply = await call('POST', 'client/getClientBalanceOf', {
          network: 'hardhat',
          userAddress: user,
        });
        expectStatus(reply, 201);
        const stored = list(reply);
        const tokens = stored.filter((b) => b.type === 'token');
        expect(tokens.length).toBe(4);
        for (const b of stored) {
          const chain = await call('POST', 'token/balanceOf', {
            network: 'hardhat',
            contractAddress: b.address,
            address: user,
          });
          expectStatus(chain, 201);
          expect(`${user} ${b.address} ${b.balanceOf}`).toBe(
            `${user} ${b.address} ${chain.body.balanceOf}`,
          );
        }
      }
    },
  },
  {
    screen: 'header',
    state: 'balances of an account that never traded (404)',
    check: async (call) => {
      const reply = await call('POST', 'client/getClientBalanceOf', {
        network: 'hardhat',
        userAddress: EXAMPLE.carol,
      });
      expectStatus(reply, 404);
    },
  },
  {
    screen: 'account',
    state: 'an example account with ETH and a nonce',
    check: async (call) => {
      const reply = await call('POST', 'client/getClient', {
        network: 'hardhat',
        userAddress: EXAMPLE.alice,
      });
      expectStatus(reply, 201);
      expect(reply.body.balance).toBe((100n * E18).toString());
      expect(Number(reply.body.nonce)).toBeGreaterThan(0);
    },
  },
  {
    screen: 'account',
    state: 'an account with no ETH',
    check: async (call) => {
      const reply = await call('POST', 'client/getClient', {
        network: 'hardhat',
        userAddress: EXAMPLE.carol,
      });
      expectStatus(reply, 201);
      expect(reply.body.balance).toBe('0');
    },
  },
  {
    screen: 'account',
    state: 'an address the backend has no account for (error)',
    check: async (call) => {
      const reply = await call('POST', 'client/getClient', {
        network: 'hardhat',
        userAddress: EXAMPLE.undeployedPair,
      });
      expectStatus(reply, 500);
      expect(reply.body.message).toContain('wallet is not existed');
    },
  },
  {
    screen: 'swap, staking',
    state: 'token list and WETH on a deployed network',
    check: async (call) => {
      const tokens = await call(
        'GET',
        'token/getTokenContractList?network=hardhat',
      );
      expectStatus(tokens, 200);
      expect(tokens.body.length).toBe(4);
      const weth = await call('GET', 'utils/getWETH?network=hardhat');
      expectStatus(weth, 200);
      expect(weth.body).toBe(EXAMPLE.WETH);
    },
  },
  {
    screen: 'swap, staking',
    state: 'a network with no token contracts (404 message)',
    check: async (call) => {
      const reply = await call(
        'GET',
        'token/getTokenContractList?network=sepolia',
      );
      expectStatus(reply, 404);
      expect(reply.body.message).toBe('token contract list not found');
    },
  },
  {
    screen: 'swap, staking',
    state: 'a network whose RPC is down (500 message)',
    check: async (call) => {
      const reply = await call('GET', 'utils/getWETH?network=amoy');
      expectStatus(reply, 500);
      expect(reply.body.message).toContain('not reachable');
    },
  },
  {
    screen: 'swap',
    state: 'an estimate through a pair with liquidity',
    check: async (call) => {
      const reply = await call('POST', 'pair/estimateSwapRatio', {
        network: 'hardhat',
        tokens: [EXAMPLE.tokenA, EXAMPLE.tokenB],
        inputAmount: (10n * E18).toString(),
      });
      expectStatus(reply, 201);
      expect(reply.body.error).toBeNull();
      expect(BigInt(reply.body.result[0].output)).toBeGreaterThan(0n);
    },
  },
  {
    screen: 'swap',
    state: 'an estimate through a pair with no liquidity (error)',
    check: async (call) => {
      const reply = await call('POST', 'pair/estimateSwapRatio', {
        network: 'hardhat',
        tokens: [EXAMPLE.tokenC, EXAMPLE.tokenD],
        inputAmount: (10n * E18).toString(),
      });
      expectStatus(reply, 201);
      expect(reply.body.error.message).toBe("pair's reserve is 0");
    },
  },
  {
    screen: 'staking',
    state: 'a liquidity estimate for a pair with reserves',
    check: async (call) => {
      const pairs = list(
        await call('POST', 'chart/getPairList', { network: 'hardhat' }),
      );
      const p = pairs[0].eventData;
      const reply = await call('POST', 'pair/estimateLiquidity', {
        network: 'hardhat',
        pair: p.pair,
        tokenA: p.token0,
        amountA: (10n * E18).toString(),
      });
      expectStatus(reply, 201);
      expect(BigInt(reply.body.calc1.liquidity)).toBeGreaterThan(0n);
    },
  },
  {
    screen: 'swap, staking',
    state: 'a submitted transaction (example receipt, nothing signed)',
    check: async (call) => {
      const reply = await call('POST', 'common/submit', {
        network: 'hardhat',
        userAddress: EXAMPLE.alice,
        contractAddress: EXAMPLE.tokenA,
        function: 'approve',
        args: [EXAMPLE.Router, '1000'],
      });
      expectStatus(reply, 201);
      expect(reply.body.example).toBe(true);
      expect(reply.body.from).toBe(EXAMPLE.alice);
    },
  },
  {
    screen: 'swap, staking',
    state: 'a reverted transaction (500 with the revert reason)',
    check: async (call) => {
      const reply = await call('POST', 'common/submit', {
        network: 'hardhat',
        userAddress: EXAMPLE.alice,
        contractAddress: EXAMPLE.Router,
        function: 'swapExactTokensForTokens',
        args: [
          (10n * E18).toString(),
          (10n ** 30n).toString(),
          [EXAMPLE.tokenA, EXAMPLE.tokenB],
          EXAMPLE.alice,
          inTwentyMinutes(),
        ],
      });
      expectStatus(reply, 500);
      expect(reply.body.message).toContain('INSUFFICIENT_OUTPUT_AMOUNT');
    },
  },
  {
    screen: 'swap, staking',
    state: 'a swap past its deadline (500 with Router: EXPIRED)',
    check: async (call) => {
      const reply = await call('POST', 'common/submit', {
        network: 'hardhat',
        userAddress: EXAMPLE.alice,
        contractAddress: EXAMPLE.Router,
        function: 'swapExactTokensForTokens',
        args: [
          (10n * E18).toString(),
          '0',
          [EXAMPLE.tokenA, EXAMPLE.tokenB],
          EXAMPLE.alice,
          0,
        ],
      });
      expectStatus(reply, 500);
      expect(reply.body.message).toContain('Router: EXPIRED');
    },
  },
  {
    screen: 'swap, staking',
    state: 'a swap and a deposit with a deadline after now (example receipt)',
    check: async (call) => {
      const swap = await call('POST', 'common/submit', {
        network: 'hardhat',
        userAddress: EXAMPLE.alice,
        contractAddress: EXAMPLE.Router,
        function: 'swapExactTokensForTokens',
        args: [
          E18.toString(),
          '0',
          [EXAMPLE.tokenA, EXAMPLE.tokenB],
          EXAMPLE.alice,
          inTwentyMinutes(),
        ],
      });
      expectStatus(swap, 201);
      expect(swap.body.example).toBe(true);
      const deposit = await call('POST', 'common/submit', {
        network: 'hardhat',
        userAddress: EXAMPLE.alice,
        contractAddress: EXAMPLE.Router,
        function: 'addLiquidity',
        args: [
          EXAMPLE.tokenA,
          EXAMPLE.tokenB,
          E18.toString(),
          E18.toString(),
          '0',
          '0',
          EXAMPLE.alice,
          inTwentyMinutes(),
        ],
      });
      expectStatus(deposit, 201);
    },
  },
  {
    screen: 'swap, staking',
    state: 'a submission from an address with no wallet (500, not a success)',
    check: async (call) => {
      const reply = await call('POST', 'common/submit', {
        network: 'hardhat',
        userAddress: EXAMPLE.undeployedPair,
        contractAddress: EXAMPLE.tokenA,
        function: 'approve',
        args: [EXAMPLE.Router, '1000'],
      });
      expectStatus(reply, 500);
    },
  },
  {
    screen: 'chart, account',
    state:
      'a pair, token and account looked up by lowercase address (as MetaMask gives it)',
    check: async (call) => {
      const pairs = list(
        await call('POST', 'chart/getPairList', { network: 'hardhat' }),
      );
      // an example address whose checksum has capital letters
      const pair = pairs
        .map((p) => p.eventData.pair as string)
        .find((a) => a !== a.toLowerCase());
      expect(pair).toBeDefined();
      const lower = (pair as string).toLowerCase();
      for (const [route, body] of [
        ['chart/getPairEventAll', { pairAddress: lower }],
        ['chart/getPairProperty', { pairAddress: lower }],
        ['chart/getPairReserveAll', { pairAddress: lower }],
        [
          'chart/getTokenEventAll',
          { tokenAddress: EXAMPLE.tokenA.toLowerCase() },
        ],
        [
          'chart/getClientPairEvent',
          { userAddress: EXAMPLE.alice, pairAddress: lower },
        ],
      ] as const) {
        const reply = await call('POST', route, {
          network: 'hardhat',
          ...body,
        });
        expect([route, reply.status]).toEqual([route, 201]);
      }
      const balance = await call('POST', 'token/balanceOf', {
        network: 'hardhat',
        contractAddress: EXAMPLE.tokenA.toLowerCase(),
        address: EXAMPLE.alice,
      });
      expect(['token/balanceOf', balance.status]).toEqual([
        'token/balanceOf',
        201,
      ]);
    },
  },
  {
    screen: 'footer',
    state: 'visitor count',
    check: async (call) => {
      const reply = await call('GET', 'examples/redis-tcp/real');
      expectStatus(reply, 200);
      expect(reply.body).toBe(3);
    },
  },
];

const EMPTY_STATES: ScreenState[] = [
  {
    screen: 'chart, staking',
    state: 'no pairs yet (404)',
    check: async (call) => {
      for (const route of ['getPairList', 'getPairsCurrentReserve']) {
        const reply = await call('POST', `chart/${route}`, {
          network: 'hardhat',
        });
        expectStatus(reply, 404);
      }
    },
  },
  {
    screen: 'swap, staking',
    state: 'tokens deployed, nothing traded',
    check: async (call) => {
      const tokens = await call(
        'GET',
        'token/getTokenContractList?network=hardhat',
      );
      expectStatus(tokens, 200);
      const balance = await call('POST', 'token/balanceOf', {
        network: 'hardhat',
        contractAddress: EXAMPLE.tokenA,
        address: EXAMPLE.alice,
      });
      expectStatus(balance, 201);
      expect(balance.body.balanceOf).toBe('0');
    },
  },
  {
    screen: 'header',
    state: 'accounts with no balances (404)',
    check: async (call) => {
      const reply = await call('POST', 'client/getClientBalanceOf', {
        network: 'hardhat',
        userAddress: EXAMPLE.alice,
      });
      expectStatus(reply, 404);
    },
  },
  {
    screen: 'footer',
    state: 'visitor count unavailable (503)',
    check: async (call) => {
      const reply = await call('GET', 'examples/redis-tcp/real');
      expectStatus(reply, 503);
    },
  },
];

interface Running {
  app: INestApplication;
  call: Call;
  base: string;
  dir: string;
  seedAgain: () => Promise<unknown>;
  stop: () => Promise<void>;
}

// Each mode gets its own module registry, so AppModule, the cache and the
// example chains start fresh, as in a new script/server process.
async function startExampleBackend(mode: 'seed' | 'empty'): Promise<Running> {
  let running: Running | undefined;
  await jest.isolateModulesAsync(async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `kyle-dex-${mode}-`));
    const { writeExampleInputs } = await import('./write-example-inputs');
    writeExampleInputs(dir, 0);
    process.chdir(dir);
    process.env.DEX_EXAMPLES = mode;
    delete process.env.NODE_ENV;

    // Import after DEX_EXAMPLES is set: AppModule reads it when it loads.
    const { ValidationPipe } = await import('@nestjs/common');
    const { Test } = await import('@nestjs/testing');
    const { prepareExampleEnvironment, seedExamples } =
      await import('./seed-examples');
    const { destroyExampleChains } = await import('./example-chain');
    prepareExampleEnvironment();
    const { AppModule } = await import('../app.module');
    const { DetailedErrorFilter } =
      await import('../common/expection/exception');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const app = moduleRef.createNestApplication({ logger: false });
    app.useGlobalPipes(new ValidationPipe());
    app.useGlobalFilters(new DetailedErrorFilter());
    await app.init();
    await seedExamples(app);
    await app.listen(0, '127.0.0.1');
    const base = `${(await app.getUrl()).replace('[::1]', '127.0.0.1')}/api`;

    const call: Call = async (method, route, body) => {
      const res = await fetch(`${base}/${route}`, {
        method,
        headers: { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await res.text();
      let parsed: unknown = text;
      try {
        parsed = JSON.parse(text);
      } catch {
        // not JSON
      }
      return { status: res.status, body: parsed };
    };
    running = {
      app,
      call,
      base,
      dir,
      seedAgain: async () => await seedExamples(app),
      stop: async () => {
        await app.close();
        destroyExampleChains();
        process.chdir(os.tmpdir());
        fs.rmSync(dir, { recursive: true, force: true });
        delete process.env.DEX_EXAMPLES;
      },
    };
  });
  if (running === undefined) throw new Error('example backend did not start');
  return running;
}

describe.each([
  ['seed', SEEDED_STATES],
  ['empty', EMPTY_STATES],
] as const)('example data (DEX_EXAMPLES=%s)', (mode, states) => {
  let running: Running;

  beforeAll(async () => {
    running = await startExampleBackend(mode);
  }, 60_000);

  afterAll(async () => {
    await running.stop();
  });

  it.each(states.map((s) => [`${s.screen}: ${s.state}`, s] as const))(
    '%s',
    async (_name, s) => {
      await s.check(running.call);
    },
  );

  // scripts/dev/dex.sh sends the requests the screens send (network,
  // userAddress, contractAddress, a deadline 20 minutes ahead). Against the
  // seeded example every one of its 13 submits must succeed.
  it('runs the dev scripts (scripts/dev/dex.sh) without a failed submit', async () => {
    if (mode === 'empty') return; // no pairs to add liquidity to
    const run = await execFileAsync(
      'bash',
      [path.join(BACKEND, 'scripts', 'dev', 'dex.sh')],
      {
        env: {
          ...process.env,
          DEX_API_URL: running.base,
          DEX_ADMIN: 'example-alice',
          DEX_USER: 'example-bob',
          DEX_SLEEP: '0',
        },
        timeout: 60_000,
      },
    ).catch((err: { stdout?: string; stderr?: string; message: string }) => {
      throw new Error(`${err.message}\n${err.stdout ?? ''}${err.stderr ?? ''}`);
    });
    const lines = run.stdout.trim().split('\n');
    expect(lines.map((l) => l.split(' ').slice(0, 2).join(' '))).toEqual(
      [
        ...['transfer', 'transfer', 'approve', 'approve', 'addLiquidity'],
        ...['transfer', 'transfer', 'approve', 'approve', 'addLiquidity'],
        'swapExactTokensForTokens',
      ].map((fn) => `${fn} 201`),
    );
    for (const line of lines) {
      expect(JSON.parse(line.split(' ').slice(2).join(' ')).example).toBe(true);
    }
    // a transfer from an account with no tokens reverts as ERC20 does
    const empty = await running.call('POST', 'common/submit', {
      network: 'hardhat',
      userAddress: EXAMPLE.carol,
      contractAddress: EXAMPLE.tokenA,
      function: 'transfer',
      args: [EXAMPLE.bob, '1'],
    });
    expectStatus(empty, 500);
    expect(empty.body.message).toContain('ERC20InsufficientBalance');
  }, 60_000);

  it('seeds only a store with no data', async () => {
    if (mode === 'empty') {
      // an empty seed writes nothing, so the store is still empty
      await expect(running.seedAgain()).resolves.toBeDefined();
      return;
    }
    await expect(running.seedAgain()).rejects.toThrow('already has');
  });
});
