/* ============================================================================
   End-to-end walkthrough in a real browser.

   Drives the widget the way a member would — every step, both membership
   types, validation, the receipt, the mailto export and the mobile layout —
   and checks the figures on screen against src/dues.js rather than against
   hand-arithmetic.

   Needs Playwright, which is deliberately not a dependency of this project:
     npm i -D playwright && npx playwright install chromium
     node test/browser/drive.mjs [screenshot-dir]
   ========================================================================== */

import { chromium } from 'playwright';
import { calculate, money } from '../../src/dues.js';

/* Chromium is resolved from PLAYWRIGHT_CHROMIUM if set (useful where the
   browser lives outside Playwright's own cache), else from its default. */
const LAUNCH = process.env.PLAYWRIGHT_CHROMIUM
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM }
  : {};
const PAGE = new URL('../../index.html', import.meta.url).href;

/* Expected figures come from the module the unit tests pin, so this script
   checks the UI against the math rather than against hand-arithmetic. */
const NP = calculate({ orgType: 'Non-profit', rev: { 'DD 50': 1250000, 'DD 54': 877000 } });
const NP_CADRES = calculate({
  orgType: 'Non-profit', rev: { 'DD 50': 1250000, 'DD 54': 877000 },
  cadres: { leadership: true, hr: true }
});

const OUT = process.argv[2] || null;
const browser = await chromium.launch(LAUNCH);
const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });

const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => {
  if (m.type() !== 'error') return;
  // Google Fonts may be unreachable offline; the fallback stack applies.
  if (/ERR_CONNECTION_RESET|fonts\.googleapis|fonts\.gstatic/.test(m.text())) return;
  errors.push('console: ' + m.text());
});

await page.goto(PAGE);
await page.waitForSelector('ora-dues-widget');

const w = page.locator('ora-dues-widget');
const total = () => w.locator('.total-amount').innerText();
const tier = () => w.locator('.total-tier').innerText();
const heading = () => w.locator('.step-head h3').innerText();
const err = () => w.locator('.error').innerText();
const shot = n => OUT ? page.screenshot({ path: `${OUT}/${n}.png`, fullPage: true }) : Promise.resolve();

