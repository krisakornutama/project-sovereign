// ชั่วคราว (PLAN-001): ดาวน์โหลดฟอนต์จาก Google Fonts มาเก็บใน repo (OFL) — ลบได้หลังใช้งาน
// สร้าง fonts/fonts.css ที่ชี้ไฟล์ woff2 ในเครื่อง (เฉพาะ subset latin + thai)
import fs from 'node:fs';
import path from 'node:path';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const FAMILIES = [
  'family=IBM+Plex+Sans+Thai+Looped:wght@400;500;600;700',
  'family=JetBrains+Mono:wght@400;500;700',
  'family=Noto+Sans+Thai+Looped:wght@400;500;600;700',
];
const URL_ = 'https://fonts.googleapis.com/css2?' + FAMILIES.join('&') + '&display=swap';
const OUT = path.resolve('fonts');

const css = await (await fetch(URL_, { headers: { 'User-Agent': UA } })).text();
fs.mkdirSync(OUT, { recursive: true });

/* แยก @font-face แล้วเก็บเฉพาะ subset latin กับ thai */
const blocks = css.split('/*').slice(1).map((b) => '/*' + b);
const keep = [];
for (const block of blocks) {
  const subset = (block.match(/^\/\*\s*([a-z-]+)\s*\*\//) || [])[1];
  if (subset !== 'latin' && subset !== 'thai') continue;
  const family = /font-family:\s*'([^']+)'/.exec(block)?.[1] || 'font';
  const weight = /font-weight:\s*(\d+)/.exec(block)?.[1] || '400';
  const src = /src:\s*url\(([^)]+\.woff2)\)/.exec(block)?.[1];
  if (!src) continue;
  const safe = family.replace(/\s+/g, '');
  const file = `${safe}-${weight}-${subset}.woff2`;
  const buf = Buffer.from(await (await fetch(src, { headers: { 'User-Agent': UA } })).arrayBuffer());
  fs.writeFileSync(path.join(OUT, file), buf);
  const unicode = /unicode-range:\s*([^;]+);/.exec(block)?.[1] || '';
  keep.push(
    `/* ${family} ${weight} — subset: ${subset} (SIL OFL 1.1 — https://fonts.google.com/specimen/${safe.replace(/-/g, '+')}?query=${family.replace(/\s+/g, '+')}) */`,
    '@font-face {',
    `  font-family: '${family}';`,
    '  font-style: normal;',
    `  font-weight: ${weight};`,
    '  font-display: swap;',
    `  src: url('/fonts/${file}') format('woff2');`,
    unicode ? `  unicode-range: ${unicode};` : '',
    '}',
    ''
  );
}
fs.writeFileSync(path.join(OUT, 'fonts.css'), keep.join('\n'), 'utf8');
fs.writeFileSync(
  path.join(OUT, 'LICENSE.txt'),
  'Fonts served from this site (self-hosted):\n' +
    '- IBM Plex Sans Thai Looped — SIL Open Font License 1.1 (c) IBM Corp., Cadson Demak\n' +
    '- JetBrains Mono — SIL Open Font License 1.1 (c) JetBrains\n' +
    'Source: Google Fonts. Downloaded 2026-12-29 for self-hosting (no third-party CDN at runtime).\n',
  'utf8'
);
const files = fs.readdirSync(OUT).filter((f) => f.endsWith('.woff2'));
const total = files.reduce((n, f) => n + fs.statSync(path.join(OUT, f)).size, 0);
console.log(`OK: ${files.length} woff2 files, ${(total / 1024).toFixed(0)} KB total`);
console.log(files.join('\n'));
