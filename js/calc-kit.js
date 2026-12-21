/*!
 * calc-kit.js — shared calculator toolkit for Wellbiz Solutions and Herbal Impact.
 * Plain JavaScript, no dependencies. Works in the browser (window.CalcKit) and in Node (module.exports) for tests.
 *
 * Tanzania rates below were confirmed on 2026-11-30 and re-confirmed on 2026-12-01 from official sources:
 *   PAYE bands  — TRA, https://tra.go.tz/page/income-tax-for-individuals (same bands in PwC Tax Summaries, reviewed 09 Sep 2026)
 *   PAYE base   — TRA, https://tra.go.tz/page/Taxation-of-employment-income (retirement fund contributions "are reduced from the gross pay when calculating the PAYE")
 *   NSSF        — NSSF, https://www.nssf.go.tz/pages/rate-of-contributions (20% total; employee share not above 10%)
 *   SDL         — TRA, https://tra.go.tz/page/skills-development-levy-sdl (3.5%, employers with 10+ employees)
 *   WCF         — PwC Tax Summaries, https://taxsummaries.pwc.com/tanzania/individual/other-taxes (0.5%)
 *   VAT         — TRA, https://tra.go.tz/page/value-added-tax-vat (18% standard; registration at TZS 200m turnover in 12 months)
 * The Finance Act 2026 (effective 1 July 2026) did not change PAYE bands, NSSF, SDL, WCF or the 18% VAT rate.
 * Re-check every July after the Budget.
 */
