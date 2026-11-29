/* eslint-disable @typescript-eslint/no-unused-vars */
import {
  Module,
  type FactoryProvider,
  type LoggerService,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WINSTON_MODULE_NEST_PROVIDER } from 'nest-winston';
import { HardhatAccountService } from './account.hardhat.service';
import { SepoliaAccountService } from './account.sepolia.service';
import { AmoyAccountService } from './account.amoy.service';
import { RpcServiceFactory } from '../rpc/rpc.factory';
import { HardhatRpcService } from '../rpc/rpc.hardhat.service';
import { SepoliaRpcService } from '../rpc/rpc.sepolia.service';
import { AmoyRpcService } from '../rpc/rpc.amoy.service';
import { RpcModule } from '../rpc/rpc.module';
import { type RpcService } from '../rpc/interfaces/rpc.interface';
import { ExampleAccountService } from '../../examples/example-account.service';
import { exampleModeFromEnv } from '../../examples/example-chain';

// Example mode (script/server) swaps in accounts without private keys.
function accountProvider(
  token: string,
  rpcToken: string,
  RealService: new (
    configService: ConfigService,
    logger: LoggerService,
    config: unknown,
    rpcService: RpcService,
  ) => unknown,
): FactoryProvider {
  return {
    provide: token,
    useFactory: (
      configService: ConfigService,
      logger: LoggerService,
      config: unknown,
      rpcService: RpcService,
    ) =>
      exampleModeFromEnv() !== null
        ? new ExampleAccountService(rpcService)
        : new RealService(configService, logger, config, rpcService),
    inject: [ConfigService, WINSTON_MODULE_NEST_PROVIDER, 'CONFIG', rpcToken],
  };
}

@Module({
  imports: [RpcModule],
  providers: [
    {
      provide: 'CONFIG',
      useValue: {
        kyle: 'Zzang',
      },
    },
    // {
    //   provide: 'RpcService',
    //   useFactory: (
    //     configService: ConfigService,
    //     loggerService: LoggerService,
    //   ) => {
    //     return RpcServiceFactory.createService(
    //       false,
    //       configService,
    //       loggerService,
    //     );
    //   },
    // inject: [ConfigService, WINSTON_MODULE_NEST_PROVIDER],
    // },
    // { provide: 'HardhatRpc', useClass: HardhatRpcService },
    // { provide: 'SepoliaRpc', useClass: SepoliaRpcService },
    // { provide: 'AmoyRpc', useClass: AmoyRpcService },
    accountProvider('HardhatAccount', 'HardhatRpc', HardhatAccountService),
    accountProvider('SepoliaAccount', 'SepoliaRpc', SepoliaAccountService),
    accountProvider('AmoyAccount', 'AmoyRpc', AmoyAccountService),
  ],
  exports: ['CONFIG', 'HardhatAccount', 'SepoliaAccount', 'AmoyAccount'],
})
export class AccountModule {}
