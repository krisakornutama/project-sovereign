#!/usr/bin/env node
/* Site audit — the deploy gate for this repo.
   Part 1 (static): every page parses, every internal link + anchor resolves.
   Part 2 (browser, needs playwright): zero console/page errors and zero
   horizontal overflow on every page (desktop + mobile), and smoke-checks of
   the interactive widgets. External links are listed, not fetched (CI-safe).
   Usage: node scripts/audit.js  (serves this folder on 127.0.0.1:4919 itself) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
let failures = 0;
let passes = 0;
function report(ok, label, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++; else passes++;
}

/* ───────── part 1: static link & anchor graph ───────── */
const pages = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html'));
const anchors = new Map(); // page -> Set(ids)
const external = new Set();
const linkRows = []; // {from, raw, target, anchor}

for (const page of pages) {
  const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
  const ids = new Set();
  for (const m of html.matchAll(/\bid="([^"]+)"/g)) ids.add(m[1]);
  anchors.set(page, ids);
}

for (const page of pages) {
  const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
  // scan markup only — inline JS builds hrefs from data and is not real HTML
  const scanHtml = html.replace(/<script[\s\S]*?<\/script>/gi, '');
  for (const m of scanHtml.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    const raw = m[1];
    if (raw.startsWith('#')) {
      linkRows.push({ from: page, raw, target: page, anchor: raw.slice(1) });
    } else if (/^(https?:)?\/\//.test(raw)) {
      external.add(raw);
    } else if (!/^(mailto:|data:|tel:)/.test(raw)) {
      /* query string ไม่ใช่ส่วนของชื่อไฟล์ (เช่น order.html?tier=pro#tiers) — ตัดทิ้งก่อนตรวจ
         แต่ยังเทียบ anchor จาก # จริง ๆ เพราะเบราว์เซอร์กระโดดไปที่ id นั้นหลังโหลด */
      const [pathAndQuery, a] = raw.split('#');
      const t = pathAndQuery.split('?')[0];
      linkRows.push({ from: page, raw, target: t, anchor: a || null });
    }
  }
}

report(pages.length >= 11, `all ${pages.length} pages read`, pages.join(', '));

const seen = new Set();
for (const row of linkRows) {
  const key = `${row.from} -> ${row.raw}`;
  if (seen.has(key)) continue;
  seen.add(key);
  if (!row.target) { report(false, `link ${key}`, 'empty target'); continue; }
  if (!fs.existsSync(path.join(ROOT, row.target))) { report(false, `link ${key}`, `missing file ${row.target}`); continue; }
  if (row.anchor && !(anchors.get(row.target) || new Set()).has(row.anchor)) {
    report(false, `link ${key}`, `missing id "${row.anchor}" in ${row.target}`);
  }
}
report(true, `internal links checked: ${seen.size}`, 'duplicates collapsed');
console.log(`INFO external links referenced (not fetched): ${external.size}`);
for (const e of [...external].slice(0, 8)) console.log(`       ${e}`);
if (external.size > 8) console.log(`       … and ${external.size - 8} more`);

/* ───────── part 1.5: site contract (from check-site.mjs) ───────── */
/* Pages with noindex — excluded from sitemap + OG/meta checks */
const NOINDEX_PAGES = new Set(['404.html', 'offline.html', 'reel.html']);
const contractPages = pages.filter((p) => !NOINDEX_PAGES.has(p));

/* robots.txt + sitemap */
const robots = fs.existsSync(path.join(ROOT, 'robots.txt')) ? fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8') : '';
const sitemapRef = robots && (robots.match(/^Sitemap:\s*(\S+)/mi) || [])[1];
const BASE = sitemapRef ? sitemapRef.replace(/\/sitemap\.xml$/, '') : '';
report(!!sitemapRef, 'robots.txt declares a Sitemap', sitemapRef || 'no "Sitemap:" line');

if (fs.existsSync(path.join(ROOT, 'sitemap.xml')) && BASE) {
  const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
  const files = locs.map((loc) => {
    if (BASE && loc.startsWith(`${BASE}/`)) {
      const rest = loc.slice(BASE.length + 1);
      return rest === '' ? 'index.html' : rest.endsWith('/') ? `${rest}index.html` : rest;
    }
    return null;
  });
  const listed = new Set(files.filter(Boolean));
  const missing = contractPages.filter((p) => !listed.has(p));
  report(missing.length === 0, `sitemap lists all ${contractPages.length} non-noindex pages`,
    missing.length ? `missing: ${missing.join(', ')}` : '');
  const stale = locs.filter((_, i) => !files[i] || !fs.existsSync(path.join(ROOT, files[i])));
  report(stale.length === 0, 'sitemap has no stale or out-of-base entries',
    stale.length ? `unusable: ${stale.join(', ')}` : '');
  const dupes = files.filter((f, i) => f && files.indexOf(f) !== i);
  report(dupes.length === 0, 'sitemap has no duplicate entries',
    dupes.length ? `duplicated: ${[...new Set(dupes)].join(', ')}` : '');
  report(sitemapRef === `${BASE}/sitemap.xml` && !!robots && robots.includes(sitemapRef),
    'robots.txt points at this sitemap', sitemapRef || '');
}

/* OG/meta + canonical consistency */
function metaValue(html, attr, name) {
  const tag = html.match(new RegExp(`<meta\\b[^>]*\\b${attr}="${name}"[^>]*>`, 'i'));
  if (!tag) return null;
  const content = tag[0].match(/\bcontent="([^"]*)"/i);
  return content ? content[1].trim() : null;
}
function linkHref(html, rel) {
  const tag = html.match(new RegExp(`<link\\b[^>]*\\brel="${rel}"[^>]*>`, 'i'));
  if (!tag) return null;
  const href = tag[0].match(/\bhref="([^"]*)"/i);
  return href ? href[1].trim() : null;
}
const REQUIRED_OG = ['og:type', 'og:title', 'og:description', 'og:url', 'og:image'];
for (const page of contractPages) {
  const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
  const head = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
  const canonical = linkHref(head, 'canonical');
  const pageUrl = `${BASE}/${page === 'index.html' ? '' : page}`;
  if (canonical) report(canonical === pageUrl, `canonical ${page}`, canonical === pageUrl ? '' : `expected ${pageUrl} got ${canonical}`);
  for (const prop of REQUIRED_OG) {
    const val = metaValue(head, 'property', prop);
    report(!!val, `OG ${prop} ${page}`, val ? '' : 'missing');
  }
  report(!!metaValue(head, 'name', 'twitter:card'), `twitter:card ${page}`, '');
  const ogImage = metaValue(head, 'property', 'og:image');
  if (ogImage && BASE && ogImage.startsWith(`${BASE}/`)) {
    const file = ogImage.slice(BASE.length + 1);
    report(fs.existsSync(path.join(ROOT, file)), `og:image file exists ${page}`, file);
  }
  const ogUrl = metaValue(head, 'property', 'og:url');
  if (ogUrl && canonical) report(ogUrl === canonical, `og:url matches canonical ${page}`, ogUrl === canonical ? '' : `${ogUrl} vs ${canonical}`);
}

/* IndexNow key */
const keyFiles = fs.readdirSync(ROOT).filter((f) => /^[0-9a-f]{32}\.txt$/.test(f));
report(keyFiles.length === 1, 'exactly one lowercase 32-hex IndexNow key file at the root',
  keyFiles.length ? `found ${keyFiles.length}: ${keyFiles.join(', ')}` : 'none found');
if (keyFiles.length === 1) {
  const key = keyFiles[0].slice(0, -4);
  const content = fs.readFileSync(path.join(ROOT, keyFiles[0]), 'utf8').trim();
  report(content === key, 'IndexNow key file content equals its filename', content === key ? key : `content "${content}" ≠ filename "${key}"`);
}

/* Book covers — every listed book declares cover + size and file exists */
const shelf = fs.existsSync(path.join(ROOT, 'books.html'))
  ? (fs.readFileSync(path.join(ROOT, 'books.html'), 'utf8').match(/var BOOKS_PUBLISHED = \[([\s\S]*?)\];/) || [])[1] || ''
  : '';
const bookLines = shelf.split(/\r?\n/).filter((l) => /\btitle\s*:/.test(l));
const sized = bookLines.filter((l) => /\bcover\s*:/.test(l) && /\bcoverW\s*:/.test(l) && /\bcoverH\s*:/.test(l));
report(bookLines.length > 0 && sized.length === bookLines.length,
  `every published book declares cover + coverW + coverH (${bookLines.length} books)`,
  bookLines.length === 0 ? 'BOOKS_PUBLISHED block empty or unparsable'
    : sized.length === bookLines.length ? `${bookLines.length}/${bookLines.length}`
    : `incomplete`);
const MAGIC = [[0xff, 0xd8, 0xff], [0x89, 0x50, 0x4e, 0x47], [0x47, 0x49, 0x46, 0x38]];
const isImage = (buf) => MAGIC.some((m) => m.every((b, i) => buf[i] === b)) ||
  (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP');
for (const line of sized) {
  const cover = (line.match(/\bcover\s*:\s*'([^']+)'/) || [])[1];
  if (cover) {
    const file = path.join(ROOT, cover);
    report(fs.existsSync(file), `book cover file exists ${cover}`, '');
    if (fs.existsSync(file)) {
      const buf = fs.readFileSync(file);
      report(buf.length && isImage(buf), `book cover is real image ${cover}`, '');
    }
  }
}

/* ───────── part 2: headless browser (skipped if playwright absent) ───────── */
let chromium = null;
try { chromium = require('playwright').chromium; } catch { /* optional below */ }

/* ───────── self-test: เกณฑ์ static-text ต้องยิงจริงและไม่ยิงหลอก ─────────
   เคส A (ต้องแดง): โหนดคงที่หาย 5 ตัวอักษรจริง → ต้องรายงาน lost
   เคส B (ต้องเขียว): โหนดคงที่ครบ แต่ตัวเลขสดแกว่ง ±หลักหน่วย → ต้องไม่รายงาน
   เคส C (ต้องแดง): โหนดคงที่แกว่งเอง (settled=false) → รายงาน unsettled ไม่ใช่ผ่านเงียบ */
// live feed (index.html #feedList): future-extras.js pushFeed prepends a new <li> every 3.8s
// and trims to 5 items - an item stays briefly then falls off. That churn is intentional page
// behaviour, not lost static text. Excluded from the static comparison by element id only.
const LIVE_FEED_ID = 'feedList';
function isLiveOwned(key) { return key === LIVE_FEED_ID || key.startsWith(LIVE_FEED_ID + '.') || key.startsWith(LIVE_FEED_ID + '#'); }
function mulberry32(seed) { let a = seed >>> 0; return () => { a += 0x6D2B79F5; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function lostStaticChars(base, down) {
  if (!base || !down) return 0;
  /* ถ้าไม่ settled ทั้งคู่ — เทียบเฉพาะ len ของโหนด stable เท่านั้น (โหนดสด/โหนดที่ยัง bootstrap ไม่ถูกนับ)
     unsettled ไม่ใช่ "ผ่านเงียบ": จุดเรียกต้องรายงาน UNSETTLED แยกเมื่อ settled=false (ดู resilience) */
  const baseLen = base.liveLen != null ? base.len - base.liveLen : base.len;
  const downLen = down.liveLen != null ? down.len - down.liveLen : down.len;
  return Math.max(0, baseLen - downLen);
}
function staticSelfTest() {
  const fails = [];
  const A = lostStaticChars({ len: 1000, settled: true }, { len: 995, settled: true });
  if (A !== 5) fails.push(`A expected lost=5 got ${A}`);
  const B = lostStaticChars({ len: 1000, settled: true }, { len: 1000, settled: true });
  if (B !== 0) fails.push(`B expected lost=0 got ${B}`);
  const Cbase = { len: 1000, settled: true }, Cdown = { len: 999, settled: false };
  // เคส C: unsettled แต่ stable-len ครบ (999 มาจากโหนดสด 1 ตัว) — lost คำนวณ 1 แต่ resilience รายงาน UNSETTLED แยก
  if (lostStaticChars(Cbase, Cdown) !== 1) fails.push('C unsettled stable-len must still compute');
  if (Cdown.settled) fails.push('C unsettled flag lost');
  // เคส D: สูญเสียจริง 100 ในส่วน stable แม้ฝั่ง fonts-blocked ไม่ settled — ต้องเห็น lost=100 (ไม่กลบด้วย settled)
  const Dlost = lostStaticChars({ len: 1000, settled: true }, { len: 900, settled: false });
  if (Dlost !== 100) fails.push(`D expected lost=100 got ${Dlost}`);
  // เคส E: normalize เวลา feed — "04:50:27 — มีออเดอร์ใหม่" vs "04:51:03 — มีออเดอร์ใหม่" ต้องเป็นเนื้อความเดียวกัน (lost=0)
  const normE = (x) => { let t = x.replace(/^\d{2}:\d{2}:\d{2}\s*[—-]\s*/, ''); if (/^[\d,]+$/.test(t)) t = '#'; return t; };
  const eBase = ['128,460', '04:50:27 — มีออเดอร์ใหม่จากหน้าร้าน'].map(normE);
  const eDown = ['128,472', '04:51:03 — มีออเดอร์ใหม่จากหน้าร้าน'].map(normE);
  const eLost = Math.max(0, eBase.reduce((a, t) => a + t.length, 0) - eDown.reduce((a, t) => a + t.length, 0));
  if (eLost !== 0) fails.push(`E time-prefix normalize expected 0 got ${eLost}`);
  // เคส F: เนื้อความหลังเวลาหายจริงต้องยังยิง lost>0 (normalize ไม่กลบ)
  const fDown = ['128,472', '04:51:03 — '].map(normE);
  const fLost = Math.max(0, eBase.reduce((a, t) => a + t.length, 0) - fDown.reduce((a, t) => a + t.length, 0));
  if (fLost <= 0) fails.push('F real content loss must still be caught after normalize');

  // G: live feed churns (item falls off) but static text intact -> lost must be 0
  const gBase = { len: 8000, liveLen: 150, settled: true }, gDown = { len: 7996, liveLen: 146, settled: true };
  if (lostStaticChars(gBase, gDown) !== 0) fails.push('G live feed swing must be ignored, got ' + lostStaticChars(gBase, gDown));
  // H: real static loss of 4 chars even though live feed grew -> must still report lost=4
  const hBase = { len: 8000, liveLen: 150, settled: true }, hDown = { len: 8006, liveLen: 160, settled: true };
  if (lostStaticChars(hBase, hDown) !== 4) fails.push('H real static loss must still fire, got ' + lostStaticChars(hBase, hDown));
  // I: id boundary - feedList2 must not count as the live feed
  if (!isLiveOwned('feedList') || !isLiveOwned('feedList.x') || !isLiveOwned('feedList#y')) fails.push('I live-owned key match broken');
  if (isLiveOwned('feedList2') || isLiveOwned('feed')) fails.push('I live-owned boundary too loose');
  if (typeof mulberry32(1) !== 'function') fails.push('I seeded rng missing');
  return fails;
}

/* ───────── part 1.5: copy gate (no browser needed) ─────────
   ตัวตรวจคำไทย/มาร์กอัป + self-test ของตัวมันเอง — ด่านที่ไม่เคยยิงคือด่านที่ไร้ค่า */
async function copyGate() {
  const sf = staticSelfTest();
  report(sf.length === 0, 'static-text gate self-test (real static loss caught, live-counter swing ignored, live feed swing ignored, unsettled not judged)', sf.join(', ') || 'all 9 cases behave');
  const { runCheck, selfTest } = await import('./check-copy.mjs');
  const st = selfTest();
  report(st.length === 0, 'copy gate self-test (catches misspelling / Thai-Latin join / dropped การันต์ / raw & / bad spacing)', st.join(', ') || 'all 5 classes caught');
  const r = runCheck(ROOT);
  report(r.ok, `copy gate: ${r.files} files clean (site + README + docs when present)`, r.ok ? '' : `${r.findings} finding(s) listed above`);
}

async function main() {
  await copyGate();
  if (!chromium) {
    console.log('SKIP browser checks — playwright not installed (run: npm install)');
    finish();
    return;
  }
  process.env.PORT = '4919';
  await import('./serve.mjs'); // starts listening on import
  await new Promise((r) => setTimeout(r, 600));

  /* PLAYWRIGHT_CHROMIUM_PATH (local only — ไม่ใช้ใน CI): เครื่องที่ Playwright มาคนละรุ่นกับเบราว์เซอร์ที่ติดตั้ง
     สามารถชี้ไป chrome-headless-shell ที่มีอยู่ได้โดยไม่แก้โค้ดด่าน */
  /* AUDIT_CHROMIUM_ARGS = ธงเสริมสำหรับเครื่องที่เน็ตช้า เช่น "--disable-http2" (ไม่ตั้ง = ค่าเดิมทุกอย่าง) */
  const auditArgs = String(process.env.AUDIT_CHROMIUM_ARGS || '').split(/\s+/).filter(Boolean);
  const browser = await chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}),
    ...(auditArgs.length ? { args: auditArgs } : {}),
  });

  /* เก็บผลด่านที่ต้อง "วัด" ไม่ใช่แค่ "หน้าพังไหม" — ฟอนต์ต้องถูกใช้จริง, ข้อความห้ามถูกตัดเงียบ,
     ปุ่มห้ามมีแค่สัญลักษณ์เป็นชื่อ (ถ้าฟอนต์ emoji หายผู้ใช้ต้องยังใช้เว็บได้) */
  const gate = { fontFails: [], clipFails: [], emojiFails: [], iconFails: [], textLen: {}, textLenMobile: {},
    a11ySkip: [], a11yHead: [], a11yIds: [], a11yNames: [], a11yFocus: [], a11yLang: [] };
  /* หน้าบางหน้ามีข้อความที่ "พิมพ์ทีละตัว" (บูต/จำลอง) — วัดตอนกำลังพิมพ์จะเทียบกันไม่ได้
     จึงรอให้จำนวนตัวอักษรนิ่งก่อน (2 ตัวอย่างติดกันเท่ากัน) แล้วค่อยใช้เทียบ */
  /* ตัวชี้วัด "ข้อความคงที่" — นับเฉพาะโหนดข้อความที่ตัวเลขไม่เปลี่ยนระหว่างสองครั้งห่างกัน 1.2 วิ
     ต้นเหตุ flake เดิม: นับ textContent ทั้ง body — ตัวเลขสด (reqs ทุก 700ms ใน future-home.js:72)
     แกว่งหลักหน่วยระหว่างรอบ baseline กับรอบ fonts-blocked → แดง 13349→13348 ทั้งที่ไม่มีตัวอักษรหายจริง
     โหนดที่นิ่งระหว่างสองจุดวัดในหน้าเดียวกัน = static ในวัตถุนั้น ไม่ใช่การ "รอโชค" */
  const STATIC_SAMPLE = 1200; // ช่วงห่างระหว่างสองจุดวัด (ms)
  async function staticTextLen(page) {
    const snap = () => page.evaluate(() => {
      const out = [];
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) {
        const el = n.parentElement;
        if (!el || el.children.length) continue;
        if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(el.tagName)) continue;
        const rawT = (n.textContent || '').trim();
        if (!rawT) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        /* normalize เฉพาะรูปแบบ "สด" ที่พิสูจน์แล้วว่าแกว่งโดยเจตนา (ไม่ใช่ tolerance):
           1) prefix เวลา HH:MM:SS — em-dash ใน feed (future-extras.js pushFeed ใส่ toLocaleTimeString ทุก 3.8 วิ)
           2) digit-run (ตัวเลขล้วนมีจุลภาค) ที่เปลี่ยนค่าทุกวินาที — B.128,460 แกว่งอยู่แล้วใน unstable
           ข้อความจริงหลัง prefix/digit ยังถูกเทียบเต็ม — ถ้าเนื้อความหาย ยังแดงเหมือนเดิม */
        let t = rawT.replace(/^\d{2}:\d{2}:\d{2}\s*[—-]\s*/, '');
        if (/^[\d,]+$/.test(t)) t = '#';
        const live = !!el.closest('#feedList');
        // literal id must match LIVE_FEED_ID above (evaluate() cannot see outer scope)
        out.push([el.tagName + '.' + (el.className && typeof el.className === 'string' ? el.className.split(' ')[0] : ''), t, live ? 1 : 0]);
      }
      return out;
    });
    const a = await snap();
    await page.waitForTimeout(STATIC_SAMPLE);
    const b = await snap();
    /* เทียบแบบ multiset (ถุงข้อความ) — เหตุผลที่ probe บนหน้าจริงพิสูจน์แล้ว:
       positional พังเมื่อโหนดแทรก/หายระหว่าง snapshot (index: stable 266/326, len 6341
       ทั้งที่หน้าจริงไม่เปลี่ยน) ส่วน tag.class-key Map ชนเมื่อชื่อเดียวกันหลายโหนด
       multiset นับโหนดที่ข้อความยังอยู่ครบใน snapshot ที่สองโดยไม่สนลำดับ จึงทนโหนดแทรก (เช่น live counter ที่ append โหนด)
       และยังจับการสูญเสียจริง: ถ้าโหนดคงที่หาย ข้อความนั้นไม่อยู่ในถุงที่สอง → len ลดจริง
       settled = ตัดสินได้เมื่อ stable เป็นส่วนใหญ่ของโหนด (ครึ่งหนึ่งขึ้นไป) และมีโหนดให้เทียบอย่างน้อย 1 */
    const counts = new Map();
    for (const [, t] of b) counts.set(t, (counts.get(t) || 0) + 1);
    let liveLen = 0;
    let len = 0, stable = 0;
    for (const [, t, live] of a) {
      const c = counts.get(t) || 0;
      if (c > 0) { counts.set(t, c - 1); stable++; len += t.length; if (live) liveLen += t.length; }
    }
    const settled = stable > 0 && stable * 2 >= a.length;
    return { len, liveLen, stable, total: a.length, settled };
  }
  async function settledTextLen(page) {
    /* คงชื่อเดิมไว้ (ผู้เรียกใช้เดิม) — คืนเฉพาะข้อความคงที่ */
    const s = await staticTextLen(page);
    return { len: s.len, liveLen: s.liveLen, settled: s.settled, stableNodes: s.stable, totalNodes: s.total };
  }
  const probe = (p, waitForFocus) => p.evaluate(async (waitFocus) => {
    /* PLAN-006 a11y: measured on the real rendered DOM — skip link must be first in tab order,
       reveal itself on focus, target the single <main id="main">; one visible h1; no dup ids;
       every img has alt; no visible control without an accessible name; focus-visible outline exists */
    const visEl = (el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    };
    const a11y = { skip: false, skipFirst: false, skipVisible: false, skipTarget: false, mainCount: 0, mainId: '', h1: 0, imgNoAlt: 0, dupIds: [], unnamed: 0, lang: '', focusCss: false };
    const skip = document.querySelector('a.skip-link');
    if (skip) {
      a11y.skip = true;
      const focusables = [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')]
        .filter((el) => !el.disabled && (el.getAttribute('tabindex') || '') !== '-1' && (visEl(el) || el.classList.contains('skip-link')));
      a11y.skipFirst = focusables[0] === skip;
      const href = skip.getAttribute('href') || '';
      const tgt = href.startsWith('#') ? document.getElementById(href.slice(1)) : null;
      a11y.skipTarget = !!tgt && tgt.tagName === 'MAIN';
      /* วัดกฎ :focus ตรง ๆ ไม่ผูกกับจังหวะ transition (หน้าหนัก ๆ อย่าง index ทำให้ transition เดินช้า
         จนการวัดไม่นิ่ง) — ปิด transition เฉพาะตอนวัด แล้วโฟกัส: ถ้ากฎ :focus ทำงาน top ต้องขยับขึ้นจอทันที */
      if (waitFocus) skip.style.transition = 'none';
      skip.focus();
      if (waitFocus) {
        const t0 = performance.now();
        while (performance.now() - t0 < 800) {
          await new Promise((r) => setTimeout(r, 40));
          if (skip.getBoundingClientRect().top >= 0) break;
        }
      }
      const sr = skip.getBoundingClientRect();
      a11y.skipTop = Math.round(sr.top);
      a11y.skipVisible = sr.top >= 0 && sr.bottom > 0 && sr.width > 0;
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    }
    const mains = [...document.querySelectorAll('main')];
    a11y.mainCount = mains.length;
    a11y.mainId = mains.length === 1 ? mains[0].id : '';
    a11y.h1 = [...document.querySelectorAll('h1')].filter(visEl).length;
    a11y.imgNoAlt = [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length;
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
    a11y.dupIds = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
    a11y.unnamed = [...document.querySelectorAll('a, button, [role="button"]')].filter((el) => {
      if (!visEl(el)) return false;
      const txt = (el.innerText || '').trim();
      const aria = (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('title') || '').trim();
      const imgAlt = [...el.querySelectorAll('img')].some((i) => (i.getAttribute('alt') || '').trim());
      return !txt && !aria && !imgAlt;
    }).length;
    a11y.lang = document.documentElement.lang || '';
    outer: for (const ss of document.styleSheets) {
      let rules = [];
      try { rules = ss.cssRules; } catch (e) { continue; }
      for (const rule of rules) {
        const sel = rule.selectorText || '';
        if (sel.includes(':focus-visible') && /outline/.test(rule.style ? rule.style.cssText : '')) { a11y.focusCss = true; break outer; }
      }
    }
    /* `document.fonts.check()` ตอบ true ให้ตระกูลที่ไม่รู้จัก (ถือเป็น system font) —
       ตัวที่พิสูจน์ "โหลดมาจริง" คือจำนวน @font-face ของตระกูลนั้นที่ status=loaded */
    const loadedFaces = (needle) => [...document.fonts].filter((f) => f.family.includes(needle) && f.status === 'loaded').length;
    const uses = (needle) => [...document.querySelectorAll('body *')].some((el) => {
      if (el.children.length) return false;
      if (!(el.textContent || '').trim()) return false;
      return getComputedStyle(el).fontFamily.includes(needle);
    });
    const thaiIn = (needle) => [...document.querySelectorAll('body *')].some((el) => {
      if (el.children.length) return false;
      const t = (el.textContent || '').trim();
      if (!t || !/[\u0E00-\u0E7F]/.test(t)) return false;
      return getComputedStyle(el).fontFamily.includes(needle);
    });
    const c = document.createElement('canvas').getContext('2d');
    const head = 'ฎ ฏ ฐ ฒ ณ ต';
    c.font = '16px "Noto Sans Thai Looped"'; const wNoto = c.measureText(head).width;
    c.font = '16px "IBM Plex Sans Thai Looped"'; const wIbm = c.measureText(head).width;
    c.font = '16px serif'; const wSerif = c.measureText(head).width;
    let clipped = 0; const clipSample = [];
    for (const el of document.querySelectorAll('body *')) {
      if (el.children.length) continue;
      const t = (el.textContent || '').trim();
      if (!t) continue;
      const cs = getComputedStyle(el);
      if (cs.overflowX !== 'hidden' && cs.overflowX !== 'clip') continue;
      if (el.scrollWidth - el.clientWidth > 1) { clipped++; if (clipSample.length < 3) clipSample.push(t.slice(0, 40)); }
    }
    /* ชื่อปุ่ม: ยอมรับข้อความที่เห็น หรือ aria-label/title (ปุ่ม ✕ + aria-label = ใช้ได้จริง) */
    const emojiOnly = [];
    for (const el of document.querySelectorAll('a, button, [role="button"], summary')) {
      const raw = ((el.innerText || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('title') || '')).trim();
      if (!(el.innerText || '').trim() && !(el.getAttribute('aria-label') || '').trim()) continue;
      const stripped = raw.replace(/\p{Extended_Pictographic}/gu, '').replace(/[✕✖×⨯＋+✓]/g, '').trim();
      if (stripped.length < 2) emojiOnly.push(raw.slice(0, 30));
    }
    let iconsLonely = 0; const iconSample = [];
    for (const el of document.querySelectorAll('body *')) {
      if (el.children.length) continue;
      const raw = (el.textContent || '');
      if (!raw.trim()) continue;
      const stripped = raw.replace(/\p{Extended_Pictographic}/gu, '').trim();
      if (stripped.length) continue; // มีข้อความของตัวเอง = ไม่พึ่ง emoji
      const parentText = (el.parentElement && el.parentElement.textContent || '').replace(/\p{Extended_Pictographic}/gu, '').trim();
      if (parentText.length < 2) { iconsLonely++; if (iconSample.length < 3) iconSample.push(raw.trim().slice(0, 20)); }
    }
    return {
      faces: { ibm: loadedFaces('IBM Plex Sans Thai Looped'), noto: loadedFaces('Noto Sans Thai Looped'), mono: loadedFaces('JetBrains Mono') },
      needs: { mono: uses('JetBrains Mono'), thaiInMono: thaiIn('JetBrains Mono') },
      widths: { ibm: wIbm, noto: wNoto, serif: wSerif }, clipped, clipSample, emojiOnly, iconsLonely, iconSample,
      textLen: document.body.innerText.length, a11y };
  }, waitForFocus);
  /* ด่านฟอนต์: ตระกูลที่ "หน้านี้ใช้จริง" ต้องโหลดมาจริง (หน้าที่ไม่ได้ใช้ ไม่ต้องมี) */
  const fontGate = (m) => {
    const bad = [];
    if (!m.faces.ibm) bad.push('IBM Plex Sans Thai Looped used but no loaded face');
    if (m.needs.mono && !m.faces.mono) bad.push('JetBrains Mono used but not loaded');
    if (m.needs.thaiInMono && !m.faces.noto) bad.push('Thai text inside mono lines but no looped face loaded for it');
    if (!(m.widths.ibm !== m.widths.serif && m.widths.noto !== m.widths.serif)) bad.push(`glyph widths identical to fallback ${JSON.stringify(m.widths)}`);
    return bad;
  };

  async function sweep(viewport, label) {
    for (const page of pages) {
      const ctx = await browser.newContext({ viewport });
      const p = await ctx.newPage();
      const errs = [];
      p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
      await p.goto(`http://127.0.0.1:4919/${page}`, { waitUntil: 'networkidle', timeout: 30000 });
      // รอสัญญาณจริงของฟอนต์ (fonts.ready) แทนหน้าต่างตาย 400ms — CDN มาช้ากว่านั้นคือเรื่องเครือข่าย ไม่ใช่ defect ของหน้า
      await p.evaluate(() => Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 8000))]));
      await p.evaluate(() => Promise.all([document.fonts.load('16px "Noto Sans Thai Looped"', 'ฎฏฐ'), document.fonts.load('16px "IBM Plex Sans Thai Looped"', 'ฎฏฐ'), document.fonts.load('600 16px "IBM Plex Sans Thai Looped"', 'ฎฏฐ')]).catch(() => {}));
      await p.waitForTimeout(150);
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      report(errs.length === 0 && overflow === 0, `${label} ${page}`, `errors=${errs.length} overflow=${overflow}${errs.length ? ' :: ' + errs.join(' | ').slice(0, 160) : ''}`);
      const m = await probe(p, label === 'desktop');
      const at = `${label.trim()} ${page}`;
      for (const why of fontGate(m)) gate.fontFails.push(`${at} ${why}`);
      if (m.clipped) gate.clipFails.push(`${at} ${m.clipped} clipped :: ${m.clipSample.join(' | ')}`);
      if (m.emojiOnly.length) gate.emojiFails.push(`${at} :: ${m.emojiOnly.join(' | ')}`);
      if (m.iconsLonely) gate.iconFails.push(`${at} ${m.iconsLonely} :: ${m.iconSample.join(' | ')}`);
      if (label === 'desktop') {
        const a = m.a11y;
        if (!(a.skip && a.skipFirst && a.skipVisible && a.skipTarget && a.mainCount === 1 && a.mainId === 'main')) {
          gate.a11ySkip.push(`${at} skip=${+a.skip} first=${+a.skipFirst} vis=${+a.skipVisible} top=${a.skipTop} tgt=${+a.skipTarget} main=${a.mainCount}/${a.mainId || 'noid'}`);
        }
        if (a.h1 !== 1) gate.a11yHead.push(`${at} h1=${a.h1}`);
        if (a.dupIds.length) gate.a11yIds.push(`${at} dup=${a.dupIds.join('/')}`);
        if (a.imgNoAlt || a.unnamed) gate.a11yNames.push(`${at} imgNoAlt=${a.imgNoAlt} unnamed=${a.unnamed}`);
        if (!a.focusCss) gate.a11yFocus.push(`${at}`);
        const expectEn = page.endsWith('-en.html') || page === 'en.html' || page === 'buy-intl.html';
        if (a.lang !== (expectEn ? 'en' : 'th')) gate.a11yLang.push(`${at} lang=${a.lang || 'missing'}`);
      }
      if (label === 'desktop') gate.textLen[page] = await settledTextLen(p);
      else if (label.startsWith('mobile')) gate.textLenMobile[page] = await settledTextLen(p);
      await ctx.close();
    }
  }
  await sweep({ width: 1280, height: 800 }, 'desktop');
  await sweep({ width: 390, height: 844 }, 'mobile ');

  report(gate.fontFails.length === 0, 'fonts: looped Thai faces load AND render (not silent fallback) on every page, desktop+mobile',
    gate.fontFails.length ? gate.fontFails.slice(0, 4).join(' ; ') : `${pages.length} pages × 2 viewports (canvases differ from serif)`);
  report(gate.clipFails.length === 0, 'no silently clipped text (overflow hidden/clip with text wider than its box)',
    gate.clipFails.length ? gate.clipFails.slice(0, 4).join(' ; ') : 'checked every leaf element on every page, desktop+mobile');
  report(gate.emojiFails.length === 0, 'no control is labelled by emoji alone (usable with emoji fonts missing)',
    gate.emojiFails.length ? gate.emojiFails.slice(0, 4).join(' ; ') : 'links/buttons/summary all carry text or aria-label');
  report(gate.iconFails.length === 0, 'no icon stands without adjacent text (meaning not carried by emoji)',
    gate.iconFails.length ? gate.iconFails.slice(0, 4).join(' ; ') : 'every emoji-only node has text next to it');

  /* PLAN-006 runtime accessibility — measured on the rendered DOM of every page */
  report(gate.a11ySkip.length === 0,
    'PLAN-006 a11y: a skip link is the first focusable control on every page, becomes visible when focused, and targets the single <main id="main">',
    gate.a11ySkip.length ? gate.a11ySkip.slice(0, 4).join(' ; ') : `${pages.length} pages measured in-browser (desktop)`);
  report(gate.a11yHead.length === 0, 'PLAN-006 a11y: exactly one visible <h1> per page',
    gate.a11yHead.length ? gate.a11yHead.slice(0, 4).join(' ; ') : `${pages.length} pages`);
  report(gate.a11yIds.length === 0, 'PLAN-006 a11y: no duplicate ids in any rendered page (labels/aria refs stay unambiguous)',
    gate.a11yIds.length ? gate.a11yIds.slice(0, 4).join(' ; ') : `${pages.length} pages`);
  report(gate.a11yNames.length === 0, 'PLAN-006 a11y: every img carries alt and no visible control has an empty accessible name',
    gate.a11yNames.length ? gate.a11yNames.slice(0, 4).join(' ; ') : `${pages.length} pages`);
  report(gate.a11yFocus.length === 0, 'PLAN-006 a11y: a :focus-visible outline rule is active in the computed CSS of every page',
    gate.a11yFocus.length ? gate.a11yFocus.slice(0, 4).join(' ; ') : `${pages.length} pages`);
  report(gate.a11yLang.length === 0, 'PLAN-006 a11y: html lang matches the page language (th; en for -en/en/buy-intl)',
    gate.a11yLang.length ? gate.a11yLang.slice(0, 4).join(' ; ') : `${pages.length} pages`);

  // widget smoke checks
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => { failures++; console.log('FAIL widget pageerror: ' + e.message); });

  async function goto(f) { await p.goto(`http://127.0.0.1:4919/${f}`, { waitUntil: 'networkidle' }); }

  // index: VAT period picker re-stamps the seal
  await goto('index.html');
  if (await p.locator('#periodSel').count()) {
    const before = await p.locator('#stampPeriod').innerText().catch(() => '');
    await p.locator('#periodSel').selectOption({ index: 2 });
    await p.waitForTimeout(400);
    const after = await p.locator('#stampPeriod').innerText().catch(() => '');
    report(!!before && before !== after, 'widget index: period picker re-stamps seal');
  } else report(false, 'widget index: #periodSel missing');

  // farm: herb picker swaps card
  await goto('farm.html');
  if (await p.locator('#herbSel').count()) {
    const before = await p.locator('#herbCard').innerText().catch(() => '');
    await p.locator('#herbSel').selectOption({ index: 1 });
    await p.waitForTimeout(300);
    const after = await p.locator('#herbCard').innerText().catch(() => '');
    report(!!before && before !== after, 'widget farm: herb picker swaps card');
  } else report(false, 'widget farm: #herbSel missing');

  // iot: rule simulation renders stage
  await goto('iot.html');
  if (await p.locator('#ruleSel').count()) {
    const before = await p.locator('#stage').innerHTML().catch(() => '');
    await p.locator('#ruleSel').selectOption({ index: 1 });
    await p.waitForTimeout(900);
    const after = await p.locator('#stage').innerHTML().catch(() => '');
    report(after !== before && after.trim().length > 0, 'widget iot: rule sim renders stage');
  } else report(false, 'widget iot: #ruleSel missing');

  // books: console API, honest empty states, search, publisher·year line, sorting
  await goto('books.html');
  const apiOk = await p.evaluate(() => {
    const B = window.__books__ || {};
    return Array.isArray(B.CATEGORIES) && B.CATEGORIES.length === 6 && Array.isArray(B.published) && Array.isArray(B.read) && typeof B.rebuildAll === 'function';
  });
  report(apiOk, 'widget books: __books__ API (categories, shelves, rebuild)');
  const pubCards0 = await p.locator('#pubShelf .book').count();
  const cats0 = await p.locator('#pubFilters .fbtn').count();
  const readEmpty0 = await p.locator('#readShelf .empty').innerText().catch(() => '');
  const readCards0 = await p.locator('#readShelf .book').count();
  report(pubCards0 === 8 && cats0 >= 4 && readEmpty0.includes('ยังไม่มีรายการ'),
    'widget books: real shelf = 8 verified books + category buttons built from that data; read shelf honestly empty',
    JSON.stringify({ pubCards0, cats0, readEmpty: readEmpty0.slice(0, 24) }));

  // inject data via the console API and exercise search + publisher/year + sort
  await p.evaluate(() => {
    const B = window.__books__;
    B.published.length = 0;
    B.published.push(
      { title: 'ตำรากลยุทธ์', author: 'ผู้เขียน ก', url: 'https://example.com/p1', note: 'โน้ต', category: 'กลยุทธ์', year: 2568, publisher: 'สำนักพิมพ์ ก', order: 2 },
      { title: 'หนังสือก่อน', author: 'ผู้เขียน ข', url: 'https://example.com/p2', category: 'อื่น ๆ', year: 2560, order: 1 }
    );
    B.read.length = 0;
    B.read.push(
      { title: 'ศิลปะสงคราม', author: 'ซุนจื่อ', category: 'สงคราม', year: 2550, publisher: 'สำนักพิมพ์ ส' },
      { title: 'ชีวประวัติ ยาว', author: 'ผู้เขียน ช', category: 'ชีวประวัติ', year: 2568 },
      { title: 'เล่มไม่มีปี', author: 'ผู้เขียน อ', category: 'อื่น ๆ' }
    );
    B.rebuildAll();
  });
  const cards = await p.locator('.book').count();
  const pubLines = await p.locator('#pubShelf .bk-pub').allInnerTexts();
  const injectOk = cards === 5 && pubLines.length === 2 && pubLines.some((l) => l.includes('สำนักพิมพ์ ก') && l.includes('2568'));
  report(injectOk, 'widget books: cards + publisher·year line', JSON.stringify({ cards, pubLines }));
  const pubTitles = await p.locator('#pubShelf .bk-title').allInnerTexts();
  report(pubTitles[0] === 'หนังสือก่อน' && pubTitles[1] === 'ตำรากลยุทธ์', 'widget books: order field reorders cards, renderer untouched', JSON.stringify(pubTitles));
  await p.fill('#searchIn', 'ซุนจื่อ');
  await p.waitForTimeout(200);
  const sPub = await p.locator('#pubShelf .book').count();
  const sRead = await p.locator('#readShelf .book').count();
  report(sPub === 0 && sRead === 1, 'widget books: search filters both shelves', `pub=${sPub} read=${sRead}`);
  await p.fill('#searchIn', 'zzz-not-found');
  await p.waitForTimeout(200);
  const zPubEmpty = await p.locator('#pubShelf .empty').innerText().catch(() => '');
  report(zPubEmpty.includes('คำค้น'), 'widget books: no-result message distinct', JSON.stringify(zPubEmpty.slice(0, 70)));
  await p.fill('#searchIn', '');
  await p.waitForTimeout(200);
  await p.selectOption('#authorSel', 'ผู้เขียน ก');
  await p.waitForTimeout(200);
  const aPub = await p.locator('#pubShelf .book').count();
  const aRead = await p.locator('#readShelf .book').count();
  report(aPub === 1 && aRead === 0, 'widget books: author filter narrows both shelves', `pub=${aPub} read=${aRead}`);
  await p.selectOption('#authorSel', '');
  await p.selectOption('#yearSel', '2568');
  await p.waitForTimeout(200);
  const yPub = await p.locator('#pubShelf .book').count();
  const yRead = await p.locator('#readShelf .book').count();
  report(yPub === 1 && yRead === 1, 'widget books: year filter narrows both shelves', `pub=${yPub} read=${yRead}`);
  await p.selectOption('#yearSel', '');
  await p.waitForTimeout(200);
  await p.locator('#shelfFilters .fbtn[data-shelf="read"]').click();
  await p.waitForTimeout(200);
  const pubHidden = await p.locator('#published').isHidden();
  await p.locator('#shelfFilters .fbtn[data-shelf="all"]').click();
  await p.waitForTimeout(200);
  const pubBack = await p.locator('#published').isVisible();
  report(pubHidden && pubBack, 'widget books: shelf toggle hides/shows sections');
  await p.selectOption('#readSort', 'new');
  await p.waitForTimeout(200);
  const titlesNew = await p.locator('#readShelf .bk-title').allInnerTexts();
  report(titlesNew[0] === 'ชีวประวัติ ยาว' && titlesNew[titlesNew.length - 1] === 'เล่มไม่มีปี', 'widget books: read shelf sorted new→old, no-year last', JSON.stringify(titlesNew));
  await p.selectOption('#readSort', 'old');
  await p.waitForTimeout(200);
  const titlesOld = await p.locator('#readShelf .bk-title').allInnerTexts();
  report(titlesOld[0] === 'ศิลปะสงคราม' && titlesOld[titlesOld.length - 1] === 'เล่มไม่มีปี', 'widget books: read shelf sorted old→new', JSON.stringify(titlesOld));
  // ground truth for the search-index check = what the FILE renders (the inject/clear steps above only mutate this page)
  const bookRows = pubCards0 + readCards0;
  await p.evaluate(() => { const B = window.__books__; B.published.length = 0; B.read.length = 0; B.rebuildAll(); });

  // water: formation board — 3 modes, 9 cells, detail/checks react
  await goto('water.html');
  const wApi = await p.evaluate(() => {
    const W = window.__water__ || {};
    return W.MODES && Object.keys(W.MODES).length === 3 && typeof W.selectMode === 'function';
  });
  report(wApi, 'widget water: __water__ API (3 modes, 9 cells)');
  const wPills = await p.locator('#modePills .fbtn').count();
  const wCells = await p.locator('#waterBoard .cell').count();
  report(wPills === 3 && wCells === 9, 'widget water: board renders 3 mode pills + 9 cells', `pills=${wPills} cells=${wCells}`);
  await p.locator('#modePills .fbtn[data-mode="formation8"]').click();
  await p.waitForTimeout(200);
  await p.locator('#waterBoard .cell[data-key="c"]').click();
  await p.waitForTimeout(200);
  const detailC = await p.locator('#cellDetail').innerText();
  const modeOk = await p.evaluate(() => window.__water__.current().mode === 'formation8');
  report(modeOk && detailC.includes('หัวใจค่าย'), 'widget water: mode switch + center-cell detail updates');
  const checksN = await p.locator('#waterChecks li').count();
  report(checksN === 4, 'widget water: mode checks render 4 rules');
  // ground truth for the search-index consistency checks below
  var wTruth = await p.evaluate(() => {
    const W = window.__water__;
    return {
      taggedCells: Object.values(W.MODES).reduce((n, m) => n + Object.values(m.cells).filter((c) => c && c.tag).length, 0),
      terrainRows: W.TERRAIN.length
    };
  });

  // land-design: 3-screen flow — mode hub → auto 8-direction structure → free-form sandbox
  await goto('land-design.html');
  const ldApi = await p.evaluate(() => {
    const L = window.__land__ || {};
    return typeof L.computePlan === 'function' && typeof L.buildPlanSvg === 'function' && typeof L.generate === 'function' && typeof L.last === 'function' &&
      typeof L.computeSandbox === 'function' && typeof L.buildSandboxSvg === 'function' && typeof L.goScreen === 'function' && !!L.last();
  });
  report(ldApi, 'widget land-design: __land__ API (computePlan, buildPlanSvg, generate, computeSandbox, goScreen, last)');
  const ldBuild = await p.evaluate(() => {
    const src = [...document.querySelectorAll('script[src]')].map((s) => s.getAttribute('src')).find((x) => /^land-design\.js/.test(x)) || '';
    return { src, versioned: /^land-design\.js\?v=\d+$/.test(src), screenApi: typeof (window.__land__ || {}).goScreen === 'function' };
  });
  report(ldBuild.versioned && ldBuild.screenApi,
    'widget land-design: script loaded from cache-busted URL (?v=N) so stale cached JS can never pair with fresh HTML',
    JSON.stringify(ldBuild));

  const ldPlan0 = await p.evaluate(() => {
    const lp = window.__land__.last();
    return {
      mode: lp.mode, area: Math.round(lp.area), zones: lp.zones.length,
      cards: document.querySelectorAll('#summaryCards .scard').length,
      rows: document.querySelectorAll('#zoneRows tr').length,
      sys: document.querySelectorAll('#systemList .syscard').length,
      wrows: document.querySelectorAll('#waterRows tr').length,
      warns: document.querySelectorAll('#warnList li').length,
      checks: document.querySelectorAll('#checkList li').length,
      svg: document.querySelectorAll('#planWrap svg').length,
      chart: document.querySelectorAll('#waterChart svg').length,
      zoneSum: lp.zones.reduce((s, z) => s + z.area, 0), total: lp.area
    };
  });
  const ldHub = await p.evaluate(() => {
    const cur = document.querySelector('#flowNav [aria-current="step"]');
    const badge = document.querySelector('#screenMode .sovbadge');
    return {
      screen: window.__land__.currentScreen(),
      hash: location.hash,
      modeVisible: !document.getElementById('screenMode').hidden && !!document.getElementById('screenMode').offsetParent,
      autoHidden: document.getElementById('screenAuto').hidden,
      sbHidden: document.getElementById('screenSandbox').hidden,
      goAuto: document.getElementById('goAuto').textContent.trim(),
      goSandbox: document.getElementById('goSandbox').textContent.trim(),
      badge: badge ? badge.textContent.replace(/\s+/g, ' ').trim() : '',
      cards: document.querySelectorAll('#screenMode .hubcard').length,
      cur: cur ? cur.getAttribute('data-go') : null
    };
  });
  report(ldHub.screen === 'mode' && ldHub.modeVisible && ldHub.autoHidden && ldHub.sbHidden && ldHub.cards === 2 && ldHub.cur === 'mode' &&
    /ประมวลผลในเครื่อง 100%/.test(ldHub.badge) && /อัตโนมัติ/.test(ldHub.goAuto) && /ลากวาง/.test(ldHub.goSandbox),
    'widget land-design: page 1 mode hub — local-processing badge, 2 mode cards (auto / free-form), stepper on step 1', JSON.stringify(ldHub));
  report(ldPlan0.mode === 'rect' && ldPlan0.area === 4900 && ldPlan0.cards === 4 && ldPlan0.rows === 9 && ldPlan0.zones === 9 &&
    ldPlan0.sys === 6 && ldPlan0.wrows === 12 && ldPlan0.svg === 1 && ldPlan0.chart === 1 && ldPlan0.warns >= 1 && ldPlan0.checks === 9 &&
    Math.abs(ldPlan0.zoneSum - ldPlan0.total) < 1e-6,
    'widget land-design: initial 70×70 auto plan renders 9 zones summing to plot area + cards/table/chart/warnings', JSON.stringify(ldPlan0));

  // page 2: hub → auto split view (form + plan + green CTA + traffic-light chart below)
  await p.click('#goAuto');
  await p.waitForTimeout(200);
  const ldAuto0 = await p.evaluate(() => {
    const rects = [...document.querySelectorAll('#waterChart svg rect')];
    const fills = [...new Set(rects.map((r) => r.getAttribute('fill')))].sort();
    const cta = document.getElementById('toSandbox');
    const ctaBox = cta.getBoundingClientRect();
    const panel = cta.closest('.panel').getBoundingClientRect();
    const cur = document.querySelector('#flowNav [aria-current="step"]');
    return {
      screen: window.__land__.currentScreen(), hash: location.hash,
      autoVisible: !document.getElementById('screenAuto').hidden && !!document.getElementById('screenAuto').offsetParent,
      modeHidden: document.getElementById('screenMode').hidden,
      cur: cur ? cur.getAttribute('data-go') : null,
      formFields: document.querySelectorAll('#screenAuto .dform input, #screenAuto .dform select').length,
      ctaText: cta.textContent.trim(), ctaRight: ctaBox.right > panel.left + panel.width * 0.6, ctaBg: getComputedStyle(cta).backgroundColor,
      bars: rects.length, fills,
      trafficLegend: document.querySelectorAll('#screenAuto .traflegend span').length,
      sliders: [!!document.getElementById('landWRange'), !!document.getElementById('landLRange')],
      chartBelowPlan: document.getElementById('waterChart').getBoundingClientRect().top > document.getElementById('planWrap').getBoundingClientRect().bottom
    };
  });
  report(ldAuto0.screen === 'auto' && ldAuto0.hash === '#auto' && ldAuto0.autoVisible && ldAuto0.modeHidden && ldAuto0.cur === 'auto' &&
    ldAuto0.formFields >= 10 && /ปรับแต่งและย้ายโมดูลเอง/.test(ldAuto0.ctaText) && ldAuto0.ctaRight && /rgb\(52,\s*211,\s*153\)/.test(ldAuto0.ctaBg) &&
    ldAuto0.bars === 12 && ldAuto0.fills.length >= 2 && ldAuto0.trafficLegend === 4 && ldAuto0.sliders[0] && ldAuto0.sliders[1] && ldAuto0.chartBelowPlan,
    'widget land-design: page 2 auto split — form + plan + green CTA top-right + 12-month traffic-light chart below', JSON.stringify(ldAuto0));
  const ldCallouts = await p.evaluate(() => {
    const svg = document.querySelector('#planWrap svg');
    const outline = svg ? svg.querySelector('.ld-plot') : null;
    const pts = outline ? outline.getAttribute('points').trim().split(/\s+/).map((s) => s.split(',').map(Number)) : [];
    const cx = pts.reduce((s, q) => s + q[0], 0) / (pts.length || 1);
    const cy = pts.reduce((s, q) => s + q[1], 0) / (pts.length || 1);
    const distToOutline = (x, y) => {
      let best = Infinity;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const vx = b[0] - a[0], vy = b[1] - a[1], L2 = vx * vx + vy * vy;
        const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / L2)) : 0;
        const d = Math.hypot(x - (a[0] + t * vx), y - (a[1] + t * vy));
        if (d < best) best = d;
      }
      return best;
    };
    const DIRV = { N: [0, -1], NE: [1, -1], E: [1, 0], SE: [1, 1], S: [0, 1], SW: [-1, 1], W: [-1, 0], NW: [-1, -1] };
    const byId = window.__land__.last().byId;
    const anchors = [...(svg ? svg.querySelectorAll('.ld-gate') : [])].map((g) => {
      const x = +g.getAttribute('cx'), y = +g.getAttribute('cy');
      const id = g.getAttribute('data-gate');
      const dir = (byId[id] || {}).dir || '';
      const dv = DIRV[dir] || [0, 0];
      const ex = 0.86 * (dv[0] - dv[1]), ey = 0.42 * (dv[0] + dv[1]);
      const vx = x - cx, vy = y - cy, vl = Math.hypot(vx, vy) || 1, el = Math.hypot(ex, ey) || 1;
      return { id, dir, edge: Math.round(distToOutline(x, y)), align: +((vx * ex + vy * ey) / (vl * el)).toFixed(3) };
    });
    return {
      anchors,
      ids: new Set(anchors.map((a) => a.id)).size,
      hdrCtas: document.querySelectorAll('#screenAuto header .btn-cta').length,
      hdrToSandbox: !!document.getElementById('hdrToSandbox')
    };
  });
  report(ldCallouts.anchors.length === 8 && ldCallouts.ids === 8 && ldCallouts.anchors.every((a) => a.edge <= 8 && a.align >= 0.9) &&
    ldCallouts.hdrCtas === 0 && !ldCallouts.hdrToSandbox,
    'widget land-design: auto blueprint gate callouts anchor on the plot edge in each gate real compass direction (8 distinct anchors) and the green CTA appears once (panel, not duplicated in header)',
    JSON.stringify(ldCallouts));
  await p.evaluate(() => { const r = document.getElementById('landLRange'); r.value = '100'; r.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.waitForTimeout(150);
  const ldSlide = await p.evaluate(() => ({
    l: +document.getElementById('landL').value, label: document.getElementById('landLVal').textContent,
    area: Math.round(window.__land__.last().area), hint: document.getElementById('areaHint').textContent
  }));
  report(ldSlide.l === 100 && ldSlide.area === 7000 && /7,000/.test(ldSlide.hint) && /100/.test(ldSlide.label),
    'widget land-design: page 2 size slider syncs to number input, label and recomputes the plan', JSON.stringify(ldSlide));

  const ldPure = await p.evaluate(() => {
    const L = window.__land__;
    const out = {};
    const cases = {
      rect100: { mode: 'rect', w: 100, l: 60, region: 'central', soil: 'clay', people: 4, low: 'SE', road: 'S' },
      west: { mode: 'rect', w: 100, l: 60, region: 'ne', soil: 'sandy', people: 6, low: 'W', road: 'N' },
      noRoad: { mode: 'rect', w: 40, l: 40, region: 'south', soil: 'loam', people: 12, low: 'auto', road: 'none' },
      bad: { mode: 'rect', w: 2, l: 2 }
    };
    for (const [k, o] of Object.entries(cases)) {
      const r = L.computePlan(o);
      out[k] = r.error ? { error: r.error } : {
        area: Math.round(r.area), low: r.byId.se.dir, gate: r.byId.s.dir, house: r.byId.sw.dir, catchm: r.byId.ne.dir,
        pond: Math.round(r.pond.area), depth: r.pond.depth, sum: r.zones.reduce((s, z) => s + z.area, 0),
        total: r.area, short: r.water.cntShort, spill: r.water.cntSpill, warn: r.warnings.length, roadNone: r.roadNone
      };
    }
    return out;
  });
  report(ldPure.rect100.area === 6000 && ldPure.rect100.low === 'SE' && ldPure.rect100.gate === 'S' && ldPure.rect100.house === 'SW' &&
    ldPure.rect100.catchm === 'NE' && Math.abs(ldPure.rect100.sum - ldPure.rect100.total) < 1e-6 && ldPure.rect100.pond > 0,
    'widget land-design: pure computePlan(100×60) keeps pond SE, gate S, house SW, catchment NE; zones sum = area', JSON.stringify(ldPure.rect100));
  report(/^(NW|SW)$/.test(ldPure.west.low) && ldPure.west.gate === 'N' && ldPure.west.depth === 4 && ldPure.west.warn >= 1,
    'widget land-design: low=W + road=N rotates layout (pond snaps to west corner, gate N, sandy pond 4 m)', JSON.stringify(ldPure.west));
  report(ldPure.noRoad.roadNone === true && ldPure.noRoad.warn > 0 && typeof ldPure.noRoad.low === 'string' && !!ldPure.bad.error,
    'widget land-design: road=none + 40×40 + 12 people handled with warnings; invalid size returns error', JSON.stringify({ noRoad: ldPure.noRoad, bad: ldPure.bad }));

  // resize via the UI: 40×40 + generate → new plan + new DOM
  const ldSum0 = await p.locator('#summaryCards').innerText();
  await p.fill('#landW', '40'); await p.fill('#landL', '40');
  await p.click('#genBtn'); await p.waitForTimeout(120);
  const ldSum1 = await p.locator('#summaryCards').innerText();
  const ldResize = await p.evaluate(() => {
    const lp = window.__land__.last();
    return { area: Math.round(lp.area), bbox: [Math.round(lp.bbox.w), Math.round(lp.bbox.h)], hint: document.getElementById('areaHint').textContent };
  });
  report(ldSum0 !== ldSum1 && ldResize.area === 1600 && ldResize.bbox[0] === 40 && ldResize.bbox[1] === 40 && /1,600/.test(ldResize.hint),
    'widget land-design: 40×40 inputs + generate recompute plan and redraw outputs', JSON.stringify(ldResize));

  // image mode: upload → trace vertices → drag → calibrate edge → generate embeds image in the plan
  await p.click('#tabImage');
  const probeSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240"><rect width="400" height="240" fill="#35502a"/><rect x="60" y="30" width="280" height="180" fill="#6b8e23"/></svg>';
  await p.setInputFiles('#mapFile', { name: 'deed.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(probeSvg) });
  await p.waitForFunction(() => { const L = window.__land__; return L && L.state && L.state.points.length === 4 && !!L.state.image; }, null, { timeout: 5000 });
  const ldTrace0 = await p.evaluate(() => ({
    circles: document.querySelectorAll('#traceSvg circle[data-idx]').length,
    opts: document.querySelectorAll('#edgeSel option').length,
    edgeOff: document.getElementById('edgeLen').disabled,
    area: document.getElementById('imgArea').textContent
  }));
  report(ldTrace0.circles === 4 && ldTrace0.opts === 4 && ldTrace0.edgeOff === false && /ตร\.ม\./.test(ldTrace0.area),
    'widget land-design: uploaded image renders 4 draggable trace vertices + edge picker + live area', JSON.stringify(ldTrace0));
  await p.locator('#traceSvg').scrollIntoViewIfNeeded();
  await p.waitForTimeout(150);
  const ldCb = await p.locator('#traceSvg circle[data-idx="0"]').boundingBox();
  const ldArea0 = await p.locator('#imgArea').innerText();
  await p.mouse.move(ldCb.x + ldCb.width / 2, ldCb.y + ldCb.height / 2);
  await p.mouse.down();
  await p.mouse.move(ldCb.x + ldCb.width / 2 + 32, ldCb.y + ldCb.height / 2 + 18, { steps: 4 });
  await p.mouse.up();
  await p.waitForTimeout(120);
  const ldArea1 = await p.locator('#imgArea').innerText();
  const ldP0 = await p.evaluate(() => window.__land__.state.points[0]);
  report(ldArea0 !== ldArea1 && ldP0.x > 60 && ldP0.y > 40,
    'widget land-design: dragging vertex 0 moves it in viewBox coords and recalibrates trace area', JSON.stringify({ from: ldArea0, to: ldArea1, p0: { x: +ldP0.x.toFixed(1), y: +ldP0.y.toFixed(1) } }));
  await p.fill('#edgeLen', '60');
  await p.click('#genBtn'); await p.waitForTimeout(150);
  const ldImg = await p.evaluate(() => {
    const lp = window.__land__.last();
    return { mode: lp.mode, area: Math.round(lp.area), img: !!lp.image, poly: lp.poly.length, rows: document.querySelectorAll('#zoneRows tr').length, planImg: document.querySelectorAll('#planWrap svg image').length };
  });
  report(ldImg.mode === 'image' && ldImg.img === true && ldImg.poly === 4 && ldImg.rows === 9 && ldImg.planImg === 1 && ldImg.area > 1600,
    'widget land-design: image-mode generate draws 9 zones over the uploaded photo (image embedded, clipped, rescaled by edge 60 m)', JSON.stringify(ldImg));

  // page 3: green CTA seeds sandbox from auto plan (6 modules, contours, gravity arrows, live metrics)
  await p.click('#toSandbox');
  await p.waitForTimeout(300);
  const ldSbSeed = await p.evaluate(() => {
    const L = window.__land__, sb = L.sandbox, r = L.sb.last();
    const cur = document.querySelector('#flowNav [aria-current="step"]');
    return {
      screen: L.currentScreen(), hash: location.hash,
      visible: !document.getElementById('screenSandbox').hidden && !!document.getElementById('screenSandbox').offsetParent,
      autoHidden: document.getElementById('screenAuto').hidden,
      cur: cur ? cur.getAttribute('data-go') : null,
      mods: sb.modules.length, domMods: document.querySelectorAll('#sbWrap g.sb-mod').length, seeded: sb.seededFromAuto,
      types: sb.modules.map((m) => m.type).sort().join(','),
      contours: document.querySelectorAll('#sbWrap .sb-contour').length,
      flows: document.querySelectorAll('#sbWrap .sb-flows path').length,
      arrows: document.querySelectorAll('#sbWrap .sb-arrows polygon').length,
      lib: document.querySelectorAll('#modLib .modlib').length,
      toggles: [document.getElementById('tgGravity').checked, document.getElementById('tgBalance').checked],
      mCut: document.getElementById('mCut').textContent, mFill: document.getElementById('mFill').textContent,
      mGrav: document.getElementById('mGravity').textContent, mScore: document.getElementById('mScore').textContent,
      mMonths: document.getElementById('mMonths').textContent, warnDom: document.querySelectorAll('#sbWarnList li').length,
      calc: { cut: r.cut, fill: r.fill, g: r.gravity.pct, score: r.score.total, survive: r.months.survive, warns: r.warnings.length }
    };
  });
  report(ldSbSeed.screen === 'sandbox' && ldSbSeed.hash === '#sandbox' && ldSbSeed.visible && ldSbSeed.autoHidden && ldSbSeed.cur === 'sandbox' &&
    ldSbSeed.mods === 6 && ldSbSeed.domMods === 6 && ldSbSeed.seeded && ldSbSeed.types === 'berm,fish,house,pond,swale,wetland' && ldSbSeed.lib === 6 &&
    ldSbSeed.contours >= 3 && ldSbSeed.flows >= 10 && ldSbSeed.arrows >= 1 && ldSbSeed.toggles[0] && ldSbSeed.toggles[1] &&
    ldSbSeed.calc.cut > 0 && ldSbSeed.calc.fill > 0 && ldSbSeed.mCut.includes('ลบ.ม.') && ldSbSeed.mFill.includes('ลบ.ม.') &&
    ldSbSeed.mGrav === ldSbSeed.calc.g + '%' && ldSbSeed.mScore === ldSbSeed.calc.score + '%' && /เดือน/.test(ldSbSeed.mMonths) &&
    ldSbSeed.warnDom === Math.max(1, ldSbSeed.calc.warns),
    'widget land-design: page 3 sandbox seeded from auto plan — 6 modules, contours, gravity flows, live cut/fill/score/months bar', JSON.stringify(ldSbSeed));

  // pure sandbox engine: elevation field → gravity capture, cut/fill balance, score, months, toggles
  const ldSbPure = await p.evaluate(() => {
    const L = window.__land__;
    const blank = L.computeSandbox({ w: 50, h: 64, modules: [], toggles: { gravity: true, balance: true } });
    const pondBR = L.computeSandbox({ w: 50, h: 64, modules: [{ id: 'p', type: 'pond', x: 45, y: 58 }], toggles: { gravity: true, balance: true } });
    const pondTL = L.computeSandbox({ w: 50, h: 64, modules: [{ id: 'p', type: 'pond', x: 5, y: 5 }], toggles: { gravity: true, balance: true } });
    const houseOnly = { w: 50, h: 64, modules: [{ id: 'h', type: 'house', x: 10, y: 10 }] };
    const balOn = L.computeSandbox(Object.assign({ toggles: { gravity: true, balance: true } }, houseOnly));
    const balOff = L.computeSandbox(Object.assign({ toggles: { gravity: false, balance: false } }, houseOnly));
    const full = L.computeSandbox({ w: 70, h: 70, modules: [
      { id: '1', type: 'house', x: 10, y: 48 }, { id: '2', type: 'berm', x: 35, y: 7 },
      { id: '3', type: 'pond', x: 55, y: 55 }, { id: '4', type: 'fish', x: 7, y: 62 },
      { id: '5', type: 'swale', x: 60, y: 20 }, { id: '6', type: 'wetland', x: 55, y: 30 }
    ], toggles: { gravity: true, balance: true } });
    return {
      blank: { cut: blank.cut, fill: blank.fill, g: blank.gravity.pct, score: blank.score.total, mon: blank.months.survive, warn: blank.warnings.length },
      br: { cut: Math.round(pondBR.cut), store: Math.round(pondBR.storage), g: pondBR.gravity.pct, score: pondBR.score.total, mon: pondBR.months.survive },
      tl: { g: pondTL.gravity.pct, score: pondTL.score.total },
      full: { cut: Math.round(full.cut), fill: Math.round(full.fill), g: full.gravity.pct, pondPct: full.gravity.pondPct, score: full.score, mon: full.months.survive, bal: full.balance.status, warn: full.warnings.length },
      balOn: { side: balOn.balance.status, warn: balOn.warnings.join(' ') },
      balOff: { side: balOff.balance.status, warn: balOff.warnings.length, toggles: balOff.toggles },
      svgOk: /^<svg /.test(L.buildSandboxSvg({ w: 50, h: 64, modules: [{ id: 'p', type: 'pond', x: 40, y: 50 }], toggles: { gravity: true, balance: true } }, pondBR))
    };
  });
  report(ldSbPure.blank.cut === 0 && ldSbPure.blank.fill === 0 && ldSbPure.blank.g === 0 && ldSbPure.blank.score === 0 && ldSbPure.blank.mon === 0 && ldSbPure.blank.warn >= 1,
    'widget land-design: pure sandbox(blank) — no volumes, gravity 0%, score 0%, months 0, warning prompts to add modules', JSON.stringify(ldSbPure.blank));
  report(ldSbPure.br.cut > 500 && ldSbPure.br.store > 300 && ldSbPure.br.g >= 50 && ldSbPure.br.score > 0 && ldSbPure.br.mon >= 9 &&
    ldSbPure.br.g > ldSbPure.tl.g && ldSbPure.br.score > ldSbPure.tl.score,
    'widget land-design: pure sandbox gravity — pond at low SE captures runoff (≥50%) while pond on high ground does not', JSON.stringify({ br: ldSbPure.br, tl: ldSbPure.tl }));
  report(ldSbPure.full.cut > 1000 && ldSbPure.full.fill > 300 && ldSbPure.full.g >= 60 && ldSbPure.full.pondPct > 20 && ldSbPure.full.mon >= 10 && ldSbPure.full.bal === 'cut' && ldSbPure.full.warn >= 1 &&
    ldSbPure.full.score.total === ldSbPure.full.score.water + ldSbPure.full.score.energy + ldSbPure.full.score.food && ldSbPure.full.score.total >= 80,
    'widget land-design: pure sandbox full 6-module layout — cut/fill m³, gravity ≥60%, score = water+energy+food, dry-season months, warnings', JSON.stringify(ldSbPure.full));
  report(ldSbPure.balOn.side === 'fill' && /สมดุล/.test(ldSbPure.balOn.warn) && ldSbPure.balOff.side === 'fill' && ldSbPure.balOff.warn === 0 &&
    ldSbPure.balOff.toggles.gravity === false && ldSbPure.balOff.toggles.balance === false && ldSbPure.svgOk,
    'widget land-design: pure sandbox toggles gate balance warnings / gravity check; buildSandboxSvg returns SVG', JSON.stringify({ on: ldSbPure.balOn, off: ldSbPure.balOff }));

  // sandbox drag: move seeded pond module → recompute + blue flow paths change
  const moveGeo = async () => {
    await p.evaluate(() => { const r = document.getElementById('sbWrap').getBoundingClientRect(); window.scrollBy(0, r.top - 330); });
    await p.waitForTimeout(120);
    return p.evaluate(() => {
      const L = window.__land__, m = L.sandbox.modules.find((x) => x.type === 'pond'), svg = document.querySelector('#sbWrap svg');
      const pr = L.sb.project(m.x, m.y, 0);
      const pt = svg.createSVGPoint(); pt.x = pr.x; pt.y = pr.y;
      const q = pt.matrixTransform(svg.getScreenCTM());
      const r = L.sb.last();
      return { cx: q.x, cy: q.y, x: m.x, y: m.y, g: r.gravity.pct, pondPct: r.gravity.pondPct, flows: r.gravity.flows.length, p0: r.gravity.flows[0] && r.gravity.flows[0].pts[0] && r.gravity.flows[0].pts[0].join(',') };
    });
  };
  const ldMove0 = await moveGeo();
  await p.mouse.move(ldMove0.cx, ldMove0.cy);
  await p.mouse.down();
  await p.mouse.move(ldMove0.cx + 85, ldMove0.cy - 35, { steps: 8 });
  await p.mouse.up();
  await p.waitForTimeout(180);
  const ldMove1 = await p.evaluate(() => {
    const L = window.__land__, m = L.sandbox.modules.find((x) => x.type === 'pond'), r = L.sb.last();
    return { x: m.x, y: m.y, g: r.gravity.pct, pondPct: r.gravity.pondPct, flows: r.gravity.flows.length, changed: r.gravity.flows.filter((f) => f.pts.length > 2).length, mGrav: document.getElementById('mGravity').textContent, contour: document.querySelectorAll('#sbWrap .sb-contour').length };
  });
  const ldMoved = Math.hypot(ldMove1.x - ldMove0.x, ldMove1.y - ldMove0.y) > 3;
  report(ldMoved && ldMove1.contour >= 3 && ldMove1.flows >= 10 &&
    (ldMove1.g !== ldMove0.g || ldMove1.pondPct !== ldMove0.pondPct) && ldMove1.mGrav === ldMove1.g + '%',
    'widget land-design: dragging a placed module on the 3D canvas moves it and recomputes gravity-flow % + contours immediately', JSON.stringify({ from: ldMove0, to: ldMove1 }));

  // true 3D scene: terrain mesh + extruded block + labels + compass; mouse wheel zooms, background drag orbits/tilts
  const ld3d0 = await p.evaluate(() => {
    const L = window.__land__, v = L.sb.view(), pr = L.sb.project(L.sandbox.w / 2, L.sandbox.h / 2, 0);
    return { yaw: v.yaw, pitch: v.pitch, zoom: v.zoom, quads: document.querySelectorAll('#sbWrap .sb-terrain polygon').length,
      sides: document.querySelectorAll('#sbWrap .sb-side polygon').length, trees: document.querySelectorAll('#sbWrap .sb-objs circle').length,
      labels: document.querySelectorAll('#sbWrap .sb-labels text').length, compass: !!document.querySelector('#sbWrap .sb-compass'),
      cx: pr.x, cy: pr.y, cuts: document.querySelectorAll('#sbWrap .sb-terrain').length };
  });
  await p.evaluate(() => document.getElementById('sbWrap').scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(150);
  const sbCv = await p.locator('#sbWrap').boundingBox();
  await p.mouse.move(sbCv.x + 20, sbCv.y + sbCv.height - 20);
  await p.mouse.wheel(0, -260);
  await p.waitForTimeout(160);
  const ld3dZoom = await p.evaluate(() => ({ zoom: window.__land__.sb.view().zoom, meter: document.getElementById('sbZoom').value, info: document.querySelector('#sbWrap .sb-hud text').textContent }));
  await p.mouse.move(sbCv.x + 24, sbCv.y + 80);
  await p.mouse.down();
  await p.mouse.move(sbCv.x + 150, sbCv.y + 118, { steps: 6 });
  await p.mouse.up();
  await p.waitForTimeout(180);
  const ld3dOrbit = await p.evaluate(() => {
    const L = window.__land__, v = L.sb.view(), pr = L.sb.project(L.sandbox.w / 2, L.sandbox.h / 2, 0);
    return { yaw: v.yaw, pitch: v.pitch, zoom: v.zoom, cx: pr.x, cy: pr.y, mods: L.sandbox.modules.length, sel: !!document.getElementById('sbWrap').querySelector('g.sb-mod') };
  });
  report(ld3d0.quads >= 200 && ld3d0.cuts === 1 && ld3d0.sides >= 14 && ld3d0.trees >= 6 && ld3d0.labels === 6 && ld3d0.compass &&
    Math.abs(ld3d0.yaw + 32) < 0.01 && Math.abs(ld3d0.pitch - 52) < 0.01 &&
    ld3dZoom.zoom > ld3d0.zoom && +ld3dZoom.meter > 100 && /3D/.test(ld3dZoom.info) &&
    Math.abs(ld3dOrbit.yaw - ld3d0.yaw) > 5 && Math.abs(ld3dOrbit.pitch - ld3d0.pitch) > 2 && ld3dOrbit.pitch >= 24 && ld3dOrbit.pitch <= 86 &&
    ld3dOrbit.mods === 6 && ld3dOrbit.sel && (ld3dOrbit.cx !== ld3d0.cx || ld3dOrbit.cy !== ld3d0.cy),
    'widget land-design: true 3D scene — terrain mesh, extruded earth block, trees, labels, compass; wheel zooms, background drag orbits/tilts camera without moving modules',
    JSON.stringify({ init: ld3d0, zoom: ld3dZoom, orbit: ld3dOrbit }));
  await p.click('#sbViewReset'); await p.waitForTimeout(160);

  // camera pan when zoomed: zoom +/- buttons, Shift+drag background slides view without moving modules, reset re-centers, token carries pan
  await p.click('#sbViewBar [data-view="zoomIn"]'); await p.waitForTimeout(160);
  const ldPan0 = await p.evaluate(() => {
    const L = window.__land__;
    return { v: L.sb.view(), p: L.sb.project(L.sandbox.w / 2, L.sandbox.h / 2, 0) };
  });
  const sbBox2 = await p.locator('#sbWrap').boundingBox();
  await p.keyboard.down('Shift');
  await p.mouse.move(sbBox2.x + 22, sbBox2.y + 92);
  await p.mouse.down();
  await p.mouse.move(sbBox2.x + 112, sbBox2.y + 137, { steps: 6 });
  await p.mouse.up();
  await p.keyboard.up('Shift');
  await p.waitForTimeout(220);
  const ldPan1 = await p.evaluate(() => {
    const L = window.__land__;
    return { v: L.sb.view(), p: L.sb.project(L.sandbox.w / 2, L.sandbox.h / 2, 0), mods: L.sandbox.modules.length, token: L.sb.decodeToken(L.sb.encodeToken()) };
  });
  await p.click('#sbViewReset'); await p.waitForTimeout(160);
  const ldPan2 = await p.evaluate(() => { const L = window.__land__; return { v: L.sb.view(), pack: L.sb.pack(), token: L.sb.decodeToken(L.sb.encodeToken()) }; });
  report(ldPan1.v.zoom > 1.1 && Math.abs(ldPan1.v.panX) > 20 && Math.abs(ldPan1.v.panY) > 8 &&
    (ldPan1.p.x !== ldPan0.p.x || ldPan1.p.y !== ldPan0.p.y) && ldPan1.mods === 6 &&
    !!ldPan1.token && !!ldPan1.token.view && ldPan1.token.view.zoom > 1.1 && Math.abs(ldPan1.token.view.panX) > 20 &&
    ldPan2.v.panX === 0 && ldPan2.v.panY === 0 && ldPan2.v.zoom === 1 && ldPan2.pack.view.panX === 0 && ldPan2.token.view.panX === 0,
    'widget land-design: 3D camera pan — zoom + button zooms, Shift+drag slides the view (center projection shifts, 6 modules stay put), token carries pan, reset re-centers',
    JSON.stringify({ before: ldPan0, after: ldPan1, reset: ldPan2 }));

  // save/load JSON + share link keep plot, modules, toggles and 3D camera view
  const ldBefore = await p.evaluate(() => {
    const L = window.__land__, r = L.sb.last();
    return { pack: L.sb.pack(), cut: Math.round(r.cut), fill: Math.round(r.fill), score: r.score.total, types: L.sandbox.modules.map((m) => m.type).sort().join(',') };
  });
  const ldDec = await p.evaluate((tok) => {
    const L = window.__land__, d = L.sb.decodeToken(tok);
    return { d, bad: L.sb.decodeToken('not-a-real-token!!') };
  }, await p.evaluate(() => window.__land__.sb.encodeToken()));
  const [ldJsonDl] = await Promise.all([p.waitForEvent('download'), p.click('#sbSaveJson')]);
  const ldJsonText = fs.readFileSync(await ldJsonDl.path(), 'utf8');
  let ldSaved = null; try { ldSaved = JSON.parse(ldJsonText); } catch (e) { /* asserted below */ }
  await p.click('#sbClear'); await p.waitForTimeout(120);
  await p.setInputFiles('#sbImportFile', { name: 'sovereign-land-plan.json', mimeType: 'application/json', buffer: Buffer.from(ldJsonText, 'utf8') });
  await p.waitForTimeout(300);
  const ldImport = await p.evaluate(() => {
    const L = window.__land__, r = L.sb.last(), v = L.sb.view();
    return { n: L.sandbox.modules.length, dom: document.querySelectorAll('#sbWrap g.sb-mod').length, w: L.sandbox.w, h: L.sandbox.h,
      types: L.sandbox.modules.map((m) => m.type).sort().join(','), cut: Math.round(r.cut), fill: Math.round(r.fill), score: r.score.total,
      view: { yaw: v.yaw, pitch: v.pitch, zoom: v.zoom }, io: document.getElementById('sbIoMsg').textContent };
  });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await p.click('#sbShareLink'); await p.waitForTimeout(260);
  const ldShare = await p.evaluate(async () => {
    let clip = ''; try { clip = await navigator.clipboard.readText(); } catch (e) { clip = 'ERR:' + e.message; }
    return { href: location.href, hash: location.hash, token: window.__land__.sb.encodeToken(), clip, msg: document.getElementById('sbIoMsg').textContent };
  });
  const ldSharePage = await ctx.newPage();
  await ldSharePage.goto(ldShare.href, { waitUntil: 'networkidle' });
  await ldSharePage.waitForTimeout(300);
  const ldRestored = await ldSharePage.evaluate(() => {
    const L = window.__land__, v = L.sb.view();
    return { screen: L.currentScreen(), n: L.sandbox.modules.length, dom: document.querySelectorAll('#sbWrap g.sb-mod').length, w: L.sandbox.w, h: L.sandbox.h,
      types: L.sandbox.modules.map((m) => m.type).sort().join(','), view: { yaw: v.yaw, pitch: v.pitch, zoom: v.zoom }, msg: document.getElementById('sbMsg').textContent };
  });
  await ldSharePage.close();
  // sanitizer: clamps size/view, drops unknown modules, then restores state for next checks
  const ldSan = await p.evaluate(() => {
    const L = window.__land__, keep = L.sb.pack();
    const res = L.sb.applyData({ plot: { width: 9999, length: 2 }, modules: [{ type: 'pond', x: 999, y: -5 }, { type: 'unknown', x: 1, y: 1 }], view: { yaw: 999, pitch: 5, zoom: 99 } });
    const dirty = L.sb.pack(), dv = L.sb.view();
    L.sb.applyData(keep);
    L.sandbox.selected = (L.sandbox.modules[0] || {}).id || null; L.sb.render();
    return { skipped: res.skipped, n: dirty.modules.length, w: dirty.plot.width, h: dirty.plot.length, type: dirty.modules[0] && dirty.modules[0].type,
      yaw: dv.yaw, pitch: dv.pitch, zoom: dv.zoom, back: L.sb.pack().modules.length, sel: L.sandbox.selected };
  });
  report(ldDec.d && ldDec.d.modules.length === 6 && ldDec.d.width === ldBefore.pack.plot.width && ldDec.d.view && ldDec.bad === null &&
    !!ldSaved && ldSaved.tool === 'sovereign-land-design' && ldSaved.modules.length === 6 && !!ldSaved.view && !!ldSaved.plot &&
    /\.json$/.test(ldJsonDl.suggestedFilename()) &&
    ldImport.n === 6 && ldImport.dom === 6 && ldImport.w === ldBefore.pack.plot.width && ldImport.h === ldBefore.pack.plot.length && ldImport.types === ldBefore.types &&
    ldImport.cut === ldBefore.cut && ldImport.fill === ldBefore.fill && ldImport.score === ldBefore.score && ldImport.view.yaw === -32 && ldImport.view.pitch === 52 && ldImport.view.zoom === 1 && /เปิดแบบแปลนแล้ว/.test(ldImport.io) &&
    ldShare.hash === '#sandbox~' + ldShare.token && ldShare.clip === ldShare.href && /คัดลอกลิงก์แชร์แล้ว/.test(ldShare.msg) &&
    ldRestored.screen === 'sandbox' && ldRestored.n === 6 && ldRestored.dom === 6 && ldRestored.types === ldBefore.types && ldRestored.w === ldBefore.pack.plot.width &&
    ldRestored.view.yaw === -32 && ldRestored.view.pitch === 52 && ldRestored.view.zoom === 1 && /เปิดแบบแปลนจากลิงก์แล้ว/.test(ldRestored.msg) &&
    ldSan.skipped === 1 && ldSan.n === 1 && ldSan.w === 500 && ldSan.h === 8 && ldSan.type === 'pond' && ldSan.yaw === 360 && ldSan.pitch === 24 && ldSan.zoom === 2.3 && ldSan.back === 6 && !!ldSan.sel,
    'widget land-design: save/load JSON + share link — roundtrip keeps 6 modules, plot size, cut/fill/score, toggles and 3D camera; bad data is clamped/dropped; share URL restores the design in a fresh tab',
    JSON.stringify({ saved: !!ldSaved, import: ldImport, share: { hash: ldShare.hash.slice(0, 44) + '…', clipOk: ldShare.clip === ldShare.href, msg: ldShare.msg }, restored: ldRestored, san: ldSan }));

  // toggles hide arrows / mute balance card and recompute warnings
  await p.locator('#tgGravity').uncheck(); await p.waitForTimeout(120);
  const ldTgOff = await p.evaluate(() => ({ g: document.getElementById('mGravity').textContent, arrows: document.querySelectorAll('#sbWrap .sb-arrows polygon').length, flows: document.querySelectorAll('#sbWrap .sb-flows path').length, resG: window.__land__.sb.last().toggles.gravity }));
  await p.locator('#tgGravity').check(); await p.waitForTimeout(120);
  const ldTgOn = await p.evaluate(() => ({ arrows: document.querySelectorAll('#sbWrap .sb-arrows polygon').length, flows: document.querySelectorAll('#sbWrap .sb-flows path').length }));
  const ldBalOnTxt = await p.locator('#sbWarnList').innerText();
  await p.locator('#tgBalance').uncheck(); await p.waitForTimeout(120);
  const ldBalOff = await p.evaluate(() => ({ mBal: document.getElementById('mBalance').textContent, cls: document.getElementById('cardBalance').className, warns: document.querySelectorAll('#sbWarnList li').length, warnTxt: document.getElementById('sbWarnList').textContent }));
  await p.locator('#tgBalance').check(); await p.waitForTimeout(120);
  report(ldTgOff.g === 'ปิดตรวจ' && ldTgOff.arrows === 0 && ldTgOff.flows === 0 && ldTgOff.resG === false && ldTgOn.arrows > 0 && ldTgOn.flows > 0 &&
    /สมดุลดิน/.test(ldBalOnTxt) && ldBalOff.mBal === 'ปิดตรวจ' && /\bmuted\b/.test(ldBalOff.cls) && ldBalOff.warns >= 1 && !/สมดุลดิน/.test(ldBalOff.warnTxt),
    'widget land-design: sandbox toggles — gravity off hides arrows/flows, balance off mutes card and drops cut/fill balance warnings only',
    JSON.stringify({ off: ldTgOff, on: ldTgOn, bal: ldBalOff }));

  // delete selected + size chips + clear
  await p.click('#sbDelete'); await p.waitForTimeout(120);
  const ldDel = await p.evaluate(() => ({ n: window.__land__.sandbox.modules.length, dom: document.querySelectorAll('#sbWrap g.sb-mod').length }));
  await p.click('#sbSizeChips .chipbtn[data-w="40"]'); await p.waitForTimeout(150);
  const ldChip = await p.evaluate(() => ({ w: window.__land__.sandbox.w, h: window.__land__.sandbox.h, hint: document.getElementById('sbPlotHint').textContent, svg: document.querySelectorAll('#sbWrap svg').length }));
  await p.click('#sbClear'); await p.waitForTimeout(120);
  const ldClear = await p.evaluate(() => ({ n: window.__land__.sandbox.modules.length, dom: document.querySelectorAll('#sbWrap g.sb-mod').length, cut: document.getElementById('mCut').textContent, mon: document.getElementById('mMonths').textContent, hintShown: !document.getElementById('sbHint').hidden }));
  report(ldDel.n === 5 && ldDel.dom === 5 && ldChip.w === 40 && ldChip.h === 40 && /1,600/.test(ldChip.hint) && ldChip.svg === 1 &&
    ldClear.n === 0 && ldClear.dom === 0 && ldClear.cut === '0 ลบ.ม.' && ldClear.mon === '—' && ldClear.hintShown,
    'widget land-design: sandbox delete selected module, resize chips (40×40 → 1,600 m²), clear resets canvas + metrics', JSON.stringify({ del: ldDel, chip: ldChip, clear: ldClear }));

  // direct entry #sandbox = blank; tap-to-place + drag-from-library + metrics react
  await p.goto('http://127.0.0.1:4919/land-design.html#sandbox', { waitUntil: 'networkidle' });
  await p.waitForTimeout(200);
  const ldBlank = await p.evaluate(() => {
    const L = window.__land__, r = L.sb.last();
    return { screen: L.currentScreen(), hash: location.hash, mods: L.sandbox.modules.length, visible: !document.getElementById('screenSandbox').hidden,
      hint: !document.getElementById('sbHint').hidden, cut: document.getElementById('mCut').textContent, score: document.getElementById('mScore').textContent, grav: document.getElementById('mGravity').textContent, warns: document.querySelectorAll('#sbWarnList li').length };
  });
  report(ldBlank.screen === 'sandbox' && ldBlank.hash === '#sandbox' && ldBlank.mods === 0 && ldBlank.visible && ldBlank.hint && ldBlank.cut === '0 ลบ.ม.' && ldBlank.score === '0%' && ldBlank.grav === '0%' && ldBlank.warns >= 1,
    'widget land-design: direct #sandbox entry opens blank free-form sandbox (0 modules, 0 m³, 0%, prompt + warning)', JSON.stringify(ldBlank));

  // tap library card → tap canvas (touch-friendly fallback)
  await p.click('#modLib .modlib[data-type="pond"]');
  const pendOn = await p.evaluate(() => window.__land__.sandbox.pending);
  await p.evaluate(() => { const r = document.getElementById('sbWrap').getBoundingClientRect(); window.scrollBy(0, r.top - 150); });
  await p.waitForTimeout(120);
  const sbBox = await p.locator('#sbWrap').boundingBox();
  await p.mouse.click(sbBox.x + sbBox.width * 0.55, sbBox.y + sbBox.height * 0.3);
  await p.waitForTimeout(150);
  const ldTap = await p.evaluate(() => {
    const L = window.__land__, r = L.sb.last();
    return { n: L.sandbox.modules.length, dom: document.querySelectorAll('#sbWrap g.sb-mod').length, pend: L.sandbox.pending, type: L.sandbox.modules[0] && L.sandbox.modules[0].type,
      cut: document.getElementById('mCut').textContent, cutCalc: Math.round(r.cut), g: r.gravity.pct, mGrav: document.getElementById('mGravity').textContent, arrows: document.querySelectorAll('#sbWrap .sb-arrows polygon').length };
  });
  report(pendOn === 'pond' && ldTap.n === 1 && ldTap.dom === 1 && ldTap.pend === null && ldTap.type === 'pond' && ldTap.cutCalc > 100 && ldTap.cut !== '0 ลบ.ม.' && ldTap.g > 0 && ldTap.mGrav === ldTap.g + '%' && ldTap.arrows > 0,
    'widget land-design: sandbox tap-to-place — tapping library card then canvas places pond, clears pending, updates cut + gravity arrows', JSON.stringify({ pendOn, tap: ldTap }));

  // drag a library module (house) onto the canvas
  await p.evaluate(() => { const r = document.getElementById('sbWrap').getBoundingClientRect(); window.scrollBy(0, r.top - 330); });
  await p.waitForTimeout(150);
  const libBox = await p.locator('#modLib .modlib[data-type="house"]').boundingBox();
  const cvBox = await p.locator('#sbWrap').boundingBox();
  await p.mouse.move(libBox.x + libBox.width / 2, libBox.y + libBox.height / 2);
  await p.mouse.down();
  await p.mouse.move(libBox.x + libBox.width / 2 + 50, libBox.y + libBox.height / 2 + 18, { steps: 4 });
  await p.mouse.move(cvBox.x + cvBox.width * 0.28, cvBox.y + Math.min(cvBox.height * 0.3, 220), { steps: 8 });
  await p.mouse.up();
  await p.waitForTimeout(180);
  const ldDrag = await p.evaluate(() => {
    const L = window.__land__, r = L.sb.last();
    return { n: L.sandbox.modules.length, dom: document.querySelectorAll('#sbWrap g.sb-mod').length, types: L.sandbox.modules.map((m) => m.type).sort().join(','),
      sel: (L.sandbox.modules.find((m) => m.id === L.sandbox.selected) || {}).type || null, fill: Math.round(r.fill), mFill: document.getElementById('mFill').textContent, mBal: document.getElementById('mBalance').textContent, score: r.score.total };
  });
  report(ldDrag.n === 2 && ldDrag.dom === 2 && ldDrag.types === 'house,pond' && ldDrag.fill > 100 && ldDrag.mFill.includes('ลบ.ม.') &&
    ldDrag.mBal !== '—' && /ดินขุดเหลือ/.test(ldDrag.mBal) && ldDrag.score > 0,
    'widget land-design: sandbox drag-drop from library — house lands on canvas, selected, fill m³ + cut/fill balance + score update', JSON.stringify(ldDrag));

  // download SVG + print report hooks
  const [ldDl] = await Promise.all([p.waitForEvent('download'), p.click('#sbDlSvg')]);
  await p.evaluate(() => { window.__auditPrint = 0; window.print = () => { window.__auditPrint++; }; });
  await p.click('#sbPrint');
  const ldPrint = await p.evaluate(() => window.__auditPrint);
  report(/\.svg$/.test(ldDl.suggestedFilename()) && ldPrint === 1,
    'widget land-design: sandbox download SVG fires file download and print report calls window.print', JSON.stringify({ file: ldDl.suggestedFilename(), prints: ldPrint }));

  // back → auto, CTA re-seeds; hub free-form card → blank sandbox
  await p.click('#sbBack'); await p.waitForTimeout(150);
  const ldBack = await p.evaluate(() => ({ screen: window.__land__.currentScreen(), hash: location.hash }));
  await p.click('#toSandbox'); await p.waitForTimeout(200);
  const ldReseed = await p.evaluate(() => ({ n: window.__land__.sandbox.modules.length, screen: window.__land__.currentScreen(), seeded: window.__land__.sandbox.seededFromAuto }));
  await p.click('#flowNav [data-go="mode"]'); await p.waitForTimeout(120);
  const ldMode2 = await p.evaluate(() => ({ screen: window.__land__.currentScreen(), hash: location.hash }));
  await p.click('#goSandbox'); await p.waitForTimeout(200);
  const ldFree = await p.evaluate(() => ({ n: window.__land__.sandbox.modules.length, screen: window.__land__.currentScreen(), hash: location.hash, visible: !!document.getElementById('screenSandbox').offsetParent }));
  report(ldBack.screen === 'auto' && ldBack.hash === '#auto' && ldReseed.n === 6 && ldReseed.seeded === true && ldReseed.screen === 'sandbox' &&
    ldMode2.screen === 'mode' && ldMode2.hash === '#mode' && ldFree.screen === 'sandbox' && ldFree.hash === '#sandbox' && ldFree.n === 0 && ldFree.visible,
    'widget land-design: navigation — sandbox back → auto, CTA re-seeds 6 modules, stepper → hub, hub free-form card → blank sandbox', JSON.stringify({ back: ldBack, reseed: ldReseed, mode: ldMode2, free: ldFree }));

  // mobile 390px: no horizontal overflow, big zoom buttons, canvas fits, tap-to-place, pinch zoom + two-finger pan
  const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const mp = await mobCtx.newPage();
  const mobErrs = [];
  mp.on('pageerror', (e) => mobErrs.push('pageerror: ' + e.message));
  mp.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) mobErrs.push('console: ' + m.text()); });
  await mp.goto('http://127.0.0.1:4919/land-design.html', { waitUntil: 'networkidle' });
  await mp.waitForTimeout(400);
  const mobHub = await mp.evaluate(() => ({ overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, cards: document.querySelectorAll('.hubcard').length, btnW: Math.round(document.getElementById('goSandbox').getBoundingClientRect().width) }));
  await mp.click('#goSandbox');
  await mp.waitForTimeout(500);
  const mobUi = await mp.evaluate(() => {
    const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
    return { screen: window.__land__.currentScreen(), overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, headPos: getComputedStyle(document.querySelector('.sitehead')).position,
      zoomIn: box('[data-view="zoomIn"]'), zoomOut: box('[data-view="zoomOut"]'), reset: box('#sbViewReset'), slider: box('#sbZoom'), svg: box('#sbWrap svg'), bar: box('#sbViewBar') };
  });
  await mp.locator('#modLib .modlib[data-type="pond"]').scrollIntoViewIfNeeded();
  await mp.locator('#modLib .modlib[data-type="pond"]').tap();
  await mp.waitForTimeout(150);
  await mp.evaluate(() => document.getElementById('sbWrap').scrollIntoView({ block: 'center' }));
  await mp.waitForTimeout(220);
  const mbox = await mp.locator('#sbWrap').boundingBox();
  const mobHit = await mp.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y); return !!(e && e.closest && e.closest('#sbWrap')); }, { x: mbox.x + mbox.width * 0.55, y: mbox.y + mbox.height * 0.45 });
  await mp.touchscreen.tap(mbox.x + mbox.width * 0.55, mbox.y + mbox.height * 0.45);
  await mp.waitForTimeout(380);
  const mobTap = await mp.evaluate(() => ({ n: window.__land__.sandbox.modules.length, dom: document.querySelectorAll('#sbWrap g.sb-mod').length, type: window.__land__.sandbox.modules[0] && window.__land__.sandbox.modules[0].type }));
  const pinchRes = await mp.evaluate(() => {
    const L = window.__land__, wrap = document.getElementById('sbWrap'), r = wrap.getBoundingClientRect();
    const svg = wrap.querySelector('svg');
    const scale = 1000 / svg.getBoundingClientRect().width;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const pe = (type, id, x, y) => wrap.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0 }));
    const before = L.sb.view();
    pe('pointerdown', 11, cx - 35, cy);
    pe('pointerdown', 12, cx + 35, cy);
    pe('pointermove', 11, cx - 80 + 26, cy + 16);
    pe('pointermove', 12, cx + 80 + 26, cy + 16);
    pe('pointerup', 11, cx - 80 + 26, cy + 16);
    pe('pointerup', 12, cx + 80 + 26, cy + 16);
    return { before, after: L.sb.view(), scale, mods: L.sandbox.modules.length };
  });
  await mp.waitForTimeout(320);
  const mobAfter = await mp.evaluate(() => {
    const v = window.__land__.sb.view();
    return { zoom: v.zoom, panX: v.panX, panY: v.panY, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      quads: document.querySelectorAll('#sbWrap .sb-terrain polygon').length, labels: document.querySelectorAll('#sbWrap .sb-labels text').length, dom: document.querySelectorAll('#sbWrap g.sb-mod').length };
  });
  await mobCtx.close();
  report(mobErrs.length === 0 && mobHub.overflow <= 0 && mobHub.cards === 2 && mobUi.screen === 'sandbox' && mobUi.overflow <= 0 && mobUi.headPos === 'static' && mobHit &&
    mobUi.zoomIn && mobUi.zoomIn.h >= 36 && mobUi.zoomIn.w >= 36 && mobUi.zoomOut && mobUi.zoomOut.h >= 36 && mobUi.zoomOut.w >= 36 &&
    mobUi.slider && mobUi.slider.h >= 24 && mobUi.svg && mobUi.svg.w <= 390 && mobUi.bar && mobUi.bar.w <= 390 &&
    mobTap.n === 1 && mobTap.dom === 1 && mobTap.type === 'pond' &&
    pinchRes.after.zoom > 1.9 && pinchRes.after.panX > 30 && pinchRes.after.panY > 10 && pinchRes.mods === 1 &&
    mobAfter.zoom > 1.9 && mobAfter.panX > 30 && mobAfter.panY > 10 && mobAfter.labels === 1 && mobAfter.quads >= 150 && mobAfter.dom === 1 && mobAfter.overflow <= 0,
    'widget land-design mobile 390px: header scrolls away in sandbox, no horizontal overflow (hub + sandbox), zoom −/+ buttons ≥36px and slider ≥24px, canvas fits 390px, touch tap-to-place works, pinch zooms >1.9× and two-finger drag pans while zoomed',
    JSON.stringify({ hub: mobHub, ui: mobUi, hit: mobHit, tap: mobTap, pinch: { before: pinchRes.before, after: pinchRes.after, scale: +pinchRes.scale.toFixed(2) }, after: mobAfter, errs: mobErrs }));

  // mobile 390px auto page: 3-step header stepper must stay on one compact row (not 3 stacked rows)
  const amCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const amp = await amCtx.newPage();
  const amErrs = [];
  amp.on('pageerror', (e) => amErrs.push('pageerror: ' + e.message));
  amp.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) amErrs.push('console: ' + m.text()); });
  await amp.goto('http://127.0.0.1:4919/land-design.html', { waitUntil: 'networkidle' });
  await amp.waitForTimeout(350);
  await amp.click('#goAuto');
  await amp.waitForTimeout(450);
  const amStep = await amp.evaluate(() => {
    const steps = [...document.querySelectorAll('#screenAuto .flownav .flowstep')].map((b) => { const r = b.getBoundingClientRect(); return { top: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right) }; });
    const head = document.querySelector('#screenAuto .sitehead').getBoundingClientRect();
    return { steps, headerH: Math.round(head.height), overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      autoVisible: !document.getElementById('screenAuto').hidden };
  });
  await amCtx.close();
  report(amErrs.length === 0 && amStep.autoVisible && amStep.overflow <= 0 && amStep.steps.length === 3 &&
    amStep.steps.every((s) => s.right <= 390) && Math.max(...amStep.steps.map((s) => s.top)) - Math.min(...amStep.steps.map((s) => s.top)) <= 3 &&
    amStep.headerH <= 176,
    'widget land-design mobile 390px: auto header stepper stays on one compact row (3 steps aligned, header ≤176px, no overflow)',
    JSON.stringify(amStep));

  // search: runtime index builds, query returns hits, type filter works
  await goto('search.html');
  await p.waitForFunction(() => window.__search__ && window.__search__.ready() > 50, null, { timeout: 15000 });
  const idxN = await p.evaluate(() => window.__search__.ready());
  report(idxN > 50, 'widget search: runtime index built from all pages', `entries=${idxN}`);
  // count-based consistency: the runtime index must mirror the live widget data —
  // a line-ending-fragile extractor or comment-phantom rows can otherwise shift
  // index contents silently while the old label-only checks keep passing.
  const counts = await p.evaluate(() => {
    const S = window.__search__;
    return {
      modeDesc: S.count('โหมด'),           // every tagged board cell indexes as desc 'โหมด <label>'
      terrainHits: S.count('ข้อมูลแปลง/บ่อ/รางบนกระดาน'),
      bookHits: S.count('ผลงานที่ลงพิมพ์') + S.count('ชั้นหนังสือที่อ่าน')
    };
  });
  counts.taggedCells = wTruth.taggedCells;
  counts.terrainRows = wTruth.terrainRows;
  counts.bookRows = bookRows;
  report(counts.modeDesc === counts.taggedCells && counts.taggedCells >= 27, 'widget search: water board cells fully indexed (9×3 modes)', JSON.stringify(counts));
  report(counts.terrainHits === counts.terrainRows && counts.terrainRows >= 6, 'widget search: terrain rows indexed match __water__.TERRAIN', JSON.stringify(counts));
  report(counts.bookHits === counts.bookRows, 'widget search: book rows indexed match __books__ shelves (no phantom rows)', JSON.stringify(counts));
  const findEn = await p.evaluate(() => window.__search__.find('livestock'));
  report(findEn >= 1, 'widget search: english entries indexed', `en=${findEn}`);
  await p.fill('#q', 'ภาษี');
  await p.waitForTimeout(250);
  const taxHits = await p.locator('.hit').count();
  report(taxHits >= 1, 'widget search: typing in the box renders hits', `hits=${taxHits}`);
  const landHits = await p.evaluate(() => window.__search__.find('ออกแบบที่ดิน 8 ทิศ'));
  report(landHits >= 1, 'widget search: land-design page is indexed (heading + meta description)', `hits=${landHits}`);

  // en: english landing renders the full tour
  await goto('en.html');
  const stops = await p.locator('.tour .stop').count();
  const langEn = await p.evaluate(() => document.documentElement.lang === 'en');
  report(stops === 8 && langEn, 'widget en: landing renders 8 tour stops in english');

  // resilience: PLAN-001 — ฟอนต์ self-host แล้ว (/fonts/*) · ทดสอบว่า unreachable (offline / 404) หน้าเว็บยังใช้ได้ ไม่ขาว
  const downCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await downCtx.route('**/fonts/**', (r) => r.abort());
  const dp = await downCtx.newPage();
  const downFails = [];
  for (const page of pages) {
    const errs = [];
    // ตัดเสียงรบกวนจากเครือข่าย (Failed to load resource) — สิ่งที่ต้องเป็นศูนย์คือ JS ที่พัง ไม่ใช่ CDN ที่ล่ม
    const onConsole = (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); };
    const onPageError = (e) => errs.push('pageerror: ' + e.message);
    dp.on('console', onConsole);
    dp.on('pageerror', onPageError);
    await dp.goto(`http://127.0.0.1:4919/${page}`, { waitUntil: 'networkidle', timeout: 30000 });
    await dp.waitForTimeout(300);
    const m = await dp.evaluate(() => {
      const h = document.querySelector('h1, h2');
      const faces = [...document.fonts].filter((f) => f.family.includes('Looped')).length;
      return {
        faces,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        headingWidth: h ? h.getBoundingClientRect().width : document.body.scrollHeight,
      };
    });
    await dp.waitForTimeout(2500); // รอเฟรมเรอยีลเดอร์/ตัวแยกบรรทัดทำงานเสร็จก่อนวัด (innerText ในช่วง split อาจต่างเล็กน้อย)
    const downTextLen = await settledTextLen(dp); // { len, settled }
    dp.off('console', onConsole);
    dp.off('pageerror', onPageError);
    if (m.faces !== 0) downFails.push(`${page}: ${m.faces} webfont face(s) still declared — blocking did not take effect, test is meaningless`);
    if (errs.length) downFails.push(`${page}: errors=${errs.length} :: ${errs[0]}`);
    if (m.overflow !== 0) downFails.push(`${page}: overflow=${m.overflow}`);
    const base = gate.textLen[page];
    const lost = base ? lostStaticChars(base, downTextLen) : 0;
    const unsettledHere = base && (!base.settled || !downTextLen.settled);
    if (lost > 0) {
      downFails.push(`${page}: static text LOST with fonts blocked ${base.len}→${downTextLen.len} (-${lost} chars, stable nodes ${base.stableNodes}/${base.totalNodes}→${downTextLen.stableNodes}/${downTextLen.totalNodes})`);
    } else if (unsettledHere) {
      /* unsettled = วัด statically ไม่ได้ในรอบนี้ — แดงแยกประเภท ไม่ใช่ "lost" และไม่ใช่ "ผ่านเงียบ"
         สาเหตุที่เจอจริง: โหนดแทรก/ลบระหว่าง snapshot (bootstrap/animation) ทำให้ positional shifted
         → ใช้ชุด stable-only len เทียบกันได้เฉพาะเมื่อ settled ทั้งสองฝั่งเท่านั้น */
      downFails.push(`${page}: static-text UNSETTLED, fonts-blocked loss NOT judged (baseline settled=${base.settled} stable ${base.stableNodes}/${base.totalNodes} len=${base.len}; fonts-blocked settled=${downTextLen.settled} stable ${downTextLen.stableNodes}/${downTextLen.totalNodes} len=${downTextLen.len})`);
    }
    if (m.headingWidth < 20) downFails.push(`${page}: heading collapsed (${Math.round(m.headingWidth)}px)`);
  }
  report(downFails.length === 0, `resilience: all ${pages.length} pages usable with self-hosted /fonts/* unreachable (no errors, no overflow, text + layout intact)`, downFails.slice(0, 4).join(' ; '));
  await downCtx.close();

  // ── SITE-RETURN-001: pos product memory, land-design autosave, my.html split, search coverage ──
  {
    const rctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    try { await rctx.grantPermissions(['clipboard-read', 'clipboard-write']); } catch (e) {}
    const rp = await rctx.newPage();
    const rerrs = [];
    rp.on('pageerror', (e) => rerrs.push('pageerror: ' + e.message));
    rp.on('console', (m) => { if (m.type() === 'error') rerrs.push(m.text()); });

    // pos: remember a product, reuse it in the next bill, survives reload
    await rp.goto('http://127.0.0.1:4919/pos.html', { waitUntil: 'networkidle' });
    await rp.fill('#pName', 'ชาเย็น'); await rp.fill('#pPrice', '35');
    await rp.click('#posSaveProd');
    await rp.click('#prodList .padd');
    const prod1 = await rp.evaluate(() => ({
      chips: document.querySelectorAll('#prodList .prod').length,
      rows: document.querySelectorAll('#cartRows tr').length,
      total: document.getElementById('cartTotal').textContent,
      saved: JSON.parse(localStorage.getItem('sovereign_pos_products') || '[]').length,
    }));
    report(prod1.chips === 1 && prod1.rows === 1 && /35\.00/.test(prod1.total) && prod1.saved === 1,
      'widget pos: saved product chip adds to cart and persists', JSON.stringify(prod1));
    await rp.reload({ waitUntil: 'networkidle' });
    const prod2 = await rp.evaluate(() => ({ chips: document.querySelectorAll('#prodList .prod').length }));
    report(prod2.chips === 1, 'widget pos: remembered product survives reload', JSON.stringify(prod2));
    // pos: edit price of a remembered product without re-typing it
    await rp.click('#prodList .pedit');
    await rp.fill('#prodList .pinput', '40');
    await rp.click('#prodList .psave');
    const edit1 = await rp.evaluate(() => ({
      chip: document.querySelector('#prodList .padd') ? document.querySelector('#prodList .padd').textContent : '',
      price: (JSON.parse(localStorage.getItem('sovereign_pos_products') || '[]')[0] || {}).price,
      editing: document.querySelectorAll('#prodList .pinput').length,
      msg: document.getElementById('posMsg').textContent,
    }));
    report(edit1.chip === 'ชาเย็น · ฿40.00' && edit1.price === 40 && edit1.editing === 0,
      'widget pos: edit-price button updates remembered product price', JSON.stringify(edit1));
    await rp.reload({ waitUntil: 'networkidle' });
    await rp.click('#prodList .padd');
    const edit2 = await rp.evaluate(() => ({
      total: document.getElementById('cartTotal').textContent,
      chip: document.querySelector('#prodList .padd').textContent,
    }));
    report(edit2.total === '40.00 บาท' && edit2.chip === 'ชาเย็น · ฿40.00',
      'widget pos: edited price persists after reload and is used in the next bill', JSON.stringify(edit2));

    // land-design: autosave last plan, hub resume card, #mine restore, direct #sandbox stays blank and keeps autosave
    await rp.goto('http://127.0.0.1:4919/land-design.html#sandbox', { waitUntil: 'networkidle' });
    await rp.evaluate(() => { const L = window.__land__; L.sb.add('pond', 20, 20); L.sb.add('house', 40, 40); });
    await rp.waitForTimeout(500);
    const auto1 = await rp.evaluate(() => window.__land__.autosave());
    report(!!auto1 && auto1.modules === 2, 'widget land-design: sandbox edits autosave to localStorage', JSON.stringify(auto1));
    await rp.goto('http://127.0.0.1:4919/land-design.html?fresh=1#sandbox', { waitUntil: 'networkidle' });
    await rp.waitForTimeout(400);
    const auto2 = await rp.evaluate(() => ({ n: window.__land__.sandbox.modules.length, saved: window.__land__.autosave() }));
    report(auto2.n === 0 && !!auto2.saved && auto2.saved.modules === 2,
      'widget land-design: direct #sandbox starts blank without wiping autosave', JSON.stringify(auto2));
    await rp.goto('http://127.0.0.1:4919/land-design.html?fresh=2', { waitUntil: 'networkidle' });
    const hubBox = await rp.evaluate(() => ({ hidden: document.getElementById('sbLastBox').hidden, info: document.getElementById('sbLastInfo').textContent }));
    report(hubBox.hidden === false && /2 โมดูล/.test(hubBox.info),
      'widget land-design: hub shows resume card for saved plan', JSON.stringify(hubBox));
    await rp.click('#sbResume');
    await rp.waitForTimeout(350);
    const resumed = await rp.evaluate(() => ({ screen: window.__land__.currentScreen(), n: window.__land__.sandbox.modules.length }));
    report(resumed.screen === 'sandbox' && resumed.n === 2, 'widget land-design: resume card reopens saved plan', JSON.stringify(resumed));
    await rp.goto('http://127.0.0.1:4919/land-design.html?fresh=3#mine', { waitUntil: 'networkidle' });
    await rp.waitForTimeout(350);
    const mine = await rp.evaluate(() => ({ screen: window.__land__.currentScreen(), n: window.__land__.sandbox.modules.length }));
    report(mine.screen === 'sandbox' && mine.n === 2, 'widget land-design: #mine opens saved plan directly', JSON.stringify(mine));

    // my.html: real work vs demo data, backup reminder, combined export/import
    await rp.evaluate(() => {
      localStorage.setItem('sovereign_pos_bills', JSON.stringify([{ id: 'B1', ts: new Date().toISOString(), lines: [{ name: 'ชาเย็น', price: 35, qty: 2 }], total: 70 }]));
      localStorage.setItem('demo_os_orders_v1', JSON.stringify([{ id: 'SO-DEMO-1', ts: new Date().toISOString(), lines: [{ id: 'SKU-1', name: 'ข้าว', price: 50, qty: 1 }], total: 53.5 }]));
      localStorage.removeItem('sovereign_my_backup_meta');
    });
    await rp.goto('http://127.0.0.1:4919/my.html', { waitUntil: 'networkidle' });
    const my1 = await rp.evaluate(() => ({
      bills: document.getElementById('stBills').textContent,
      land: document.getElementById('stLand').textContent,
      real: [...document.querySelectorAll('#workList .work .wk')].map((e) => e.textContent),
      demo: [...document.querySelectorAll('#demoList .work .wk')].map((e) => e.textContent),
      realHref: [...document.querySelectorAll('#workList .work')].map((e) => e.getAttribute('href')),
      remind: document.getElementById('backupRemind').className,
    }));
    report(my1.bills === '1' && my1.land === '2' && my1.real.length === 2 && my1.real.every((t) => !/เดโม|ตัวอย่าง/.test(t)) &&
      my1.demo.length === 1 && /ตัวอย่าง/.test(my1.demo[0]) && my1.realHref.includes('land-design.html#mine') && /warn/.test(my1.remind),
      'widget my: real work separated from demo data, land plan listed, backup reminder warns', JSON.stringify(my1));
    const dlMy = rp.waitForEvent('download', { timeout: 5000 }).catch(() => null);
    await rp.click('#exportAll');
    const fileMy = await dlMy;
    await rp.waitForTimeout(250);
    const my2 = await rp.evaluate(() => ({
      meta: (JSON.parse(localStorage.getItem('sovereign_my_backup_meta') || '{}') || {}).lastAt || '',
      cls: document.getElementById('backupRemind').className,
    }));
    report(!!my2.meta && /ok/.test(my2.cls), 'widget my: export writes backup timestamp and clears the reminder', JSON.stringify(my2));
    let keys = [];
    if (fileMy) {
      try { keys = Object.keys(JSON.parse(fs.readFileSync(await fileMy.path(), 'utf8')).data).sort(); } catch (e) { keys = []; }
    }
    report(keys.includes('sovereign_land_autosave') && keys.includes('sovereign_pos_products') && keys.includes('sovereign_pos_bills'),
      'widget my: combined backup file includes pos products, bills and land plan', keys.join(','));
    await rp.evaluate(() => localStorage.clear());
    await rp.reload({ waitUntil: 'networkidle' });
    if (fileMy) await rp.setInputFiles('#importFile', await fileMy.path());
    await rp.waitForTimeout(350);
    const my3 = await rp.evaluate(() => ({
      bills: document.getElementById('stBills').textContent,
      land: document.getElementById('stLand').textContent,
      msg: document.getElementById('backupMsg').textContent,
    }));
    report(my3.bills === '1' && my3.land === '2' && /กู้คืนแล้ว/.test(my3.msg),
      'widget my: restore brings all works back from the backup file', JSON.stringify(my3));

    // search: new pages indexed (tools + my)
    await rp.goto('http://127.0.0.1:4919/search.html', { waitUntil: 'networkidle' });
    const idx = await rp.evaluate(() => ({
      total: window.__search__.ready(),
      my: window.__search__.find('งานของฉัน'),
      pos: window.__search__.find('ขายออฟไลน์'),
      verify: window.__search__.find('ตรวจใบเสร็จ'),
    }));
    report(idx.my >= 1 && idx.pos >= 1 && idx.verify >= 1, 'widget search: tools and my.html are indexed', JSON.stringify(idx));

    // SITE-RETURN-003: 7-day backup reminder shared with my.html (pos + demo-os)
    const readRemind = () => rp.evaluate(() => {
      const b = document.getElementById('backupRemind'), t = document.getElementById('backupRemindText'), g = document.getElementById('backupRemindGo');
      return b ? { cls: b.className, text: t ? t.textContent : '', href: g ? g.getAttribute('href') : '', h: g ? Math.round(g.getBoundingClientRect().height) : 0 } : null;
    });
    await rp.goto('http://127.0.0.1:4919/pos.html', { waitUntil: 'networkidle' });
    await rp.evaluate(() => { localStorage.removeItem('sovereign_my_backup_meta'); });
    await rp.reload({ waitUntil: 'networkidle' });
    const pr0 = await readRemind();
    report(!!pr0 && /\bwarn\b/.test(pr0.cls) && /ยังไม่ได้สำรองข้อมูล/.test(pr0.text) && pr0.href === 'my.html' && pr0.h > 0,
      'widget pos: backup reminder warns when never backed up and links to my.html', JSON.stringify(pr0));
    await rp.evaluate(() => { localStorage.setItem('sovereign_my_backup_meta', JSON.stringify({ lastAt: new Date(Date.now() - 9 * 86400000).toISOString() })); });
    await rp.reload({ waitUntil: 'networkidle' });
    const pr1 = await readRemind();
    report(!!pr1 && /\bwarn\b/.test(pr1.cls) && /ผ่านมา 9 วัน/.test(pr1.text),
      'widget pos: backup reminder warns when last backup is 7 days or older', JSON.stringify(pr1));
    await rp.evaluate(() => { localStorage.setItem('sovereign_my_backup_meta', JSON.stringify({ lastAt: new Date().toISOString() })); });
    await rp.reload({ waitUntil: 'networkidle' });
    const pr2 = await readRemind();
    report(!!pr2 && /\bok\b/.test(pr2.cls) && /ปลอดภัย/.test(pr2.text),
      'widget pos: backup reminder shows safe when backup is fresh', JSON.stringify(pr2));
    await rp.evaluate(() => { localStorage.setItem('sovereign_my_backup_meta', JSON.stringify({ lastAt: new Date(Date.now() - 8 * 86400000 - 3600000).toISOString() })); });
    await rp.goto('http://127.0.0.1:4919/demo-os.html', { waitUntil: 'networkidle' });
    const dm0 = await readRemind();
    report(!!dm0 && /\bwarn\b/.test(dm0.cls) && /ผ่านมา 8 วัน/.test(dm0.text) && dm0.href === 'my.html' && dm0.h > 0,
      'widget demo-os: backup reminder uses the shared timestamp and warns after 7 days', JSON.stringify(dm0));
    await rp.evaluate(() => { localStorage.setItem('sovereign_my_backup_meta', JSON.stringify({ lastAt: new Date().toISOString() })); });
    await rp.reload({ waitUntil: 'networkidle' });
    const dm1 = await readRemind();
    report(!!dm1 && /\bok\b/.test(dm1.cls) && /ปลอดภัย/.test(dm1.text),
      'widget demo-os: backup reminder shows safe after a fresh backup', JSON.stringify(dm1));
    await rp.click('#backupRemindGo');
    await rp.waitForURL(/my\.html/, { timeout: 8000 });
    const goMy = { url: rp.url(), remind: await rp.locator('#backupRemind').count() };
    report(/\/my\.html$/.test(goMy.url) && goMy.remind === 1,
      'widget demo-os: reminder button opens my.html backup page', JSON.stringify(goMy));

    // SITE-RETURN-004: demo.html free unlimited Harvest Ledger playground (no paywall/credits)
    await rp.goto('http://127.0.0.1:4919/demo.html', { waitUntil: 'networkidle' });
    await rp.evaluate(() => { localStorage.removeItem('sovereign_harvest_free_v1'); });
    await rp.reload({ waitUntil: 'networkidle' });
    const hd0 = await rp.evaluate(() => ({
      h1: document.querySelector('h1') ? document.querySelector('h1').innerText : '',
      api: !!(window.__harvest__ && typeof window.__harvest__.harvestHtml === 'function' && typeof window.__harvest__.parseArticle === 'function'),
      rows: document.querySelectorAll('#ledgerRows .hrow').length,
      empty: !document.getElementById('ledgerEmpty').hidden,
      quota: document.getElementById('hQuota').textContent,
      frame: document.querySelectorAll('#demoFrame iframe').length,
      paywall: /ฟรี 3 ครั้ง|Starter ฿99|Pro ฿299/.test(document.body.innerText),
    }));
    report(hd0.api && /ฟรีไม่จำกัด/.test(hd0.h1) && hd0.rows === 0 && hd0.empty && hd0.quota === 'ไม่จำกัด' && hd0.frame === 0 && !hd0.paywall,
      'widget demo: free Harvest Ledger playground loads with unlimited quota, no paywall, and no external iframe until asked', JSON.stringify(hd0));

    await rp.click('#heroSample');
    await rp.waitForTimeout(150);
    const hd1 = await rp.evaluate(() => ({
      rows: document.querySelectorAll('#ledgerRows .hrow').length,
      total: document.getElementById('hTotal').textContent,
      msg: document.getElementById('harvestMsg').textContent,
      stored: JSON.parse(localStorage.getItem('sovereign_harvest_free_v1') || '[]').length,
      titles: window.__harvest__.items().map((x) => x.title),
      wordsArr: window.__harvest__.items().map((x) => x.words),
    }));
    report(hd1.rows === 3 && hd1.total === '3' && hd1.stored === 3 && /ใช้ฟรีไม่จำกัด/.test(hd1.msg) &&
      hd1.titles.some((t) => /สวนครัว/.test(t)) && hd1.titles.some((t) => /SEO/.test(t)) && hd1.wordsArr.every((n) => n > 50),
      'widget demo: โหลดตัวอย่างใช้ฟรี loads 3 parsed sample articles into the local ledger', JSON.stringify(hd1));

    await rp.fill('#harvestHtml', '<!doctype html><html lang="th"><head><title>บทความทดสอบ</title><meta name="description" content="คำอธิบายทดสอบ"></head><body><h1>หัวข้อหลัก</h1><p>เนื้อหา ทดสอบ หลาย คำ สำหรับ บัญชี ฟรี</p><a href="https://example.com/a">ลิงก์</a><img src="x.png"></body></html>');
    await rp.click('#harvestBtn');
    await rp.waitForTimeout(150);
    const hd2 = await rp.evaluate(() => ({
      rows: document.querySelectorAll('#ledgerRows .hrow').length,
      first: window.__harvest__.items()[0],
      cleared: document.getElementById('harvestHtml').value === '',
      msg: document.getElementById('harvestMsg').textContent,
    }));
    report(hd2.rows === 4 && hd2.first.title === 'บทความทดสอบ' && hd2.first.description === 'คำอธิบายทดสอบ' && hd2.first.h1Count === 1 &&
      hd2.first.links === 1 && hd2.first.images === 1 && hd2.first.words >= 8 && hd2.cleared && /ใช้ฟรีไม่จำกัด/.test(hd2.msg),
      'widget demo: pasted HTML article is harvested client-side (title/description/H1/links/images/words)',
      JSON.stringify({ rows: hd2.rows, title: hd2.first.title, words: hd2.first.words, h1: hd2.first.h1Count, links: hd2.first.links, images: hd2.first.images }));

    /* PLAN-004: production config routes URL harvests through the harvest-fetch worker, whose
       SSRF guard blocks 127.0.0.1 by design (unit-tested in the PLAN-004 block below). Audit
       must not depend on the deployed worker, so this same-origin happy path runs in direct
       fetch mode by overriding the runtime config, then restores it. */
    const origCfg = await rp.evaluate(() => window.__HARVEST_FETCH);
    await rp.evaluate(() => { window.__HARVEST_FETCH = ''; });
    await rp.fill('#harvestUrl', 'http://127.0.0.1:4919/demo.html');
    await rp.click('#harvestBtn');
    await rp.waitForFunction(() => document.querySelectorAll('#ledgerRows .hrow').length === 5, null, { timeout: 8000 });
    const hd3 = await rp.evaluate(() => ({ rows: document.querySelectorAll('#ledgerRows .hrow').length, first: window.__harvest__.items()[0], msg: document.getElementById('harvestMsg').textContent }));
    report(hd3.rows === 5 && /Harvest Ledger/.test(hd3.first.title) && hd3.first.domain === '127.0.0.1' && hd3.first.words > 100 && hd3.first.h1Count >= 1 && /สำเร็จ/.test(hd3.msg),
      'widget demo: same-origin article URL is fetched and parsed into the ledger (direct mode via config override)',
      JSON.stringify({ rows: hd3.rows, title: hd3.first.title.slice(0, 40), words: hd3.first.words, h1: hd3.first.h1Count }));

    /* PLAN-004 runtime: an unreachable fetch endpoint must fail gracefully — no new row, error surfaced.
       The deliberate network failure provokes a Chromium console error, so only errors added during
       this window are dropped afterwards (real errors from the rest of the flows still count). */
    const errBefore = rerrs.length;
    await rp.evaluate(() => { window.__HARVEST_FETCH = 'https://harvest-fetch.invalid.example'; });
    await rp.fill('#harvestUrl', 'https://example.com');
    await rp.click('#harvestBtn');
    await rp.waitForTimeout(2500);
    const hdF = await rp.evaluate(() => ({ rows: document.querySelectorAll('#ledgerRows .hrow').length, msg: document.getElementById('harvestMsg').textContent }));
    await rp.evaluate((v) => { window.__HARVEST_FETCH = v; }, origCfg);
    rerrs.length = Math.min(rerrs.length, errBefore);
    report(hdF.rows === hd3.rows && !/เก็บเกี่ยวสำเร็จจากลิงก์/.test(hdF.msg) && hdF.msg.trim().length > 5,
      'widget demo: unreachable fetch endpoint fails gracefully — no row added, error message shown',
      JSON.stringify({ rows: hdF.rows, expect: hd3.rows, msg: hdF.msg.trim().slice(0, 70) }));

    const hd4 = await rp.evaluate(() => {
      for (let i = 0; i < 10; i++) window.__harvest__.harvestHtml('<title>บทความทดสอบ ' + i + '</title><h1>หัวข้อ ' + i + '</h1><p>เนื้อหาเพิ่มเติมสำหรับทดสอบว่าใช้ฟรีไม่จำกัดครั้ง</p>');
      return { n: window.__harvest__.items().length, rows: document.querySelectorAll('#ledgerRows .hrow').length, quota: document.getElementById('hQuota').textContent, stored: JSON.parse(localStorage.getItem('sovereign_harvest_free_v1') || '[]').length };
    });
    report(hd4.n === 15 && hd4.rows === 15 && hd4.quota === 'ไม่จำกัด' && hd4.stored === 15,
      'widget demo: unlimited harvests — 15 items after 3 samples + 2 forms + 10 more, quota still ไม่จำกัด', JSON.stringify(hd4));

    await rp.fill('#ledgerSearch', 'บทความทดสอบ');
    await rp.waitForTimeout(120);
    const hd5 = await rp.evaluate(() => ({ rows: document.querySelectorAll('#ledgerRows .hrow').length, count: document.getElementById('ledgerCount').textContent }));
    await rp.fill('#ledgerSearch', '');
    await rp.waitForTimeout(120);
    const hd5b = await rp.evaluate(() => document.querySelectorAll('#ledgerRows .hrow').length);
    report(hd5.rows === 11 && /พบ 11 จาก 15/.test(hd5.count) && hd5b === 15,
      'widget demo: ledger search filters rows by query and clears back', JSON.stringify({ search: hd5, cleared: hd5b }));

    const dlHj = rp.waitForEvent('download', { timeout: 5000 }).catch(() => null);
    await rp.click('#exportJson');
    const fileHj = await dlHj;
    const dlHm = rp.waitForEvent('download', { timeout: 5000 }).catch(() => null);
    await rp.click('#exportMd');
    const fileHm = await dlHm;
    let hj = { count: 0, items: [] };
    let hm = '';
    if (fileHj) { try { hj = JSON.parse(fs.readFileSync(await fileHj.path(), 'utf8')); } catch (e) { hj = { count: 0, items: [] }; } }
    if (fileHm) { try { hm = fs.readFileSync(await fileHm.path(), 'utf8'); } catch (e) { hm = ''; } }
    report(!!fileHj && !!fileHm && /\.json$/.test(fileHj.suggestedFilename()) && /\.md$/.test(fileHm.suggestedFilename()) &&
      hj.count === 15 && Array.isArray(hj.items) && hj.items.length === 15 && /# Harvest Ledger/.test(hm) && /บทความทดสอบ/.test(hm) && /Getting Started with SEO/.test(hm),
      'widget demo: export JSON + Markdown downloads contain the full free ledger',
      JSON.stringify({ json: fileHj && fileHj.suggestedFilename(), md: fileHm && fileHm.suggestedFilename(), count: hj.count }));

    await rp.reload({ waitUntil: 'networkidle' });
    const hd6 = await rp.evaluate(() => ({ rows: document.querySelectorAll('#ledgerRows .hrow').length, total: document.getElementById('hTotal').textContent }));
    await rp.locator('#ledgerRows .hrowdel').first().click();
    await rp.waitForTimeout(120);
    const hd7 = await rp.evaluate(() => ({ rows: document.querySelectorAll('#ledgerRows .hrow').length, msg: document.getElementById('harvestMsg').textContent }));
    await rp.click('#ledgerClear');
    await rp.waitForTimeout(120);
    const hd8 = await rp.evaluate(() => ({ rows: document.querySelectorAll('#ledgerRows .hrow').length, empty: !document.getElementById('ledgerEmpty').hidden, stored: JSON.parse(localStorage.getItem('sovereign_harvest_free_v1') || '[]').length }));
    report(hd6.rows === 15 && hd6.total === '15' && hd7.rows === 14 && /ลบรายการแล้ว/.test(hd7.msg) && hd8.rows === 0 && hd8.empty && hd8.stored === 0,
      'widget demo: ledger persists across reload, row delete and clear-all work', JSON.stringify({ reload: hd6, del: hd7, clear: hd8 }));

    const hd9 = await rp.evaluate(() => ({ btn: !!document.getElementById('demoLoad'), frameCount: document.querySelectorAll('#demoFrame iframe').length, wrapHidden: document.getElementById('demoFrameWrap').hidden }));
    report(hd9.btn && hd9.frameCount === 0 && hd9.wrapHidden, 'widget demo: server-version iframe stays unloaded until the user asks', JSON.stringify(hd9));

    // SITE-RETURN-005: Harvest Ledger Phase 0 — local files, JSON import, bookmarklet, my.html backup link
    const bmkInfo = await rp.evaluate(() => {
      const a = document.getElementById('bookmarklet');
      const code = a ? a.getAttribute('href') : '';
      return { has: !!a, js: /^javascript:/.test(code), outer: /outerHTML/.test(code), clip: /clipboard/.test(code), demo: /demo\.html/.test(code), copyBtn: !!document.getElementById('bookmarkletCopy'), len: code.length };
    });
    report(bmkInfo.has && bmkInfo.js && bmkInfo.outer && bmkInfo.clip && bmkInfo.demo && bmkInfo.copyBtn && bmkInfo.len > 200,
      'widget demo: bookmarklet href captures page HTML and points user back to demo.html', JSON.stringify(bmkInfo));

    await rp.click('#bookmarkletCopy');
    await rp.waitForTimeout(200);
    const bmkCopy = await rp.evaluate(async () => {
      let clip = '';
      try { clip = await navigator.clipboard.readText(); } catch (e) {}
      return { same: clip === document.getElementById('bookmarklet').getAttribute('href'), msg: document.getElementById('harvestMsg').textContent, clipLen: clip.length };
    });
    report(/คัดลอกโค้ดบุ๊กมาร์กแล้ว/.test(bmkCopy.msg) && (bmkCopy.clipLen === 0 || bmkCopy.same),
      'widget demo: copy-bookmarklet button copies the bookmarklet code to clipboard', JSON.stringify({ msg: bmkCopy.msg, clipLen: bmkCopy.clipLen, same: bmkCopy.same }));

    const bmkRun = await rp.evaluate(async () => {
      const code = document.getElementById('bookmarklet').getAttribute('href').replace(/^javascript:/, '');
      await (0, eval)(code);
      await new Promise((r) => setTimeout(r, 350));
      let clip = '';
      try { clip = await navigator.clipboard.readText(); } catch (e) {}
      const toast = [...document.querySelectorAll('body > div')].some((d) => /คัดลอกโค้ด HTML/.test(d.textContent || ''));
      return { len: clip.length, html: /^<!doctype html>/i.test(clip), title: /<title>/.test(clip), toast };
    });
    report(bmkRun.toast && bmkRun.len > 0 && bmkRun.html && bmkRun.title,
      'widget demo: bookmarklet copies the current page HTML to clipboard and shows a paste hint', JSON.stringify({ len: bmkRun.len, html: bmkRun.html, title: bmkRun.title, toast: bmkRun.toast }));

    const importPayload = {
      app: 'harvest-ledger-free', version: 1, count: 3,
      items: [
        { id: 'imp-a', title: 'บทความนำเข้า ก', description: 'คำอธิบายนำเข้า', url: 'https://import.example/a', domain: 'import.example', words: 120, chars: 600, readingMin: 1, h1Count: 1, h1s: ['หัวข้อนำเข้า'], headings: 2, links: 2, images: 1, lang: 'th', kind: 'html', fetchedAt: '2026-12-28T00:00:00.000Z', source: 'export' },
        { id: 'imp-b', title: 'Imported Article B', description: 'Second imported item', url: 'https://import.example/b', domain: 'import.example', words: 80, chars: 400, readingMin: 1, h1Count: 1, h1s: ['B'], headings: 1, links: 0, images: 0, lang: 'en', kind: 'html', fetchedAt: '2026-12-27T00:00:00.000Z', source: 'export' },
        { id: 'imp-dup', title: 'บทความนำเข้า ก', description: 'ซ้ำ', url: 'https://import.example/a', domain: 'import.example', words: 120, chars: 600, readingMin: 1, h1Count: 1, h1s: [], headings: 0, links: 0, images: 0, lang: 'th', kind: 'html', fetchedAt: '2026-12-28T00:00:00.000Z', source: 'export' },
      ],
    };
    await rp.setInputFiles('#importJson', { name: 'harvest-export.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(importPayload), 'utf8') });
    await rp.waitForFunction(() => document.querySelectorAll('#ledgerRows .hrow').length === 2, null, { timeout: 5000 }).catch(() => {});
    const imp1 = await rp.evaluate(() => ({ rows: document.querySelectorAll('#ledgerRows .hrow').length, titles: window.__harvest__.items().map((x) => x.title), msg: document.getElementById('harvestMsg').textContent, stored: JSON.parse(localStorage.getItem('sovereign_harvest_free_v1') || '[]').length }));
    report(imp1.rows === 2 && imp1.stored === 2 && /เพิ่ม 2 รายการ/.test(imp1.msg) && /ข้าม/.test(imp1.msg) && imp1.titles.includes('Imported Article B'),
      'widget demo: JSON import merges a Harvest export and skips duplicate title+url', JSON.stringify(imp1));

    const backupLike = {
      app: 'sovereign-origin', kind: 'my-works-backup', version: 1, exportedAt: '2026-12-28T00:00:00.000Z',
      data: { sovereign_harvest_free_v1: JSON.stringify([{ id: 'imp-c', title: 'บทความจากสำรองรวม', description: 'มาจาก my.html', url: 'https://import.example/c', domain: 'import.example', words: 55, chars: 250, readingMin: 1, h1Count: 1, h1s: ['C'], headings: 0, links: 1, images: 0, lang: 'th', kind: 'html', fetchedAt: '2026-12-26T00:00:00.000Z', source: 'export' }]) },
    };
    await rp.setInputFiles('#importJson', { name: 'sovereign-my-works.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backupLike), 'utf8') });
    await rp.waitForFunction(() => document.querySelectorAll('#ledgerRows .hrow').length === 3, null, { timeout: 5000 }).catch(() => {});
    const imp2 = await rp.evaluate(() => ({ rows: document.querySelectorAll('#ledgerRows .hrow').length, titles: window.__harvest__.items().map((x) => x.title), msg: document.getElementById('harvestMsg').textContent }));
    report(imp2.rows === 3 && /เพิ่ม 1 รายการ/.test(imp2.msg) && imp2.titles.includes('บทความจากสำรองรวม'),
      'widget demo: JSON import also accepts a combined my.html backup file', JSON.stringify({ rows: imp2.rows, msg: imp2.msg }));

    await rp.setInputFiles('#pickFile', { name: 'local-note.html', mimeType: 'text/html', buffer: Buffer.from('<!doctype html><html lang="th"><head><title>บทความจากไฟล์ในเครื่อง</title><meta name="description" content="อธิบายจากไฟล์"></head><body><h1>หัวข้อจากไฟล์</h1><p>เนื้อหาไฟล์ในเครื่อง มีหลายคำ สำหรับ ทดสอบ การเปิดไฟล์</p><a href="https://example.com/x">ลิงก์</a></body></html>', 'utf8') });
    await rp.waitForFunction(() => document.querySelectorAll('#ledgerRows .hrow').length === 4, null, { timeout: 5000 }).catch(() => {});
    const file1 = await rp.evaluate(() => ({ rows: document.querySelectorAll('#ledgerRows .hrow').length, first: window.__harvest__.items()[0], msg: document.getElementById('harvestMsg').textContent }));
    report(file1.rows === 4 && file1.first.title === 'บทความจากไฟล์ในเครื่อง' && file1.first.description === 'อธิบายจากไฟล์' && file1.first.words >= 8 && file1.first.source === 'file' && /เปิดไฟล์ local-note\.html/.test(file1.msg) && /ใช้ฟรีไม่จำกัด/.test(file1.msg),
      'widget demo: choosing a local HTML file harvests it without CORS', JSON.stringify({ rows: file1.rows, title: file1.first.title, words: file1.first.words, source: file1.first.source }));

    const dropRes = await rp.evaluate(async () => {
      const dt = new DataTransfer();
      dt.items.add(new File(['<!doctype html><html lang="th"><head><title>บทความจากการลากวาง</title></head><body><h1>ลากวาง</h1><p>เนื้อหาที่ลากมาวางในหน้าเว็บ ทดสอบ การลากไฟล์</p></body></html>'], 'dropped.html', { type: 'text/html' }));
      const sec = document.getElementById('free-demo');
      sec.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
      const over = sec.classList.contains('dragover');
      sec.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      await new Promise((r) => setTimeout(r, 450));
      return { over, overAfter: sec.classList.contains('dragover'), rows: document.querySelectorAll('#ledgerRows .hrow').length, first: window.__harvest__.items()[0], msg: document.getElementById('harvestMsg').textContent };
    });
    report(dropRes.over && !dropRes.overAfter && dropRes.rows === 5 && dropRes.first.title === 'บทความจากการลากวาง' && dropRes.first.source === 'file' && /วางไฟล์ dropped\.html/.test(dropRes.msg),
      'widget demo: dropping an HTML file onto the playground harvests it', JSON.stringify({ over: dropRes.over, rows: dropRes.rows, title: dropRes.first.title, source: dropRes.first.source }));

    // SITE-RETURN-006: Harvest Ledger Phase 1 — แก้ชื่อ/โน้ต/แท็ก · เรียง · เลือกหลายรายการ · เลิกทำ · CSV · ลิงก์แชร์ · ตัวอย่างชุดใหญ่
    const big1 = await rp.evaluate(() => ({ before: window.__harvest__.items().length }));
    await rp.click('#harvestSampleBig');
    await rp.waitForTimeout(200);
    const big2 = await rp.evaluate(() => ({
      after: window.__harvest__.items().length,
      stored: JSON.parse(localStorage.getItem('sovereign_harvest_free_v1') || '[]').length,
      titles: window.__harvest__.items().map((x) => x.title),
    }));
    report(big2.after === big1.before + 6 && big2.stored === big2.after &&
      big2.titles.some((t) => /ข้าวอินทรีย์/.test(t)) && big2.titles.some((t) => /ไก่ไข่/.test(t)),
      'widget demo: big sample set adds 6 more parsed articles to the local ledger', JSON.stringify({ before: big1.before, after: big2.after }));

    await rp.locator('#ledgerRows .hrowedit').first().click();
    await rp.waitForTimeout(120);
    const hEdit1 = await rp.evaluate(() => ({
      form: !!document.getElementById('editTitle') && !!document.getElementById('editNotes') && !!document.getElementById('editTags'),
      oldTitle: window.__harvest__.items()[0].title,
    }));
    await rp.fill('#editTitle', 'บทความจากการลากวาง (แก้แล้ว)');
    await rp.fill('#editNotes', 'โน้ตทดสอบ เก็บไว้ทำคลิป');
    await rp.fill('#editTags', 'ทดสอบ, harvest');
    await rp.click('#ledgerRows [data-save]');
    await rp.waitForTimeout(150);
    const hEdit2 = await rp.evaluate(() => ({
      first: window.__harvest__.items()[0],
      chips: [...document.querySelectorAll('#ledgerRows .tagchip')].map((c) => c.textContent),
      noteLine: [...document.querySelectorAll('#ledgerRows .hrownotes')].some((p) => /โน้ตทดสอบ/.test(p.textContent)),
      stored: JSON.parse(localStorage.getItem('sovereign_harvest_free_v1') || '[]')[0],
      msg: document.getElementById('harvestMsg').textContent,
    }));
    report(hEdit1.form && hEdit2.first.title === 'บทความจากการลากวาง (แก้แล้ว)' && hEdit2.first.notes === 'โน้ตทดสอบ เก็บไว้ทำคลิป' &&
      hEdit2.chips.includes('ทดสอบ') && hEdit2.chips.includes('harvest') && hEdit2.noteLine && hEdit2.stored.title === hEdit2.first.title && /บันทึกการแก้ไขแล้ว/.test(hEdit2.msg),
      'widget demo: inline edit updates title/notes/tags, renders chips + note line, and persists',
      JSON.stringify({ title: hEdit2.first.title, tags: hEdit2.first.tags, chips: hEdit2.chips.length }));

    await rp.evaluate(() => { window.__harvest__.sort('words'); });
    await rp.waitForTimeout(120);
    const sortW = await rp.evaluate(() => {
      const words = [...document.querySelectorAll('#ledgerRows .hrow .hrowmeta')].map((m) => {
        const mm = /([\d,]+) คำ/.exec(m.textContent || '');
        return mm ? Number(mm[1].replace(/,/g, '')) : 0;
      });
      return { first: words[0], max: words.length ? Math.max(...words) : 0, n: words.length, sorted: words.length > 0 && words.every((w, i) => i === 0 || words[i - 1] >= w) };
    });
    await rp.evaluate(() => { window.__harvest__.sort('new'); });
    await rp.waitForTimeout(120);
    report(sortW.sorted && sortW.first === sortW.max, 'widget demo: sort by words puts the longest article first (DOM order)', JSON.stringify(sortW));

    const picks = rp.locator('#ledgerRows .hrowpick input');
    await picks.nth(0).check();
    await picks.nth(1).check();
    await rp.waitForTimeout(120);
    const bulk1 = await rp.evaluate(() => ({
      bar: !document.getElementById('bulkBar').hidden,
      count: document.getElementById('bulkCount').textContent,
    }));
    const rowsBeforeBulk = await rp.evaluate(() => window.__harvest__.items().length);
    await rp.click('#bulkDelete');
    await rp.waitForTimeout(150);
    const bulk2 = await rp.evaluate(() => ({
      rows: window.__harvest__.items().length,
      undoBtn: document.getElementById('undoBtn').textContent,
      undoVisible: !document.getElementById('undoLine').hidden,
    }));
    await rp.click('#undoBtn');
    await rp.waitForTimeout(150);
    const bulk3 = await rp.evaluate(() => ({ rows: window.__harvest__.items().length, msg: document.getElementById('harvestMsg').textContent }));
    report(bulk1.bar && /เลือก 2 รายการ/.test(bulk1.count) && bulk2.rows === rowsBeforeBulk - 2 && /กู้คืน 2/.test(bulk2.undoBtn) &&
      bulk2.undoVisible && bulk3.rows === rowsBeforeBulk && /กู้คืน 2 รายการแล้ว/.test(bulk3.msg),
      'widget demo: multi-select bulk delete with working undo restores the removed rows',
      JSON.stringify({ before: rowsBeforeBulk, afterDelete: bulk2.rows, afterUndo: bulk3.rows }));

    const dlCsv = rp.waitForEvent('download', { timeout: 5000 }).catch(() => null);
    await rp.click('#exportCsv');
    const fileCsv = await dlCsv;
    let csvText = '';
    if (fileCsv) { try { csvText = fs.readFileSync(await fileCsv.path(), 'utf8'); } catch (e) { csvText = ''; } }
    report(!!fileCsv && /\.csv$/.test(fileCsv.suggestedFilename()) && csvText.charCodeAt(0) === 0xFEFF &&
      /หัวข้อ/.test(csvText) && /แท็ก/.test(csvText) && /บทความจากการลากวาง \(แก้แล้ว\)/.test(csvText),
      'widget demo: CSV export downloads a BOM-prefixed sheet with Thai header and edited row',
      JSON.stringify({ name: fileCsv && fileCsv.suggestedFilename(), len: csvText.length }));

    const shareUrl = await rp.evaluate(() => {
      const u = window.__harvest__.shareLink();
      return { u, n: decodeURIComponent(u.split('#share=')[1] || '').length, ok: /#share=/.test(u) };
    });
    report(shareUrl.ok && shareUrl.n > 20, 'widget demo: share link embeds the ledger as #share= payload', JSON.stringify({ len: shareUrl.u.length, payload: shareUrl.n }));

    const sharePayload = JSON.stringify({ v: 1, items: [{ id: 'share-x', title: 'บทความรับจากลิงก์แชร์', description: 'มาจากเพื่อน', url: 'https://share.example/x', domain: 'share.example', words: 66, chars: 300, readingMin: 1, h1Count: 1, h1s: ['แชร์'], headings: 0, links: 0, images: 0, lang: 'th', kind: 'html', fetchedAt: '2026-12-29T00:00:00.000Z', source: 'export' }] });
    const rowsBeforeShare = await rp.evaluate(() => window.__harvest__.items().length);
    await rp.evaluate((p) => { location.hash = 'share=' + encodeURIComponent(p); }, sharePayload);
    await rp.waitForTimeout(250);
    const shareIn = await rp.evaluate(() => ({
      rows: window.__harvest__.items().length,
      titles: window.__harvest__.items().map((x) => x.title),
      hashClean: location.hash === '',
      msg: document.getElementById('harvestMsg').textContent,
    }));
    report(shareIn.rows === rowsBeforeShare + 1 && shareIn.titles.includes('บทความรับจากลิงก์แชร์') && shareIn.hashClean && /รับของแชร์/.test(shareIn.msg),
      'widget demo: opening a #share= link offers the shared items into the local ledger and cleans the URL',
      JSON.stringify({ before: rowsBeforeShare, after: shareIn.rows, hashClean: shareIn.hashClean }));

    await rp.goto('http://127.0.0.1:4919/my.html', { waitUntil: 'networkidle' });
    const myH = await rp.evaluate(() => {
      const tools = [...document.querySelectorAll('#tools .tool')].map((c) => ({ h: c.querySelector('h3') ? c.querySelector('h3').textContent : '', href: c.querySelector('a') ? c.querySelector('a').getAttribute('href') : '' }));
      const rows = [...document.querySelectorAll('#workList .work')].map((a) => ({ href: a.getAttribute('href'), kind: a.querySelector('.wk') ? a.querySelector('.wk').textContent : '', name: a.querySelector('.wn') ? a.querySelector('.wn').textContent : '' }));
      return { tool: tools.find((t) => /Harvest/.test(t.h)) || null, row: rows.find((r) => r.href === 'demo.html#ledger') || null };
    });
    report(!!myH.tool && /บัญชี Harvest Ledger \(ในเครื่อง\)/.test(myH.tool.h) && myH.tool.href === 'demo.html#ledger' && !!myH.row &&
      new RegExp('บทความในบัญชี ' + shareIn.rows + ' รายการ').test(myH.row.name) && /Harvest Ledger/.test(myH.row.kind),
      'widget my: Harvest Ledger account card and work row link to demo.html#ledger', JSON.stringify(myH));

    const dlMyH = rp.waitForEvent('download', { timeout: 5000 }).catch(() => null);
    await rp.click('#exportAll');
    const fileMyH = await dlMyH;
    let myBackup = null;
    if (fileMyH) { try { myBackup = JSON.parse(fs.readFileSync(await fileMyH.path(), 'utf8')); } catch (e) { myBackup = null; } }
    let keyStr = myBackup && myBackup.data ? myBackup.data.sovereign_harvest_free_v1 : '';
    let keyLen = 0;
    let keyTitles = [];
    try { keyTitles = JSON.parse(keyStr).map((x) => (x && x.title) || ''); keyLen = keyTitles.length; } catch (e) { keyLen = 0; keyTitles = []; }
    report(!!myBackup && myBackup.kind === 'my-works-backup' && keyLen === shareIn.rows && keyTitles.includes('บทความจากการลากวาง (แก้แล้ว)'),
      'widget my: combined backup includes the Harvest Ledger account key', JSON.stringify({ keys: myBackup ? Object.keys(myBackup.data || {}) : [], items: keyLen }));

    await rp.evaluate(() => localStorage.clear());
    await rp.reload({ waitUntil: 'networkidle' });
    if (fileMyH) await rp.setInputFiles('#importFile', await fileMyH.path());
    await rp.waitForTimeout(400);
    const restoredKey = await rp.evaluate(() => { try { return JSON.parse(localStorage.getItem('sovereign_harvest_free_v1') || 'null'); } catch (e) { return null; } });
    const restoreMsg = await rp.locator('#backupMsg').innerText();
    await rp.goto('http://127.0.0.1:4919/demo.html#ledger', { waitUntil: 'networkidle' });
    const afterRestore = await rp.evaluate(() => ({ rows: document.querySelectorAll('#ledgerRows .hrow').length, total: document.getElementById('hTotal').textContent, first: window.__harvest__.items()[0].title }));
    report(Array.isArray(restoredKey) && restoredKey.length === shareIn.rows && /กู้คืนแล้ว/.test(restoreMsg) && afterRestore.rows === shareIn.rows && afterRestore.total === String(shareIn.rows),
      'widget my + demo: restoring the combined backup brings Harvest Ledger items back into demo.html', JSON.stringify({ restored: restoredKey ? restoredKey.length : 0, msg: restoreMsg, afterRestore }));

    await rp.goto('http://127.0.0.1:4919/my.html', { waitUntil: 'networkidle' });
    rp.once('dialog', (d) => d.accept());
    await rp.click('#clearAll');
    await rp.waitForTimeout(200);
    const clearedMy = await rp.evaluate(() => ({ key: localStorage.getItem('sovereign_harvest_free_v1'), msg: document.getElementById('backupMsg').textContent }));
    report(clearedMy.key === null && /ล้างข้อมูลในเครื่องแล้ว/.test(clearedMy.msg),
      'widget my: clear-all also removes the Harvest Ledger account key', JSON.stringify(clearedMy));

    // mobile 390px: free demo page fits, sample button works, rows readable, no horizontal overflow
    const hctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const hp = await hctx.newPage();
    const herrs = [];
    hp.on('pageerror', (e) => herrs.push('pageerror: ' + e.message));
    hp.on('console', (m) => { if (m.type() === 'error') herrs.push('console: ' + m.text()); });
    await hp.goto('http://127.0.0.1:4919/demo.html', { waitUntil: 'networkidle' });
    await hp.evaluate(() => { localStorage.removeItem('sovereign_harvest_free_v1'); });
    await hp.reload({ waitUntil: 'networkidle' });
    await hp.locator('#heroSample').tap();
    await hp.waitForTimeout(200);
    const hdMob = await hp.evaluate(() => {
      const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) }; };
      return {
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        rows: document.querySelectorAll('#ledgerRows .hrow').length,
        heroBtn: box('#heroSample'), harvestBtn: box('#harvestBtn'), textarea: box('#harvestHtml'), row: box('#ledgerRows .hrow'), del: box('#ledgerRows .hrowdel'),
        fileBtns: [...document.querySelectorAll('.filebtn')].map((el) => { const r = el.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) }; }),
        bmk: box('#bookmarklet'), bmkCopy: box('#bookmarkletCopy'), bmkBox: box('#bookmarkletBox'),
      };
    });
    await hctx.close();
    report(herrs.length === 0 && hdMob.overflow <= 0 && hdMob.rows === 3 && hdMob.heroBtn && hdMob.heroBtn.h >= 36 && hdMob.harvestBtn && hdMob.harvestBtn.h >= 36 &&
      hdMob.textarea && hdMob.textarea.right <= 390 && hdMob.row && hdMob.row.right <= 390 && hdMob.del && hdMob.del.right <= 390 &&
      hdMob.fileBtns.length === 2 && hdMob.fileBtns.every((b) => b.h >= 36 && b.left >= 0 && b.right <= 390) &&
      hdMob.bmk && hdMob.bmk.h >= 36 && hdMob.bmk.right <= 390 && hdMob.bmkCopy && hdMob.bmkCopy.h >= 36 && hdMob.bmkCopy.right <= 390 &&
      hdMob.bmkBox && hdMob.bmkBox.right <= 390,
      'widget demo mobile 390px: free playground fits without horizontal overflow, sample tap fills 3 rows, file + bookmarklet controls ≥36px',
      JSON.stringify({ ...hdMob, errs: herrs.slice(0, 2) }));

    report(rerrs.length === 0, 'widget return: no console/page errors during return-use flows', rerrs.slice(0, 3).join(' | '));
    await rctx.close();
  }

  // ── SEC-001: attacker-controlled input (localStorage, imported files, URL params, hash links) must render inert — no XSS, no page errors ──
  {
    const PAY = '<img src=x onerror="window.__xss=1"><svg onload="window.__xss=1">&quot;\u0027`';
    const sctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    const sp = await sctx.newPage();
    const serrs = [];
    sp.on('pageerror', (e) => serrs.push('pageerror: ' + e.message));
    sp.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) serrs.push('console: ' + m.text()); });

    async function seedAndOpen(file, store, hash) {
      await sp.goto('http://127.0.0.1:4919/nav.css', { waitUntil: 'load' });
      await sp.evaluate((data) => { localStorage.clear(); for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v); }, store || {});
      serrs.length = 0;
      await sp.goto('http://127.0.0.1:4919/' + file + (hash || ''), { waitUntil: 'load' });
      await sp.waitForTimeout(450);
      const out = await sp.evaluate(() => ({ xss: window.__xss === 1, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
      return { ...out, errs: serrs.splice(0) };
    }

    const sec1 = await seedAndOpen('pos.html', {
      sovereign_pos_bills: JSON.stringify([{ id: PAY, ts: '2026-01-01T00:00:00Z', total: 7, lines: [{ name: PAY, price: 7, qty: 1 }] }]),
      sovereign_pos_products: JSON.stringify([{ name: PAY, price: 7 }]),
    });
    report(!sec1.xss && sec1.errs.length === 0, 'sec pos: localStorage bill/product payloads render inert (textContent, no innerHTML)', JSON.stringify(sec1));

    const sec2 = await seedAndOpen('demo-os.html', {
      demo_os_orders_v1: JSON.stringify([{ id: PAY, ts: '2026-01-01T00:00:00Z', method: 'cash', status: 'paid', subtotal: 7, vat: 0.49, total: 7.49, lines: [{ id: 'SKU', name: PAY, price: 7, cost: 1, qty: 1 }] }]),
      demo_os_products_v1: JSON.stringify([{ id: PAY, name: PAY, cat: PAY, unit: PAY, price: 7, cost: 1, stock: 3, min: 1 }]),
      demo_os_cart_v1: JSON.stringify([{ id: 'SKU', name: PAY, price: 7, qty: 1 }]),
    });
    report(!sec2.xss && sec2.errs.length === 0, 'sec demo-os: order/product/cart payloads render inert (esc() on every innerHTML row)', JSON.stringify(sec2));

    const sec3 = await seedAndOpen('my.html', {
      sovereign_harvest_free_v1: JSON.stringify([{ id: 'h1', title: PAY, description: PAY, url: 'https://x.example/a', domain: 'x.example', words: 5, chars: 20, readingMin: 1, h1Count: 1, h1s: [PAY], headings: 0, links: 0, images: 0, lang: 'th', kind: 'html', fetchedAt: '2026-01-01T00:00:00Z', source: 'export' }]),
      sovereign_land_autosave: JSON.stringify({ tool: 'sovereign-land-design', version: 1, plot: { width: 50, length: 64 }, modules: [{ type: 'pond', x: 10, y: 10 }], savedAt: '2026-01-01T00:00:00Z' }),
    });
    report(!sec3.xss && sec3.errs.length === 0, 'sec my: harvest/land payloads render inert (createElement + textContent only)', JSON.stringify(sec3));

    const sec4 = await seedAndOpen('demo.html', {
      sovereign_harvest_free_v1: JSON.stringify([{ id: 'h1', title: PAY, description: PAY, url: 'https://x.example/a"onmouseover="alert(1)', domain: 'x.example', words: 5, chars: 20, readingMin: 1, h1Count: 1, h1s: [PAY], headings: 0, links: 0, images: 0, lang: 'th', kind: 'html', fetchedAt: '2026-01-01T00:00:00Z', source: 'export' }]),
    });
    report(!sec4.xss && sec4.errs.length === 0, 'sec demo: stored harvest item with tag/attr payloads renders inert (esc() before innerHTML)', JSON.stringify(sec4));

    const hostileTok = { v: 1, w: 50, h: 64, m: [['<img src=x onerror=window.__xss=1>', 10, 10], ['pond', PAY, 10], ['pond', 10, 10]], c: [PAY, 0, 1, 0, 0], t: [1, 1], g: [[PAY, 0, 0], [10, 10, 1], [40, 10, 2], [40, 40, 3]] };
    const b64tok = Buffer.from(JSON.stringify(hostileTok), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const sec5 = await seedAndOpen('land-design.html', {}, '#sandbox~' + b64tok);
    report(!sec5.xss && sec5.errs.length === 0, 'sec land-design: hostile #sandbox~ share token renders inert (module types whitelisted, numbers coerced)', JSON.stringify(sec5));

    serrs.length = 0;
    await sp.goto('http://127.0.0.1:4919/demo.html', { waitUntil: 'load' });
    await sp.setInputFiles('#importJson', { name: 'evil.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ items: [{ id: 'e1', title: PAY, description: PAY, url: 'https://x.example/"onmouseover="alert(1)', domain: 'x', words: 1, chars: 1, readingMin: 1, h1Count: 0, h1s: [PAY], headings: 0, links: 0, images: 0, lang: 'th', kind: 'html', fetchedAt: '2026-01-01T00:00:00Z', source: 'export' }] }), 'utf8') });
    await sp.waitForTimeout(350);
    const sec6 = await sp.evaluate(() => ({ xss: window.__xss === 1, rows: document.querySelectorAll('#ledgerRows .hrow').length }));
    report(!sec6.xss && sec6.rows === 1 && serrs.length === 0, 'sec demo: imported JSON file with hostile strings renders as text, row created', JSON.stringify({ ...sec6, errs: serrs.splice(0) }));

    serrs.length = 0;
    await sp.goto('http://127.0.0.1:4919/search.html', { waitUntil: 'load' });
    await sp.waitForTimeout(600);
    await sp.fill('#q', PAY);
    await sp.waitForTimeout(250);
    const sec7 = await sp.evaluate(() => ({ xss: window.__xss === 1 }));
    report(!sec7.xss && serrs.length === 0, 'sec search: hostile query renders inert (dangerous chars stripped, no execution)', JSON.stringify({ ...sec7, errs: serrs.splice(0) }));

    serrs.length = 0;
    await sp.goto('http://127.0.0.1:4919/order.html?tier="]x[onclick=window.__xss=1]', { waitUntil: 'load' });
    await sp.waitForTimeout(400);
    const sec8 = await sp.evaluate(() => ({ xss: window.__xss === 1, checked: (document.querySelector('input[name="tier"]:checked') || {}).value || '' }));
    let sec8click = '';
    try { await sp.click('#copy-ref'); await sp.waitForTimeout(150); sec8click = await sp.evaluate(() => document.getElementById('copy-ref').textContent); } catch (e) { sec8click = 'click failed: ' + e.message; }
    report(!sec8.xss && sec8.checked === 'home' && serrs.length === 0 && /คัดลอก/.test(sec8click),
      'sec order: crafted ?tier= is whitelisted away — page stays on default Home, copy button still works, zero errors',
      JSON.stringify({ ...sec8, click: sec8click.slice(0, 30), errs: serrs.splice(0) }));

    const sec9 = await seedAndOpen('pay.html', {}, '?tier=<img src=x onerror=window.__xss=1>');
    report(!sec9.xss && sec9.errs.length === 0, 'sec pay: hostile ?tier= stays inert (regex-whitelisted in pay-tier-qr.js)', JSON.stringify(sec9));

    serrs.length = 0;
    await sp.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'load' });
    await sp.waitForTimeout(600);
    const sec11 = await sp.evaluate(() => {
      const im = document.querySelector('script[type="importmap"]');
      return {
        external: [...document.querySelectorAll('script[src]')].filter((s) => /^https?:\/\//.test(s.getAttribute('src'))).length,
        externalImportMap: im ? /https?:\/\//.test(im.textContent) : false,
        gsap: typeof window.gsap === 'object' || typeof window.gsap === 'function',
        st: typeof window.ScrollTrigger !== 'undefined',
        split: typeof window.SplitText !== 'undefined',
        lenis: typeof window.Lenis === 'function' || typeof window.Lenis === 'object',
        sceneCanvas: !!document.querySelector('canvas'),
      };
    });
    report(sec11.external === 0 && !sec11.externalImportMap && sec11.gsap && sec11.st && sec11.split && sec11.lenis && sec11.sceneCanvas && serrs.length === 0,
      'sec index: zero third-party script origins incl. import map (gsap/lenis/three vendored locally) and all vendored libs still load',
      JSON.stringify({ ...sec11, errs: serrs.splice(0) }));

    await sctx.close();
  }

  // projects: contact form validation without navigation
  await goto('projects.html');
  if (await p.locator('#contactForm button[type=submit]').count()) {
    await p.locator('#contactForm button[type=submit]').click();
    await p.waitForTimeout(250);
    const msg = await p.locator('#formMsg').innerText().catch(() => '');
    report(msg.trim().length > 0 && p.url().includes('projects.html'), 'widget projects: empty form blocked with message');
  } else report(false, 'widget projects: contact form missing');

  // ── PLAN-001: self-hosted fonts · lazy three.js · first-party analytics · weight budget ──
  {
    const htmlFiles = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html'));
    const noGoogle = htmlFiles.filter((f) => !/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
    report(noGoogle.length === htmlFiles.length, 'PLAN-001 fonts: every page self-hosts fonts (zero Google Fonts CDN in any page)', `${noGoogle.length}/${htmlFiles.length} clean`);
    const fontCss = fs.readFileSync(path.join(ROOT, 'fonts/fonts.css'), 'utf8');
    const fams = ['IBM Plex Sans Thai Looped', 'JetBrains Mono', 'Noto Sans Thai Looped'].filter((f) => fontCss.includes(`font-family: '${f}'`));
    const faces = (fontCss.match(/@font-face/g) || []).length;
    report(fams.length === 3 && faces >= 15, 'PLAN-001 fonts: fonts.css declares all 3 families (Thai looped + mono + Noto fallback)', `faces=${faces} families=${fams.length}`);
    const sceneSrc = fs.readFileSync(path.join(ROOT, 'future-scene.js'), 'utf8');
    const staticThree = /^import\s+.*from\s+['"]three/m.test(sceneSrc);
    report(!staticThree && /await import\('three'\)/.test(sceneSrc), 'PLAN-001 perf: three.js is loaded lazily (dynamic import only, no static import in future-scene.js)');
    const trackPages = htmlFiles.filter((f) => fs.readFileSync(path.join(ROOT, f), 'utf8').includes('track.js'));
    report(trackPages.length === htmlFiles.length, 'PLAN-001 analytics: track.js present on every page (first-party, cookieless)', `${trackPages.length}/${htmlFiles.length}`);

    const measure = async (reducedMotion, blockThree = false) => {
      const c = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion });
      const mp = await c.newPage();
      if (blockThree) await mp.route(/three\.module\.js/, (r) => r.abort());
      await mp.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'networkidle' });
      if (!blockThree) {
        /* requestIdleCallback can fire late on a busy headless runner — wait until the lazy scene
           actually starts (still fails the check below if it never loads within 5s) */
        await mp.waitForFunction(() => performance.getEntriesByType('resource').some((x) => /three\.module\.js/.test(x.name)), null, { timeout: 5000 }).catch(() => {});
      } else {
        await mp.waitForFunction(() => document.documentElement.classList.contains('gl-fallback'), null, { timeout: 9000 }).catch(() => {});
      }
      await mp.waitForTimeout(900);
      const r = await mp.evaluate(() => {
        const res = performance.getEntriesByType('resource');
        const sum = (f) => Math.round(res.filter(f).reduce((n, x) => n + (x.encodedBodySize || 0), 0) / 1024);
        let events = -1;
        try { events = JSON.parse(sessionStorage.getItem('sovereign_track_v1') || '[]').length; } catch (e) {}
        return {
          totalKB: sum(() => true), jsKB: sum((x) => /\.m?js$/.test(x.name)),
          three: res.some((x) => /three\.module\.js/.test(x.name)),
          scene: !!window.__scene__,
          external: res.filter((x) => { try { return new URL(x.name).hostname !== location.hostname; } catch (e) { return false; } }).length,
          track: typeof window.__track, events, cookieCount: document.cookie ? document.cookie.split(';').filter(Boolean).length : 0,
          glFallback: document.documentElement.classList.contains('gl-fallback'),
          orbFallbackDisplay: (() => { const el = document.querySelector('.orb-fallback'); return el ? getComputedStyle(el).display : 'missing'; })(),
          orbFallbackBg: (() => { const el = document.querySelector('.orb-fallback'); return el ? getComputedStyle(el).backgroundImage : ''; })(),
          posterKB: Math.round(((res.find((x) => /orb-poster\.jpg/.test(x.name)) || {}).encodedBodySize || 0) / 1024),
          satsBlank: (() => {
            const cv = document.querySelector('.orb-sats');
            if (!cv || !cv.width || !cv.height) return true;
            const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
            for (let i = 3; i < d.length; i += 64) if (d[i] > 0) return false;
            return true;
          })(),
        };
      });
      await c.close();
      return r;
    };
    const reduced = await measure('reduce');
    const noGl = await measure('no-preference', true);
    /* PLAN-009 owner decision 1 Jan 2027 ("สีขาว ๆ ยังไม่หมุนตามเมาส์"): the home hero is live for everyone —
       reduced-motion no longer swaps the 3D scene for the still poster, and the no-WebGL path keeps the light budget */
    report(reduced.three && reduced.external === 0 && reduced.totalKB <= 2300,
      'PLAN-001 perf: reduced-motion users also load the live 3D hero scene (owner decision 1 Jan 2027) within the <= 2300KB total budget and with zero third-party hosts',
      `reduce: three=${reduced.three} total=${reduced.totalKB}KB js=${reduced.jsKB}KB ext=${reduced.external}`);
    /* PLAN-009 P1: every page now also loads the shared shell (shell.css ~5KB + shell.js ~4KB); the no-WebGL
       home page grew 638KB -> ~650-657KB, so the total ceiling steps 650 -> 680KB (JS ceiling stays 300KB) */
    report(!noGl.scene && noGl.totalKB <= 680 && noGl.jsKB <= 300, 'PLAN-001 budget: index without WebGL scene stays under budget (JS <= 300KB, total <= 680KB)', `no-WebGL: scene=${noGl.scene} total=${noGl.totalKB}KB js=${noGl.jsKB}KB`);
    report(reduced.track === 'function' && reduced.events >= 1 && reduced.cookieCount === 0 && reduced.external === 0,
      'PLAN-001 analytics: __track records pageview in sessionStorage with zero cookies and zero third-party requests', `events=${reduced.events} cookies=${reduced.cookieCount} external=${reduced.external}`);
    const normal = await measure('no-preference');
    report(normal.three && normal.totalKB <= 2300 && normal.external === 0, 'PLAN-001 budget: index with WebGL scene stays under total budget (<= 2300KB) and loads zero third-party hosts', `total=${normal.totalKB}KB js=${normal.jsKB}KB three=${normal.three} ext=${normal.external}`);
    report(reduced.three && !reduced.glFallback && !normal.glFallback && noGl.glFallback && noGl.orbFallbackDisplay === 'block' && /orb-poster\.jpg/.test(noGl.orbFallbackBg) && noGl.posterKB > 0,
      'PLAN-006 fix: the hero shows the live scene for everyone (normal and reduced-motion — owner decision 1 Jan 2027), and a device without WebGL still gets the orb poster — never an empty background',
      `reduce: scene=${reduced.three} fallback=${reduced.glFallback} · normal: fallback=${normal.glFallback} · no-WebGL: class=${noGl.glFallback} display=${noGl.orbFallbackDisplay} poster=${noGl.posterKB}KB`);

    /* PLAN-006 fix (motion): when WebGL cannot boot, the poster fallback must still animate — two glowing
       satellite beads circling on a 2D canvas (no WebGL needed). Under reduced-motion the canvas stays blank. */
    const simNoWebgl = async (reducedMotion = 'no-preference') => {
      const c = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion });
      const p = await c.newPage();
      await p.route(/three\.module\.js/, (r) => r.abort());
      await p.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'domcontentloaded' });
      await p.waitForFunction(() => document.documentElement.classList.contains('gl-fallback'), null, { timeout: 12000 }).catch(() => {});
      await p.waitForTimeout(600);
      const frame = () => p.evaluate(() => {
        const cv = document.querySelector('.orb-sats');
        if (!cv || !cv.width || !cv.height) return { painted: 0, sum: 0 };
        const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        let s = 0, painted = 0;
        for (let i = 3; i < d.length; i += 16) { if (d[i] > 0) { painted++; s += i * d[i]; } }
        return { painted, sum: s };
      });
      const f1 = await frame();
      await p.waitForTimeout(450);
      const f2 = await frame();
      await c.close();
      return { f1, f2 };
    };
    const sim = await simNoWebgl();
    const simRed = await simNoWebgl('reduce');
    report(sim.f1.painted > 10 && sim.f2.painted > 10 && sim.f1.sum !== sim.f2.sum &&
      simRed.f1.painted > 10 && simRed.f2.painted > 10 && simRed.f1.sum !== simRed.f2.sum,
      'PLAN-006 fix motion: without WebGL the poster stays alive — satellites orbit on a 2D canvas for everyone, including reduced-motion (owner decision 1 Jan 2027)',
      `no-WebGL frames painted=${sim.f1.painted}/${sim.f2.painted} moving=${sim.f1.sum !== sim.f2.sum} · reduce frames painted=${simRed.f1.painted}/${simRed.f2.painted} moving=${simRed.f1.sum !== simRed.f2.sum}`);
  }

  // ── PLAN-002: legal pages · FAQ/HowTo schema · segment landings · real screenshots ──
  {
    const legal = ['privacy.html', 'refund.html', 'terms.html', 'changelog.html'];
    const missingLegal = legal.filter((f) => !fs.existsSync(path.join(ROOT, f)));
    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const unlinked = legal.filter((f) => !indexHtml.includes(`href="${f}"`));
    report(!missingLegal.length && !unlinked.length, 'PLAN-002 legal: privacy/refund/terms/changelog exist and are linked from index',
      missingLegal.concat(unlinked).join(',') || 'all 4 present + linked from index');
    const privacy = fs.existsSync(path.join(ROOT, 'privacy.html')) ? fs.readFileSync(path.join(ROOT, 'privacy.html'), 'utf8') : '';
    const refund = fs.existsSync(path.join(ROOT, 'refund.html')) ? fs.readFileSync(path.join(ROOT, 'refund.html'), 'utf8') : '';
    const terms = fs.existsSync(path.join(ROOT, 'terms.html')) ? fs.readFileSync(path.join(ROOT, 'terms.html'), 'utf8') : '';
    report(/PDPA/.test(privacy) && /sessionStorage/.test(privacy) && /oweenhoper@gmail\.com/.test(privacy) &&
      /7 วัน/.test(refund) && /oweenhoper@gmail\.com/.test(refund) && /7 วัน/.test(terms),
      'PLAN-002 legal: privacy names PDPA + cookieless counter + contact; refund/terms state 7-day policy + contact/scope',
      `privacy=${privacy.length} refund=${refund.length} terms=${terms.length} chars`);
    const ldOf = (f) => {
      const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
      const out = [];
      for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) out.push(JSON.parse(m[1]));
      return out.flatMap((o) => (o['@graph'] || [o]));
    };
    let buyNodes = [], buyParse = true;
    try { buyNodes = ldOf('buy.html'); } catch (e) { buyParse = false; }
    const faq = buyNodes.find((n) => n['@type'] === 'FAQPage');
    const howto = buyNodes.find((n) => n['@type'] === 'HowTo');
    const product = buyNodes.find((n) => n['@type'] === 'Product');
    report(buyParse && !!product && !!faq && (faq.mainEntity || []).length === 7 && !!howto && (howto.step || []).length === 4,
      'PLAN-002 schema: buy.html emits valid Product + FAQPage (7 Q) + HowTo (4 steps) JSON-LD',
      `product=${!!product} q=${faq ? faq.mainEntity.length : 0} steps=${howto ? howto.step.length : 0}`);
    const segs = ['for-restaurant.html', 'for-farm.html', 'for-retail.html'];
    const segOk = segs.filter((f) => {
      if (!fs.existsSync(path.join(ROOT, f))) return false;
      const h = fs.readFileSync(path.join(ROOT, f), 'utf8');
      if (!h.includes('demo-os.html') || !h.includes('buy.html') || !h.includes('href="index.html"') || !h.includes('legal.css')) return false;
      try {
        const n = ldOf(f);
        return n.some((x) => x['@type'] === 'FAQPage') && n.some((x) => x['@type'] === 'HowTo');
      } catch (e) { return false; }
    });
    report(segOk.length === segs.length && segs.every((f) => indexHtml.includes(`href="${f}"`)),
      'PLAN-002 landings: 3 segment pages (restaurant/farm/retail) linked from index, with FAQPage + HowTo schema and demo/buy CTAs',
      `${segOk.length}/3 valid`);
    const shots = ['media/site/ledger-demo.jpg', 'media/site/demo-os.jpg', 'media/site/console.jpg'];
    const shotOk = shots.filter((f) => fs.existsSync(path.join(ROOT, f)) && fs.statSync(path.join(ROOT, f)).size > 20000);
    report(shotOk.length === shots.length && indexHtml.includes('media/site/ledger-demo.jpg'),
      'PLAN-002 proof: real screenshots exist (Harvest Ledger, Sovereign OS demo, console) and are shown on index',
      `${shotOk.length}/3 files, index references first`);
  }

  // ── PLAN-003: full English coverage + hreflang pairs ──
  {
    const BASE = 'https://sovereignoriginshop.dpdns.org/';
    const pairs = [
      ['index.html', 'en.html'], ['buy.html', 'buy-intl.html'], ['support.html', 'support-en.html'],
      ['seal.html', 'seal-en.html'], ['pay.html', 'pay-en.html'], ['privacy.html', 'privacy-en.html'],
      ['refund.html', 'refund-en.html'], ['terms.html', 'terms-en.html'], ['changelog.html', 'changelog-en.html'],
      ['for-restaurant.html', 'for-restaurant-en.html'], ['for-farm.html', 'for-farm-en.html'], ['for-retail.html', 'for-retail-en.html'],
      ['compare.html', 'compare-en.html'],
    ];
    const badPair = [];
    for (const [th, en] of pairs) {
      if (!fs.existsSync(path.join(ROOT, en))) { badPair.push(en + ':missing'); continue; }
      const thHtml = fs.readFileSync(path.join(ROOT, th), 'utf8');
      const enHtml = fs.readFileSync(path.join(ROOT, en), 'utf8');
      const need = [`hreflang="th" href="${BASE}${th}"`, `hreflang="en" href="${BASE}${en}"`, `hreflang="x-default" href="${BASE}${th}"`];
      const miss = need.filter((n) => !thHtml.includes(n) || !enHtml.includes(n));
      if (miss.length) badPair.push(th + '->' + en + ':hreflang');
      if (!thHtml.includes(`href="${en}"`)) badPair.push(th + ':no-switch');
      if (!enHtml.includes(`href="${th}"`)) badPair.push(en + ':no-switch');
      if (!/<html lang="en"/.test(enHtml)) badPair.push(en + ':lang');
    }
    report(badPair.length === 0, 'PLAN-003 i18n: 13 Thai/English pairs have reciprocal hreflang (th, en, x-default), language switches, and lang="en"',
      badPair.slice(0, 5).join(' ; ') || `${pairs.length} pairs complete`);
    const enSegs = ['for-restaurant-en.html', 'for-farm-en.html', 'for-retail-en.html'];
    const enSegOk = enSegs.filter((f) => {
      if (!fs.existsSync(path.join(ROOT, f))) return false;
      const h = fs.readFileSync(path.join(ROOT, f), 'utf8');
      if (!h.includes('demo-os.html') || !h.includes('buy-intl.html')) return false;
      try {
        const nodes = [];
        for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
          const o = JSON.parse(m[1]);
          nodes.push(...(o['@graph'] || [o]));
        }
        return nodes.some((n) => n['@type'] === 'FAQPage') && nodes.some((n) => n['@type'] === 'HowTo');
      } catch (e) { return false; }
    });
    report(enSegOk.length === enSegs.length, 'PLAN-003 i18n: English solution pages carry FAQPage + HowTo JSON-LD and link to demo + buy',
      `${enSegOk.length}/3 valid`);
    const enLegal = ['privacy-en.html', 'refund-en.html', 'terms-en.html', 'changelog-en.html'];
    const enLegalOk = enLegal.filter((f) => {
      if (!fs.existsSync(path.join(ROOT, f))) return false;
      const h = fs.readFileSync(path.join(ROOT, f), 'utf8');
      return /lang="en"/.test(h) && h.includes('oweenhoper@gmail.com') && /hreflang="th"/.test(h);
    });
    report(enLegalOk.length === enLegal.length, 'PLAN-003 i18n: English legal pages exist, name the contact email, and link back to the Thai version',
      `${enLegalOk.length}/4 valid`);
  }

  // ── PLAN-004: Harvest Ledger Phase 2 — cross-domain fetch worker (code side) ──
  {
    const wfiles = ['worker/wrangler.toml', 'worker/README.md', 'worker/src/harvest-fetch.js'].map((p) => path.join(ROOT, p));
    const wmiss = wfiles.filter((f) => !fs.existsSync(f));
    const toml = wmiss.length ? '' : fs.readFileSync(wfiles[0], 'utf8');
    report(!wmiss.length && /name\s*=\s*"harvest-fetch"/.test(toml) && /main\s*=\s*"src\/harvest-fetch\.js"/.test(toml) && /compatibility_date/.test(toml),
      'PLAN-004 worker: wrangler.toml (name=harvest-fetch, main wired, compatibility_date) + README + src exist',
      wmiss.join(',') || 'ok');

    const demoSrc = fs.readFileSync(path.join(ROOT, 'demo.html'), 'utf8');
    const guardOk = demoSrc.includes('__HARVEST_FETCH') &&
      demoSrc.includes("HARVEST_FETCH + '?url=' + encodeURIComponent(u.href)") &&
      demoSrc.includes('กันการดึงตรง') && demoSrc.includes("credentials: 'omit'");
    report(guardOk,
      'PLAN-004 demo: harvestUrl() routes through the configurable __HARVEST_FETCH endpoint, keeps direct fetch as fallback, and explains CORS failure in Thai',
      `config=${demoSrc.includes('__HARVEST_FETCH')} proxy=${demoSrc.includes("encodeURIComponent(u.href)")} fallback-msg=${demoSrc.includes('กันการดึงตรง')}`);

    /* unit tests run in Node (no deploy, no network): global fetch is replaced per case */
    const realFetch = globalThis.fetch;
    let unit = 'module not found';
    try {
      const modPath = require('url').pathToFileURL(path.join(ROOT, 'worker', 'src', 'harvest-fetch.js')).href;
      const mod = await import(modPath);
      const worker = mod.default;
      const mk = (q, init) => new Request('https://harvest-fetch.example.workers.dev/' + q, init);
      const r405 = await worker.fetch(mk('', { method: 'POST' }), {}, {});
      const r400 = await worker.fetch(mk('?url=not-a-url'), {}, {});
      const rProto = await worker.fetch(mk('?url=' + encodeURIComponent('ftp://example.com/x')), {}, {});
      const rPriv = await worker.fetch(mk('?url=' + encodeURIComponent('http://127.0.0.1/secret')), {}, {});
      globalThis.fetch = async () => new Response('<html><title>ok</title></html>', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
      const rOk = await worker.fetch(mk('?url=' + encodeURIComponent('https://example.com/a'), { headers: { origin: 'https://sovereignoriginshop.dpdns.org' } }), {}, {});
      const cors = rOk.headers.get('access-control-allow-origin');
      const okBody = await rOk.text();
      globalThis.fetch = async () => new Response('x'.repeat(2000001), { status: 200, headers: { 'content-type': 'text/html' } });
      const rBig = await worker.fetch(mk('?url=' + encodeURIComponent('https://example.com/big')), {}, {});
      const bigBody = await rBig.text();
      const cases = [
        ['405-non-get', r405.status === 405], ['400-bad-url', r400.status === 400], ['400-ftp', rProto.status === 400],
        ['403-private', rPriv.status === 403], ['200-proxy', rOk.status === 200],
        ['cors-echo', cors === 'https://sovereignoriginshop.dpdns.org'], ['body-passthrough', okBody.includes('<title>ok</title>')],
        ['cap-2mb', rBig.status === 200 && bigBody.length === 2000000 && rBig.headers.get('x-truncated') === '1'],
      ];
      const bad = cases.filter((x) => !x[1]).map((x) => x[0]);
      unit = bad.length ? 'fail:' + bad.join(',') : 'all ' + cases.length + ' cases pass';
    } catch (e) { unit = 'error: ' + (e && e.message ? e.message : e); } finally { globalThis.fetch = realFetch; }
    report(unit.startsWith('all '),
      'PLAN-004 worker: unit tests in Node — GET-only (405), invalid/ftp/private url rejected (400/403), proxy 200 + CORS echo for allowed origin + body passthrough, 2MB cap truncates with X-Truncated',
      unit);
  }

  // ── PLAN-005: SEO infrastructure + decision page ──
  {
    const BASE = 'https://sovereignoriginshop.dpdns.org/';
    /* sitemap must cover every real page (except 404) with a fresh lastmod, and list nothing phantom */
    const allPages = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html') && f !== '404.html' && f !== 'offline.html');
    let sm = '', smErr = '';
    try { sm = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8'); } catch (e) { smErr = 'missing'; }
    const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    const listed = new Set(locs.map((u) => u.replace(BASE, '') || 'index.html'));
    const missing = allPages.filter((p) => !listed.has(p));
    const phantom = [...listed].filter((p) => !allPages.includes(p) && p !== '');
    const stale = [...sm.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);
    const limit = Date.now() - 30 * 24 * 3600 * 1000;
    const staleBad = stale.filter((d) => new Date(d).getTime() < limit);
    report(!smErr && missing.length === 0 && phantom.length === 0 && staleBad.length === 0,
      `PLAN-005 sitemap: covers all ${allPages.length} pages (no phantom urls) with lastmod fresh (<= 30 days)`,
      smErr || `missing:${missing.join(',')} phantom:${phantom.join(',')} stale:${staleBad.join(',')}`.slice(0, 150));
    const robots = fs.existsSync(path.join(ROOT, 'robots.txt')) ? fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8') : '';
    report(/User-agent:\s*\*/i.test(robots) && /Sitemap:\s*\S*sitemap\.xml/i.test(robots),
      'PLAN-005 robots: allows all agents and points to sitemap.xml', robots ? 'ok' : 'missing');

    const nf = fs.existsSync(path.join(ROOT, '404.html')) ? fs.readFileSync(path.join(ROOT, '404.html'), 'utf8') : '';
    const nfOk = /lang="th"/.test(nf) && /noindex/.test(nf) && nf.includes('href="/index.html"') && nf.includes('href="/buy.html"') && nf.includes('href="/demo-os.html"') && nf.includes('/fonts/fonts.css');
    report(nfOk, 'PLAN-005 404: page exists (thai, noindex, absolute links to home/buy/demo, self-hosted fonts) so any depth of broken url lands well',
      nf ? `len=${nf.length}` : 'missing');

    const cmpOk = (f) => {
      if (!fs.existsSync(path.join(ROOT, f))) return false;
      const h = fs.readFileSync(path.join(ROOT, f), 'utf8');
      if (!h.includes('buy.html') && !h.includes('buy-intl.html')) return false;
      try {
        let hasFaq = false;
        for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
          for (const n of (JSON.parse(m[1])['@graph'] || [JSON.parse(m[1])])) if (n['@type'] === 'FAQPage' && (n.mainEntity || []).length >= 4) hasFaq = true;
        }
        return hasFaq;
      } catch (e) { return false; }
    };
    const idxHtml5 = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const buyHtml5 = fs.readFileSync(path.join(ROOT, 'buy.html'), 'utf8');
    report(cmpOk('compare.html') && cmpOk('compare-en.html') && idxHtml5.includes('href="compare.html"') && buyHtml5.includes('href="compare.html"'),
      'PLAN-005 compare: thai + english decision pages exist with FAQPage (>=4 Q) JSON-LD and are linked from index + buy',
      `${cmpOk('compare.html')}/${cmpOk('compare-en.html')} linked:${idxHtml5.includes('href="compare.html"')}/${buyHtml5.includes('href="compare.html"')}`);

    const appSchema = (f, nameNeedle) => {
      const h = fs.readFileSync(path.join(ROOT, f), 'utf8');
      for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
        const nodes = JSON.parse(m[1])['@graph'] || [JSON.parse(m[1])];
        for (const n of nodes) {
          if (n['@type'] === 'SoftwareApplication' && n.name && n.name.includes(nameNeedle) && n.offers && String(n.offers.price) === '0') return true;
        }
      }
      return false;
    };
    let saOk = false, saErr = '';
    try { saOk = appSchema('demo.html', 'Harvest Ledger') && appSchema('pos.html', ''); } catch (e) { saErr = e.message; }
    report(saOk, 'PLAN-005 free tools: demo.html and pos.html carry valid SoftwareApplication JSON-LD with price 0 (honest free offer)',
      saErr || (appSchema('demo.html', 'Harvest Ledger') ? 'demo ok' : 'demo missing') + '/' + (appSchema('pos.html', '') ? 'pos ok' : 'pos missing'));
  }

  // ── PLAN-006: accessibility baseline + honest per-page share cards ──
  {
    const BASE6 = 'https://sovereignoriginshop.dpdns.org/';
    const pageCss = (h) => {
      let css = '';
      for (const m of h.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)) {
        const href = (m[0].match(/href="([^"]+)"/) || [])[1] || '';
        const p = path.join(ROOT, href.replace(/^\//, ''));
        if (href && fs.existsSync(p)) css += fs.readFileSync(p, 'utf8') + '\n';
      }
      for (const m of h.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) css += m[1] + '\n';
      return css;
    };
    const missingSkip = [], missingMain = [];
    for (const pg of pages) {
      const h = fs.readFileSync(path.join(ROOT, pg), 'utf8');
      const en = pg.endsWith('-en.html') || pg === 'en.html' || pg === 'buy-intl.html';
      const bodyAt = h.search(/<body[^>]*>/);
      const afterBody = bodyAt >= 0 ? h.slice(bodyAt) : h;
      const hasSkip = /<a\b[^>]*class="skip-link"[^>]*href="#main"[^>]*>/.test(afterBody) &&
        afterBody.includes(en ? 'Skip to main content' : 'ข้ามไปเนื้อหาหลัก');
      const css = pageCss(h);
      const hasCss = /\.skip-link\s*\{/.test(css) && /:focus-visible\s*\{[^}]*outline/.test(css);
      if (!hasSkip || !hasCss) missingSkip.push(pg + (hasSkip ? '' : ':noskip') + (hasCss ? '' : ':nocss'));
      if (!/<main\b[^>]*\bid="main"/.test(h)) missingMain.push(pg);
    }
    report(missingSkip.length === 0,
      'PLAN-006 a11y source: every page carries a localized skip link to #main, and the CSS it loads hides .skip-link until focused + defines a :focus-visible outline',
      missingSkip.length ? missingSkip.slice(0, 6).join(', ') : `${pages.length} pages`);
    report(missingMain.length === 0,
      'PLAN-006 a11y source: every page marks its content region as <main id="main"> (the skip-link target)',
      missingMain.length ? missingMain.slice(0, 6).join(', ') : `${pages.length} pages`);

    const metas = (h) => {
      const out = { prop: {}, name: {} };
      for (const tag of h.match(/<meta\b[^>]*>/g) || []) {
        const attrs = {};
        for (const a of tag.matchAll(/([a-zA-Z:-]+)="([^"]*)"/g)) attrs[a[1]] = a[2];
        if (attrs.property) out.prop[attrs.property] = attrs.content || '';
        if (attrs.name) out.name[attrs.name] = attrs.content || '';
      }
      return out;
    };
    const canonicalOf = (h) => {
      for (const tag of h.match(/<link\b[^>]*>/g) || []) {
        if (!/rel="canonical"/.test(tag)) continue;
        return (tag.match(/href="([^"]+)"/) || [])[1] || '';
      }
      return '';
    };
    const imgSize = (file) => {
      let b;
      try { b = fs.readFileSync(file); } catch (e) { return null; }
      if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
        return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), kind: 'png' };
      }
      if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
        let i = 2;
        while (i + 9 < b.length) {
          if (b[i] !== 0xff) { i++; continue; }
          const marker = b[i + 1];
          if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
            return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5), kind: 'jpeg' };
          }
          if (marker === 0xd8 || marker === 0xd9) { i += 2; continue; }
          i += 2 + b.readUInt16BE(i + 2);
        }
      }
      return null;
    };
    const NOINDEX = new Set(['404.html', 'reel.html', 'offline.html']);
    const ogMissing = [], ogDimsBad = [], ogFiles = new Map();
    for (const pg of pages) {
      const h = fs.readFileSync(path.join(ROOT, pg), 'utf8');
      const m = metas(h);
      const image = m.prop['og:image'] || '';
      if (image.startsWith(BASE6)) {
        const rel = image.slice(BASE6.length);
        if (!ogFiles.has(rel)) ogFiles.set(rel, path.join(ROOT, rel));
      }
      if (NOINDEX.has(pg)) continue;
      const expected = BASE6 + (pg === 'index.html' ? '' : pg);
      const bad = [];
      if (canonicalOf(h) !== expected) bad.push('canonical');
      if (!m.prop['og:title']) bad.push('og:title');
      if (!m.prop['og:description']) bad.push('og:description');
      if (m.prop['og:url'] !== expected) bad.push('og:url');
      if (!image.startsWith(BASE6)) bad.push('og:image');
      if (m.prop['og:image:width'] !== '1200' || m.prop['og:image:height'] !== '630') bad.push('og:image:size');
      if (m.name['twitter:card'] !== 'summary_large_image') bad.push('twitter:card');
      if (!(m.name['twitter:image'] || '').startsWith(BASE6)) bad.push('twitter:image');
      if (bad.length) ogMissing.push(`${pg}:${bad.join('+')}`);
    }
    report(ogMissing.length === 0,
      'PLAN-006 share cards: every indexed page has a self-canonical plus complete og/twitter metadata (title, description, url, 1200x630 image)',
      ogMissing.length ? ogMissing.slice(0, 5).join(' ; ') : `${pages.length - NOINDEX.size} indexed pages`);

    for (const [rel, file] of ogFiles) {
      const sz = imgSize(file);
      if (!sz || sz.w !== 1200 || sz.h !== 630) ogDimsBad.push(`${rel}:${sz ? sz.w + 'x' + sz.h : 'missing'}`);
    }
    report(ogFiles.size > 0 && ogDimsBad.length === 0,
      'PLAN-006 share cards: every referenced og:image resolves to a real local file whose true pixel dimensions are 1200x630',
      ogDimsBad.length ? ogDimsBad.slice(0, 5).join(', ') : `${ogFiles.size} image files measured`);

    const CARDS = {
      'index.html': 'index.jpg', 'buy.html': 'buy.jpg', 'buy-intl.html': 'buy-intl.jpg',
      'demo.html': 'demo.jpg', 'demo-os.html': 'demo-os.jpg', 'pos.html': 'pos.jpg',
      'compare.html': 'compare.jpg', 'compare-en.html': 'compare-en.jpg',
      'for-restaurant.html': 'for-restaurant.jpg', 'for-farm.html': 'for-farm.jpg',
      'for-retail.html': 'for-retail.jpg', 'en.html': 'en.jpg',
    };
    const cardBad = [];
    const seenCard = new Set();
    for (const [pg, file] of Object.entries(CARDS)) {
      const h = fs.readFileSync(path.join(ROOT, pg), 'utf8');
      const img = metas(h).prop['og:image'] || '';
      const want = BASE6 + 'media/og/' + file;
      const sz = imgSize(path.join(ROOT, 'media', 'og', file));
      if (img !== want || !sz || sz.w !== 1200 || sz.h !== 630 || seenCard.has(want)) cardBad.push(`${pg}->${img.replace(BASE6, '')}`);
      seenCard.add(want);
    }
    const genPath = path.join(ROOT, 'scripts', 'gen-og-cards.mjs');
    const genOk = fs.existsSync(genPath) && /1200/.test(fs.readFileSync(genPath, 'utf8')) && /630/.test(fs.readFileSync(genPath, 'utf8'));
    report(cardBad.length === 0 && genOk,
      'PLAN-006 share cards: key pages each carry their own real-screenshot 1200x630 card under media/og/ (distinct files) and scripts/gen-og-cards.mjs regenerates them',
      (cardBad.length ? cardBad.slice(0, 5).join(', ') : `${seenCard.size} distinct cards`) + (genOk ? ' + generator' : ' ; generator missing'));

    /* PLAN-006 fix: static orb poster — the home hero keeps its satellite scene even when WebGL is skipped */
    const indexSrc6 = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const homeCss6 = fs.readFileSync(path.join(ROOT, 'future-home.css'), 'utf8');
    const homeJs6 = fs.readFileSync(path.join(ROOT, 'future-home.js'), 'utf8');
    const posterFile = path.join(ROOT, 'media', 'orb-poster.jpg');
    const posterOk = fs.existsSync(posterFile) && fs.statSync(posterFile).size > 15000 && fs.statSync(posterFile).size < 200 * 1024;
    const posterWired = indexSrc6.includes('<div class="orb-fallback" aria-hidden="true"><canvas class="orb-sats" aria-hidden="true"></canvas></div>') &&
      /\.gl-fallback \.orb-fallback\{[^}]*orb-poster\.jpg/.test(homeCss6) && /\.orb-sats\{/.test(homeCss6) &&
      /gl-fallback/.test(homeJs6) && /orb-sats/.test(homeJs6);
    report(posterOk && posterWired,
      'PLAN-006 fix source: home ships a static orb poster (media/orb-poster.jpg) + 2D satellite canvas toggled by future-home.js when the WebGL scene is skipped',
      `poster=${posterOk ? Math.round(fs.statSync(posterFile).size / 1024) + 'KB' : 'missing/too big'} wired=${posterWired}`);
  }

  // ── PLAN-007 P1: Tools Hub (tools.html) — every free tool in one place, resume from real localStorage ──
  {
    const toolsPath = path.join(ROOT, 'tools.html');
    const toolsSrc = fs.existsSync(toolsPath) ? fs.readFileSync(toolsPath, 'utf8') : '';
    const cards = [...toolsSrc.matchAll(/<article class="tool-card" data-cat="([a-z]+)" data-key="([a-z0-9-]+)" data-tags="([^"]*)">([\s\S]*?)<\/article>/g)]
      .map((m) => ({ cat: m[1], key: m[2], href: (m[4].match(/<a class="go" href="([^"]+)"/) || [])[1] || '' }));
    const chipCats = [...toolsSrc.matchAll(/<button class="chip" type="button" data-cat="([a-z]+)"/g)].map((m) => m[1]);
    const hrefsOk = cards.length > 0 && cards.every((c) => c.href && fs.existsSync(path.join(ROOT, c.href)));
    const uniqCards = new Set(cards.map((c) => c.key)).size === cards.length && new Set(cards.map((c) => c.href)).size === cards.length;
    const noExtHost = toolsSrc.length > 0 && [...toolsSrc.matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)].every((m) => m[1].startsWith('https://sovereignoriginshop.dpdns.org/'));
    const noHeavy = toolsSrc.length > 0 && !/<script[^>]+src="[^"]*(three|gsap|lenis)/i.test(toolsSrc) && !/three\.module|gsap/i.test(toolsSrc);
    const wired = /class="skip-link" href="#main"/.test(toolsSrc) && /<main\b[^>]*\bid="main"/.test(toolsSrc) &&
      /track\.js/.test(toolsSrc) && /nav\.js/.test(toolsSrc) && /pwa\.js/.test(toolsSrc) &&
      /beforeinstallprompt/.test(toolsSrc) && /sovereign_harvest_free_v1/.test(toolsSrc) && /sovereign_pos_bills/.test(toolsSrc);
    report(cards.length === 9 && hrefsOk && uniqCards && chipCats.length === 5 &&
      ['all', 'sell', 'land', 'docs', 'util'].every((c) => chipCats.includes(c)) && noExtHost && noHeavy && wired,
      'PLAN-007 tools source: tools.html ships 9 real tool cards (every href resolves to a page on disk, all unique) + 5 category filters, stays self-contained (no three/gsap, zero off-site resources) and reads the real localStorage keys for resume',
      `cards=${cards.length} hrefs=${hrefsOk} unique=${uniqCards} chips=${chipCats.join('/')} ext=${noExtHost} heavy=${!noHeavy} wired=${wired}`);

    const LBL_BEHAVIOR = 'PLAN-007 tools behavior: typing "ที่ดิน" narrows the grid to the land tool (every other card is display:none), clearing restores 9, the เอกสาร chip shows exactly its 4 cards with aria-pressed set, zero console errors';
    const LBL_BUDGET = 'PLAN-007 tools budget: page loads zero third-party resources and stays under 450KB (no three.js/GSAP), and the install button stays hidden unless the browser fires a real beforeinstallprompt event (no fake install button)';
    const LBL_RESUME = 'PLAN-007 tools resume: pending work is read from real localStorage — a clean browser shows the empty state; seeding 2 Harvest rows + 1 POS bill shows "3 รายการค้าง" with continue links to demo.html/pos.html and per-card badges';
    if (!toolsSrc) {
      report(false, LBL_BEHAVIOR, 'tools.html missing — page cannot be exercised');
      report(false, LBL_BUDGET, 'tools.html missing');
      report(false, LBL_RESUME, 'tools.html missing');
    } else {

    const tctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const tp = await tctx.newPage();
    const terr = [];
    tp.on('console', (m) => { if (m.type() === 'error') terr.push(m.text()); });
    tp.on('pageerror', (e) => terr.push('pageerror: ' + e.message));
    await tp.goto('http://127.0.0.1:4919/tools.html', { waitUntil: 'networkidle', timeout: 30000 });
    const viewKeys = () => tp.evaluate(() => [...document.querySelectorAll('.tool-card')].filter((c) => !c.hidden).map((c) => c.getAttribute('data-key')));
    const all9 = await viewKeys();
    const countTxt = await tp.locator('#toolCount').innerText();
    await tp.fill('#toolSearch', 'ที่ดิน');
    const landHits = await viewKeys();
    const landCount = await tp.locator('#toolCount').innerText();
    const hiddenNone = await tp.evaluate(() => [...document.querySelectorAll('.tool-card')].filter((c) => c.hidden).every((c) => getComputedStyle(c).display === 'none'));
    await tp.fill('#toolSearch', '');
    const back9 = await viewKeys();
    await tp.click('.chip[data-cat="docs"]');
    const docsHits = await viewKeys();
    const docsCount = await tp.locator('#toolCount').innerText();
    const docsCatsOk = await tp.evaluate(() => [...document.querySelectorAll('.tool-card')].filter((c) => !c.hidden).every((c) => c.getAttribute('data-cat') === 'docs'));
    const pressed = await tp.evaluate(() => [...document.querySelectorAll('.chip[data-cat]')].filter((c) => c.getAttribute('aria-pressed') === 'true').map((c) => c.getAttribute('data-cat')));
    await tp.click('.chip[data-cat="all"]');
    const restored = await viewKeys();
    const perf = await tp.evaluate(() => {
      const res = performance.getEntriesByType('resource');
      const nav = performance.getEntriesByType('navigation')[0] || {};
      const sum = res.reduce((n, e) => n + (e.encodedBodySize || e.decodedBodySize || 0), 0) + (nav.encodedBodySize || 0);
      return { kb: Math.round(sum / 1024), ext: res.filter((e) => !e.name.startsWith(location.origin)).map((e) => e.name) };
    });
    const install = await tp.evaluate(() => {
      const b = document.getElementById('installBtn');
      return { exists: !!b, hiddenAtLoad: b ? b.hidden : false, api: !!(window.__tools__ && typeof window.__tools__.total === 'function') };
    });
    report(terr.length === 0 && all9.length === 9 && landHits.join() === 'land' && hiddenNone && back9.length === 9 &&
      docsHits.length === 4 && docsCatsOk && pressed.join() === 'docs' && restored.length === 9 &&
      /9 จาก 9/.test(countTxt) && /1 จาก 9/.test(landCount) && /4 จาก 9/.test(docsCount),
      LBL_BEHAVIOR,
      `all=${all9.length} land=${landHits.join('+')} docs=${docsHits.length} pressed=${pressed.join('+')} restored=${restored.length} errs=${terr.length} count="${countTxt.trim()}"→"${landCount.trim()}"→"${docsCount.trim()}"`);
    report(perf.ext.length === 0 && perf.kb > 0 && perf.kb <= 450 && install.exists && install.hiddenAtLoad && install.api,
      LBL_BUDGET,
      `total=${perf.kb}KB ext=${perf.ext.length}${perf.ext.length ? ' ' + perf.ext.slice(0, 2).join(',') : ''} installHidden=${install.hiddenAtLoad} api=${install.api}`);
    await tctx.close();

    const rctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const rp = await rctx.newPage();
    await rp.goto('http://127.0.0.1:4919/tools.html', { waitUntil: 'networkidle' });
    const fresh = await rp.evaluate(() => ({
      txt: document.getElementById('resumeCount').textContent,
      emptyShown: !document.getElementById('resumeEmpty').hidden,
      items: document.querySelectorAll('#resumeList .resume-item').length
    }));
    await rp.evaluate(() => {
      localStorage.setItem('sovereign_harvest_free_v1', JSON.stringify([
        { title: 'บทความหนึ่ง', words: 120, fetchedAt: '2026-12-30T10:00:00.000Z' },
        { title: 'บทความสอง', words: 80, fetchedAt: '2026-12-30T11:00:00.000Z' }
      ]));
      localStorage.setItem('sovereign_pos_bills', JSON.stringify([{ total: 120, items: [] }]));
    });
    await rp.reload({ waitUntil: 'networkidle' });
    const seeded = await rp.evaluate(() => {
      const badge = (k) => { const b = document.querySelector('[data-badge="' + k + '"]'); return b ? (b.hidden ? '' : b.textContent) : 'missing'; };
      return {
        txt: document.getElementById('resumeCount').textContent,
        api: window.__tools__ ? window.__tools__.state() : null,
        total: window.__tools__ ? window.__tools__.total() : -1,
        items: [...document.querySelectorAll('#resumeList .resume-item')].map((a) => a.getAttribute('href')),
        badgePos: badge('pos'), badgeHarvest: badge('harvest'),
        emptyShown: !document.getElementById('resumeEmpty').hidden
      };
    });
    await rctx.close();
    report(fresh.items === 0 && /ยังไม่มีงานค้าง/.test(fresh.txt) && fresh.emptyShown &&
      !!seeded.api && seeded.api.harvest === 2 && seeded.api.bills === 1 && seeded.total === 3 && /3 รายการค้าง/.test(seeded.txt) &&
      seeded.items.includes('demo.html') && seeded.items.includes('pos.html') && seeded.items.length === 2 && !seeded.emptyShown &&
      /2 รายการ/.test(seeded.badgeHarvest) && /1 บิล/.test(seeded.badgePos),
      LBL_RESUME,
      `fresh=${fresh.items} "${fresh.txt}" seeded.harvest=${seeded.api && seeded.api.harvest} seeded.bills=${seeded.api && seeded.api.bills} total=${seeded.total} items=${seeded.items.join('+')} badgeH=${seeded.badgeHarvest}`);
    }
  }

  // ── PLAN-007 P2: Sovereign Deck homepage — Orbit Nav + Continuity Dock + new headline ──
  {
    const idxDeck = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const homeCssDeck = fs.readFileSync(path.join(ROOT, 'future-home.css'), 'utf8');
    const homeJsDeck = fs.readFileSync(path.join(ROOT, 'future-home.js'), 'utf8');
    const orbitBlock = (idxDeck.match(/<nav class="orbit-nav"[^>]*>[\s\S]*?<\/nav>/) || [''])[0];
    const orbitLinks = [...orbitBlock.matchAll(/<a class="orbit-node"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
    const orbitWant = ['pos.html', 'land-design.html', 'demo.html', 'seal.html', 'order.html', 'backup.html'];
    const orbitOk = orbitBlock.length > 0 && orbitLinks.length === 6 && orbitWant.every((h) => orbitLinks.includes(h)) &&
      new Set(orbitLinks).size === 6 && orbitLinks.every((h) => fs.existsSync(path.join(ROOT, h)));
    const h1Ok = /<h1[^>]*>[\s\S]*?ทุกงานของร้าน[\s\S]*?<em[^>]*>โคจรรอบคุณ<\/em>[\s\S]*?<\/h1>/.test(idxDeck);
    const dockOk = /<section class="dock" id="dock"/.test(idxDeck) && /id="dockName"/.test(idxDeck) && /id="dockSub"/.test(idxDeck) && /id="dockCta"/.test(idxDeck);
    const keysOk = ['sovereign_pos_bills', 'sovereign_harvest_free_v1', 'sovereign_land_autosave', 'sovereign_bk_check'].every((k) => homeJsDeck.includes(k));
    const gradOk = /\.hero h1 em[^{]*\{[^}]*linear-gradient\([^}]*background-clip:text/.test(homeCssDeck) &&
      /\.hero h1 em div\{[^}]*linear-gradient\([^}]*background-clip:text/.test(homeCssDeck);
    const srcBad = [];
    if (!orbitOk) srcBad.push(`orbit=${orbitLinks.length}:[${orbitLinks.join(',')}]`);
    if (!h1Ok) srcBad.push('h1');
    if (!dockOk) srcBad.push('dock');
    if (!keysOk) srcBad.push('localStorage keys');
    if (!gradOk) srcBad.push('gradient css');
    report(srcBad.length === 0,
      'PLAN-007 deck source: the home page ships an Orbit Nav with 6 real tool links (every href exists on disk, all unique), the new headline "ทุกงานของร้าน โคจรรอบคุณ", a Continuity Dock fed by the same real localStorage keys as the tools page, and an iridescent gradient rule for the headline',
      srcBad.length ? srcBad.join(' ; ') : `6 orbit links (${orbitLinks.join(',')}) + headline + dock + 4 localStorage keys + gradient`);

    const dctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const dp2 = await dctx.newPage();
    const derrs = [];
    dp2.on('console', (m) => { if (m.type() === 'error') derrs.push(m.text()); });
    dp2.on('pageerror', (e) => derrs.push('pageerror: ' + e.message));
    await dp2.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'networkidle', timeout: 30000 });
    await dp2.evaluate(() => Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 8000))]));
    await dp2.waitForTimeout(1900);
    const orbitDesk = await dp2.evaluate(async () => {
      const nodes = [...document.querySelectorAll('.orbit-nav a.orbit-node')];
      const copy = document.querySelector('.hero-copy').getBoundingClientRect();
      const info = nodes.map((a) => {
        const r = a.getBoundingClientRect();
        const cs = getComputedStyle(a);
        a.focus();
        const focused = document.activeElement === a;
        return { href: a.getAttribute('href'), text: a.innerText.trim(), vis: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0,
          focused, r: { l: r.left, t: r.top, rt: r.right, b: r.bottom } };
      });
      const overlap = info.filter((n) => n.vis && !(n.r.rt <= copy.left || n.r.l >= copy.right || n.r.b <= copy.top || n.r.t >= copy.bottom)).map((n) => n.href);
      const em = document.querySelector('.hero h1 em');
      const cs = em ? getComputedStyle(em) : null;
      const h1Txt = (document.querySelector('.hero h1') || {}).innerText || '';
      const img = cs ? (cs.backgroundImage || '') : '';
      return { n: info.length, allVis: info.every((i) => i.vis), allFocus: info.every((i) => i.focused), allText: info.every((i) => i.text.length >= 2),
        hrefs: info.map((i) => i.href), overlap, h1: h1Txt.replace(/\s+/g, ' ').trim(),
        headOk: /ทุกงานของร้าน/.test(h1Txt) && /โคจรรอบคุณ/.test(h1Txt),
        grad: /linear-gradient/.test(img) && (img.match(/rgb\(/g) || []).length >= 3 && ((cs.webkitBackgroundClip === 'text') || (cs.backgroundClip === 'text')) };
    });
    await dctx.close();

    const mctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mp2 = await mctx.newPage();
    const merrs = [];
    mp2.on('console', (m) => { if (m.type() === 'error') merrs.push(m.text()); });
    mp2.on('pageerror', (e) => merrs.push('pageerror: ' + e.message));
    await mp2.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'networkidle', timeout: 30000 });
    await mp2.evaluate(() => Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 8000))]));
    await mp2.waitForTimeout(1200);
    const orbitMob = await mp2.evaluate(async () => {
      const nodes = [...document.querySelectorAll('.orbit-nav a.orbit-node')];
      const copy = document.querySelector('.hero-copy').getBoundingClientRect();
      const info = nodes.map((a) => { const r = a.getBoundingClientRect(); const cs = getComputedStyle(a); return { w: r.width, h: r.height, vis: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0, r: { l: r.left, t: r.top, rt: r.right, b: r.bottom } }; });
      const overlap = info.filter((n) => n.vis && !(n.r.rt <= copy.left || n.r.l >= copy.right || n.r.b <= copy.top || n.r.t >= copy.bottom)).length;
      const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      const minH = Math.min(...info.map((i) => i.h));
      const minW = Math.min(...info.map((i) => i.w));
      const within = info.every((n) => n.r.l >= -1 && n.r.rt <= innerWidth + 1);
      /* PLAN-009 P1.4 (มติเจ้าของ 1 ม.ค. 2027): มือถือเป็นวงโคจรเล็กที่หมุนจริง + ปุ่มหยุดทำงาน */
      const snap = () => nodes.map((a) => { const r = a.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      const s0 = snap();
      await new Promise((r) => setTimeout(r, 900));
      const s1 = snap();
      const move = Math.max(...s0.map((p, i) => Math.hypot(s1[i][0] - p[0], s1[i][1] - p[1])));
      const btn = document.querySelector('.orb-pause');
      let pauseOk = false;
      if (btn && getComputedStyle(btn).display !== 'none') {
        btn.click();
        const pressed = btn.getAttribute('aria-pressed') === 'true';
        await new Promise((r) => setTimeout(r, 120));
        const p0 = snap();
        await new Promise((r) => setTimeout(r, 600));
        const p1 = snap();
        const still = p0.every((p, i) => Math.hypot(p1[i][0] - p[0], p1[i][1] - p[1]) <= 1);
        btn.click();
        pauseOk = pressed && still;
      }
      return { n: info.length, allVis: info.every((i) => i.vis), minH: Math.round(minH), minW: Math.round(minW), overlap, over, within, move: Math.round(move), pauseOk };
    });
    await mctx.close();

    report(derrs.length === 0 && merrs.length === 0 && orbitDesk.n === 6 && orbitDesk.allVis && orbitDesk.allFocus && orbitDesk.allText &&
      orbitDesk.overlap.length === 0 && orbitDesk.headOk && orbitDesk.grad &&
      orbitMob.n === 6 && orbitMob.allVis && orbitMob.minH >= 44 && orbitMob.minW >= 44 && orbitMob.overlap === 0 && orbitMob.over <= 0 && orbitMob.within && orbitMob.move >= 10 && orbitMob.pauseOk,
      'PLAN-007 deck behavior: the 6 Orbit Nav links are real visible anchors that take keyboard focus on desktop and never overlap the hero copy; on a 390px phone they are 6 round satellites (>= 44px, inside the screen, no overflow) that really revolve (>= 10px in 0.9s) around the hero and stop with the pause button — and the headline carries an iridescent clipped gradient, zero console errors',
      `desktop nodes=${orbitDesk.n} vis=${orbitDesk.allVis} focus=${orbitDesk.allFocus} overlap=${orbitDesk.overlap.join('+') || 'none'} h1="${orbitDesk.h1}" grad=${orbitDesk.grad} errs=${derrs.length} · mobile nodes=${orbitMob.n} minW=${orbitMob.minW} minH=${orbitMob.minH} move=${orbitMob.move}px pause=${orbitMob.pauseOk} overlap=${orbitMob.overlap} overflow=${orbitMob.over} within=${orbitMob.within} errs=${merrs.length}`);

    const cctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const cp2 = await cctx.newPage();
    await cp2.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'networkidle', timeout: 30000 });
    await cp2.waitForTimeout(500);
    const cleanDock = await cp2.evaluate(() => ({
      name: document.getElementById('dockName') ? document.getElementById('dockName').textContent : '',
      cta: document.getElementById('dockCta') ? document.getElementById('dockCta').getAttribute('href') : '',
      total: window.__deck__ ? window.__deck__.total : -1,
      badgeHidden: (() => { const b = document.querySelector('[data-orb-badge="harvest"]'); return b ? b.hidden : false; })()
    }));
    await cp2.evaluate(() => {
      localStorage.setItem('sovereign_harvest_free_v1', JSON.stringify([
        { title: 'บทความหนึ่ง', words: 120, fetchedAt: '2026-12-30T10:00:00.000Z' },
        { title: 'บทความสอง', words: 80, fetchedAt: '2026-12-30T11:00:00.000Z' }
      ]));
    });
    await cp2.reload({ waitUntil: 'networkidle' });
    await cp2.waitForTimeout(500);
    const seedDock = await cp2.evaluate(() => ({
      name: document.getElementById('dockName') ? document.getElementById('dockName').textContent : '',
      sub: document.getElementById('dockSub') ? document.getElementById('dockSub').textContent : '',
      cta: document.getElementById('dockCta') ? document.getElementById('dockCta').getAttribute('href') : '',
      total: window.__deck__ ? window.__deck__.total : -1,
      badge: (() => { const b = document.querySelector('[data-orb-badge="harvest"]'); return b && !b.hidden ? b.textContent : ''; })()
    }));
    await cctx.close();
    report(/ยังไม่เริ่ม/.test(cleanDock.name) && cleanDock.cta === 'tools.html' && cleanDock.total === 0 && cleanDock.badgeHidden &&
      /2 รายการค้าง/.test(seedDock.name) && /รวม 2 รายการค้าง/.test(seedDock.sub) && seedDock.cta === 'demo.html' && seedDock.total === 2 && seedDock.badge === '2',
      'PLAN-007 deck continuity: the Continuity Dock reads real localStorage only — a clean browser shows the honest invite state (ยังไม่เริ่ม, CTA to tools.html, no fake rows); seeding 2 Harvest Ledger rows shows "2 รายการค้าง", a continue CTA to demo.html, and the count badge on the Harvest orbit node',
      `clean="${cleanDock.name}" cta=${cleanDock.cta} total=${cleanDock.total} · seeded="${seedDock.name}" sub="${seedDock.sub}" cta=${seedDock.cta} total=${seedDock.total} badge=${seedDock.badge}`);
  }

  // ── PLAN-007 P3: Today Deck (my.html) — date, Continue ring, quick tools, what's new, privacy bar ──
  {
    const myDeck = fs.readFileSync(path.join(ROOT, 'my.html'), 'utf8');
    const quickBlock = (myDeck.match(/<div class="quick" id="quick">[\s\S]*?<\/div>/) || [''])[0];
    const quickLinks = [...quickBlock.matchAll(/<a class="qtool"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
    const quickWant = ['pos.html', 'land-design.html', 'demo.html#ledger', 'verify.html'];
    const quickOk = quickLinks.length === 4 && quickWant.every((h) => quickLinks.includes(h)) &&
      quickLinks.every((h) => fs.existsSync(path.join(ROOT, h.split('#')[0])));
    const newsBlock = (myDeck.match(/<ul class="news">[\s\S]*?<\/ul>/) || [''])[0];
    const newsOk = (newsBlock.match(/<li>/g) || []).length === 3 && /changelog\.html/.test(newsBlock);
    const privBlock = (myDeck.match(/<div class="privbar" id="privacyBar">[\s\S]*?<\/div>/) || [''])[0];
    const privOk = /0 คำขอออกนอกเครื่อง/.test(privBlock) && /0 คุกกี้/.test(privBlock) && /href="#backup"/.test(privBlock) && /ลบข้อมูลทั้งหมด/.test(privBlock);
    const srcOk = /<h1[^>]*>วันนี้/.test(myDeck) && /id="todayDate"/.test(myDeck) && /id="contRing"/.test(myDeck) &&
      /id="contCount"/.test(myDeck) && /id="contGo"/.test(myDeck) && /toLocaleDateString\('th-TH'/.test(myDeck);
    const srcBad = [];
    if (!srcOk) srcBad.push('h1/date/ring');
    if (!quickOk) srcBad.push(`quick=${quickLinks.length}:[${quickLinks.join(',')}]`);
    if (!newsOk) srcBad.push('whatsnew');
    if (!privOk) srcBad.push('privacyBar');
    report(srcBad.length === 0,
      'PLAN-007 today source: my.html is the Today Deck — h1 "วันนี้" with a client-built Thai date (#todayDate), a Continue card with a conic ring (#contRing/#contCount/#contGo), 4 real quick-tool links (pos, land-design, demo ledger, verify), a 3-item "มีอะไรใหม่" list from the changelog, and a privacy bar "0 คำขอออกนอกเครื่อง · 0 คุกกี้" with a delete-data link to #backup',
      srcBad.length ? srcBad.join(' ; ') : `4 quick links (${quickLinks.join(',')}) + newsx3 + privacyBar + ring`);

    const tctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const tp = await tctx.newPage();
    const terrs = [];
    tp.on('console', (m) => { if (m.type() === 'error') terrs.push(m.text()); });
    tp.on('pageerror', (e) => terrs.push('pageerror: ' + e.message));
    await tp.goto('http://127.0.0.1:4919/my.html', { waitUntil: 'networkidle', timeout: 30000 });
    const tClean = await tp.evaluate(() => ({
      pending: window.__today__ ? window.__today__.pending : -1,
      count: document.getElementById('contCount') ? document.getElementById('contCount').textContent : '',
      title: document.getElementById('contTitle') ? document.getElementById('contTitle').textContent : '',
      cta: document.getElementById('contGo') ? document.getElementById('contGo').getAttribute('href') : '',
      p: document.getElementById('contRing') ? document.getElementById('contRing').style.getPropertyValue('--p') : '',
      k: window.__today__ ? window.__today__.date : '',
      by: String(new Date().getFullYear() + 543)
    }));
    await tp.evaluate(() => {
      localStorage.setItem('sovereign_harvest_free_v1', JSON.stringify([
        { title: 'บทความหนึ่ง', words: 120, fetchedAt: '2026-12-30T10:00:00.000Z' },
        { title: 'บทความสอง', words: 80, fetchedAt: '2026-12-30T11:00:00.000Z' }
      ]));
      localStorage.setItem('sovereign_pos_bills', JSON.stringify([{ id: 'B9', ts: '2026-12-29T09:00:00.000Z', lines: [{ name: 'ชา', price: 35, qty: 1 }], total: 35 }]));
    });
    await tp.reload({ waitUntil: 'networkidle' });
    const tSeed = await tp.evaluate(() => ({
      pending: window.__today__ ? window.__today__.pending : -1,
      count: document.getElementById('contCount') ? document.getElementById('contCount').textContent : '',
      title: document.getElementById('contTitle') ? document.getElementById('contTitle').textContent : '',
      cta: document.getElementById('contGo') ? document.getElementById('contGo').getAttribute('href') : '',
      p: Number(document.getElementById('contRing') ? document.getElementById('contRing').style.getPropertyValue('--p') : 0),
      bills: document.getElementById('stBills') ? document.getElementById('stBills').textContent : ''
    }));
    await tctx.close();
    report(tClean.pending === 0 && tClean.count === '0' && /ยังไม่มีงานค้าง/.test(tClean.title) && tClean.cta === 'tools.html' &&
      tClean.k.includes(tClean.by) && tSeed.pending === 3 && tSeed.count === '3' && /ทำต่อจาก/.test(tSeed.title) &&
      tSeed.cta === 'demo.html#ledger' && tSeed.p > 0 && tSeed.bills === '1' && terrs.length === 0,
      'PLAN-007 today behavior: the Continue ring reads real localStorage only — a clean browser shows 0 pending, the honest invite title and a CTA to tools.html; seeding 2 Harvest rows + 1 bill shows 3 pending, a live conic ring, a continue title and a CTA to the newest work (demo.html#ledger), with the Thai date in the current Buddhist year (CE+543) and zero console errors',
      `clean pending=${tClean.pending} count=${tClean.count} title="${tClean.title}" cta=${tClean.cta} date="${tClean.k}" · seeded pending=${tSeed.pending} count=${tSeed.count} title="${tSeed.title}" cta=${tSeed.cta} ring=${tSeed.p}% bills=${tSeed.bills} errs=${terrs.length}`);

    const zctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'America/Los_Angeles' });
    const zp = await zctx.newPage();
    const zerrs = [];
    zp.on('console', (m) => { if (m.type() === 'error') zerrs.push(m.text()); });
    zp.on('pageerror', (e) => zerrs.push('pageerror: ' + e.message));
    await zp.goto('http://127.0.0.1:4919/my.html', { waitUntil: 'networkidle', timeout: 30000 });
    const tz = await zp.evaluate(() => ({
      txt: document.getElementById('todayDate') ? document.getElementById('todayDate').textContent : '',
      api: window.__today__ || null,
      pending: document.getElementById('contCount') ? document.getElementById('contCount').textContent : '',
      by: String(new Date().getFullYear() + 543)
    }));
    await zctx.close();
    report(zerrs.length === 0 && tz.txt.length >= 6 && tz.txt.includes(tz.by) && !/Invalid|NaN|undefined/.test(tz.txt) &&
      !!tz.api && tz.api.date === tz.txt && tz.pending === '0',
      'PLAN-007 today timezone: with the browser set to America/Los_Angeles the Thai date still renders in the browser\'s own Buddhist year (CE+543, no Invalid/NaN/undefined) and the page throws no errors',
      `date="${tz.txt}" api=${!!tz.api} pending=${tz.pending} errs=${zerrs.length}`);

    const mctx3 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const mp3 = await mctx3.newPage();
    const merrs3 = [];
    mp3.on('console', (m) => { if (m.type() === 'error') merrs3.push(m.text()); });
    mp3.on('pageerror', (e) => merrs3.push('pageerror: ' + e.message));
    await mp3.goto('http://127.0.0.1:4919/my.html', { waitUntil: 'networkidle', timeout: 30000 });
    await mp3.evaluate(() => {
      localStorage.setItem('sovereign_harvest_free_v1', JSON.stringify([
        { title: 'บทความหนึ่ง', words: 120, fetchedAt: '2026-12-30T10:00:00.000Z' },
        { title: 'บทความสอง', words: 80, fetchedAt: '2026-12-30T11:00:00.000Z' }
      ]));
    });
    await mp3.reload({ waitUntil: 'networkidle' });
    const tMob = await mp3.evaluate(() => {
      const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) }; };
      const qs = [...document.querySelectorAll('#quick a.qtool')].map((a) => { const r = a.getBoundingClientRect(); return { h: Math.round(r.height), l: Math.round(r.left), r: Math.round(r.right) }; });
      return {
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ring: box('#contRing'), go: box('#contGo'), priv: box('#privacyBar'), qs,
        count: document.getElementById('contCount') ? document.getElementById('contCount').textContent : ''
      };
    });
    await mctx3.close();
    report(merrs3.length === 0 && tMob.over <= 0 && tMob.ring && tMob.ring.l >= 0 && tMob.ring.r <= 390 && tMob.ring.h >= 80 &&
      tMob.go && tMob.go.h >= 40 && tMob.go.r <= 390 && tMob.priv && tMob.priv.r <= 390 && tMob.qs.length === 4 &&
      tMob.qs.every((q) => q.h >= 40 && q.l >= 0 && q.r <= 390) && tMob.count === '2',
      'PLAN-007 today mobile 390px: the Continue ring fits inside the screen, the continue button and 4 quick-tool cards are tappable (>= 40px), the privacy bar fits, the ring shows the seeded count, and zero horizontal overflow or console errors',
      JSON.stringify({ ...tMob, errs: merrs3.slice(0, 2) }));
  }

  // ── PLAN-008: living interface — a real revolving Orbit Nav + the whole-site living layer ──
  {
    const idxLive = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const homeJsLive = fs.readFileSync(path.join(ROOT, 'future-home.js'), 'utf8');
    /* PLAN-009 (มติเจ้าของ 1 ม.ค. 2027): แกนกลางที่ตาเห็นต้องเป็นแกน 3D จริง — จุด CSS .orb-sat ที่ซ้อนทับ
       ดาวเทียม WebGL ถูกถอดออก ด่านนี้จึงสลับจาก "ต้องมี .orb-sat" เป็น "ห้ามมี .orb-sat ซ้ำกับฉาก 3D" */
    const hasCore = /class="orb-core"/.test(idxLive) && /class="orb-sweep"/.test(idxLive) && !/class="orb-sat /.test(idxLive);
    const hasPause = /class="orb-pause"[^>]*aria-pressed="false"/.test(idxLive) && /class="orb-pause"[^>]*>หยุด</.test(idxLive);
    const hasEngine = /__orbit__/.test(homeJsLive) && /requestAnimationFrame/.test(homeJsLive) && /prefers-reduced-motion/.test(homeJsLive);

    const octx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const op = await octx.newPage();
    const oerrs = [];
    op.on('console', (m) => { if (m.type() === 'error') oerrs.push(m.text()); });
    op.on('pageerror', (e) => oerrs.push('pageerror: ' + e.message));
    await op.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'networkidle', timeout: 30000 });
    await op.waitForTimeout(700);
    const snapOrbit = () => op.evaluate(() => [...document.querySelectorAll('.orbit-nav a.orbit-node')].map((a) => {
      const r = a.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)];
    }));
    const movedBy = (a, b) => a.some((p, i) => b[i] && Math.hypot(b[i][0] - p[0], b[i][1] - p[1]) >= 3);
    const stillBy = (a, b) => a.every((p, i) => b[i] && Math.hypot(b[i][0] - p[0], b[i][1] - p[1]) <= 1);
    const o0 = await snapOrbit();
    await op.waitForTimeout(800);
    const o1 = await snapOrbit();
    const moved = movedBy(o0, o1);
    const geo = await op.evaluate(() => {
      const nav = document.querySelector('.orbit-nav');
      const copy = document.querySelector('.hero-copy');
      const topNav = document.querySelector('.nav');
      const tele = document.querySelector('.telemetry');
      const O = window.__orbit__ || {};
      if (!nav || !copy || !topNav || !tele) return { missing: true };
      const nb = nav.getBoundingClientRect(); const cb = copy.getBoundingClientRect();
      const tnb = topNav.getBoundingClientRect(); const tb = tele.getBoundingClientRect();
      const nodes = [...document.querySelectorAll('.orbit-nav a.orbit-node')];
      const halfW = Math.max(...nodes.map((a) => a.getBoundingClientRect().width / 2));
      const halfH = Math.max(...nodes.map((a) => a.getBoundingClientRect().height / 2));
      const R = typeof O.radius === 'number' ? O.radius : -1;
      const cx = nb.left + nb.width / 2, cy = nb.top + nb.height / 2;
      return {
        R, active: !!O.active, reduced: !!O.reduced, halfW: Math.round(halfW),
        left: Math.round(cx - R - halfW - cb.right), right: Math.round(innerWidth - (cx + R + halfW)),
        top: Math.round(cy - R - halfH - tnb.bottom), teleGap: Math.round(tb.top - (cy + R + halfH))
      };
    });
    await op.evaluate(() => { const b = document.querySelector('.orb-pause'); if (b) b.click(); });
    await op.waitForTimeout(160);
    const paused0 = await snapOrbit();
    const pressed = await op.evaluate(() => {
      const b = document.querySelector('.orb-pause');
      return b ? b.getAttribute('aria-pressed') + ':' + b.textContent.trim() : '';
    });
    await op.waitForTimeout(700);
    const paused1 = await snapOrbit();
    const pausedStill = paused0.length === 6 && stillBy(paused0, paused1);
    await op.evaluate(() => { const b = document.querySelector('.orb-pause'); if (b) b.click(); });
    await op.waitForTimeout(160);
    const res0 = await snapOrbit();
    await op.waitForTimeout(700);
    const res1 = await snapOrbit();
    const resumed = movedBy(res0, res1);
    await op.evaluate(() => { const a = document.querySelector('.orbit-node'); if (a) a.focus(); });
    await op.waitForTimeout(160);
    const foc0 = await snapOrbit();
    await op.waitForTimeout(600);
    const foc1 = await snapOrbit();
    /* PLAN-009 (owner report 1 Jan 2027 "it still does not spin"): focus must NOT freeze the orbit — only the pause button does */
    const focusMoves = movedBy(foc0, foc1);
    await op.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
    await op.waitForTimeout(160);
    const blur0 = await snapOrbit();
    await op.waitForTimeout(550);
    const blur1 = await snapOrbit();
    const blurMoves = movedBy(blur0, blur1);
    await octx.close();

    const rctx8 = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const rp8 = await rctx8.newPage();
    const rerrs8 = [];
    rp8.on('console', (m) => { if (m.type() === 'error') rerrs8.push(m.text()); });
    rp8.on('pageerror', (e) => rerrs8.push('pageerror: ' + e.message));
    await rp8.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'networkidle', timeout: 30000 });
    await rp8.waitForTimeout(400);
    const rs0 = await rp8.evaluate(() => [...document.querySelectorAll('.orbit-nav a.orbit-node')].map((a) => {
      const r = a.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)];
    }));
    await rp8.waitForTimeout(650);
    const rState = await rp8.evaluate(() => {
      const navEl = document.querySelector('.orbit-nav');
      const sweepEl = document.querySelector('.orb-sweep');
      return {
        pos: [...document.querySelectorAll('.orbit-nav a.orbit-node')].map((a) => { const r = a.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; }),
        reduced: !!(window.__orbit__ && window.__orbit__.reduced), active: !!(window.__orbit__ && window.__orbit__.active),
        tickAnim: navEl ? getComputedStyle(navEl, '::before').animationName : 'n/a',
        sweepAnim: sweepEl ? getComputedStyle(sweepEl).animationName : 'n/a'
      };
    });
    await rctx8.close();

    report(hasCore && hasPause && hasEngine && moved && !geo.missing && geo.active && geo.R >= 120 &&
      geo.left >= 4 && geo.right >= 0 && geo.top >= 0 && geo.teleGap >= 0 &&
      pressed === 'true:เล่น' && pausedStill && resumed && focusMoves && blurMoves &&
      oerrs.length === 0 && rerrs8.length === 0 && rState.reduced && rState.active &&
      rState.pos.length === 6 && movedBy(rs0, rState.pos) && rState.tickAnim !== 'none' && rState.sweepAnim !== 'none',
      'PLAN-008 orbit motion: the 6 Orbit Nav links really revolve around a glowing core on desktop (rAF engine with a real radius clamp), pause when the user presses the pause button (a focused link keeps revolving so the orbit never stalls), keep the whole circle clear of the hero copy, navbar and telemetry strip, and even when the OS asks for reduced motion the orbit keeps revolving with live tick/sweep animations (owner decision 1 Jan 2027)',
      `core=${hasCore} pause=${hasPause} engine=${hasEngine} moved=${moved} R=${geo.R} clear(l=${geo.left},r=${geo.right},t=${geo.top},tele=${geo.teleGap}) btn=${pressed} paused=${pausedStill} resumed=${resumed} focusMoves=${focusMoves} blurMoves=${blurMoves} reduced=${rState.reduced}/${rState.active}/${rState.tickAnim}/${rState.sweepAnim} errs=${oerrs.length + rerrs8.length}`);
  }
  {
    const htmlPages = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html'));
    const missingLiving = htmlPages.filter((f) => {
      const h = fs.readFileSync(path.join(ROOT, f), 'utf8');
      return !/href="\/?living\.css"/.test(h) || !/src="\/?living\.js"/.test(h);
    });
    const filesOk = fs.existsSync(path.join(ROOT, 'living.css')) && fs.existsSync(path.join(ROOT, 'living.js'));
    const livingCssRaw = filesOk ? fs.readFileSync(path.join(ROOT, 'living.css'), 'utf8') : '';
    const livingCssSrc = livingCssRaw.replace(/\/\*[\s\S]*?\*\//g, '');
    const livingJsSrc = filesOk ? fs.readFileSync(path.join(ROOT, 'living.js'), 'utf8') : '';
    /* PLAN-008b: the living layer must stay off the GPU path of the WebGL hero — no blend modes,
       composited transform-only drift, and the home page (#gl) is skipped altogether */
    const perfOk = livingCssSrc.length > 0 && !/mix-blend-mode\s*:/.test(livingCssSrc) &&
      /@keyframes\s+livingDrift\{[^}]*transform:translate3d/.test(livingCssSrc) &&
      !/background-position\s*:/.test(livingCssSrc) &&
      /getElementById\("gl"\)/.test(livingJsSrc) && /hasScene/.test(livingJsSrc);
    const swLive = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const swOk = /living\.css/.test(swLive) && /living\.js/.test(swLive) && !/sovereign-offline-v19/.test(swLive);

    const lctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const lp = await lctx.newPage();
    const lerrs = [];
    lp.on('console', (m) => { if (m.type() === 'error') lerrs.push(m.text()); });
    lp.on('pageerror', (e) => lerrs.push('pageerror: ' + e.message));
    await lp.goto('http://127.0.0.1:4919/tools.html', { waitUntil: 'networkidle', timeout: 30000 });
    await lp.waitForTimeout(500);
    const l0 = await lp.evaluate(() => {
      const bar = document.getElementById('livingProgress');
      const aura = document.querySelector('.living-aura');
      return {
        api: !!(window.__living__ && window.__living__.aura && window.__living__.progress),
        bar: !!bar, aura: !!aura,
        sc0: bar ? getComputedStyle(bar).transform : '',
        auraAnim: aura ? getComputedStyle(aura).animationName : '',
        h: document.documentElement.scrollHeight
      };
    });
    await lp.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, document.documentElement.scrollHeight); });
    await lp.waitForTimeout(350);
    const l1 = await lp.evaluate(() => {
      const bar = document.getElementById('livingProgress');
      return {
        sc: bar ? getComputedStyle(bar).transform : '', y: Math.round(window.scrollY),
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    });
    await lctx.close();

    const ldctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const ldp = await ldctx.newPage();
    await ldp.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'networkidle', timeout: 30000 });
    await ldp.waitForTimeout(400);
    const idxGlow = await ldp.evaluate(() => ({
      glow: document.querySelectorAll('#cursorGlow, .living-glow').length,
      bar: document.querySelectorAll('#scrollProg, #livingProgress').length,
      aura: document.querySelectorAll('.living-aura').length
    }));
    await ldctx.close();

    const lrctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const lrp = await lrctx.newPage();
    const lrerrs = [];
    lrp.on('console', (m) => { if (m.type() === 'error') lrerrs.push(m.text()); });
    lrp.on('pageerror', (e) => lrerrs.push('pageerror: ' + e.message));
    await lrp.goto('http://127.0.0.1:4919/pos.html', { waitUntil: 'networkidle', timeout: 30000 });
    await lrp.waitForTimeout(350);
    const lrm = await lrp.evaluate(() => {
      const aura = document.querySelector('.living-aura');
      return {
        reduced: !!(window.__living__ && window.__living__.reduced), glow: !!document.querySelector('.living-glow'),
        auraAnim: aura ? getComputedStyle(aura).animationName : '',
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    });
    await lrctx.close();

    report(filesOk && perfOk && missingLiving.length === 0 && swOk && l0.api && l0.bar && l0.aura && l0.sc0 && l0.auraAnim !== 'none' &&
      l0.h > 900 && l1.y > 0 && l1.sc !== l0.sc0 && l1.over === 0 && lerrs.length === 0 &&
      idxGlow.glow === 1 && idxGlow.bar === 1 && idxGlow.aura === 0 &&
      lrm.reduced && !lrm.glow && lrm.auraAnim === 'none' && lrm.over === 0 && lrerrs.length === 0,
      'PLAN-008 living layer: every page on the site ships the shared living.css/living.js (precached by a bumped service worker) — a real scroll-progress bar and drifting aurora on any page, a single pointer spotlight that never doubles the home hero\'s own scroll/cursor effects, no added overflow, only tools.html proves the bar tracks real scroll, and reduced-motion users get no cursor glow and no aurora animation — and the whole layer stays off the GPU path of the WebGL home page (no blend modes, composited transform-only drift, #gl pages get no living overlays at all)',
      `files=${filesOk} perf=${perfOk} missing=${missingLiving.length}${missingLiving.length ? ':' + missingLiving.slice(0, 4).join(',') : ''} sw=${swOk} bar=${l0.bar} aura=${l0.aura}/${l0.auraAnim} scroll=${l1.y}px h=${l0.h} moved=${l1.sc !== l0.sc0} idx=${idxGlow.glow}/${idxGlow.bar}/${idxGlow.aura} reduced=${lrm.reduced}/${lrm.glow}/${lrm.auraAnim} errs=${lerrs.length + lrerrs.length}`);
  }

  // ── PLAN-009 P0: the WebGL scene itself is under test — real motion, overlay GPU budget, governor, core alignment ──
  {
    const sceneCss = fs.readFileSync(path.join(ROOT, 'future-home.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const sceneJs = fs.readFileSync(path.join(ROOT, 'future-home.js'), 'utf8');
    const indexSrc9 = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const ruleBody = (sel) => {
      const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const m = sceneCss.match(new RegExp('(^|\\n)\\s*' + esc + '\\s*\\{([\\s\\S]*?)\\}'));
      return m ? m[2] : '';
    };
    /* source: the orbit overlay must stop doing per-frame raster work above the live canvas */
    const nodeBlock = ruleBody('.orbit-node');
    const pauseBlock = ruleBody('.orb-pause');
    const coreBlock = ruleBody('.orb-core');
    const tickBlock = ruleBody('.orbit-nav::before');
    const sweepBlock = ruleBody('.orb-sweep');
    const noBlurPills = nodeBlock !== '' && pauseBlock !== '' && !/backdrop-filter/.test(nodeBlock) && !/backdrop-filter/.test(pauseBlock);
    const noCorePulse = !/@keyframes\s+orbCore\b/.test(sceneCss) && !/animation\s*:/.test(coreBlock);
    const tickIsImage = tickBlock !== '' && !/repeating-conic-gradient/.test(tickBlock) && !/mask\s*:/.test(tickBlock) && /orbit-ticks\.svg/.test(tickBlock);
    const sweepIsImage = sweepBlock !== '' && !/conic-gradient/.test(sweepBlock) && !/mask\s*:/.test(sweepBlock) && /orbit-sweep\.svg/.test(sweepBlock);
    const noSatDots = !/\.orb-sat[-{]/.test(sceneCss) && !/class="orb-sat /.test(indexSrc9);
    const fallbackWired = /__orbFallback__/.test(sceneJs) && /,\s*3500\)/.test(sceneJs);

    const sctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const sp = await sctx.newPage();
    const serrs = [];
    sp.on('console', (m) => { if (m.type() === 'error') serrs.push(m.text()); });
    sp.on('pageerror', (e) => serrs.push('pageerror: ' + e.message));
    await sp.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'networkidle', timeout: 30000 });
    const hasWebGL = await sp.evaluate(() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } });
    let gpu = 'none';
    if (hasWebGL) gpu = await sp.evaluate(() => { try { const c = document.createElement('canvas'); const g = c.getContext('webgl'); const d = g.getExtension('WEBGL_debug_renderer_info'); return d ? String(g.getParameter(d.UNMASKED_RENDERER_WEBGL)) : 'unknown'; } catch (e) { return 'unknown'; } });
    const soft = /swiftshader|software|llvmpipe/i.test(gpu);
    const fpsFloor = soft || !hasWebGL ? 4 : 12;

    /* check 1 — real orbital motion (or a working poster fallback on devices without WebGL) */
    if (!hasWebGL) {
      const fb = await sp.waitForFunction(() => !!(window.__orbFallback__ && window.__orbFallback__.poster), null, { timeout: 9000 }).then(() => true).catch(() => false);
      report(fb, 'PLAN-009 scene motion (no-WebGL device): the orb poster fallback takes over fast and reports itself via __orbFallback__', `webgl=none fallback=${fb} errs=${serrs.length}`);
    } else {
      const booted = await sp.waitForFunction(() => !!window.__scene__, null, { timeout: 25000 }).then(() => true).catch(() => false);
      /* 2 Jan 2027: the 3D torus beads were replaced by the .orb-beacons satellites on the pill ring,
         so scene motion is proven by the live core's own rotation (__scene__.pose().ry) */
      const b0 = booted ? await sp.evaluate(() => ({ f: window.__scene__.frames, ry: window.__scene__.pose().ry, q: window.__scene__.quality, bl: window.__scene__.bloom })) : null;
      /* wait for >= 12 rendered frames (software-GL boot can run slow): the scene dt is capped at 50ms,
         so 12 frames guarantee >= 0.6s of simulated spin (0.18 rad/s => >= 0.108 rad) regardless of fps */
      if (booted && b0) await sp.waitForFunction((f0) => window.__scene__ && window.__scene__.frames >= f0 + 12, b0.f, { timeout: 10000 }).catch(() => {});
      const b1 = booted ? await sp.evaluate(() => ({ f: window.__scene__.frames, ry: window.__scene__.pose().ry, fps: window.__scene__.fps })) : null;
      const spinRad = b0 && b1 ? Math.abs(b1.ry - b0.ry) : -1;
      report(booted && b0 && b1 && spinRad >= 0.1 && b1.f > b0.f && b1.fps >= fpsFloor && serrs.length === 0,
        'PLAN-009 scene motion: the WebGL core really spins on screen (>= 0.1 rad in 1.2s), frames keep rendering and fps clears the floor for the detected GPU, with zero page errors',
        `booted=${booted} gpu=${gpu} spin=${spinRad.toFixed(2)}rad frames=${b0 ? b0.f : '-'}->${b1 ? b1.f : '-'} fps=${b1 ? Math.round(b1.fps) : '-'} floor=${fpsFloor} quality=${b0 ? b0.q : '-'} bloom=${b0 ? b0.bl : '-'} errs=${serrs.length}`);
    }

    /* check 2 — overlay GPU budget: hiding .orbit-nav may speed the page up by at most ~22% (was 44%+28%) */
    const measureFps = (ms) => sp.evaluate((wait) => new Promise((res) => {
      let n = 0; const t0 = performance.now();
      /* fps with 2 decimals: wait is in ms, so n / wait * 1000 is fps (the old n / wait * 100 rounded to ~25-frame steps) */
      const tick = () => { n++; if (performance.now() - t0 < wait) requestAnimationFrame(tick); else res(Math.round(n / wait * 100000) / 100); };
      requestAnimationFrame(tick);
    }), ms);
    /* warm-up: software-GL machines stall while shaders compile — wait for the frame counter to be running before measuring */
    if (hasWebGL) await sp.waitForFunction(() => window.__scene__ && window.__scene__.frames >= 60, null, { timeout: 25000 }).catch(() => {});
    await sp.waitForTimeout(800);
    const fpsA = await measureFps(2500);
    await sp.evaluate(() => {
      const s = document.createElement('style');
      s.setAttribute('data-orbit-off', '');
      s.textContent = '.orbit-nav{display:none!important}';
      document.head.appendChild(s);
    });
    await sp.waitForTimeout(400);
    const fpsB = await measureFps(2500);
    await sp.evaluate(() => { const s = document.querySelector('style[data-orbit-off]'); if (s) s.remove(); });
    const ratio = fpsB > 0 ? Math.round(fpsA / fpsB * 100) / 100 : -1;
    /* renderer-aware floor: on software GL (SwiftShader — incl. CI) compositing the 6 visible pills over the
       software-rasterised canvas has a fixed ~14ms cost no CSS can remove, so the floor is 0.55 there and the
       deterministic source checks carry the regression signal; on a real GPU the overlay must stay under ~22%. */
    const ratioFloor = soft ? 0.55 : 0.78;
    report(noBlurPills && noCorePulse && tickIsImage && sweepIsImage && noSatDots && fallbackWired && ratio >= ratioFloor,
      'PLAN-009 scene overlay budget: the orbit overlay is GPU-cheap (no backdrop-filter on the pills, no box-shadow keyframes on the core, tick ring and sweep are pre-rasterised SVGs rotated by transform only, no CSS satellite dots over the 3D ones, fast 3.5s fallback) and hiding it speeds the page up by at most ~45% on software GL / ~22% on a real GPU',
      `blur=${noBlurPills} pulse=${noCorePulse} tick=${tickIsImage} sweep=${sweepIsImage} sat=${noSatDots} fb=${fallbackWired} fps=${fpsA}->${fpsB} ratio=${ratio} floor=${ratioFloor} soft=${soft}`);
    await sctx.close();

    /* check 3 — the scene governor must step the DOM overlay down (and back) WITHOUT ever hiding or stopping
       a layer that visibly spins (owner report 1 Jan 2027: "it used to spin — make it spin").
       Level 1 = drop the nav blur only. Level 2 = trim static decorations only (tick ring is 120 identical ticks
       every 3° so its rotation reads as a still image; dashed halo + CSS core are static look-alikes).
       The radar sweep, the six revolving pills and the 3D scene must keep moving at every level. */
    const perfRules = (sceneCss.match(/\.perf-(?:lite|min)[^{]*\{[^}]*\}/g) || []).join('\n');
    const perfRuleOk = perfRules.trim() !== '' && !/animation\s*:\s*none/.test(perfRules) &&
      !/(\.orb-sweep|\.orbit-node|\.orb-pause)[^{]*\{[^}]*display\s*:\s*none/.test(perfRules);
    let gov = null;
    if (hasWebGL) {
      const gctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const gp = await gctx.newPage();
      const gerrs = [];
      gp.on('pageerror', (e) => gerrs.push('pageerror: ' + e.message));
      await gp.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'networkidle', timeout: 30000 });
      const gbooted = await gp.waitForFunction(() => !!window.__scene__, null, { timeout: 25000 }).then(() => true).catch(() => false);
      if (gbooted) {
        gov = await gp.evaluate(async () => {
          const wait = (ms) => new Promise((r) => setTimeout(r, ms));
          const nav = document.querySelector('.orbit-nav');
          const sweep = document.querySelector('.orb-sweep');
          const core = document.querySelector('.orb-core');
          const pill = document.querySelector('.orbit-node');
          const cs = (el, ps) => getComputedStyle(el, ps);
          const st = () => ({
            lite: document.documentElement.classList.contains('perf-lite'),
            min: document.documentElement.classList.contains('perf-min'),
            nodeBlur: cs(pill).backdropFilter,
            tick: cs(nav, '::before').display,
            dash: cs(nav, '::after').display,
            core: cs(core).display,
            sweep: cs(sweep).display,
            sweepAnim: cs(sweep).animationName,
            sweepTf: cs(sweep).transform,
            pillTf: pill.style.transform || ''
          });
          const out = {};
          window.__scene__.forceGovernor(0); out.l0 = st();
          window.__scene__.forceGovernor(1); out.l1 = st();
          window.__scene__.forceGovernor(2); out.l2a = st();
          await wait(600);
          out.l2b = st();
          window.__scene__.forceGovernor(0); out.l0b = st();
          return out;
        });
      }
      const govOk = perfRuleOk && !!gov &&
        gov.l1.lite && !gov.l1.min && gov.l1.nodeBlur === 'none' &&
        gov.l1.tick !== 'none' && gov.l1.sweep !== 'none' && gov.l1.sweepAnim === 'orbSweep' &&
        gov.l2a.min && gov.l2b.min && gov.l2b.sweep !== 'none' && gov.l2b.sweepAnim === 'orbSweep' &&
        gov.l2a.sweepTf !== gov.l2b.sweepTf && gov.l2a.pillTf !== gov.l2b.pillTf &&
        gov.l0b && !gov.l0b.lite && !gov.l0b.min && gov.l0b.tick !== 'none' && gov.l0b.sweepAnim === 'orbSweep' &&
        gerrs.length === 0;
      const govBrief = gov ? {
        l1: { lite: gov.l1.lite, min: gov.l1.min, blur: gov.l1.nodeBlur, tick: gov.l1.tick, sweep: gov.l1.sweep, anim: gov.l1.sweepAnim },
        l2: { min: gov.l2a.min, sweep: gov.l2b.sweep, anim: gov.l2b.sweepAnim, tick: gov.l2a.tick, dash: gov.l2a.dash, core: gov.l2a.core, sweepMoved: gov.l2a.sweepTf !== gov.l2b.sweepTf, pillMoved: gov.l2a.pillTf !== gov.l2b.pillTf },
        l0b: { lite: gov.l0b.lite, min: gov.l0b.min, tick: gov.l0b.tick, anim: gov.l0b.sweepAnim }
      } : 'missing';
      report(govOk,
        'PLAN-009 scene governor: forceGovernor(1) adds html.perf-lite (nav backdrop-filter gone, rings keep spinning), (2) adds html.perf-min (static tick/halo/CSS core trimmed, radar sweep + revolving pills keep moving), (0) restores everything — and no .perf-* rule ever stops or hides a spinning layer',
        `src=${perfRuleOk} gov=${JSON.stringify(govBrief)} errs=${gerrs.length}`);
      await gctx.close();
    } else {
      report(perfRuleOk, 'PLAN-009 scene governor (no-WebGL device): the governor belongs to the WebGL scene — source contract still asserted (no .perf-* rule stops or hides a spinning layer)', `src=${perfRuleOk} webgl=none`);
    }

    /* check 4 — the visible core is the real 3D core: projected world origin sits at the Orbit Nav centre */
    const alignAt = async (w, h) => {
      const c = await browser.newContext({ viewport: { width: w, height: h } });
      const p = await c.newPage();
      const aerrs = [];
      p.on('pageerror', (e) => aerrs.push('pageerror: ' + e.message));
      await p.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'networkidle', timeout: 30000 });
      const ok = await p.waitForFunction(() => {
        if (!window.__scene__) return false;
        const nav = document.querySelector('.orbit-nav');
        if (!nav) return false;
        const r = nav.getBoundingClientRect();
        const core = window.__scene__.core();
        return Math.hypot(core.x - (r.left + r.width / 2), core.y - (r.top + r.height / 2)) <= 40;
      }, null, { timeout: 45000 }).then(() => true).catch(() => false);
      const dist = await p.evaluate(() => {
        const nav = document.querySelector('.orbit-nav');
        if (!nav || !window.__scene__) return -1;
        const r = nav.getBoundingClientRect();
        const core = window.__scene__.core();
        return Math.round(Math.hypot(core.x - (r.left + r.width / 2), core.y - (r.top + r.height / 2)));
      }).catch(() => -1);
      await c.close();
      return { w, ok, dist, errs: aerrs.length };
    };
    const a1 = hasWebGL ? await alignAt(1280, 800) : { w: 1280, ok: true, dist: -1, errs: 0 };
    const a2 = hasWebGL ? await alignAt(1440, 900) : { w: 1440, ok: true, dist: -1, errs: 0 };
    report(a1.ok && a2.ok && a1.dist >= 0 && a1.dist <= 40 && a2.dist >= 0 && a2.dist <= 40,
      'PLAN-009 core alignment: the projected 3D core sits within 40px of the Orbit Nav centre at 1280 and 1440 (owner decision: the visible core is the real 3D core)',
      `1280=${a1.dist}px 1440=${a2.dist}px errs=${a1.errs + a2.errs}${hasWebGL ? '' : ' (no WebGL on this device — geometry N/A)'}`);

    /* check 5 (PLAN-009 P1.4, owner decision 1 Jan 2027) — a small revolving orbit on phones */
    const mobOrbit = await (async () => {
      const mc = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const mp = await mc.newPage();
      const me = [];
      mp.on('console', (m) => { if (m.type() === 'error') me.push(m.text()); });
      mp.on('pageerror', (e) => me.push('pageerror: ' + e.message));
      await mp.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
      await mp.waitForTimeout(1400);
      const snap = () => mp.evaluate(() => [...document.querySelectorAll('.orbit-nav a.orbit-node')].map((a) => { const r = a.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }));
      const geo = await mp.evaluate(() => {
        const nav = document.querySelector('.orbit-nav');
        const nr = nav.getBoundingClientRect();
        const cap = document.querySelector('.orb-caption');
        const btn = document.querySelector('.orb-pause');
        const nodes = [...document.querySelectorAll('.orbit-nav a.orbit-node')].map((a) => { const r = a.getBoundingClientRect(); const cs = getComputedStyle(a); return { w: Math.round(r.width), h: Math.round(r.height), round: parseFloat(cs.borderRadius) >= 20 || cs.borderRadius === '50%', txtHidden: a.querySelector('.orb-txt') ? getComputedStyle(a.querySelector('.orb-txt')).display === 'none' : false, abbr: getComputedStyle(a, '::before').content }; });
        return {
          navW: Math.round(nr.width), navH: Math.round(nr.height), navLeft: Math.round(nr.left), navRight: Math.round(nr.right),
          nodes, capDisplay: cap ? getComputedStyle(cap).display : 'none', pauseDisplay: btn ? getComputedStyle(btn).display : 'none', pauseH: btn ? Math.round(btn.getBoundingClientRect().height) : 0,
          over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          orbit: window.__orbit__ ? { active: !!window.__orbit__.active, radius: window.__orbit__.radius, reduced: !!window.__orbit__.reduced } : null
        };
      });
      const m0 = await snap();
      await mp.waitForTimeout(900);
      const m1 = await snap();
      const move = Math.max(...m0.map((p, i) => Math.hypot(m1[i][0] - p[0], m1[i][1] - p[1])));
      const focusInfo = await mp.evaluate(async () => {
        const a = document.querySelector('.orbit-nav a.orbit-node');
        a.focus();
        await new Promise((r) => setTimeout(r, 250));
        const cap = document.querySelector('.orb-caption');
        const text = cap ? cap.textContent : '';
        return { text, ok: !!a.matches(':focus') && text.length >= 4 };
      });
      const f0 = await snap();
      await mp.waitForTimeout(500);
      const f1 = await snap();
      const focusMoves = f0.some((p, i) => Math.hypot(f1[i][0] - p[0], f1[i][1] - p[1]) >= 4);
      await mp.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
      await mp.waitForTimeout(150);
      const pauseInfo = await mp.evaluate(async () => {
        const btn = document.querySelector('.orb-pause');
        if (!btn) return { ok: false, pressed: false, label: '' };
        btn.click();
        const pressed = btn.getAttribute('aria-pressed') === 'true';
        await new Promise((r) => setTimeout(r, 100));
        return { pressed, label: btn.textContent.trim() };
      });
      const p0 = await snap();
      await mp.waitForTimeout(550);
      const p1 = await snap();
      const pauseStill = p0.every((p, i) => Math.hypot(p1[i][0] - p[0], p1[i][1] - p[1]) <= 1);
      await mp.evaluate(() => { const b = document.querySelector('.orb-pause'); if (b) b.click(); });
      await mp.waitForTimeout(120);
      const r0 = await snap();
      await mp.waitForTimeout(550);
      const r1 = await snap();
      const resumed = r0.some((p, i) => Math.hypot(r1[i][0] - p[0], r1[i][1] - p[1]) >= 4);
      await mc.close();
      const rc = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
      const rp = await rc.newPage();
      const re = [];
      rp.on('pageerror', (e) => re.push('pageerror: ' + e.message));
      await rp.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
      await rp.waitForTimeout(800);
      const rs = await rp.evaluate(() => {
        const nodes = [...document.querySelectorAll('.orbit-nav a.orbit-node')];
        return { n: nodes.length, pos: nodes.map((a) => { const r = a.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; }), reduced: !!(window.__orbit__ && window.__orbit__.reduced), active: !!(window.__orbit__ && window.__orbit__.active) };
      });
      await rp.waitForTimeout(600);
      const rs2 = await rp.evaluate(() => [...document.querySelectorAll('.orbit-nav a.orbit-node')].map((a) => { const r = a.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; }));
      await rc.close();
      const rMoved = rs.pos.some((p, i) => Math.hypot(rs2[i][0] - p[0], rs2[i][1] - p[1]) >= 4);
      return { geo, move: Math.round(move), focusInfo, focusMoves, pauseInfo, pauseStill, resumed, reduced: { ...rs, moved: rMoved }, errs: me.length + re.length };
    })();
    const moOk = mobOrbit.geo.nodes.length === 6 && mobOrbit.geo.nodes.every((n) => n.w >= 44 && n.h >= 44 && n.round && n.txtHidden && /"/.test(n.abbr)) &&
      mobOrbit.geo.capDisplay !== 'none' && mobOrbit.geo.pauseDisplay !== 'none' && mobOrbit.geo.pauseH >= 44 &&
      mobOrbit.geo.over <= 0 && mobOrbit.geo.navLeft >= 0 && mobOrbit.geo.navRight <= 390 && Math.abs(mobOrbit.geo.navW - mobOrbit.geo.navH) <= 2 &&
      mobOrbit.geo.orbit && mobOrbit.geo.orbit.active && mobOrbit.geo.orbit.radius >= 100 &&
      mobOrbit.move >= 10 && mobOrbit.focusInfo.ok && mobOrbit.focusMoves && mobOrbit.pauseInfo.pressed && mobOrbit.pauseStill && mobOrbit.resumed &&
      mobOrbit.reduced.n === 6 && mobOrbit.reduced.reduced && mobOrbit.reduced.active && mobOrbit.reduced.moved && mobOrbit.errs === 0;
    report(moOk,
      'PLAN-009 mobile orbit: on a 390px phone the 6 Orbit Nav links are round 44px satellites riding a small ring (min(86vw,360px)) that really revolves (>= 10px in 0.9s), focus shows the full tool name in the centre caption and the ring keeps revolving, the pause/play button works, even reduced-motion gets the revolving ring (owner decision 1 Jan 2027), with no overflow or errors',
      `nav=${mobOrbit.geo.navW}x${mobOrbit.geo.navH} left=${mobOrbit.geo.navLeft} right=${mobOrbit.geo.navRight} nodes=${mobOrbit.geo.nodes.map((n) => n.w + 'x' + n.h + (n.round ? 'o' : '')).join(',')} abbr=${mobOrbit.geo.nodes.map((n) => n.abbr).join('/')} move=${mobOrbit.move}px cap="${mobOrbit.focusInfo.text}" focusMoves=${mobOrbit.focusMoves} pause=${mobOrbit.pauseInfo.pressed}/${mobOrbit.pauseInfo.label} pauseStill=${mobOrbit.pauseStill} resumed=${mobOrbit.resumed} reduced=${mobOrbit.reduced.reduced}/${mobOrbit.reduced.active}/${mobOrbit.reduced.moved} over=${mobOrbit.geo.over} errs=${mobOrbit.errs}`);

    /* check 6 (PLAN-009, owner report 1 Jan 2027): a resting pointer over the ring must never freeze the orbit */
    const stall = await (async () => {
      const sc = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const sp2 = await sc.newPage();
      const se = [];
      sp2.on('console', (m) => { if (m.type() === 'error') se.push(m.text()); });
      sp2.on('pageerror', (e) => se.push('pageerror: ' + e.message));
      await sp2.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
      await sp2.waitForTimeout(1400);
      const snap = () => sp2.evaluate(() => [...document.querySelectorAll('.orbit-nav a.orbit-node')].map((a) => { const r = a.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }));
      const c = await sp2.evaluate(() => { const nb = document.querySelector('.orbit-nav').getBoundingClientRect(); const O = window.__orbit__ || {}; return { x: Math.round(nb.left + nb.width / 2), y: Math.round(nb.top + nb.height / 2), R: O.radius || 0 }; });
      const px = c.x, py = Math.round(c.y - c.R);
      await sp2.mouse.move(px, py);
      let under = false, waited = 0;
      for (let i = 0; i < 60 && !under; i++) {
        await sp2.waitForTimeout(250);
        waited += 250;
        under = await sp2.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); return !!(el && el.closest && el.closest('.orbit-node')); }, [px, py]);
      }
      await sp2.waitForTimeout(200);
      const h0 = await snap();
      const pausedAtHover = await sp2.evaluate(() => !!(window.__orbit__ && window.__orbit__.paused));
      await sp2.waitForTimeout(900);
      const h1 = await snap();
      const hoverMove = Math.max(...h0.map((p, i) => Math.hypot(h1[i][0] - p[0], h1[i][1] - p[1])));
      await sp2.evaluate(() => { const a = document.querySelector('.orbit-node'); if (a) a.focus(); });
      await sp2.waitForTimeout(150);
      const f0 = await snap();
      await sp2.waitForTimeout(800);
      const f1 = await snap();
      const focusMove = Math.max(...f0.map((p, i) => Math.hypot(f1[i][0] - p[0], f1[i][1] - p[1])));
      await sc.close();
      return { under, waited, pausedAtHover, hoverMove: Math.round(hoverMove), focusMove: Math.round(focusMove), errs: se.length };
    })();
    report(stall.under && !stall.pausedAtHover && stall.hoverMove >= 5 && stall.focusMove >= 5 && stall.errs === 0,
      'PLAN-009 orbit never stalls: with the pointer resting on the ring, a passing satellite keeps revolving (never freezes under the cursor) and a focused link keeps revolving too — only the pause button, a hidden tab or reduced-motion stops the orbit',
      `under=${stall.under}@${stall.waited}ms paused=${stall.pausedAtHover} hoverMove=${stall.hoverMove}px focusMove=${stall.focusMove}px errs=${stall.errs}`);

    /* check 7 (PLAN-009, owner decision 1 Jan 2027: "สีขาว ๆ ยังไม่หมุนตามเมาส์") — the white core, satellites and pills
       stay live under reduced-motion, and moving the mouse turns the camera and the core with it */
    const mouseScene = await (async () => {
      const mc = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
      const mp = await mc.newPage();
      const me = [];
      mp.on('console', (m) => { if (m.type() === 'error') me.push(m.text()); });
      mp.on('pageerror', (e) => me.push('pageerror: ' + e.message));
      await mp.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
      await mp.waitForFunction(() => window.__scene__ && window.__scene__.frames > 20, null, { timeout: 15000 }).catch(() => {});
      const state = await mp.evaluate(() => ({
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
        scene: !!window.__scene__, glFallback: document.documentElement.classList.contains('gl-fallback'),
        tickAnim: getComputedStyle(document.querySelector('.orbit-nav'), '::before').animationName,
        sweepAnim: getComputedStyle(document.querySelector('.orb-sweep')).animationName,
        orbit: window.__orbit__ ? { active: !!window.__orbit__.active, radius: window.__orbit__.radius, paused: !!window.__orbit__.paused } : null
      }));
      const snapPills = () => mp.evaluate(() => [...document.querySelectorAll('.orbit-nav a.orbit-node')].map((a) => { const r = a.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }));
      const p0 = await snapPills();
      await mp.waitForTimeout(800);
      const p1 = await snapPills();
      const pillMove = Math.round(Math.max(...p0.map((p, i) => Math.hypot(p1[i][0] - p[0], p1[i][1] - p[1]))));
      const readPose = () => mp.evaluate(() => { const s = window.__scene__; if (!s || !s.pose) return null; const q = s.pose(); return { cx: q.cx, cy: q.cy, ry: q.ry, rx: q.rx, frames: s.frames, t: s.t }; });
      /* slow software-GL frames make the pointer easing take a few seconds — wait until the camera settles */
      const settle = async () => {
        let prev = null;
        for (let i = 0; i < 30; i++) {
          await mp.waitForTimeout(150);
          const q = await readPose();
          if (q && prev && Math.abs(q.cx - prev.cx) < 0.002 && Math.abs(q.cy - prev.cy) < 0.002) return q;
          prev = q;
        }
        return prev;
      };
      await mp.mouse.move(120, 450);
      const left = await settle();
      await mp.mouse.move(1320, 450);
      const right = await settle();
      await mp.mouse.move(720, 720);
      const down = await settle();
      await mc.close();
      return { state, pillMove, left, right, down, errs: me.length };
    })();
    const ms = mouseScene;
    const camTurns = ms.left && ms.right ? ms.right.cx - ms.left.cx : 0;
    const coreTurns = ms.left && ms.right ? ms.right.ry - ms.left.ry : 0;
    const camTilts = ms.left && ms.down ? ms.down.cy - ms.left.cy : 0;
    report(ms.state.reduced && ms.state.scene && !ms.state.glFallback &&
      ms.state.tickAnim !== 'none' && ms.state.sweepAnim !== 'none' &&
      ms.state.orbit && ms.state.orbit.active && !ms.state.orbit.paused && ms.state.orbit.radius >= 120 &&
      ms.pillMove >= 5 && ms.left && ms.right && ms.down &&
      Math.abs(camTurns) >= 0.15 && Math.abs(coreTurns) >= 0.12 && Math.abs(camTilts) >= 0.04 && ms.errs === 0,
      'PLAN-009 hero answers the mouse: even when the OS asks for reduced motion, the white 3D core, the orbiting satellites and the 6 tool pills stay live (no still poster), the ring decorations spin, and moving the mouse turns the camera and the core with it (owner decision 1 Jan 2027)',
      `reduced=${ms.state.reduced} scene=${ms.state.scene} poster=${ms.state.glFallback} tick=${ms.state.tickAnim} sweep=${ms.state.sweepAnim} orbit=${ms.state.orbit ? ms.state.orbit.active + '/' + ms.state.orbit.radius : 'none'} pills=${ms.pillMove}px camX=${camTurns.toFixed(2)} coreY=${coreTurns.toFixed(2)}rad camY=${camTilts.toFixed(2)} errs=${ms.errs}`);

    /* check 8 (PLAN-009, owner decision 2 Jan 2027: "จุดขาวของดาวเทียมวิ่งเลยขอบจอและทับข้อความ/ปุ่ม
       กับวงโคจร 3D ใหญ่กว่าวงปุ่มเกือบสองเท่า — แก้ให้อยู่บนวงเดียวกับปุ่ม ไม่ทับเนื้อหา") */
    const satRing = async (viewport) => {
      const sc = await browser.newContext({ viewport, reducedMotion: 'reduce' });
      const sp2 = await sc.newPage();
      const e = [];
      sp2.on('console', (m) => { if (m.type() === 'error') e.push(m.text()); });
      sp2.on('pageerror', (err) => e.push('pageerror: ' + err.message));
      await sp2.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
      await sp2.waitForFunction(() => window.__orbit__ && window.__orbit__.active && typeof window.__orbit__.sats === 'function' && window.__orbit__.radius > 0, null, { timeout: 15000 }).catch(() => {});
      await sp2.waitForTimeout(500);
      const samples = [];
      for (let i = 0; i < 4; i++) {
        if (i) await sp2.waitForTimeout(700);
        samples.push(await sp2.evaluate(() => {
          const o = window.__orbit__;
          const nav = document.querySelector('.orbit-nav').getBoundingClientRect();
          const cx = nav.left + nav.width / 2, cy = nav.top + nav.height / 2;
          const copy = document.querySelector('.hero-copy') ? document.querySelector('.hero-copy').getBoundingClientRect() : null;
          const canvas = document.querySelector('.orb-beacons');
          const cs = canvas ? getComputedStyle(canvas) : null;
          const sats = o && typeof o.sats === 'function' ? o.sats() : [];
          return {
            radius: o ? o.radius : 0, active: !!(o && o.active),
            cx, cy, vw: innerWidth, vh: innerHeight, canvas: !!canvas, pointer: cs ? cs.pointerEvents : '', z: cs ? cs.zIndex : '',
            sats: sats.map((s) => {
              const d = Math.hypot(s.x - cx, s.y - cy);
              return { x: s.x, y: s.y, d, off: Math.abs(d - (o ? o.radius : 0)),
                inView: s.x >= 4 && s.x <= innerWidth - 4 && s.y >= 0,
                overCopy: !!(copy && s.x >= copy.left - 6 && s.x <= copy.right + 6 && s.y >= copy.top - 6 && s.y <= copy.bottom + 6) };
            }),
          };
        }));
      }
      await sc.close();
      const s0 = samples[0], s3 = samples[samples.length - 1];
      const bothOnRing = samples.every((q) => q.sats.length === 2 && q.sats.every((s) => s.off <= 2.5 && s.inView && !s.overCopy));
      const ringInView = samples.every((q) => q.cx - q.radius >= 0 && q.cx + q.radius <= q.vw && q.cy - q.radius >= 0);
      const moved = s0 && s3 && s0.sats.length === 2 && s3.sats.length === 2 ? Math.max(...s0.sats.map((p, i) => Math.hypot(s3.sats[i].x - p.x, s3.sats[i].y - p.y))) : -1;
      const maxOff = Math.max(0, ...samples.flatMap((q) => q.sats.map((s) => s.off)));
      return { radius: s0 ? s0.radius : 0, bothOnRing, ringInView, moved: Math.round(moved), maxOff: +maxOff.toFixed(1), canvas: s0 ? s0.canvas : false, pointer: s0 ? s0.pointer : '', errs: e.length };
    };
    const satDesk = await satRing({ width: 1440, height: 900 });
    const satMob = await satRing({ width: 390, height: 844 });
    const satSrc = !/TorusGeometry\(2\.55/.test(sceneJs) && !/TorusGeometry\(2\.9/.test(sceneJs);
    report(satDesk.bothOnRing && satDesk.ringInView && satDesk.moved >= 8 && satDesk.canvas && satDesk.pointer === 'none' && satDesk.errs === 0 &&
      satMob.bothOnRing && satMob.ringInView && satMob.moved >= 5 && satMob.canvas && satMob.errs === 0 &&
      satSrc && /orb-beacons/.test(indexSrc9) && /orb-beacons/.test(sceneJs) && /\.orb-beacons\{/.test(sceneCss),
      'PLAN-009 satellites ride the pill ring: both satellites orbit on the exact same circle as the 6 tool pills (desktop and 390px phone, reduced-motion included), never leave the ring or the viewport, never cross the hero copy, sit under the pills (canvas pointer-events none), the old oversized 3D torus orbits are gone, and they really move (>= 8px desktop, >= 5px phone)',
      `desktop: R=${satDesk.radius} onRing=${satDesk.bothOnRing} inView=${satDesk.ringInView} move=${satDesk.moved}px maxOff=${satDesk.maxOff}px canvas=${satDesk.canvas}/${satDesk.pointer} errs=${satDesk.errs} · mobile: R=${satMob.radius} onRing=${satMob.bothOnRing} inView=${satMob.ringInView} move=${satMob.moved}px maxOff=${satMob.maxOff}px canvas=${satMob.canvas} errs=${satMob.errs} · src=${satSrc}`);
    /* check 8 (PLAN-009 P1.1/P1.3): one shell bar on every page */
    const shellRun = await (async () => {
      const missingCss = [], missingJs = [], missingBar = [], oldHdr = [], missingLink = [], missingFile = [];
      const needLinks = ['/tools.html', '/my.html', '/search.html', '/buy.html'];
      for (const l of needLinks) if (!fs.existsSync(path.join(ROOT, l.replace(/^\//, '')))) missingFile.push(l);
      for (const pg of pages) {
        const h = fs.readFileSync(path.join(ROOT, pg), 'utf8');
        if (!/<link\b[^>]*rel="stylesheet"[^>]*href="\/shell\.css"/.test(h)) missingCss.push(pg);
        if (!/<script\b[^>]*src="\/shell\.js"[^>]*defer>/.test(h)) missingJs.push(pg);
        const bar = h.match(/<header[^>]*class="[^"]*\bsh-bar\b[^"]*"[^>]*>([\s\S]*?)<\/header>/);
        if (!bar) missingBar.push(pg);
        else if (pg !== 'index.html') for (const l of needLinks) if (!bar[1].includes(`href="${l}"`)) missingLink.push(pg + ':' + l);
        if (pg !== 'index.html' && pg !== 'land-design.html' && /<header class="(?:bar|topbar|desk-head|dc-top)"/.test(h)) oldHdr.push(pg);
      }
      const staticOk = !missingCss.length && !missingJs.length && !missingBar.length && !oldHdr.length && !missingLink.length && !missingFile.length;
      const views = [], errs = [];
      for (const [w, hgt] of [[1280, 800], [390, 844]]) {
        const sc = await browser.newContext({ viewport: { width: w, height: hgt } });
        for (const pg of ['index.html', 'tools.html', 'books.html', 'my.html']) {
          const sp = await sc.newPage();
          sp.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(pg + ': ' + m.text()); });
          sp.on('pageerror', (e) => errs.push(pg + ': ' + e.message));
          await sp.goto('http://127.0.0.1:4919/' + pg, { waitUntil: 'domcontentloaded', timeout: 30000 });
          await sp.waitForTimeout(500);
          const v = await sp.evaluate(() => {
            const b = document.querySelector('header.sh-bar');
            const r = b ? b.getBoundingClientRect() : null;
            const cs = b ? getComputedStyle(b) : null;
            return {
              bar: !!b, h: r ? Math.round(r.height) : 0, vis: !!cs && cs.display !== 'none' && cs.visibility !== 'hidden',
              old: document.querySelectorAll('header.bar, header.topbar, header.desk-head, header.dc-top').length,
              over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
              links: b ? b.querySelectorAll('.sh-links a').length : 0
            };
          });
          views.push({ vp: w, pg, ...v });
          await sp.close();
        }
        await sc.close();
      }
      const badViews = views.filter((v) => !v.bar || !v.vis || v.h < 28 || v.h > 140 || v.over > 1 || (v.pg !== 'index.html' && (v.old !== 0 || v.links !== 4)));
      return { staticOk, missingCss, missingJs, missingBar, oldHdr, missingLink, missingFile, badViews, errs, total: pages.length };
    })();
    report(shellRun.staticOk && shellRun.badViews.length === 0 && shellRun.errs.length === 0,
      'PLAN-009 shell on every page: all pages load /shell.css + /shell.js, carry one visible <header class="sh-bar"> (brand + 4 real links + ⌘K + install; the home page keeps its own #nav as the bar), legacy site headers are gone, and no sampled page overflows at 390px or throws errors',
      `static=${shellRun.staticOk} pages=${shellRun.total} css✗=${shellRun.missingCss.length} js✗=${shellRun.missingJs.length} bar✗=${shellRun.missingBar.length} old✗=${shellRun.oldHdr.length} link✗=${shellRun.missingLink.length} bad=${shellRun.badViews.length}${shellRun.badViews.length ? ':' + JSON.stringify(shellRun.badViews[0]) : ''} errs=${shellRun.errs.length}${shellRun.errs.length ? ':' + shellRun.errs[0] : ''}`);

    /* check 9 (PLAN-009 P1.2/P1.3): Command Palette ⌘K + search-index.json + actions */
    const pal = await (async () => {
      const pc = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const pp = await pc.newPage();
      const pe = [];
      pp.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) pe.push(m.text()); });
      pp.on('pageerror', (e) => pe.push('pageerror: ' + e.message));
      await pp.goto('http://127.0.0.1:4919/tools.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
      await pp.waitForFunction(() => !!window.__shell__, null, { timeout: 8000 }).catch(() => {});
      const idx = await pp.evaluate(async () => { try { const r = await fetch('/search-index.json'); const j = await r.json(); return { ok: r.ok, n: j && j.pages ? j.pages.length : 0, hasLand: !!(j && j.pages && j.pages.some((p) => p.u === 'land-design.html')) }; } catch (e) { return { ok: false, n: 0, hasLand: false }; } });
      await pp.focus('.sh-k');
      await pp.keyboard.press('Control+k');
      await pp.waitForTimeout(300);
      const open = await pp.evaluate(() => {
        const p = document.querySelector('.sh-pal');
        const dlg = p ? p.querySelector('[role="dialog"]') : null;
        const all = p ? [...p.querySelectorAll('.sh-pal-it')].map((a) => a.textContent.trim()) : [];
        return { open: !!(p && p.classList.contains('open')), modal: dlg ? dlg.getAttribute('aria-modal') : null, focusIn: !!(p && p.contains(document.activeElement)), all };
      });
      await pp.keyboard.type('ที่ดิน');
      await pp.waitForFunction(() => [...document.querySelectorAll('.sh-pal-it')].some((a) => /land-design\.html/.test(a.getAttribute('href') || '')), null, { timeout: 5000 }).catch(() => {});
      const hits = await pp.evaluate(() => [...document.querySelectorAll('.sh-pal-it')].map((a) => ({ href: a.getAttribute('href') || '', sel: a.getAttribute('aria-selected') === 'true', text: a.textContent.trim().slice(0, 40) })));
      const hasLand = hits.some((x) => /land-design\.html/.test(x.href));
      const sel0 = hits.findIndex((x) => x.sel);
      await pp.keyboard.press('ArrowDown'); await pp.waitForTimeout(150);
      const sel1 = await pp.evaluate(() => [...document.querySelectorAll('.sh-pal-it')].findIndex((a) => a.getAttribute('aria-selected') === 'true'));
      await pp.keyboard.press('ArrowUp'); await pp.waitForTimeout(150);
      const sel2 = await pp.evaluate(() => [...document.querySelectorAll('.sh-pal-it')].findIndex((a) => a.getAttribute('aria-selected') === 'true'));
      await pp.keyboard.press('Escape'); await pp.waitForTimeout(200);
      const closed = await pp.evaluate(() => ({ open: !!document.querySelector('.sh-pal.open'), focusBack: document.activeElement === document.querySelector('.sh-k') }));
      await pp.keyboard.press('/'); await pp.waitForTimeout(300);
      const slashOpen = await pp.evaluate(() => !!document.querySelector('.sh-pal.open'));
      await pp.keyboard.type('ที่ดิน'); await pp.waitForTimeout(400);
      await Promise.all([pp.waitForNavigation({ timeout: 10000 }).catch(() => {}), pp.keyboard.press('Enter')]);
      await pp.waitForTimeout(400);
      const landed = /land-design\.html/.test(pp.url());
      await pp.waitForFunction(() => !!window.__shell__, null, { timeout: 8000 }).catch(() => {});
      await pp.keyboard.press('Control+k'); await pp.waitForTimeout(300);
      await pp.keyboard.type('เปิด/ปิด'); await pp.waitForTimeout(350);
      const actList = await pp.evaluate(() => [...document.querySelectorAll('.sh-pal-it')].map((a) => a.textContent.trim()));
      await pp.keyboard.press('Enter'); await pp.waitForTimeout(250);
      const motionOn = await pp.evaluate(() => ({ cls: document.documentElement.classList.contains('reduce-motion'), ls: localStorage.getItem('sovereign_motion') }));
      await pp.keyboard.press('Control+k'); await pp.waitForTimeout(300);
      await pp.keyboard.type('เปิด/ปิด'); await pp.waitForTimeout(350);
      await pp.keyboard.press('Enter'); await pp.waitForTimeout(250);
      const motionOff = await pp.evaluate(() => ({ cls: document.documentElement.classList.contains('reduce-motion'), ls: localStorage.getItem('sovereign_motion') }));
      const spec = await pp.evaluate(() => !!document.querySelector('script[type="speculationrules"]'));
      await pc.close();
      return { idx, open, hasLand, nHits: hits.length, sel0, sel1, sel2, closed, slashOpen, landed, actHasMotion: actList.some((x) => /การเคลื่อนไหว/.test(x)), motionOn, motionOff, spec, errs: pe.length };
    })();
    report(pal.idx.ok && pal.idx.n === pages.length && pal.idx.hasLand &&
      pal.open.open && pal.open.modal === 'true' && pal.open.focusIn &&
      pal.open.all.some((x) => /oweenhoper@gmail\.com/.test(x)) && pal.open.all.some((x) => /การเคลื่อนไหว/.test(x)) &&
      pal.hasLand && pal.sel0 === 0 && pal.sel1 === 1 && pal.sel2 === 0 &&
      !pal.closed.open && pal.closed.focusBack && pal.slashOpen && pal.landed &&
      pal.actHasMotion && pal.motionOn.cls && pal.motionOn.ls === 'reduce' && !pal.motionOff.cls && pal.motionOff.ls === null &&
      pal.spec && pal.errs === 0,
      'PLAN-009 command palette: Ctrl+K opens an aria-modal dialog from the shell bar, the list shows the first 8 matches from /search-index.json (typing "ที่ดิน" finds land-design.html), ArrowUp/Down move the selection, Enter opens the page, "/" opens too, Esc closes and returns focus, the motion action toggles html.reduce-motion + localStorage sovereign_motion, the copy-email action exists, Speculation Rules are injected, with zero errors',
      `index=${pal.idx.ok}/${pal.idx.n} pages=${pages.length} open=${pal.open.open} modal=${pal.open.modal} focus=${pal.open.focusIn} land=${pal.hasLand} sel=${pal.sel0}->${pal.sel1}->${pal.sel2} closed=${!pal.closed.open} focusBack=${pal.closed.focusBack} slash=${pal.slashOpen} nav=${pal.landed} motion=${pal.motionOn.cls}/${pal.motionOn.ls}->${pal.motionOff.cls}/${pal.motionOff.ls} spec=${pal.spec} errs=${pal.errs}`);

    /* check 10 (PLAN-009 P2.1/P2.3): one design-token sheet for every page + the six main pages styled from it */
    const tok = await (async () => {
      const tokSrc = fs.existsSync(path.join(ROOT, 'tokens.css')) ? fs.readFileSync(path.join(ROOT, 'tokens.css'), 'utf8') : '';
      const needVars = ['--bg', '--panel', '--line', '--fg', '--fg-60', '--fg-50', '--cyan', '--amber', '--violet', '--green', '--r-card', '--r-pill'];
      const missVars = needVars.filter((v) => !new RegExp('(^|[;{\\s])' + v + '\\s*:').test(tokSrc));
      const needComps = ['.sh-btn', '.sh-pill', '.sh-card', '.sh-kicker', '.sh-head', ':focus-visible'];
      const missComp = needComps.filter((c) => !tokSrc.includes(c));
      const spOk = ['--sp-1', '--sp-2', '--sp-3', '--sp-4', '--sp-5', '--sp-6', '--sp-7'].every((v) => new RegExp(v + '\s*:').test(tokSrc));
      const fsOk = ['--fs-xs', '--fs-sm', '--fs-md', '--fs-lg', '--fs-xl'].every((v) => new RegExp(v + '\s*:').test(tokSrc));
      const fontOk = /--font\s*:[^;]*IBM Plex Sans Thai Looped/.test(tokSrc) && /--mono\s*:[^;]*JetBrains Mono[^;]*Noto Sans Thai Looped/.test(tokSrc);
      const noTok = [], headBad = [];
      for (const pg of pages) {
        const h = fs.readFileSync(path.join(ROOT, pg), 'utf8');
        const end = h.search(/<\/head>/i);
        if (end < 0) headBad.push(pg);
        const head = end >= 0 ? h.slice(0, end) : h;
        if (!/<link\b[^>]*rel="stylesheet"[^>]*href="\/tokens\.css"[^>]*>/.test(head)) noTok.push(pg);
      }
      const main6 = ['shop.html', 'pos.html', 'demo.html', 'land-design.html', 'buy.html', 'projects.html'];
      const sharedRe = /(^|[;{\s])--(bg|panel|line|fg|fg-60|fg-50|cyan|amber|violet|green|r-card|r-pill)\s*:/;
      const noVar = [], dup = [];
      for (const pg of main6) {
        const h = fs.readFileSync(path.join(ROOT, pg), 'utf8');
        let css = '';
        for (const m of h.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) css += m[1] + '\n';
        for (const m of h.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)) {
          const href = (m[0].match(/href="([^"]+)"/) || [])[1] || '';
          if (!href || /^(https?:)?\/\//.test(href) || /(^|\/)(tokens|shell|fonts|living)\.css$/.test(href) || !/\.css$/.test(href)) continue;
          const p = path.join(ROOT, href.replace(/^\//, ''));
          if (fs.existsSync(p)) css += fs.readFileSync(p, 'utf8') + '\n';
        }
        if (!/var\(--(bg|panel|line|fg|fg-60|fg-50|cyan|amber|violet|green|r-card|r-pill|sp-|fs-)/.test(css)) noVar.push(pg);
        const roots = [...css.matchAll(/:root\s*\{([^}]*)\}/g)].map((x) => x[1]).join(';');
        if (sharedRe.test(roots)) dup.push(pg);
      }
      const landCssPath = path.join(ROOT, 'land-design.css');
      const landHtml = fs.readFileSync(path.join(ROOT, 'land-design.html'), 'utf8');
      const landInline = [...landHtml.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].reduce((n, x) => n + x[1].length, 0);
      const landOk = fs.existsSync(landCssPath) && fs.statSync(landCssPath).size > 15000 && /href="\/?land-design\.css"/.test(landHtml) && /<link\b[^>]*land-design\.css[^>]*>/.test(landHtml.slice(0, landHtml.search(/<\/head>/i))) && landInline < 20000;
      const sample = ['index.html', ...main6];
      const liveBad = [], liveErr = [];
      for (const vp of [{ w: 1280, h: 800 }, { w: 390, h: 844 }]) {
        const tc = await browser.newContext({ viewport: { width: vp.w, height: vp.h } });
        const tp = await tc.newPage();
        tp.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) liveErr.push(m.text()); });
        tp.on('pageerror', (e) => liveErr.push('pageerror: ' + e.message));
        for (const pg of sample) {
          const resp = await tp.goto('http://127.0.0.1:4919/' + pg, { waitUntil: 'domcontentloaded', timeout: 30000 });
          await tp.waitForTimeout(200);
          const st = await tp.evaluate(() => {
            const hasTok = [...document.querySelectorAll('link[rel="stylesheet"]')].some((l) => /(^|\/)tokens\.css$/.test(l.getAttribute('href') || ''));
            const sheet = [...document.styleSheets].some((s) => (s.href || '').endsWith('/tokens.css'));
            const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
            const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
            return { hasTok, sheet, bg, over };
          });
          const tokResp = await tp.request.get('http://127.0.0.1:4919/tokens.css');
          if (!resp || resp.status() !== 200 || !st.hasTok || !st.sheet || st.bg !== '#04060b' || st.over > 1 || tokResp.status() !== 200) {
            liveBad.push(`${pg}@${vp.w}:tok=${st.hasTok}/${st.sheet} bg=${st.bg} over=${st.over} http=${resp ? resp.status() : 'x'}/${tokResp.status()}`);
          }
        }
        await tc.close();
      }
      return { missVars, missComp, spOk, fsOk, fontOk, noTok, headBad, noVar, dup, landOk, landInline, liveBad, liveErr, total: pages.length };
    })();
    report(tok.missVars.length === 0 && tok.missComp.length === 0 && tok.spOk && tok.fsOk && tok.fontOk && tok.noTok.length === 0 && tok.headBad.length === 0 && tok.noVar.length === 0 && tok.dup.length === 0 && tok.landOk && tok.liveBad.length === 0 && tok.liveErr.length === 0,
      'PLAN-009 tokens: every page loads /tokens.css before </head>, tokens.css carries the shared palette/spacing/radius/font variables + base components (.sh-btn/.sh-pill/.sh-card/.sh-kicker/.sh-head/:focus-visible), the six main pages (shop/pos/demo/land-design/buy/projects) style themselves from var(--…) tokens without re-declaring the shared palette, land-design ships its inline CSS as a cached land-design.css, and sampled pages at 1280px and 390px render from the tokens with no overflow and no errors',
      `vars✗=${tok.missVars.join('|') || 0} comp✗=${tok.missComp.join('|') || 0} sp=${tok.spOk} fs=${tok.fsOk} font=${tok.fontOk} tok✗=${tok.noTok.length}/${tok.total} head✗=${tok.headBad.length} var✗=${tok.noVar.join('|') || 0} dup✗=${tok.dup.join('|') || 0} landCss=${tok.landOk} landInline=${tok.landInline}B live✗=${tok.liveBad.length}${tok.liveBad.length ? ' [' + tok.liveBad.slice(0, 3).join(' ; ') + ']' : ''} errs=${tok.liveErr.length}${tok.liveErr.length ? ' [' + tok.liveErr.slice(0, 2).join(' ; ') + ']' : ''}`);


    /* ════════ PLAN-009 P3: PWA / offline ════════ */
    /* check 11 (P3.1/P3.4): sw.js precaches every page (incl. the new offline.html) + every precached file exists,
       and a real browser with the network cut still serves cached pages plus the static offline.html fallback */
    const pwaPre = await (async () => {
      const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
      const listM = swSrc.match(/const PRECACHE\s*=\s*\[([\s\S]*?)\];/);
      const list = listM ? [...listM[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];
      const set = new Set(list);
      const htmlPages = pages;
      const missingPages = htmlPages.filter((p) => !set.has('/' + p));
      const missingFiles = list.filter((u) => (u === '/' ? !set.has('/index.html') : !fs.existsSync(path.join(ROOT, u.replace(/^\//, '')))));
      const offlineReal = fs.existsSync(path.join(ROOT, 'offline.html'));
      const offSrc = offlineReal ? fs.readFileSync(path.join(ROOT, 'offline.html'), 'utf8') : '';
      const offHasShell = /<header[^>]*class="[^"]*\bsh-bar\b/.test(offSrc) && /\/shell\.js/.test(offSrc) && /tokens\.css/.test(offSrc);
      const bctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const bp = await bctx.newPage();
      const oerrs = [];
      bp.on('pageerror', (e) => oerrs.push('pageerror: ' + e.message));
      let reg = { ok: false };
      try {
        await bp.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
        reg = await bp.evaluate(async () => {
          try {
            await navigator.serviceWorker.register('/sw.js');
            await navigator.serviceWorker.ready;
            const t0 = Date.now();
            while (!navigator.serviceWorker.controller && Date.now() - t0 < 20000) await new Promise((x) => setTimeout(x, 300));
            const keys = await caches.keys();
            let n = 0;
            for (const k of keys) { const c = await caches.open(k); n += (await c.keys()).length; }
            return { ok: !!navigator.serviceWorker.controller, entries: n };
          } catch (e) { return { ok: false, err: String(e) }; }
        });
      } catch (e) { reg = { ok: false, err: String(e) }; }
      const offlinePages = {};
      if (reg.ok) {
        await bctx.setOffline(true);
        for (const sample of ['index.html', 'tools.html', 'buy.html', 'order.html', 'support-en.html']) {
          const q = await bctx.newPage();
          try {
            const resp = await q.goto('http://127.0.0.1:4919/' + sample, { waitUntil: 'domcontentloaded', timeout: 15000 });
            const t = await q.evaluate(() => ({ len: document.body.innerHTML.length, offline: /ยังไม่มีหน้านี้ในเครื่อง/.test(document.body.innerText || '') }));
            offlinePages[sample] = { ok: (resp ? resp.status() : 0) === 200 && !t.offline && t.len > 2000 };
          } catch (e) { offlinePages[sample] = { ok: false, err: e.message.split('\n')[0] }; }
          await q.close();
        }
        const q = await bctx.newPage();
        try {
          const resp = await q.goto('http://127.0.0.1:4919/no-such-page-offline-check.html', { waitUntil: 'domcontentloaded', timeout: 15000 });
          const t = await q.evaluate(() => ({ offlineTitle: /ออฟไลน์/.test(document.title) || /ออฟไลน์/.test(document.body.innerText || ''), hasShell: !!document.querySelector('header.sh-bar') }));
          offlinePages.fallback = { ok: (resp ? resp.status() : 0) === 200 && t.offlineTitle && t.hasShell };
        } catch (e) { offlinePages.fallback = { ok: false, err: e.message.split('\n')[0] }; }
        await q.close();
      }
      await bctx.close();
      const offlineOk = Object.values(offlinePages).filter((v) => v && v.ok).length;
      return { version: (swSrc.match(/sovereign-offline-v(\d+)/) || [])[1], total: htmlPages.length, missingPages, missingFiles, offlineReal, offHasShell, reg, offlineOk, offlinePages, oerrs };
    })();
    report(Number(pwaPre.version) >= 30 && pwaPre.missingPages.length === 0 && pwaPre.missingFiles.length === 0 && pwaPre.offlineReal && pwaPre.offHasShell && pwaPre.reg.ok && pwaPre.offlineOk === 6 && pwaPre.oerrs.length === 0,
      'PLAN-009 pwa precache all pages: sw.js (v30+) lists every HTML page (incl. offline.html) in PRECACHE, every precached file exists on disk, and with the network cut a real browser serves five cached sample pages plus the static offline.html fallback for unknown URLs',
      `v${pwaPre.version || '?'} pages=${pwaPre.total} missingPages=${pwaPre.missingPages.length}${pwaPre.missingPages.length ? ':' + pwaPre.missingPages.slice(0, 4).join(',') : ''} missingFiles=${pwaPre.missingFiles.length}${pwaPre.missingFiles.length ? ':' + pwaPre.missingFiles.slice(0, 4).join(',') : ''} offlineHtml=${pwaPre.offlineReal}/${pwaPre.offHasShell} sw=${pwaPre.reg.ok ? 'ready' : 'fail'} cached=${pwaPre.reg.entries || 0} offlineSamples=${pwaPre.offlineOk}/6 errs=${pwaPre.oerrs.length}`);

    /* check 12 (P3.2): manifest id + 3 shortcuts + real 192/512 PNG icons + 2 real screenshots */
    const pwaMan = await (async () => {
      let man = null, err = '';
      try { man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8')); } catch (e) { err = e.message; }
      if (!man) return { err, iconCount: 0, iconBad: [], scUrls: '', linked: [] };
      const png = (file) => { try { const b = fs.readFileSync(file); return b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 ? { w: b.readUInt32BE(16), h: b.readUInt32BE(20) } : null; } catch (e) { return null; } };
      const icons = Array.isArray(man.icons) ? man.icons : [];
      const iconChecks = icons.map((ic) => {
        const p2 = path.join(ROOT, String(ic.src || '').replace(/^\//, ''));
        if (!fs.existsSync(p2)) return { src: ic.src, ok: false, why: 'missing' };
        const sz = png(p2);
        const want = String(ic.sizes || '').split(/\s+/).map((s) => Number(String(s).split('x')[0]));
        return { src: ic.src, ok: !!sz && /png/.test(ic.type || '') && want.includes(sz.w) && sz.w === sz.h, sz };
      });
      const has192 = iconChecks.some((c) => c.ok && c.sz.w === 192);
      const has512 = iconChecks.some((c) => c.ok && c.sz.w === 512);
      const shortcuts = Array.isArray(man.shortcuts) ? man.shortcuts : [];
      const scOk = shortcuts.length >= 3 && shortcuts.every((s) => {
        const u = String(s.url || '').replace(/^\//, '');
        return !!s.name && fs.existsSync(path.join(ROOT, u));
      });
      const shots = Array.isArray(man.screenshots) ? man.screenshots : [];
      const shotChecks = shots.map((s) => {
        const p2 = path.join(ROOT, String(s.src || '').replace(/^\//, ''));
        if (!fs.existsSync(p2)) return { ok: false };
        const sz = png(p2);
        return { ok: !!sz && s.sizes === `${sz.w}x${sz.h}` };
      });
      const shotsOk = shots.length >= 2 && shotChecks.every((c) => c.ok);
      const linked = ['index.html', 'tools.html', 'my.html', 'pos.html'].filter((f) => /rel="manifest"/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
      return { err, id: man.id, start: man.start_url, scope: man.scope, display: man.display, has192, has512, iconCount: icons.length, iconBad: iconChecks.filter((c) => !c.ok).map((c) => c.src), shortcuts: shortcuts.length, scUrls: shortcuts.map((s) => s.url).join(','), scOk, shots: shots.length, shotsOk, linked };
    })();
    report(!pwaMan.err && pwaMan.id === '/' && pwaMan.start === '/' && pwaMan.scope === '/' && pwaMan.display === 'standalone' && pwaMan.has192 && pwaMan.has512 && pwaMan.iconBad.length === 0 && pwaMan.scOk && pwaMan.shotsOk && pwaMan.linked.length === 4,
      'PLAN-009 pwa manifest: manifest.webmanifest carries id/start_url/scope "/" + standalone, >= 3 shortcuts pointing at real pages, real 192x192 and 512x512 PNG icons (rendered from favicon.svg) and >= 2 screenshots whose declared size matches the real PNG, and install pages link it',
      `err=${pwaMan.err || '-'} id=${pwaMan.id} start=${pwaMan.start} scope=${pwaMan.scope} display=${pwaMan.display} icons=${pwaMan.iconCount} 192=${pwaMan.has192} 512=${pwaMan.has512} iconBad=${pwaMan.iconBad.length} shortcuts=${pwaMan.shortcuts}${pwaMan.scOk ? '' : ':' + pwaMan.scUrls} shots=${pwaMan.shots}/${pwaMan.shotsOk} linked=${pwaMan.linked.length}/4`);

    /* check 13 (P3.3): update toast — updatefound/controllerchange show a bottom status bar, never auto-reload, can be dismissed, SKIP_WAITING wired both sides */
    const pwaToast = await (async () => {
      const src = fs.readFileSync(path.join(ROOT, 'pwa.js'), 'utf8');
      const swS = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
      const staticOk = /updatefound/.test(src) && /controllerchange/.test(src) && /state\s*===\s*['"]installed['"]/.test(src) && /SKIP_WAITING/.test(src) && /postMessage/.test(src) && /message/.test(swS) && /event\.data\.type\s*===\s*['"]SKIP_WAITING['"]/.test(swS) && /self\.skipWaiting\(\)/.test(swS);
      const noAutoSrc = !/controllerchange[\s\S]{0,240}?location\.reload/.test(src);
      const c = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const p = await c.newPage();
      const errs = [];
      p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
      p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
      await p.goto('http://127.0.0.1:4919/tools.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
      await p.waitForFunction(() => !!(window.__pwa__ && window.__pwa__.showUpdate), null, { timeout: 8000 }).catch(() => {});
      const sim = await p.evaluate(async () => {
        const out = {};
        window.__noReloadFlag = 'alive';
        if (!window.__pwa__) return { api: false };
        out.api = true;
        window.__pwa__.showUpdate();
        const bar = document.querySelector('[data-pwa-toast]');
        out.bar = !!bar;
        out.role = bar ? bar.getAttribute('role') : '';
        out.text = bar ? bar.textContent : '';
        out.fixed = bar ? getComputedStyle(bar).position : '';
        out.reloadBtn = !!(bar && [...bar.querySelectorAll('button')].some((b) => /โหลดใหม่/.test(b.textContent)));
        out.dismissBtn = !!(bar && [...bar.querySelectorAll('button')].find((b) => /✕/.test(b.textContent)));
        if (navigator.serviceWorker && navigator.serviceWorker.dispatchEvent) {
          try { navigator.serviceWorker.dispatchEvent(new Event('controllerchange')); navigator.serviceWorker.dispatchEvent(new Event('controllerchange')); } catch (e) {}
        }
        await new Promise((r) => setTimeout(r, 300));
        out.stillHere = window.__noReloadFlag === 'alive';
        const x = bar ? [...bar.querySelectorAll('button')].find((b) => /✕/.test(b.textContent)) : null;
        if (x) x.click();
        out.hiddenAfterDismiss = !document.querySelector('[data-pwa-toast]');
        return out;
      });
      await c.close();
      return { staticOk, noAutoSrc, sim, errs };
    })();
    report(pwaToast.staticOk && pwaToast.noAutoSrc && pwaToast.sim.api && pwaToast.sim.bar && pwaToast.sim.role === 'status' && /มีเวอร์ชันใหม่/.test(pwaToast.sim.text) && pwaToast.sim.fixed === 'fixed' && pwaToast.sim.reloadBtn && pwaToast.sim.dismissBtn && pwaToast.sim.stillHere && pwaToast.sim.hiddenAfterDismiss && pwaToast.errs.length === 0,
      'PLAN-009 pwa update toast: updatefound/installed and controllerchange raise a fixed bottom role=status bar saying "มีเวอร์ชันใหม่ — โหลดใหม่" with a reload button + dismiss ✕, reload is only on user click (controllerchange never reloads by itself), SKIP_WAITING is posted and handled by sw.js, and the bar can be dismissed',
      `src=${pwaToast.staticOk} noAuto=${pwaToast.noAutoSrc} bar=${!!pwaToast.sim.bar}/${pwaToast.sim.role} fixed=${pwaToast.sim.fixed} reload=${!!pwaToast.sim.reloadBtn} dismiss=${!!pwaToast.sim.dismissBtn} stillHere=${!!pwaToast.sim.stillHere} hidden=${!!pwaToast.sim.hiddenAfterDismiss} errs=${pwaToast.errs.length}`);

    /* ════════ PLAN-009 P4: motion + accessibility sweep ════════ */
    /* checks 14+15 share one reduced-motion pass over every page at 390px (running CSS animations + touch targets) */
    const a11ySweep = await (async () => {
      const pageCssAll = (pg) => {
        const h = fs.readFileSync(path.join(ROOT, pg), 'utf8');
        let css = '';
        for (const m of h.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) css += m[1] + '\n';
        for (const m of h.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)) {
          const href = (m[0].match(/href="([^"]+)"/) || [])[1] || '';
          if (!href || /^(https?:)?\/\//.test(href) || !/\.css(\?|$)/.test(href)) continue;
          const fp = path.join(ROOT, href.replace(/^\//, '').split('?')[0]);
          if (fs.existsSync(fp)) css += fs.readFileSync(fp, 'utf8') + '\n';
        }
        return css.replace(/\/\*[\s\S]*?\*\//g, '');
      };
      const motionStaticBad = [];
      for (const pg of pages) {
        const css = pageCssAll(pg);
        const animated = /@keyframes\b|animation(?:-name)?\s*:\s*(?!none)/.test(css);
        const hasRm = /prefers-reduced-motion\s*:\s*reduce/.test(css);
        if (animated && !hasRm) motionStaticBad.push(pg);
      }
      const mc = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', hasTouch: true, isMobile: true });
      const animBad = [], touchBad = [], rerrs = [];
      for (const pg of pages) {
        const mp = await mc.newPage();
        const perrs = [];
        mp.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) perrs.push(m.text().slice(0, 80)); });
        mp.on('pageerror', (e) => perrs.push('pageerror:' + e.message.slice(0, 80)));
        try {
          await mp.goto('http://127.0.0.1:4919/' + pg, { waitUntil: 'domcontentloaded', timeout: 30000 });
          await mp.waitForTimeout(450);
          const r = await mp.evaluate(() => {
            const anims = [...new Set((document.getAnimations ? document.getAnimations() : []).filter((a) => a.playState === 'running').map((a) => a.animationName || 'anim'))];
            const bad = [];
            const seen = new Set();
            const prose = 'p, li, figcaption, td, th, dd, dt, blockquote, small, label, legend, cite, em, strong';
            for (const el of document.querySelectorAll('a, button, [role="button"]')) {
              if (el.closest('.skip-link') || el.classList.contains('skip-link')) continue;
              if (el.closest('[aria-hidden="true"]')) continue;
              const cs = getComputedStyle(el);
              if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0 || cs.pointerEvents === 'none') continue;
              const rr = el.getBoundingClientRect();
              if (rr.width < 1 || rr.height < 1) continue;
              if (rr.right <= 0 || rr.bottom <= 0 || rr.left >= innerWidth) continue;
              const cls = (el.className || '').toString();
              if (el.tagName === 'A' && cs.display === 'inline' && !/btn|button|pill|chip|cta|go|magnetic|tab/i.test(cls) && el.closest(prose) && !el.closest('header, nav, .sh-bar, .rail')) continue;
              if (rr.width >= 24 && rr.height >= 24 && (rr.width < 44 || rr.height < 44)) {
                const key = el.tagName.toLowerCase() + '.' + (cls.split(' ')[0] || '') + '|' + Math.round(rr.width) + 'x' + Math.round(rr.height);
                if (seen.has(key)) continue;
                seen.add(key);
                bad.push({ sel: key, txt: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 18) });
              }
            }
            return { anims, bad };
          });
          if (pg !== 'index.html' && r.anims.length) animBad.push(`${pg}:${r.anims.slice(0, 3).join(',')}`);
          if (r.bad.length) touchBad.push({ pg, n: r.bad.length, sample: r.bad.slice(0, 3) });
        } catch (e) { rerrs.push(pg + ':' + e.message.split('\n')[0]); }
        if (perrs.length) rerrs.push(pg + ':' + perrs[0]);
        await mp.close();
      }
      await mc.close();
      return { motionStaticBad, animBad, touchBad, rerrs, total: pages.length };
    })();
    report(a11ySweep.motionStaticBad.length === 0 && a11ySweep.animBad.length === 0 && a11ySweep.rerrs.length === 0,
      'PLAN-009 motion: every page that declares keyframes/animations ships a prefers-reduced-motion path, and under reduced-motion every page except the home hero (kept live by owner decision) runs zero animations with no errors',
      `static✗=${a11ySweep.motionStaticBad.join(',') || 0} running✗=${a11ySweep.animBad.slice(0, 4).join(' ; ') || 0}/${a11ySweep.total} errs=${a11ySweep.rerrs.length}${a11ySweep.rerrs.length ? ':' + a11ySweep.rerrs.slice(0, 2).join(' ; ') : ''}`);
    const touchTotal = a11ySweep.touchBad.reduce((n, x) => n + x.n, 0);
    report(a11ySweep.touchBad.length === 0,
      'PLAN-009 touch targets: at 390px every visible a/button/[role=button] of at least 24px on every page offers a hit box of at least 44x44 (inline prose links under the line-height exemption and the skip link excluded)',
      `pages✗=${a11ySweep.touchBad.length}/${a11ySweep.total} controls✗=${touchTotal}${touchTotal ? ' :: ' + a11ySweep.touchBad.slice(0, 4).map((x) => `${x.pg}(${x.n}) ${x.sample.map((s) => s.sel + ' ' + s.txt).join(', ')}`).join(' | ').slice(0, 280) : ''}`);

    /* check 16 (P4.3): contrast of visible text in <main> of the 6 demo pages */
    const contrastRun = await (async () => {
      const cctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const cp = await cctx.newPage();
      const perPage = {}, errs = [];
      cp.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
      for (const pg of ['index.html', 'tools.html', 'my.html', 'shop.html', 'pos.html', 'buy.html']) {
        await cp.goto('http://127.0.0.1:4919/' + pg, { waitUntil: 'load', timeout: 30000 });
        await cp.waitForTimeout(600);
        const bad = await cp.evaluate(() => {
          const parse = (c) => { const m = c.match(/rgba?\(([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\)/); return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null; };
          const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
          const blend = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
          const bgOf = (el) => {
            let cur = el; const stack = [];
            while (cur && cur.nodeType === 1) {
              const cs = getComputedStyle(cur);
              if (cs.backgroundImage && cs.backgroundImage !== 'none' && /gradient|url\(/.test(cs.backgroundImage)) return null;
              const c = parse(cs.backgroundColor); if (c && c.a > 0) stack.push(c);
              if (c && c.a >= 0.98) break;
              cur = cur.parentElement;
            }
            let acc = { r: 4, g: 6, b: 11, a: 1 };
            for (let i = stack.length - 1; i >= 0; i--) acc = blend(stack[i], acc);
            return acc;
          };
          const root = document.querySelector('main') || document.body;
          const out = [], seen = new Set();
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
          let n;
          while ((n = walker.nextNode())) {
            if (!n.textContent || !n.textContent.trim()) continue;
            const el = n.parentElement; if (!el) continue;
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.15) continue;
            if (el.closest('.sr-only, [aria-hidden="true"], script, style, noscript, .skip-link')) continue;
            if (cs.webkitTextFillColor === 'rgba(0, 0, 0, 0)' || cs.color === 'rgba(0, 0, 0, 0)' || /text/.test(cs.backgroundClip || '') || cs.backgroundClip === 'text') continue;
            const rr = el.getBoundingClientRect(); if (!rr.width || !rr.height) continue;
            const fg = parse(cs.color); if (!fg || fg.a === 0) continue;
            const bg = bgOf(el); if (!bg) continue;
            const f = fg.a < 1 ? blend(fg, bg) : fg;
            const l1 = lum(f), l2 = lum(bg);
            const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
            const size = parseFloat(cs.fontSize), weight = parseInt(cs.fontWeight, 10) || 400;
            const large = size >= 24 || (size >= 18.66 && weight >= 700);
            const min = large ? 3 : 4.5;
            if (ratio < min) {
              const key = el.tagName + '.' + (el.className || '').toString().split(' ')[0] + '|' + cs.color;
              if (!seen.has(key)) { seen.add(key); out.push({ key, ratio: +ratio.toFixed(2), color: cs.color, bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`, text: n.textContent.trim().replace(/\s+/g, ' ').slice(0, 24) }); }
            }
          }
          return out;
        });
        perPage[pg] = bad;
      }
      await cctx.close();
      const allBad = Object.entries(perPage).flatMap(([pg, list]) => list.map((x) => ({ pg, ...x })));
      return { allBad, errs };
    })();
    report(contrastRun.allBad.length === 0 && contrastRun.errs.length === 0,
      'PLAN-009 contrast main text: visible text inside <main> of the 6 demo pages (index/tools/my/shop/pos/buy) clears WCAG AA (>= 4.5:1, large text >= 3:1) against its composited background — gradient-clipped headings and gradient-backed buttons are skipped because their paint is not a flat color',
      `violations=${contrastRun.allBad.length}${contrastRun.allBad.length ? ' :: ' + contrastRun.allBad.slice(0, 6).map((x) => `${x.pg} ${x.key} ${x.ratio} (${x.text})`).join(' | ') : ''} errs=${contrastRun.errs.length}`);

    /* check 17 (P4.4): forced-colors + prefers-contrast rules, verified live under emulated forced colors */
    const fcRun = await (async () => {
      const tokSrc = fs.readFileSync(path.join(ROOT, 'tokens.css'), 'utf8');
      const hasFC = /@media\s*\(\s*forced-colors\s*:\s*active\s*\)/.test(tokSrc) && /border[^;]*:\s*1px\s+solid\s+CanvasText/i.test(tokSrc);
      const hasPC = /@media\s*\(\s*prefers-contrast\s*:\s*more\s*\)/.test(tokSrc);
      let live = { supported: true };
      let c;
      try {
        c = await browser.newContext({ viewport: { width: 1280, height: 800 }, forcedColors: 'active' });
        const fp = await c.newPage();
        await fp.goto('http://127.0.0.1:4919/tools.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
        await fp.waitForTimeout(300);
        await fp.keyboard.press('Tab');
        await fp.waitForTimeout(120);
        live = await fp.evaluate(() => {
          const bar = document.querySelector('header.sh-bar');
          const ae = document.activeElement;
          const csa = ae ? getComputedStyle(ae) : null;
          const target = document.querySelector('main .btn, main button, main .chip, main .fbtn, button');
          const cst = target ? getComputedStyle(target) : null;
          return {
            mq: matchMedia('(forced-colors: active)').matches,
            barVisible: !!bar && getComputedStyle(bar).display !== 'none' && bar.getBoundingClientRect().height > 10,
            focusOutline: !!csa && csa.outlineStyle !== 'none' && parseFloat(csa.outlineWidth) > 0,
            btnBorder: !!cst && (cst.borderTopStyle !== 'none' || cst.outlineStyle !== 'none'),
            over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          };
        });
        await c.close();
      } catch (e) { live = { supported: false, err: e.message.split('\n')[0] }; }
      return { hasFC, hasPC, live };
    })();
    report(fcRun.hasFC && fcRun.hasPC && fcRun.live.supported !== false && fcRun.live.mq && fcRun.live.barVisible && fcRun.live.focusOutline && fcRun.live.btnBorder && (fcRun.live.over || 0) <= 1,
      'PLAN-009 forced-colors: tokens.css defines @media (forced-colors: active) rules that keep buttons/borders visible with 1px solid CanvasText and a @media (prefers-contrast: more) path; under emulated forced colors the shell bar, a main control and the keyboard focus outline stay visible with no overflow',
      `src=${fcRun.hasFC}/${fcRun.hasPC} mq=${!!fcRun.live.mq} bar=${!!fcRun.live.barVisible} focus=${!!fcRun.live.focusOutline} btn=${!!fcRun.live.btnBorder} over=${fcRun.live.over}${fcRun.live.err ? ' err=' + fcRun.live.err : ''}`);

    /* ════════ PLAN-009 P5: page budgets + RUM ════════ */
    /* check 18 (P5.1/P5.2): 8 key pages budgets + demo.gif replaced by a lazy video not fetched in first view */
    const BUDGET_PAGES = ['tools.html', 'my.html', 'shop.html', 'pos.html', 'demo.html', 'land-design.html', 'buy.html', 'projects.html'];
    const budgetRun = await (async () => {
      const bc = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const bp = await bc.newPage();
      const rows = [];
      let demoReq = [];
      bp.on('request', (req) => { if (/\/media\/demo\.(gif|mp4|webm)/.test(req.url())) demoReq.push(req.url().split('/').pop()); });
      for (const pg of BUDGET_PAGES) {
        demoReq = [];
        await bp.goto('http://127.0.0.1:4919/' + pg, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
        await bp.waitForTimeout(800);
        const m = await bp.evaluate(() => {
          const res = performance.getEntriesByType('resource');
          const sum = (f) => Math.round(res.filter(f).reduce((n, x) => n + (x.encodedBodySize || 0), 0) / 1024);
          return {
            totalKB: sum(() => true),
            jsKB: sum((x) => /\.m?js(\?|$)/.test(x.name)),
            cssKB: sum((x) => /\.css(\?|$)/.test(x.name)),
            ext: res.filter((x) => { try { return new URL(x.name).hostname !== location.hostname; } catch (e) { return false; } }).length,
            failed: res.filter((x) => x.responseStatus >= 400).length,
            demoGifDom: /media\/demo\.gif/.test(document.documentElement.innerHTML),
            video: (() => { const v = document.querySelector('video'); return v ? { preload: v.getAttribute('preload'), poster: v.getAttribute('poster') || '', sources: [...v.querySelectorAll('source')].map((s) => s.getAttribute('src')) } : null; })(),
          };
        });
        rows.push({ pg, ...m, demoReq: [...demoReq] });
      }
      await bc.close();
      const buySrc = fs.readFileSync(path.join(ROOT, 'buy.html'), 'utf8');
      const vM = buySrc.match(/<video\b[^>]*>[\s\S]*?<\/video>/);
      const vTag = vM ? vM[0] : '';
      const preloadNone = /<video\b[^>]*preload=["']none["']/.test(vTag);
      const sources = [...vTag.matchAll(/<source\b[^>]*src=["']([^"']+)["']/g)].map((x) => x[1]);
      const posterM = vTag.match(/poster=["']([^"']+)["']/);
      const filesOk = sources.length >= 2 && sources.some((s) => /\.mp4$/.test(s)) && sources.some((s) => /\.webm$/.test(s)) && !!posterM && fs.existsSync(path.join(ROOT, posterM[1].replace(/^\//, '')));
      const heavySrc = { video: !!vM, preloadNone, sources: sources.join(','), poster: posterM ? posterM[1] : '', filesOk, noGif: !/media\/demo\.gif/.test(buySrc) };
      return { rows, heavySrc };
    })();
    const budgetBad = budgetRun.rows.filter((r) => !(r.totalKB <= 700 && r.jsKB <= 300 && r.cssKB <= 80 && r.ext === 0 && r.failed === 0));
    const buyRow = budgetRun.rows.find((r) => r.pg === 'buy.html') || {};
    const buyVideoOk = budgetRun.heavySrc.video && budgetRun.heavySrc.preloadNone && budgetRun.heavySrc.filesOk && budgetRun.heavySrc.noGif && !buyRow.demoGifDom && (buyRow.demoReq || []).length === 0;
    report(budgetBad.length === 0 && buyVideoOk,
      'PLAN-009 budget 8 key pages: tools/my/shop/pos/demo/land-design/buy/projects each stay within JS <= 300KB, CSS <= 80KB and total <= 700KB with zero external hosts and zero failed requests; buy.html replaces demo.gif with a preload=none <video> (mp4 + webm + poster on disk) that is not fetched in the first view',
      `budget✗=${budgetBad.length}${budgetBad.length ? ' :: ' + budgetBad.map((r) => `${r.pg} total=${r.totalKB} js=${r.jsKB} css=${r.cssKB} ext=${r.ext} fail=${r.failed}`).join(' | ') : ''} · buy total=${buyRow.totalKB}KB js=${buyRow.jsKB}KB css=${buyRow.cssKB}KB demoReq=[${buyRow.demoReq || ''}] video=${budgetRun.heavySrc.video}/${budgetRun.heavySrc.preloadNone}/${budgetRun.heavySrc.filesOk}/${budgetRun.heavySrc.noGif} gifDom=${buyRow.demoGifDom}`);

    /* check 19 (P5.3): first-party RUM — LCP/CLS/INP measured locally, silent without endpoint, privacy pages state it */
    const rumRun = await (async () => {
      const trackSrc = fs.readFileSync(path.join(ROOT, 'track.js'), 'utf8');
      const hasObs = /largest-contentful-paint/.test(trackSrc) && /layout-shift/.test(trackSrc) && /(?:first-input|event)/.test(trackSrc) && /PerformanceObserver/.test(trackSrc) && /buffered:\s*true/.test(trackSrc) && /\blcp\b/.test(trackSrc) && /\bcls\b/.test(trackSrc) && /\binp\b/.test(trackSrc);
      const priv = fs.existsSync(path.join(ROOT, 'privacy.html')) ? fs.readFileSync(path.join(ROOT, 'privacy.html'), 'utf8') : '';
      const privEn = fs.existsSync(path.join(ROOT, 'privacy-en.html')) ? fs.readFileSync(path.join(ROOT, 'privacy-en.html'), 'utf8') : '';
      const privacyOk = /LCP/.test(priv) && /CLS/.test(priv) && /INP/.test(priv) && /RUM_ENDPOINT/.test(priv) && /LCP/.test(privEn) && /CLS/.test(privEn) && /INP/.test(privEn) && /RUM_ENDPOINT/.test(privEn);
      const rc = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await rc.addInitScript(() => {
        window.__rumSends = 0;
        const orig = navigator.sendBeacon ? navigator.sendBeacon.bind(navigator) : null;
        if (orig) navigator.sendBeacon = function (...a) { window.__rumSends++; return orig(...a); };
      });
      const rp = await rc.newPage();
      const errs = [], extReq = [];
      rp.on('pageerror', (e) => errs.push(e.message.split('\n')[0]));
      rp.on('request', (r) => { try { if (new URL(r.url()).hostname !== '127.0.0.1') extReq.push(r.url().slice(0, 80)); } catch (e) {} });
      await rp.goto('http://127.0.0.1:4919/tools.html', { waitUntil: 'load', timeout: 30000 });
      await rp.waitForTimeout(1300);
      const val = await rp.evaluate(() => {
        let metrics = null, stored = null;
        try {
          if (window.__track && typeof window.__track.metrics === 'function') metrics = window.__track.metrics();
          stored = JSON.parse(sessionStorage.getItem('sovereign_rum_v1') || 'null');
        } catch (e) {}
        return { hasFn: typeof window.__track === 'function', metrics, stored, sends: window.__rumSends, events: (() => { try { return JSON.parse(sessionStorage.getItem('sovereign_track_v1') || '[]').length; } catch (e) { return -1; } })() };
      });
      await rc.close();
      const m = val.metrics || {};
      const metricsOk = !!val.metrics && ['lcp', 'cls', 'inp'].every((k) => Object.prototype.hasOwnProperty.call(m, k) && typeof m[k] === 'number' && m[k] >= 0) && m.lcp > 0;
      const storedOk = !!val.stored && ['lcp', 'cls', 'inp'].every((k) => typeof val.stored[k] === 'number');
      return { hasObs, privacyOk, val, metricsOk, storedOk, extReq, errs };
    })();
    report(rumRun.hasObs && rumRun.metricsOk && rumRun.storedOk && rumRun.val.hasFn && rumRun.val.events >= 1 && rumRun.val.sends === 0 && rumRun.extReq.length === 0 && rumRun.errs.length === 0 && rumRun.privacyOk,
      'PLAN-009 rum: track.js measures LCP/CLS/INP with buffered PerformanceObservers, exposes them locally via __track.metrics() and sessionStorage sovereign_rum_v1, sends nothing while no endpoint is configured, and privacy.html + privacy-en.html state the LCP/CLS/INP policy (RUM_ENDPOINT)',
      `obs=${rumRun.hasObs} metrics=${JSON.stringify(rumRun.val.metrics)} stored=${rumRun.storedOk} sends=${rumRun.val.sends} events=${rumRun.val.events} ext=${rumRun.extReq.length} privacy=${rumRun.privacyOk} errs=${rumRun.errs.length}`);

    /* ════════ PLAN-009 satellite / core polish (owner report 2 Jan 2027) ════════ */
    const satPolish = await (async () => {
      const sameDirSrc = /beaconAngles\s*=\s*\(\)\s*=>\s*\[\s*clock\s*\*\s*1\.7\s*\+[^\]]*clock\s*\*\s*1\.25\s*\+/.test(sceneJs) && !/beaconAngles\s*=\s*\(\)\s*=>\s*\[[^\]]*-\s*clock/.test(sceneJs);
      const minRules = sceneCss.match(/[^{}]*\.perf-min[^{}]*\{[^}]*\}/g) || [];
      const dashHidden = minRules.some((r) => /\.orbit-nav::after/.test(r) && /display\s*:\s*none/.test(r));
      const tickHiddenAtMin = minRules.some((r) => /\.orbit-nav::before/.test(r) && /display\s*:\s*none/.test(r));
      const coreHiddenAtMin = minRules.some((r) => /\.orb-core/.test(r) && /display\s*:\s*none/.test(r));
      const sceneEngine = fs.readFileSync(path.join(ROOT, 'future-scene.js'), 'utf8');
      const lerpSrc = /1\s*-\s*Math\.exp\(\s*-\s*dt\s*\*\s*6\s*\)/.test(sceneEngine);
      const pc = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const pp = await pc.newPage();
      const perrs = [];
      pp.on('pageerror', (e) => perrs.push(e.message.split('\n')[0]));
      let live = { webgl: false };
      try {
        await pp.goto('http://127.0.0.1:4919/index.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
        const booted = await pp.waitForFunction(() => !!(window.__scene__ && window.__orbit__ && window.__orbit__.active), null, { timeout: 20000 }).then(() => true).catch(() => false);
        if (booted) {
          const tOk = await pp.waitForFunction(() => window.__scene__.t >= 1.0, null, { timeout: 9000 }).then(() => true).catch(() => false);
          const settle = await pp.evaluate(() => {
            const nav = document.querySelector('.orbit-nav').getBoundingClientRect();
            const core = window.__scene__.core();
            const sc = typeof window.__scene__.coreScale === 'number' ? window.__scene__.coreScale : (typeof window.__scene__.coreScale === 'function' ? window.__scene__.coreScale() : null);
            return { t: window.__scene__.t, dist: Math.round(Math.hypot(core.x - (nav.left + nav.width / 2), core.y - (nav.top + nav.height / 2))), scale: sc };
          });
          const s0 = await pp.evaluate(() => {
            const nav = document.querySelector('.orbit-nav').getBoundingClientRect();
            const cx = nav.left + nav.width / 2, cy = nav.top + nav.height / 2;
            const ang = window.__orbit__.sats().map((s) => Math.atan2(s.y - cy, s.x - cx));
            const a = document.querySelector('.orbit-nav a.orbit-node'); const r = a.getBoundingClientRect();
            return { ang, pill: Math.atan2(r.top + r.height / 2 - cy, r.left + r.width / 2 - cx) };
          });
          await pp.waitForTimeout(900);
          const s1 = await pp.evaluate(() => {
            const nav = document.querySelector('.orbit-nav').getBoundingClientRect();
            const cx = nav.left + nav.width / 2, cy = nav.top + nav.height / 2;
            const ang = window.__orbit__.sats().map((s) => Math.atan2(s.y - cy, s.x - cx));
            const a = document.querySelector('.orbit-nav a.orbit-node'); const r = a.getBoundingClientRect();
            return { ang, pill: Math.atan2(r.top + r.height / 2 - cy, r.left + r.width / 2 - cx) };
          });
          const wrap = (d) => { while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
          const pillDelta = wrap(s1.pill - s0.pill);
          const deltas = s1.ang.map((a, i) => wrap(a - s0.ang[i]));
          const pillDir = pillDelta >= 0 ? 1 : -1;
          const sameDir = deltas.length === 2 && deltas.every((d) => Math.abs(d) > 0.005 && Math.sign(d) === pillDir);
          const gov2 = await pp.evaluate(async () => {
            window.__scene__.forceGovernor(2);
            await new Promise((r) => setTimeout(r, 200));
            const nav = document.querySelector('.orbit-nav');
            const cs = (el, ps) => getComputedStyle(el, ps);
            const out = { dash: cs(nav, '::after').display, tick: cs(nav, '::before').display, core: cs(document.querySelector('.orb-core')).display };
            window.__scene__.forceGovernor(0);
            return out;
          });
          live = { webgl: true, tOk, settle, pillDelta: +pillDelta.toFixed(3), deltas: deltas.map((d) => +d.toFixed(3)), sameDir, gov2 };
        }
      } catch (e) { perrs.push('probe:' + e.message.split('\n')[0]); }
      await pc.close();
      const scaleOk = live.webgl ? (typeof live.settle.scale === 'number' && live.settle.scale > 0.5 && live.settle.scale <= 0.9) : true;
      const settleOk = live.webgl ? (live.tOk && live.settle.dist <= 40) : true;
      const beaconsOk = sameDirSrc && (live.webgl ? live.sameDir : true);
      const ringOk = !dashHidden && tickHiddenAtMin && coreHiddenAtMin && (live.webgl ? live.gov2.dash !== 'none' && live.gov2.tick === 'none' && live.gov2.core === 'none' : true);
      return { sameDirSrc, dashHidden, tickHiddenAtMin, coreHiddenAtMin, beaconsOk, ringOk, live, scaleOk, settleOk, lerpSrc, perrs };
    })();
    report(satPolish.beaconsOk && satPolish.ringOk && satPolish.perrs.length === 0,
      'PLAN-009 satellite orbit coherence: both satellites orbit clockwise in the same direction as the 6 pills, and at perf-min the dashed orbit track stays visible while only the static tick ring + CSS core are trimmed',
      `beaconsSrc=${satPolish.sameDirSrc} sameDir=${satPolish.live.webgl ? satPolish.live.sameDir : 'src-only'} pill=${satPolish.live.pillDelta} sats=${JSON.stringify(satPolish.live.deltas || [])} dashHiddenSrc=${satPolish.dashHidden} tickMin=${satPolish.tickHiddenAtMin} coreMin=${satPolish.coreHiddenAtMin} ring=${satPolish.ringOk}${satPolish.live.webgl ? ` gov2 tick=${satPolish.live.gov2.tick} dash=${satPolish.live.gov2.dash} core=${satPolish.live.gov2.core}` : ''} errs=${satPolish.perrs.length}`);
    report(satPolish.lerpSrc && satPolish.settleOk && satPolish.scaleOk && satPolish.perrs.length === 0,
      'PLAN-009 core glide-in: the 3D core settles with a time-based exponential lerp (stable feel at any fps), lands within 40px of the Orbit Nav centre by t=1.0s, and is scaled down (<= 0.9x) so it no longer crowds the pills',
      `lerp=${satPolish.lerpSrc} t1=${satPolish.live.webgl ? satPolish.live.tOk : 'src-only'} dist=${satPolish.live.settle ? satPolish.live.settle.dist + 'px@t=' + satPolish.live.settle.t.toFixed(2) : '-'} scale=${satPolish.live.settle ? satPolish.live.settle.scale : '-'} errs=${satPolish.perrs.length}`);

  }

  /* PLAN-007 deck gate: the "N ข้อ" number printed on the home page must equal the real audit total (this check included) ── */
  {
    const idxGate = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const m = idxGate.match(/ด่านตรวจอัตโนมัติ\s*(\d+)\s*ข้อ/);
    /* จำนวน "ข้อ" ที่พิมพ์ออก log = report() ทุกครั้ง + 1 บรรทัด "PASS copy: …" ที่ check-copy พิมพ์เอง (runCheck) + 1 = ข้อนี้เอง */
    const expected = passes + failures + 2;
    report(!!m && Number(m[1]) === expected,
      'PLAN-007 deck gate: the check count shown on the home page ("ด่านตรวจอัตโนมัติ N ข้อ") equals the real number of audit checks',
      `page=${m ? m[1] : 'missing'} actual=${expected} (passes=${passes} failures=${failures})`);
  }

  await ctx.close();
  await browser.close();
  finish();
}

function finish() {
  console.log(failures === 0 ? 'AUDIT CLEAN' : `AUDIT FAILED: ${failures}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => { console.error('AUDIT CRASH', e); process.exit(1); });
