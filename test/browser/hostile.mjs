/* ============================================================================
   Isolation from a hostile host page.

   The sheet gets pasted into a themed CMS page, so the interesting question is
   not whether it works on a blank page but whether an established site's CSS
   can wreck it. This builds the worst host page that is still plausible —
   `*` rules with !important, form controls reset to nothing, everything forced
   inline, a theme script that throws — pastes the generated snippet into it,
   and checks the widget renders and behaves exactly as it does standalone.

   A shadow root blocks the host page's selectors, but not inheritance: a theme
   rule matching the host element sets inherited properties that pass straight
   through the boundary. That is a real regression risk, hence this file.

   Needs Playwright — see drive.mjs.
   ========================================================================== */

import { chromium } from 'playwright';
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { calculate, money } from '../../src/dues.js';
import { buildPage, buildSnippet } from '../../scripts/build.mjs';

const LAUNCH = process.env.PLAYWRIGHT_CHROMIUM
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM }
  : {};

const HOSTILE_CSS = `
  /* Everything a badly-behaved theme might do, at !important. */
  *, *::before, *::after { box-sizing: content-box !important; font-family: "Comic Sans MS", cursive !important; }
  body { margin: 0; background: #200; color: #0f0; font-size: 11px !important; line-height: 3 !important; }
  div, span, label, p { display: inline !important; color: magenta !important; }
  input, button, textarea, select {
    all: unset !important; border: 6px dotted red !important; background: yellow !important;
    font-size: 30px !important; width: 40px !important; height: 90px !important;
  }
  img { transform: rotate(35deg) scale(4) !important; filter: invert(1) !important; }
  h1, h2, h3 { font-size: 9px !important; color: red !important; text-transform: uppercase !important; }
  a { color: red !important; text-decoration: line-through !important; }
  ol, ul, li { list-style: square inside !important; padding: 40px !important; }
  fieldset { border: 12px ridge lime !important; }
  table, dl, dt, dd { display: inline !important; }
  ora-dues-widget { letter-spacing: 4px !important; text-transform: uppercase !important; }
`;

const dir = join(tmpdir(), 'ora-hostile');
await mkdir(dir, { recursive: true });
await writeFile(join(dir, 'clean.html'), await buildPage());
await writeFile(join(dir, 'hostile.html'), `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Hostile host page</title><style>${HOSTILE_CSS}</style></head>
<body>
<header>Site nav</header>
<h1>Membership</h1>
<p>Existing page copy above the embed.</p>
${await buildSnippet()}
<footer>Site footer</footer>
<script>window.addEventListener('load', function () { try { null.x; } catch (e) {} });</script>
</body></html>
`);

const log = [];
const check = (label, actual, expected) => {
  const ok = String(actual) === String(expected);
  log.push(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `  got ${JSON.stringify(actual)} want ${JSON.stringify(expected)}`}`);
};

/** The computed look of the pieces most exposed to inherited leakage. */
const SAMPLE = () => {
  const root = document.querySelector('ora-dues-widget').shadowRoot;
  const read = sel => {
    const el = root.querySelector(sel);
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return {
      fontFamily: s.fontFamily, fontSize: s.fontSize, fontWeight: s.fontWeight,
      lineHeight: s.lineHeight, letterSpacing: s.letterSpacing, color: s.color,
      textTransform: s.textTransform, display: s.display, boxSizing: s.boxSizing,
      width: Math.round(r.width), height: Math.round(r.height)
    };
  };
  return {
    title: read('.title'),
    lede: read('.lede'),
    label: read('.field-label'),
    input: read('input[autocomplete="organization"]'),
    button: read('.btn--primary'),
    card: read('.card'),
    railLabel: read('.rail-label'),
    logo: read('.logo'),
    radio: read('.control input[type=radio]')
  };
};

const browser = await chromium.launch(LAUNCH);

/* Baseline: the same widget on a blank page. */
const clean = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
await clean.goto(`file://${join(dir, 'clean.html')}`);
await clean.locator('ora-dues-widget .step-head h3').waitFor({ timeout: 15000 });
const baseline = await clean.evaluate(SAMPLE);
await clean.close();

/* The same widget pasted into the hostile page. */
const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
const widgetErrors = [];
page.on('pageerror', e => { if (!/null/.test(e.message)) widgetErrors.push(e.message); });
await page.goto(`file://${join(dir, 'hostile.html')}`);
const w = page.locator('ora-dues-widget');
await w.locator('.step-head h3').waitFor({ timeout: 15000 });

/* First confirm the host page really is as hostile as intended, so a passing
   run can never be a false negative. */
const outside = await page.evaluate(() => {
  const s = getComputedStyle(document.querySelector('h1'));
  return { font: s.fontFamily, size: s.fontSize };
});
check('the host page CSS does apply outside the widget', /Comic Sans/.test(outside.font), true);
check('and it is as aggressive as intended', outside.size, '9px');

/* Now: every sampled element must compute identically to the blank page. */
const hostile = await page.evaluate(SAMPLE);
for (const key of Object.keys(baseline)) {
  check(`${key} is unaffected by the host theme`,
    JSON.stringify(hostile[key]), JSON.stringify(baseline[key]));
}

/* Looking right is not enough — it has to still work. */
const expected = calculate({ orgType: 'Non-profit', rev: { 'DD 50': 1250000 }, cadres: { leadership: true } });
await w.locator('input[autocomplete="organization"]').fill('Cascade Community Supports');
await w.locator('.btn--primary').click();
await w.locator('input[autocomplete="name"]').fill('Dana Reyes');
await w.locator('input[autocomplete="email"]').fill('dana@cascade.org');
await w.locator('.btn--primary').click();
await w.locator('.rev-row input').nth(2).fill('1,250,000');
check('the total still computes', await w.locator('.total-amount').innerText(),
  money(calculate({ orgType: 'Non-profit', rev: { 'DD 50': 1250000 } }).totalDues));
await w.locator('.btn--primary').click();
await w.locator('.btn--primary').click();
await w.locator('input[type=checkbox]').nth(0).check();
await w.locator('.btn--primary').click();
await w.locator('.control--cert input').check();
await w.locator('.btn--finish').click();
await w.locator('.receipt').waitFor({ timeout: 15000 });
check('the sheet completes', await w.locator('.bd-total-amount').innerText(), money(expected.totalDues));
check('no errors from the widget', widgetErrors.length ? widgetErrors.join('; ') : 'none', 'none');

/* Printing from inside a themed page still yields the receipt alone. */
await page.emulateMedia({ media: 'print' });
const printed = await page.evaluate(() => {
  const root = document.querySelector('ora-dues-widget').shadowRoot;
  return {
    panel: getComputedStyle(root.querySelector('.action-panel')).display,
    receipt: getComputedStyle(root.querySelector('.receipt')).display
  };
});
check('the action panel is hidden when printing', printed.panel, 'none');
check('the receipt prints', printed.receipt !== 'none', true);
await page.emulateMedia({ media: 'screen' });

if (process.argv[2]) await page.screenshot({ path: join(process.argv[2], 'hostile.png'), fullPage: true });

console.log(log.join('\n'));
const failed = log.filter(l => l.startsWith('FAIL')).length;
console.log(`\n${log.length - failed}/${log.length} isolation checks passed`);
await browser.close();
process.exit(failed ? 1 : 0);
