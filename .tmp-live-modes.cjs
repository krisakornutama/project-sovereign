// compare live index: normal vs prefers-reduced-motion, desktop + mobile
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH });
  for (const [label, opts] of [
    ['normal-desktop', { viewport: { width: 1280, height: 800 } }],
    ['reduce-desktop', { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }],
    ['normal-mobile', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ]) {
    const ctx = await browser.newContext(opts);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 150)));
    await p.goto('https://sovereignoriginshop.dpdns.org/', { waitUntil: 'networkidle', timeout: 60000 });
    await p.waitForTimeout(3000);
    const r = await p.evaluate(() => {
      const gl = document.getElementById('gl');
      const cs = getComputedStyle(gl);
      return {
        cls: document.documentElement.className,
        glOpacity: cs.opacity, glDisplay: cs.display, glZ: cs.zIndex,
        glRect: (() => { const b = gl.getBoundingClientRect(); return b.width + 'x' + b.height; })(),
        three: performance.getEntriesByType('resource').filter((x) => /three\.module/.test(x.name)).length,
        h1: (document.querySelector('h1') || {}).textContent ? document.querySelector('h1').textContent.trim().slice(0, 40) : null,
        skipTop: document.querySelector('a.skip-link') ? Math.round(document.querySelector('a.skip-link').getBoundingClientRect().top) : 'no-skip',
      };
    });
    await p.screenshot({ path: `E:/My work/Project Sovereign Origin/.freebuff/live-${label}.png` });
    console.log(label, JSON.stringify(r), 'errs:', errs.slice(0, 2));
    await ctx.close();
  }
  await browser.close();
})();
