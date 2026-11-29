import {
  Controller,
  Get,
  Module,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { exampleModeFromEnv } from './example-chain';
import { EXAMPLE_ACCOUNTS } from './example-history';

// The footer reads the visitor count from another program behind the ingress
// (<ingress>/redis-tcp/real). The example frontend points its ingress URL
// here, so the footer has an answer without that program. Under --empty the
// counter is off, which shows the footer's "count unavailable" state.
@ApiExcludeController()
@Controller('api/examples')
export class ExampleController {
  @Get('redis-tcp/real')
  online(): number {
    if (exampleModeFromEnv() !== 'seed') {
      throw new ServiceUnavailableException(
        'the example visitor counter is off under --empty',
      );
    }
    return EXAMPLE_ACCOUNTS.length;
  }
}

// Imported by AppModule only when DEX_EXAMPLES is set.
@Module({ controllers: [ExampleController] })
export class ExampleModule {}
