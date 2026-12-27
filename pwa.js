/* pwa.js — ลงทะเบียน service worker (โหมดออฟไลน์) เฉพาะเว็บจริงบน HTTPS
   - ไม่เก็บแคชตอนพัฒนาในเครื่อง (http/localhost) เพื่อไม่ให้หน้าเว็บค้างเป็นเวอร์ชันเก่า
   - ล้มเหลวเงียบ ๆ ไม่กระทบการใช้งานหน้าเว็บ */
(function () {
  'use strict';
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:') return;
  window.addEventListener('load', function () {
    try {
      navigator.serviceWorker.register('/sw.js').catch(function () {});
    } catch (e) { /* ไม่รองรับ: ใช้เว็บต่อได้ตามปกติ */ }
  });
})();
