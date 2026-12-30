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
];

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
  for (const [page, file] of CARDS) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`http://127.0.0.1:${PORT}/${page}`, { waitUntil: 'networkidle', timeout: 45000 });
    await p.evaluate(() => Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 8000))]));
    await p.waitForTimeout(900);
    const out = path.join(OUT, file);
    await p.screenshot({ path: out, type: 'jpeg', quality: 80, clip: { x: 0, y: 0, width: W, height: H } });
    const kb = Math.round(fs.statSync(out).size / 1024);
    console.log(`OK ${file} <- ${page} (${kb} KB, ${W}x${H})${errs.length ? ' pageerrors=' + errs.length : ''}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
