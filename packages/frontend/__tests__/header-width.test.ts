import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// Between 769 and 1920 px every header button keeps its label on one line,
// and the header neither overlaps nor runs past the screen. Flex shrank the
// buttons instead, and "Connect Wallet" broke into two lines at 1280 px.
// These checks read the CSS; the widths themselves (every pixel from 769 to
// 1920 on hardhat, sepolia, amoy and the connected header) were measured in
// headless Edge against script/server.
const css = readFileSync(
  new URL('../src/layout/Header.css', import.meta.url),
  'utf8',
);

// The declarations of every top-level rule whose selector list names `cls`.
function rulesFor(cls: string): string {
  const flat = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...flat.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, selectors]) =>
      selectors
        .split(',')
        .some((s) => new RegExp(`^\\s*\\${cls}\\s*$`).test(s)),
    )
    .map(([, , body]) => body)
    .join('\n');
}

for (const cls of [
  '.header-connect-btn',
  '.header-network-btn',
  '.header-account-btn',
  '.header-text-btn',
  '.header-disconnect-btn',
  '.wallet-status',
  '.header-nav-item',
]) {
  void test(`${cls} keeps its label on one line`, () => {
    assert.match(rulesFor(cls), /white-space:\s*nowrap/);
  });
}
