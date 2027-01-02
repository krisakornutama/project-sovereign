/* shell.js — PLAN-009 P1.1/P1.2 (1 Jan 2027): tiny shell bootstrap on every page.
   Wires the bar's search button, Ctrl+K / ⌘K and "/" to the Command Palette (loaded on first use
   from /shell-palette.js so every page stays light), applies the saved motion preference
   (localStorage sovereign_motion -> html.reduce-motion), the install prompt and Speculation Rules. */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  if (window.__shell__) return;
  var en = (root.getAttribute('lang') || '').toLowerCase().indexOf('en') === 0;
  function stored() { try { return localStorage.getItem('sovereign_motion') === 'reduce'; } catch (e) { return false; } }
  function applyMotion(on) {
    root.classList.toggle('reduce-motion', !!on);
    try { if (window.__living__) window.__living__.reduced = !!on || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('sovereign:motion', { detail: { reduced: !!on } })); } catch (e) {}
  }
  if (stored()) applyMotion(true);

  /* Speculation Rules: instant next-page navigation where supported (silently skipped elsewhere) */
  try {
    if (window.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules')) {
      var sr = doc.createElement('script');
      sr.type = 'speculationrules';
      sr.textContent = JSON.stringify({
        prefetch: [{ source: 'list', urls: ['/tools.html', '/my.html', '/search.html', '/buy.html', '/pos.html', '/land-design.html', '/demo.html', '/shop.html'], eagerness: 'moderate' }],
        prerender: [{ source: 'list', urls: ['/tools.html', '/my.html', '/buy.html'], eagerness: 'moderate' }]
      });
      doc.head.appendChild(sr);
    }
  } catch (e) {}

  var loading = false, wantOpen = false;
  function warm() {
    if (window.__palette__ || loading) return;
    loading = true;
    var s = doc.createElement('script');
    s.src = '/shell-palette.js';
    s.defer = true;
    s.onload = function () { loading = false; if (window.__palette__ && wantOpen) { wantOpen = false; window.__palette__.open(); } };
    s.onerror = function () { loading = false; };
    doc.head.appendChild(s);
  }
  function open() {
    if (window.__palette__) { window.__palette__.open(); return; }
    wantOpen = true;
    warm();
  }
  /* warm the 3.5KB palette script while the browser is idle so the first Ctrl/⌘+K opens at once and never drops typed keys */
  if (window.requestIdleCallback) requestIdleCallback(warm, { timeout: 3000 }); else setTimeout(warm, 1800);
  function close() { if (window.__palette__) window.__palette__.close(); }

  doc.addEventListener('keydown', function (e) {
    var k = (e.key || '').toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'k') {
      e.preventDefault();
      if (window.__palette__ && window.__palette__.isOpen()) close(); else open();
      return;
    }
    if (k === '/' && !(window.__palette__ && window.__palette__.isOpen())) {
      var t = e.target, tag = t && t.tagName ? t.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      open();
    }
  });

  var ops = doc.querySelectorAll('[data-sh-open]');
  for (var i = 0; i < ops.length; i++) ops[i].addEventListener('click', function (e) { e.preventDefault(); open(); });

  /* install button: use the browser's install prompt when offered, else follow the tools link */
  var deferred = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; });
  doc.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('.sh-install') : null;
    if (!a || !deferred) return;
    e.preventDefault();
    var p = deferred; deferred = null;
    try { p.prompt(); } catch (err) {}
  });

  window.__shell__ = { bar: !!doc.querySelector('header.sh-bar'), palette: true, open: open, close: close, applyMotion: applyMotion, storedMotion: stored, en: en };
})();
