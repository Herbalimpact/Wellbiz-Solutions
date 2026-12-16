/*!
 * rent-to-own-calculator.js — free, basic rent-to-own calculator (Wellbiz Solutions).
 * Needs calc-kit.js (window.CalcKit in the browser, require() in Node for tests).
 * compute() is pure.
 * Rule (checked 2026-12-16): rent this month = full rent × (1 − share of the house owned).
 *   Same idea as a diminishing partnership (HMRC VATFIN8400: as the bank's share falls, so does the rent)
 *   and UK shared ownership (GOV.UK: buy more shares and the rent goes down).
 *   Plan A: the extra payment is fixed, so the total falls each month.
 *   Plan B: the total payment is fixed, so more of it buys the house each month.
 *   The last payment only covers what is left. Plans longer than 30 years are not shown.
 */
(function (root, factory) {
  var K = (typeof module === 'object' && module.exports) ? require('./calc-kit.js') : root.CalcKit;
  var api = factory(K);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.RentToOwnCalc = api; api.wire(); }
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';

  var MAX_MONTHS = 360;

  var W = {
    en: {
      bigLabel: 'You own the whole house after',
      first: 'First month in total', firstRent: 'First month: rent', firstShare: 'First month: buys your share',
      last: 'Last payment', year1: 'Share you own after 12 months',
      rent: 'Total rent paid', house: 'Paid for the house', total: 'Total paid over the plan',
      noteA: 'Your extra payment stays the same, and your total payment falls a little every month.',
      noteB: 'Your total payment stays the same. As the rent falls, more of it goes into buying the house.',
      cap: 'Your first year, month by month', capShort: 'Your plan, month by month',
      th: ['Month', 'You own at start', 'Rent', 'Buys your share', 'Total'],
      share: 'My rent-to-own plan (Wellbiz rent-to-own calculator)', value: 'House value', full: 'Full rent', own: 'Time to own the house',
      errValue: 'Please enter a house value above 0.',
      errRent: 'Please enter a full monthly rent above 0.',
      errExtra: 'Please enter an extra payment above 0. Without it you never buy a share of the house.',
      errTotal: 'The total payment must be higher than the full rent. If not, nothing is left to buy the house.',
      errLong: 'With these numbers it takes more than 30 years to own the house. Try a higher monthly payment.'
    },
    sw: {
      bigLabel: 'Utamiliki nyumba yote baada ya',
      first: 'Jumla ya mwezi wa kwanza', firstRent: 'Mwezi wa kwanza: kodi (rent)', firstShare: 'Mwezi wa kwanza: kununua sehemu (share) yako',
      last: 'Malipo ya mwisho', year1: 'Sehemu (share) unayomiliki baada ya miezi 12',
      rent: 'Jumla ya kodi (rent) utakayolipa', house: 'Utakayolipa kununua nyumba', total: 'Jumla ya malipo yote',
      noteA: 'Nyongeza (extra) haibadiliki, na jumla unayolipa inapungua kidogo kila mwezi.',
      noteB: 'Jumla unayolipa haibadiliki. Kodi (rent) ikishuka, pesa nyingi zaidi zinakwenda kununua nyumba.',
      cap: 'Mwaka wako wa kwanza, mwezi kwa mwezi', capShort: 'Mpango wako, mwezi kwa mwezi',
      th: ['Mwezi', 'Unamiliki mwanzoni', 'Kodi (rent)', 'Kununua sehemu (share)', 'Jumla'],
      share: 'Mpango wangu wa kupanga hadi kumiliki (rent-to-own), kikokotoo (calculator) cha Wellbiz', value: 'Thamani ya nyumba', full: 'Kodi (rent) kamili', own: 'Muda wa kumiliki nyumba',
      errValue: 'Tafadhali andika thamani ya nyumba iliyo juu ya 0.',
      errRent: 'Tafadhali andika kodi (rent) kamili ya mwezi iliyo juu ya 0.',
      errExtra: 'Tafadhali andika nyongeza (extra) iliyo juu ya 0. Bila nyongeza hununui sehemu yoyote ya nyumba.',
      errTotal: 'Jumla unayolipa lazima izidi kodi (rent) kamili. Isipozidi, hakuna pesa inayobaki ya kununua nyumba.',
      errLong: 'Kwa namba hizi itachukua zaidi ya miaka 30 kumiliki nyumba. Jaribu malipo makubwa zaidi ya kila mwezi.'
    }
  };

  function pos(n) { return typeof n === 'number' && isFinite(n) && n > 0; }

  // input: { value, rent, mode: 'extra' | 'total', pay, deposit (default 0; not on the page, used to test against the paid kit) }
  function compute(input) {
    var value = input.value, full = input.rent, pay = input.pay, isTotal = input.mode === 'total';
    if (!pos(value)) return { error: 'errValue' };
    if (!pos(full)) return { error: 'errRent' };
    if (!pos(pay)) return { error: isTotal ? 'errTotal' : 'errExtra' };
    var deposit = input.deposit || 0, left = value - deposit, tiny = value * 1e-9;
    if (isTotal && pay <= full * left / value) return { error: 'errTotal' };
    var rows = [], totalRent = 0;
    while (left > tiny) {
      if (rows.length >= MAX_MONTHS) return { error: 'errLong' };
      var rent = full * left / value;
      var share = Math.min(isTotal ? pay - rent : pay, left);
      if (left - share <= tiny) share = left;
      rows.push({ month: rows.length + 1, ownedStart: 1 - left / value, rent: rent, share: share, total: rent + share });
      totalRent += rent;
      left -= share;
      rows[rows.length - 1].ownedEnd = 1 - left / value;
    }
    return { value: value, full: full, mode: isTotal ? 'total' : 'extra', pay: pay, months: rows.length, rows: rows,
      totalRent: totalRent, totalPaid: totalRent + value };
  }

  function money(n) { return 'TSh ' + K.fmt(n, 0); }
  function pct(x) { return K.fmt(x * 100, 1).replace(/\.0$/, '') + '%'; }
  function timeText(m, l) {
    var y = Math.floor(m / 12), r = m % 12;
    if (l === 'sw') {
      var s = (m === 1 ? 'mwezi ' : 'miezi ') + m;
      if (!y) return s;
      return s + ' (' + (y === 1 ? 'mwaka ' : 'miaka ') + y + (r ? ' na ' + (r === 1 ? 'mwezi ' : 'miezi ') + r : '') + ')';
    }
    var e = m + (m === 1 ? ' month' : ' months');
    if (!y) return e;
    return e + ' (' + y + (y === 1 ? ' year' : ' years') + (r ? ' ' + r + (r === 1 ? ' month' : ' months') : '') + ')';
  }

  function lines(r, l) {
    var w = W[l] || W.en, a = r.rows[0], z = r.rows[r.rows.length - 1], out = [
      [w.firstRent, money(a.rent)], [w.firstShare, money(a.share)], [w.first, money(a.total), 'total']
    ];
    if (r.months > 12) out.push([w.year1, pct(r.rows[11].ownedEnd)]);
    if (r.months > 1) out.push([w.last, money(z.total)]);
    out.push([w.rent, money(r.totalRent)], [w.house, money(r.value)], [w.total, money(r.totalPaid), 'total']);
    return out;
  }

  function table(r, l) {
    var w = W[l] || W.en;
    return '<table><caption>' + K.esc(r.months > 12 ? w.cap : w.capShort) + '</caption><thead><tr>' +
      w.th.map(function (h) { return '<th scope="col">' + K.esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      r.rows.slice(0, 12).map(function (x) {
        return '<tr><td>' + x.month + '</td><td>' + pct(x.ownedStart) + '</td><td>' + K.fmt(x.rent) + '</td><td>' + K.fmt(x.share) + '</td><td>' + K.fmt(x.total) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  /* ---------- browser ---------- */
  function wire() {
    if (typeof document === 'undefined') return;
    var l = K.lang(), w = W[l] || W.en, form = K.$('#ck-form'), last = '';
    if (!form) return;
    function mode() { var m = K.$('input[name="mode"]:checked'); return m ? m.value : 'extra'; }
    function showMode() {
      K.$('#f-extra').hidden = mode() !== 'extra';
      K.$('#f-total').hidden = mode() !== 'total';
    }
    function clear() { K.$('#ck-result').hidden = true; K.$('#ck-error').textContent = ''; }
    K.$all('input[name="mode"]').forEach(function (x) { x.addEventListener('change', function () { showMode(); clear(); }); });
    showMode();

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var m = mode(), box = K.$('#' + m);
      var r = compute({ value: K.readField(K.$('#value')), rent: K.readField(K.$('#rent')), mode: m, pay: K.readField(box) });
      if (r.error) {
        if (r.error === 'errTotal' || r.error === 'errLong' || r.error === 'errExtra') box.setAttribute('aria-invalid', 'true');
        K.$('#ck-error').textContent = w[r.error];
        K.$('#ck-result').hidden = true;
        return;
      }
      K.$('#ck-error').textContent = '';
      K.$('#ck-big-label').textContent = w.bigLabel;
      K.$('#ck-big').textContent = timeText(r.months, l);
      K.$('#ck-note').textContent = r.mode === 'total' ? w.noteB : w.noteA;
      K.$('#ck-lines').innerHTML = lines(r, l).map(function (x) {
        return '<li' + (x[2] === 'total' ? ' class="ck-total"' : '') + '><span>' + K.esc(x[0]) + '</span><b>' + K.esc(x[1]) + '</b></li>';
      }).join('');
      K.$('#ck-table').innerHTML = table(r, l);
      last = w.share + ': ' + w.value + ' ' + money(r.value) + '; ' + w.full + ' ' + money(r.full) + '; ' + w.first + ' ' + money(r.rows[0].total) +
        '; ' + w.own + ': ' + timeText(r.months, l) + '; ' + w.rent + ' ' + money(r.totalRent);
      K.$('#ck-result').hidden = false;
    });
    form.addEventListener('reset', function () {
      clear();
      K.$all('input[aria-invalid]', form).forEach(function (x) { x.setAttribute('aria-invalid', 'false'); });
      setTimeout(showMode, 0);
    });
    K.init({ shareText: function () { return last || document.title; }, emailSummary: function () { return last; } });
  }

  return { compute: compute, lines: lines, table: table, timeText: timeText, pct: pct, money: money, wire: wire, W: W };
});
