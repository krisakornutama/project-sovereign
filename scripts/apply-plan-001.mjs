// PLAN-001: สลับ Google Fonts CDN → /fonts/fonts.css (self-hosted) ในทุกหน้า HTML
// ทำงานกับทั้งไฟล์หลายบรรทัดและไฟล์ยุบบรรทัดเดียว (verify.html/pos.html/backup.html/media.html)
// ใช้ซ้ำได้ (idempotent) — ถ้าหน้าไหนมี /fonts/fonts.css แล้วจะข้าม
import fs from 'node:fs';

const PRELOAD = [
  '<link rel="preload" href="/fonts/IBMPlexSansThaiLooped-400-thai.woff2" as="font" type="font/woff2" crossorigin>',
  '<link rel="preload" href="/fonts/IBMPlexSansThaiLooped-400-latin.woff2" as="font" type="font/woff2" crossorigin>',
].join('\n');
const PRELOAD_PAGES = new Set(['index.html', 'demo.html', 'en.html']);
const CSS_LINK = '<link rel="stylesheet" href="/fonts/fonts.css">';

const files = fs.readdirSync('.').filter((f) => f.endsWith('.html'));
let changed = 0, skipped = 0, leftovers = 0;
for (const f of files) {
  let s = fs.readFileSync(f, 'utf8');
  if (s.includes('/fonts/fonts.css')) { skipped++; continue; }
  const hadGoogle = /fonts\.googleapis\.com|fonts\.gstatic\.com/.test(s);
  if (!hadGoogle) { skipped++; continue; }
  // ตัด <link> ของ Google ทุกตัว (preconnect / stylesheet) ด้วย regex — ปลอดภัยกับ head ที่ยุบเป็นบรรทัดเดียว
  // แทน stylesheet ของ Google ด้วย CSS ของเรา ณ ตำแหน่งนั้น (หรือหน้าแรกของ tag ที่เจอ)
  let inserted = false;
  s = s.replace(/<link[^>]*href="https:\/\/fonts\.googleapis\.com\/css2[^>]*>/g, () => {
    if (inserted) return '';
    inserted = true;
    return CSS_LINK + (PRELOAD_PAGES.has(f) ? '\n' + PRELOAD : '');
  });
  s = s.replace(/<link[^>]*rel="preconnect"[^>]*fonts\.g(?:oogleapis|static)\.com[^>]*>/g, '');
  if (!inserted) s = s.replace(/<\/head>/i, CSS_LINK + '</head>');
  if (/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(s)) leftovers++;
  fs.writeFileSync(f, s, 'utf8');
  changed++;
}
console.log(`OK: fonts swapped in ${changed} files, skipped ${skipped}, leftovers ${leftovers}`);