(function (root, factory) {
  var kit = factory();
  if (typeof module === 'object' && module.exports) module.exports = kit;
  else root.CalcKit = kit;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LAST_CHECKED = '2026-12-01';

  var TZ = {
    lastChecked: LAST_CHECKED,
    taxYear: '2026/27',
    // Monthly PAYE, resident employee, Tanzania Mainland. Each band: income above `from` taxed at `rate`, plus `base`.
    payeBands: [
      { from: 0,       to: 270000,   rate: 0,    base: 0 },
      { from: 270000,  to: 520000,   rate: 0.08, base: 0 },
      { from: 520000,  to: 760000,   rate: 0.20, base: 20000 },
      { from: 760000,  to: 1000000,  rate: 0.25, base: 68000 },
      { from: 1000000, to: Infinity, rate: 0.30, base: 128000 }
    ],
    nssfTotal: 0.20,
    nssfEmployeeMax: 0.10,
    nssfEmployeeDefault: 0.10,
    sdl: 0.035,
    sdlMinEmployees: 10,
    wcf: 0.005,
    vat: 0.18,
    vatRegistrationThreshold: 200000000,
    sources: {
      paye: { name: 'TRA — Income tax for individuals', url: 'https://tra.go.tz/page/income-tax-for-individuals' },
      payeBase: { name: 'TRA — Pay As You Earn', url: 'https://tra.go.tz/page/Taxation-of-employment-income' },
      nssf: { name: 'NSSF — Rate of contributions', url: 'https://www.nssf.go.tz/pages/rate-of-contributions' },
      sdl: { name: 'TRA — Skills Development Levy', url: 'https://tra.go.tz/page/skills-development-levy-sdl' },
      wcf: { name: 'PwC Tax Summaries — Tanzania, other taxes', url: 'https://taxsummaries.pwc.com/tanzania/individual/other-taxes' },
      vat: { name: 'TRA — Value Added Tax (VAT)', url: 'https://tra.go.tz/page/value-added-tax-vat' }
    }
  };

  /* ---------- numbers ---------- */
  function toNumber(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    if (v === null || v === undefined) return NaN;
    var s = String(v).replace(/[\s,]/g, '').replace(/^(tsh|tzs)/i, '');
    if (s === '') return NaN;
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }
  function round(n, dp) {
    var f = Math.pow(10, dp || 0);
    return Math.round((n + (n >= 0 ? 1e-9 : -1e-9)) * f) / f;
  }
  function fmt(n, dp) {
    if (!isFinite(n)) return '—';
    dp = dp || 0;
    var neg = n < 0, x = round(Math.abs(n), dp).toFixed(dp);
    var parts = x.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + parts.join('.');
  }
  function tsh(n) { return 'TSh ' + fmt(n, 0); }

  /* ---------- Tanzania payroll + VAT ---------- */
  function paye(taxableMonthly, bands) {
    bands = bands || TZ.payeBands;
    var x = Math.max(0, toNumber(taxableMonthly) || 0);
    for (var i = bands.length - 1; i >= 0; i--) {
      if (x > bands[i].from) return bands[i].base + (x - bands[i].from) * bands[i].rate;
    }
    return 0;
  }
  function payeBandIndex(taxableMonthly, bands) {
    bands = bands || TZ.payeBands;
    var x = Math.max(0, toNumber(taxableMonthly) || 0);
    for (var i = bands.length - 1; i >= 0; i--) if (x > bands[i].from) return i;
    return 0;
  }
  // Employee net pay. opts.nssfRate = employee share (0..0.10), default 0.10.
  function netPay(grossMonthly, opts) {
    opts = opts || {};
    var gross = Math.max(0, toNumber(grossMonthly) || 0);
    var r = opts.nssfRate === undefined ? TZ.nssfEmployeeDefault : Math.min(Math.max(opts.nssfRate, 0), TZ.nssfEmployeeMax);
    var nssf = gross * r;
    var taxable = gross - nssf;
    var tax = paye(taxable);
    return { gross: gross, nssf: nssf, taxable: taxable, paye: tax, net: gross - nssf - tax, band: payeBandIndex(taxable) };
  }
  // Employer cost on top of gross. opts.employees decides SDL.
  function employerCost(grossMonthly, opts) {
    opts = opts || {};
    var gross = Math.max(0, toNumber(grossMonthly) || 0);
    var r = opts.nssfRate === undefined ? TZ.nssfEmployeeDefault : Math.min(Math.max(opts.nssfRate, 0), TZ.nssfEmployeeMax);
    // opts.pension === false: no pension fund at all, so no employer share either.
    var nssfEr = opts.pension === false ? 0 : gross * (TZ.nssfTotal - r);
    var sdl = (opts.employees || 0) >= TZ.sdlMinEmployees ? gross * TZ.sdl : 0;
    var wcf = gross * TZ.wcf;
    return { nssfEmployer: nssfEr, sdl: sdl, wcf: wcf, total: gross + nssfEr + sdl + wcf };
  }
  function vatAdd(netAmount, rate) {
    rate = rate === undefined ? TZ.vat : rate;
    var n = toNumber(netAmount) || 0, v = n * rate;
    return { net: n, vat: v, gross: n + v };
  }
  function vatRemove(grossAmount, rate) {
    rate = rate === undefined ? TZ.vat : rate;
    var g = toNumber(grossAmount) || 0, n = g / (1 + rate);
    return { net: n, vat: g - n, gross: g };
  }

  /* ---------- words ---------- */
  var T = {
    en: {
      share: 'Share on WhatsApp',
      lastChecked: 'Rates last checked',
      source: 'Source',
      sources: 'Sources',
      email: 'Email me my results',
      emailPh: 'Your email address',
      emailBtn: 'Email my results',
      emailNote: 'Your email app will open with your results filled in, addressed to you: just press Send. Your address (not your results) also joins our free tips list. Unsubscribe any time.',
      emailOk: 'Your email app should now be open with your results. Press Send to keep them.',
      emailGmail: 'Nothing opened? Use Gmail',
      emailJoined: 'You are also on our free tips list.',
      emailNoList: 'We could not add you to the tips list just now, but you can still email your results.',
      emailFirst: 'Please fill in the calculator first, so there are results to send.',
      emailSubject: 'My results',
      emailBad: 'Please enter a valid email address.',
      moneyDisclaimer: 'This calculator gives an estimate only. It is not tax, legal or financial advice. Check the final figures with TRA, NSSF, your employer or your lender.',
      healthDisclaimer: 'This tool gives general information only. It is not a diagnosis and does not replace a doctor. If you are worried about your health, see a qualified health worker.',
      fixErrors: 'Please check the highlighted boxes.'
    },
    sw: {
      share: 'Tuma kwa WhatsApp',
      lastChecked: 'Viwango vilihakikiwa mara ya mwisho',
      source: 'Chanzo',
      sources: 'Vyanzo',
      email: 'Nitumie majibu yangu kwa barua pepe (email)',
      emailPh: 'Barua pepe (email) yako',
      emailBtn: 'Tuma majibu yangu',
      emailNote: 'Programu yako ya barua pepe (email) itafunguka ikiwa na majibu yako: bonyeza Tuma (Send) tu. Anwani yako (si majibu yako) itaingia pia kwenye orodha yetu ya ushauri wa bure. Unaweza kujiondoa wakati wowote.',
      emailOk: 'Programu yako ya barua pepe (email) sasa iwe imefunguka ikiwa na majibu yako. Bonyeza Tuma (Send) ili ubaki nayo.',
      emailGmail: 'Haijafunguka? Tumia Gmail',
      emailJoined: 'Pia umeingia kwenye orodha yetu ya ushauri wa bure.',
      emailNoList: 'Hatukuweza kukuingiza kwenye orodha ya ushauri kwa sasa, lakini bado unaweza kujitumia majibu yako.',
      emailFirst: 'Tafadhali jaza kwanza kikokotoo (calculator), ili kuwe na majibu ya kutuma.',
      emailSubject: 'Majibu yangu',
      emailBad: 'Tafadhali andika barua pepe (email) sahihi.',
      moneyDisclaimer: 'Kikokotoo (calculator) hiki kinakupa makadirio tu. Si ushauri wa kodi, wa kisheria wala wa fedha. Hakikisha hesabu za mwisho na TRA, NSSF, mwajiri wako au anayekukopesha.',
      healthDisclaimer: 'Zana hii inatoa taarifa za jumla tu. Si kipimo cha ugonjwa na haichukui nafasi ya daktari. Kama una wasiwasi kuhusu afya yako, muone mtaalamu wa afya.',
      fixErrors: 'Tafadhali angalia visanduku vilivyowekewa alama.'
    }
  };
  function lang() {
    if (typeof document === 'undefined') return 'en';
    var l = (document.documentElement.getAttribute('lang') || 'en').slice(0, 2).toLowerCase();
    return T[l] ? l : 'en';
  }
  function t(key, l) { l = l || lang(); return (T[l] && T[l][key]) || T.en[key] || key; }

  function dateText(iso, l) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return iso || '';
    var en = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    var sw = ['Januari','Februari','Machi','Aprili','Mei','Juni','Julai','Agosti','Septemba','Oktoba','Novemba','Desemba'];
    return (+m[3]) + ' ' + ((l || lang()) === 'sw' ? sw : en)[+m[2] - 1] + ' ' + m[1];
  }

  /* ---------- sharing ---------- */
  function whatsappUrl(text, url) {
    var msg = (text || '') + (url ? '\n' + url : '');
    return 'https://wa.me/?text=' + encodeURIComponent(msg);
  }

  /* ---------- DOM helpers (browser only) ---------- */
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $all(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // Reads a number input; marks it invalid if empty/NaN or outside [min,max].
  function readField(input) {
    var v = toNumber(input.value);
    var min = input.hasAttribute('min') ? Number(input.getAttribute('min')) : -Infinity;
    var max = input.hasAttribute('max') ? Number(input.getAttribute('max')) : Infinity;
    var ok = !isNaN(v) && v >= min && v <= max;
    input.setAttribute('aria-invalid', ok ? 'false' : 'true');
    return ok ? v : NaN;
  }

  // Wires every [data-ck-share] button: data-ck-share-text is read at click time from a function on the calculator.
  function initShare(getText) {
    $all('[data-ck-share]').forEach(function (a) {
      a.textContent = a.textContent.trim() || t('share');
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener');
      var update = function () {
        var canonical = $('link[rel="canonical"]');
        a.href = whatsappUrl(getText ? getText() : document.title, canonical ? canonical.href : location.href);
      };
      update();
      a.addEventListener('click', update);
    });
  }

  // Links that open a ready-written email from the visitor to themselves.
  function emailLinks(to, subject, body) {
    var q = encodeURIComponent, text = String(body).replace(/\r?\n/g, '\r\n');
    return {
      mailto: 'mailto:' + q(to).replace(/%40/g, '@') + '?subject=' + q(subject) + '&body=' + q(text),
      gmail: 'https://mail.google.com/mail/?view=cm&fs=1&to=' + q(to) + '&su=' + q(subject) + '&body=' + q(text)
    };
  }

  // "Email me my results" box. Shown only when a Brevo form URL is set in data-ck-email-action.
  // On submit: (1) the visitor's own email app opens with the results filled in, (2) the address alone joins the
  // Brevo newsletter list. The results are never sent to Brevo or to us (they can be health or money details).
  function initEmail(getSummary) {
    $all('[data-ck-email]').forEach(function (box) {
      var action = box.getAttribute('data-ck-email-action');
      if (!action) { box.hidden = true; return; }
      box.hidden = false;
      var form = $('form', box), input = $('input[type="email"]', box), msg = $('.ck-email-msg', box), btn = $('button', box);
      if (!form) return;
      form.setAttribute('novalidate', '');
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var to = input.value.trim(), result = $('#ck-result');
        var summary = getSummary && !(result && result.hidden) ? getSummary() : '';
        if (!summary) { msg.textContent = t('emailFirst'); return; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to)) {
          msg.textContent = t('emailBad'); input.setAttribute('aria-invalid', 'true'); input.focus(); return;
        }
        input.setAttribute('aria-invalid', 'false');
        var canonical = $('link[rel="canonical"]');
        var title = ($('h1') || {}).textContent || document.title;
        var links = emailLinks(to, t('emailSubject') + ': ' + title.trim(), summary + '\n\n' + (canonical ? canonical.href : location.href));

        var data = new FormData(), trap = $('input[name="email_address_check"]', box);
        data.append('EMAIL', to);
        data.append('email_address_check', trap ? trap.value : '');
        data.append('locale', 'en');
        data.append('html_type', 'simple');
        btn.disabled = true;
        fetch(action, { method: 'POST', mode: 'no-cors', body: data, keepalive: true }).then(function () {
          if (window.goatcounter && window.goatcounter.count) {
            window.goatcounter.count({ path: 'calculator-email-signup', title: 'Calculator email sign-up', event: true });
          }
          return 'emailJoined';
        }, function () { return 'emailNoList'; }).then(function (key) {
          btn.disabled = false;
          msg.appendChild(document.createTextNode(' ' + t(key)));
        });

        msg.textContent = t('emailOk') + ' ';
        var g = document.createElement('a');
        g.href = links.gmail; g.target = '_blank'; g.rel = 'noopener'; g.textContent = t('emailGmail');
        msg.appendChild(g);
        msg.appendChild(document.createTextNode('.'));
        var a = document.createElement('a');
        a.href = links.mailto; a.style.display = 'none';
        box.appendChild(a); a.click(); box.removeChild(a);
      });
    });
  }

  // Fills [data-ck-checked] with the "last checked" date in the page language.
  function initChecked(iso) {
    $all('[data-ck-checked]').forEach(function (el) {
      el.textContent = t('lastChecked') + ': ' + dateText(el.getAttribute('data-ck-checked') || iso || LAST_CHECKED);
    });
  }

  function init(opts) {
    opts = opts || {};
    initShare(opts.shareText);
    initEmail(opts.emailSummary);
    initChecked(opts.lastChecked);
  }

  return {
    version: '1.2.0', LAST_CHECKED: LAST_CHECKED, TZ: TZ, T: T,
    toNumber: toNumber, round: round, fmt: fmt, tsh: tsh,
    paye: paye, payeBandIndex: payeBandIndex, netPay: netPay, employerCost: employerCost,
    vatAdd: vatAdd, vatRemove: vatRemove,
    lang: lang, t: t, dateText: dateText, whatsappUrl: whatsappUrl, emailLinks: emailLinks,
    $: $, $all: $all, esc: esc, readField: readField,
    initShare: initShare, initEmail: initEmail, initChecked: initChecked, init: init
  };
});
