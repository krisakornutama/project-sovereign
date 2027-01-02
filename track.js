/* PLAN-001: ตัววัดผลแบบ privacy-first (cookieless) — ของเว็บเราเขียนเอง ไม่มี tracker ภายนอก
   ─────────────────────────────────────────────────────────────────────────────────────────
   หลักการ:
   - ไม่มีคุกกี้ ไม่มี fingerprint ไม่เก็บข้อมูลส่วนบุคคล — นับเหตุการณ์ล้วน ๆ
   - เหตุการณ์ถูกเก็บใน sessionStorage (ล่าสุด 100 แถว) เสมอ → ตรวจดูได้ในคอนโซล
   - ถ้าเจ้าของตั้ง endpoint (แนวทางใน README): ส่งต่อด้วย navigator.sendBeacon ทันที
     รองรับ 2 รูปแบบที่นิยม: Umami (POST /api/send {payload}) และ generic JSON endpoint
   - ใช้งาน: window.__track('ชื่อเหตุการณ์', { คู่ค่า }) · ปุ่ม/ลิงก์ใส่ data-track="ชื่อ" ก็ถูกนับเอง
   - ลิงก์ออกนอกโดเมน (เช่น Gumroad) ถูกนับเป็น outbound อัตโนมัติ — รู้ว่าใครกดซื้อ */
(function () {
  'use strict';
  var SESSION_KEY = 'sovereign_track_v1';
  var MAX_BUFFER = 100;
  /* ตั้งค่าผ่าน inline script ก่อนไฟล์นี้ได้: window.__TRACK_CONFIG = { endpoint: 'https://.../api/send', website: 'uuid' } */
  var cfg = window.__TRACK_CONFIG || {};
  var endpoint = String(cfg.endpoint || '');
  var website = String(cfg.website || '');

  function read() {
    try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || '[]'); } catch (e) { return []; }
  }
  function write(list) {
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(list.slice(-MAX_BUFFER))); } catch (e) {}
  }

  function track(name, props) {
    var ev = {
      name: String(name || '').slice(0, 64),
      path: location.pathname,
      ref: document.referrer ? document.referrer.slice(0, 200) : '',
      ts: new Date().toISOString(),
      props: props || null,
    };
    var list = read();
    list.push(ev);
    write(list);
    if (endpoint && navigator.sendBeacon) {
      try {
        var payload = website
          ? { type: 'event', website: website, name: ev.name, url: location.href, props: ev.props || {} }
          : JSON.stringify(ev);
        navigator.sendBeacon(endpoint, website ? JSON.stringify(payload) : payload);
      } catch (e) { /* ไม่มี endpoint/ถูกบล็อก = เก็บในเครื่องอย่างเดียว */ }
    }
    return ev;
  }

  /* ออกนอกโดเมน = นับอัตโนมัติ (ปุ่มซื้อ Gumroad รวมอยู่) */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    var tagged = a.getAttribute('data-track');
    if (tagged) track(tagged, { text: (a.textContent || '').trim().slice(0, 60) });
    if (/^https?:\/\//i.test(href)) {
      var dest;
      try { dest = new URL(href, location.href); } catch (err) { return; }
      if (dest.hostname === location.hostname) return;
      track(/gumroad|lemonsqueezy|sovereign-os/.test(href) ? 'buy_click' : 'outbound', { url: href.slice(0, 300) });
    }
  }, true);

  /* หน้าเว็บที่เปิด = นับ pageview ครั้งเดียวต่อโหลด */
  track('pageview', { title: (document.title || '').slice(0, 100) });

  /* PLAN-009 P5.3: RUM first-party — LCP / CLS / INP วัดในเครื่อง เก็บใน sessionStorage คีย์ sovereign_rum_v1
     เงียบสนิทเมื่อไม่มีปลายทาง — จะส่ง beacon ก็ต่อเมื่อเจ้าของตั้ง RUM_ENDPOINT (หรือ __TRACK_CONFIG.endpoint) เท่านั้น */
  var RUM_KEY = 'sovereign_rum_v1';
  var rumEndpoint = String(window.__RUM_ENDPOINT || cfg.endpoint || '');
  var metrics = { lcp: 0, cls: 0, inp: 0 };

  function rumSave() {
    var out = {
      lcp: Math.round(metrics.lcp),
      cls: Math.round(metrics.cls * 1000) / 1000,
      inp: Math.round(metrics.inp),
      path: location.pathname,
      ts: new Date().toISOString(),
    };
    try { sessionStorage.setItem(RUM_KEY, JSON.stringify(out)); } catch (e) {}
    return out;
  }
  function rumSend() {
    if (!rumEndpoint || !navigator.sendBeacon) return;
    try {
      var out = rumSave();
      navigator.sendBeacon(rumEndpoint, JSON.stringify({
        type: 'rum',
        website: website || undefined,
        url: location.href,
        lcp: out.lcp,
        cls: out.cls,
        inp: out.inp,
      }));
    } catch (e) { /* ปลายทางถูกบล็อก = เก็บในเครื่องอย่างเดียว */ }
  }
  function observe(type, cb) {
    if (typeof PerformanceObserver !== 'function') return;
    try {
      var po = new PerformanceObserver(function (list) {
        list.getEntries().forEach(cb);
        rumSave();
      });
      po.observe({ type: type, buffered: true });
    } catch (e) { /* เบราว์เซอร์ไม่รองรับชนิดนี้ */ }
  }
  observe('largest-contentful-paint', function (e) {
    if (e.startTime > 0) metrics.lcp = e.startTime;
  });
  observe('layout-shift', function (e) {
    if (!e.hadRecentInput) metrics.cls += e.value || 0;
  });
  var markInput = function (e) {
    var d = e.duration || (e.processingEnd && e.startTime ? e.processingEnd - e.startTime : 0);
    if (d > metrics.inp) metrics.inp = d;
  };
  observe('event', markInput);
  observe('first-input', markInput);
  if (typeof performance !== 'undefined' && performance.getEntriesByType) {
    try {
      var paints = performance.getEntriesByType('largest-contentful-paint');
      if (paints.length && !metrics.lcp) metrics.lcp = paints[paints.length - 1].startTime || 0;
    } catch (e) {}
  }
  if (typeof addEventListener === 'function') {
    addEventListener('load', function () {
      setTimeout(rumSave, 400);
      setTimeout(function () { rumSave(); rumSend(); }, 1000);
    });
    addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { rumSave(); rumSend(); }
    });
  }

  window.__track = track;
  window.__track.metrics = function () {
    return { lcp: Math.round(metrics.lcp), cls: Math.round(metrics.cls * 1000) / 1000, inp: Math.round(metrics.inp) };
  };
  window.__trackLog = read;
})();
