// Puts the example history into the backend's store the way a live chain
// does: every example event goes through the event listener's handleEvent,
// as the contract listeners deliver it (with its log index), and on to
// processEvent, which writes data/ through FsService and fills the cache the
// API reads.
// The backend keeps chain data in memory, so this runs at every start of
// script/server, after the modules are initialised.
import fs from 'fs';
import path from 'path';
import { type INestApplication } from '@nestjs/common';
import { type RpcService } from '../blockChain/rpc/interfaces/rpc.interface';
import { type HardhatEventListenerService } from '../blockChain/listener/event-listener/event-listener.hardhat.service';
import cacheService from '../init/cache';
import { ExampleChainProvider, exampleModeFromEnv } from './example-chain';

export interface SeedResult {
  transactions: number;
  events: number;
  pairs: number;
}

// Example amoy is a network whose RPC is down. Like `--offline`, skip the
// start-up retry loop (it retries every 3 seconds forever) and let each
// request fail instead.
export function prepareExampleEnvironment(): void {
  if (exampleModeFromEnv() !== null) {
    process.env.amoy = '0';
  }
}

export async function seedExamples(app: INestApplication): Promise<SeedResult> {
  const mode = exampleModeFromEnv();
  if (mode === null) throw new Error('seedExamples needs DEX_EXAMPLES');

  const data = path.resolve('data');
  const existing = fs.existsSync(data) ? fs.readdirSync(data) : [];
  if (existing.length > 0) {
    throw new Error(
      `${data} already has ${existing.length} entries. Examples only go into an empty store; script/setup makes a new one under .work/examples/.`,
    );
  }

  const rpc = app.get<RpcService>('HardhatRpc');
  const listener = app.get<HardhatEventListenerService>('HardhatEventListener');
  await rpc.getInitializationPromise();
  await listener.getInitializationPromise();

  const provider = rpc.getProvider();
  if (!(provider instanceof ExampleChainProvider)) {
    throw new Error('example mode is on but hardhat is not the example chain');
  }
  const chain = provider.chain;
  let events = 0;
  for (const tx of chain.txs) {
    // One transaction per block, so the log index is the event's position.
    for (const [index, event] of tx.events.entries()) {
      const iface = rpc.getContractInterfaceByName(event.artifact);
      if (iface === undefined) {
        throw new Error(`no ${event.artifact} ABI in artifacts/`);
      }
      const { topics, data: logData } = iface.encodeEventLog(
        event.name,
        event.args,
      );
      // The last listener argument is the ContractEventPayload; handleEvent
      // reads only its log and the contract's interface.
      const payload = {
        log: {
          address: event.address,
          blockHash: tx.blockHash,
          blockNumber: tx.blockNumber,
          transactionHash: tx.hash,
          index,
          topics,
          data: logData,
        },
      };
      await listener.handleEvent({ interface: iface }, [payload]);
      events++;
    }
  }

  // processEvent logs its errors and goes on, so check what arrived.
  const list = cacheService.get<string>('network.hardhat.pairs.list');
  const pairs = list === undefined ? 0 : (JSON.parse(list) as unknown[]).length;
  if (pairs !== chain.pairs.length) {
    throw new Error(
      `the store has ${pairs} of ${chain.pairs.length} example pairs; see the errors logged above`,
    );
  }
  return { transactions: chain.txs.length, events, pairs };
}
