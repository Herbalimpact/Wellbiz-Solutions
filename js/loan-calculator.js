/*!
 * loan-calculator.js — loan / mkopo repayment calculator, reducing balance or flat rate (Wellbiz Solutions).
 * Needs calc-kit.js (window.CalcKit in the browser, require() in Node for tests).
 * compute(), schedule() and flatEquivalentRate() are pure and tested in loan-calculator.test.js.
 * Formulas:
 *   Reducing balance (equal monthly payments, "annuity"): payment = P x r / (1 - (1 + r)^-n), r = monthly rate, n = months
 *     (OpenStax, Principles of Finance 2e, 8.3 Loan Amortization). Each month: interest = balance x r; principal = payment - interest.
 *   Flat rate: total interest = P x annual rate x (months / 12), charged on the full amount for the whole term;
 *     payment = (P + total interest) / n.
 * Bank of Tanzania (Financial Consumer Protection) (Amendment) Regulations 2025, GN No. 298 of 23 May 2025, reg. 11(4):
 *   BoT-supervised lenders must use the reducing balance method. Checked 2026-12-03.
 */
(function (root, factory) {
  var K = (typeof module === 'object' && module.exports) ? require('./calc-kit.js') : root.CalcKit;
  var api = factory(K);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.LoanCalc = api; api.wire(); }
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';

  var MAX_MONTHS = 360;

  var W = {
    en: {
      big: 'Monthly payment', amount: 'Amount borrowed', interest: 'Total interest', fees: 'Fees and charges',
      total: 'Total you pay back', months: 'Number of months', methodR: 'Method: reducing balance', methodF: 'Method: flat rate',
      other: 'Same loan at a flat rate would cost', otherR: 'Same loan on reducing balance would cost',
      more: 'more interest', less: 'less interest',
      flatEq: 'This flat rate is the same as a reducing-balance rate of about', perYear: 'a year',
      tMonth: 'Month', tPay: 'Payment', tInt: 'Interest', tPrin: 'Loan paid off', tBal: 'Still owed',
      tableNote: 'Repayment table', showAll: 'Show all months', showLess: 'Show first 12 months only',
      share: 'My loan estimate', perMonth: 'per month',
      errAmount: 'Please enter the amount you want to borrow (numbers only, more than 0).',
      errRate: 'Please enter the interest rate (0 or more; up to 300% a year or 25% a month).',
      errMonths: 'Please enter the number of months (a whole number from 1 to 360).',
      errFees: 'Please enter fees of 0 or more (numbers only), or leave the box at 0.'
    },
    sw: {
      big: 'Rejesho la kila mwezi', amount: 'Kiasi ulichokopa', interest: 'Riba yote', fees: 'Ada na makato',
      total: 'Jumla utakayorudisha', months: 'Idadi ya miezi', methodR: 'Njia: riba ya salio linalopungua', methodF: 'Njia: riba ya flat (bapa)',
      other: 'Mkopo huohuo kwa riba ya flat ungegharimu', otherR: 'Mkopo huohuo kwa salio linalopungua ungegharimu',
      more: 'riba zaidi', less: 'riba pungufu',
      flatEq: 'Riba hii ya flat ni sawa na riba ya salio linalopungua ya takriban', perYear: 'kwa mwaka',
      tMonth: 'Mwezi', tPay: 'Rejesho', tInt: 'Riba', tPrin: 'Deni lililolipwa', tBal: 'Deni lililobaki',
      tableNote: 'Jedwali la marejesho', showAll: 'Onyesha miezi yote', showLess: 'Onyesha miezi 12 ya kwanza tu',
      share: 'Makadirio ya mkopo wangu', perMonth: 'kwa mwezi',
      errAmount: 'Tafadhali andika kiasi unachotaka kukopa (namba tu, zaidi ya 0).',
      errRate: 'Tafadhali andika kiwango cha riba (0 au zaidi; hadi 300% kwa mwaka au 25% kwa mwezi).',
      errMonths: 'Tafadhali andika idadi ya miezi (namba kamili kuanzia 1 hadi 360).',
      errFees: 'Tafadhali andika ada (namba tu, 0 au zaidi), au acha 0.'
    }
  };

  function money(n) {
    var r = K.round(n, 0);
    return 'TSh ' + K.fmt(r === 0 ? 0 : r, 0);
  }

  // Annual rate (as a fraction) from the user's rate and its unit.
  function annualRate(rate, unit) { return unit === 'month' ? rate * 12 : rate; }

  // Equal monthly payment on a reducing balance. annual = nominal yearly rate as a fraction (0.15 = 15%).
  function reducingPayment(P, annual, n) {
    var r = annual / 12;
    if (n <= 0) return NaN;
    if (r === 0) return P / n;
    return P * r / (1 - Math.pow(1 + r, -n));
  }

  // input: { amount, rate (fraction), unit: 'year'|'month', months, method: 'reducing'|'flat', fees (TSh, optional) }
  function compute(input) {
    var P = input.amount, n = input.months, fees = input.fees || 0;
    var annual = annualRate(input.rate, input.unit);
    var flatInterest = P * annual * n / 12;
    var redPay = reducingPayment(P, annual, n);
    var redInterest = redPay * n - P;
    if (Math.abs(redInterest) < 1e-6) redInterest = 0;
    var method = input.method === 'flat' ? 'flat' : 'reducing';
    var payment = method === 'flat' ? (P + flatInterest) / n : redPay;
    var interest = method === 'flat' ? flatInterest : redInterest;
    var otherInterest = method === 'flat' ? redInterest : flatInterest;
    return {
      method: method, amount: P, months: n, annual: annual, fees: fees,
      payment: payment, interest: interest, total: P + interest + fees,
      otherInterest: otherInterest, difference: otherInterest - interest,
      flatEquivalent: method === 'flat' ? flatEquivalentRate(annual, n) : null
    };
  }

  // Month-by-month table. Rows: { month, payment, interest, principal, balance }.
  function schedule(input) {
    var c = compute(input), P = c.amount, n = c.months, rows = [], bal = P, r = c.annual / 12;
    var flatI = c.method === 'flat' ? c.interest / n : 0;
    for (var m = 1; m <= n; m++) {
      var i = c.method === 'flat' ? flatI : bal * r;
      var p = c.method === 'flat' ? P / n : c.payment - i;
      if (m === n) p = bal;                       // last month clears any rounding left over
      bal = bal - p;
      if (Math.abs(bal) < 1e-6) bal = 0;
      rows.push({ month: m, payment: p + i, interest: i, principal: p, balance: bal });
    }
    return rows;
  }

  // The yearly reducing-balance rate whose monthly payment equals the flat-rate payment (bisection).
  function flatEquivalentRate(annualFlat, n) {
    if (!(annualFlat > 0) || !(n > 0)) return annualFlat > 0 ? NaN : 0;
    var target = (1 + annualFlat * n / 12) / n;   // flat payment per 1 shilling borrowed
    var lo = 0, hi = 50;                           // 0% .. 5000% a year
    for (var k = 0; k < 200; k++) {
      var mid = (lo + hi) / 2;
      if (reducingPayment(1, mid, n) < target) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  function pct(x) { return K.fmt(x * 100, Math.abs(x * 100 - Math.round(x * 100)) < 0.05 ? 0 : 1) + '%'; }

  function lines(c, l) {
    var w = W[l] || W.en, a = [];
    a.push([c.method === 'flat' ? w.methodF : w.methodR, '']);
    a.push([w.amount, money(c.amount)]);
    a.push([w.months, K.fmt(c.months)]);
    a.push([w.interest, money(c.interest)]);
    if (c.fees) a.push([w.fees, money(c.fees)]);
    a.push([w.total, money(c.total), 'total']);
    if (c.annual > 0 && c.months > 1) {
      a.push([(c.method === 'flat' ? w.otherR : w.other), money(c.otherInterest) + ' (' + money(Math.abs(c.difference)) + ' ' + (c.difference > 0 ? w.more : w.less) + ')', 'note']);
    }
    if (c.method === 'flat' && c.flatEquivalent && isFinite(c.flatEquivalent) && c.months > 1) {
      a.push([w.flatEq, pct(c.flatEquivalent) + ' ' + w.perYear, 'note']);
    }
    return a;
  }

  function wire() {
    if (typeof document === 'undefined') return;
    var l = K.lang(), w = W[l] || W.en, form = K.$('#ck-form'), last = '', rows = [], showAll = false;
    if (!form) return;

    function drawTable() {
      var wrap = K.$('#loan-table'), btn = K.$('#loan-more');
      if (!wrap) return;
      var shown = showAll ? rows : rows.slice(0, 12);
      wrap.innerHTML = '<table><caption class="ck-cap">' + K.esc(w.tableNote) + '</caption><thead><tr><th>' + w.tMonth + '</th><th>' + w.tPay + '</th><th>' + w.tInt + '</th><th>' + w.tPrin + '</th><th>' + w.tBal + '</th></tr></thead><tbody>' +
        shown.map(function (r) {
          return '<tr><td>' + r.month + '</td><td>' + K.fmt(r.payment) + '</td><td>' + K.fmt(r.interest) + '</td><td>' + K.fmt(r.principal) + '</td><td>' + K.fmt(r.balance) + '</td></tr>';
        }).join('') + '</tbody></table>';
      btn.hidden = rows.length <= 12;
      btn.textContent = showAll ? w.showLess : w.showAll;
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var unit = K.$('#unit').value;
      var rateIn = K.$('#rate');
      rateIn.setAttribute('max', unit === 'month' ? '25' : '300');
      var amount = K.readField(K.$('#amount'));
      if (amount === 0) { amount = NaN; K.$('#amount').setAttribute('aria-invalid', 'true'); }
      var rate = K.readField(rateIn);
      var mIn = K.$('#months'), months = K.readField(mIn);
      if (!isNaN(months) && Math.floor(months) !== months) { months = NaN; mIn.setAttribute('aria-invalid', 'true'); }
      var fees = K.readField(K.$('#fees'));
      var msg = isNaN(amount) ? w.errAmount : isNaN(rate) ? w.errRate : isNaN(months) ? w.errMonths : isNaN(fees) ? w.errFees : '';
      K.$('#ck-error').textContent = msg;
      if (msg) { K.$('#ck-result').hidden = true; return; }
      var input = { amount: amount, rate: rate / 100, unit: unit, months: months, method: K.$('input[name="method"]:checked').value, fees: fees };
      var c = compute(input);
      rows = schedule(input); showAll = false;
      K.$('#ck-big').textContent = money(c.payment);
      K.$('#ck-lines').innerHTML = lines(c, l).map(function (x) {
        return '<li' + (x[2] === 'total' ? ' class="ck-total"' : x[2] === 'note' ? ' class="ck-note"' : '') + '><span>' + K.esc(x[0]) + '</span><b>' + K.esc(x[1]) + '</b></li>';
      }).join('');
      drawTable();
      last = w.share + ': ' + money(c.amount) + ', ' + K.fmt(c.months) + ' ' + (l === 'sw' ? 'miezi' : 'months') + ' → ' + money(c.payment) + ' ' + w.perMonth + '; ' + w.interest + ' ' + money(c.interest) + '; ' + w.total + ' ' + money(c.total);
      var canon = K.$('link[rel="canonical"]');
      K.$all('[data-ck-share]').forEach(function (a) { a.href = K.whatsappUrl(last, canon ? canon.href : location.href); });
      K.$('#ck-result').hidden = false;
    });
    K.$('#loan-more').addEventListener('click', function () { showAll = !showAll; drawTable(); });
    form.addEventListener('reset', function () {
      K.$('#ck-result').hidden = true; K.$('#ck-error').textContent = '';
      K.$all('input[aria-invalid]', form).forEach(function (x) { x.setAttribute('aria-invalid', 'false'); });
    });
    K.init({ shareText: function () { return last || document.title; }, emailSummary: function () { return last; } });
  }

  return { compute: compute, schedule: schedule, reducingPayment: reducingPayment, flatEquivalentRate: flatEquivalentRate, lines: lines, money: money, pct: pct, wire: wire, W: W, MAX_MONTHS: MAX_MONTHS };
});
