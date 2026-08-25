/* ============================================================================
   ORA dues calculation — the authoritative math.

   Ported verbatim from the cell formulas in the two member-facing workbooks in
   /source_sheets. Every branch below has a comment naming the cell it came
   from, so a future maintainer can diff a revised workbook against this file.

   This module is pure: no DOM, no globals. It is imported by the widget and
   exercised directly by test/dues.test.mjs.
   ========================================================================== */

/* ---------------------------------------------------------------------------
   Rates and bands. When ORA revises rates for a new fiscal year, the new
   workbook is the spec — change these, not the code below.
   --------------------------------------------------------------------------- */
export const RATES = {
  minimum: { 'Non-profit': 750, 'For-profit': 1500 },   // NP C37 · FP C32

  tier1: { rate: 0.0042, ceiling: 1999999 },            // NP C39 · FP C34
  tier2: { rate: 0.0015, from: 2000000, to: 4999999 },  // NP C41 · FP C36
  tier3: { rate: 0.0005, from: 4999999, to: 26999999 }, // NP C43 · FP C38

  // Cumulative step-ups above $27M. NP C45/C47/C49/C51 · FP C40/C42/C44/C46.
  capAdjustments: [
    { from: 27000000, amount: 100, label: '$27,000,000 to $39,999,999' },
    { from: 40000000, amount: 3000, label: '$40,000,000 to $59,999,999' },
    { from: 60000000, amount: 3000, label: '$60,000,000 to $79,999,999' },
    { from: 80000000, amount: 5000, label: 'over $80,000,000' }
  ],

  forProfitShare: 0.75,      // FP C49 — for-profits pay 75% of the subtotal
  earlyPayDiscount: 0.02,    // NP C61 · FP C55 — 2%, on dues only, never cadres
  cadreFee: 300
};

/* Service elements, in workbook row order. `forProfit: false` marks the two
   rows the for-profit workbook omits (DD 45 and DD 143). Confirm this list
   against the current workbooks each year — codes get added and retired. */
export const SERVICE_ELEMENTS = [
  { code: 'DD 45', label: 'Nursing Facility Specialized Services', forProfit: false },
  { code: 'DD 49', label: 'Comprehensive In-Home Support' },
  { code: 'DD 50', label: 'Residential Services' },
  { code: 'DD 51', label: 'Supported Living Services' },
  { code: 'DD 54', label: 'Employment & Community Inclusion Services' },
  { code: 'DD 142', label: 'Residential, Children' },
  { code: 'DD 143', label: 'Children in Proctor Care', forProfit: false },
  { code: 'DD 145', label: "Children's II Services" },
  { code: 'DD 149', label: 'Brokerage Client Services' },
  { code: 'DD 150', label: 'Family Support Services' },
  { code: 'DD 151', label: 'In Home Support for Children' },
  { code: 'VR', label: 'Employment Services for Adults with DD — through VR' }
];

export const CADRES = [
  { key: 'leadership', short: 'Leadership', label: 'Leadership cadre — executive, managers, and emerging leaders', breakdown: 'Leadership cadre membership' },
  { key: 'hr', short: 'HR', label: 'HR cadre', breakdown: 'HR cadre membership' },
  { key: 'nurse', short: 'Nurse', label: 'Nurse cadre', breakdown: 'Nurse cadre membership' }
];

export const ORG_TYPES = ['Non-profit', 'For-profit'];
export const SCHEDULES = ['Pay in full', 'Pay quarterly', 'Pay monthly'];
export const METHODS = ['Check', 'ACH or bank transfer', 'Credit card'];

/* ---------------------------------------------------------------------------
   Helpers
   --------------------------------------------------------------------------- */

/** Excel ROUND(n, 2). */
export function r2(n) {
  return Math.round(n * 100) / 100;
}

/**
 * Always two decimals with thousands separators: $1,234.50
 *
 * Negatives take the sign outside the symbol — "-$1,050.00", not "$-1,050.00".
 * The for-profit adjustment line is the only negative figure the UI shows.
 */
