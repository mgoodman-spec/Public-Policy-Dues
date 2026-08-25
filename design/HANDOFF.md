# Handoff: ORA member dues calculation widget

## Overview
A step-by-step web widget where Oregon Resource Association (ORA) member organizations
complete their annual dues calculation sheet. It replaces two Excel workbooks
("Non Profit dues calculation sheet 26-27.xlsx" and "For Profit Dues Calculation Form 26-27.xlsx"):
the member enters revenue by state service element, the widget computes dues with the exact
spreadsheet formulas, and produces a printable summary plus an email-ready copy addressed to ORA staff.

Intended placement: embedded in a page on oregonresource.org.

## About the design files
`Dues Calculation Widget.dc.html` in this bundle is a **design reference created in HTML** — a working
prototype of the intended look, math, and behavior. It is not production code to paste into the site.
The task is to **recreate this design in the target codebase's environment** (React, Vue, WordPress
block/plugin, etc.) using that codebase's established patterns, component library, and styling approach.
If no environment exists yet, pick the framework that best fits how oregonresource.org is hosted.

Note on the file format: the prototype is authored in an internal "Design Component" format —
markup in one block, a `class Component` logic block below it. Read it as a spec (a React class
component with `state`, handlers, and a values-returning `renderVals()`), not as a file to run.
**The dues math in the logic block is the authoritative part and should be ported verbatim.**

## Fidelity
**High-fidelity.** Final colors, typography, spacing, and copy. Recreate pixel-accurately using the
codebase's existing primitives. All values are enumerated in Design tokens below.

---

## THE DUES FORMULA (authoritative — port exactly)

This is the highest-risk part of the implementation. Every line below was extracted from the cell
formulas in the two source workbooks. Round to 2 decimals where indicated (`r2`).

### Inputs
- `orgType`: `"Non-profit"` | `"For-profit"`
- `rev`: map of service-element code -> dollar amount entered by the member
- three boolean cadre flags

### Service elements (revenue rows)
Non-profit shows 12 rows; for-profit shows 10 (it omits **DD 45** and **DD 143**).

| Code | Label | Non-profit | For-profit |
|---|---|:--:|:--:|
| DD 45 | Nursing Facility Specialized Services | ✓ | — |
| DD 49 | Comprehensive In-Home Support | ✓ | ✓ |
| DD 50 | Residential Services | ✓ | ✓ |
| DD 51 | Supported Living Services | ✓ | ✓ |
| DD 54 | Employment & Community Inclusion Services | ✓ | ✓ |
| DD 142 | Residential, Children | ✓ | ✓ |
| DD 143 | Children in Proctor Care | ✓ | — |
| DD 145 | Children's II Services | ✓ | ✓ |
| DD 149 | Brokerage Client Services | ✓ | ✓ |
| DD 150 | Family Support Services | ✓ | ✓ |
| DD 151 | In Home Support for Children | ✓ | ✓ |
| VR | Employment Services for Adults with DD — through VR | ✓ | ✓ |

`total` = sum of all visible rows. Inputs are parsed permissively: strip everything except digits
and `.` so members can type `1,250,000` or `$1250000`.

