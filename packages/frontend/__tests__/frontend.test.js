import assert from 'node:assert/strict';
import { test } from 'node:test';
import frontend from '../lib/frontend.js';

test('the lerna placeholder module answers', () => {
  assert.strictEqual(frontend(), 'Hello from frontend');
});
