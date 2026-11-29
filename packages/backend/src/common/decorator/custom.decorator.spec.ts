import { validate } from 'class-validator';
import { IsAddress } from './custom.decorator';

// Was custom.decorator.test.ts, a script that printed the result and that
// no test runner picked up. The same three inputs, now checked by jest.
class Address {
  @IsAddress('test1', { message: 'Checking address type' })
  hexa!: string;

  @IsAddress('test2', { message: 'Checking address type' })
  noHexa!: string;

  @IsAddress('test3', { message: 'Checking address type' })
  other!: string;
}

describe('IsAddress', () => {
  it('accepts an address with or without 0x and refuses other text', async () => {
    const address = new Address();
    address.hexa = '0x90b0079b4e1c58b351ba47110d11276b1ecbeeb6';
    address.noHexa = '90b0079b4e1c58b351ba47110d11276b1ecbeeb6';
    address.other = 'abcd';
    const errors = await validate(address);
    expect(errors.map((e) => e.property)).toEqual(['other']);
    expect(Object.values(errors[0].constraints ?? {})).toEqual([
      'Checking address type',
    ]);
  });
});