### Steps
```js
const base = (orgType === "For-profit") ? 1500 : 750;   // Tier 0, the minimum dues

// Tier 1 — up to $1,999,999 at 0.420%, minus the already-charged minimum.
// Below the break-even revenue the member simply pays the minimum.
const t1 = total < Math.ceil(base / 0.0042)
  ? 0
  : r2(Math.min(total, 1999999) * 0.0042 - base);
// break-even: non-profit $178,572 · for-profit $357,143

// Tier 2 — the $2,000,000–$4,999,999 band at 0.150% (band caps at $4,500)
const t2 = r2(
  total > 4999999 ? 3000000 * 0.0015
  : total < 2000000 ? 0
  : (total - 1999999) * 0.0015
);

// Tier 3 — revenue above $5,000,000 at 0.050%, counted only up to $26,999,999 (band caps at $11,000)
const t3 = r2(Math.max(0, Math.min(total, 26999999) - 4999999) * 0.0005);

// Cap adjustments — cumulative step-ups above $27M
const capAdjustments =
  (total >= 27000000 ?  100 : 0) +
  (total >= 40000000 ? 3000 : 0) +
  (total >= 60000000 ? 3000 : 0) +
  (total >= 80000000 ? 5000 : 0);

const gross = r2(base + t1 + t2 + t3 + capAdjustments);

// For-profit members pay 75% of the gross, but never less than $1,500.
const beforeCadres = (orgType === "For-profit")
  ? Math.max(1500, r2(gross * 0.75))
  : gross;

// Cadres are added AFTER the 75% adjustment and are NEVER discounted.
const cadres = (leadership ? 300 : 0) + (hr ? 300 : 0) + (nurse ? 300 : 0);

const totalDues = r2(beforeCadres + cadres);
const earlyPayTotal = r2(beforeCadres * 0.98 + cadres);  // 2% discount, dues only
const quarterly = r2(totalDues / 4);
const monthly   = r2(totalDues / 12);
```

### Known-good test vectors
Verify the port against these before shipping.

| orgType | total revenue | cadres | totalDues | earlyPay | quarterly | monthly |
|---|---|---|---|---|---|---|
| Non-profit | $0 | none | $750.00 | $735.00 | $187.50 | $62.50 |
| Non-profit | $877,000 | none | $3,683.40 | $3,609.73 | $920.85 | $306.95 |
| Non-profit | $5,500,000 | none | $13,150.00 | $12,887.00 | $3,287.50 | $1,095.83 |
| For-profit | $0 | none | $1,500.00 | $1,470.00 | $375.00 | $125.00 |
| For-profit | $877,000 | none | $2,762.55 | $2,707.30 | $690.64 | $230.21 |
| For-profit | $1,000,000 | none | $3,150.00 | $3,087.00 | $787.50 | $262.50 |
| For-profit | $877,000 | HR + Nurse | $3,362.55 | $3,307.30 | $840.64 | $280.21 |

Maximum possible dues (revenue over $80M): non-profit **$35,000**, for-profit **$26,250**.

### Tier label shown in the running-total panel
```
total >= 5,000,000 -> "Tier 3 — $5,000,000 and over"
total >= 2,000,000 -> "Tier 2 — $2,000,000 to $4,999,999"
t1 > 0             -> "Tier 1 — up to $1,999,999 at 0.420%"
otherwise          -> "Tier 0 — minimum dues ($750 | $1,500)"
```

### Currency formatting
`"$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })` — always
two decimals, thousands separators.

### Installment due dates
Quarterly (4): August 31 2026 · November 30 2026 · February 28 2027 · May 31 2027.
Monthly (12): last day of each month, August 31 2026 through July 31 2027.
These are hardcoded for the 2026-27 cycle and will need updating annually — see Open items.

---

## Screens / views

The widget is a **single-page, six-step wizard** with a persistent running-total sidebar, followed by
a seventh "completed sheet" view. Only one step is mounted at a time; navigation is client-side, and
there is no routing or URL state.

### Global frame (all steps)
- Outer container: `max-width: 940px; margin: 0 auto; padding: 24px 16px 64px`
- Page background `#FDFBF6`; body font `Calibri, Carlito, "Segoe UI", sans-serif`; base text `#16150E`
- **Header**: 20px bottom padding, `1px solid #E6E1D4` bottom border, flex row, `gap: 16px`, centered
  - ORA logo `64 x 64`, `object-fit: contain`, alt `"Oregon Resource Association"`
  - Eyebrow: 12px / 700 / `letter-spacing: 0.08em` / uppercase / `#7A7464` — "Oregon Resource Association"
  - Title: 24px / 700 / `#3060A0` / `line-height: 1.2` — "2026-27 dues calculation sheet"
- **Step progress rail**: flex row, `gap: 6px`, `margin: 24px 0 8px`, wraps. Six equal items
  (`flex: 1 1 120px; min-width: 110px`), each a 5px `border-radius: 999px` bar above a
  12px / 700 / uppercase / `letter-spacing: 0.04em` label.
  Bar is `#F89A1C` for steps at or before the current one, `#E6E1D4` after.
  Label is `#16150E` for the current step, `#A9A393` otherwise.
  Labels: Organization · Contact · Revenue · Counts · Payment · Review
