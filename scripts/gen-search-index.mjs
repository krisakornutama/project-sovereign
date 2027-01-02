#!/usr/bin/env node
/* gen-search-index.mjs — PLAN-009 P1.2 (1 Jan 2027): builds /search-index.json for shell.js's Command Palette.
   Reads every *.html page in the site root (54 pages incl. offline.html): title, h1, meta description, group, lang.
   Deterministic: pages sorted by filename, one stable JSON layout, trailing newline. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const decode = (s) => String(s || '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
  .replace(/\s+/g, ' ').trim();

const first = (html, re) => {
  const m = html.match(re);
  return m ? decode(m[1]) : '';
};

const groupOf = (file) => {
  const base = file.replace(/\.html$/, '').replace(/-en$/, '');
  if (['privacy', 'refund', 'terms', 'changelog', 'support', '404'].includes(base)) return 'นโยบาย';
  if (['tools', 'my', 'pos', 'demo', 'demo-os', 'land-design', 'backup', 'media', 'verify', 'seal', 'order', 'procurement', 'release-verify', 'launch', 'guardmini'].includes(base)) return 'เครื่องมือ';
  if (['buy', 'buy-intl', 'pay', 'shop'].includes(base)) return 'ซื้อและราคา';
  if (['en'].includes(base) || file.endsWith('-en.html') || file === 'buy-intl.html') return 'English';
  return 'หน้า';
};

const pages = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html')).sort();
const entries = pages.map((file) => {
  const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
  let title = first(html, /<title>([\s\S]*?)<\/title>/i);
  title = title.replace(/\s*[|—]\s*Project Sovereign\s*$/i, '').trim();
  const h1 = first(html, /<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const desc = first(html, /<meta\s+name="description"\s+content="([^"]*)"/i);
  const lang = /<html[^>]*\blang="en"/i.test(html) ? 'en' : 'th';
  return { u: file, t: title, h: h1, d: desc, g: groupOf(file), l: lang };
});

const out = { v: 1, by: 'scripts/gen-search-index.mjs', n: entries.length, pages: entries };
const json = JSON.stringify(out, null, 1) + '\n';
fs.writeFileSync(path.join(ROOT, 'search-index.json'), json, 'utf8');
console.log(`search-index.json: ${entries.length} pages, ${json.length} bytes`);
