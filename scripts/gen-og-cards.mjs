// PLAN-006: real 1200x630 share cards — actual screenshots of the pages themselves (no mockups, no AI art).
// Run after a visual change to a key page: node scripts/gen-og-cards.mjs
// Requires playwright (devDependency). Starts its own static server on 127.0.0.1:4963.
import fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'media', 'og');
const PORT = 4963;
const W = 1200;
const H = 630;
const CARDS = [
  ['index.html', 'index.jpg'],
  ['buy.html', 'buy.jpg'],
  ['buy-intl.html', 'buy-intl.jpg'],
  ['demo.html', 'demo.jpg'],
  ['demo-os.html', 'demo-os.jpg'],
  ['pos.html', 'pos.jpg'],
  ['compare.html', 'compare.jpg'],
  ['compare-en.html', 'compare-en.jpg'],
  ['for-restaurant.html', 'for-restaurant.jpg'],
  ['for-farm.html', 'for-farm.jpg'],
  ['for-retail.html', 'for-retail.jpg'],
  ['en.html', 'en.jpg'],
  ['tools.html', 'tools.jpg'],
  ['my.html', 'my.jpg'],
];
/* เลือกเฉพาะบางหน้าได้: node scripts/gen-og-cards.mjs tools.html (ไม่ระบุ = สร้างทั้งหมด + orb poster) */
const ONLY = process.argv.slice(2).map((s) => s.replace(/^\/+/, '').replace(/\.html$/, '') + '.html');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.woff2': 'font/woff2', '.webp': 'image/webp',
};
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    let pathname = decodeURIComponent(url.pathname);
    if (pathname.endsWith('/')) pathname += 'index.html';
    const filePath = path.normalize(path.join(ROOT, pathname));
    if (!filePath.startsWith(ROOT)) { res.writeHead(403).end('Forbidden'); return; }
    const data = await readFile(filePath);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404 Not Found');
  }
});

await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}),
});
try {
  for (const [page, file] of CARDS.filter(([page]) => ONLY.length === 0 || ONLY.includes(page))) {
    /* ไม่ตั้ง reducedMotion: reduce — ไม่งั้นหน้าทีมีฉาก WebGL (index) จะข้ามฉากทั้งหมด
       แล้วการ์ดได้พื้นหลังดำเปล่า ๆ ไม่มีวงโคจร/ดาวเทียม (PLAN-006 fix 2026-12-31) */
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`http://127.0.0.1:${PORT}/${page}`, { waitUntil: 'networkidle', timeout: 45000 });
    await p.evaluate(() => Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 8000))]));
    if (page === 'index.html') {
      /* รอให้ฉาก three.js โหลดจริง (lazy หลัง idle) → class gl-ready → fade opacity 1.4s จบ */
      await p.waitForFunction(() => document.documentElement.classList.contains('gl-ready'), null, { timeout: 25000 }).catch(() => {});
      await p.waitForTimeout(2600);
    } else {
      await p.waitForTimeout(900);
    }
    const out = path.join(OUT, file);
    await p.screenshot({ path: out, type: 'jpeg', quality: 80, clip: { x: 0, y: 0, width: W, height: H } });
    const kb = Math.round(fs.statSync(out).size / 1024);
    console.log(`OK ${file} <- ${page} (${kb} KB, ${W}x${H})${errs.length ? ' pageerrors=' + errs.length : ''}`);
    await ctx.close();
  }

  /* Static orb poster (media/orb-poster.jpg) — the background picture shown on the home page whenever
     the WebGL scene is skipped (prefers-reduced-motion, no WebGL, or a failed/slow boot). Real render of
     the same scene with the page chrome hidden, NOT AI art. Viewport 1440x900, JPEG q60, kept under
     ~150KB so the reduced-motion page stays inside the 650KB PLAN-001 budget. */
  if (ONLY.length > 0 && !ONLY.includes('index.html')) {
    /* โหมดเลือกบางหน้า: ไม่แตะ orb poster / การ์ดหน้าอื่น */
  } else {
    const PW = 1440, PH = 900;
    const ctx = await browser.newContext({ viewport: { width: PW, height: PH }, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    await p.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'networkidle', timeout: 45000 });
    await p.waitForFunction(() => document.documentElement.classList.contains('gl-ready'), null, { timeout: 25000 }).catch(() => {});
    await p.evaluate(() => {
      for (const el of document.querySelectorAll('body > *')) {
        if (el.id !== 'gl' && el.tagName !== 'SCRIPT') el.style.display = 'none';
      }
      document.documentElement.style.background = '#04060b';
      document.body.style.background = '#04060b';
    });
    await p.waitForTimeout(3200);
    const out = path.join(ROOT, 'media', 'orb-poster.jpg');
    await p.screenshot({ path: out, type: 'jpeg', quality: 60 });
    console.log(`OK orb-poster.jpg (${Math.round(fs.statSync(out).size / 1024)} KB, ${PW}x${PH})`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
