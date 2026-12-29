// Kindline Care Foundation — client app v1.6.1 (external so CSP script-src 'self')
(function () {
  'use strict';
  document.documentElement.classList.add('js');
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Mobile drawer */
  var mb = document.querySelector('.menuBtn'), dr = document.querySelector('.drawer');
  if (mb && dr) {
    mb.addEventListener('click', function () {
      var o = dr.classList.toggle('open');
      mb.setAttribute('aria-expanded', o);
      mb.setAttribute('aria-label', o ? 'Close menu' : 'Open menu');
    });
    document.addEventListener('click', function (e) {
      if (dr.classList.contains('open') && !e.target.closest('header.site')) {
        dr.classList.remove('open'); mb.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && dr.classList.contains('open')) {
        dr.classList.remove('open'); mb.setAttribute('aria-expanded', 'false'); mb.focus();
      }
    });
  }

  /* Associate labels with their fields */
  document.querySelectorAll('label:not([for])').forEach(function (l, i) {
    var f = l.parentElement && l.parentElement.querySelector('input,textarea,select');
    if (f && f.type !== 'hidden' && f.type !== 'checkbox') {
      if (!f.id) f.id = 'f-' + i + '-' + (f.name || 'field');
      l.setAttribute('for', f.id);
    }
  });

  /* Confirm-before-submit (replaces inline onsubmit handlers) */
  document.querySelectorAll('form[data-confirm]').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      if (!window.confirm(form.getAttribute('data-confirm'))) e.preventDefault();
    });
  });

  /* Reveal on scroll */
  var rv = document.querySelectorAll('.rv');
  if ('IntersectionObserver' in window && rv.length && !reduced) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: .04, rootMargin: '0px 0px 10% 0px' });
    rv.forEach(function (el) { io.observe(el); });
    setTimeout(function () { rv.forEach(function (el) { el.classList.add('in'); }); }, 2000);
  } else {
    rv.forEach(function (el) { el.classList.add('in'); });
  }

  /* Toasts (deduped by message) */
  var seenToasts = {};
  function toast(message, kind) {
    if (!message || seenToasts[message]) return;
    seenToasts[message] = true;
    var wrap = document.querySelector('.toastWrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'toastWrap';
      wrap.setAttribute('aria-live', 'polite');
      document.body.appendChild(wrap);
    }
    var t = document.createElement('div');
    t.className = 'toast' + (kind === 'update' ? ' toastUpdate' : '');
    t.setAttribute('role', 'status');
    var span = document.createElement('span');
    span.textContent = message;
    t.appendChild(span);
    if (kind === 'update') {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Reload';
      btn.addEventListener('click', function () { window.location.reload(); });
      t.appendChild(btn);
    }
    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'toastClose';
    close.setAttribute('aria-label', 'Dismiss');
    close.textContent = '×';
    close.addEventListener('click', function () { t.remove(); });
    t.appendChild(close);
    wrap.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('in'); });
    if (kind !== 'update') setTimeout(function () { t.classList.remove('in'); setTimeout(function () { t.remove(); }, 350); }, 6000);
  }
  document.querySelectorAll('[data-toast]').forEach(function (el) {
    var msg = el.getAttribute('data-toast');
    // Admin ?msg= toasts: only once per distinct URL per tab session.
    try {
      var key = 'kc-toast:' + location.pathname + location.search;
      if (el.hasAttribute('data-toast-once') && sessionStorage.getItem(key)) return;
      if (el.hasAttribute('data-toast-once')) sessionStorage.setItem(key, '1');
    } catch (e) { /* storage unavailable */ }
    toast(msg);
  });

  /* Friends presets + crypto idempotency key */
  var amount = document.getElementById('amount');
  document.querySelectorAll('.presets button').forEach(function (b) {
    b.addEventListener('click', function () {
      if (amount) amount.value = b.dataset.amt;
      document.querySelectorAll('.presets button').forEach(function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      if (amount) amount.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });
  /* Friends gateway choice: phone is required only for Lenco */
  var gatewayRadios = document.querySelectorAll('input[name="gateway"]');
  var phoneInput = document.querySelector('#donateForm input[name="phone"]');
  function syncPhoneRequired() {
    if (!phoneInput || !gatewayRadios.length) return;
    var chosen = document.querySelector('input[name="gateway"]:checked');
    phoneInput.required = !!(chosen && chosen.value === 'lenco');
  }
  gatewayRadios.forEach(function (r) { r.addEventListener('change', syncPhoneRequired); });
  syncPhoneRequired();
  var idem = document.getElementById('idem');
  if (idem) {
    if (window.crypto && crypto.randomUUID) idem.value = crypto.randomUUID();
    else if (window.crypto && crypto.getRandomValues) {
      var bytes = new Uint8Array(16); crypto.getRandomValues(bytes);
      idem.value = Array.from(bytes, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    }
  }

  /* Public form input preservation (sessionStorage, never passwords) */
  var PRESERVE = ['/contact', '/volunteer', '/subscribe', '/friends', '/donate'];
  function formActionPath(form) {
    try { return new URL(form.action, location.href).pathname.replace(/\/+$/, '') || '/'; } catch (e) { return ''; }
  }
  document.querySelectorAll('form').forEach(function (form) {
    var action = formActionPath(form);
    if (PRESERVE.indexOf(action) === -1) return;
    var key = 'kc-form:' + action;
    var fields = Array.from(form.querySelectorAll('input,textarea,select')).filter(function (f) {
      return f.name && f.type !== 'password' && f.type !== 'hidden' && f.name !== 'website';
    });
    try {
      var saved = JSON.parse(sessionStorage.getItem(key) || '{}');
      fields.forEach(function (f) { if (saved[f.name] != null && !f.value) f.value = saved[f.name]; });
    } catch (e) { /* ignore */ }
    form.addEventListener('input', function () {
      try {
        var data = {};
        fields.forEach(function (f) { data[f.name] = f.value; });
        sessionStorage.setItem(key, JSON.stringify(data));
      } catch (e) { /* ignore */ }
    });
  });
  document.querySelectorAll('[data-clear-form]').forEach(function (el) {
    try { sessionStorage.removeItem('kc-form:' + el.getAttribute('data-clear-form')); } catch (e) { /* ignore */ }
  });

  /* Rolling count-up for real impact stats */
  var counters = document.querySelectorAll('[data-count]');
  function animateCount(el) {
    var target = parseFloat(el.getAttribute('data-count'));
    var prefix = el.getAttribute('data-count-prefix') || '';
    var suffix = el.getAttribute('data-count-suffix') || '';
    var decimals = parseInt(el.getAttribute('data-count-decimals') || '0', 10);
    if (!isFinite(target) || reduced) return; // final value already rendered
    var start = null, dur = 1400;
    function frame(ts) {
      if (!start) start = ts;
      var p = Math.min(1, (ts - start) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      var val = target * eased;
      el.textContent = prefix + val.toLocaleString('en-GB', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix;
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  if (counters.length && 'IntersectionObserver' in window && !reduced) {
    var cio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { animateCount(e.target); cio.unobserve(e.target); } });
    }, { threshold: .4 });
    counters.forEach(function (el) { cio.observe(el); });
  }

  /* Print buttons (legal policies) */
  document.querySelectorAll('[data-print]').forEach(function (b) {
    b.addEventListener('click', function () { window.print(); });
  });

  /* Donation status: poll while a mobile-money gift is pending approval */
  var donBox = document.querySelector('[data-donate-ref]');
  if (donBox) {
    var donRef = donBox.getAttribute('data-donate-ref');
    var donMsg = donBox.querySelector('[data-donate-status]');
    var donTries = 0;
    var donPoll = function () {
      donTries++;
      fetch('/api/donate/' + encodeURIComponent(donRef) + '/status', { headers: { accept: 'application/json' }, cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (!d) return;
          if (d.status === 'successful') {
            if (donMsg) donMsg.textContent = 'Your gift has been received — thank you. Reference ' + donRef + '.';
            toast('Gift received — thank you.');
          } else if (d.status === 'failed') {
            if (donMsg) donMsg.textContent = 'That payment was not completed and nothing was charged. You can try again on the Friends page or use bank transfer.';
          } else if (donTries < 40) setTimeout(donPoll, 5000);
          else if (donMsg) donMsg.textContent = 'Still waiting for confirmation. Keep your reference ' + donRef + ' and contact us if the prompt does not arrive.';
        })
        .catch(function () { if (donTries < 40) setTimeout(donPoll, 5000); });
    };
    setTimeout(donPoll, 4000);
  }

  /* Service worker */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').catch(function () { /* offline support is progressive */ });
    });
  }

  /* New-version prompt: poll health, toast instead of hard refresh */
  var meta = document.querySelector('meta[name="app-version"]');
  var currentVersion = meta ? meta.getAttribute('content') : '';
  var updateShown = false;
  function checkVersion() {
    if (!currentVersion || updateShown || document.hidden) return;
    fetch('/api/health', { headers: { accept: 'application/json' }, cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (data && data.version && data.version !== currentVersion) {
          updateShown = true;
          toast('New version available — Reload', 'update');
        }
      })
      .catch(function () { /* offline: try again next tick */ });
  }
  if (currentVersion) {
    setTimeout(function () { checkVersion(); setInterval(checkVersion, 60000); }, 15000);
    window.addEventListener('focus', checkVersion);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) checkVersion(); });
    window.addEventListener('online', checkVersion);
  }
})();
