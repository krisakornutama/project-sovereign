// ชั่วคราว (PLAN-001): ใส่ <script src="track.js" defer> ก่อน nav.js ในทุกหน้า — ลบได้หลังใช้งาน
import fs from 'node:fs';

const files = fs.readdirSync('.').filter((f) => f.endsWith('.html'));
const anchors = ['<script src="nav.js" defer></script>', '<script src="pwa.js" defer></script>'];
const insert = '<script src="track.js" defer></script>\n';
let n = 0;
for (const f of files) {
  let s = fs.readFileSync(f, 'utf8');
  if (s.includes('track.js')) { console.log(f + ': already has track.js'); continue; }
  const anchor = anchors.find((a) => s.includes(a));
  if (!anchor) { console.log(f + ': no anchor — skip'); continue; }
  s = s.replace(anchor, insert + anchor);
  fs.writeFileSync(f, s, 'utf8');
  n++;
}
console.log('OK: inserted track.js into ' + n + ' files');
