/* ============================================================================
   Tests for configuration and the annual rollover.

   The handoff hardcoded the fiscal year label, the discount deadline, four
   quarterly dates and twelve monthly dates. All sixteen are derived here from
   one value, so these tests pin both the 2026-27 dates the spec calls for and
   the behaviour of rolling forward.
   ========================================================================== */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { resolveConfig, DEFAULTS } from '../src/config.js';

test('the 2026-27 cycle matches the dates in the source workbooks', () => {
  const cfg = resolveConfig();

  assert.equal(cfg.fiscalYear, '2026-27');
  assert.equal(cfg.revenueYear, '2025-26', 'members report the prior year');
  assert.equal(cfg.discountDeadline, 'August 31, 2026');

  assert.deepEqual(cfg.quarterlyDates, [
    'August 31, 2026', 'November 30, 2026', 'February 28, 2027', 'May 31, 2027'
  ]);

  assert.deepEqual(cfg.monthlyDates, [
    'August 31, 2026', 'September 30, 2026', 'October 31, 2026', 'November 30, 2026',
    'December 31, 2026', 'January 31, 2027', 'February 28, 2027', 'March 31, 2027',
    'April 30, 2027', 'May 31, 2027', 'June 30, 2027', 'July 31, 2027'
  ]);
});

test('every date is the last day of its month', () => {
  const lengths = { January: 31, February: 28, March: 31, April: 30, May: 31, June: 30,
    July: 31, August: 31, September: 30, October: 31, November: 30, December: 31 };
  for (const date of resolveConfig().monthlyDates) {
    const [month, day] = date.replace(',', '').split(' ');
    assert.equal(Number(day), lengths[month], `${date} should be the last day of ${month}`);
  }
});

test('rolling the fiscal year forward moves everything with it', () => {
  const cfg = resolveConfig({ fiscalYearStartYear: 2027 });
  assert.equal(cfg.fiscalYear, '2027-28');
  assert.equal(cfg.revenueYear, '2026-27');
  assert.equal(cfg.discountDeadline, 'August 31, 2027');
  assert.equal(cfg.quarterlyDates[3], 'May 31, 2028');
  assert.equal(cfg.monthlyDates[11], 'July 31, 2028');
});

test('leap years are handled', () => {
  // 2028 and 2032 are leap years; the February installment must follow.
  assert.equal(resolveConfig({ fiscalYearStartYear: 2027 }).quarterlyDates[2], 'February 29, 2028');
  assert.equal(resolveConfig({ fiscalYearStartYear: 2031 }).quarterlyDates[2], 'February 29, 2032');
  assert.equal(resolveConfig({ fiscalYearStartYear: 2028 }).quarterlyDates[2], 'February 28, 2029');
  // 2100 is not a leap year, despite being divisible by 4.
  assert.equal(resolveConfig({ fiscalYearStartYear: 2099 }).quarterlyDates[2], 'February 28, 2100');
});

test('the century turns over correctly in the year label', () => {
  assert.equal(resolveConfig({ fiscalYearStartYear: 2099 }).fiscalYear, '2099-00');
  assert.equal(resolveConfig({ fiscalYearStartYear: 2100 }).fiscalYear, '2100-01');
  assert.equal(resolveConfig({ fiscalYearStartYear: 2009 }).fiscalYear, '2009-10');
});

test('a fiscal year can start in any month', () => {
  const july = resolveConfig({ fiscalYearStartYear: 2026, fiscalYearStartMonth: 7 });
  assert.equal(july.discountDeadline, 'July 31, 2026');
  assert.deepEqual(july.quarterlyDates, [
    'July 31, 2026', 'October 31, 2026', 'January 31, 2027', 'April 30, 2027'
  ]);
  assert.equal(july.monthlyDates[11], 'June 30, 2027');

  // A start month late in the year rolls the derived dates into the next.
  const november = resolveConfig({ fiscalYearStartYear: 2026, fiscalYearStartMonth: 11 });
  assert.deepEqual(november.quarterlyDates, [
    'November 30, 2026', 'February 28, 2027', 'May 31, 2027', 'August 31, 2027'
  ]);
});

test('any derived value can still be overridden explicitly', () => {
  const cfg = resolveConfig({
    fiscalYear: '2026-2027',
    discountDeadline: 'September 15, 2026',
    quarterlyDates: ['One', 'Two', 'Three', 'Four']
  });
  assert.equal(cfg.fiscalYear, '2026-2027');
  assert.equal(cfg.discountDeadline, 'September 15, 2026');
  assert.deepEqual(cfg.quarterlyDates, ['One', 'Two', 'Three', 'Four']);
  assert.equal(cfg.monthlyDates.length, 12, 'untouched values are still derived');
});

test('recipients accept an array or a comma-separated string', () => {
  assert.deepEqual(resolveConfig().recipientList, DEFAULTS.recipients);
  assert.deepEqual(
    resolveConfig({ recipients: 'a@x.org, b@x.org ,c@x.org' }).recipientList,
    ['a@x.org', 'b@x.org', 'c@x.org']
  );
  assert.deepEqual(resolveConfig({ recipients: ['solo@x.org'] }).recipientList, ['solo@x.org']);
});

test('contact details merge rather than replace', () => {
  const cfg = resolveConfig({ contact: { name: 'Someone Else' } });
  assert.equal(cfg.contact.name, 'Someone Else');
  assert.equal(cfg.contact.email, DEFAULTS.contact.email, 'unspecified details are kept');
});

test('there is no server transport configured by default', () => {
  // The completed-view copy depends on this: with no endpoint, the widget must
  // tell the member that nothing has reached ORA until they send the email.
  assert.equal(resolveConfig().submitEndpoint, null);
});
