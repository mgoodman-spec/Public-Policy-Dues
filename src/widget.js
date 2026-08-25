/* ============================================================================
   ORA dues calculation widget.

   A six-step wizard with a live running total, followed by a completed sheet
   the member emails to ORA and keeps for their records.

   Renders into a shadow root, so it can be dropped into any page on
   oregonresource.org without the host theme's CSS reaching in or the widget's
   CSS leaking out. No dependencies, no build step required.

   Usage:
     <ora-dues-widget></ora-dues-widget>                 // self-mounting
     ORADuesWidget.mount(el, { fiscalYearStartYear: 2027 })
   ========================================================================== */

import { CSS } from './styles.js';
import { resolveConfig } from './config.js';
import {
  calculate, breakdown, tierLabel, money, digits, rowsFor,
  CADRES, ORG_TYPES, SCHEDULES, METHODS
} from './dues.js';

/* ---------------------------------------------------------------------------
   Tiny DOM helper. `h('div', { class: 'x', onclick: fn }, child, 'text')`
   --------------------------------------------------------------------------- */
function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'text') el.textContent = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child != null && child !== false) el.append(child);
  }
  return el;
}

const STEP_LABELS = ['Organization', 'Contact', 'Revenue', 'Counts', 'Payment', 'Review'];

/* Every free-text field, with the metadata each one's input needs. */
const FIELDS = {
  agencyName: { label: 'Agency name', placeholder: "Your organization's legal name", autocomplete: 'organization' },
  address: { label: 'Street address', autocomplete: 'street-address' },
  city: { label: 'City', autocomplete: 'address-level2' },
  state: { label: 'State', autocomplete: 'address-level1' },
  zip: { label: 'ZIP', autocomplete: 'postal-code' },
  contactName: { label: 'Full name', autocomplete: 'name' },
  contactTitle: { label: 'Title', autocomplete: 'organization-title' },
  contactEmail: { label: 'Email', placeholder: 'name@agency.org', type: 'email', autocomplete: 'email' },
  contactPhone: { label: 'Phone', placeholder: '(555) 555-5555', type: 'tel', autocomplete: 'tel' },
  billingEmail: { label: 'Billing or accounts payable email', optional: true, placeholder: 'ap@agency.org', type: 'email' },
  employees: { label: 'Total employees', placeholder: '0', numeric: true },
  dsps: { label: 'Direct Support Professionals (DSPs)', placeholder: '0', numeric: true },
  peopleSupported: { label: 'People supported', placeholder: '0', numeric: true },
  sites: { label: 'Sites or locations', placeholder: '0', numeric: true },
  counties: { label: 'Counties you serve', optional: true, placeholder: 'Multnomah, Washington, Clackamas' },
  notes: { label: 'Notes for the ORA team', optional: true, textarea: true, placeholder: "Anything we should know about this year's numbers?" }
};

const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Carlito:ital,wght@0,400;0,700;1,400&display=swap';

/** Load Carlito once per page, not once per widget. */
function ensureFonts() {
  if (document.querySelector('link[data-ora-dues-font]')) return;
  document.head.append(
    h('link', { rel: 'preconnect', href: 'https://fonts.googleapis.com', 'data-ora-dues-font': 'preconnect' }),
    h('link', { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: true, 'data-ora-dues-font': 'preconnect' }),
    h('link', { rel: 'stylesheet', href: FONT_HREF, 'data-ora-dues-font': 'css' })
  );
}

/* ===========================================================================
   The widget
   =========================================================================== */
export class DuesWidget {
  constructor(host, overrides = {}) {
    this.host = host;
    this.cfg = resolveConfig(overrides);
    this.uid = 'ora' + Math.random().toString(36).slice(2, 8);

    this.state = {
      step: 1,
      submitted: false,
      submittedAt: '',
      sending: false,
      delivered: null,          // null = mailto path, true/false = endpoint result
      deliveryError: '',
      certified: false,
      error: '',
      copyLabel: 'Copy as text',
      orgType: ORG_TYPES[0],
      schedule: SCHEDULES[0],
      method: METHODS[0],
      cadres: { leadership: false, hr: false, nurse: false },
      rev: {},
      honeypot: '',
      f: Object.fromEntries(Object.keys(FIELDS).map(k => [k, '']))
    };

    /* Nodes whose content is derived from state, refreshed on every keystroke
       without touching the inputs — so the caret never jumps. */
    this.live = [];

    this.root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    this.root.replaceChildren(h('style', { text: CSS }));
    this.mountPoint = h('div', { class: 'wrap' });
    this.root.append(this.mountPoint);

    if (this.cfg.loadFonts) ensureFonts();
    this.render();
  }

