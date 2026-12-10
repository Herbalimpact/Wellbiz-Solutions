/*!
 * break-even-calculator.js — break-even and startup cost calculator (Wellbiz Solutions).
 * Needs calc-kit.js (window.CalcKit in the browser, require() in Node for tests).
 * compute() is pure and tested in break-even-calculator.test.js.
 * Formulas (checked 2026-12-10):
 *   contribution per item = price − variable cost per item; contribution ratio = contribution ÷ price
 *   break-even items = fixed costs ÷ contribution per item; break-even sales = fixed costs ÷ contribution ratio
 *   (OpenStax Principles of Managerial Accounting 3.2; SBA "Calculate your startup costs").
 *   Startup costs = one-time costs + a cushion for surprises (SBA: "say 10%") + months of fixed costs kept aside.
 *   Margin of safety = (expected items − break-even items) ÷ expected items; payback = startup costs ÷ monthly profit.
 */
(function (root, factory) {
  var K = (typeof module === 'object' && module.exports) ? require('./calc-kit.js') : root.CalcKit;
  var api = factory(K);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.BreakEvenCalc = api; api.wire(); }
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';

  var W = {
    en: {
      items: 'One-time startup costs', cushion: 'Extra for surprises', reserve: 'Fixed costs kept aside',
      needed: 'Total money needed to start',
      price: 'Selling price per item', varCost: 'Variable cost per item', contrib: 'Left over per item to pay fixed costs (contribution)',
      ratio: 'Contribution as a share of the price', fixed: 'Fixed costs per month',
      beUnits: 'Break-even: items to sell each month', beSales: 'Break-even: sales each month',
      beDay: 'Break-even: items to sell each day', days: ' days open',
      expected: 'Items you expect to sell each month', expSales: 'Expected sales each month',
      profit: 'Profit each month', loss: 'Loss each month', safety: 'Margin of safety (how far sales can fall)',
      payback: 'Time to earn back your startup costs', months: ' months', never: 'Not while you make a loss',
      bigLabel: 'Your break-even point', perMonth: ' a month',
      belowNote: 'Warning: you expect to sell fewer items than your break-even point, so you would make a loss each month.',
      zeroFixed: 'You entered no fixed costs, so every item you sell is profit after its variable cost.',
      share: 'My break-even (Wellbiz break-even calculator)',
      errItem: 'Please check the startup cost amounts: numbers only, 0 or more.',
      errCushion: 'Please enter an extra for surprises between 0% and 100%.',
      errReserve: 'Please enter the months of fixed costs to keep aside: a whole number from 0 to 24.',
      errFixed: 'Please enter your fixed costs per month (0 or more).',
      errPrice: 'Please enter a selling price above 0.',
      errVar: 'Please enter the variable cost per item (0 or more).',
      errNoMargin: 'Your selling price is not above your variable cost per item, so you can never break even. Raise the price or cut the cost per item.',
      errExpected: 'Please enter the items you expect to sell each month (0 or more), or leave the box empty.',
      errDays: 'Please enter the days you open each month: a whole number from 1 to 31.'
    },
    sw: {
      items: 'Gharama za kuanzisha (startup costs) za mara moja', cushion: 'Akiba ya dharura (contingency)', reserve: 'Gharama za kudumu (fixed costs) za kuweka akiba',
      needed: 'Jumla ya fedha unazohitaji kuanza',
      price: 'Bei ya kuuza kipande (unit) kimoja', varCost: 'Gharama inayobadilika (variable cost) kwa kipande (unit)',
      contrib: 'Kinachobaki kwa kila kipande (unit) kulipa gharama za kudumu (contribution)',
      ratio: 'Sehemu ya bei inayobaki (contribution ratio)', fixed: 'Gharama za kudumu (fixed costs) kwa mwezi',
      beUnits: 'Kurudisha gharama (break-even): vipande (units) vya kuuza kwa mwezi', beSales: 'Kurudisha gharama (break-even): mauzo kwa mwezi',
      beDay: 'Kurudisha gharama (break-even): vipande (units) vya kuuza kwa siku', days: ' za kufungua',
      expected: 'Vipande (units) unavyotarajia kuuza kwa mwezi', expSales: 'Mauzo unayotarajia kwa mwezi',
      profit: 'Faida kwa mwezi', loss: 'Hasara (loss) kwa mwezi', safety: 'Nafasi ya usalama (margin of safety): mauzo yanaweza kushuka kiasi gani',
      payback: 'Muda wa kurudisha gharama za kuanzisha (payback)', months: '', never: 'Haiwezekani ukiwa unapata hasara (loss)',
      bigLabel: 'Kiwango chako cha kurudisha gharama (break-even)', perMonth: ' kwa mwezi',
      belowNote: 'Tahadhari: unatarajia kuuza vipande (units) vichache kuliko kiwango cha kurudisha gharama (break-even), kwa hiyo utapata hasara (loss) kila mwezi.',
      zeroFixed: 'Hukuandika gharama za kudumu (fixed costs), kwa hiyo kila kipande (unit) unachouza ni faida baada ya gharama yake inayobadilika (variable cost).',
      share: 'Hesabu yangu ya kurudisha gharama (break-even), kikokotoo (calculator) cha Wellbiz',
      errItem: 'Tafadhali angalia kiasi cha gharama za kuanzisha (startup costs): namba tu, 0 au zaidi.',
      errCushion: 'Tafadhali andika akiba ya dharura (contingency) kati ya 0% na 100%.',
      errReserve: 'Tafadhali andika idadi ya miezi ya gharama za kudumu (fixed costs) za kuweka akiba: namba kamili kati ya 0 na 24.',
      errFixed: 'Tafadhali andika gharama za kudumu (fixed costs) kwa mwezi (0 au zaidi).',
      errPrice: 'Tafadhali andika bei ya kuuza iliyo juu ya 0.',
      errVar: 'Tafadhali andika gharama inayobadilika (variable cost) kwa kipande (unit) kimoja (0 au zaidi).',
      errNoMargin: 'Bei yako ya kuuza haizidi gharama inayobadilika (variable cost) ya kipande (unit) kimoja, kwa hiyo huwezi kamwe kurudisha gharama. Panda bei au punguza gharama ya kila kipande (unit).',
      errExpected: 'Tafadhali andika idadi ya vipande (units) unavyotarajia kuuza kwa mwezi (0 au zaidi), au acha kisanduku kitupu.',
      errDays: 'Tafadhali andika idadi ya siku unazofungua kwa mwezi: namba kamili kati ya 1 na 31.'
    }
  };

  function ok(n, min, max) { return typeof n === 'number' && isFinite(n) && n >= min && n <= (max === undefined ? Infinity : max); }
  function whole(n) { return Math.floor(n) === n; }
  // Whole items: an exact whole number stays as it is; anything above it rounds up (you cannot sell part of an item).
  function ceilItems(x) { var r = Math.round(x); return Math.abs(x - r) < 1e-9 ? r : Math.ceil(x); }

  function money(n) {
    var r = K.round(n, 0);
    if (Math.abs(r) < 0.5) r = 0;
    return (r < 0 ? '−' : '') + 'TSh ' + K.fmt(Math.abs(r), 0);
  }
  function pct(x) {
    if (x === null || x === undefined || !isFinite(x)) return null;
    var v = K.round(x * 100, 1);
    if (Math.abs(v) < 0.05) v = 0;
    return (v < 0 ? '−' : '') + K.fmt(Math.abs(v), Math.abs(v - Math.round(v)) < 1e-9 ? 0 : 1) + '%';
  }
  function monthsText(m, l) {
    var v = K.round(m, 1), s = K.fmt(v, Math.abs(v - Math.round(v)) < 1e-9 ? 0 : 1);
    return l === 'sw' ? 'miezi ' + s : s + (v === 1 ? ' month' : ' months');
  }
  function itemsText(n, l) { return l === 'sw' ? 'vipande (units) ' + K.fmt(n) : K.fmt(n) + (n === 1 ? ' item' : ' items'); }

  // input: { startup: [amounts], cushion (%), reserveMonths, fixed (per month), price, varCost,
  //          expected (items per month, or null), days (open per month, default 26) }
  function compute(input) {
    var list = input.startup || [], items = 0;
    for (var i = 0; i < list.length; i++) {
      if (!ok(list[i], 0)) return { error: 'errItem' };
      items += list[i];
    }
    var cushionPct = input.cushion === undefined ? 0 : input.cushion;
    if (!ok(cushionPct, 0, 100)) return { error: 'errCushion' };
    var months = input.reserveMonths === undefined ? 0 : input.reserveMonths;
    if (!ok(months, 0, 24) || !whole(months)) return { error: 'errReserve' };
    var fixed = input.fixed;
    if (!ok(fixed, 0)) return { error: 'errFixed' };
    var price = input.price;
    if (!ok(price, 0) || price === 0) return { error: 'errPrice' };
    var vc = input.varCost;
    if (!ok(vc, 0)) return { error: 'errVar' };
    var days = input.days === undefined ? 26 : input.days;
    if (!ok(days, 1, 31) || !whole(days)) return { error: 'errDays' };
    var exp = input.expected === undefined ? null : input.expected;
    if (exp !== null && !ok(exp, 0)) return { error: 'errExpected' };

    var contrib = price - vc;
    if (contrib <= 1e-9) return { error: 'errNoMargin' };
    var ratio = contrib / price;
    var beExact = fixed / contrib;
    var beUnits = ceilItems(beExact);
    var cushion = items * cushionPct / 100;
    var reserve = months * fixed;
    var r = {
      items: items, cushionPct: cushionPct, cushion: cushion, reserveMonths: months, reserve: reserve,
      needed: items + cushion + reserve,
      fixed: fixed, price: price, varCost: vc, contrib: contrib, ratio: ratio,
      beExact: beExact, beUnits: beUnits, beSales: fixed / ratio,
      days: days, beDay: ceilItems(beExact / days),
      expected: exp, expSales: null, profit: null, safety: null, payback: null, status: 'none'
    };
    if (exp !== null) {
      r.expSales = exp * price;
      r.profit = exp * contrib - fixed;
      if (Math.abs(r.profit) < 1e-6) r.profit = 0;
      r.safety = exp > 0 ? (exp - beExact) / exp : null;
      r.payback = r.profit > 0 ? (items + cushion) / r.profit : null;
      r.status = r.profit < 0 ? 'loss' : (r.profit === 0 ? 'even' : 'profit');
    }
    return r;
  }

  function lines(r, l) {
    var w = W[l] || W.en, a = [];
    a.push([w.items, money(r.items)]);
    if (r.cushion > 0) a.push([w.cushion + (l === 'sw' ? ': ' + pct(r.cushionPct / 100) : ' (' + pct(r.cushionPct / 100) + ')'), money(r.cushion)]);
    if (r.reserve > 0) a.push([w.reserve + ' (' + monthsText(r.reserveMonths, l) + ')', money(r.reserve)]);
    a.push([w.needed, money(r.needed), 'total']);
    a.push([w.price, money(r.price)]);
    a.push([w.varCost, money(r.varCost)]);
    a.push([w.contrib, money(r.contrib)]);
    a.push([w.ratio, pct(r.ratio)]);
    a.push([w.fixed, money(r.fixed)]);
    a.push([w.beUnits, K.fmt(r.beUnits), 'total']);
    a.push([w.beSales, money(r.beSales), 'total']);
    a.push([w.beDay + ' (' + (l === 'sw' ? 'siku ' + r.days + w.days : r.days + w.days) + ')', K.fmt(r.beDay)]);
    if (r.expected !== null) {
      a.push([w.expected, K.fmt(r.expected, Math.abs(r.expected - Math.round(r.expected)) < 1e-9 ? 0 : 1)]);
      a.push([w.expSales, money(r.expSales)]);
      a.push([r.profit < 0 ? w.loss : w.profit, money(Math.abs(r.profit)), 'total']);
      if (r.safety !== null) a.push([w.safety, pct(r.safety)]);
      a.push([w.payback, r.payback === null ? (r.items + r.cushion === 0 ? monthsText(0, l) : w.never) : monthsText(r.payback, l)]);
    }
    return a;
  }

  function big(r, l) { return itemsText(r.beUnits, l) + ((W[l] || W.en).perMonth); }

  /* ---------- browser ---------- */
  function addRow(list, label, amount, l) {
    var row = document.createElement('div');
    row.className = 'be-item';
    var n = list.children.length + 1;
    var nameLbl = l === 'sw' ? 'Gharama ya ' + n : 'Cost ' + n;
    row.innerHTML = '<input class="be-name" aria-label="' + K.esc(nameLbl) + (l === 'sw' ? ': jina' : ': name') + '" placeholder="' + (l === 'sw' ? 'Mfano: friji' : 'e.g. fridge') + '" autocomplete="off">' +
      '<input class="be-amt" aria-label="' + K.esc(nameLbl) + (l === 'sw' ? ': kiasi, TSh' : ': amount, TSh') + '" inputmode="decimal" min="0" placeholder="0" autocomplete="off">' +
      '<button type="button" class="be-del" aria-label="' + (l === 'sw' ? 'Ondoa' : 'Remove') + '">×</button>';
    row.querySelector('.be-name').value = label || '';
    row.querySelector('.be-amt').value = amount || '';
    row.querySelector('.be-del').addEventListener('click', function () { row.remove(); });
    list.appendChild(row);
    return row;
  }

  function wire() {
    if (typeof document === 'undefined') return;
    var l = K.lang(), w = W[l] || W.en, form = K.$('#ck-form'), last = '';
    if (!form) return;
    var list = K.$('#be-items');
    var defaults = [];
    K.$all('.be-item', list).forEach(function (row) {
      defaults.push([row.querySelector('.be-name').value, row.querySelector('.be-amt').value]);
      row.querySelector('.be-del').addEventListener('click', function () { row.remove(); });
    });
    K.$('#be-add').addEventListener('click', function () { addRow(list, '', '', l).querySelector('.be-name').focus(); });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var amounts = [], bad = false;
      K.$all('.be-amt', list).forEach(function (inp) {
        if (inp.value.trim() === '') { inp.setAttribute('aria-invalid', 'false'); return; }
        var v = K.readField(inp);
        if (isNaN(v)) bad = true; else amounts.push(v);
      });
      var expBox = K.$('#expected'), exp = null;
      if (expBox.value.trim() !== '') { exp = K.readField(expBox); } else { expBox.setAttribute('aria-invalid', 'false'); }
      var inp = {
        startup: bad ? [NaN] : amounts,
        cushion: K.readField(K.$('#cushion')), reserveMonths: K.readField(K.$('#reserve')),
        fixed: K.readField(K.$('#fixed')), price: K.readField(K.$('#price')), varCost: K.readField(K.$('#varcost')),
        expected: exp, days: K.readField(K.$('#days'))
      };
      var r = compute(inp);
      if (r.error) {
        K.$('#ck-error').textContent = w[r.error];
        K.$('#ck-result').hidden = true;
        return;
      }
      K.$('#ck-error').textContent = '';
      K.$('#ck-big-label').textContent = w.bigLabel;
      K.$('#ck-big').textContent = big(r, l);
      K.$('#ck-lines').innerHTML = lines(r, l).map(function (x) {
        return '<li' + (x[2] === 'total' ? ' class="ck-total"' : '') + '><span>' + K.esc(x[0]) + '</span><b>' + K.esc(x[1]) + '</b></li>';
      }).join('');
      var note = K.$('#ck-note');
      note.textContent = r.status === 'loss' ? w.belowNote : (r.fixed === 0 ? w.zeroFixed : '');
      note.hidden = note.textContent === '';
      last = w.share + ': ' + w.needed + ' ' + money(r.needed) + '; ' + w.beUnits + ' ' + K.fmt(r.beUnits) +
        ' (' + money(r.beSales) + ')' +
        (r.profit === null ? '' : '; ' + (r.profit < 0 ? w.loss : w.profit) + ' ' + money(Math.abs(r.profit)));
      var canon = K.$('link[rel="canonical"]');
      K.$all('[data-ck-share]').forEach(function (a) { a.href = K.whatsappUrl(last, canon ? canon.href : location.href); });
      K.$('#ck-result').hidden = false;
    });
    form.addEventListener('reset', function () {
      K.$('#ck-result').hidden = true; K.$('#ck-error').textContent = '';
      K.$all('input[aria-invalid]', form).forEach(function (x) { x.setAttribute('aria-invalid', 'false'); });
      setTimeout(function () {
        list.innerHTML = '';
        defaults.forEach(function (d) { addRow(list, d[0], d[1], l); });
      }, 0);
    });
    K.init({ shareText: function () { return last || document.title; }, emailSummary: function () { return last; } });
  }

  return { compute: compute, lines: lines, big: big, money: money, pct: pct, ceilItems: ceilItems, wire: wire, W: W };
});
