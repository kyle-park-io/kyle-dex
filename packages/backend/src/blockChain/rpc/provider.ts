import { JsonRpcProvider } from 'ethers';
import {
  EXAMPLE_URL_PREFIX,
  exampleChainFor,
  exampleModeFromEnv,
} from '../../examples/example-chain';

// Every RPC service makes its provider here. An example:// URL (written only
// by script/setup) gets the in-memory example chain; any other URL gets a
// real JsonRpcProvider. Example mode refuses real URLs, so a copied
// production config cannot reach a real chain from script/server.
export function createProvider(url: string): JsonRpcProvider {
  if (url.startsWith(EXAMPLE_URL_PREFIX)) {
    return exampleChainFor(url);
  }
  if (exampleModeFromEnv() !== null) {
    throw new Error(
      `DEX_EXAMPLES is set but the RPC URL is not an example:// URL. Example mode never connects to a real chain; run script/setup to write the example config.`,
    );
  }
  return new JsonRpcProvider(url);
}