  /* ---------------------------------------------------------------- state -- */

  set(key, value) {
    this.state.f[key] = value;
    this.state.error = '';
    this.showError();
    this.refresh();
  }

  calc() {
    return calculate({
      orgType: this.state.orgType,
      rev: this.state.rev,
      cadres: this.state.cadres
    });
  }

  /** Register a node whose text is derived from the calculation. */
  bind(node, fn) {
    this.live.push({ node, fn });
    return node;
  }

  /** Register a node whose children are rebuilt from the calculation. Only for
      regions with no form controls in them. */
  bindBlock(node, fn) {
    this.live.push({ node, fn, block: true });
    return node;
  }

  refresh() {
    const c = this.calc();
    this.live = this.live.filter(b => b.node.isConnected);
    for (const b of this.live) {
      if (b.block) b.node.replaceChildren(...[].concat(b.fn(c)).filter(Boolean));
      else b.node.textContent = b.fn(c);
    }
    this.announce(c);
  }

  /** Announce the running total on a debounce — a polite live region updated on
      every keystroke would talk over the member as they type. */
  announce(c) {
    if (!this.liveRegion) return;
    clearTimeout(this._announceTimer);
    this._announceTimer = setTimeout(() => {
      this.liveRegion.textContent =
        `Total dues ${money(c.totalDues)}. ${tierLabel(c)}. Reported revenue ${money(c.total)}.`;
    }, 700);
  }

  /* ----------------------------------------------------------- navigation -- */

  validate() {
    const { f, step } = this.state;
    if (step === 1 && !f.agencyName.trim()) return ['Please enter your agency name.', 'agencyName'];
    if (step === 2 && !f.contactName.trim()) return ['Please enter a contact name.', 'contactName'];
    if (step === 2 && !/.+@.+\..+/.test(f.contactEmail)) {
      return ['Please enter a valid contact email so we can send your copy.', 'contactEmail'];
    }
    return ['', ''];
  }

  next() {
    const [error, field] = this.validate();
    if (error) return this.fail(error, field);
    this.state.step = Math.min(6, this.state.step + 1);
    this.state.error = '';
    this.render();
  }

  back() {
    this.state.step = Math.max(1, this.state.step - 1);
    this.state.error = '';
    this.render();
  }

  /** Show a blocking error and put the member's cursor on the field at fault. */
  fail(message, fieldKey) {
    this.state.error = message;
    this.showError();
    const target = fieldKey && this.root.getElementById(this.fieldId(fieldKey));
    if (target) {
      target.setAttribute('aria-invalid', 'true');
      target.focus();
    }
  }

  showError() {
    if (!this.errorNode) return;
    this.errorNode.textContent = this.state.error;
  }

  fieldId(key) { return `${this.uid}-${key}`; }

