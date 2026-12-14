// The service worker answers only the start page with the cached app shell, so privacy.html and
// embed.html open as themselves while it is active.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function loadSw() {
  const sandbox = {
    self: { addEventListener: () => {}, location: { origin: 'https://example.github.io', href: 'https://example.github.io/move-out-checklist/sw.js' } },
    URL, Request: class {}, caches: {}, fetch: () => {},
    module: { exports: {} },
  };
  vm.runInNewContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), sandbox, { filename: 'sw.js' });
  return sandbox.module.exports;
}

test('only the start page maps to the cached app shell', () => {
  const { cacheKeyFor } = loadSw();
  const scope = 'https://example.github.io/move-out-checklist/';
  assert.equal(cacheKeyFor(scope, 'navigate', scope), 'index.html');
  assert.equal(cacheKeyFor(`${scope}?utm_source=share#r=abc`, 'navigate', scope), 'index.html');
  assert.equal(cacheKeyFor(`${scope}index.html`, 'navigate', scope), 'index.html');
  assert.equal(cacheKeyFor(`${scope}privacy.html`, 'navigate', scope), null);
  assert.equal(cacheKeyFor(`${scope}embed.html`, 'navigate', scope), null);
  assert.equal(cacheKeyFor(`${scope}js/app.js`, 'no-cors', scope), null);
});
