/* ============================================================================
   Guards on the build outputs.

   index.html, embed-snippet.html and dist/ora-dues-widget.js are all committed
   so the sheet can be taken and used without a toolchain. That only works if
   they stay in step with src/.
   ========================================================================== */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import {
  buildBundle, buildPage, buildSnippet,
  BUNDLE_PATH, PAGE_PATH, SNIPPET_PATH
} from '../scripts/build.mjs';

test('the committed build outputs are in step with src/', async () => {
  const outputs = [
    ['index.html', buildPage, PAGE_PATH],
    ['embed-snippet.html', buildSnippet, SNIPPET_PATH],
    ['dist/ora-dues-widget.js', buildBundle, BUNDLE_PATH]
  ];
  for (const [name, build, path] of outputs) {
    const [built, committed] = await Promise.all([build(), readFile(path, 'utf8')]);
    assert.equal(committed, built, `${name} is stale — run \`npm run build\` and commit the result`);
  }
});

test('the page and the snippet are genuinely self-contained', async () => {
  for (const [name, text] of [['index.html', await buildPage()], ['embed-snippet.html', await buildSnippet()]]) {
    /* No src/href pointing at a file that would have to be uploaded
       alongside. Scan the markup only — the inlined script's own comments
       mention paths for the separate script-tag embed. */
    const markup = text.replace(/<script>[\s\S]*?<\/script>/g, '');
    const external = [...markup.matchAll(/(?:src|href)="([^"]*)"/g)]
      .map(m => m[1])
      .filter(url => !url.startsWith('data:'));
    assert.deepEqual(external, [], `${name} references external files: ${external.join(', ')}`);

    // The logo travels with it.
    assert.match(text, /logo-src="data:image\/png;base64,/, `${name} should inline the logo`);

    // Exactly one inline script, correctly terminated.
    assert.equal((text.match(/<script>/g) || []).length, 1, `${name} should have one inline script`);
    assert.equal((text.match(/<\/script>/g) || []).length, 1, `${name} should close it exactly once`);
    assert.match(text, /<ora-dues-widget /, `${name} should place the element`);
  }
});

test('the page is a complete document and the snippet is a fragment', async () => {
  const page = await buildPage();
  assert.ok(page.startsWith('<!DOCTYPE html>'));
  assert.match(page, /<title>2026-27 dues calculation sheet · Oregon Resource Association<\/title>/);
  assert.match(page, /<meta name="viewport"/);

  const snippet = await buildSnippet();
  assert.ok(!/<!DOCTYPE|<html|<head|<body/i.test(snippet),
    'the snippet must be pasteable into an existing page');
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
