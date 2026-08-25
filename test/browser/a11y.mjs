/* ============================================================================
   Keyboard and assistive-technology checks.

   The handoff called for the prototype's button-based "radios" and
   "checkboxes" to become real form controls. These assertions are what that
   buys: arrow-key movement within a radio group, Space to toggle a checkbox,
   fieldset/legend grouping, labelled inputs, a polite live region that waits
   until typing stops, and focus landing on the new step's heading.

   Needs Playwright — see drive.mjs.
   ========================================================================== */

import { chromium } from 'playwright';

/* Chromium is resolved from PLAYWRIGHT_CHROMIUM if set (useful where the
   browser lives outside Playwright's own cache), else from its default. */
const LAUNCH = process.env.PLAYWRIGHT_CHROMIUM
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM }
  : {};
const PAGE = new URL('../../index.html', import.meta.url).href;

const browser = await chromium.launch(LAUNCH);
const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
await page.goto(PAGE);
const w = page.locator('ora-dues-widget');
await w.locator('.step-head h3').waitFor();

const log = [];
const check = (label, actual, expected) => {
  const ok = String(actual) === String(expected);
  log.push(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `  got ${JSON.stringify(actual)} want ${JSON.stringify(expected)}`}`);
};
const active = () => page.evaluate(() => {
  const el = document.querySelector('ora-dues-widget').shadowRoot.activeElement;
  if (!el) return null;
  return { tag: el.tagName.toLowerCase(), type: el.type || null, id: el.id.replace(/^ora\w+-/, ''), value: el.value ?? null };
});

/* --- Real controls, real semantics --------------------------------------- */
const roles = await w.locator('input[type=radio]').evaluateAll(els => els.map(e => ({
  name: e.name.replace(/^ora\w+-/, ''), checked: e.checked, labelled: !!e.closest('label')
})));
check('membership type is a pair of real radios', roles.length, 2);
check('both share one radio group name', new Set(roles.map(r => r.name)).size, 1);
check('each radio sits inside its label', roles.every(r => r.labelled), true);
check('exactly one is checked', roles.filter(r => r.checked).length, 1);

const legend = await w.locator('fieldset.group > legend').first().innerText();
check('the group is a fieldset with a legend', legend, 'Membership type');

/* Arrow keys must move between radios — the behaviour button-based "radios"
   in the prototype could not provide. */
await w.locator('input[type=radio]').first().focus();
await page.keyboard.press('ArrowRight');
const afterArrow = await w.locator('input[type=radio]').evaluateAll(els => els.map(e => e.checked));
check('ArrowRight selects the next radio', JSON.stringify(afterArrow), JSON.stringify([false, true]));
check('and the total follows', await w.locator('.total-amount').innerText(), '$1,500.00');
await page.keyboard.press('ArrowLeft');
check('ArrowLeft comes back', await w.locator('.total-amount').innerText(), '$750.00');

/* --- Tab order through step 1 -------------------------------------------- */
await w.locator('input[autocomplete="organization"]').focus();
const order = [];
for (let i = 0; i < 6; i++) {
  await page.keyboard.press('Tab');
  order.push((await active())?.id || (await active())?.type);
}
check('tab order: checked radio, address fields, then Continue',
  order.join(' > '), 'radio > address > city > state > zip > button');

/* --- Checkboxes ---------------------------------------------------------- */
await page.goto(PAGE);
await w.locator('input[autocomplete="organization"]').fill('A');
await w.locator('.btn--primary').click();
await w.locator('input[autocomplete="name"]').fill('B');
await w.locator('input[autocomplete="email"]').fill('b@x.org');
for (let i = 0; i < 3; i++) await w.locator('.btn--primary').click();
const boxes = await w.locator('input[type=checkbox]').count();
check('cadres are three real checkboxes', boxes, 3);
await w.locator('input[type=checkbox]').first().focus();
await page.keyboard.press('Space');
check('Space toggles a cadre on', await w.locator('.total-amount').innerText(), '$1,050.00');
await page.keyboard.press('Space');
check('and off again', await w.locator('.total-amount').innerText(), '$750.00');

/* --- Error announcement and the progress rail ---------------------------- */
await w.locator('.btn--primary').click();
const errRole = await w.locator('.error').getAttribute('role');
check('the error banner is a live alert', errRole, 'alert');
const current = await w.locator('.rail-item[aria-current="step"] .rail-label').evaluate(el => el.textContent.trim());
check('the rail marks the current step for assistive tech', current.startsWith('Step 6:'), true);
check('exactly one step is current', await w.locator('.rail-item[aria-current="step"]').count(), 1);

/* --- A revenue input is properly labelled -------------------------------- */
await w.locator('.btn--outline').click();
await w.locator('.btn--outline').click();
await w.locator('.btn--outline').click();
const revLabel = await page.evaluate(() => {
  const root = document.querySelector('ora-dues-widget').shadowRoot;
  const input = root.querySelector('.rev-row input');
  const label = root.querySelector(`label[for="${input.id}"]`);
  return { text: label?.textContent.trim(), matches: !!label };
});
check('each revenue input has a label naming its service element', revLabel.matches, true);
check('the label includes the code for a screen reader', revLabel.text, 'DD 45 Nursing Facility Specialized Services');

/* --- The live region exists and stays quiet until it settles ------------- */
const region = await w.locator('[aria-live="polite"]').first();
check('there is one polite live region', await w.locator('[aria-live="polite"]').count(), 1);
await w.locator('.rev-row input').first().fill('2000000');
check('the live region is not updated on the keystroke', await region.innerText(), '');
await page.waitForTimeout(900);
check('and announces the settled figure',
  (await region.innerText()).startsWith('Total dues $8,400.00'), true);

/* --- Focus moves to the new step's heading on navigation ----------------- */
await w.locator('.btn--primary').click();
const focused = await active();
check('focus lands on the new step heading', focused.tag, 'h3');

/* --- Reduced motion / hit targets --------------------------------------- */
const small = await w.locator('button, a.btn, input[type=text], input[type=email], input[type=tel], label.control')
  .evaluateAll(els => els.filter(e => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.height < 44;
  }).map(e => `${e.tagName.toLowerCase()}.${e.className}`));
check('every visible hit target is at least 44px tall', JSON.stringify(small), '[]');

console.log(log.join('\n'));
const failed = log.filter(l => l.startsWith('FAIL')).length;
console.log(`\n${log.length - failed}/${log.length} accessibility checks passed`);
await browser.close();
process.exit(failed ? 1 : 0);
