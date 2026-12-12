/* Kindline Care Foundation — site behaviour */
(function () {
  'use strict';
  var yr = document.getElementById('yr');
  if (yr) yr.textContent = new Date().getFullYear();

  var burger = document.getElementById('burger');
  var links = document.getElementById('navLinks');
  if (burger && links) burger.addEventListener('click', function () { links.classList.toggle('open'); });

  // Reveal on scroll
  var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.12 }) : null;
  function watchReveals(root) {
    (root || document).querySelectorAll('.reveal:not(.in)').forEach(function (el) {
      if (io) io.observe(el); else el.classList.add('in');
    });
  }
  watchReveals();

  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var arrow = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15M13 6l6 6-6 6"/></svg>';

  function programmeCard(p) {
    return '<article class="card reveal"><div class="ph"><img src="' + esc(p.image || 'images/volunteers.jpg') +
      '" alt="' + esc(p.title) + '"></div><div class="bd"><span class="tag">Programme</span><h3>' + esc(p.title) +
      '</h3><p>' + esc(p.summary || '') + '</p><a class="link-arrow" href="donate.html">Support this work ' + arrow + '</a></div></article>';
  }
  function postCard(p) {
    var date = p.created_at ? new Date(p.created_at).toLocaleDateString('en-ZM', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    return '<article class="card reveal"><div class="ph"><img src="' + esc(p.image || 'images/volunteers.jpg') +
      '" alt="' + esc(p.title) + '"></div><div class="bd"><span class="tag">' + esc(p.type) + (date ? ' · ' + date : '') +
      '</span><h3>' + esc(p.title) + '</h3><p>' + esc(p.excerpt || '') +
      '</p><a class="link-arrow" href="article.html?slug=' + encodeURIComponent(p.slug) + '">Read more ' + arrow + '</a></div></article>';
  }

  var needsContent = document.getElementById('programmes-grid') || document.getElementById('news-grid') ||
    document.getElementById('stats-band') || document.getElementById('donate-programme');
  if (needsContent) {
    fetch('/api/content').then(function (r) { return r.json(); }).then(function (c) {
      var pg = document.getElementById('programmes-grid');
      if (pg) pg.innerHTML = c.programmes.map(programmeCard).join('') ||
        '<p style="color:var(--grey)">Programmes coming soon.</p>';
      var ng = document.getElementById('news-grid');
      if (ng) ng.innerHTML = c.news.map(postCard).join('') ||
        '<p style="color:var(--grey)">No news yet — check back soon.</p>';
      var bg = document.getElementById('blog-grid');
      if (bg) bg.innerHTML = c.blog.map(postCard).join('');
      var sb = document.getElementById('stats-band');
      if (sb && c.stats.length) {
        sb.innerHTML = c.stats.slice(0, 4).map(function (s) {
          return '<div class="stat"><b>' + esc(s.value) + '</b><span>' + esc(s.label) + '</span></div>';
        }).join('');
      }
      var dp = document.getElementById('donate-programme');
      if (dp) c.programmes.forEach(function (p) {
        var o = document.createElement('option'); o.textContent = p.title; dp.appendChild(o);
      });
      watchReveals();
    }).catch(function () { /* static fallback copy remains */ });
  }

  // Article page
  var artTitle = document.getElementById('art-title');
  if (artTitle) {
    var slug = new URLSearchParams(location.search).get('slug') || '';
    fetch('/api/posts/' + encodeURIComponent(slug))
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); return j; }); })
      .then(function (p) {
        document.title = p.title + ' — Kindline Care Foundation';
        artTitle.textContent = p.title;
        document.getElementById('art-crumb').textContent = p.type === 'blog' ? 'Blog' : 'News';
        document.getElementById('art-date').textContent = p.created_at
          ? new Date(p.created_at).toLocaleDateString('en-ZM', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
        var paras = String(p.body || '').split(/\n{2,}/).map(function (t) {
          return '<p>' + esc(t).replace(/\n/g, '<br>') + '</p>';
        }).join('');
        document.getElementById('art-body').innerHTML =
          (p.image ? '<img class="hero-img-a" src="' + esc(p.image) + '" alt="">' : '') + paras;
      })
      .catch(function () {
        artTitle.textContent = 'Story not found';
        document.getElementById('art-body').innerHTML = '<p>This story may have moved. <a href="news.html" style="color:var(--blue);font-weight:600">Browse all news</a>.</p>';
      });
  }

  function wireForm(formId, errorId, successId, endpoint, buildBody) {
    var form = document.getElementById(formId);
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var err = document.getElementById(errorId);
      err.classList.remove('show');
      var btn = form.querySelector('button[type=submit]');
      var label = btn.innerHTML;
      btn.disabled = true; btn.textContent = 'Sending…';
      fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildBody(new FormData(form))) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Failed'); return j; }); })
        .then(function () {
          form.style.display = 'none';
          document.getElementById(successId).classList.add('show');
        })
        .catch(function (e2) {
          err.textContent = e2.message; err.classList.add('show');
          btn.disabled = false; btn.innerHTML = label;
        });
    });
  }
  wireForm('contact-form', 'con-error', 'con-success', '/api/contact', function (f) {
    return { name: f.get('name'), email: f.get('email'), subject: f.get('subject'), body: f.get('body') };
  });
  wireForm('volunteer-form', 'vol-error', 'vol-success', '/api/volunteer', function (f) {
    return { name: f.get('name'), email: f.get('email'), phone: f.get('phone'), area: f.get('area'), message: f.get('message') };
  });

  var nl = document.getElementById('newsletter-form');
  if (nl) nl.addEventListener('submit', function (e) {
    e.preventDefault();
    var email = new FormData(nl).get('email');
    fetch('/api/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email }) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); return j; }); })
      .then(function () {
        document.getElementById('newsletter-msg').textContent = 'Welcome aboard — you are subscribed.';
        nl.reset();
      })
      .catch(function (err) {
        var m = document.getElementById('newsletter-msg');
        m.style.color = '#f0a35e'; m.textContent = err.message;
      });
  });

  // Donate flow
  var donForm = document.getElementById('donate-form');
  if (donForm) {
    var pollTimer = null;
    function poll(ref) {
      fetch('/api/donate/' + encodeURIComponent(ref)).then(function (r) { return r.json(); }).then(function (j) {
        if (j.status === 'successful') {
          clearInterval(pollTimer);
          document.getElementById('don-waiting').classList.remove('show');
          document.getElementById('don-success-msg').textContent =
            'Your gift of K' + Number(j.amount_zmw).toLocaleString('en-ZM') +
            ' has been received (reference ' + j.reference + ') and will go straight to work in the community.';
          document.getElementById('don-success').classList.add('show');
        } else if (j.status === 'failed') {
          clearInterval(pollTimer);
          document.getElementById('don-waiting').classList.remove('show');
          donForm.style.display = '';
          var err = document.getElementById('don-error');
          err.textContent = 'That payment did not go through. Check your balance and try again.';
          err.classList.add('show');
          var btn = document.getElementById('don-btn');
          btn.disabled = false;
        }
      }).catch(function () { /* keep polling */ });
    }
    donForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = new FormData(donForm);
      var err = document.getElementById('don-error');
      err.classList.remove('show');
      var custom = Number(f.get('custom_amount'));
      var amount = custom >= 5 ? custom : Number(f.get('amount'));
      var btn = document.getElementById('don-btn');
      btn.disabled = true; btn.textContent = 'Sending prompt…';
      fetch('/api/donate', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: amount, name: f.get('name'), email: f.get('email'),
          programme: f.get('programme'), phone: f.get('phone'), operator: f.get('operator') }) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Failed'); return j; }); })
        .then(function (j) {
          donForm.style.display = 'none';
          if (j.message) document.getElementById('don-waiting-msg').textContent = j.message;
          document.getElementById('don-waiting').classList.add('show');
          pollTimer = setInterval(function () { poll(j.reference); }, 3500);
          setTimeout(function () { clearInterval(pollTimer); }, 5 * 60 * 1000);
          poll(j.reference);
        })
        .catch(function (e2) {
          err.textContent = e2.message; err.classList.add('show');
          btn.disabled = false; btn.textContent = 'Donate now';
        });
    });
  }
})();
