/* ============================================================================
   Configuration.

   The handoff surfaced three values as props (fiscal year, discount deadline,
   recipients). Two of those — and the sixteen hardcoded installment dates —
   are really one fact: which fiscal year this sheet is for. So the only value
   that has to change at annual rollover is `fiscalYearStartYear`; the label,
   the discount deadline, the four quarterly dates and the twelve monthly dates
   are all derived from it.

   Anything here can still be overridden per-embed:
     ORADuesWidget.mount(el, { recipients: 'someone@example.org' })
   ========================================================================== */

export const DEFAULTS = {
  /* Calendar year the fiscal year starts in. ORA's runs August–July, so 2026
     means the 2026-27 cycle: dues dates August 31 2026 through July 31 2027,
     reporting on 2025-26 revenue. This is the annual rollover switch. */
  fiscalYearStartYear: 2026,
  fiscalYearStartMonth: 8,        // 1-indexed. August.

  /* Where a completed sheet goes. */
  recipients: [
    'Mgoodman@oregonresource.org',
    'cjeppesen@oregonresource.org',
    'dedwards@oregonresource.org'
  ],

  /* Optional server transport. While this is null the widget's only delivery
     path is the mailto: link, and the completed view says so in as many words.
     Set it to an endpoint that accepts POSTed JSON and the widget submits
     directly, swapping that copy for a confirmation — see README. */
  submitEndpoint: null,

  /* Who a member calls for help. */
  contact: {
    name: 'Marcos Goodman',
    phone: '(971) 446-0278',
    phoneHref: 'tel:9714460278',
    email: 'Mgoodman@oregonresource.org'
  },

  /* Path to the 64x64-rendered ORA mark, relative to the host page. Set to
     null to render the header without a logo. */
  logoSrc: 'assets/ora-logo.png',

  /* The print button prints the receipt, not the whole themed page: while the
     print dialog is open the widget hides everything around itself, then puts
     it back. Set false to print the host page as-is. */
  isolatePrint: true,

  /* Carlito is the metric-compatible web stand-in for Calibri. Set false if
     the host page already serves Calibri or Carlito, or to avoid the request
     to Google Fonts entirely. */
  loadFonts: true
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

/** Last day of a month, as "August 31, 2026". `month` is 1-indexed and may
    run past 12, which rolls into the following year. */
function lastDayOf(year, month) {
  const y = year + Math.floor((month - 1) / 12);
  const m = ((month - 1) % 12 + 12) % 12;          // 0-indexed
  const day = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return `${MONTHS[m]} ${day}, ${y}`;
}

const twoDigit = year => String(year % 100).padStart(2, '0');

/**
 * Resolve a partial config into everything the widget needs, deriving all
 * dates from the fiscal year.
 */
export function resolveConfig(overrides = {}) {
  const cfg = { ...DEFAULTS, ...overrides };
  cfg.contact = { ...DEFAULTS.contact, ...(overrides.contact || {}) };

  const y = cfg.fiscalYearStartYear;
  const m = cfg.fiscalYearStartMonth;

  /* "2026-27" — the cycle these dues are for. */
  cfg.fiscalYear = overrides.fiscalYear || `${y}-${twoDigit(y + 1)}`;

  /* "2025-26" — the year whose revenue the member reports. */
  cfg.revenueYear = overrides.revenueYear || `${y - 1}-${twoDigit(y)}`;

  /* The 2% discount is claimed by paying in full by the first due date. */
  cfg.discountDeadline = overrides.discountDeadline || lastDayOf(y, m);

  /* Four quarterly dates: the start month and every third month after it. */
  cfg.quarterlyDates = overrides.quarterlyDates
    || [0, 3, 6, 9].map(offset => lastDayOf(y, m + offset));

  /* Twelve monthly dates: the last day of each month of the fiscal year. */
  cfg.monthlyDates = overrides.monthlyDates
    || Array.from({ length: 12 }, (_, i) => lastDayOf(y, m + i));

  cfg.recipientList = Array.isArray(cfg.recipients)
    ? cfg.recipients
    : String(cfg.recipients).split(',').map(s => s.trim()).filter(Boolean);

  return cfg;
}
