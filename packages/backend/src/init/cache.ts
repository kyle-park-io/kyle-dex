import NodeCache from 'node-cache';

// Every key is lowercased when it is stored and when it is looked up. Keys
// are network.<name>.<lowercase words>.<address or hash>…, and the same
// address arrives checksummed from the chain (0x…A1) and lowercase from
// MetaMask (0x…a1); both must name one entry.
function normalKey(key: string): string {
  return key.toLowerCase();
}

class CacheService {
  private readonly cache: NodeCache;

  constructor(ttlSeconds: number) {
    this.cache = new NodeCache({
      stdTTL: ttlSeconds,
      checkperiod: ttlSeconds * 0.2,
    });
  }

  get<T>(key: string): T | undefined {
    return this.cache.get(normalKey(key));
  }

  set<T>(key: string, value: T, ttl?: number): boolean {
    if (ttl === undefined) {
      return this.cache.set(normalKey(key), value, 0);
    } else {
      return this.cache.set(normalKey(key), value, ttl);
    }
  }

  del(keys: string | string[]): number {
    return this.cache.del(
      Array.isArray(keys) ? keys.map(normalKey) : normalKey(keys),
    );
  }

  flush(): void {
    this.cache.flushAll();
  }
}

const cacheService = new CacheService(0);

// init
cacheService.set('network.hardhat.event.num', '0');
cacheService.set('network.sepolia.event.num', '0');
cacheService.set('network.amoy.event.num', '0');

export default cacheService;
