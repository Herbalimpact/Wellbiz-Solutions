/*!
 * profit-margin-calculator.js — profit margin, markup and selling-price calculator (Wellbiz Solutions).
 * Needs calc-kit.js (window.CalcKit in the browser, require() in Node for tests).
 * compute() is pure and tested in profit-margin-calculator.test.js.
 * Formulas (checked 2026-12-09): margin = (price − cost) ÷ price; markup = (price − cost) ÷ cost;
 *   margin = markup ÷ (1 + markup); markup = margin ÷ (1 − margin)
 *   (Xero, https://www.xero.com/us/glossary/margin-vs-markup/ ; Patriot Software,
 *   https://www.patriotsoftware.com/accounting/training/blog/margin-vs-markup-chart-infographic/).
 * Optional VAT: 18% standard rate, Tanzania Mainland (TRA, https://tra.go.tz/page/value-added-tax-vat), checked 2026-12-09.
 */
(function (root, factory) {
  var K = (typeof module === 'object' && module.exports) ? require('./calc-kit.js') : root.CalcKit;
  var api = factory(K);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ProfitCalc = api; api.wire(); }
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';

  var W = {
    en: {
      cost: 'Cost per item', price: 'Selling price per item (without VAT)', profit: 'Profit per item',
      loss: 'Loss per item', markup: 'Markup (profit ÷ cost)', margin: 'Profit margin (profit ÷ selling price)',
      vat: 'VAT (18%)', priceVat: 'Price the customer pays (with VAT)',
      qty: 'Items sold', sales: 'Total sales (without VAT)', totalCost: 'Total cost', totalProfit: 'Total profit',
      totalLoss: 'Total loss', none: 'Not possible (cost is zero)',
      bigPrice: 'Your selling price', bigCheck: 'Your profit margin',
      lossNote: 'Warning: this price is below your cost, so you lose money on every item.',
      zeroNote: 'This price only covers your cost: no profit and no loss.',
      share: 'My pricing (Wellbiz profit margin calculator)',
      err: 'Please enter the cost per item (numbers only, 0 or more).',
      errCostZero: 'Please enter a cost above 0. A markup or margin of a zero cost is still zero.',
      errMarkup: 'Please enter a markup of 0% or more.',
      errMargin: 'Please enter a margin of 0% or more and below 100%. A 100% margin would mean the item cost you nothing.',
      errPrice: 'Please enter a selling price above 0.',
      errQty: 'Please enter the number of items sold: a whole number, 1 or more.'
    },
    sw: {
      cost: 'Gharama ya kipande (unit) kimoja', price: 'Bei ya kuuza kipande (unit) kimoja, bila VAT', profit: 'Faida kwa kila kipande (unit)',
      loss: 'Hasara (loss) kwa kila kipande (unit)', markup: 'Nyongeza juu ya gharama (markup): faida ÷ gharama',
      margin: 'Kiwango cha faida (profit margin): faida ÷ bei ya kuuza',
      vat: 'VAT (18%)', priceVat: 'Bei anayolipa mteja (pamoja na VAT)',
      qty: 'Vipande (units) vilivyouzwa', sales: 'Mauzo yote (bila VAT)', totalCost: 'Gharama zote', totalProfit: 'Faida yote',
      totalLoss: 'Hasara (loss) yote', none: 'Haiwezekani (gharama ni sifuri)',
      bigPrice: 'Bei yako ya kuuza', bigCheck: 'Kiwango chako cha faida (profit margin)',
      lossNote: 'Tahadhari: bei hii iko chini ya gharama yako, kwa hiyo unapata hasara (loss) kwa kila kipande (unit).',
      zeroNote: 'Bei hii inarudisha gharama tu: hakuna faida wala hasara (loss).',
      share: 'Bei na faida yangu (kikokotoo (calculator) cha faida, Wellbiz)',
      err: 'Tafadhali andika gharama ya kipande (unit) kimoja (namba tu, 0 au zaidi).',
      errCostZero: 'Tafadhali andika gharama iliyo juu ya 0. Nyongeza (markup) au kiwango cha faida (margin) cha gharama sifuri bado ni sifuri.',
      errMarkup: 'Tafadhali andika nyongeza (markup) ya 0% au zaidi.',
      errMargin: 'Tafadhali andika kiwango cha faida (margin) cha 0% au zaidi, na chini ya 100%. Kiwango cha 100% kingemaanisha bidhaa haikukugharimu chochote.',
      errPrice: 'Tafadhali andika bei ya kuuza iliyo juu ya 0.',
      errQty: 'Tafadhali andika idadi ya vipande (units) vilivyouzwa: namba kamili, 1 au zaidi.'
    }
  };

  // Money shown to the cent only when it is not a whole number of shillings.
  function money(n) {
    var r = K.round(n, 2);
    if (Math.abs(r) < 0.005) r = 0;
    var s = 'TSh ' + K.fmt(Math.abs(r), Math.abs(r - Math.round(r)) < 1e-9 ? 0 : 2);
    return r < 0 ? '−' + s : s;
  }
  function pct(x) {
    if (x === null || x === undefined || !isFinite(x)) return null;
    var v = K.round(x * 100, 1);
    if (Math.abs(v) < 0.05) v = 0;
    return (v < 0 ? '−' : '') + K.fmt(Math.abs(v), Math.abs(v - Math.round(v)) < 1e-9 ? 0 : 1) + '%';
  }

  // input: { mode: 'markup' | 'margin' | 'check', cost, markup (%), margin (%), price, qty (default 1), vat (bool) }
  //  'markup': price = cost × (1 + markup)      'margin': price = cost ÷ (1 − margin)
  //  'check' : price is given; markup and margin are worked out.
  // Returns { error: code } for impossible input.
  function compute(input) {
    var mode = input.mode === 'margin' ? 'margin' : (input.mode === 'check' ? 'check' : 'markup');
    var cost = input.cost, qty = input.qty === undefined ? 1 : input.qty, price;
    if (typeof cost !== 'number' || !isFinite(cost) || cost < 0) return { error: 'err' };
    if (typeof qty !== 'number' || !isFinite(qty) || qty < 1 || Math.floor(qty) !== qty) return { error: 'errQty' };
    if (mode === 'markup') {
      if (cost === 0) return { error: 'errCostZero' };
      var mu = input.markup;
      if (typeof mu !== 'number' || !isFinite(mu) || mu < 0) return { error: 'errMarkup' };
      price = cost * (1 + mu / 100);
    } else if (mode === 'margin') {
      if (cost === 0) return { error: 'errCostZero' };
      var mg = input.margin;
      if (typeof mg !== 'number' || !isFinite(mg) || mg < 0 || mg >= 100) return { error: 'errMargin' };
      price = cost / (1 - mg / 100);
    } else {
      price = input.price;
      if (typeof price !== 'number' || !isFinite(price) || price <= 0) return { error: 'errPrice' };
    }
    var profit = price - cost;
    if (Math.abs(profit) < 1e-9) profit = 0;
    var v = input.vat ? K.vatAdd(price) : null;
    return {
      mode: mode, cost: cost, price: price, profit: profit,
      markup: cost > 0 ? profit / cost : null,
      margin: profit / price,
      vat: v ? v.vat : 0, priceVat: v ? v.gross : price, withVat: !!input.vat,
      qty: qty, sales: price * qty, totalCost: cost * qty, totalProfit: profit * qty,
      status: profit < 0 ? 'loss' : (profit === 0 ? 'even' : 'profit')
    };
  }

  // Converters, for the explainer table and tests. Fractions in, fractions out.
  function marginFromMarkup(mu) { return mu / (1 + mu); }
  function markupFromMargin(mg) { return mg < 1 ? mg / (1 - mg) : null; }

  function lines(r, l) {
    var w = W[l] || W.en, a = [];
    var loss = r.profit < 0;
    a.push([w.cost, money(r.cost)]);
    a.push([w.price, money(r.price)]);
    a.push([loss ? w.loss : w.profit, money(loss ? -r.profit : r.profit)]);
    a.push([w.markup, r.markup === null ? w.none : pct(r.markup)]);
    a.push([w.margin, pct(r.margin), 'total']);
    if (r.withVat) { a.push([w.vat, money(r.vat)]); a.push([w.priceVat, money(r.priceVat), 'total']); }
    if (r.qty !== 1) {
      a.push([w.qty, K.fmt(r.qty)]);
      a.push([w.sales, money(r.sales)]);
      a.push([w.totalCost, money(r.totalCost)]);
      a.push([loss ? w.totalLoss : w.totalProfit, money(loss ? -r.totalProfit : r.totalProfit), 'total']);
    }
    return a;
  }

  function big(r) { return r.mode === 'check' ? pct(r.margin) : money(r.price); }

  function wire() {
    if (typeof document === 'undefined') return;
    var l = K.lang(), w = W[l] || W.en, form = K.$('#ck-form'), last = '';
    if (!form) return;
    var groups = { markup: K.$('#f-markup'), margin: K.$('#f-margin'), check: K.$('#f-price') };
    var syncMode = function () {
      var m = K.$('input[name="mode"]:checked').value;
      Object.keys(groups).forEach(function (k) { groups[k].hidden = k !== m; });
    };
    K.$all('input[name="mode"]').forEach(function (x) { x.addEventListener('change', syncMode); });
    syncMode();

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var mode = K.$('input[name="mode"]:checked').value;
      var fieldFor = { markup: '#markup', margin: '#margin', check: '#price' };
      var cost = K.readField(K.$('#cost'));
      var second = K.readField(K.$(fieldFor[mode]));
      var qInput = K.$('#qty'), qty = K.readField(qInput);
      if (!isNaN(qty) && Math.floor(qty) !== qty) { qty = NaN; qInput.setAttribute('aria-invalid', 'true'); }
      var inp = { mode: mode, cost: cost, qty: qty, vat: K.$('#vat').checked };
      inp[mode === 'check' ? 'price' : mode] = second;
      var r = compute(inp);
      if (r.error) {
        K.$('#ck-error').textContent = w[r.error];
        K.$('#ck-result').hidden = true;
        return;
      }
      K.$('#ck-error').textContent = '';
      K.$('#ck-big-label').textContent = mode === 'check' ? w.bigCheck : w.bigPrice;
      K.$('#ck-big').textContent = big(r);
      K.$('#ck-lines').innerHTML = lines(r, l).map(function (x) {
        return '<li' + (x[2] === 'total' ? ' class="ck-total"' : '') + '><span>' + K.esc(x[0]) + '</span><b>' + K.esc(x[1]) + '</b></li>';
      }).join('');
      var note = K.$('#ck-note');
      note.textContent = r.status === 'loss' ? w.lossNote : (r.status === 'even' ? w.zeroNote : '');
      note.hidden = r.status === 'profit';
      last = w.share + ': ' + w.cost + ' ' + money(r.cost) + ', ' + w.price + ' ' + money(r.price) + ', ' +
        (r.profit < 0 ? w.loss + ' ' + money(-r.profit) : w.profit + ' ' + money(r.profit)) +
        ', ' + w.margin + ' ' + pct(r.margin) + (r.markup === null ? '' : ', ' + w.markup + ' ' + pct(r.markup)) +
        (r.withVat ? ', ' + w.priceVat + ' ' + money(r.priceVat) : '');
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

  return { compute: compute, lines: lines, big: big, money: money, pct: pct, wire: wire, W: W,
    marginFromMarkup: marginFromMarkup, markupFromMargin: markupFromMargin };
});
