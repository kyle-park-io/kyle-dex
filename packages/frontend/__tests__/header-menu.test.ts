import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

// At 768 px and below the header hides its About and Docs links
// (.header-nav). A menu button must take their place there, so a phone can
// still reach them. These checks read the source; the menu itself (opens,
// keyboard, Escape, a tap outside, 360, 390, 768 and 1280 px) was checked
// in headless Edge against script/server.
const header = readFileSync(
  new URL('../src/layout/Header.tsx', import.meta.url),
  'utf8',
);
const css = readFileSync(
  new URL('../src/layout/Header.css', import.meta.url),
  'utf8',
);

// The rules inside every @media block whose condition is `query`.
function mediaRules(query: string): string {
  const out: string[] = [];
  let at = css.indexOf(`@media ${query}`);
  while (at !== -1) {
    let depth = 0;
    let i = css.indexOf('{', at);
    const start = i + 1;
    for (; i < css.length; i++) {
      if (css[i] === '{') depth++;
      if (css[i] === '}') depth--;
      if (depth === 0) break;
    }
    out.push(css.slice(start, i));
    at = css.indexOf(`@media ${query}`, i);
  }
  return out.join('\n');
}

void test('narrow screens get a menu button with About and Docs', () => {
  const button =
    /<button[^>]*class="header-icon-btn header-menu-btn"[^>]*>/s.exec(header);
  assert.ok(button !== null, 'no header-menu-btn button in Header.tsx');
  for (const attr of [
    'aria-label="Menu"',
    'aria-expanded=',
    'aria-controls="header-menu-list"',
  ]) {
    assert.ok(button[0].includes(attr), `the menu button has no ${attr}`);
  }
  const list = /id="header-menu-list"[\s\S]*?<\/div>/.exec(header);
  assert.ok(list !== null, 'no header-menu-list');
  assert.match(list[0], /About/);
  assert.match(list[0], /Docs/);
  assert.match(header, /'Escape'/);
  assert.match(header, /pointerdown/);
});

void test('the menu shows exactly where the About and Docs links hide', () => {
  const narrow = mediaRules('(max-width: 768px)');
  assert.match(narrow, /\.header-nav\s*\{\s*display:\s*none;/);
  assert.match(narrow, /\.header-menu\s*\{\s*display:\s*block;/);
  const wide = css.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  assert.match(wide, /\.header-menu\s*\{[^}]*display:\s*none;/);
});

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(dir, entry.name))
      : /\.tsx?$/.test(entry.name)
        ? [join(dir, entry.name)]
        : [],
  );
}

// Browser dialogs take none of the screen's fonts and colours and cannot
// show progress or a reason (writing-guides design/general/visual-design.md
// section 5).
void test('no screen opens a browser dialog', () => {
  const root = new URL('../src/', import.meta.url).pathname;
  const hits = files(root).flatMap((file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .map((line, i) => [file.slice(root.length), i + 1, line] as const)
      .filter(([, , line]) => /\b(alert|confirm|prompt)\(/.test(line))
      .map(([f, n, line]) => `${f}:${n}: ${line.trim()}`),
  );
  assert.deepEqual(hits, []);
});