const log = [];
const check = (label, actual, expected) => {
  const ok = String(actual) === String(expected);
  log.push(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `  got ${JSON.stringify(actual)} want ${JSON.stringify(expected)}`}`);
  return ok;
};

/* --- Step 1: mounts, shows the minimum, blocks on a missing agency name --- */
check('step 1 heading', await heading(), 'Organization info');
check('initial total', await total(), '$750.00');
check('initial tier', await tier(), 'Tier 0 — minimum dues ($750.00)');
check('step count on step 1', await w.locator('.step-count').innerText(), 'Step 1 of 6');
check('no Back button on step 1', await w.locator('.btn--outline').count(), 0);
await shot('01-step1');

await w.locator('.btn--primary').click();
check('blocked without an agency name', await err(), 'Please enter your agency name.');
check('stayed on step 1', await heading(), 'Organization info');
check('offending field focused', await page.evaluate(
  () => document.querySelector('ora-dues-widget').shadowRoot.activeElement?.id.endsWith('agencyName')), true);
await shot('02-validation');

await w.locator('#\\3{0}'.replace('#\\3{0}', 'input[autocomplete="organization"]')).fill('Cascade Community Supports');
check('error cleared by typing', await err(), '');

/* Switching membership type must change the minimum immediately. */
await w.locator('input[type=radio]').nth(1).check();
check('for-profit minimum', await total(), '$1,500.00');
check('for-profit tier', await tier(), 'Tier 0 — minimum dues ($1,500.00)');
await w.locator('input[type=radio]').nth(0).check();
check('back to non-profit', await total(), '$750.00');

await w.locator('input[autocomplete="street-address"]').fill('123 SE Main St');
await w.locator('input[autocomplete="address-level2"]').fill('Portland');
await w.locator('input[autocomplete="address-level1"]').fill('OR');
await w.locator('input[autocomplete="postal-code"]').fill('97214');
await w.locator('.btn--primary').click();

/* --- Step 2: contact, with email validation --- */
check('step 2 heading', await heading(), 'Contact person');
await w.locator('.btn--primary').click();
check('blocked without a contact name', await err(), 'Please enter a contact name.');
await w.locator('input[autocomplete="name"]').fill('Dana Reyes');
await w.locator('.btn--primary').click();
check('blocked on a bad email', await err(), 'Please enter a valid contact email so we can send your copy.');
await w.locator('input[autocomplete="email"]').fill('not-an-email');
await w.locator('.btn--primary').click();
check('still blocked on a malformed email', await err(), 'Please enter a valid contact email so we can send your copy.');
await w.locator('input[autocomplete="email"]').fill('dana@cascade.org');
await w.locator('input[autocomplete="organization-title"]').fill('Executive Director');
await w.locator('input[autocomplete="tel"]').fill('(503) 555-0142');
await w.locator('.btn--primary').click();

/* --- Step 3: revenue, live totals, permissive parsing --- */
check('step 3 heading', await heading(), 'Revenue by service element');
check('non-profit shows 12 rows', await w.locator('.rev-row').count(), 12);
check('reporting year in the copy',
  (await w.locator('.lede').innerText()).includes('2025-26 fiscal year'), true);

const revInputs = w.locator('.rev-row input');
await revInputs.nth(2).fill('1,250,000');          // DD 50, typed with commas
check('parses a typed comma', await w.locator('.rev-total-value').innerText(), '$1,250,000.00');
await revInputs.nth(4).fill('$877000');            // DD 54, typed with a dollar sign
check('parses a typed dollar sign', await w.locator('.rev-total-value').innerText(), '$2,127,000.00');
check('sidebar total agrees', await total(), money(NP.totalDues));
check('tier 2 reached', await tier(), 'Tier 2 — $2,000,000 to $4,999,999');
await shot('03-revenue');

/* The caret must not jump while typing — the whole point of the live bindings. */
const caret = await page.evaluate(() => {
  const root = document.querySelector('ora-dues-widget').shadowRoot;
  const input = root.querySelectorAll('.rev-row input')[2];
  input.focus();
  input.value = '1,250,0009';
  input.setSelectionRange(3, 3);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return { start: input.selectionStart, focused: root.activeElement === input, value: input.value };
});
check('caret position preserved across a refresh', caret.start, 3);
check('input value untouched by the refresh', caret.value, '1,250,0009');
check('focus retained while typing', caret.focused, true);
await revInputs.nth(2).fill('1250000');
await w.locator('.btn--primary').click();

/* --- Step 4: counts, which must not move the total --- */
check('step 4 heading', await heading(), 'Employee and client counts');
const beforeCounts = await total();
await w.locator('input[inputmode="numeric"]').nth(0).fill('180');
await w.locator('input[inputmode="numeric"]').nth(1).fill('140');
await w.locator('input[inputmode="numeric"]').nth(2).fill('310');
await w.locator('input[inputmode="numeric"]').nth(3).fill('12');
check('counts do not change dues', await total(), beforeCounts);
await w.locator('.btn--primary').click();

/* --- Step 5: cadres and payment --- */
check('step 5 heading', await heading(), 'Cadres and payment');
await w.locator('input[type=checkbox]').nth(0).check();   // Leadership
await w.locator('input[type=checkbox]').nth(1).check();   // HR
check('two cadres added', await total(), money(NP_CADRES.totalDues));
check('cadres added at full price', NP_CADRES.totalDues - NP.totalDues, 600);
check('cadres are not discounted',
  await w.locator('.total-row').nth(1).locator('span').nth(1).innerText(), money(NP_CADRES.early));
check('the discount skips the cadre fees', NP_CADRES.early - NP.early, 600);
const captions = await w.locator('.control-caption').allInnerTexts();
check('pay-in-full caption carries the early total', captions[0].includes(money(NP_CADRES.early)), true);
check('quarterly caption', captions[1].includes(money(NP_CADRES.quarterly)), true);
check('monthly caption', captions[2].includes(money(NP_CADRES.monthly)), true);
check('monthly caption names the first date', captions[2].includes('August 31, 2026'), true);
await w.locator('input[type=radio][name$="-schedule"]').nth(2).check();  // Pay monthly
await shot('04-payment');
await w.locator('.btn--primary').click();

/* --- Step 6: review, breakdown, certification gate --- */
check('step 6 heading', await heading(), 'Review and submit');
check('finish button label', await w.locator('.btn--finish').innerText(), 'Finish and review');
const summary = Object.fromEntries(await w.locator('.summary-row').evaluateAll(
  rows => rows.map(r => [r.querySelector('dt').textContent, r.querySelector('dd').textContent])));
check('summary agency', summary['Agency'], 'Cascade Community Supports');
check('summary address', summary['Address'], '123 SE Main St · Portland, OR · 97214');
check('summary contact', summary['Contact'], 'Dana Reyes, Executive Director');
check('summary revenue', summary['Total reported revenue'], '$2,127,000.00');
check('summary employees', summary['Employees / DSPs'], '180 / 140');
check('summary cadres', summary['Cadres'], 'Leadership, HR');
check('summary schedule', summary['Payment schedule'], 'Pay monthly');
check('empty values show an em dash', summary['Billing email'], '—');

const bdLines = await w.locator('.bd-row').allInnerTexts();
check('breakdown shows all four tier lines plus two cadres', bdLines.length, 7);
check('breakdown total', bdLines[6].replace(/\s+/g, ' '), `Total dues to pay ${money(NP_CADRES.totalDues)}`);
await shot('05-review');

await w.locator('.btn--finish').click();
check('blocked without certifying', await err(), 'Please check the certification box before submitting.');
check('still on step 6', await heading(), 'Review and submit');
await w.locator('.control--cert input').check();
check('error cleared by certifying', await err(), '');
await w.locator('.btn--finish').click();

/* --- Completed sheet --- */
await w.locator('.receipt').waitFor();
check('wizard replaced by the receipt', await w.locator('.rail').count(), 0);
check('sidebar gone', await w.locator('.sidebar').count(), 0);
check('action heading', await w.locator('.action-panel h3').innerText(), 'One last step — send us your sheet.');
check('honest about delivery',
  (await w.locator('.action-panel p').innerText()).includes("We haven't received anything until you do"), true);
check('receipt agency', await w.locator('.receipt-agency').innerText(), 'Cascade Community Supports');
check('only reported rows appear', await w.locator('.rev-report').count(), 2);
check('monthly schedule chosen',
  await w.locator('.receipt-block .eyebrow').nth(1).evaluate(el => el.textContent), 'Monthly installment schedule');
check('twelve installments', await w.locator('.installment').count(), 12);
check('first installment', (await w.locator('.installment').first().innerText()).replace(/\s+/g, ' '),
  `Amount due by August 31, 2026 ${money(NP_CADRES.monthly)}`);
check('last installment', (await w.locator('.installment').last().innerText()).replace(/\s+/g, ' '),
  `Amount due by July 31, 2027 ${money(NP_CADRES.monthly)}`);
check('early-pay row on the receipt', await w.locator('.bd-early').innerText(), money(NP_CADRES.early));
await shot('06-receipt');

/* --- Print: the receipt is the record, the action panel is not ----------- */
await page.emulateMedia({ media: 'print' });
const printed = await page.evaluate(() => {
  const root = document.querySelector('ora-dues-widget').shadowRoot;
  const vis = sel => {
    const el = root.querySelector(sel);
    return el ? getComputedStyle(el).display !== 'none' : null;
  };
  return { actionPanel: vis('.action-panel'), receipt: vis('.receipt'), bar: vis('.total-bar') };
});
check('the action panel is hidden when printing', printed.actionPanel, false);
check('the receipt prints', printed.receipt, true);
// null = not rendered at all on the completed view, which is stronger than hidden.
check('the mobile total bar never prints', printed.bar !== true, true);
await page.emulateMedia({ media: 'screen' });

/* Print isolation hides the surrounding page, then puts it back. The page
   itself is bare, so stand in for a host theme's markup here. */
const isolation = await page.evaluate(() => {
  const host = document.querySelector('ora-dues-widget');
  const chrome = document.createElement('div');
  chrome.textContent = 'stand-in for the host theme';
  document.body.prepend(chrome);
  let during = null;
  const originalPrint = window.print;
  window.print = () => { during = getComputedStyle(chrome).display; };
  host.widget.print();
  window.print = originalPrint;
  window.dispatchEvent(new Event('afterprint'));
  const after = getComputedStyle(chrome).display;
  chrome.remove();
  return { during, after };
});
check('the host page chrome is hidden while printing', isolation.during, 'none');
check('and restored afterwards', isolation.after, 'block');

/* The mailto link carries the whole sheet. */
const href = await w.locator('a.btn--primary').getAttribute('href');
const body = decodeURIComponent(new URL(href).search.match(/body=([^&]*)/)[1]);
check('mailto addresses all three recipients',
  href.startsWith('mailto:Mgoodman@oregonresource.org,cjeppesen@oregonresource.org,dedwards@oregonresource.org'), true);
check('mailto cc\'s the member', href.includes('cc=dana%40cascade.org'), true);
check('mailto subject', decodeURIComponent(href.match(/subject=([^&]*)/)[1]),
  '2026-27 ORA dues sheet — Cascade Community Supports');
check('export header', body.split('\n')[0], '2026-27 ORA dues calculation sheet');
check('export has the revenue section', body.includes('REVENUE BY SERVICE ELEMENT'), true);
check('export lists a reported row', body.includes('DD 50 Residential Services: $1,250,000.00'), true);
check('export omits blank rows', body.includes('DD 45'), false);
check('export total', body.includes(`TOTAL DUES TO PAY: ${money(NP_CADRES.totalDues)}`), true);
check('export early pay',
  body.includes(`If paid in full by August 31, 2026 (2% discount): ${money(NP_CADRES.early)}`), true);
check('export quarterly line', body.includes(`Quarterly installments: 4 × ${money(NP_CADRES.quarterly)}`), true);
check('export closing line', body.trim().endsWith('ORA staff will review this sheet and send an invoice by email.'), true);

/* --- For-profit path: fewer rows, retained figures, 75% adjustment --- */
await w.locator('.btn--ghost').click();      // Start another sheet
check('reset to step 1', await heading(), 'Organization info');
check('revenue cleared on reset', await total(), '$750.00');
check('membership type reset too',
  await w.locator('input[type=radio]').first().isChecked(), true);
check('agency name cleared',
  await w.locator('input[autocomplete="organization"]').inputValue(), '');
await w.locator('input[autocomplete="organization"]').fill('Cascade LLC');
await w.locator('input[type=radio]').nth(1).check();
await w.locator('.btn--primary').click();
await w.locator('input[autocomplete="name"]').fill('Dana Reyes');
await w.locator('input[autocomplete="email"]').fill('dana@cascade.org');
await w.locator('.btn--primary').click();
check('for-profit shows 10 rows', await w.locator('.rev-row').count(), 10);
const fpCodes = await w.locator('.rev-code').allInnerTexts();
check('DD 45 hidden for for-profit', fpCodes.includes('DD 45'), false);
check('DD 143 hidden for for-profit', fpCodes.includes('DD 143'), false);
await w.locator('.rev-row input').nth(0).fill('1000000');   // DD 49
check('for-profit pays 75%', await total(), '$3,150.00');

/* A figure entered on a row, then hidden by switching type, is kept but not charged. */
await w.locator('.btn--outline').click();     // back to step 2
await w.locator('.btn--outline').click();     // back to step 1
await w.locator('input[type=radio]').nth(0).check();        // Non-profit
await w.locator('.btn--primary').click();
await w.locator('.btn--primary').click();
await w.locator('.rev-row input').nth(0).fill('500000');    // DD 45, non-profit only
check('non-profit counts DD 45', await w.locator('.rev-total-value').innerText(), '$1,500,000.00');
await w.locator('.btn--outline').click();
await w.locator('.btn--outline').click();
await w.locator('input[type=radio]').nth(1).check();        // back to For-profit
await w.locator('.btn--primary').click();
await w.locator('.btn--primary').click();
check('DD 45 excluded from the for-profit total',
  await w.locator('.rev-total-value').innerText(), '$1,000,000.00');
await w.locator('.btn--outline').click();
await w.locator('.btn--outline').click();
await w.locator('input[type=radio]').nth(0).check();
await w.locator('.btn--primary').click();
await w.locator('.btn--primary').click();
check('and restored on switching back',
  await w.locator('.rev-total-value').innerText(), '$1,500,000.00');

/* --- Mobile --- */
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(150);
const layout = await page.evaluate(() => {
  const root = document.querySelector('ora-dues-widget').shadowRoot;
  const bar = root.querySelector('.total-bar');
  const card = root.querySelector('.card');
  const side = root.querySelector('.sidebar');
  return {
    barVisible: getComputedStyle(bar).display !== 'none',
    barBottom: Math.round(bar.getBoundingClientRect().bottom),
    viewport: window.innerHeight,
    cardFirst: card.getBoundingClientRect().top < bar.getBoundingClientRect().top,
    detailPanelLast: side.getBoundingClientRect().top > card.getBoundingClientRect().top,
    cardWidth: Math.round(card.getBoundingClientRect().width),
    pageScrollsSideways: document.documentElement.scrollWidth > document.documentElement.clientWidth
  };
});
check('mobile total bar shown', layout.barVisible, true);
check('total bar pinned to the viewport bottom', layout.barBottom, layout.viewport);
check('card comes first on mobile', layout.cardFirst, true);
check('detail panel moves below the card', layout.detailPanelLast, true);
check('no sideways scrolling on mobile', layout.pageScrollsSideways, false);
await shot('07-mobile-revenue');

await page.setViewportSize({ width: 1200, height: 1000 });
console.log(log.join('\n'));
console.log(errors.length ? '\nJS ERRORS:\n' + errors.join('\n') : '\nNo JS errors.');
const failed = log.filter(l => l.startsWith('FAIL')).length;
console.log(`\n${log.length - failed}/${log.length} browser checks passed`);
await browser.close();
process.exit(failed || errors.length ? 1 : 0);
