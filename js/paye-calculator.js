/*!
 * paye-calculator.js — Tanzania PAYE / take-home pay calculator (Wellbiz Solutions).
 * Needs calc-kit.js (window.CalcKit in the browser, require() in Node for tests).
 * compute() is pure and tested in paye-calculator.test.js.
 */
(function (root, factory) {
  var K = (typeof module === 'object' && module.exports) ? require('./calc-kit.js') : root.CalcKit;
  var api = factory(K);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.PayeCalc = api; api.wire(); }
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';

  var W = {
    en: {
      gross: 'Gross salary', pension: 'Pension (NSSF / PSSSF), your share', taxable: 'Income that is taxed',
      paye: 'PAYE (income tax)', net: 'Take-home pay', perYear: 'Take-home pay per year', rate: 'Your top tax rate',
      erHead: 'Cost to the employer', erPension: 'Employer pension share', sdl: 'SDL (skills levy, 10+ staff)',
      wcf: 'WCF (workers compensation)', erTotal: 'Total cost of this job per month', none: 'none',
      share: 'My salary after PAYE (Tanzania)', err: 'Please enter a monthly salary of 0 or more (numbers only).',
      errStaff: 'Please enter the number of employees (0 or more).'
    },
    sw: {
      gross: 'Mshahara kamili', pension: 'Pensheni (NSSF / PSSSF), sehemu yako', taxable: 'Kiasi kinachotozwa kodi',
      paye: 'PAYE (kodi ya mshahara)', net: 'Mshahara unaopokea mkononi', perYear: 'Unachopokea kwa mwaka', rate: 'Kiwango chako cha juu cha kodi',
      erHead: 'Gharama kwa mwajiri', erPension: 'Sehemu ya pensheni ya mwajiri', sdl: 'SDL (tozo ya ujuzi, wafanyakazi 10+)',
      wcf: 'WCF (mfuko wa fidia kwa wafanyakazi)', erTotal: 'Gharama yote ya kazi hii kwa mwezi', none: 'hakuna',
      share: 'Hesabu ya mshahara wangu baada ya PAYE', err: 'Tafadhali andika mshahara wa mwezi (namba tu, 0 au zaidi).',
      errStaff: 'Tafadhali andika idadi ya wafanyakazi (0 au zaidi).'
    }
  };

  // input: { gross, pensionRate (0, 0.05 or 0.10), employer (bool), employees }
  function compute(input) {
    var rate = input.pensionRate;
    var noPension = rate === 0;
    var emp = K.netPay(input.gross, { nssfRate: rate });
    var out = {
      gross: emp.gross, pension: emp.nssf, taxable: emp.taxable, paye: emp.paye, net: emp.net,
      netYear: emp.net * 12, topRate: K.TZ.payeBands[emp.band].rate
    };
    if (input.employer) {
      var er = K.employerCost(input.gross, { nssfRate: rate, employees: input.employees || 0, pension: !noPension });
      out.employer = er;
    }
    return out;
  }

  function lines(r, l) {
    var w = W[l] || W.en, f = K.tsh;
    var a = [
      [w.gross, f(r.gross)],
      [w.pension, '− ' + f(r.pension)],
      [w.taxable, f(r.taxable)],
      [w.paye, '− ' + f(r.paye)],
      [w.net, f(r.net), 'total'],
      [w.perYear, f(r.netYear)],
      [w.rate, Math.round(r.topRate * 100) + '%']
    ];
    if (r.employer) {
      a.push([w.erHead, '', 'head']);
      a.push([w.erPension, f(r.employer.nssfEmployer)]);
      a.push([w.sdl, r.employer.sdl ? f(r.employer.sdl) : w.none]);
      a.push([w.wcf, f(r.employer.wcf)]);
      a.push([w.erTotal, f(r.employer.total), 'total']);
    }
    return a;
  }

  function wire() {
    if (typeof document === 'undefined') return;
    var l = K.lang(), w = W[l] || W.en, form = K.$('#ck-form'), last = '';
    if (!form) return;
    var erBox = K.$('#er-box'), erCheck = K.$('#employer');
    var syncEr = function () { erBox.hidden = !erCheck.checked; };
    erCheck.addEventListener('change', syncEr); syncEr();

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var gross = K.readField(K.$('#gross'));
      var staffInput = K.$('#staff');
      var staff = erCheck.checked ? K.readField(staffInput) : 0;
      if (!erCheck.checked) staffInput.setAttribute('aria-invalid', 'false');
      var msg = isNaN(gross) ? w.err : (isNaN(staff) ? w.errStaff : '');
      K.$('#ck-error').textContent = msg;
      if (msg) { K.$('#ck-result').hidden = true; return; }
      var r = compute({ gross: gross, pensionRate: Number(K.$('#pension').value), employer: erCheck.checked, employees: staff });
      K.$('#ck-big').textContent = K.tsh(r.net);
      K.$('#ck-lines').innerHTML = lines(r, l).map(function (x) {
        if (x[2] === 'head') return '<li class="ck-head"><span><strong>' + K.esc(x[0]) + '</strong></span></li>';
        return '<li' + (x[2] === 'total' ? ' class="ck-total"' : '') + '><span>' + K.esc(x[0]) + '</span><b>' + K.esc(x[1]) + '</b></li>';
      }).join('');
      last = w.share + ': ' + w.gross + ' ' + K.tsh(r.gross) + ' → ' + w.net + ' ' + K.tsh(r.net) + ' (PAYE ' + K.tsh(r.paye) + ')';
      var canon = K.$('link[rel="canonical"]');
      K.$all('[data-ck-share]').forEach(function (a) { a.href = K.whatsappUrl(last, canon ? canon.href : location.href); });
      K.$('#ck-result').hidden = false;
    });
    form.addEventListener('reset', function () {
      K.$('#ck-result').hidden = true; K.$('#ck-error').textContent = '';
      setTimeout(syncEr, 0);
    });
    K.init({ shareText: function () { return last || document.title; }, emailSummary: function () { return last; } });
  }

  return { compute: compute, lines: lines, wire: wire, W: W };
});