- **Two-column body**: `display: grid; grid-template-columns: minmax(0, 1fr) 260px; gap: 24px;
  align-items: start; margin-top: 20px`
- **Card** (left column): `background #FFFFFF`, `1px solid #E6E1D4`, `border-radius: 10px`,
  `box-shadow: 0 1px 2px rgba(31,63,110,0.06)`, `padding: 24px`
- **Footer nav** inside the card: `margin-top: 28px; padding-top: 20px`, `1px solid #F2EEE5` top border,
  `display: flex; justify-content: space-between; align-items: center; gap: 12px`
  - Back: pill, `min-height: 44px; padding: 0 20px`, `1px solid #3060A0`, white bg, `#3060A0` text,
    16px / 700. Hidden on step 1; on step 1 a `Step N of 6` caption (14px `#7A7464`) sits in its place.
  - Continue (steps 1–5): pill, `min-height: 44px; padding: 0 24px`, no border, `#3060A0` bg,
    white text, 16px / 700, `box-shadow: 0 1px 2px rgba(31,63,110,0.16)`; hover `#1F3F6E`
  - Finish and review (step 6): same pill in `#F89A1C` with `#16150E` text; hover `#D97706`

### Section heading pattern (every step)
`h2` 20px / 700 / `#16150E`, `margin: 0`; below it a `p` 16px / `line-height: 1.5` / `#7A7464`.
Wrapped in a `flex column, gap: 6px`; the step body is a `flex column, gap: 20–24px`.

### Field pattern (every text input)
`label` as `flex column, gap: 6px`. Label text 14px / 700 / `#3A3728`; optional-field hint appended
as a 400-weight `#7A7464` span reading "— optional". Input: `height: 44px; padding: 0 12px`,
`1px solid #CFC9B8`, `border-radius: 6px`, white bg, 16px text `#16150E`.
Focus (global rule): `outline: 3px solid #F89A1C; outline-offset: 1px`.

### Step 1 — Organization info
Copy: "Tell us who this sheet is for. We use your membership type to pick the right dues formula."
- **Agency name** (required) — full width, placeholder "Your organization's legal name"
- **Membership type** — two radio cards in `grid-template-columns: 1fr 1fr; gap: 10px`.
  Each: `min-height: 56px; padding: 10px 14px`, `1px solid #CFC9B8`, `border-radius: 10px`, white bg,
  left-aligned, `display: flex; align-items: center; gap: 10px`.
  Radio glyph: `20 x 20`, `border-radius: 999px`, `2px solid #3060A0`; when selected contains a
  `10 x 10` `#F89A1C` dot. Title 16px / 700 `#16150E`; caption 13px `#7A7464`.
  - "Non-profit" / "$750 minimum"
  - "For-profit" / "$1,500 minimum, pays 75%"
- **Address block** — `grid-template-columns: 1fr 1fr; gap: 16px`; street address spans both columns;
  City in the left cell; State and ZIP share the right cell as a nested `1fr 1fr` grid.

**Changing membership type changes which revenue rows exist.** Values already entered for DD 45 /
DD 143 should be retained in state (so switching back restores them) but excluded from `total`.

### Step 2 — Contact person
Copy: "Who should we reach out to about this sheet? We'll send the completed copy here too."
`grid-template-columns: 1fr 1fr; gap: 16px`: Full name (required) · Title · Email (required, validated) ·
Phone (placeholder "(555) 555-5555") · Billing or accounts payable email (optional, spans both columns,
placeholder "ap@agency.org").

### Step 3 — Revenue by service element
Copy: "Enter the total annual revenue your organization received from state contracts during the
2025-26 fiscal year. Leave a line blank if it doesn't apply."
One row per service element, `display: grid; grid-template-columns: 68px minmax(0, 1fr) 170px;
gap: 12px; align-items: center; padding: 6px 0`, `1px solid #F2EEE5` bottom border.
- Code: 13px / 700 / `#3060A0`
- Label: 15px / `#3A3728` / `line-height: 1.35`
- Amount: `$` glyph (16px `#7A7464`) + input, `text-align: right`, `inputmode="numeric"`,
  placeholder "0", 44px tall
