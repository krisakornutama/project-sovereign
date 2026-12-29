// PLAN-003: ใส่ <link rel="alternate" hreflang> ให้คู่หน้าไทย-อังกฤษ (idempotent)
// ใช้: node scripts/apply-hreflang.mjs
import fs from 'node:fs';

const BASE = 'https://sovereignoriginshop.dpdns.org/';
const PAIRS = [
  ['index.html', 'en.html'],
  ['buy.html', 'buy-intl.html'],
  ['support.html', 'support-en.html'],
  ['seal.html', 'seal-en.html'],
  ['pay.html', 'pay-en.html'],
  ['privacy.html', 'privacy-en.html'],
  ['refund.html', 'refund-en.html'],
  ['terms.html', 'terms-en.html'],
  ['changelog.html', 'changelog-en.html'],
  ['for-restaurant.html', 'for-restaurant-en.html'],
  ['for-farm.html', 'for-farm-en.html'],
  ['for-retail.html', 'for-retail-en.html'],
  ['compare.html', 'compare-en.html'],
];

let changed = 0;
for (const [th, en] of PAIRS) {
  for (const [file, self] of [[th, 'th'], [en, 'en']]) {
    const p = file;
    if (!fs.existsSync(p)) { console.log('missing', p); continue; }
    let s = fs.readFileSync(p, 'utf8');
    if (s.includes('hreflang="x-default"')) continue;
    const tags = [
      `<link rel="alternate" hreflang="th" href="${BASE}${th}">`,
      `<link rel="alternate" hreflang="en" href="${BASE}${en}">`,
      `<link rel="alternate" hreflang="x-default" href="${BASE}${th}">`,
    ].join('\n');
    if (s.includes('</head>')) {
      s = s.replace('</head>', tags + '\n</head>');
    } else { console.log('no </head> in', p); continue; }
    fs.writeFileSync(p, s, 'utf8');
    changed++;
    void self;
  }
}
console.log(`OK: hreflang alternates added to ${changed} files`);
