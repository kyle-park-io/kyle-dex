// A Map whose keys are addresses (or names next to them), compared without
// case. The same address arrives checksummed from the chain and the
// artifacts (0x…A1) and lowercase from MetaMask (0x…a1); both must find the
// same contract or wallet. Keys are stored lowercase, so keys() gives them
// lowercase.
export class AddressMap<V> extends Map<string, V> {
  get(key: string): V | undefined {
    return super.get(key.toLowerCase());
  }

  set(key: string, value: V): this {
    return super.set(key.toLowerCase(), value);
  }

  has(key: string): boolean {
    return super.has(key.toLowerCase());
  }

  delete(key: string): boolean {
    return super.delete(key.toLowerCase());
  }
}