Footer row, `padding-top: 14px`, space-between: "Total all funding sources" (16px / 700 `#16150E`)
and the live total (24px / 700 `#3060A0`).

### Step 4 — Employee and client counts
Copy: "These don't change your dues. They help us plan trainings, cadres, and advocacy."
`1fr 1fr` grid: Total employees · Direct Support Professionals (DSPs) · People supported ·
Sites or locations · Counties you serve (optional, spans both columns, placeholder
"Multnomah, Washington, Clackamas"). **None of these affect the calculation.**

### Step 5 — Cadres and payment
Copy: "Add any cadre memberships, then tell us how you'd like to pay."
Three labelled groups, each preceded by a 12px / 700 / uppercase / `letter-spacing: 0.08em` /
`#7A7464` eyebrow. Group spacing `gap: 24px`; items within a group `gap: 10px`.

1. **"Cadre memberships — $300 each"** — three checkbox rows, `min-height: 52px; padding: 10px 14px`,
   `1px solid #CFC9B8`, `border-radius: 10px`. Checkbox glyph `22 x 22`, `border-radius: 6px`,
   `2px solid #3060A0`, containing a `#F89A1C` 15px/700 "✓" when on. Label 16px `#16150E`.
   - "Leadership cadre — executive, managers, and emerging leaders"
   - "HR cadre"
   - "Nurse cadre"
2. **"Payment schedule"** — three radio rows (same glyph as step 1, `align-items: flex-start`,
   `padding: 12px 14px`), title 16px/700 + caption 14px `#7A7464`:
   - "Pay in full" / "Pay by August 31, 2026 to claim the 2% discount — {earlyPayTotal}"
   - "Pay quarterly" / "Four installments of {quarterly} — August, November, February, and May"
   - "Pay monthly" / "Twelve installments of {monthly} — beginning August 31, 2026"
3. **"Payment method"** — three radio cards in a `1fr 1fr` grid, `min-height: 48px`:
   Check · ACH or bank transfer · Credit card.
   Directly below the grid, an info note: `margin: 4px 0 0; padding: 12px 14px`,
   `background: #DCE6F3`, `border-radius: 6px`, 15px / `line-height: 1.5` / `#3A3728` —
   "An ORA staff member will review your completed sheet and email you an invoice — no payment is due today."

Then **Notes for the ORA team** (optional): `textarea`, 3 rows, `padding: 10px 12px`,
`1px solid #CFC9B8`, `border-radius: 6px`, 16px / `line-height: 1.5`, `resize: vertical`,
placeholder "Anything we should know about this year's numbers?"

### Step 6 — Review and submit
Copy: "Check everything over. On the next screen you'll email your finished sheet to the ORA team and
keep a copy for your records."
- **Summary list** — one row per field, `grid-template-columns: 220px minmax(0, 1fr); gap: 16px;
  padding: 8px 0`, `1px solid #F2EEE5` bottom border. Key 14px / 700 / `#7A7464`; value 16px / `#16150E`.
  Empty values render as an em dash "—". Rows, in order:
  Agency · Membership type · Address (`street · city, state · zip`, blank parts dropped) ·
  Contact (`name, title`) · Email · Phone · Billing email · Total reported revenue ·
  Employees / DSPs (`n / n`) · People supported · Sites · Counties served ·
  Cadres (comma-joined short names, or "None") · Payment schedule · Payment method · Notes
