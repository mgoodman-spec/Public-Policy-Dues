/* ============================================================================
   Tests for the dues math.

   Two kinds of assertion:
     1. The known-good vectors published in the handoff.
     2. Values Excel itself computed and cached in the source workbooks — see
        the `<v>` elements in xl/worksheets/sheet1.xml. Those are the closest
        thing to ground truth available.
   ========================================================================== */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  calculate, breakdown, tierLabel, money, digits, r2,
  rowsFor, totalRevenue, SERVICE_ELEMENTS, RATES
} from '../src/dues.js';

/** One revenue figure on a row both org types report. */
const at = (orgType, revenue, cadres = {}) =>
  calculate({ orgType, rev: { 'DD 50': revenue }, cadres });

const cents = (actual, expected, what) =>
  assert.ok(Math.abs(actual - expected) < 0.005, `${what}: got ${actual}, want ${expected}`);

/* ------------------------------------------------------------------------- */
test('handoff test vectors', () => {
  const vectors = [
    // orgType,      revenue,  cadres,               total,     early,     quarterly, monthly
    ['Non-profit', 0, {}, 750.00, 735.00, 187.50, 62.50],
    ['Non-profit', 877000, {}, 3683.40, 3609.73, 920.85, 306.95],
    ['Non-profit', 5500000, {}, 13150.00, 12887.00, 3287.50, 1095.83],
    ['For-profit', 0, {}, 1500.00, 1470.00, 375.00, 125.00],
    ['For-profit', 877000, {}, 2762.55, 2707.30, 690.64, 230.21],
    ['For-profit', 1000000, {}, 3150.00, 3087.00, 787.50, 262.50],
    ['For-profit', 877000, { hr: true, nurse: true }, 3362.55, 3307.30, 840.64, 280.21]
  ];

  for (const [orgType, revenue, cadres, total, early, quarterly, monthly] of vectors) {
    const c = at(orgType, revenue, cadres);
    const label = `${orgType} @ ${revenue}`;
    cents(c.totalDues, total, `${label} totalDues`);
    cents(c.early, early, `${label} earlyPay`);
    cents(c.quarterly, quarterly, `${label} quarterly`);
    cents(c.monthly, monthly, `${label} monthly`);
  }
});

test('maximum possible dues', () => {
  cents(at('Non-profit', 100000000).totalDues, 35000, 'non-profit ceiling');
  cents(at('For-profit', 100000000).totalDues, 26250, 'for-profit ceiling');
});

/* ------------------------------------------------------------------------- */
test('parity with the values Excel cached in the workbooks', () => {
  /* For Profit Dues Calculation Form 26-27.xlsx, with VR (C27) = 877000:
     C34 = 2183.4 · C49 = 2762.55 · C55 = 2707.299 · C59 = 690.6375 */
  const fp = calculate({ orgType: 'For-profit', rev: { VR: 877000 } });
  cents(fp.t1, 2183.4, 'FP C34 tier 1');
  cents(fp.totalDues, 2762.55, 'FP C49 total');
  cents(fp.early, r2(2707.299), 'FP C55 early pay');
  cents(fp.quarterly, r2(690.6375), 'FP C59 quarterly');

  /* Non Profit dues calculation sheet 26-27.xlsx, empty (C33 = 0):
     C54 = 750 · C61 = 735 · C65 = 187.5 */
  const np = calculate({ orgType: 'Non-profit', rev: {} });
  cents(np.totalDues, 750, 'NP C54 total');
  cents(np.early, 735, 'NP C61 early pay');
  cents(np.quarterly, 187.5, 'NP C65 quarterly');
});

/* ------------------------------------------------------------------------- */
test('tier 1 break-even: below it a member just pays the minimum', () => {
  assert.equal(at('Non-profit', 0).breakEven, 178572);
  assert.equal(at('For-profit', 0).breakEven, 357143);

  // One dollar below break-even, tier 1 contributes nothing at all.
  assert.equal(at('Non-profit', 178571).t1, 0);
  cents(at('Non-profit', 178571).totalDues, 750, 'just under break-even');

  /* At break-even the CEILING gate opens but ROUND still returns zero: a
     non-profit at $178,572 owes 178572 x 0.0042 = $750.0024, so tier 1 adds
     $0.00 and the member pays exactly the minimum. Tier 1 only starts adding
     money once the excess reaches half a cent. */
  assert.equal(at('Non-profit', 178572).t1, 0, 'break-even rounds to zero');
  cents(at('Non-profit', 178572).totalDues, 750, 'still exactly the minimum');
  assert.ok(at('Non-profit', 178573).t1 > 0, 'a dollar later, tier 1 engages');

  // Dues rise from the minimum and never dip below it.
  for (const revenue of [178571, 178572, 178573, 200000, 500000]) {
    assert.ok(at('Non-profit', revenue).totalDues >= 750, `never below the minimum at ${revenue}`);
  }

  assert.equal(at('For-profit', 357142).t1, 0);
  assert.equal(at('For-profit', 357143).t1, 0, 'break-even rounds to zero here too');
  assert.ok(at('For-profit', 357145).t1 > 0);
});

