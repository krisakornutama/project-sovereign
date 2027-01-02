// PLAN-009 P3.2: PWA icons (192/512 PNG from favicon.svg) + manifest screenshots (my.html, tools.html).
// Run after changing the brand mark or those pages: node scripts/gen-pwa-icons.mjs
// Requires playwright (devDependency). Starts its own static server on 127.0.0.1:4964.
import fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'media', 'pwa');
const PORT = 4964;
const ICONS = [192, 512];
const SHOTS = [['my.html', 'shot-my.png'], ['tools.html', 'shot-tools.png']];

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.woff2': 'font/woff2',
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
  /* icons — solid #04060b tile with the favicon.svg mark centred (owner decision 1 Jan 2027) */
  const favicon = fs.readFileSync(path.join(ROOT, 'favicon.svg'), 'utf8');
  for (const size of ICONS) {
    const ctx = await browser.newContext({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    const pad = Math.round(size * 0.11);
    const inner = size - pad * 2;
    await p.setContent('<!doctype html><html><body style="margin:0;background:#04060b;width:100vw;height:100vh;display:grid;place-items:center">' +
      `<div style="width:${inner}px;height:${inner}px">${favicon.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body></html>`);
    await p.waitForTimeout(120);
    await p.screenshot({ path: path.join(OUT, `icon-${size}.png`), type: 'png' });
    await ctx.close();
    console.log(`icon-${size}.png`);
  }
  /* manifest screenshots — real page captures (1280x800, calm/reduced motion so nothing is mid-animation) */
  for (const [page, file] of SHOTS) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    const p = await ctx.newPage();
    await p.goto(`http://127.0.0.1:${PORT}/${page}`, { waitUntil: 'load', timeout: 45000 });
    await p.waitForTimeout(900);
    await p.screenshot({ path: path.join(OUT, file), type: 'png' });
    await ctx.close();
    console.log(file);
  }
} finally {
  await browser.close();
  server.close();
}