  async submit() {
    if (!this.state.certified) return this.fail('Please check the certification box before submitting.', 'certify');

    this.state.submittedAt = new Date().toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' });
    this.state.error = '';

    if (this.cfg.submitEndpoint) {
      this.state.sending = true;
      this.render();
      try {
        const response = await fetch(this.cfg.submitEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.payload())
        });
        if (!response.ok) throw new Error(`Server responded ${response.status}`);
        this.state.delivered = true;
      } catch (err) {
        this.state.delivered = false;
        this.state.deliveryError = err && err.message ? err.message : 'The request failed.';
      }
      this.state.sending = false;
    }

    this.state.submitted = true;
    this.render();
    this.host.scrollIntoView({ block: 'start' });
  }

  restart() {
    Object.assign(this.state, {
      step: 1, submitted: false, submittedAt: '', sending: false,
      delivered: null, deliveryError: '', certified: false, error: '',
      rev: {}, honeypot: '',
      orgType: ORG_TYPES[0], schedule: SCHEDULES[0], method: METHODS[0],
      cadres: { leadership: false, hr: false, nurse: false },
      f: Object.fromEntries(Object.keys(FIELDS).map(k => [k, '']))
    });
    this.render();
    this.host.scrollIntoView({ block: 'start' });
  }

  /* --------------------------------------------------------------- export -- */

  summaryRows(c) {
    const f = this.state.f;
    const dash = v => (v && String(v).trim()) ? String(v) : '—';
    const join = (parts, sep) => parts.filter(p => p && String(p).trim()).join(sep);
    const chosen = CADRES.filter(cadre => this.state.cadres[cadre.key]).map(cadre => cadre.short);
    return [
      ['Agency', dash(f.agencyName)],
      ['Membership type', this.state.orgType],
      ['Address', dash(join([f.address, join([f.city, f.state], ', '), f.zip], ' · '))],
      ['Contact', dash(join([f.contactName, f.contactTitle], ', '))],
      ['Email', dash(f.contactEmail)],
      ['Phone', dash(f.contactPhone)],
      ['Billing email', dash(f.billingEmail)],
      ['Total reported revenue', money(c.total)],
      ['Employees / DSPs', dash(join([f.employees, f.dsps], ' / '))],
      ['People supported', dash(f.peopleSupported)],
      ['Sites', dash(f.sites)],
      ['Counties served', dash(f.counties)],
      ['Cadres', chosen.length ? chosen.join(', ') : 'None'],
      ['Payment schedule', this.state.schedule],
      ['Payment method', this.state.method],
      ['Notes', dash(f.notes)]
    ];
  }

  /** Rows the member actually reported an amount on. */
  reportedRows() {
    return rowsFor(this.state.orgType)
      .filter(row => digits(this.state.rev[row.code]) > 0)
      .map(row => ({ ...row, amount: digits(this.state.rev[row.code]) }));
  }

  plainText(c) {
    const cfg = this.cfg;
    const lines = [`${cfg.fiscalYear} ORA dues calculation sheet`, ''];
    this.summaryRows(c).forEach(([k, v]) => lines.push(`${k}: ${v}`));
    lines.push('', 'REVENUE BY SERVICE ELEMENT');
    this.reportedRows().forEach(row => lines.push(`${row.code} ${row.label}: ${money(row.amount)}`));
    lines.push(`Total all funding sources: ${money(c.total)}`);
    lines.push('', 'DUES BREAKDOWN');
    breakdown(c).forEach(line => lines.push(`${line.label}: ${line.amount}`));
    lines.push(`TOTAL DUES TO PAY: ${money(c.totalDues)}`);
    lines.push(`If paid in full by ${cfg.discountDeadline} (2% discount): ${money(c.early)}`);
    lines.push(`Quarterly installments: 4 × ${money(c.quarterly)}`);
    lines.push(`Monthly installments: 12 × ${money(c.monthly)}`);
    lines.push('', 'ORA staff will review this sheet and send an invoice by email.');
    return lines.join('\n');
  }

  /** The whole sheet as JSON, for a server transport. */
  payload() {
    const c = this.calc();
    return {
      fiscalYear: this.cfg.fiscalYear,
      submittedAt: this.state.submittedAt,
      organization: { ...this.state.f, orgType: this.state.orgType },
      revenue: Object.fromEntries(this.reportedRows().map(r => [r.code, r.amount])),
      totalRevenue: c.total,
      cadres: CADRES.filter(cadre => this.state.cadres[cadre.key]).map(cadre => cadre.key),
      schedule: this.state.schedule,
      method: this.state.method,
      dues: {
        base: c.base, tier1: c.t1, tier2: c.t2, tier3: c.t3,
        capAdjustments: c.capTotal, gross: c.gross,
        cadreTotal: c.cadreTotal, totalDues: c.totalDues,
        earlyPay: c.early, quarterly: c.quarterly, monthly: c.monthly
      },
      certified: this.state.certified,
      plainText: this.plainText(c),
      honeypot: this.state.honeypot        // non-empty means a bot filled it in
    };
  }

  mailtoHref(c) {
    const to = this.cfg.recipientList.join(',');
    const subject = `${this.cfg.fiscalYear} ORA dues sheet — ${this.state.f.agencyName || 'member submission'}`;
    const cc = this.state.f.contactEmail ? `&cc=${encodeURIComponent(this.state.f.contactEmail)}` : '';
    return `mailto:${to}?subject=${encodeURIComponent(subject)}${cc}&body=${encodeURIComponent(this.plainText(c))}`;
  }

  /* ---------------------------------------------------------------- print -- */

  /**
   * Print just the receipt. The widget is embedded in a themed page, so hide
   * everything around it for the duration of the print, then put it all back.
   */
  print() {
    const restore = [];
    if (this.cfg.isolatePrint) {
      let node = this.host;
      while (node && node.parentElement && node !== document.documentElement) {
        for (const sibling of node.parentElement.children) {
          if (sibling === node) continue;
          restore.push([sibling, sibling.style.display]);
          sibling.style.display = 'none';
        }
        node = node.parentElement;
      }
    }
    const undo = () => {
      while (restore.length) {
        const [el, display] = restore.pop();
        el.style.display = display;
      }
      window.removeEventListener('afterprint', undo);
    };
    window.addEventListener('afterprint', undo);
    setTimeout(undo, 60000);   // fallback if afterprint never fires
    window.print();
  }

  async copy() {
    const text = this.plainText(this.calc());
    try {
      await navigator.clipboard.writeText(text);
      this.state.copyLabel = 'Copied';
    } catch {
      /* Clipboard API refused (insecure context, or permission denied). */
      const area = h('textarea', {
        text, readonly: true, 'aria-hidden': 'true',
        style: 'position:fixed;top:0;left:-9999px;opacity:0'
      });
      document.body.append(area);
      area.select();
      let copied = false;
      try { copied = document.execCommand('copy'); } catch { copied = false; }
      area.remove();
      this.state.copyLabel = copied ? 'Copied' : "Couldn't copy — use print instead";
    }
    if (this.copyButton) this.copyButton.textContent = this.state.copyLabel;
    setTimeout(() => {
      this.state.copyLabel = 'Copy as text';
      if (this.copyButton) this.copyButton.textContent = this.state.copyLabel;
    }, 1800);
  }

  /* =================================================================== UI == */

  render() {
    this.live = [];
    this.errorNode = null;
    this.copyButton = null;
    this.liveRegion = h('div', { class: 'sr', 'aria-live': 'polite', 'aria-atomic': 'true' });

    this.mountPoint.replaceChildren(
      this.renderHeader(),
      ...(this.state.submitted ? [this.renderDone()] : [this.renderForm()]),
      this.liveRegion
    );
    this.refresh();

    /* Move focus to the new step's heading so a keyboard or screen-reader user
       lands where the content changed, not back at the top of the page. */
    if (this._navigated) {
      const heading = this.root.querySelector('.step-head h3');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
    }
    this._navigated = true;
  }

  renderHeader() {
    return h('div', { class: 'header' },
      this.cfg.logoSrc && h('img', {
        class: 'logo', src: this.cfg.logoSrc, alt: 'Oregon Resource Association'
      }),
      h('div', { class: 'header-text' },
        h('div', { class: 'eyebrow', text: 'Oregon Resource Association' }),
        h('h2', { class: 'title', text: `${this.cfg.fiscalYear} dues calculation sheet` })
      )
    );
  }

  renderForm() {
    const step = this.state.step;
    this.errorNode = h('div', { class: 'error', role: 'alert', text: this.state.error });
    const card = h('div', { class: 'card' }, this.renderStep(), this.errorNode, this.renderNav());
    return h('div', { class: 'noprint' },
      h('nav', { 'aria-label': 'Progress' },
        h('ol', { class: 'rail' }, STEP_LABELS.map((label, i) => h('li', {
          class: 'rail-item',
          'data-done': i + 1 <= step ? '' : null,
          'aria-current': i + 1 === step ? 'step' : null
        },
          h('div', { class: 'rail-bar' }),
          h('div', { class: 'rail-label' },
            h('span', { class: 'sr', text: `Step ${i + 1}: ` }),
            label,
            i + 1 === step ? h('span', { class: 'sr', text: ' (current step)' }) : null
          )
        )))
      ),
      h('div', { class: 'body' }, card, this.renderSidebar(), this.renderTotalBar())
    );
  }

  renderStep() {
    switch (this.state.step) {
      case 1: return this.step1();
      case 2: return this.step2();
      case 3: return this.step3();
      case 4: return this.step4();
      case 5: return this.step5();
      default: return this.step6();
    }
  }

  /* --------------------------------------------------------- step pieces -- */

  head(title, lede) {
    /* h3 beneath the widget's own h2 title, so the wizard nests correctly
       under whatever heading structure the host page already has. */
    return h('div', { class: 'step-head' },
      h('h3', { text: title }),
      h('p', { class: 'lede', text: lede })
    );
  }

  /** A labelled text input bound to state.f. */
  field(key, extra = {}) {
    const meta = FIELDS[key];
    const id = this.fieldId(key);
    const tag = meta.textarea ? 'textarea' : 'input';
    const control = h(tag, {
      id,
      type: meta.textarea ? null : (meta.type || 'text'),
      rows: meta.textarea ? 3 : null,
      inputmode: meta.numeric ? 'numeric' : null,
      placeholder: meta.placeholder || null,
      autocomplete: meta.autocomplete || null,
      value: meta.textarea ? null : this.state.f[key],
      oninput: e => {
        e.target.removeAttribute('aria-invalid');
        this.set(key, e.target.value);
      }
    });
    if (meta.textarea) control.value = this.state.f[key];
    return h('div', { class: 'field' + (extra.span2 ? ' span2' : '') },
      h('label', { class: 'field-label', for: id },
        meta.label,
        meta.optional ? h('span', { class: 'opt', text: ' — optional' }) : null
      ),
      control
    );
  }

  /** A group of real radios or checkboxes. */
  group(legend, items, opts = {}) {
    return h('fieldset', { class: 'group' },
      h('legend', { class: opts.eyebrow ? 'eyebrow' : 'field-label', text: legend }),
      h('div', { class: 'group-items' + (opts.twoCol ? ' group-items--2col' : '') }, items)
    );
  }

  control(opts) {
    const { type, name, checked, onchange, title, caption, plain, klass } = opts;
    return h('label', { class: 'control' + (klass ? ' ' + klass : '') },
      h('input', {
        type, name: `${this.uid}-${name}`, checked: checked ? true : null,
        onchange: e => onchange(e.target.checked)
      }),
      plain
        ? h('span', { class: 'control-plain', text: plain })
        : h('span', { class: 'control-text' },
          h('span', { class: 'control-title', text: title }),
          caption
        )
    );
  }

  /* ------------------------------------------------------------- step 1 --- */
  step1() {
    return h('div', { class: 'step' },
      this.head('Organization info',
        'Tell us who this sheet is for. We use your membership type to pick the right dues formula.'),
      this.field('agencyName'),
      this.group('Membership type', [
        this.control({
          type: 'radio', name: 'orgtype', klass: 'control--tall',
          checked: this.state.orgType === 'Non-profit',
          onchange: () => { this.state.orgType = 'Non-profit'; this.refresh(); },
          title: 'Non-profit',
          caption: h('span', { class: 'control-caption control-caption--sm', text: '$750 minimum' })
        }),
        this.control({
          type: 'radio', name: 'orgtype', klass: 'control--tall',
          checked: this.state.orgType === 'For-profit',
          onchange: () => { this.state.orgType = 'For-profit'; this.refresh(); },
          title: 'For-profit',
          caption: h('span', { class: 'control-caption control-caption--sm', text: '$1,500 minimum, pays 75%' })
        })
      ], { twoCol: true }),
      h('div', { class: 'grid2' },
        this.field('address', { span2: true }),
        this.field('city'),
        h('div', { class: 'grid2' }, this.field('state'), this.field('zip'))
      )
    );
  }

  /* ------------------------------------------------------------- step 2 --- */
  step2() {
    return h('div', { class: 'step' },
      this.head('Contact person',
        "Who should we reach out to about this sheet? We'll send the completed copy here too."),
      h('div', { class: 'grid2' },
        this.field('contactName'), this.field('contactTitle'),
        this.field('contactEmail'), this.field('contactPhone'),
        this.field('billingEmail', { span2: true })
      )
    );
  }

  /* ------------------------------------------------------------- step 3 --- */
  step3() {
    const rows = rowsFor(this.state.orgType).map(row => {
      const id = `${this.uid}-rev-${row.code.replace(/\s+/g, '')}`;
      return h('div', { class: 'rev-row' },
        h('span', { class: 'rev-code', 'aria-hidden': 'true', text: row.code }),
        h('label', { class: 'rev-label', for: id },
          h('span', { class: 'sr', text: `${row.code} ` }), row.label
        ),
        h('div', { class: 'money' },
          h('span', { class: 'money-sign', 'aria-hidden': 'true', text: '$' }),
          h('input', {
            id, type: 'text', inputmode: 'numeric', placeholder: '0',
            value: this.state.rev[row.code] || '',
            oninput: e => { this.state.rev[row.code] = e.target.value; this.refresh(); }
          })
        )
      );
    });

    return h('div', { class: 'step' },
      this.head('Revenue by service element',
        `Enter the total annual revenue your organization received from state contracts during the ${this.cfg.revenueYear} fiscal year. Leave a line blank if it doesn't apply.`),
      h('div', { class: 'rev-list' },
        rows,
        h('div', { class: 'rev-total' },
          h('span', { class: 'rev-total-label', text: 'Total all funding sources' }),
          this.bind(h('span', { class: 'rev-total-value' }), c => money(c.total))
        )
      )
    );
  }

  /* ------------------------------------------------------------- step 4 --- */
  step4() {
    return h('div', { class: 'step' },
      this.head('Employee and client counts',
        "These don't change your dues. They help us plan trainings, cadres, and advocacy."),
      h('div', { class: 'grid2' },
        this.field('employees'), this.field('dsps'),
        this.field('peopleSupported'), this.field('sites'),
        this.field('counties', { span2: true })
      )
    );
  }

  /* ------------------------------------------------------------- step 5 --- */
  step5() {
    const scheduleCaption = fn => this.bind(h('span', { class: 'control-caption' }), fn);

    return h('div', { class: 'step step--wide' },
      this.head('Cadres and payment', "Add any cadre memberships, then tell us how you'd like to pay."),

      this.group('Cadre memberships — $300 each', CADRES.map(cadre => this.control({
        type: 'checkbox', name: `cadre-${cadre.key}`,
        checked: this.state.cadres[cadre.key],
        onchange: on => { this.state.cadres[cadre.key] = on; this.refresh(); },
        plain: cadre.label
      })), { eyebrow: true }),

      this.group('Payment schedule', [
        this.control({
          type: 'radio', name: 'schedule', klass: 'control--top',
          checked: this.state.schedule === 'Pay in full',
          onchange: () => { this.state.schedule = 'Pay in full'; this.refresh(); },
          title: 'Pay in full',
          caption: scheduleCaption(c => `Pay by ${this.cfg.discountDeadline} to claim the 2% discount — ${money(c.early)}`)
        }),
        this.control({
          type: 'radio', name: 'schedule', klass: 'control--top',
          checked: this.state.schedule === 'Pay quarterly',
          onchange: () => { this.state.schedule = 'Pay quarterly'; this.refresh(); },
          title: 'Pay quarterly',
          caption: scheduleCaption(c => `Four installments of ${money(c.quarterly)} — August, November, February, and May`)
        }),
        this.control({
          type: 'radio', name: 'schedule', klass: 'control--top',
          checked: this.state.schedule === 'Pay monthly',
          onchange: () => { this.state.schedule = 'Pay monthly'; this.refresh(); },
          title: 'Pay monthly',
          caption: scheduleCaption(c => `Twelve installments of ${money(c.monthly)} — beginning ${this.cfg.monthlyDates[0]}`)
        })
      ], { eyebrow: true }),

      h('div', { class: 'group' },
        this.group('Payment method', METHODS.map(method => this.control({
          type: 'radio', name: 'method', klass: 'control--short',
          checked: this.state.method === method,
          onchange: () => { this.state.method = method; this.refresh(); },
          plain: method
        })), { eyebrow: true, twoCol: true }),
        h('p', {
          class: 'note',
          text: 'An ORA staff member will review your completed sheet and email you an invoice — no payment is due today.'
        })
      ),

      this.field('notes')
    );
  }

  /* ------------------------------------------------------------- step 6 --- */
  step6() {
    const certId = this.fieldId('certify');

    return h('div', { class: 'step step--wide' },
      this.head('Review and submit',
        "Check everything over. On the next screen you'll email your finished sheet to the ORA team and keep a copy for your records."),
      this.bindBlock(h('dl', { class: 'summary' }), c => this.summaryRows(c).map(([k, v]) =>
        h('div', { class: 'summary-row' }, h('dt', { text: k }), h('dd', { text: v }))
      )),
      this.renderBreakdown(),
      h('label', { class: 'control control--cert', for: certId },
        h('input', {
          id: certId, type: 'checkbox', checked: this.state.certified ? true : null,
          onchange: e => {
            this.state.certified = e.target.checked;
            this.state.error = '';
            e.target.removeAttribute('aria-invalid');
            this.showError();
          }
        }),
        h('span', {
          class: 'control-cert-text',
          text: "I certify that these revenue figures are accurate to the best of my knowledge, and I'm authorized to submit them on behalf of my organization."
        })
      ),
      /* Honeypot: invisible to members, tempting to bots. The server drops any
         submission that arrives with it filled in. */
      this.cfg.submitEndpoint ? h('div', { class: 'sr', 'aria-hidden': 'true' },
        h('label', { for: this.fieldId('website'), text: 'Website' }),
        h('input', {
          id: this.fieldId('website'), type: 'text', tabindex: '-1', autocomplete: 'off',
          oninput: e => { this.state.honeypot = e.target.value; }
        })
      ) : null
    );
  }

  renderBreakdown(opts = {}) {
    return h('div', { class: 'breakdown' },
      h('span', { class: 'eyebrow', text: 'Dues breakdown' }),
      this.bindBlock(h('div', { class: 'bd-lines' }), c => breakdown(c).map(line =>
        h('div', { class: 'bd-row' },
          h('span', { class: 'bd-label', text: line.label }),
          h('span', { class: 'bd-amount', text: line.amount })
        )
      )),
      h('div', { class: 'bd-divider' }),
      h('div', { class: 'bd-row' },
        h('span', { class: 'bd-total-label', text: 'Total dues to pay' }),
        this.bind(h('span', { class: 'bd-total-amount' }), c => money(c.totalDues))
      ),
      opts.withEarly ? h('div', { class: 'bd-row' },
        h('span', { class: 'bd-label', text: `Paid in full by ${this.cfg.discountDeadline} — 2% discount` }),
        this.bind(h('span', { class: 'bd-early' }), c => money(c.early))
      ) : null
    );
  }

  renderNav() {
    const step = this.state.step;
    return h('div', { class: 'nav' },
      step > 1
        ? h('button', { type: 'button', class: 'btn btn--outline', onclick: () => this.back(), text: 'Back' })
        : h('span', { class: 'step-count', text: `Step ${step} of 6` }),
      step < 6
        ? h('button', { type: 'button', class: 'btn btn--primary', onclick: () => this.next(), text: 'Continue' })
        : h('button', {
          type: 'button', class: 'btn btn--finish',
          onclick: () => this.submit(),
          text: this.state.sending ? 'Sending…' : 'Finish and review',
          disabled: this.state.sending ? true : null
        })
    );
  }

  renderSidebar() {
    const row = (label, fn) => h('div', { class: 'total-row' },
      h('span', { text: label }),
      this.bind(h('span'), fn)
    );
    const c = this.cfg;
    return h('div', { class: 'sidebar' },
      h('div', { class: 'total-panel' },
        h('span', { class: 'eyebrow', text: 'Your dues so far' }),
        this.bind(h('span', { class: 'total-amount' }), x => money(x.totalDues)),
        this.bind(h('span', { class: 'total-tier' }), x => tierLabel(x)),
        h('div', { class: 'total-divider' }),
        row('Reported revenue', x => money(x.total)),
        row('If paid early', x => money(x.early)),
        row('Quarterly — 4 payments', x => money(x.quarterly)),
        row('Monthly — 12 payments', x => money(x.monthly))
      ),
      h('div', { class: 'help' },
        h('strong', { text: 'Questions?' }),
        'Contact ', c.contact.name, ' at ',
        h('a', { href: c.contact.phoneHref, text: c.contact.phone }), ' or ',
        h('a', { href: `mailto:${c.contact.email}`, text: c.contact.email }), '.'
      )
    );
  }

  /** Compact running total, pinned to the bottom of the viewport on mobile. */
  renderTotalBar() {
    return h('div', { class: 'total-bar', 'aria-hidden': 'true' },
      h('div', {},
        h('div', { class: 'total-bar-label', text: 'Your dues so far' }),
        this.bind(h('div', { class: 'total-bar-tier' }), c => tierLabel(c))
      ),
      this.bind(h('div', { class: 'total-bar-amount' }), c => money(c.totalDues))
    );
  }

  /* --------------------------------------------------------- completed --- */

  renderDone() {
    const c = this.calc();
    const cfg = this.cfg;
    const monthly = this.state.schedule === 'Pay monthly';
    const dates = monthly ? cfg.monthlyDates : cfg.quarterlyDates;
    const amount = monthly ? c.monthly : c.quarterly;

    return h('div', { class: 'done' },
      this.renderActionPanel(c),
      h('div', { class: 'receipt' },
        h('div', { class: 'receipt-head' },
          h('span', { class: 'receipt-agency', text: this.state.f.agencyName || 'Your agency' }),
          h('span', {
            class: 'receipt-meta',
            text: `${cfg.fiscalYear} dues calculation sheet · completed ${this.state.submittedAt}`
          })
        ),
        h('dl', { class: 'receipt-block' }, this.summaryRows(c).map(([k, v]) =>
          h('div', { class: 'summary-row' }, h('dt', { text: k }), h('dd', { text: v }))
        )),
        h('div', { class: 'receipt-block' },
          h('span', { class: 'eyebrow', text: 'Revenue by service element' }),
          this.reportedRows().map(row => h('div', { class: 'rev-report' },
            h('span', { class: 'rev-code', text: row.code }),
            h('span', { class: 'rev-label', text: row.label }),
            h('span', { class: 'rev-report-amount', text: money(row.amount) })
          )),
          h('div', { class: 'rev-report-total' },
            h('span', { class: 'rev-total-label', text: 'Total all funding sources' }),
            h('span', { text: money(c.total) })
          )
        ),
        this.renderBreakdown({ withEarly: true }),
        h('div', { class: 'receipt-block' },
          h('span', {
            class: 'eyebrow',
            text: monthly ? 'Monthly installment schedule' : 'Quarterly installment schedule'
          }),
          dates.map(date => h('div', { class: 'installment' },
            h('span', { text: `Amount due by ${date}` }),
            h('span', { text: money(amount) })
          ))
        ),
        h('p', {
          class: 'note',
          text: 'An ORA staff member will review this sheet and email your invoice. No payment is due until you receive it.'
        }),
        h('p', {
          class: 'fine-print',
          text: 'To maintain all benefits of ORA membership, members are expected to pay their dues in a timely fashion. If a member fails to pay or falls behind in monthly or quarterly installments, they may lose ORA membership benefits.'
        })
      )
    );
  }

  renderActionPanel(c) {
    const delivered = this.state.delivered === true;
    const failed = this.state.delivered === false;

    const printButton = h('button', {
      type: 'button', class: 'btn btn--outline', onclick: () => this.print(), text: 'Print or save as PDF'
    });
    this.copyButton = h('button', {
      type: 'button', class: 'btn btn--neutral', onclick: () => this.copy(), text: this.state.copyLabel
    });
    const restartButton = h('button', {
      type: 'button', class: 'btn btn--ghost', onclick: () => this.restart(), text: 'Start another sheet'
    });
    const mailButton = h('a', {
      class: 'btn btn--primary', href: this.mailtoHref(c), text: 'Email my sheet to ORA'
    });

    /* The copy is honest about what has and hasn't happened: with no server
       transport configured, nothing reaches ORA until the member sends the
       email themselves. */
    let heading, body, buttons;
    if (delivered) {
      heading = 'Thank you — we have your sheet.';
      body = `Your ${this.cfg.fiscalYear} dues sheet reached the ORA team, and a copy is on its way to `
        + `${this.state.f.contactEmail || 'you'}. It's shown below for your records. An ORA staff member will review it and email your invoice.`;
      buttons = [printButton, this.copyButton, restartButton];
    } else if (failed) {
      heading = "We couldn't send that automatically — one more step.";
      body = `Your sheet is complete and shown below, but it didn't reach us (${this.state.deliveryError}). `
        + `Tap email my sheet to ORA to send it from your own mail app instead — addressed to `
        + `${this.cfg.recipientList.join(', ')}, with a copy to you.`;
      buttons = [mailButton, printButton, this.copyButton, restartButton];
    } else {
      heading = 'One last step — send us your sheet.';
      body = `Your sheet is complete and shown below. Tap email my sheet to ORA to open a pre-filled `
        + `message addressed to ${this.cfg.recipientList.join(', ')}, with a copy to you — then hit send `
        + `in your mail app. We haven't received anything until you do.`;
      buttons = [mailButton, printButton, this.copyButton, restartButton];
    }

    return h('div', { class: 'action-panel noprint' },
      h('h3', { text: heading }),
      h('p', { text: body }),
      h('div', { class: 'action-buttons' }, buttons)
    );
  }
}

