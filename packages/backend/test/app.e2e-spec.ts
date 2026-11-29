// Starts the whole AppModule over HTTP. Without DEX_EXAMPLES the backend needs
// config-prod/, artifacts/ and live RPC endpoints from outside this
// repository, so the test runs it on the example inputs that script/setup
// writes (example:// RPC URLs, nothing traded yet) in a temporary folder.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { type INestApplication } from '@nestjs/common';
import request from 'supertest';

describe('AppModule (e2e)', () => {
  let app: INestApplication;
  let dir: string;
  const cwd = process.cwd();
  let destroyExampleChains: () => void;

  beforeAll(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kyle-dex-e2e-'));
    const { writeExampleInputs } =
      await import('../src/examples/write-example-inputs');
    writeExampleInputs(dir, 0);
    fs.mkdirSync(path.join(dir, 'build'));
    fs.writeFileSync(
      path.join(dir, 'build', 'index.html'),
      '<!doctype html><title>kyle-dex</title>',
    );
    process.chdir(dir);
    process.env.DEX_EXAMPLES = 'empty';
    delete process.env.NODE_ENV;

    // AppModule reads DEX_EXAMPLES when it loads, so import it after.
    const { Test } = await import('@nestjs/testing');
    const { prepareExampleEnvironment } =
      await import('../src/examples/seed-examples');
    ({ destroyExampleChains } = await import('../src/examples/example-chain'));
    prepareExampleEnvironment();
    const { AppModule } = await import('../src/app.module');
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication({ logger: false });
    await app.init();
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    destroyExampleChains?.();
    process.chdir(cwd);
    fs.rmSync(dir, { recursive: true, force: true });
    delete process.env.DEX_EXAMPLES;
  });

  it('serves the frontend page for a screen route', async () => {
    const res = await request(app.getHttpServer()).get('/dex/swap/hardhat');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<title>kyle-dex</title>');
  });

  it('answers the API with the deployed token list', async () => {
    const res = await request(app.getHttpServer()).get(
      '/api/token/getTokenContractList?network=hardhat',
    );
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });
});
