/* pwa.js — ลงทะเบียน service worker (โหมดออฟไลน์) เฉพาะเว็บจริงบน HTTPS + แถบ "มีเวอร์ชันใหม่" (PLAN-009 P3)
   - ไม่เก็บแคชตอนพัฒนาในเครื่อง (http/localhost) เพื่อไม่ให้หน้าเว็บค้างเป็นเวอร์ชันเก่า
   - มี worker ใหม่ติดตั้งเสร็จ (updatefound → installed) หรือ controllerchange ขณะที่มีตัวเก่าคุมหน้าอยู่
     → แสดงแถบล่าง role=status "มีเวอร์ชันใหม่ — โหลดใหม่" · ห้าม reload เอง ผู้ใช้ต้องกดปุ่มโหลดใหม่
   - ล้มเหลวเงียบ ๆ ไม่กระทบการใช้งานหน้าเว็บ
   - window.__pwa__ = { showUpdate, hide } ให้เทสต์เรียกตรวจ UI ได้โดยไม่ต้องรอ deploy จริง */
(function () {
  'use strict';
  var bar = null;
  function removeBar() {
    if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
    bar = null;
  }
  function showUpdate() {
    if (bar) return bar;
    var en = /^en/i.test(document.documentElement.lang || '');
    bar = document.createElement('div');
    bar.className = 'pwa-toast';
    bar.setAttribute('data-pwa-toast', '');
    bar.setAttribute('role', 'status');
    bar.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483001;display:flex;align-items:center;gap:10px;padding:10px 12px 10px 16px;border-radius:999px;background:#0a0e17;color:#e8ecf3;border:1px solid rgb(103 232 249/.45);box-shadow:0 12px 40px rgb(0 0 0/.55);font:600 13px/1.3 "IBM Plex Sans Thai Looped","Noto Sans Thai Looped",system-ui,sans-serif;max-width:calc(100vw - 24px)';
    var msg = document.createElement('span');
    msg.textContent = en ? 'A new version is available — reload' : 'มีเวอร์ชันใหม่ — โหลดใหม่';
    var go = document.createElement('button');
    go.type = 'button';
    go.textContent = en ? 'Reload' : 'โหลดใหม่';
    go.style.cssText = 'min-height:40px;padding:0 14px;border-radius:999px;border:0;cursor:pointer;font:700 13px/1 "IBM Plex Sans Thai Looped","Noto Sans Thai Looped",system-ui,sans-serif;color:#04140f;background:linear-gradient(100deg,#5eead4,#22d3ee 55%,#fbbf24)';
    go.addEventListener('click', function () {
      try {
        var w = window.__pwaReg && window.__pwaReg.waiting;
        if (w) w.postMessage({ type: 'SKIP_WAITING' });
      } catch (e) { /* ไม่มี worker รออยู่: reload ตรง ๆ ได้ */ }
      window.location.reload();
    });
    var x = document.createElement('button');
    x.type = 'button';
    x.textContent = '✕';
    x.setAttribute('aria-label', en ? 'Dismiss' : 'ปิด');
    x.style.cssText = 'width:36px;height:36px;border-radius:50%;border:1px solid rgb(148 163 184/.35);background:transparent;color:#93a0b4;cursor:pointer;font-size:13px;line-height:1';
    x.addEventListener('click', removeBar);
    bar.appendChild(msg);
    bar.appendChild(go);
    bar.appendChild(x);
    (document.body || document.documentElement).appendChild(bar);
    return bar;
  }
  window.__pwa__ = { showUpdate: showUpdate, hide: removeBar };

  if (!('serviceWorker' in navigator)) return;
  var hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (hadController && !bar) showUpdate();
    hadController = true;
  });
  if (location.protocol !== 'https:') return;
  window.addEventListener('load', function () {
    try {
      navigator.serviceWorker.register('/sw.js').then(function (reg) {
        window.__pwaReg = reg;
        if (reg.waiting && navigator.serviceWorker.controller) showUpdate();
        reg.addEventListener('updatefound', function () {
          var nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', function () {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdate();
          });
        });
      }).catch(function () {});
    } catch (e) { /* ไม่รองรับ: ใช้เว็บต่อได้ตามปกติ */ }
  });
})();
