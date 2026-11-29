// Writes the folder the backend runs in under script/server: the repository's
// config/*.yaml, an example config-prod/prod.yaml (example:// RPC URLs, no
// keys), the example artifacts/*.json, and an empty data/ folder. The real
// inputs (config-prod/prod.yaml from kyle-config, artifacts from
// kyle-project-contracts) are never read.
//   node dist/examples/write-example-inputs.js <dir> [port]
import fs from 'fs';
import path from 'path';
import yaml from 'js-yaml';
import { Interface } from 'ethers';
import { ARTIFACT_ABIS } from './example-contracts';
import { buildExampleNetwork } from './example-history';

const REPO_CONFIG = path.resolve(__dirname, '..', '..', 'config');

function contractsFor(network: 'hardhat' | 'sepolia' | 'amoy'): object[] {
  // The contract list does not depend on the history, only on the network.
  return buildExampleNetwork(network, 'empty', 0).contracts.map((c) => ({
    name: c.name,
    address: c.address,
    ...(c.eventList === undefined ? {} : { eventList: c.eventList }),
  }));
}

export function exampleProdConfig(port: number): object {
  return {
    server: {
      port,
      host: '127.0.0.1',
      globalPrefix: '',
      staticPath: '/dex-static',
    },
    endpoints: {
      localhost: {
        hardhat: {
          url: { http: 'example://hardhat', ws: 'example://hardhat' },
        },
      },
      ethereum: {
        sepolia: {
          url: { https: 'example://sepolia', wss: 'example://sepolia' },
        },
      },
      polygon: {
        amoy: { url: { https: 'example://amoy', wss: 'example://amoy' } },
      },
    },
    // Example accounts come from ExampleAccountService, not from keys.
    accounts: { network: { hardhat: [], sepolia: [], amoy: [] } },
    jwt: {
      constants: 'example-jwt-secret-not-for-production',
      expiresIn: '1h',
    },
    network: {
      hardhat: { contracts: contractsFor('hardhat') },
      sepolia: { contracts: contractsFor('sepolia') },
      amoy: { contracts: contractsFor('amoy') },
    },
  };
}

export function writeExampleInputs(dir: string, port: number): void {
  const data = path.join(dir, 'data');
  if (fs.existsSync(data) && fs.readdirSync(data).length > 0) {
    throw new Error(
      `${data} already has files. Example inputs only go into a new folder; script/setup recreates .work/examples/.`,
    );
  }
  fs.mkdirSync(path.join(dir, 'config'), { recursive: true });
  for (const name of ['common.yaml', 'dev.yaml']) {
    fs.copyFileSync(
      path.join(REPO_CONFIG, name),
      path.join(dir, 'config', name),
    );
  }
  fs.mkdirSync(path.join(dir, 'config-prod'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'config-prod', 'prod.yaml'),
    '# Written by script/setup for example mode. Not a production config.\n' +
      yaml.dump(exampleProdConfig(port)),
  );
  fs.mkdirSync(path.join(dir, 'artifacts'), { recursive: true });
  for (const [name, abi] of Object.entries(ARTIFACT_ABIS)) {
    const json = {
      contractName: name,
      note: 'Example artifact written by script/setup: ABI fragments only, no bytecode.',
      abi: JSON.parse(new Interface(abi).formatJson()),
    };
    fs.writeFileSync(
      path.join(dir, 'artifacts', `${name}.json`),
      JSON.stringify(json, null, 2),
    );
  }
  fs.mkdirSync(data, { recursive: true });
}

if (require.main === module) {
  const [dir, port] = process.argv.slice(2);
  if (dir === undefined) {
    console.error('usage: write-example-inputs <dir> [port]');
    process.exit(2);
  }
  writeExampleInputs(
    path.resolve(dir),
    port === undefined ? 4345 : Number(port),
  );
  console.log(`example inputs written to ${path.resolve(dir)}`);
}