/* ===========================================================================
   Public API and custom element
   =========================================================================== */

const ATTR_MAP = {
  'fiscal-year-start-year': v => ({ fiscalYearStartYear: Number(v) }),
  'fiscal-year-start-month': v => ({ fiscalYearStartMonth: Number(v) }),
  'fiscal-year': v => ({ fiscalYear: v }),
  'recipients': v => ({ recipients: v.split(',').map(s => s.trim()).filter(Boolean) }),
  'submit-endpoint': v => ({ submitEndpoint: v }),
  'logo-src': v => ({ logoSrc: v }),
  'load-fonts': v => ({ loadFonts: v !== 'false' }),
  'isolate-print': v => ({ isolatePrint: v !== 'false' })
};

/** Mount the widget into any element. Returns the instance. */
export function mount(target, overrides = {}) {
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (!el) throw new Error('ORADuesWidget.mount: target element not found');
  return new DuesWidget(el, overrides);
}

export class ORADuesWidgetElement extends HTMLElement {
  connectedCallback() {
    if (this.widget) return;
    const overrides = {};
    for (const [attr, read] of Object.entries(ATTR_MAP)) {
      if (this.hasAttribute(attr)) Object.assign(overrides, read(this.getAttribute(attr)));
    }
    this.widget = new DuesWidget(this, overrides);
  }
}

if (typeof customElements !== 'undefined' && !customElements.get('ora-dues-widget')) {
  customElements.define('ora-dues-widget', ORADuesWidgetElement);
}