- **Dues breakdown panel** — `background: #FDFBF6`, `1px solid #E6E1D4`, `border-radius: 10px`,
  `padding: 20px`, `flex column, gap: 10px`. Eyebrow "Dues breakdown". Each line is a space-between
  row, label 15px `#3A3728` / amount 15px / 700 `#16150E` `white-space: nowrap`. Lines:
  ```
  Tier 0 — minimum dues
  Tier 1 — up to $1,999,999 × 0.420%
  Tier 2 — $2,000,000 to $4,999,999 × 0.150%
  Tier 3 — over $5,000,000 × 0.050%
  [each triggered cap adjustment, e.g. "Dues cap adjustment — $27,000,000 to $39,999,999"]
  [for-profit only] For-profit adjustment — 75% of dues subtotal ({gross})   <- negative amount
  [if selected] Leadership cadre membership / HR cadre membership / Nurse cadre membership
  ```
  The first four tier lines always show, even at $0.00. Cap and cadre lines appear only when non-zero.
  Then a `1px #E6E1D4` divider and the total row: "Total dues to pay" (18px / 700) vs the amount
  (28px / 700 / `#3060A0`).
- **Certification checkbox** (required) — same checkbox glyph, `padding: 14px`, label 15px /
  `line-height: 1.5`: "I certify that these revenue figures are accurate to the best of my knowledge,
  and I'm authorized to submit them on behalf of my organization."
- **Error banner** (when present) — `padding: 12px 14px`, `border-radius: 6px`,
  `background: #F8DDD9`, `1px solid #B4332A`, 15px `#B4332A`.

### Step 7 — Completed sheet
Replaces the entire wizard (progress rail and sidebar included). Scrolls to top on entry.
- **Action panel** — `background: #FFE3B8`, `1px solid #D97706`, `border-radius: 10px`, `padding: 24px`.
  Heading 20px / 700 `#16150E`: "One last step — send us your sheet."
  Body 16px / `line-height: 1.55` / `#3A3728`: "Your sheet is complete and shown below. Tap **email my
  sheet to ORA** to open a pre-filled message addressed to {recipients}, with a copy to you — then hit
  send in your mail app. We haven't received anything until you do."
  Buttons (`flex wrap, gap: 10px, margin-top: 8px`, all `min-height: 44px`, pill):
  - "Email my sheet to ORA" — primary, `#3060A0` bg, white text, `padding: 0 24px`; an `<a>` to a
    `mailto:` (see Email delivery)
  - "Print or save as PDF" — outline `1px solid #3060A0`, `#3060A0` text; calls `window.print()`
  - Copy as text — outline `1px solid #CFC9B8`, `#3A3728` text; writes the plain-text sheet to the
    clipboard and flips its own label to "Copied" for 1800ms
  - "Start another sheet" — borderless, transparent, `#7A7464`; resets all state to step 1
  This panel carries `class="noprint"`.
- **Receipt card** — white, `1px solid #E6E1D4`, `border-radius: 10px`, `padding: 28px`,
  `flex column, gap: 24px`:
  1. Agency name 22px / 700 / `#3060A0`; beneath it 15px `#7A7464`
     "2026-27 dues calculation sheet · completed {localized date and time}"
  2. The same summary list as step 6 (`padding: 7px 0` rows)
  3. Eyebrow "Revenue by service element" then **only the rows with a non-zero amount**,
     `grid-template-columns: 68px minmax(0, 1fr) 140px`, amount right-aligned 15px / 700;
     footer row "Total all funding sources" vs total (18px / 700 / `#3060A0`)
  4. The same dues breakdown panel, plus one extra row below the total:
     "Paid in full by August 31, 2026 — 2% discount" vs the early-pay amount in 15px / 700 / `#949337`
  5. Installment schedule — eyebrow reads "Monthly installment schedule" when monthly is selected,
     otherwise "Quarterly installment schedule". One row per due date,
     "Amount due by {date}" vs the per-installment amount, `padding: 6px 0`, `1px solid #F2EEE5` border.
  6. Info note, `background: #DCE6F3`, `border-radius: 6px`, `padding: 12px 14px`, 15px `#3A3728`:
     "An ORA staff member will review this sheet and email your invoice. No payment is due until you
     receive it."
  7. Fine print, 13px / `line-height: 1.55` / `#7A7464`: "To maintain all benefits of ORA membership,
     members are expected to pay their dues in a timely fashion. If a member fails to pay or falls
     behind in monthly or quarterly installments, they may lose ORA membership benefits."

