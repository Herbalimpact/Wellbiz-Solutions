/*!
 * vat-calculator.js — Tanzania VAT calculator, add or remove 18% VAT (Wellbiz Solutions).
 * Needs calc-kit.js (window.CalcKit in the browser, require() in Node for tests).
 * compute() is pure and tested in vat-calculator.test.js.
 * Rate: 18% standard VAT, Tanzania Mainland (TRA, https://tra.go.tz/page/value-added-tax-vat), checked 2026-12-02.
 */
(function (root, factory) {
  var K = (typeof module === 'object' && module.exports) ? require('./calc-kit.js') : root.CalcKit;
  var api = factory(K);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.VatCalc = api; api.wire(); }
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';

  var W = {
    en: {
      net: 'Price without VAT', vat: 'VAT (18%)', gross: 'Price with VAT', unit: 'Per item, with VAT',
      unitNet: 'Per item, without VAT', qty: 'Number of items',
      bigAdd: 'Price with VAT', bigRemove: 'VAT inside this price',
      shareAdd: 'VAT added (Tanzania, 18%)', shareRemove: 'VAT taken out (Tanzania, 18%)',
      err: 'Please enter an amount of 0 or more (numbers only).',
      errQty: 'Please enter a number of items of 1 or more (whole numbers only).'
    },
    sw: {
      net: 'Bei bila VAT', vat: 'VAT (18%)', gross: 'Bei pamoja na VAT', unit: 'Kwa kila kipande (unit), pamoja na VAT',
      unitNet: 'Kwa kila kipande (unit), bila VAT', qty: 'Idadi ya vipande (units)',
      bigAdd: 'Bei pamoja na VAT', bigRemove: 'VAT iliyomo ndani ya bei hii',
      shareAdd: 'Hesabu ya kuongeza VAT (Tanzania, 18%)', shareRemove: 'Hesabu ya kutoa VAT (Tanzania, 18%)',
      err: 'Tafadhali andika kiasi cha pesa (namba tu, 0 au zaidi).',
      errQty: 'Tafadhali andika idadi ya vipande (units): namba kamili, 1 au zaidi.'
    }
  };

  // Money shown to the cent only when it is not a whole number of shillings.
  function money(n) {
    var r = K.round(n, 2);
    return 'TSh ' + K.fmt(r, Math.abs(r - Math.round(r)) < 1e-9 ? 0 : 2);
  }

  // input: { mode: 'add' | 'remove', amount, qty (default 1) }
  // 'add': amount is the price per item WITHOUT VAT. 'remove': amount is the price per item WITH VAT.
  function compute(input) {
    var qty = input.qty === undefined ? 1 : input.qty;
    var each = input.mode === 'remove' ? K.vatRemove(input.amount) : K.vatAdd(input.amount);
    var r = input.mode === 'remove' ? K.vatRemove(input.amount * qty) : K.vatAdd(input.amount * qty);
    return {
      mode: input.mode === 'remove' ? 'remove' : 'add', qty: qty, rate: K.TZ.vat,
      net: r.net, vat: r.vat, gross: r.gross, unitNet: each.net, unitGross: each.gross
    };
  }

  function lines(r, l) {
    var w = W[l] || W.en, a = [];
    if (r.qty !== 1) a.push([w.qty, K.fmt(r.qty)]);
    a.push([w.net, money(r.net)]);
    a.push([w.vat, money(r.vat)]);
    a.push([w.gross, money(r.gross), 'total']);
    if (r.qty !== 1) { a.push([w.unitNet, money(r.unitNet)]); a.push([w.unit, money(r.unitGross)]); }
    return a;
  }

  function big(r) { return money(r.mode === 'remove' ? r.vat : r.gross); }

  function wire() {
    if (typeof document === 'undefined') return;
    var l = K.lang(), w = W[l] || W.en, form = K.$('#ck-form'), last = '';
    if (!form) return;
    var hints = { add: K.$('#hint-add'), remove: K.$('#hint-remove') };
    var syncMode = function () {
      var m = K.$('input[name="mode"]:checked').value;
      hints.add.hidden = m !== 'add'; hints.remove.hidden = m !== 'remove';
    };
    K.$all('input[name="mode"]').forEach(function (x) { x.addEventListener('change', syncMode); });
    syncMode();

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var amount = K.readField(K.$('#amount'));
      var qInput = K.$('#qty'), qty = K.readField(qInput);
      if (!isNaN(qty) && Math.floor(qty) !== qty) { qty = NaN; qInput.setAttribute('aria-invalid', 'true'); }
      var msg = isNaN(amount) ? w.err : (isNaN(qty) ? w.errQty : '');
      K.$('#ck-error').textContent = msg;
      if (msg) { K.$('#ck-result').hidden = true; return; }
      var mode = K.$('input[name="mode"]:checked').value;
      var r = compute({ mode: mode, amount: amount, qty: qty });
      K.$('#ck-big-label').textContent = mode === 'remove' ? w.bigRemove : w.bigAdd;
      K.$('#ck-big').textContent = big(r);
      K.$('#ck-lines').innerHTML = lines(r, l).map(function (x) {
        return '<li' + (x[2] === 'total' ? ' class="ck-total"' : '') + '><span>' + K.esc(x[0]) + '</span><b>' + K.esc(x[1]) + '</b></li>';
      }).join('');
      last = (mode === 'remove' ? w.shareRemove : w.shareAdd) + ': ' + w.net + ' ' + money(r.net) + ' + ' + w.vat + ' ' + money(r.vat) + ' = ' + w.gross + ' ' + money(r.gross);
      var canon = K.$('link[rel="canonical"]');
      K.$all('[data-ck-share]').forEach(function (a) { a.href = K.whatsappUrl(last, canon ? canon.href : location.href); });
      K.$('#ck-result').hidden = false;
    });
    form.addEventListener('reset', function () {
      K.$('#ck-result').hidden = true; K.$('#ck-error').textContent = '';
      K.$all('input[aria-invalid]', form).forEach(function (x) { x.setAttribute('aria-invalid', 'false'); });
      setTimeout(syncMode, 0);
    });
    K.init({ shareText: function () { return last || document.title; }, emailSummary: function () { return last; } });
  }

  return { compute: compute, lines: lines, big: big, money: money, wire: wire, W: W };
});
