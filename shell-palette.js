/* shell-palette.js — PLAN-009 P1.2 (1 Jan 2027): Command Palette (loaded on first open by shell.js).
   Ctrl+K / ⌘K toggles, "/" opens, Esc/backdrop closes, ArrowUp/Down + Enter, Tab stays inside,
   role="dialog" aria-modal="true", focus restored on close, first 8 results + see-all link.
   Source: /search-index.json (scripts/gen-search-index.mjs). Actions: motion toggle (sovereign_motion),
   copy support email, all 9 tools + key pages. */
(function () {
  'use strict';
  if (window.__palette__) return;
  var doc = document, root = doc.documentElement;
  var sh = window.__shell__ || {};
  var en = !!sh.en;
  var MAIL = 'oweenhoper@gmail.com';
  var T = en ? {
    ph: 'Search pages and commands…', list: 'Search results', empty: 'Nothing matches — try a shorter word.',
    loading: 'Loading…', hint: '↑↓ select · Enter open · Esc close', seeAll: 'See all in site search',
    dialog: 'Search and commands', tool: 'Tool', page: 'Page', cmd: 'Command'
  } : {
    ph: 'ค้นหาหน้าและคำสั่ง…', list: 'ผลการค้นหา', empty: 'ไม่พบสิ่งที่ค้นหา — ลองพิมพ์คำที่สั้นลง',
    loading: 'กำลังโหลด…', hint: '↑↓ เลือก · Enter เปิด · Esc ปิด', seeAll: 'ดูทั้งหมดในหน้าค้นหา',
    dialog: 'ค้นหาและคำสั่ง', tool: 'เครื่องมือ', page: 'หน้า', cmd: 'คำสั่ง'
  };
  var GROUP_EN = { 'หน้า': en ? 'Page' : 'หน้า', 'เครื่องมือ': en ? 'Tool' : 'เครื่องมือ', 'นโยบาย': en ? 'Policy' : 'นโยบาย', 'ซื้อและราคา': en ? 'Buy' : 'ซื้อและราคา', 'โซลูชัน': en ? 'Solution' : 'โซลูชัน', 'English': 'English' };
  var TOOLS = en ? [
    ['pos.html', 'Offline POS'], ['land-design.html', 'Land design (8 directions)'], ['demo.html', 'Harvest Ledger'],
    ['seal.html', 'File seal'], ['order.html', 'Order & receipt number'], ['procurement.html', 'Procurement pack'],
    ['release-verify.html', 'Verify a download'], ['backup.html', 'Backup FB/IG checklist'], ['search.html', 'Site search'],
    ['tools.html', 'All tools'], ['my.html', 'My work'], ['buy.html', 'Pricing & ordering'], ['shop.html', 'Shop']
  ] : [
    ['pos.html', 'ขายออฟไลน์'], ['land-design.html', 'ออกแบบที่ดิน 8 ทิศ'], ['demo.html', 'Harvest Ledger'],
    ['seal.html', 'ตราประทับไฟล์'], ['order.html', 'เลขที่คำสั่งซื้อและใบเสร็จ'], ['procurement.html', 'ชุดเอกสารจัดซื้อ'],
    ['release-verify.html', 'ตรวจไฟล์ที่ดาวน์โหลด'], ['backup.html', 'สำรอง FB/IG'], ['search.html', 'ค้นหาทั้งเว็บ'],
    ['tools.html', 'เครื่องมือทั้งหมด'], ['my.html', 'งานของฉัน'], ['buy.html', 'ราคาและสั่งซื้อ'], ['shop.html', 'ร้านค้า']
  ];
  var ACTIONS = [];
  ACTIONS.push({ kind: 'action', label: en ? 'Motion: on/off' : 'เปิด/ปิดการเคลื่อนไหว', group: 'คำสั่ง', run: 'motion' });
  ACTIONS.push({ kind: 'action', label: (en ? 'Copy support email ' : 'คัดลอกอีเมลซัพพอร์ต ') + MAIL, group: 'คำสั่ง', run: 'email' });
  for (var ti = 0; ti < TOOLS.length; ti++) ACTIONS.push({ kind: 'action', href: '/' + TOOLS[ti][0], label: TOOLS[ti][1], group: 'เครื่องมือ' });

  var INDEX = null, indexTried = false;
  function loadIndex(done) {
    if (INDEX !== null || indexTried) { if (done) done(); return; }
    indexTried = true;
    try {
      fetch('/search-index.json', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        INDEX = j && j.pages ? j.pages : [];
        if (done) done();
      }).catch(function () { INDEX = []; if (done) done(); });
    } catch (e) { INDEX = []; if (done) done(); }
  }

  var pal = null, input = null, listEl = null, items = [], sel = 0, lastFocus = null, loadingIdx = false;
  function isOpen() { return !!(pal && pal.classList.contains('open')); }

  function build() {
    if (pal) return;
    pal = doc.createElement('div');
    pal.className = 'sh-pal';
    pal.setAttribute('aria-hidden', 'true');
    pal.innerHTML =
      '<div class="sh-pal-box" role="dialog" aria-modal="true" aria-label="' + T.dialog + '">' +
        '<div class="sh-pal-in"><input class="sh-pal-q" type="search" autocomplete="off" spellcheck="false" placeholder="' + T.ph + '" aria-label="' + T.ph + '"><kbd>Esc</kbd></div>' +
        '<ul class="sh-pal-list" role="listbox" aria-label="' + T.list + '"></ul>' +
        '<div class="sh-pal-ft"><span>' + T.hint + '</span><a href="/search.html">' + T.seeAll + '</a></div>' +
      '</div>';
    doc.body.appendChild(pal);
    input = pal.querySelector('.sh-pal-q');
    listEl = pal.querySelector('.sh-pal-list');
    input.addEventListener('input', function () { render(); });
    pal.addEventListener('mousedown', function (e) { if (e.target === pal) close(); });
    listEl.addEventListener('mousedown', function (e) {
      var el = e.target.closest ? e.target.closest('.sh-pal-it') : null;
      if (el) { e.preventDefault(); runAt(Number(el.getAttribute('data-sh-idx')) || 0); }
    });
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  function render() {
    if (!pal) return;
    var q = input.value.trim().toLowerCase();
    var pageHits = [], actHits = [], i;
    if (q && INDEX) {
      for (i = 0; i < INDEX.length; i++) {
        var p = INDEX[i];
        var hay = ((p.t || '') + ' ' + (p.h || '') + ' ' + (p.d || '') + ' ' + (p.g || '') + ' ' + (p.u || '')).toLowerCase();
        if (hay.indexOf(q) >= 0) pageHits.push({ kind: 'page', href: '/' + p.u, label: p.t || p.h || p.u, group: p.g || 'หน้า' });
      }
    }
    for (i = 0; i < ACTIONS.length; i++) {
      var a = ACTIONS[i];
      if (!q || a.label.toLowerCase().indexOf(q) >= 0 || (a.href || '').toLowerCase().indexOf(q) >= 0) actHits.push(a);
    }
    items = (!q ? actHits : pageHits.concat(actHits)).slice(0, 8);
    sel = 0;
    if (!items.length) {
      listEl.innerHTML = '<li class="sh-pal-empty">' + esc(loadingIdx ? T.loading : T.empty) + '</li>';
      return;
    }
    var html = '';
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      var grp = GROUP_EN[it.group] || it.group || '';
      var attrs = ' class="sh-pal-it" role="option" aria-selected="' + (i === sel ? 'true' : 'false') + '" data-sh-idx="' + i + '"';
      if (it.kind === 'page') html += '<li role="presentation"><a' + attrs + ' href="' + esc(it.href) + '">' + esc(it.label) + '<span class="sh-pal-grp">' + esc(grp) + '</span></a></li>';
      else html += '<li role="presentation"><button type="button"' + attrs + '>' + esc(it.label) + '<span class="sh-pal-grp">' + esc(grp) + '</span></button></li>';
    }
    listEl.innerHTML = html;
  }

  function setSel(i) {
    if (!items.length) return;
    sel = (i + items.length) % items.length;
    var els = listEl.querySelectorAll('.sh-pal-it');
    for (var k = 0; k < els.length; k++) els[k].setAttribute('aria-selected', k === sel ? 'true' : 'false');
    if (els[sel] && els[sel].scrollIntoView) { try { els[sel].scrollIntoView({ block: 'nearest' }); } catch (e) {} }
  }

  function runAt(i) {
    var it = items[i];
    if (!it) return;
    if (it.kind === 'page') { close(true); location.href = it.href; return; }
    if (it.run === 'motion') {
      var on = !root.classList.contains('reduce-motion');
      try { if (on) localStorage.setItem('sovereign_motion', 'reduce'); else localStorage.removeItem('sovereign_motion'); } catch (e) {}
      if (sh.applyMotion) sh.applyMotion(on);
      else root.classList.toggle('reduce-motion', on);
      close();
      return;
    }
    if (it.run === 'email') {
      try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(MAIL).catch(function () {}); } catch (e) {}
      close();
      return;
    }
    close(true);
    location.href = it.href;
  }

  function open() {
    build();
    loadIndex(function () { if (isOpen()) render(); });
    lastFocus = doc.activeElement;
    pal.classList.add('open');
    pal.setAttribute('aria-hidden', 'false');
    input.value = '';
    loadingIdx = !INDEX;
    render();
    try { input.focus(); } catch (e) {}
  }

  function close(skipRestore) {
    if (!isOpen()) return;
    pal.classList.remove('open');
    pal.setAttribute('aria-hidden', 'true');
    if (!skipRestore && lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
  }

  doc.addEventListener('keydown', function (e) {
    if (!isOpen()) return;
    var k = (e.key || '').toLowerCase();
    if (k === 'escape') { e.preventDefault(); close(); return; }
    if (k === 'arrowdown') { e.preventDefault(); setSel(sel + 1); return; }
    if (k === 'arrowup') { e.preventDefault(); setSel(sel - 1); return; }
    if (k === 'enter') { e.preventDefault(); runAt(sel); return; }
    if (k === 'tab') { e.preventDefault(); try { input.focus(); } catch (err) {} }
  });

  window.__palette__ = { open: open, close: close, isOpen: isOpen };
})();