test('tier 1 caps at $1,999,999 of revenue', () => {
  cents(at('Non-profit', 1999999).t1, r2(1999999 * 0.0042 - 750), 'at the ceiling');
  cents(at('Non-profit', 50000000).t1, r2(1999999 * 0.0042 - 750), 'far above it');
});

test('tier 2 band', () => {
  assert.equal(at('Non-profit', 1999999).t2, 0, 'below the band');
  cents(at('Non-profit', 3000000).t2, r2((3000000 - 1999999) * 0.0015), 'inside the band');
  cents(at('Non-profit', 4999999).t2, r2((4999999 - 1999999) * 0.0015), 'top of the band');
  cents(at('Non-profit', 5000000).t2, 4500, 'above the band, capped');
  cents(at('Non-profit', 90000000).t2, 4500, 'far above the band');
});

test('tier 3 band', () => {
  assert.equal(at('Non-profit', 4999999).t3, 0, 'below the band');
  cents(at('Non-profit', 10000000).t3, r2((10000000 - 4999999) * 0.0005), 'inside the band');
  cents(at('Non-profit', 26999999).t3, 11000, 'top of the band');
  cents(at('Non-profit', 90000000).t3, 11000, 'above the band, capped');
});

test('cap adjustments are cumulative step-ups', () => {
  assert.equal(at('Non-profit', 26999999).capTotal, 0);
  assert.equal(at('Non-profit', 27000000).capTotal, 100);
  assert.equal(at('Non-profit', 39999999).capTotal, 100);
  assert.equal(at('Non-profit', 40000000).capTotal, 3100);
  assert.equal(at('Non-profit', 60000000).capTotal, 6100);
  assert.equal(at('Non-profit', 80000000).capTotal, 11100);
});

/* ------------------------------------------------------------------------- */
test('for-profit members pay 75%, never less than the $1,500 minimum', () => {
  const c = at('For-profit', 1000000);
  cents(c.gross, 4200, 'gross before the adjustment');
  cents(c.beforeCadres, 3150, '75% of gross');

  // Below break-even the 75% share of $1,500 would be $1,125; the floor holds.
  const small = at('For-profit', 100000);
  cents(small.gross, 1500, 'gross is the minimum');
  cents(small.beforeCadres, 1500, 'floor applies rather than $1,125');
});

test('cadre fees are added after the 75% adjustment and are never discounted', () => {
  const withCadres = at('For-profit', 877000, { leadership: true, hr: true, nurse: true });
  const without = at('For-profit', 877000);

  assert.equal(withCadres.cadreTotal, 900);
  cents(withCadres.totalDues, without.totalDues + 900, 'cadres added at full price');

  // The 2% discount applies to dues only, so the gap between the two early-pay
  // figures is the undiscounted cadre total.
  cents(withCadres.early - without.early, 900, 'cadres excluded from the discount');
  cents(withCadres.early, r2(without.beforeCadres * 0.98) + 900, 'discount on dues only');
});

/* ------------------------------------------------------------------------- */
test('for-profit sheets omit DD 45 and DD 143', () => {
  assert.equal(rowsFor('Non-profit').length, 12);
  assert.equal(rowsFor('For-profit').length, 10);
  const fpCodes = rowsFor('For-profit').map(r => r.code);
  assert.ok(!fpCodes.includes('DD 45'));
  assert.ok(!fpCodes.includes('DD 143'));
  assert.equal(SERVICE_ELEMENTS.length, 12);
});

