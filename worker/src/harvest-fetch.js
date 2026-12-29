/* Harvest Ledger Phase 2 — cross-domain fetch worker (Cloudflare Workers)
   ─────────────────────────────────────────────────────────────────────────
   หน้าที่: รับ ?url=<ลิงก์> แล้วดึงหน้า HTML ปลายทางจากฝั่งเซิร์ฟเวอร์ (ข้าม CORS
   ที่เบราว์เซอร์ทำเองไม่ได้) คืนเป็น text/html ให้ demo.html เอาไป parse ต่อด้วย
   parseArticle ของตัวเอง — worker ไม่แตะ/ไม่เก็บ/ไม่แคชเนื้อหาใด ๆ ทั้งสิ้น

   ขอบเขตความปลอดภัย (ตั้งใจให้เล็กและตรวจสอบได้):
   - GET และ OPTIONS เท่านั้น (อย่างอื่น 405)
   - ?url= ต้องเป็น http/https เท่านั้น และห้ามเป็นที่อยู่ภายในเครือข่าย
     (localhost / 127.x / 10.x / 192.168.x / 172.16-31.x / 169.254.x / fc00::/7 / fe80::) → 400/403
   - จำกัดขนาด 2MB (ตัดพอดีและแจ้ง X-Truncated: 1) · timeout 12 วินาที → 502
   - rate limit best-effort 20 คำขอ/นาที/IP (ต่อ isolate — เหมาะกับงานเล็ก ไม่ใช่กันโจรตั้งใจ)
   - CORS: สะท้อน Origin เฉพาะโดเมนใน allowlist (ดู ALLOWED_ORIGINS) เท่านั้น
   - Cache-Control: no-store ทุก response — ไม่มีข้อมูลค้างบน edge */

const MAX_BYTES = 2000000; // จับคู่ MAX_HTML ใน demo.html
const TIMEOUT_MS = 12000;
const RATE_WINDOW_MS = 60000;
const RATE_MAX = 20;
const DEFAULT_ORIGINS = [
  'https://sovereignoriginshop.dpdns.org',
  'http://127.0.0.1:4919', // audit server ในเครื่อง
  'http://127.0.0.1:4932', // สคริปต์ทดสอบภาพในเครื่อง
];
const UA = 'Mozilla/5.0 (compatible; HarvestLedgerFetch/1.0; +https://sovereignoriginshop.dpdns.org/demo.html)';

function isPrivateHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === '::1') return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // รวม metadata 169.254.169.254
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  if (/^fc[0-9a-f]{2}:/i.test(h) || /^fd[0-9a-f]{2}:/i.test(h) || /^fe80:/i.test(h)) return true;
  return false;
}

function json(status, obj, cors) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: Object.assign(
      { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
      cors || {}
    ),
  });
}

/* best-effort token window ต่อ isolate — พอสำหรับ demo ฟรี ไม่ใช่ระบบกัน DDoS */
const hits = new Map();
function tooMany(ip, now) {
  const arr = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) {
    for (const k of hits.keys()) {
      hits.delete(k);
      if (hits.size <= 2500) break;
    }
  }
  return arr.length > RATE_MAX;
}

export default {
  async fetch(request, env) {
    const cfgOrigins = String((env && env.ALLOWED_ORIGINS) || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const allowed = cfgOrigins.length ? cfgOrigins : DEFAULT_ORIGINS;
    const origin = request.headers.get('origin') || '';
    const cors = allowed.includes(origin) ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {};

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: Object.assign(
          {
            'access-control-allow-methods': 'GET, OPTIONS',
            'access-control-allow-headers': 'Content-Type',
            'access-control-max-age': '86400',
          },
          cors
        ),
      });
    }
    if (request.method !== 'GET') {
      return json(405, { ok: false, error: 'GET only' }, Object.assign({ allow: 'GET, OPTIONS' }, cors));
    }

    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    if (tooMany(ip, Date.now())) {
      return json(429, { ok: false, error: 'พักสักครู่แล้วลองใหม่ (จำกัด 20 คำขอ/นาที/ไอพี)' }, cors);
    }

    let target = null;
    try {
      const raw = new URL(request.url).searchParams.get('url') || '';
      target = raw ? new URL(raw) : null;
    } catch (e) {
      target = null;
    }
    if (!target || !/^https?:$/.test(target.protocol) || target.hostname.length > 253) {
      return json(400, { ok: false, error: 'ต้องส่ง ?url= เป็นลิงก์ http/https' }, cors);
    }
    if (isPrivateHost(target.hostname)) {
      return json(403, { ok: false, error: 'ห้ามดึงที่อยู่ภายในเครือข่าย' }, cors);
    }

    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
    let upstream;
    try {
      upstream = await fetch(target.href, {
        method: 'GET',
        redirect: 'follow',
        headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,text/plain' },
        signal: ac.signal,
      });
    } catch (e) {
      clearTimeout(timer);
      return json(502, { ok: false, error: 'ดึงเว็บปลายทางไม่สำเร็จ (หมดเวลาหรือหาเว็บไม่เจอ)' }, cors);
    }
    clearTimeout(timer);

    const ctype = String(upstream.headers.get('content-type') || '');
    if (!upstream.ok) {
      return json(502, { ok: false, error: 'เว็บปลายทางตอบ HTTP ' + upstream.status }, cors);
    }
    if (!/^(text\/html|application\/xhtml\+xml|text\/plain)/i.test(ctype)) {
      return json(415, { ok: false, error: 'ปลายทางไม่ใช่หน้า HTML' }, cors);
    }

    const len = Number(upstream.headers.get('content-length') || 0);
    if (len > MAX_BYTES) return json(413, { ok: false, error: 'หน้าเว็บใหญ่เกิน 2MB' }, cors);

    let text = await upstream.text();
    let truncated = '0';
    if (text.length > MAX_BYTES) {
      text = text.slice(0, MAX_BYTES);
      truncated = '1';
    }
    return new Response(text, {
      status: 200,
      headers: Object.assign(
        {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
          'x-truncated': truncated,
        },
        cors
      ),
    });
  },
};
