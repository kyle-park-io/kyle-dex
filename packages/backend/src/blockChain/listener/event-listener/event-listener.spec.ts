/* eslint-disable @typescript-eslint/no-explicit-any */
// A contract listener can deliver the same log again while the first copy is
// still being processed (a reconnect re-adds the listeners, a provider
// replays recent logs). Each listener must process such a log once, and must
// process a log again after a copy of it failed.
import { AmoyEventListenerService } from './event-listener.amoy.service';
import { HardhatEventListenerService } from './event-listener.hardhat.service';
import { SepoliaEventListenerService } from './event-listener.sepolia.service';
import { processedEventKey } from './processed-event-key';
import cacheService from '../../../init/cache';

const logger = { log: () => {}, error: () => {}, warn: () => {} };

interface Fake {
  listener: any;
  blockCalls: () => number;
  // Lets the waiting getBlock calls answer: with a block, or with null,
  // which processEvent treats as a failure.
  release: (found: boolean) => void;
}

function fake(Service: any): Fake {
  let calls = 0;
  let waiting: Array<(found: boolean) => void> = [];
  const provider = {
    getBlock: async () => {
      calls++;
      const found = await new Promise<boolean>((resolve) => {
        waiting.push(resolve);
      });
      return found ? { timestamp: 1700000000 } : null;
    },
    getTransaction: async () => ({ from: '0x01', to: '0x02' }),
  };
  // A contract name with no case in processEvent: it reads the block and the
  // transaction, writes nothing and marks the log as processed.
  const rpc = {
    getContractName: () => 'Unlisted',
    getProvider: () => provider,
  };
  const listener = new Service({}, logger, rpc, {});
  return {
    listener,
    blockCalls: () => calls,
    release: (found) => {
      const now = waiting;
      waiting = [];
      for (const resolve of now) resolve(found);
    },
  };
}

async function deliver(listener: any, logIndex: number): Promise<void> {
  const contract = {
    interface: { parseLog: () => ({ name: 'Sync', args: [] }) },
  };
  const payload = {
    log: {
      address: '0x00000000000000000000000000000000000000b1',
      blockHash: '0xblock',
      blockNumber: 1,
      transactionHash: '0xtx',
      index: logIndex,
      topics: [],
      data: '0x',
    },
  };
  await listener.handleEvent(contract, [payload]);
}

// Lets the awaited calls inside processEvent run.
async function settle(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

describe.each([
  ['hardhat', HardhatEventListenerService],
  ['sepolia', SepoliaEventListenerService],
  ['amoy', AmoyEventListenerService],
] as const)('%s event listener', (network, Service) => {
  const key = (logIndex: number): string =>
    processedEventKey(
      network,
      '0x00000000000000000000000000000000000000b1',
      '0xtx',
      logIndex,
    );

  afterEach(() => {
    for (const i of [1, 2]) cacheService.del(key(i));
  });

  it('processes a log delivered again during its processing once', async () => {
    const f = fake(Service);
    const first = deliver(f.listener, 1);
    const second = deliver(f.listener, 1);
    await settle();
    f.release(true);
    await Promise.all([first, second]);
    expect(f.blockCalls()).toBe(1);
    expect(cacheService.get(key(1))).toBe(1700000000);
  });

  it('processes a log again after a copy of it failed', async () => {
    const f = fake(Service);
    const failed = deliver(f.listener, 2);
    await settle();
    f.release(false);
    await failed;
    expect(cacheService.get(key(2))).toBeUndefined();

    const retried = deliver(f.listener, 2);
    await settle();
    f.release(true);
    await retried;
    expect(f.blockCalls()).toBe(2);
    expect(cacheService.get(key(2))).toBe(1700000000);
  });
});
