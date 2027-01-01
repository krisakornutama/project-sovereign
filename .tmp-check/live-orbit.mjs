import { chromium } from 'playwright';
import fs from 'node:fs';
const CHROME = "C:/Users/com/AppData/Local/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe";
const browser = await chromium.launch({ executablePath: CHROME, args: ['--disable-http2'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto('https://sovereignoriginshop.dpdns.org/', { waitUntil: 'domcontentloaded', timeout: 60000 });
const snap = () => page.evaluate(() => {
  const s = window.__scene__, o = window.__orbit__;
  const nodes = [...document.querySelectorAll('.orbit-node')].map(n => { const r = n.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]; });
  return {
    scenes: !!s, t: s && +s.t.toFixed(2), frames: s && s.frames, fps: s && +s.fps.toFixed(1), gov: s && s.governor,
    beads: s && s.beads(), cls: document.documentElement.className,
    orbit: o && { active: o.active, reduced: o.reduced, paused: o.paused, radius: o.radius, angle: o.angle(0) },
    nodes, fb: window.__orbFallback__, canvas: (() => { const c = document.getElementById('gl'); return c ? [c.width, c.height] : null; })(),
  };
});
const rows = [];
for (let i = 0; i < 6; i++) {
  await page.waitForTimeout(1500);
  rows.push(await snap());
  const cdp = await ctx.newCDPSession(page);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 70 });
  fs.writeFileSync(`.tmp-check/live-t${i}.jpg`, Buffer.from(data, 'base64'));
}
const pick = r => ({ t: r.t, frames: r.frames, fps: r.fps, gov: r.gov, cls: r.cls, beads: r.beads, nodes: r.nodes, orbit: r.orbit, canvas: r.canvas });
rows.forEach((r, i) => console.log(i, JSON.stringify(pick(r))));
console.log('errs', errs);
await browser.close();