### Running-total sidebar (steps 1–6)
`position: sticky; top: 16px`, `flex column, gap: 16px`, 260px wide.
- **Blue panel** — `background: #3060A0`, `border-radius: 10px`, `padding: 20px`, white text:
  eyebrow "Your dues so far" (12px / 700 / uppercase / `opacity: 0.85`); amount 34px / 700 /
  `line-height: 1.1`; tier label 14px / `line-height: 1.45` / `opacity: 0.9`;
  `rgba(255,255,255,0.25)` 1px divider with `margin: 10px 0`; then four space-between 14px rows
  (label `opacity: 0.9`, value 700), each `margin-top: 4px` after the first:
  Reported revenue · If paid early · "Quarterly — 4 payments" · "Monthly — 12 payments"
- **Help card** — white, `1px solid #E6E1D4`, `border-radius: 10px`, `padding: 16px`,
  14px / `line-height: 1.5` / `#3A3728`: bold "Questions?" then "Contact Marcos Goodman at
  (971) 446-0278 or Mgoodman@oregonresource.org." — phone as `tel:`, email as `mailto:`, links `#3060A0`.

Every figure in the sidebar recalculates on each keystroke.

---

## Interactions & behavior

- **Navigation** is pure local state (`step: 1..6`), clamped at both ends. No routing, no URL state,
  no browser-history integration. Continue runs validation first; Back never validates and clears
  any error.
- **Validation** (blocking, shown as the error banner):
  - Step 1 — agency name must be non-empty -> "Please enter your agency name."
  - Step 2 — contact name non-empty -> "Please enter a contact name."
  - Step 2 — contact email matches `/.+@.+\..+/` -> "Please enter a valid contact email so we can send your copy."
  - Step 6 — certification checked -> "Please check the certification box before submitting."
  Steps 3, 4 and 5 have no required fields; a member may submit $0 of revenue and pay the minimum.
  Any field edit clears the current error.
- **Finish and review** stamps a timestamp
  (`toLocaleString("en-US", { dateStyle: "long", timeStyle: "short" })`), switches to the completed
  view, and scrolls to top. **It sends nothing** — see Email delivery.
- **No animations or transitions** beyond button hover color changes. This is deliberate: the
  audience skews toward calm, low-motion interfaces, and the design system requires
  `prefers-reduced-motion` be honored.
- **Print** — a `@media print` rule sets a white body, hides `.noprint` (the action panel), and the
  receipt card prints as the member's record.
- **Responsive** — the prototype is desktop-first and **not yet responsive**; see Open items. The
  two-column grid, the `1fr 1fr` field grids, the 3-column revenue rows, and the 220px summary
  key column all need mobile treatment. Every hit target is already ≥ 44px.
- **Accessibility** — the target is WCAG 2.2 AA. The radio and checkbox "cards" are `<button>`
  elements with visual glyphs in the prototype; **in production use real `<input type="radio">` /
  `type="checkbox"` with visually-hidden inputs, or add `role="radio"`/`role="checkbox"` plus
  `aria-checked` and arrow-key handling.** Error banners should get `role="alert"`. The step rail
  should expose the current step to assistive tech (`aria-current`).

## State management

Single component, all local. No data fetching anywhere in the current design.

```
step: 1..6
submitted: boolean          // shows the completed view
submittedAt: string         // localized timestamp, stamped once
certified: boolean
error: string               // "" when clear
copyLabel: string           // "Copy as text" | "Copied"
orgType: "Non-profit" | "For-profit"
schedule: "Pay in full" | "Pay quarterly" | "Pay monthly"
method: "Check" | "ACH or bank transfer" | "Credit card"
cadreLeadership, cadreHR, cadreNurse: boolean
rev: { [serviceElementCode]: string }     // raw strings as typed, parsed at calc time
f: { agencyName, address, city, state, zip, contactName, contactTitle, contactEmail,
     contactPhone, billingEmail, employees, dsps, peopleSupported, sites, counties, notes }
```

Everything derived (total, tiers, breakdown, summary rows, installments, mailto href, plain-text
export) is recomputed on render from these — nothing derived is stored. Keep it that way.

