import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

// The screens must fit a 360 px phone. A fixed minimum width above that on
// any element (src/utils/Resize.css had body { min-width: 800px }) makes the
// whole page scroll sideways. Media query conditions are not widths of
// elements, so they are left out. The layout itself is checked in a browser
// (README, "Run with example data").
function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? cssFiles(join(dir, entry.name))
      : entry.name.endsWith('.css')
        ? [join(dir, entry.name)]
        : [],
  );
}

void test('no stylesheet sets a minimum width wider than a phone', () => {
  const root = new URL('../src/', import.meta.url).pathname;
  const hits = cssFiles(root).flatMap((file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .map((line, i) => ({ line, n: i + 1 }))
      .filter(({ line }) => !line.includes('@media'))
      .filter(({ line }) => {
        const m = /min-width:\s*(\d+)px/.exec(line);
        return m !== null && Number(m[1]) > 360;
      })
      .map(({ line, n }) => `${file.slice(root.length)}:${n}: ${line.trim()}`),
  );
  assert.deepEqual(hits, []);
});
