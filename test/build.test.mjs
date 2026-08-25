/* ============================================================================
   Guards on the bundled build.

   dist/ora-dues-widget.js is committed so the widget can be embedded without a
   toolchain. That only works if it stays in step with src/.
   ========================================================================== */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { buildBundle, BUNDLE_PATH } from '../scripts/build.mjs';

test('dist/ is in step with src/', async () => {
  const [built, committed] = await Promise.all([
    buildBundle(),
    readFile(BUNDLE_PATH, 'utf8')
  ]);
  assert.equal(committed, built, 'dist is stale — run `npm run build` and commit the result');
});

test('the bundle carries no module syntax and defines the public surface', async () => {
  const bundle = await readFile(BUNDLE_PATH, 'utf8');
  assert.doesNotMatch(bundle, /^\s*(import|export)\s/m, 'import/export survived bundling');
  assert.match(bundle, /window\.ORADuesWidget = api/);
  assert.match(bundle, /customElements\.define\('ora-dues-widget'/);
  assert.ok(bundle.startsWith('/**'), 'the banner explains not to edit it by hand');
});

test('the bundle contains each module exactly once', async () => {
  const bundle = await readFile(BUNDLE_PATH, 'utf8');
  for (const name of ['styles.js', 'config.js', 'dues.js', 'widget.js']) {
    const hits = bundle.split(`/* ===== src/${name}`).length - 1;
    assert.equal(hits, 1, `${name} appears ${hits} times`);
  }
});
