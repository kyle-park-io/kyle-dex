import { type Wallet } from 'ethers';
import {
  type AccountService,
  type AccountInfo,
  type AccountAddress,
} from '../blockChain/account/interfaces/account.interface';
import { type RpcService } from '../blockChain/rpc/interfaces/rpc.interface';
import { ExampleChainProvider, ExampleSigner } from './example-chain';

// The account service of example mode. The real services build wallets from
// private keys in config-prod/prod.yaml; example accounts have no key, and
// their "wallet" is an ExampleSigner that never signs.
export class ExampleAccountService implements AccountService {
  constructor(private readonly rpcService: RpcService) {}

  private chain(): ExampleChainProvider {
    const provider = this.rpcService.getProvider();
    if (!(provider instanceof ExampleChainProvider)) {
      throw new Error('example accounts need the example chain');
    }
    return provider;
  }

  private find(key: string): AccountAddress | undefined {
    return this.chain().chain.accounts.find(
      (a) => a.address.toLowerCase() === key.toLowerCase() || a.name === key,
    );
  }

  getAddressByName(name: string): string | undefined {
    return this.find(name)?.address;
  }

  getWalletByName(name: string): Wallet | undefined {
    const account = this.find(name);
    return account === undefined
      ? undefined
      : this.getWalletByAddress(account.address);
  }

  // CommonService only calls call() and sendTransaction() on the wallet.
  getWalletByAddress(address: string): Wallet | undefined {
    const account = this.find(address);
    if (account === undefined) return undefined;
    return new ExampleSigner(
      account.address,
      this.chain(),
    ) as unknown as Wallet;
  }

  getPublicKey(): string {
    return '0x';
  }

  async getAccount(address: string): Promise<AccountInfo> {
    const account = this.find(address);
    if (account === undefined) {
      throw new Error(`wallet is not existed, address : ${address}`);
    }
    const provider = this.chain();
    const network = await provider.getNetwork();
    const balance = await provider.getBalance(account.address);
    const nonce = await provider.getTransactionCount(account.address);
    return {
      network: network.name,
      name: account.name,
      address: account.address,
      balance: balance.toString(),
      nonce: nonce.toString(),
    };
  }

  getAccountList(): AccountAddress[] {
    const list = this.chain().chain.accounts.map(({ name, address }) => ({
      name,
      address,
    }));
    if (list.length === 0) {
      throw new Error('address config is wrong');
    }
    return list;
  }
}
