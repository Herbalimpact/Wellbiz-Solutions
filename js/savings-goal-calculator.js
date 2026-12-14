/*!
 * savings-goal-calculator.js — savings goal calculator (Wellbiz Solutions).
 * Needs calc-kit.js (window.CalcKit in the browser, require() in Node for tests).
 * compute() and periodsBetween() are pure and tested in savings-goal-calculator.test.js.
 * Formula (checked 2026-12-14): future value of an ordinary annuity FV = PMT × ((1 + i)^n − 1) ÷ i
 *   (OpenStax Principles of Finance 2e, 8.2 Annuities), solved for PMT:
 *   PMT = (goal − saved × (1 + i)^n) × i ÷ ((1 + i)^n − 1); with no interest PMT = (goal − saved) ÷ n.
 *   Deposits at the end of each period; i = yearly rate ÷ 12 (monthly plan) or ÷ 52 (weekly plan).
 *   TRA withholding tax on interest: 10% (tra.go.tz/page/withholding-tax), so users enter the rate after tax.
 */
(function (root, factory) {
  var K = (typeof module === 'object' && module.exports) ? require('./calc-kit.js') : root.CalcKit;
  var api = factory(K);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.SavingsGoalCalc = api; api.wire(); }
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';

  var W = {
    en: {
      goal: 'Your savings goal', saved: 'Already saved', left: 'Still to save',
      time: 'Time to your goal', monthly: 'Save each month', weekly: 'Save each week', daily: 'About per day',
      putIn: 'Your own money in total (monthly plan)', interest: 'Interest earned (monthly plan)',
      grows: 'What you already saved grows to', rate: 'Interest a year (after tax)',
      bigLabel: 'You need to save', perMonth: ' a month', perWeek: ' a week',
      months: ' months', month: ' month', weeks: ' weeks', week: ' week', days: ' days', and: ' (', close: ')',
      reached: 'You have already saved enough to reach this goal. Well done!',
      growsNote: 'With the interest rate you entered, the money you already saved grows to your goal by itself. You do not need to add more, as long as the rate holds.',
      weeklyOnly: 'Your date is less than a month away, so only a weekly plan is shown.',
      share: 'My savings plan (Wellbiz savings goal calculator)',
      errGoal: 'Please enter a savings goal above 0.',
      errSaved: 'Please enter the amount already saved (0 or more), or leave the box empty.',
      errRate: 'Please enter an interest rate between 0% and 50% a year, or leave it at 0.',
      errDate: 'Please choose the date you want to reach your goal.',
      errPast: 'Please choose a date at least one week from today.',
      errFar: 'Please choose a date within 40 years from today.'
    },
    sw: {
      goal: 'Lengo lako la akiba', saved: 'Ulichokwisha weka akiba', left: 'Kinachobaki kuweka',
      time: 'Muda hadi kufikia lengo', monthly: 'Weka akiba kila mwezi', weekly: 'Weka akiba kila wiki', daily: 'Karibu kwa siku',
      putIn: 'Jumla ya pesa zako mwenyewe (mpango wa mwezi)', interest: 'Riba (interest) utakayopata (mpango wa mwezi)',
      grows: 'Akiba uliyonayo itakua hadi', rate: 'Riba (interest) kwa mwaka (baada ya kodi)',
      bigLabel: 'Unahitaji kuweka akiba', perMonth: ' kwa mwezi', perWeek: ' kwa wiki',
      months: '', month: '', weeks: '', week: '', days: '', and: ' (', close: ')',
      reached: 'Tayari umeweka akiba ya kutosha kufikia lengo hili. Hongera!',
      growsNote: 'Kwa kiwango cha riba (interest) ulichoandika, akiba uliyonayo itakua hadi kufikia lengo yenyewe. Huhitaji kuongeza, ilimradi kiwango hicho kibaki.',
      weeklyOnly: 'Tarehe yako ni chini ya mwezi mmoja kutoka leo, kwa hiyo tunaonyesha mpango wa kila wiki tu.',
      share: 'Mpango wangu wa akiba, kikokotoo (calculator) cha Wellbiz',
      errGoal: 'Tafadhali andika lengo la akiba lililo juu ya 0.',
      errSaved: 'Tafadhali andika kiasi ulichokwisha weka akiba (0 au zaidi), au acha kisanduku kitupu.',
      errRate: 'Tafadhali andika kiwango cha riba (interest) kati ya 0% na 50% kwa mwaka, au acha 0.',
      errDate: 'Tafadhali chagua tarehe unayotaka kufikia lengo lako.',
      errPast: 'Tafadhali chagua tarehe iliyo angalau wiki moja kuanzia leo.',
      errFar: 'Tafadhali chagua tarehe isiyozidi miaka 40 kuanzia leo.'
    }
  };

  function ok(n, min, max) { return typeof n === 'number' && isFinite(n) && n >= min && n <= (max === undefined ? Infinity : max); }

  // Whole calendar months, whole weeks and days from `from` to `to` (both 'YYYY-MM-DD' or Date, local dates).
  function parseDate(d) {
    if (d instanceof Date) return new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || ''));
    if (!m) return null;
    var x = new Date(+m[1], +m[2] - 1, +m[3]);
    return (x.getMonth() === +m[2] - 1) ? x : null;
  }
  function periodsBetween(from, to) {
    var a = parseDate(from), b = parseDate(to);
    if (!a || !b) return null;
    var days = Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);
    var months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
    if (b.getDate() < a.getDate()) {
      // 31 Jan -> 28 Feb counts as a full month: the target is the last day of its month.
      var lastDay = new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate();
      if (!(b.getDate() === lastDay)) months -= 1;
    }
    return { days: days, weeks: Math.floor(days / 7), months: Math.max(0, months) };
  }

  // Payment per period to grow `saved` to `goal` in n periods at rate i per period (deposits at the end of each period).
  function payment(goal, saved, i, n) {
    if (n <= 0) return null;
    if (i === 0) return Math.max(0, (goal - saved) / n);
    var g = Math.pow(1 + i, n);
    var need = goal - saved * g;
    return need <= 0 ? 0 : need * i / (g - 1);
  }

  // input: { goal, saved (default 0), rate (% a year, default 0), months, weeks, days }
  function compute(input) {
    var goal = input.goal;
    if (!ok(goal, 0) || goal === 0) return { error: 'errGoal' };
    var saved = input.saved === undefined || input.saved === null ? 0 : input.saved;
    if (!ok(saved, 0)) return { error: 'errSaved' };
    var rate = input.rate === undefined || input.rate === null ? 0 : input.rate;
    if (!ok(rate, 0, 50)) return { error: 'errRate' };
    var months = input.months, weeks = input.weeks, days = input.days;
    if (!ok(days, -Infinity) || !ok(weeks, -Infinity) || !ok(months, -Infinity)) return { error: 'errDate' };
    if (days < 7 || weeks < 1) return { error: 'errPast' };
    if (days > 40 * 366) return { error: 'errFar' };

    var r = { goal: goal, saved: saved, rate: rate, months: months, weeks: weeks, days: days,
      left: Math.max(0, goal - saved), status: 'plan', monthly: null, weekly: null, daily: null,
      putIn: null, interest: null, grows: null };
    if (saved >= goal) { r.status = 'reached'; return r; }
    var im = rate / 100 / 12, iw = rate / 100 / 52;
    r.weekly = payment(goal, saved, iw, weeks);
    r.daily = r.left / days;
    if (months >= 1) {
      r.monthly = payment(goal, saved, im, months);
      r.putIn = r.monthly * months;
      r.grows = saved * Math.pow(1 + im, months);
      r.interest = Math.max(0, goal - saved - r.putIn);
      if (r.monthly === 0) { r.interest = r.grows - saved; r.status = 'grows'; }
    } else {
      r.status = r.weekly === 0 ? 'grows' : 'weeklyOnly';
    }
    return r;
  }

  function money(n) {
    var v = K.round(n, 0);
    if (Math.abs(v) < 0.5) v = 0;
    return (v < 0 ? '−' : '') + 'TSh ' + K.fmt(Math.abs(v), 0);
  }
  function pct(x) { return K.fmt(x, Math.abs(x - Math.round(x)) < 1e-9 ? 0 : 2).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') + '%'; }
  function count(n, l, one, many, swWord) {
    if (l === 'sw') return swWord + ' ' + K.fmt(n);
    return K.fmt(n) + (n === 1 ? one : many);
  }
  function timeText(r, l) {
    var w = W[l] || W.en;
    var m = count(r.months, l, w.month, w.months, 'miezi'), wk = count(r.weeks, l, w.week, w.weeks, 'wiki'), d = count(r.days, l, ' day', w.days, 'siku');
    return (r.months >= 1 ? m + w.and + wk + ', ' + d + w.close : wk + w.and + d + w.close);
  }

  function lines(r, l) {
    var w = W[l] || W.en, a = [];
    a.push([w.goal, money(r.goal)]);
    if (r.saved > 0) a.push([w.saved, money(r.saved)]);
    a.push([w.left, money(r.left)]);
    a.push([w.time, timeText(r, l)]);
    if (r.rate > 0) a.push([w.rate, pct(r.rate)]);
    if (r.status === 'reached') return a;
    if (r.monthly !== null) a.push([w.monthly, money(r.monthly), 'total']);
    a.push([w.weekly, money(r.weekly), 'total']);
    if (r.status !== 'grows') a.push([w.daily, money(r.daily)]);
    if (r.monthly !== null) {
      if (r.saved > 0 && r.rate > 0) a.push([w.grows, money(r.grows)]);
      a.push([w.putIn, money(r.saved + r.putIn)]);
      if (r.rate > 0) a.push([w.interest, money(r.interest)]);
    }
    return a;
  }

  function big(r, l) {
    var w = W[l] || W.en;
    if (r.status === 'reached') return l === 'sw' ? 'Lengo limefikiwa' : 'Goal reached';
    if (r.monthly !== null) return money(r.monthly) + w.perMonth;
    return money(r.weekly) + w.perWeek;
  }

  /* ---------- browser ---------- */
  function isoDate(d) {
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function defaultDate() { var t = new Date(); return isoDate(new Date(t.getFullYear() + 1, t.getMonth(), t.getDate())); }

  function wire() {
    if (typeof document === 'undefined') return;
    var l = K.lang(), w = W[l] || W.en, form = K.$('#ck-form'), last = '';
    if (!form) return;
    var dateBox = K.$('#target-date');
    if (!dateBox.value) dateBox.value = defaultDate();
    dateBox.min = isoDate(new Date(Date.now() + 7 * 86400000));

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var savedBox = K.$('#saved'), saved = 0;
      if (savedBox.value.trim() !== '') saved = K.readField(savedBox); else savedBox.setAttribute('aria-invalid', 'false');
      var rateBox = K.$('#rate'), rate = 0;
      if (rateBox.value.trim() !== '') rate = K.readField(rateBox); else rateBox.setAttribute('aria-invalid', 'false');
      var p = periodsBetween(new Date(), dateBox.value);
      var r = compute({ goal: K.readField(K.$('#goal')), saved: saved, rate: rate,
        months: p ? p.months : NaN, weeks: p ? p.weeks : NaN, days: p ? p.days : NaN });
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
      note.textContent = r.status === 'reached' ? w.reached : r.status === 'grows' ? w.growsNote : r.status === 'weeklyOnly' ? w.weeklyOnly : '';
      note.hidden = note.textContent === '';
      last = w.share + ': ' + w.goal + ' ' + money(r.goal) + '; ' + w.time + ' ' + timeText(r, l) +
        (r.status === 'reached' ? '' : (r.monthly !== null ? '; ' + w.monthly + ' ' + money(r.monthly) : '') + '; ' + w.weekly + ' ' + money(r.weekly));
      var canon = K.$('link[rel="canonical"]');
      K.$all('[data-ck-share]').forEach(function (a) { a.href = K.whatsappUrl(last, canon ? canon.href : location.href); });
      K.$('#ck-result').hidden = false;
    });
    form.addEventListener('reset', function () {
      K.$('#ck-result').hidden = true; K.$('#ck-error').textContent = '';
      K.$all('input[aria-invalid]', form).forEach(function (x) { x.setAttribute('aria-invalid', 'false'); });
      setTimeout(function () { dateBox.value = defaultDate(); }, 0);
    });
    K.init({ shareText: function () { return last || document.title; }, emailSummary: function () { return last; } });
  }

  return { compute: compute, periodsBetween: periodsBetween, payment: payment, lines: lines, big: big, money: money, wire: wire, W: W };
});