test('figures typed into a hidden row are retained but excluded from the total', () => {
  // A member fills in DD 45, then switches to For-profit. The figure stays in
  // state — so switching back restores it — but must not be charged for.
  const rev = { 'DD 45': '500000', 'DD 50': '200000', 'DD 143': '100000' };
  assert.equal(totalRevenue(rev, 'Non-profit'), 800000);
  assert.equal(totalRevenue(rev, 'For-profit'), 200000);
  assert.equal(calculate({ orgType: 'For-profit', rev }).total, 200000);
});

/* ------------------------------------------------------------------------- */
test('revenue is parsed permissively', () => {
  assert.equal(digits('1,250,000'), 1250000);
  assert.equal(digits('$1250000'), 1250000);
  assert.equal(digits(' 1 250 000 '), 1250000);
  assert.equal(digits('1234.56'), 1234.56);
  assert.equal(digits(''), 0);
  assert.equal(digits(null), 0);
  assert.equal(digits(undefined), 0);
  assert.equal(digits('not a number'), 0);
  assert.equal(digits(-500), 500, 'a stray minus sign is dropped, not honoured');
});

test('currency always shows two decimals and thousands separators', () => {
  assert.equal(money(0), '$0.00');
  assert.equal(money(750), '$750.00');
  assert.equal(money(3683.4), '$3,683.40');
  assert.equal(money(35000), '$35,000.00');
  assert.equal(money(-920.5), '-$920.50');
  assert.equal(money(null), '$0.00');
});

/* ------------------------------------------------------------------------- */
test('tier labels', () => {
  assert.equal(tierLabel(at('Non-profit', 0)), 'Tier 0 — minimum dues ($750.00)');
  assert.equal(tierLabel(at('For-profit', 0)), 'Tier 0 — minimum dues ($1,500.00)');
  assert.equal(tierLabel(at('Non-profit', 178571)), 'Tier 0 — minimum dues ($750.00)');
  // Tier 1 rounds to $0.00 at break-even, so the member is still on the
  // minimum and the label says so.
  assert.equal(tierLabel(at('Non-profit', 178572)), 'Tier 0 — minimum dues ($750.00)');
  assert.equal(tierLabel(at('Non-profit', 178573)), 'Tier 1 — up to $1,999,999 at 0.420%');
  assert.equal(tierLabel(at('Non-profit', 1999999)), 'Tier 1 — up to $1,999,999 at 0.420%');
  assert.equal(tierLabel(at('Non-profit', 2000000)), 'Tier 2 — $2,000,000 to $4,999,999');
  assert.equal(tierLabel(at('Non-profit', 4999999)), 'Tier 2 — $2,000,000 to $4,999,999');
  assert.equal(tierLabel(at('Non-profit', 5000000)), 'Tier 3 — $5,000,000 and over');
});

test('breakdown always shows the four tier lines, and only relevant extras', () => {
  const zero = breakdown(at('Non-profit', 0));
  assert.equal(zero.length, 4, 'four tier lines at $0 and nothing else');
  assert.deepEqual(zero.map(l => l.amount), ['$750.00', '$0.00', '$0.00', '$0.00']);

  const big = breakdown(at('Non-profit', 90000000));
  assert.equal(big.length, 8, 'four tiers plus four cap adjustments');
  assert.ok(big.some(l => l.label === 'Dues cap adjustment — over $80,000,000'));

  // The for-profit line is the negative delta between gross and 75% of gross.
  const fp = at('For-profit', 1000000);
  const fpLine = breakdown(fp).find(l => l.label.startsWith('For-profit adjustment'));
  assert.equal(fpLine.label, 'For-profit adjustment — 75% of dues subtotal ($4,200.00)');
  assert.equal(fpLine.amount, '-$1,050.00');

  const cadres = breakdown(at('Non-profit', 0, { leadership: true, nurse: true }));
  assert.deepEqual(
    cadres.slice(4).map(l => l.label),
    ['Leadership cadre membership', 'Nurse cadre membership']
  );
  assert.ok(cadres.slice(4).every(l => l.amount === '$300.00'));
});

test('rates match the workbooks', () => {
  assert.equal(RATES.minimum['Non-profit'], 750);
  assert.equal(RATES.minimum['For-profit'], 1500);
  assert.equal(RATES.tier1.rate, 0.0042);
  assert.equal(RATES.tier2.rate, 0.0015);
  assert.equal(RATES.tier3.rate, 0.0005);
  assert.equal(RATES.forProfitShare, 0.75);
  assert.equal(RATES.cadreFee, 300);
});
