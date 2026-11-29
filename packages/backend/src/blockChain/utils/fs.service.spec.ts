/* eslint-disable @typescript-eslint/no-explicit-any */
// Addresses go into the store's keys and file names. A checksummed address
// (0x…A1) and the lowercase one MetaMask gives (0x…a1) must name the same
// entry, and a data/ folder written before keys were lowercase must still
// be read.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { FsService } from './fs.service';
import cacheService from '../../init/cache';

const logger = { log: () => {}, error: () => {}, warn: () => {} };
const USER = '0x00000000000000000000000000000000000000Ab';
const TOKEN = '0x00000000000000000000000000000000000000A1';

describe('FsService with addresses in keys and file names', () => {
  let dir: string;
  let cwd: string;
  let service: FsService;

  beforeEach(() => {
    cwd = process.cwd();
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kyle-dex-fs-'));
    process.chdir(dir);
    service = new FsService({} as any, logger as any);
  });

  afterEach(() => {
    process.chdir(cwd);
    fs.rmSync(dir, { recursive: true, force: true });
    cacheService.flush();
  });

  it('stores under the lowercase address and finds it by either case', async () => {
    await service.writeUserTokensAllEventToFile('hardhat', USER, { n: 1 });
    const lower = `network.hardhat.user.${USER.toLowerCase()}.tokens.event.all`;
    expect(
      fs.existsSync(
        path.join(
          dir,
          'data/hardhat/user',
          USER.toLowerCase(),
          `${lower}.json`,
        ),
      ),
    ).toBe(true);
    expect(cacheService.get(lower)).toBeDefined();
    expect(
      cacheService.get(`network.hardhat.user.${USER}.tokens.event.all`),
    ).toBe(cacheService.get(lower));
  });

  it('reads a file written under the checksummed address before', async () => {
    const oldName = `network.hardhat.user.${USER}.token.${TOKEN}.event.all`;
    const oldDir = path.join(dir, 'data/hardhat/user', USER, 'token');
    fs.mkdirSync(oldDir, { recursive: true });
    fs.writeFileSync(
      path.join(oldDir, `${oldName}.json`),
      JSON.stringify([{ n: 1 }, { n: 1 }]),
    );

    await service.writeUserTokenAllEventToFile('hardhat', USER, TOKEN, {
      n: 2,
    });

    const stored = JSON.parse(
      cacheService.get<string>(oldName.toLowerCase()) as string,
    );
    // the first entry is the latest event, then every event in order
    expect(stored).toEqual([{ n: 2 }, { n: 1 }, { n: 2 }]);
  });
});