export function money(n) {
  const value = Number(n || 0);
  return (value < 0 ? '-$' : '$') + Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

/** Parse permissively, so a member can type "1,250,000" or "$1250000". */
export function digits(s) {
  return Number(String(s == null ? '' : s).replace(/[^0-9.]/g, '')) || 0;
}

/** The service elements a given org type reports on. */
export function rowsFor(orgType) {
  return SERVICE_ELEMENTS.filter(r => orgType !== 'For-profit' || r.forProfit !== false);
}

/**
 * Total reported revenue for the visible rows only.
 *
 * Figures typed into DD 45 / DD 143 are kept in state when a member switches to
 * For-profit — so switching back restores them — but they are excluded here.
 */
export function totalRevenue(rev, orgType) {
  return rowsFor(orgType).reduce((sum, row) => sum + digits(rev[row.code]), 0);
}

/* ---------------------------------------------------------------------------
   The calculation
   --------------------------------------------------------------------------- */

/**
 * @param {object} input
 * @param {'Non-profit'|'For-profit'} input.orgType
 * @param {Object<string,string|number>} input.rev  revenue keyed by element code
 * @param {Object<string,boolean>} input.cadres     { leadership, hr, nurse }
 * @returns {object} every figure the UI and the export need
 */
export function calculate({ orgType = 'Non-profit', rev = {}, cadres = {} } = {}) {
  const forProfit = orgType === 'For-profit';
  const total = totalRevenue(rev, orgType);
  const base = RATES.minimum[forProfit ? 'For-profit' : 'Non-profit'];

  /* Tier 1 — revenue up to $1,999,999 at 0.420%, less the minimum already
     charged as Tier 0. Below the break-even revenue the member simply pays the
     minimum, so the subtraction can never go negative.
     NP C39: IF($C$33 < CEILING(750/0.0042,1), 0, ROUND(MIN($C$33,1999999)*0.0042 - 750, 2)) */
  const breakEven = Math.ceil(base / RATES.tier1.rate);   // NP $178,572 · FP $357,143
  const t1 = total < breakEven
    ? 0
    : r2(Math.min(total, RATES.tier1.ceiling) * RATES.tier1.rate - base);

  /* Tier 2 — the $2,000,000–$4,999,999 band at 0.150%; the band caps at $4,500.
     NP C41: ROUND(IF($C$33>4999999,3000000*0.0015, IF($C$33<2000000,0, ($C$33-1999999)*0.0015)), 2) */
  const t2 = r2(
    total > RATES.tier2.to ? 3000000 * RATES.tier2.rate
      : total < RATES.tier2.from ? 0
        : (total - (RATES.tier2.from - 1)) * RATES.tier2.rate
  );

  /* Tier 3 — revenue above $5,000,000 at 0.050%, counted only up to
     $26,999,999; the band caps at $11,000.
     NP C43: ROUND(MAX(0, MIN($C$33,26999999) - 4999999) * 0.0005, 2) */
  const t3 = r2(
    Math.max(0, Math.min(total, RATES.tier3.to) - RATES.tier3.from) * RATES.tier3.rate
  );

  /* Cap adjustments — cumulative step-ups above $27M. NP C45:C51 */
  const caps = RATES.capAdjustments.map(c => ({
    label: `Dues cap adjustment — ${c.label}`,
    amount: total >= c.from ? c.amount : 0
  }));
  const capTotal = caps.reduce((sum, c) => sum + c.amount, 0);

  /* NP C54: ROUND(SUM(C37:C51),2) — the dues subtotal before any adjustment. */
  const gross = r2(base + t1 + t2 + t3 + capTotal);

  /* For-profit members pay 75% of the subtotal, but never less than $1,500.
     FP C49: IF(SUM((C32:C46)*0.75)<1500, 1500, SUM((C32:C46)*0.75)) */
  const beforeCadres = forProfit
    ? Math.max(RATES.minimum['For-profit'], r2(gross * RATES.forProfitShare))
    : gross;

  /* Cadres are added AFTER the 75% adjustment and are never discounted.
     NP C54 "+C57+C58+C59" · FP C49 "+C51+C52+C53" */
  const cadreList = CADRES.filter(c => cadres[c.key]);
  const cadreTotal = cadreList.length * RATES.cadreFee;

  const totalDues = r2(beforeCadres + cadreTotal);

  /* Early payment takes 2% off the dues only, leaving cadre fees whole.
     NP C61: SUM(C37:C51)*0.98 + cadres · FP C55: (C49-cadres)*0.98 + cadres */
  const early = r2(beforeCadres * (1 - RATES.earlyPayDiscount) + cadreTotal);

  return {
    orgType, forProfit, total, base, breakEven,
    t1, t2, t3, caps, capTotal, gross,
    cadres: cadreList, cadreTotal,
    beforeCadres, totalDues, early,
    quarterly: r2(totalDues / 4),   // NP C65:C68 — C$54/4
    monthly: r2(totalDues / 12)
  };
}

/* ---------------------------------------------------------------------------
   Derived presentation of the calculation
   --------------------------------------------------------------------------- */

/** The tier label shown in the running-total panel. */
export function tierLabel(c) {
  if (c.total >= 5000000) return 'Tier 3 — $5,000,000 and over';
  if (c.total >= 2000000) return 'Tier 2 — $2,000,000 to $4,999,999';
  if (c.t1 > 0) return 'Tier 1 — up to $1,999,999 at 0.420%';
  return `Tier 0 — minimum dues (${money(c.base)})`;
}

/**
 * The dues breakdown. The four tier lines always show, even at $0.00; cap,
 * for-profit and cadre lines appear only when they apply.
 */
export function breakdown(c) {
  const lines = [
    ['Tier 0 — minimum dues', c.base],
    ['Tier 1 — up to $1,999,999 × 0.420%', c.t1],
    ['Tier 2 — $2,000,000 to $4,999,999 × 0.150%', c.t2],
    ['Tier 3 — over $5,000,000 × 0.050%', c.t3]
  ];
  c.caps.forEach(cap => { if (cap.amount) lines.push([cap.label, cap.amount]); });
  if (c.forProfit) {
    lines.push([
      `For-profit adjustment — 75% of dues subtotal (${money(c.gross)})`,
      r2(c.beforeCadres - c.gross)
    ]);
  }
  c.cadres.forEach(cadre => lines.push([cadre.breakdown, RATES.cadreFee]));
  return lines.map(([label, amount]) => ({ label, amount: money(amount) }));
}
