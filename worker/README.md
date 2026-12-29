# Harvest Fetch Worker — Harvest Ledger Phase 2

Worker ตัวเล็ก ๆ ที่ทำหน้าที่ "ดึงหน้าเว็บข้ามโดเมน" ให้กับ **Harvest Ledger รุ่นใช้ฟรี**
ใน `demo.html` — เพราะเบราว์เซอร์ดึงเว็บอื่นตรง ๆ ไม่ได้ (ถูก CORS บล็อก) การดึงแบบเดิม
จึงใช้ได้เฉพาะเว็บที่เปิด CORS ไว้เอง ต่อให้มี worker ตัวนี้ ผู้ใช้จะวาง "ลิงก์บทความ" แล้ว
กดเก็บเกี่ยวได้จากเว็บส่วนใหญ่ โดยการ parse ยังเกิดในเบราว์เซอร์ของผู้ใช้เหมือนเดิม
(worker ส่งกลับแค่ HTML ดิบ — **ไม่เก็บ ไม่แคช ไม่บันทึกอะไรทั้งสิ้น**)

## ขอบเขตความปลอดภัย

- GET/OPTIONS เท่านั้น · `?url=` ต้องเป็น http/https · ห้ามที่อยู่ภายในเครือข่าย (SSRF guard)
- จำกัด 2MB · timeout 12 วินาที · rate limit ~20 คำขอ/นาที/IP (best-effort ต่อ isolate)
- CORS สะท้อน Origin เฉพาะโดเมนใน allowlist (ค่าเริ่มต้น: เว็บนี้ + localhost สำหรับทดสอบ)
- `Cache-Control: no-store` ทุก response

เทสต์พฤติกรรมอยู่ใน `scripts/audit.js` กลุ่ม `PLAN-004` (รันทุกครั้งก่อน deploy เว็บ —
ไม่ต้องมีบัญชี Cloudflare ก็รันได้ เพราะเทสต์เรียกโมดูล worker ตรง ๆ ใน Node)

## วิธี deploy (ทำโดยเจ้าของ — คำสั่งเดียว)

```bash
cd worker
npx wrangler login     # เปิดเบราว์เซอร์ล็อกอินบัญชี Cloudflare ครั้งแรกครั้งเดียว
npx wrangler deploy
```

จบแล้ว wrangler จะพิมพ์ URL ให้ เช่น `https://harvest-fetch.<ชื่อบัญชี>.workers.dev`

## เปิดใช้กับ demo.html (หลัง deploy)

แก้ไฟล์ `demo.html` ตรงบรรทัดที่มีคอมเมนต์ "Harvest Ledger Phase 2":

```js
window.__HARVEST_FETCH = 'https://harvest-fetch.<ชื่อบัญชี>.workers.dev';
```

แล้ว commit + push — CI จะเปิดเว็บให้เอง ผู้ใช้เห็นช่อง "ใส่ลิงก์" ใช้งานได้เต็มรูปแบบ
(ถ้าปล่อยว่าง หน้าเว็บยังใช้ได้ปกติ แค่ดึงจากลิงก์ตรง ๆ ซึ่งใช้ได้เฉพาะเว็บที่เปิด CORS)

## ทดสอบหลัง deploy

```bash
curl -i "https://harvest-fetch.<ชื่อบัญชี>.workers.dev/?url=https://example.com"
# ต้องได้ 200 + HTML ของ example.com พร้อม header access-control-allow-origin
# เมื่อเรียกพร้อม Origin ที่อนุญาต เช่น  --header "Origin: https://sovereignoriginshop.dpdns.org"
```

## จุดที่ควรปรับถ้ามีผู้ใช้เยอะ

- rate limit ต่อ isolate ไม่แน่น — ถ้าถูกยิงหนัก ให้ย้ายไป Durable Object หรือเพิ่ม Turnstile
- เพิ่มการเคารพ robots.txt / X-Robots-Tag ถ้าจะเปิดให้ใช้เชิงรุก
- พิจารณาแคชฝั่ง edge แบบ short-TTL (ตอนนี้ตั้งใจ no-store เพื่อความเป็นส่วนตัว)
