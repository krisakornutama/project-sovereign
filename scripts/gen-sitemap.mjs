// PLAN-005: สร้าง sitemap.xml จากรายการ *.html จริงใน root (ตัด 404.html ออก)
// ใช้ก่อน push ทุกครั้งที่เพิ่ม/ลบหน้า — audit กลุ่ม PLAN-005 คุมว่า sitemap ครบและ lastmod สด
// ใช้: node scripts/gen-sitemap.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://sovereignoriginshop.dpdns.org/';

const pages = fs
  .readdirSync(ROOT)
  .filter((f) => f.endsWith('.html') && f !== '404.html' && f !== 'offline.html')
  .sort((a, b) => (a === 'index.html' ? -1 : b === 'index.html' ? 1 : a.localeCompare(b)));

const today = new Date().toISOString().slice(0, 10);
const urls = pages.map((p) => {
  const loc = p === 'index.html' ? BASE : BASE + p;
  return `  <url><loc>${loc}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>${p === 'index.html' ? '1.0' : p.startsWith('buy') || p === 'demo.html' || p === 'demo-os.html' ? '0.9' : '0.7'}</priority></url>`;
});

const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), xml, 'utf8');
console.log(`OK: sitemap.xml — ${pages.length} urls, lastmod ${today}`);
