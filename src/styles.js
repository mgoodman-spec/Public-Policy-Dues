/* ============================================================================
   Widget stylesheet.

   Lives in the shadow root, so nothing here leaks into the host page and no
   host theme can reach in and restyle the widget. Values are the ORA design
   system's; the tokens mirror design/colors_and_type.css so this file reads
   the same way the rest of the system does.
   ========================================================================== */

export const CSS = `
:host {
  /* Brand */
  --ora-blue: #3060A0;
  --ora-blue-deep: #1F3F6E;
  --ora-blue-soft: #DCE6F3;
  --ora-orange: #F89A1C;
  --ora-orange-deep: #D97706;
  --ora-orange-soft: #FFE3B8;
  --ora-moss: #949337;
  --ora-off-white: #FDFBF6;
  --ora-white: #FFFFFF;

  /* Neutrals and semantic */
  --fg-1: #16150E;
  --fg-2: #3A3728;
  --fg-3: #7A7464;
  --neutral-400: #A9A393;
  --neutral-100: #F2EEE5;
  --border-1: #E6E1D4;
  --border-2: #CFC9B8;
  --danger: #B4332A;
  --danger-bg: #F8DDD9;

  --font-sans: Calibri, Carlito, "Segoe UI", system-ui, sans-serif;
  --shadow-card: 0 1px 2px rgba(31, 63, 110, 0.06);
  --shadow-btn: 0 1px 2px rgba(31, 63, 110, 0.16);

  display: block;
  background: var(--ora-off-white);
  -webkit-font-smoothing: antialiased;
}

*, *::before, *::after { box-sizing: border-box; }

/* ---------------------------------------------------------------------------
   Base typography lives here, on a wrapper inside the shadow tree, rather than
   on :host.

   A shadow root stops the host page's selectors from matching anything in
   here, but it does not stop *inheritance*: the host element is an ordinary
   element in the host document, so a theme rule that matches it — a bare
   universal selector, or the tag name, especially with !important — sets
   inherited properties on the host, and those inherit straight through the
   boundary. Declarations on :host lose that fight. Rules on an inner element
   cannot be reached by the host page at all, so every inherited property that
   matters is pinned explicitly here.

   (Note for editors: this stylesheet is a JS template literal. No backticks
   and no dollar-brace sequences, in comments or anywhere else.)
   --------------------------------------------------------------------------- */
.wrap {
  max-width: 940px;
  margin: 0 auto;
  padding: 24px 16px 64px;

  font-family: var(--font-sans);
  font-size: 16px;
  font-weight: 400;
  font-style: normal;
  font-variant: normal;
  line-height: 1.5;
  letter-spacing: normal;
  word-spacing: normal;
  color: var(--fg-1);
  text-align: left;
  text-indent: 0;
  text-transform: none;
  white-space: normal;
  direction: ltr;
  visibility: visible;
}

/* Anything only a screen reader should get. */
.sr {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap;
}

/* ---------- Header ---------- */
.header {
  display: flex; align-items: center; gap: 16px;
  padding-bottom: 20px; border-bottom: 1px solid var(--border-1);
}
.logo { width: 64px; height: 64px; object-fit: contain; flex: none; }
.header-text { display: flex; flex-direction: column; gap: 2px; }
.eyebrow {
  font-size: 12px; font-weight: 700; letter-spacing: 0.08em;
  text-transform: uppercase; color: var(--fg-3);
}
.title { font-size: 24px; font-weight: 700; color: var(--ora-blue); line-height: 1.2; margin: 0; }

/* ---------- Step rail ---------- */
.rail {
  display: flex; gap: 6px; margin: 24px 0 8px; flex-wrap: wrap;
  list-style: none; padding: 0;
}
.rail-item {
  flex: 1 1 120px; min-width: 110px;
  display: flex; flex-direction: column; gap: 6px;
}
.rail-bar { height: 5px; border-radius: 999px; background: var(--border-1); }
.rail-item[data-done] .rail-bar { background: var(--ora-orange); }
.rail-label {
  font-size: 12px; font-weight: 700; letter-spacing: 0.04em;
  text-transform: uppercase; color: var(--neutral-400);
}
.rail-item[aria-current="step"] .rail-label { color: var(--fg-1); }

/* ---------- Two-column body ---------- */
.body {
  display: grid; grid-template-columns: minmax(0, 1fr) 260px;
  gap: 24px; align-items: start; margin-top: 20px;
}
.card {
  background: var(--ora-white); border: 1px solid var(--border-1);
  border-radius: 10px; box-shadow: var(--shadow-card); padding: 24px;
  min-width: 0;
}

/* ---------- Step scaffolding ---------- */
.step { display: flex; flex-direction: column; gap: 20px; }
.step--wide { gap: 24px; }
.step-head { display: flex; flex-direction: column; gap: 6px; }
.step-head h3 { margin: 0; font-size: 20px; font-weight: 700; color: var(--fg-1); line-height: 1.3; }
.lede { margin: 0; font-size: 16px; line-height: 1.5; color: var(--fg-3); }

/* ---------- Fields ---------- */
.field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.field-label { font-size: 14px; font-weight: 700; color: var(--fg-2); }
.opt { font-weight: 400; color: var(--fg-3); }
input[type="text"], input[type="email"], input[type="tel"], textarea {
  width: 100%; height: 44px; padding: 0 12px;
  border: 1px solid var(--border-2); border-radius: 6px;
  background: var(--ora-white); font-family: inherit; font-size: 16px; color: var(--fg-1);
}
textarea { height: auto; padding: 10px 12px; line-height: 1.5; resize: vertical; }
input[aria-invalid="true"] { border-color: var(--danger); }
:focus-visible { outline: 3px solid var(--ora-orange); outline-offset: 1px; }

.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.span2 { grid-column: span 2; }

/* ---------- Real radios and checkboxes, styled ---------- */
.group { display: flex; flex-direction: column; gap: 10px; border: 0; margin: 0; padding: 0; min-width: 0; }
.group > legend { padding: 0; font-size: 14px; font-weight: 700; color: var(--fg-2); }
.group > legend.eyebrow { font-size: 12px; font-weight: 700; color: var(--fg-3); }
.group-items { display: flex; flex-direction: column; gap: 10px; }
.group-items--2col { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }

.control {
  display: flex; align-items: center; gap: 10px;
  min-height: 52px; padding: 10px 14px;
  border: 1px solid var(--border-2); border-radius: 10px;
  background: var(--ora-white); cursor: pointer; min-width: 0;
}
.control--tall { min-height: 56px; }
.control--short { min-height: 48px; }
.control--top { align-items: flex-start; padding: 12px 14px; }
.control--cert { align-items: flex-start; padding: 14px; }
.control:hover { border-color: var(--ora-blue); }
.control:has(input:checked) { border-color: var(--ora-blue); }

/* The input *is* the glyph: real control, real focus ring, real keyboard
   behaviour, real screen-reader semantics — no ARIA needed. */
.control input {
  appearance: none; -webkit-appearance: none; margin: 0; flex: none;
  width: 20px; height: 20px; border: 2px solid var(--ora-blue);
  border-radius: 999px; background: var(--ora-white); cursor: pointer;
  display: flex; align-items: center; justify-content: center;
}
.control input[type="radio"]:checked::after {
  content: ""; width: 10px; height: 10px; border-radius: 999px; background: var(--ora-orange);
}
.control input[type="checkbox"] { width: 22px; height: 22px; border-radius: 6px; }
.control input[type="checkbox"]:checked::after {
  content: "\\2713"; color: var(--ora-orange); font-size: 15px; font-weight: 700; line-height: 1;
}
.control--top input, .control--cert input { margin-top: 2px; }

.control-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.control-title { font-size: 16px; font-weight: 700; color: var(--fg-1); }
.control-caption { font-size: 14px; color: var(--fg-3); }
.control-caption--sm { font-size: 13px; }
.control-plain { font-size: 16px; color: var(--fg-1); }
.control-cert-text { font-size: 15px; line-height: 1.5; color: var(--fg-1); }

/* ---------- Revenue rows ---------- */
.rev-list { display: flex; flex-direction: column; gap: 8px; }
.rev-row {
  display: grid; grid-template-columns: 68px minmax(0, 1fr) 170px; gap: 12px;
  align-items: center; padding: 6px 0; border-bottom: 1px solid var(--neutral-100);
}
.rev-code { font-size: 13px; font-weight: 700; color: var(--ora-blue); letter-spacing: 0.02em; }
.rev-label { font-size: 15px; color: var(--fg-2); line-height: 1.35; }
.money { display: flex; align-items: center; gap: 6px; }
.money-sign { font-size: 16px; color: var(--fg-3); }
.money input { text-align: right; }
.rev-total {
  display: flex; justify-content: space-between; align-items: baseline;
  gap: 12px; padding: 14px 0 0;
}
.rev-total-label { font-size: 16px; font-weight: 700; color: var(--fg-1); }
.rev-total-value { font-size: 24px; font-weight: 700; color: var(--ora-blue); }

/* ---------- Notes and summaries ---------- */
.note {
  margin: 4px 0 0; padding: 12px 14px; background: var(--ora-blue-soft);
  border-radius: 6px; font-size: 15px; line-height: 1.5; color: var(--fg-2);
}
.summary { display: flex; flex-direction: column; gap: 8px; }
.summary-row {
  display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 16px;
  padding: 8px 0; border-bottom: 1px solid var(--neutral-100);
}
.summary-row dt { font-size: 14px; font-weight: 700; color: var(--fg-3); }
.summary-row dd { margin: 0; font-size: 16px; color: var(--fg-1); overflow-wrap: break-word; }

/* ---------- Dues breakdown ---------- */
.breakdown {
  background: var(--ora-off-white); border: 1px solid var(--border-1);
  border-radius: 10px; padding: 20px;
  display: flex; flex-direction: column; gap: 10px;
}
.bd-row { display: flex; justify-content: space-between; gap: 16px; align-items: baseline; }
.bd-label { font-size: 15px; color: var(--fg-2); line-height: 1.4; }
.bd-amount { font-size: 15px; font-weight: 700; color: var(--fg-1); white-space: nowrap; }
.bd-divider { height: 1px; background: var(--border-1); margin: 6px 0; }
.bd-total-label { font-size: 18px; font-weight: 700; color: var(--fg-1); }
.bd-total-amount { font-size: 28px; font-weight: 700; color: var(--ora-blue); }
.bd-early { font-size: 15px; font-weight: 700; color: var(--ora-moss); white-space: nowrap; }

/* ---------- Error ---------- */
.error {
  padding: 12px 14px; border-radius: 6px; background: var(--danger-bg);
  border: 1px solid var(--danger); font-size: 15px; color: var(--danger);
}
.error:empty { display: none; }

/* ---------- Footer nav ---------- */
.nav {
  display: flex; justify-content: space-between; align-items: center; gap: 12px;
  margin-top: 28px; padding-top: 20px; border-top: 1px solid var(--neutral-100);
}
.step-count { font-size: 14px; color: var(--fg-3); }
.btn {
  display: inline-flex; align-items: center; justify-content: center;
  min-height: 44px; border-radius: 999px; font-family: inherit;
  font-size: 16px; font-weight: 700; cursor: pointer; text-decoration: none;
  border: 1px solid transparent; background: none;
}
.btn--primary {
  padding: 0 24px; background: var(--ora-blue); color: var(--ora-white);
  box-shadow: var(--shadow-btn);
}
.btn--primary:hover { background: var(--ora-blue-deep); }
.btn--finish {
  padding: 0 24px; background: var(--ora-orange); color: var(--fg-1);
  box-shadow: var(--shadow-btn);
}
.btn--finish:hover { background: var(--ora-orange-deep); }
.btn--outline {
  padding: 0 20px; border-color: var(--ora-blue);
  background: var(--ora-white); color: var(--ora-blue);
}
.btn--outline:hover { background: var(--ora-blue-soft); }
.btn--neutral {
  padding: 0 20px; border-color: var(--border-2);
  background: var(--ora-white); color: var(--fg-2);
}
.btn--ghost { padding: 0 20px; color: var(--fg-3); }
.btn--ghost:hover { color: var(--fg-1); }

/* ---------- Running-total sidebar ---------- */
.sidebar { position: sticky; top: 16px; display: flex; flex-direction: column; gap: 16px; }
.total-panel {
  background: var(--ora-blue); border-radius: 10px; padding: 20px;
  color: var(--ora-white); display: flex; flex-direction: column; gap: 4px;
}
.total-panel .eyebrow { color: var(--ora-white); opacity: 0.85; }
.total-amount { font-size: 34px; font-weight: 700; line-height: 1.1; }
.total-tier { font-size: 14px; line-height: 1.45; opacity: 0.9; }
.total-divider { height: 1px; background: rgba(255, 255, 255, 0.25); margin: 10px 0; }
.total-row {
  display: flex; justify-content: space-between; align-items: baseline;
  gap: 8px; font-size: 14px; margin-top: 4px;
}
.total-row:first-of-type { margin-top: 0; }
.total-row span:first-child { opacity: 0.9; }
.total-row span:last-child { font-weight: 700; }
.help {
  background: var(--ora-white); border: 1px solid var(--border-1); border-radius: 10px;
  padding: 16px; font-size: 14px; line-height: 1.5; color: var(--fg-2);
}
.help strong { display: block; margin-bottom: 4px; color: var(--fg-1); }
a { color: var(--ora-blue); }
a:hover { color: var(--ora-blue-deep); }

/* Compact running total, mobile only. */
.total-bar { display: none; }

/* ---------- Completed sheet ---------- */
.done { margin-top: 28px; display: flex; flex-direction: column; gap: 24px; }
.action-panel {
  background: var(--ora-orange-soft); border: 1px solid var(--ora-orange-deep);
  border-radius: 10px; padding: 24px; display: flex; flex-direction: column; gap: 8px;
}
.action-panel h3 { margin: 0; font-size: 20px; font-weight: 700; color: var(--fg-1); }
.action-panel p { margin: 0; font-size: 16px; line-height: 1.55; color: var(--fg-2); }
.action-buttons { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 8px; }
.receipt {
  background: var(--ora-white); border: 1px solid var(--border-1); border-radius: 10px;
  padding: 28px; display: flex; flex-direction: column; gap: 24px;
}
.receipt-head { display: flex; flex-direction: column; gap: 4px; }
.receipt-agency { font-size: 22px; font-weight: 700; color: var(--ora-blue); }
.receipt-meta { font-size: 15px; color: var(--fg-3); }
.receipt-block { display: flex; flex-direction: column; gap: 6px; }
.receipt-block .summary-row { padding: 7px 0; }
.rev-report {
  display: grid; grid-template-columns: 68px minmax(0, 1fr) 140px; gap: 12px;
  padding: 6px 0; border-bottom: 1px solid var(--neutral-100);
}
.rev-report-amount { font-size: 15px; color: var(--fg-1); text-align: right; font-weight: 700; }
.rev-report-total { display: flex; justify-content: space-between; padding-top: 10px; }
.rev-report-total span:last-child { font-size: 18px; font-weight: 700; color: var(--ora-blue); }
.installment {
  display: flex; justify-content: space-between; gap: 16px;
  padding: 6px 0; border-bottom: 1px solid var(--neutral-100);
}
.installment span:first-child { font-size: 15px; color: var(--fg-2); }
.installment span:last-child { font-size: 15px; font-weight: 700; color: var(--fg-1); }
.fine-print { margin: 0; font-size: 13px; line-height: 1.55; color: var(--fg-3); }

/* ============================================================================
   Responsive — the prototype was desktop-only. Below 900px the sidebar moves
   above the card and a compact running total sticks to the bottom of the
   viewport, so the figure stays visible while a member types revenue.
   ========================================================================== */
@media (max-width: 900px) {
  .body { grid-template-columns: minmax(0, 1fr); }
  /* Card first, so a member starts filling it in straight away; the compact
     bar keeps the live figure in view; the full panel reads at the end. */
  .card { order: 0; }
  .total-bar { order: 1; }
  .sidebar { position: static; order: 2; }
  .total-bar {
    display: flex; justify-content: space-between; align-items: center; gap: 12px;
    position: sticky; bottom: 0; z-index: 20;
    margin: 0 -16px; padding: 12px 16px;
    background: var(--ora-blue); color: var(--ora-white);
    box-shadow: 0 -2px 8px rgba(31, 63, 110, 0.18);
  }
  .total-bar-label { font-size: 13px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; opacity: 0.85; }
  .total-bar-tier { font-size: 13px; opacity: 0.9; }
  .total-bar-amount { font-size: 22px; font-weight: 700; white-space: nowrap; }
  .card { padding: 20px 16px; }
  .receipt { padding: 20px 16px; }
}

@media (max-width: 620px) {
  .grid2, .group-items--2col { grid-template-columns: minmax(0, 1fr); }
  .span2 { grid-column: auto; }
  /* Revenue rows stack: code and label on one line, amount beneath. */
  .rev-row { grid-template-columns: auto minmax(0, 1fr); row-gap: 6px; padding: 10px 0; }
  .rev-row .money { grid-column: 1 / -1; }
  .summary-row, .rev-report { grid-template-columns: minmax(0, 1fr); gap: 2px; }
  .rev-report-amount { text-align: left; }
  .rev-total { flex-wrap: wrap; }
  .nav { flex-wrap: wrap; }
  .nav .btn { flex: 1 1 auto; }
  .title { font-size: 20px; }
  .logo { width: 48px; height: 48px; }
}

/* ---------- Print ---------- */
@media print {
  :host { background: #fff; }
  .noprint { display: none !important; }
  .wrap { padding: 0; max-width: none; }
  .receipt { border: 0; padding: 0; }
  .total-bar { display: none !important; }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
`;