**Progress is intentionally not persisted.** The member was asked and chose not to have partial
saves; there is no localStorage. If that changes, note that revenue figures are sensitive.

## Email delivery — the one unfinished piece

The prototype has **no server transport**. The only working path is a `mailto:` link that opens the
member's own mail client pre-filled:

```
to:      Mgoodman@oregonresource.org, cjeppesen@oregonresource.org, dedwards@oregonresource.org
cc:      the contact email the member entered
subject: "2026-27 ORA dues sheet — {agency name}"
body:    the plain-text rendering of the whole sheet (see below)
```

The completed-view copy is written to be honest about this ("We haven't received anything until you
do"). **If you implement real server-side delivery, update that copy** — otherwise it will
under-promise.

Recommended production approach: POST the full state as JSON to an endpoint that (a) renders the
same summary server-side, (b) emails the three ORA addresses with the member CC'd, and (c) appends a
row to a spreadsheet or database so staff have a queryable record — staff then review and issue the
invoice by email, which is the process the UI now describes. Keep the print/PDF and mailto paths as
fallbacks for members behind restrictive networks. Guard the endpoint against spam (captcha or
honeypot) since it is public and unauthenticated.

**Plain-text export format** (used by both the mailto body and the copy button):
```
2026-27 ORA dues calculation sheet
<blank>
<each summary row as "Key: value">
<blank>
REVENUE BY SERVICE ELEMENT
<each non-zero row as "DD 50 Residential Services: $1,200,000.00">
Total all funding sources: $X
<blank>
DUES BREAKDOWN
<each breakdown line as "label: $amount">
TOTAL DUES TO PAY: $X
If paid in full by August 31, 2026 (2% discount): $X
Quarterly installments: 4 × $X
Monthly installments: 12 × $X
<blank>
ORA staff will review this sheet and send an invoice by email.
```

## Configurable values

Three values are surfaced as component props so they can be changed without touching logic:
- `fiscalYear` — default `"2026-27"` (used in the title, the email subject, and the export header)
- `discountDeadline` — default `"August 31, 2026"`
- `recipients` — default `"Mgoodman@oregonresource.org, cjeppesen@oregonresource.org, dedwards@oregonresource.org"`

Make these configuration, not hardcoded strings, in the port too.

## Design tokens

From the **ORA / NW Conference design system**. Values below are the resolved hex; if the target
codebase already carries these as CSS custom properties, use the variables instead of the literals.

### Brand
| Token | Hex | Used for |
|---|---|---|
| `--ora-blue` | `#3060A0` | primary buttons, titles, totals, service-element codes, sidebar panel |
| `--ora-blue-deep` | `#1F3F6E` | primary button hover |
| `--ora-blue-soft` | `#DCE6F3` | info note backgrounds |
| `--ora-orange` | `#F89A1C` | focus ring, progress bars, selection dots and checks, finish button |
| `--ora-orange-deep` | `#D97706` | finish button hover, action panel border |
| `--ora-orange-soft` | `#FFE3B8` | action panel background |
| `--ora-moss` | `#949337` | early-pay discount amount |
| `--ora-off-white` | `#FDFBF6` | page background, inset breakdown panel |
| `--ora-white` | `#FFFFFF` | cards, inputs |

### Neutrals and semantic
| Token | Hex | Used for |
|---|---|---|
| `--fg-1` / `--neutral-900` | `#16150E` | primary text |
| `--fg-2` / `--neutral-700` | `#3A3728` | secondary text, field labels |
| `--fg-3` / `--neutral-500` | `#7A7464` | muted text, eyebrows, captions |
| `--neutral-400` | `#A9A393` | inactive step labels |
| `--neutral-100` | `#F2EEE5` | hairline row dividers |
| `--border-1` / `--neutral-200` | `#E6E1D4` | default borders |
| `--border-2` / `--neutral-300` | `#CFC9B8` | input and control borders |
| `--danger` | `#B4332A` | error text and border |
| `--danger-bg` | `#F8DDD9` | error background |
| `--success` | `#5B8A3A` | (available; not currently used) |
| `--success-bg` | `#EAF3DC` | (available; not currently used) |

### Typography
Family: `Calibri, Carlito, "Segoe UI", sans-serif` — Calibri is the ORA brand font;
[Carlito](https://fonts.google.com/specimen/Carlito) is the metric-compatible open-source web
fallback and is loaded from Google Fonts in the prototype. **Ship Calibri via `@font-face` if ORA
has licensed web font files; otherwise keep Carlito as the served font.**
Weights: 400 and 700 only (Calibri has no true semibold; 600 maps to bold).

| Size | Weight | Role |
|---|---|---|
| 34px | 700 | sidebar dues amount |
| 28px | 700 | total dues to pay |
| 24px | 700 | page title, revenue total |
| 22px | 700 | receipt agency name |
| 20px | 700 | step headings, action panel heading |
| 18px | 700 | breakdown total label, receipt revenue total |
| 16px | 400 / 700 | body copy, inputs, buttons, control labels |
| 15px | 400 / 700 | breakdown lines, revenue row labels, notes |
| 14px | 400 / 700 | field labels, sidebar rows, step captions |
| 13px | 400 / 700 | service-element codes, radio-card captions, fine print |
| 12px | 700 | eyebrows — uppercase, `letter-spacing: 0.08em` |

Line heights: 1.1 (display figure) · 1.2 (title) · 1.35–1.5 (body) · 1.55 (long prose).
**Body text never below 13px, and 16px for anything a member reads at length.**

### Spacing, radius, shadow
4px base scale. In use: 2 · 4 · 6 · 8 · 10 · 12 · 14 · 16 · 20 · 24 · 28 · 64.
Radius: `6px` inputs and notes · `10px` cards and control cards · `999px` pills.
Shadow: `0 1px 2px rgba(31,63,110,0.06)` (card) and `0 1px 2px rgba(31,63,110,0.16)` (primary
button). Blue-tinted, never pure black. No other elevations.
Hit targets: **never below 44 x 44px.**
Container: 940px max for the widget (the design system's page max is 1200px).

## Assets
- `assets/ora-logo.png` — 576 x 576 transparent PNG, the ORA wordmark on the Oregon outline,
  rendered at 64 x 64. Copied from the ORA design system. Never recolor, rotate, stretch, or add
  shadows; keep clear space of at least 25% of its width. Below 40px wide "ora" stops being legible.
- No other imagery. No icon set is used — the check mark is the "✓" character and the radio dots are
  styled divs. If the target codebase uses Lucide (the design system's icon choice), swapping these
  for `check` and `circle` icons is fine.

## Source of truth for the math
- `source_sheets/Non Profit dues calculation sheet 26-27.xlsx`
- `source_sheets/For Profit Dues Calculation Form 26-27.xlsx`

These are the member-facing Excel workbooks the widget replaces. When ORA revises rates for a new
fiscal year, the new workbook is the spec — diff its formulas against `calc()`.

## Files in this bundle
| File | What it is |
|---|---|
| `Dues Calculation Widget.dc.html` | The full prototype — markup, then the logic class. The design reference. |
| `assets/ora-logo.png` | The logo asset, as used. |
| `colors_and_type.css` | The ORA design system's complete token stylesheet, for tokens beyond those used here. |
| `source_sheets/*.xlsx` | The two original dues workbooks. |

## Open items for the implementer
1. **Wire real email delivery** and update the completed-view copy once nothing depends on the
   member clicking a mailto link.
2. **Make it responsive** — the prototype is desktop-only. Below roughly 900px the sidebar should
   move above or below the card (or collapse to a sticky summary bar), and the paired field grids
   and revenue rows should stack.
3. **Swap the button-based radios and checkboxes for real form controls** for keyboard and
   screen-reader correctness.
4. **Annual rollover**: fiscal year, the 2% discount deadline, and the twelve monthly / four
   quarterly due dates are all hardcoded for 2026-27. Either derive the dates from a single
   fiscal-year-start config value or make them editable by staff.
5. **Confirm the service-element list annually** against the current workbooks — codes get added
   and retired.
6. **Consider revenue-figure privacy**: the mailto path puts dollar figures in the member's own
   sent-mail; a server POST avoids that.
