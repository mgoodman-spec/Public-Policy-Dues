# ORA dues calculation widget

A step-by-step web version of the Oregon Resource Association's annual dues
calculation sheet. It replaces the two member-facing Excel workbooks — 
`Non Profit dues calculation sheet 26-27.xlsx` and
`For Profit Dues Calculation Form 26-27.xlsx` — with a six-step form that
computes dues from the same formulas, then produces a printable sheet and an
email-ready copy addressed to the ORA team.

Intended placement: embedded in a page on oregonresource.org.

```
npm run build     # regenerate index.html, embed-snippet.html and dist/
npm test          # 32 unit tests, no dependencies
```

---

## Deploying to Vercel

The site is a committed static file, so there is nothing to build on deploy.
Import the repo at [vercel.com/new](https://vercel.com/new) and accept the
defaults — `vercel.json` already sets everything:

```json
"buildCommand": ""      // nothing to build; index.html is complete
"outputDirectory": "."  // serve the repo root
"cleanUrls": true
```

If Vercel's import screen asks for a framework, choose **Other**. It should not
run `npm run build`; the empty `buildCommand` tells it not to.

`.vercelignore` keeps everything that isn't the site off the deployment, so only
these seven files are served:

```
index.html               the page
embed-snippet.html       the paste-ready fragment
dist/ora-dues-widget.js  the script, for the script-tag route
assets/ora-logo.png      the logo, for the script-tag route
vercel.json  .vercelignore  .gitignore
```

The handoff notes, the two Excel workbooks, the source and the tests all stay
off the public site.

**Two things to decide when you deploy:**

1. **Indexing.** The page carries `<meta name="robots" content="noindex">`. That
   is the safer default when the same sheet is also embedded in a page on
   oregonresource.org — otherwise the Vercel URL and your own page compete in
   search results for the same content. If you'd rather the standalone URL be
   findable, delete that one line from the `buildPage` template in
   `scripts/build.mjs` and rebuild.
2. **Framing.** No `X-Frame-Options` or `frame-ancestors` header is set, on
   purpose: iframing the page from oregonresource.org is a supported route (see
   below). If you decide never to iframe it, adding
   `X-Frame-Options: SAMEORIGIN` to the `headers` block in `vercel.json` costs
   nothing.

Redeploying after a change: `npm run build`, `npm test`, commit, push. Vercel
picks it up from the branch you connected.

---

## Taking it and using it

**`index.html` is the page.** One file, 79 kB, nothing external — the script and
the logo are inlined. Open it by double-clicking, upload it anywhere, or serve
it as a page in its own right. It needs no web server, no build step and no
other file from this repo.

Three ways to put it on oregonresource.org, in order of how little there is to
think about:

**1. Paste it in.** Open `embed-snippet.html`, copy the whole thing, and paste
it into a WordPress **Custom HTML** block, a Squarespace code block, or any
"embed HTML" field. It's the same self-contained widget as a fragment — no
doctype, no `<head>` — so it drops into an existing page cleanly.

**2. Upload the page and iframe it.** Put `index.html` somewhere on the site and
point an iframe at it:

```html
<iframe src="/ora-dues/index.html" title="ORA dues calculation sheet"
        style="width:100%;height:1400px;border:0"></iframe>
```

Give it generous height — the sheet is tall, and an iframe won't grow itself.

**3. Script tag.** For a page you already maintain, upload
`dist/ora-dues-widget.js` and `assets/ora-logo.png` and write:

```html
<script src="/ora-dues/ora-dues-widget.js"></script>
<ora-dues-widget logo-src="/ora-dues/ora-logo.png"></ora-dues-widget>
```

Two files instead of one, but the script caches across page loads and the logo
stays a real image. `examples/wordpress-shortcode.php` wraps this route in an
`[ora_dues_sheet]` shortcode.

Whichever route you take, the widget renders into a **shadow root**: the host
theme's CSS cannot reach in and restyle it, and its own CSS cannot leak out.
That matters more than it sounds — association sites accumulate theme CSS, and a
form that quietly reflows a year from now is worse than one that never matched
the theme in the first place.

### The one external request

The widget asks Google Fonts for Carlito, the metric-compatible stand-in for
Calibri. If that request is blocked or fails, the page falls back to Calibri,
then Segoe UI, then the system sans — it degrades quietly and nothing breaks.
Add `load-fonts="false"` to skip the request entirely.

### Options

Set them as attributes, or as camelCase keys to `ORADuesWidget.mount(el, {...})`.

| Attribute | Default | What it does |
|---|---|---|
| `fiscal-year-start-year` | `2026` | **The annual rollover switch.** See below. |
| `fiscal-year-start-month` | `8` | Month the fiscal year opens, 1-indexed. |
| `recipients` | the three ORA addresses | Comma-separated; who receives a completed sheet. |
| `logo-src` | `assets/ora-logo.png` | Path to the logo, relative to the host page. Already set to an inlined copy in `index.html` and the snippet. Set empty for no logo. |
| `submit-endpoint` | none | Optional server transport — see [Email delivery](#email-delivery). |
| `load-fonts` | `true` | Set `false` to skip the Google Fonts request for Carlito. |
| `isolate-print` | `true` | Set `false` to print the host page as-is rather than just the receipt. |

`fiscal-year`, `discount-deadline`, `recipients` and the contact block can each
be overridden explicitly too, but they are derived by default and rarely need to be.

---

## The dues formula

`src/dues.js` is the authoritative implementation. Every branch carries a
comment naming the workbook cell it came from, so a revised workbook can be
diffed against it line by line.

```
base            $750 non-profit · $1,500 for-profit
Tier 1          revenue up to $1,999,999 at 0.420%, less the base already charged
                (nothing below break-even: $178,572 non-profit · $357,143 for-profit)
Tier 2          the $2,000,000–$4,999,999 band at 0.150%   (caps at $4,500)
Tier 3          revenue above $5,000,000 at 0.050%, counted to $26,999,999 (caps at $11,000)
cap adjustments cumulative step-ups: +$100 at $27M, +$3,000 at $40M, +$3,000 at $60M, +$5,000 at $80M
for-profit      pays 75% of that subtotal, never less than $1,500
cadres          $300 each, added after the 75% adjustment, never discounted
early payment   2% off the dues only — cadre fees stay whole
```

Maximum possible dues: **$35,000** non-profit, **$26,250** for-profit.

For-profit sheets omit **DD 45** and **DD 143**. A figure typed into either
row is kept in state when a member switches membership type — so switching back
restores it — but excluded from the total while hidden.

### One edge worth knowing

At exactly break-even revenue, Tier 1 contributes **$0.00**, not a fraction of a
cent: a non-profit reporting $178,572 owes 178572 × 0.0042 = $750.0024, which
rounds to the $750 minimum. The member pays the minimum and the panel says
"Tier 0". This matches the workbooks (`CEILING` opens the gate, `ROUND` closes
it) and is pinned by a test so a future refactor cannot quietly "fix" it.

### Testing the math

```
npm test
```

32 tests covering the handoff's seven published vectors, every tier and cap
boundary, the for-profit floor, the cadre rules, permissive input parsing, and
the derived dates. Two of them assert against **values Excel itself computed
and cached inside the workbook files** — the closest thing to ground truth
available. There are also guards that fail if any committed build output has drifted from
`src/`, and that check `index.html` and `embed-snippet.html` really are
self-contained — no `src` or `href` pointing at a file that would have to be
uploaded alongside.

Optional browser checks, needing Playwright (`npm i -D playwright && npx
playwright install chromium`):

```
npm run test:browser
```

Three suites:

- **`drive.mjs`** — walks all six steps, both membership types, every validation
  gate, the receipt, the mailto export, printing and the mobile layout (95
  assertions). On-screen figures are checked against `src/dues.js` rather than
  against hardcoded numbers, so the UI is verified against the math.
- **`a11y.mjs`** — keyboard and assistive-technology behaviour: arrow keys
  within radio groups, Space on checkboxes, fieldset grouping, labelled inputs,
  the live region's debounce, focus movement on navigation, hit-target sizes
  (22 assertions).
- **`hostile.mjs`** — pastes the generated snippet into a page with deliberately
  hostile theme CSS (`*` rules at `!important`, form controls reset to nothing,
  everything forced inline) and asserts every sampled element computes
  *identically* to the same widget on a blank page, then completes a sheet in
  it (16 assertions).

That last one exists because of a real bug it caught: a shadow root blocks the
host page's selectors but **not inheritance**. A theme rule matching the host
element — a bare `*` with `!important` is enough — sets inherited properties
that pass straight through the boundary, and `:host` declarations lose that
fight. Base typography is now pinned on a wrapper *inside* the shadow tree,
where the host page cannot reach it at all.

Pass a directory to any of them to save screenshots.

---

## Annual rollover

The handoff hardcoded the fiscal year, the discount deadline and sixteen
installment dates. All of them are really one fact, so there is one thing to
change each year:

```html
<ora-dues-widget fiscal-year-start-year="2027"></ora-dues-widget>
```

That single value produces the year label (`2027-28`), the year members report
revenue for (`2026-27`), the discount deadline (`August 31, 2027`), the four
quarterly dates and the twelve monthly dates — each the last day of its month,
leap years included. Nothing else needs editing for a date change.

**What still needs a human each year:**

1. **Rates**, if ORA revises them. They live in `RATES` at the top of
   `src/dues.js`; the new workbook is the spec. Diff its cell formulas against
   the comments in `calculate()`.
2. **The service-element list**, in `SERVICE_ELEMENTS` in the same file. Codes
   get added and retired — confirm it against the current workbooks.

Then `npm run build`, `npm test`, and re-take `index.html` (or re-paste
`embed-snippet.html`). The page title and the reporting-year copy update
themselves from the same config value.

To read a new workbook's formulas without opening Excel, note that an `.xlsx`
is a zip:

```
unzip -p "source_sheets/Non Profit dues calculation sheet 26-27.xlsx" xl/worksheets/sheet1.xml
```

---

## Email delivery

**This remains the one unfinished piece, and the widget is honest about it.**

There is no server here to send mail from, so the default path is a `mailto:`
link that opens the member's own mail client pre-filled — addressed to the three
ORA addresses, copied to the member, with the whole sheet as plain text in the
body. The completed view says so in as many words: *"We haven't received
anything until you do."*

If you add a server, point the widget at it:

```html
<ora-dues-widget submit-endpoint="/wp-json/ora/v1/dues"></ora-dues-widget>
```

With an endpoint configured the widget POSTs the whole sheet as JSON on
**Finish and review**, and the completed-view copy changes to a confirmation
("Thank you — we have your sheet.") with the mailto button removed. If the
request fails it falls back to the mailto panel and says why, so a member is
never left thinking a sheet arrived when it did not. **The copy is wired to
what actually happened — keep it that way.**

The POST body carries the organization details, the per-element revenue, the
full dues breakdown, the member's certification, the plain-text rendering, and
a `honeypot` field. That field is invisible to members; if it arrives non-empty,
a bot filled it in and the server should drop the submission. The endpoint is
public and unauthenticated, so it needs that check plus rate limiting.

Recommended server behaviour: email the three ORA addresses with the member
CC'd, append a row to a spreadsheet or table so staff have a queryable record,
and keep the print and mailto paths as fallbacks for members behind restrictive
networks. Staff then review and issue the invoice by email, which is the process
the UI already describes.

One privacy note carried over from the handoff: the mailto path puts revenue
figures in the member's own sent-mail folder. A server POST avoids that.

---

## Accessibility

Target is WCAG 2.2 AA.

The prototype drew its radios and checkboxes as `<button>` elements with visual
glyphs. Here they are **real `<input type="radio">` and `<input
type="checkbox">` elements**, styled directly with `appearance: none` — so
arrow keys move within a radio group, Space toggles a checkbox, and screen
readers get the semantics without a line of ARIA. Radio and checkbox groups are
`<fieldset>`/`<legend>`; every input has a real `<label>`; the revenue rows'
labels include the service-element code for screen readers while the visible
code stays decorative.

Also: the step rail is an ordered list with `aria-current="step"`; the error
banner is `role="alert"` and moves focus to the field at fault; navigation moves
focus to the new step's heading; the running total is mirrored in a polite live
region that waits until typing stops, so it does not talk over the member;
hit targets are all at least 44px; `prefers-reduced-motion` is honored (there
is no motion to speak of by design).

---

## Responsive

The prototype was desktop-only. Two breakpoints now:

- **≤ 900px** — one column. The card comes first so a member can start filling
  it in immediately, a compact running total sticks to the bottom of the
  viewport so the figure stays visible while typing revenue, and the full
  detail panel moves below the card to be read rather than watched.
- **≤ 620px** — paired field grids stack, revenue rows put the amount beneath
  the label, and the summary list stacks key over value.

---

## What's in here

| Path | What it is |
|---|---|
| `src/dues.js` | The dues math. Pure, no DOM. **The part to be careful with.** |
| `src/config.js` | Defaults and the fiscal-year date derivation. |
| `src/widget.js` | The six-step wizard, the receipt, and the export. |
| `src/styles.js` | The stylesheet, as a string for the shadow root. |
| **`index.html`** | **The page. Self-contained — take this one.** Generated; don't edit. |
| `embed-snippet.html` | The same widget as a paste-ready fragment. Generated; don't edit. |
| `dist/ora-dues-widget.js` | The script on its own, for the script-tag route. Generated; don't edit. |
| `scripts/build.mjs` | The build. Zero dependencies. |
| `test/*.test.mjs` | Unit tests (`npm test`). |
| `test/browser/` | Browser walkthrough and a11y checks (needs Playwright). |
| `examples/wordpress-shortcode.php` | Optional `[ora_dues_sheet]` shortcode. |
| `vercel.json` · `.vercelignore` | Deploy config: no build step, and only the site files are served. |
| `design/HANDOFF.md` | The original handoff spec. |
| `design/Dues Calculation Widget.dc.html` | The original prototype, for reference. |
| `design/colors_and_type.css` | The ORA design system's token stylesheet. |
| `source_sheets/*.xlsx` | The two workbooks this replaces — the source of truth for the math. |
| `assets/ora-logo.png` | The ORA mark, rendered at 64×64. |

### About the logo

The handoff referenced a 576×576 square `assets/ora-logo.png` that wasn't in the
bundle. The file here was extracted from the logo embedded in the workbooks
(`xl/media/image1.png`): the ORA-on-Oregon-outline mark, isolated from the
"Over 50 Years" lockup and centered on a transparent square canvas at its native
158×158 — no upscaling, recoloring, rotating or stretching. It renders cleanly at
64×64 on high-density displays. `assets/ora-logo-lockup.png` is the untouched
full lockup. **If ORA has the official square file, drop it in over `ora-logo.png`** and run
`npm run build` — it gets inlined into the page and the snippet automatically.

---

## Notes on the port

- The math was ported verbatim and verified against the workbooks; no rates or
  thresholds were changed.
- Two small prototype bugs were fixed in passing. Negative amounts rendered as
  `$-1,050.00` (the for-profit adjustment is the only negative figure shown);
  they now render as `-$1,050.00`. And the error banner only existed inside step
  6, so the step 1 and step 2 validation messages could never appear; the banner
  now lives in the card on every step.
- Progress is deliberately **not** persisted — no `localStorage`, per the
  member's decision recorded in the handoff. Revenue figures are sensitive; if
  partial saves are ever wanted, that is the thing to weigh.
- Everything derived — totals, tiers, breakdown, summary rows, installments, the
  mailto href, the plain-text export — is recomputed from state on render.
  Nothing derived is stored. Keep it that way.
