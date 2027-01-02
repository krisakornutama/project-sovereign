/* Lumen landing: motion, scroll choreography, mini-UIs */
(() => {
  gsap.registerPlugin(ScrollTrigger, SplitText);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const GL = () => window.LUMEN && window.LUMEN.S;
  const setS = (k, v) => { const S = GL(); if (S) S[k] = v; };

  /* ---------- Orb poster fallback (PLAN-006 fix) ----------
     Reduced-motion users and devices without WebGL (or where the scene fails to boot) get the real
     render media/orb-poster.jpg instead of an empty dark hero. Devices that allow motion but not WebGL
     also get the satellites circling again: two glowing beads drawn on a tiny 2D canvas (no WebGL),
     following elliptical paths that line up with the thin orbit rings baked into the poster.
     Normal mode fetches nothing: the class is only added if the scene has not signalled gl-ready
     within 8s, and it is dropped again if the scene shows up late. */
  const orbCanvas = document.getElementById('gl');
  const orbSats = document.querySelector('.orb-sats');
  let satRaf = 0;
  /* poster is 1440x900 with the orb centred at (764, 420); ring A carries the top-right bead, ring B the bottom-right one */
  const SAT_RINGS = [
    { cx: 764, cy: 420, rx: 380, ry: 180, rot: -0.279, period: 30, dir: 1, phase: -0.39, color: '165,243,252' },
    { cx: 764, cy: 420, rx: 375, ry: 150, rot: 0.436, period: 42, dir: -1, phase: 0.02, color: '255,255,255' },
  ];
  const drawOrbSats = (now) => {
    const W = orbSats.clientWidth, H = orbSats.clientHeight;
    if (!W || !H) { satRaf = requestAnimationFrame(drawOrbSats); return; }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (orbSats.width !== Math.round(W * dpr) || orbSats.height !== Math.round(H * dpr)) {
      orbSats.width = Math.round(W * dpr); orbSats.height = Math.round(H * dpr);
    }
    const g = orbSats.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, orbSats.width, orbSats.height);
    /* background-size: cover mapping of the 1440x900 poster onto the canvas */
    const sc = Math.max(W / 1440, H / 900) * dpr;
    g.setTransform(sc, 0, 0, sc, (W * dpr - 1440 * sc) / 2, (H * dpr - 900 * sc) / 2);
    const t = now / 1000;
    for (const o of SAT_RINGS) {
      const a = o.phase + o.dir * (t * Math.PI * 2) / o.period;
      const ex = Math.cos(a) * o.rx, ey = Math.sin(a) * o.ry;
      const x = o.cx + ex * Math.cos(o.rot) - ey * Math.sin(o.rot);
      const y = o.cy + ex * Math.sin(o.rot) + ey * Math.cos(o.rot);
      const glow = g.createRadialGradient(x, y, 0, x, y, 30);
      glow.addColorStop(0, `rgba(${o.color},.95)`);
      glow.addColorStop(0.16, `rgba(${o.color},.5)`);
      glow.addColorStop(1, `rgba(${o.color},0)`);
      g.fillStyle = glow;
      g.beginPath(); g.arc(x, y, 30, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,.96)';
      g.beginPath(); g.arc(x, y, 3.2, 0, Math.PI * 2); g.fill();
    }
    satRaf = requestAnimationFrame(drawOrbSats);
  };
  const startOrbSats = () => {
    if (!orbSats || satRaf) return; /* PLAN-009 owner decision 1 Jan 2027: satellites orbit even under OS reduced-motion */
    satRaf = requestAnimationFrame(drawOrbSats);
  };
  const stopOrbSats = () => {
    if (satRaf) cancelAnimationFrame(satRaf);
    satRaf = 0;
    if (orbSats && orbSats.width) orbSats.getContext('2d').clearRect(0, 0, orbSats.width, orbSats.height);
  };
  const showOrbPoster = () => {
    document.documentElement.classList.add('gl-fallback');
    startOrbSats();                     /* PLAN-009 owner decision 1 Jan 2027: 2D satellites orbit for everyone */
    /* PLAN-009: observable fallback state for the audit (poster shown + whether the 2D sats loop runs) */
    window.__orbFallback__ = { poster: true, sats: satRaf > 0 };
  };
  if (orbCanvas) {
    /* PLAN-009 owner decision 1 Jan 2027: no instant poster for reduced-motion — the live scene boots for everyone;
       the poster only shows if the scene has not signalled gl-ready within 3.5s (no WebGL / slow boot) */
    setTimeout(() => { if (!document.documentElement.classList.contains('gl-ready')) showOrbPoster(); }, 3500);
    /* if the scene arrives late (slow device) drop the poster class and stop the 2D satellites —
       the live canvas covers it anyway, and normal mode should not look like it is in fallback */
    window.addEventListener('lumen:ready', () => {
      document.documentElement.classList.remove('gl-fallback');
      window.__orbFallback__ = { poster: false, sats: false };
      stopOrbSats();
    }, { once: true });
  }

  /* ---------- Smooth scroll ---------- */
  /**
   * Initializes Lenis inertial scrolling engine synchronized with GSAP ScrollTrigger ticker.
   * lagSmoothing is disabled to avoid time-dilation jumps during intensive WebGL rendering frames.
   */
  // RequestAnimationFrame coupling: syncs Lenis wheel interpolation directly with GSAP's internal clock
  let lenis = null;
  if (!reduce) {
    lenis = new Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.95 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  /**
   * Smooth anchor jump navigation:
   * Intercepts in-page hash links, applies a 20px offset to compensate for floating header clearance,
   * and drives a 1.6s Lenis smooth scroll easing animation with native fallback.
   */
  $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
    const id = a.getAttribute('href');
    if (id.length < 2) return;
    const el = $(id); if (!el) return;
    e.preventDefault();
    lenis ? lenis.scrollTo(el, { offset: id === '#top' ? 0 : -20, duration: 1.6 }) : el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  }));

  /* ---------- Nav: tint on scroll, hide on fast down-scroll ---------- */
  /**
   * Directional scroll listener for floating navigation header:
   * Applies backdrop blur styling past 40px scroll depth, hides on continuous downward scroll,
   * and immediately restores visibility upon upward user momentum.
   */
  const nav = $('#nav');
  let lastY = 0;
  // Directional delta thresholding (+/- 4px deadband) prevents micro-jitter toggling during momentum deceleration
  const onScroll = () => {
    const y = scrollY;
    nav.classList.toggle('scrolled', y > 40);
    nav.classList.toggle('hide', y > 600 && y > lastY + 4);
    if (y < lastY - 4) nav.classList.remove('hide');
    lastY = y;
  };
  addEventListener('scroll', onScroll, { passive: true });

  /* ---------- Render the WebGL scene only when a 3D section is on screen ---------- */
  /**
   * Energy-efficient WebGL visibility governor:
   * Monitors all sections marked with [data-gl]; when none intersect the expanded viewport margin,
   * the 60fps render loop pauses to eliminate GPU battery drain.
   */
  const glSections = new Set();
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => en.isIntersecting ? glSections.add(en.target) : glSections.delete(en.target));
    window.LUMEN && window.LUMEN.setActive(glSections.size > 0);
  }, { rootMargin: '10% 0px' });
  $$('[data-gl]').forEach((s) => io.observe(s));

  /* ---------- Live hero counter ---------- */
  // Simulates live request ingestion rate with randomized incremental volume and US locale separator formatting
  const reqEl = $('#reqs');
  let reqs = 128456;
  setInterval(() => { reqs += Math.floor(3 + Math.random() * 9); reqEl.textContent = reqs.toLocaleString('en-US'); }, 700);

  /* ---------- Mini UI: latency sparkline ---------- */
  /**
   * Continuous rolling latency monitor:
   * Translates an array of historical response times into a smoothed SVG cubic Bézier spline (C cx, y0 cx, y1 x1, y1)
   * with a gradient fill underlay.
   */
  const latPts = Array.from({ length: 40 }, (_, i) => 38 + Math.sin(i * 0.6) * 4 + (Math.random() - 0.5) * 6);
  const latLine = $('#latLine'), latArea = $('#latArea'), latNum = $('#latNum');
  // Midpoint control handle calculation produces continuous C1-continuous curvature across data points
  const drawLat = () => {
    const max = 60, min = 20, w = 400, h = 120;
    const pts = latPts.map((v, i) => [i / (latPts.length - 1) * w, h - (v - min) / (max - min) * h]);
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], cx = (x0 + x1) / 2;
      d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`;
    }
    latLine.setAttribute('d', d);
    latArea.setAttribute('d', `${d} L${w},${h} L0,${h} Z`);
  };
  drawLat();
  setInterval(() => {
    const last = latPts[latPts.length - 1];
    latPts.shift();
    latPts.push(Math.max(30, Math.min(48, last + (Math.random() - 0.5) * 5 + (38 - last) * 0.25)));
    drawLat();
    latNum.innerHTML = `${Math.round(latPts[latPts.length - 1])}<small> ออเดอร์/นาที</small>`;
  }, 900);

  /* ---------- Mini UI: autoscale bars ---------- */
  // Dynamically generates 22 animated workload bars with staggered CSS keyframe delay intervals
  // Sinusoidal height variation with positive linear drift models fluctuating server cluster load
  const bars = $('#bars'); if(!bars) return;
  for (let i = 0; i < 22; i++) {
    const b = document.createElement('i');
    const h = 30 + Math.sin(i * 0.45) * 22 + i * 2.2 + Math.random() * 12;
    b.style.setProperty('--h', Math.min(100, h) + '%');
    b.style.setProperty('--d', (i * 0.08).toFixed(2) + 's');
    if (i > 15) b.className = 'hot';
    bars.appendChild(b);
  }

  /* ---------- Mini UI: toggles flip on a loop ---------- */
  /**
   * Automated telemetry switch simulation:
   * Periodically toggles UI feature flag states every 1.8 seconds
   * to illustrate dynamic zero-downtime routing parameter updates.
   */
  const sws = $$('#toggles .sw');
  let swI = 0;
  setInterval(() => { sws[swI % sws.length].classList.toggle('on'); swI += 2; }, 1800);

  /* ---------- Mini UI: typed deploy ---------- */
  /**
   * Simulates asynchronous CLI interactive model deployment typing:
   * Types visible terminal characters with realistic randomized delay intervals while
   * correctly skipping and auto-closing nested HTML syntax-highlighting tags via colorize().
   */
  const codeEl = $('#codeType');
  const codeLines = [
    '<span class="c"># เปิดระบบร้านของคุณ</span>',
    '<span class="k">$</span> sovereign up <span class="s">--shop</span> <span class="s">my-store</span>',
    '',
    '<span class="g">✓</span> หน้าร้านพร้อมขาย',
    '<span class="g">✓</span> รับชำระ PromptPay แล้ว',
    '<span class="k">→</span> http://localhost:3000',
  ];
  const typeCode = async () => {
    while (true) {
      codeEl.innerHTML = '';
      for (const line of codeLines) {
        const row = document.createElement('div');
        codeEl.appendChild(row);
        if (line.startsWith('<span class="g">') || line.startsWith('<span class="k">→')) {
          await new Promise((r) => setTimeout(r, 520));
          row.innerHTML = line;
          continue;
        }
        // type visible characters while preserving markup
        const tmp = document.createElement('div'); tmp.innerHTML = line;
        const text = tmp.textContent;
        for (let i = 0; i <= text.length; i++) {
          row.innerHTML = colorize(line, i) + '<span class="caret"></span>';
          await new Promise((r) => setTimeout(r, 26 + Math.random() * 30));
        }
        row.innerHTML = line;
      }
      codeEl.lastChild.innerHTML += ' <span class="caret"></span>';
      await new Promise((r) => setTimeout(r, 4200));
    }
  };
  // returns `line` markup truncated to n visible characters
  // HTML-aware substring slicer: preserves unopened or unclosed inline span elements during incremental typing
  function colorize(html, n) {
    let out = '', count = 0, i = 0;
    while (i < html.length && count < n) {
      if (html[i] === '<') { const j = html.indexOf('>', i); out += html.slice(i, j + 1); i = j + 1; continue; }
      if (html[i] === '&') { const j = html.indexOf(';', i); out += html.slice(i, j + 1); i = j + 1; count++; continue; }
      out += html[i]; i++; count++;
    }
    const opens = (out.match(/<span/g) || []).length, closes = (out.match(/<\/span>/g) || []).length;
    return out + '</span>'.repeat(Math.max(0, opens - closes));
  }
  if (reduce) codeEl.innerHTML = codeLines.map((l) => `<div>${l}</div>`).join('');
  else new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { typeCode(); o.disconnect(); } }).observe(codeEl);

  /* ---------- Console chart ---------- */
  /**
   * Generates a multi-layer stacked SVG traffic telemetry area chart:
   * Accumulates successive trigonometric series with harmonic phase shifts (N=48 data points),
   * synthesizes dynamic linear gradient definitions, and computes bidirectional SVG polygon paths.
   */
  (() => {
    const svg = $('#trafficChart'); if(!svg) return; const W = 800, H = 170, N = 48;
    // Trigonometric baseline compounding: stacks multiple harmonic waves into cumulative area polygons
    const series = [
      { c: '#5b6270', base: 30, amp: 16, ph: 2.2 },
      { c: '#34d399', base: 52, amp: 22, ph: 0.9 },
      { c: '#22d3ee', base: 70, amp: 26, ph: 0 },
    ];
    let stack = new Array(N).fill(0), html = '<defs>';
    series.forEach((s, k) => html += `<linearGradient id="tc${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.c}" stop-opacity=".55"/><stop offset="1" stop-color="${s.c}" stop-opacity=".04"/></linearGradient>`);
    html += '</defs>';
    for (let g = 1; g < 4; g++) html += `<line x1="0" x2="${W}" y1="${g * H / 4}" y2="${g * H / 4}" stroke="rgba(255,255,255,.05)"/>`;
    const layers = [];
    series.forEach((s, k) => {
      const prev = stack.slice();
      stack = stack.map((v, i) => v + Math.max(4, s.base * 0.5 + s.amp * (0.6 + 0.4 * Math.sin(i / N * Math.PI * 2 + s.ph)) * (0.55 + 0.45 * Math.sin(i / N * Math.PI)) + Math.random() * 5));
      layers.push({ s, k, top: stack.slice(), bot: prev });
    });
    const max = Math.max(...stack) * 1.08;
    const y = (v) => H - v / max * H, x = (i) => i / (N - 1) * W;
    layers.reverse().forEach(({ s, k, top, bot }) => {
      let d = `M0,${y(top[0])}`; top.forEach((v, i) => { if (i) d += ` L${x(i)},${y(v)}`; });
      for (let i = N - 1; i >= 0; i--) d += ` L${x(i)},${y(bot[i])}`;
      let l = `M0,${y(top[0])}`; top.forEach((v, i) => { if (i) l += ` L${x(i)},${y(v)}`; });
      html += `<path d="${d}Z" fill="url(#tc${k})"/><path d="${l}" fill="none" stroke="${s.c}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
    });
    svg.innerHTML = html;
  })();

  /* ---------- World map (dot matrix + arcs) ---------- */
  /**
   * Dot-matrix global network topology projection:
   * Renders a 60x32 grid of latitude/longitude points filtered through spherical harmonic landmass equations,
   * interconnected with animated quadratic Bezier flight paths (Q mx,my) and pulsing regional server hubs.
   */
  (() => {
    const svg = $('#worldMap'); if(!svg) return; const W = 600, H = 340;
    const land = (lat, lon) => {
      const v = Math.sin(lat * 2.1 + 0.6) * Math.cos(lon * 1.7 - 0.3) + 0.55 * Math.sin(lon * 3.3 + lat * 1.3) + 0.35 * Math.cos(lat * 5.1 - lon * 2.2);
      return v > 0.38 && Math.abs(lat) < 1.25;
    };
    let html = '';
    for (let gx = 0; gx < 60; gx++) for (let gy = 0; gy < 32; gy++) {
      const lon = (gx / 60) * Math.PI * 2 - Math.PI, lat = (0.5 - gy / 32) * Math.PI;
      const on = land(lat, lon);
      html += `<circle cx="${10 + gx * 9.8}" cy="${12 + gy * 10}" r="${on ? 1.9 : 1}" fill="rgba(255,255,255,${on ? 0.32 : 0.06})"/>`;
    }
    const hubs = [[140, 92], [300, 70], [330, 150], [470, 120], [520, 230], [190, 230], [400, 250]];
    const arcs = [[0, 1], [1, 3], [1, 2], [3, 4], [2, 6], [0, 5], [1, 6]];
    // Quadratic Bézier control point elevation: scales arc altitude proportionally with geographic hub distance
    arcs.forEach(([a, b], i) => {
      const [x1, y1] = hubs[a], [x2, y2] = hubs[b];
      const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - Math.hypot(x2 - x1, y2 - y1) * 0.35;
      html += `<path d="M${x1},${y1} Q${mx},${my} ${x2},${y2}" fill="none" stroke="url(#arcG)" stroke-width="1.4" stroke-dasharray="6 300" stroke-linecap="round">
        <animate attributeName="stroke-dashoffset" from="0" to="-306" dur="${2.4 + i * 0.3}s" repeatCount="indefinite"/></path>
        <path d="M${x1},${y1} Q${mx},${my} ${x2},${y2}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="1"/>`;
    });
    hubs.forEach(([x, y], i) => {
      html += `<circle class="pulse" cx="${x}" cy="${y}" r="7" fill="none" stroke="#22d3ee" style="animation-delay:${i * 0.35}s"/>
        <circle cx="${x}" cy="${y}" r="3.5" fill="#ff8a4f"/>`;
    });
    svg.innerHTML = `<defs><linearGradient id="arcG"><stop stop-color="#fff"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs>${html}`;
  })();

  /* ---------- Testimonials ---------- */
  /**
   * Assembles a 3-column infinite masonry testimonial wall:
   * Distributes quote data sets across staggered column tracks, replicating cards with aria-hidden="true"
   * to ensure continuous, accessible CSS keyframe vertical marquee loops.
   */
  (() => {
    const Q = [
      ['ก่อนหน้านี้ปิดร้านแล้วยังต้องนั่งรวมเงินเองตอนตีหนึ่ง ตอนนี้ลูกค้าสั่งเองจ่ายเอง <b>เช้ามาเงินเข้าเรียบร้อย</b>', 'ร้านอาหารตามสั่ง', 'ลูกค้าตัวอย่าง', ''],
      ['สต็อกตัดเองตอนขาย ใบกำกับออกเองตอนจบ <b>ไม่ต้องให้แคชเชียร์ยืนเฝ้า</b>', 'ร้านค้าปลีก', 'ลูกค้าตัวอย่าง', ''],
      ['ข้อมูลพร้อมส่งนักบัญชีทุกปลายเดือน <b>สรรพากรเรียกดูได้ทันที</b>', 'ฟาร์มปศุสัตว์', 'ลูกค้าตัวอย่าง', ''],
      ['เครื่องเก่าเครื่องเดียวก็รันได้ เน็ตดับก็ยังขายต่อ <b>ข้อมูลไม่หาย</b>', 'ร้านกาแฟเล็ก ๆ', 'ลูกค้าตัวอย่าง', ''],
      ['ติดตั้งเองใน 3 ขั้นตอน ไม่ต้องจ้างคนดูแลเซิร์ฟเวอร์ <b>จ่ายครั้งเดียวจบ</b>', 'ร้านขายของในตลาด', 'ลูกค้าตัวอย่าง', ''],
      ['แยก VAT ให้เสร็จตอนออกใบกำกับ นักบัญชีชมว่า <b>งานสะอาดที่สุดเท่าที่เคยเจอ</b>', 'ร้านวัสดุก่อสร้าง', 'ลูกค้าตัวอย่าง', ''],
    ];
    const card = ([p, n, r, img, big]) => `<figure class="quote${big ? ' big' : ''}"><p>${p}</p><footer><div style="width:40px;height:40px;border-radius:50%;background:linear-gradient(135deg,#22d3ee,#34d399);display:grid;place-items:center;font-weight:700;color:#04202b">S</div><div>${n}<span>${r}</span></div></footer></figure>`;
    const cols = $('#cols'); if(!cols) return;
    [[0, 3], [1, 4], [2, 5]].forEach((idx, c) => {
      const items = idx.map((i) => card(Q[i])).join('');
      cols.insertAdjacentHTML('beforeend', `<div class="col"><div class="col-track">${items}${items.replace(/<figure/g, '<figure aria-hidden="true"')}</div></div>`);
    });
  })();

  /* ---------- Pricing toggle ---------- */
  /**
   * Interactive billing frequency slider:
   * Measures active toggle button dimensions and slides the background indicator knob,
   * interpolating the displayed subscription price with a GSAP numerical tween.
   */
  (() => {
    const tg = $('#billing'); if(!tg) return; const knob = $('.knob', tg), btns = $$('button', tg), price = $('[data-m]');
    // Measures active billing option button geometry and repositions indicator pill
    const place = (b) => { knob.style.width = b.offsetWidth + 'px'; knob.style.transform = `translateX(${b.offsetLeft - 4}px)`; };
    const o = { v: 480 };
    btns.forEach((b) => b.addEventListener('click', () => {
      btns.forEach((x) => { x.classList.toggle('act', x === b); x.setAttribute('aria-pressed', x === b); });
      place(b);
      const to = +price.dataset[b.dataset.period];
      gsap.to(o, { v: to, duration: reduce ? 0 : 0.7, ease: 'power3.out', onUpdate: () => price.textContent = '$' + Math.round(o.v) });
    }));
    document.fonts.ready.then(() => place(btns[0]));
    addEventListener('resize', () => place($('.act', tg)));
  })();

  /* ---------- FAQ ---------- */
  /**
   * Accessible single-open accordion component:
   * Toggles aria-expanded attributes on click and triggers ScrollTrigger.refresh()
   * following CSS height transitions to maintain accurate page scroll markers.
   */
  // Layout reflow callback: triggers GSAP ScrollTrigger marker recalculation once CSS height transition settles
  $$('.qa button').forEach((b) => b.addEventListener('click', () => {
    const qa = b.parentElement, open = !qa.classList.contains('open');
    $$('.qa').forEach((q) => { q.classList.remove('open'); $('button', q).setAttribute('aria-expanded', 'false'); });
    if (open) { qa.classList.add('open'); b.setAttribute('aria-expanded', 'true'); }
    setTimeout(() => ScrollTrigger.refresh(), 600);
  }));

  /* ---------- Cursor spotlight on cells, magnetic buttons ---------- */
  /**
   * Pointer tracking micro-interactions:
   * - Injects relative cursor coordinates (--x, --y) into element styles to render radial glass spotlights.
   * - Implements spring-damped magnetic pull attraction on high-priority interactive buttons.
   */
  /**
   * Radial cursor spotlight tracking:
   * Calculates element-relative pointer coordinates and binds --x, --y CSS custom properties
   * to render interactive ambient specular glows across feature cards.
   */
  $$('.spot').forEach((c) => c.addEventListener('pointermove', (e) => {
    const r = c.getBoundingClientRect();
    c.style.setProperty('--x', e.clientX - r.left + 'px'); c.style.setProperty('--y', e.clientY - r.top + 'px');
  }));
  // Physics-based spring pull: scales translation proportional to pointer displacement from element centroid
  if (fine && !reduce) $$('.magnetic').forEach((el) => {
    el.addEventListener('mousemove', (e) => {
      const r = el.getBoundingClientRect();
      gsap.to(el, { x: (e.clientX - r.left - r.width / 2) * 0.22, y: (e.clientY - r.top - r.height / 2) * 0.3, duration: 0.4, ease: 'power3.out' });
    });
    el.addEventListener('mouseleave', () => gsap.to(el, { x: 0, y: 0, duration: 0.7, ease: 'power3.out' }));
  });

  /* ---------- One-shot "in view" classes (ring, meter, terminal) ---------- */
  const inIO = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); inIO.unobserve(e.target); } }), { threshold: 0.35 });
  $$('.cell, #term').forEach((el) => inIO.observe(el));
  $$('#term .ln').forEach((l, i) => l.style.transitionDelay = (0.3 + i * 0.45) + 's');

  /* ---------- Template credit badge ---------- */
  // Ephemeral dismissal state tracked via sessionStorage; dismissals persist across page navigations within session
  const promo = $('#promo');
  if (promo) {
    let hidden = false;
    try { hidden = sessionStorage.getItem('lumen-promo') === '0'; } catch (e) {}
    if (!hidden) setTimeout(() => promo.classList.add('show'), 2600);
    $('.promo-x', promo).addEventListener('click', () => {
      promo.classList.add('gone');
      try { sessionStorage.setItem('lumen-promo', '0'); } catch (e) {}
    });
  }

  /* ---------- Spend counter ---------- */
  const spend = $('#spend'); const spendEl = spend;

  /* ---------- Morph section stage logic (shared by motion + reduced) ---------- */
  /**
   * Coordinates UI transitions synchronized with WebGL morph states:
   * Manages active card stage classes, drives staggered entrance/exit blurs on copy blocks,
   * and scales floating telemetry HUD badges.
   * @param {number} i - Target stage index [0, 1, 2]
   */
  const stages = $$('.stage'), huds = $$('.hud .tag'), railNum = $('#railNum'), railBar = $('#railBar');
  let curStage = -1;
  const showStage = (i) => {
    if (i === curStage) return;
    const prev = curStage; curStage = i;
    railNum.textContent = String(i + 1).padStart(2, '0');
    stages.forEach((s, k) => {
      if (k === i) {
        s.classList.add('on');
        if (!reduce) gsap.fromTo(s.children, { y: 34, opacity: 0, filter: 'blur(8px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', duration: 0.8, ease: 'expo.out', stagger: 0.06, overwrite: true });
      } else if (k === prev && !reduce) {
        gsap.to(s.children, { y: -24, opacity: 0, filter: 'blur(6px)', duration: 0.35, ease: 'power2.in', stagger: 0.02, overwrite: true, onComplete: () => s.classList.remove('on') });
      } else s.classList.remove('on');
    });
    huds.forEach((h) => {
      const on = +h.dataset.hud === i;
      gsap.to(h, { opacity: on ? 1 : 0, y: on ? 0 : 10, scale: on ? 1 : 0.96, duration: on ? 0.7 : 0.3, delay: on ? 0.35 + Math.random() * 0.3 : 0, ease: 'power3.out', overwrite: true });
    });
  };

  /* =================== MOTION =================== */
  const init = () => {
    if (reduce) {
      $$('[data-hero-fade]').forEach((e) => e.style.opacity = 1);
      $$('[data-count]').forEach((el) => el.textContent = (+el.dataset.count).toLocaleString('en-US', { maximumFractionDigits: +(el.dataset.dec || 0) }));
      showStage(0);
      return;
    }

    /* Hero entrance */
    /**
     * Cinematic hero entrance choreography:
     * Deconstructs display headline into line-masked word spans with rotational rise easing,
     * staggered blur-removal on supporting copy, and initiation of WebGL core spin-up.
     */
    const h1 = $('.hero h1');
    SplitText.create(h1, {
      type: 'words,lines', mask: 'lines', autoSplit: true,
      onSplit(self) {
        return gsap.from(self.words, { yPercent: 115, rotate: 4, opacity: 0, duration: 1.25, ease: 'expo.out', stagger: 0.075, delay: 0.25 });
      },
    });
    gsap.fromTo('[data-hero-fade]', { y: 26, opacity: 0, filter: 'blur(6px)' },
      { y: 0, opacity: 1, filter: 'blur(0px)', duration: 1.1, ease: 'power3.out', stagger: 0.09, delay: 0.55, clearProps: 'filter' });
    gsap.from('.nav', { y: -30, opacity: 0, duration: 1, ease: 'power3.out', delay: 0.2 });
    const startIntro = () => window.LUMEN && window.LUMEN.intro && window.LUMEN.intro();
    window.LUMEN ? startIntro() : addEventListener('lumen:ready', startIntro, { once: true });

    /* Hero content parallax out */
    gsap.to('.hero-copy', { yPercent: -18, opacity: 0.0, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom 15%', scrub: true } });
    gsap.to('.telemetry', { y: -40, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: '55% top', end: 'bottom top', scrub: true } });

    /* 3D choreography: write scroll progress into the scene */
    ScrollTrigger.create({ trigger: '.hero', start: 'top top', endTrigger: '.statement', end: 'bottom 70%', scrub: true, onUpdate: (s) => setS('hero', s.progress) });
    ScrollTrigger.create({ trigger: '.morph', start: 'top bottom', end: 'top top', onUpdate: (s) => setS('morphIn', s.progress) });
    ScrollTrigger.create({ trigger: '.cta', start: 'top bottom', end: 'top 15%', onUpdate: (s) => setS('cta', s.progress) });

    /* Pinned morph: halo -> globe -> fabric with holds between */
    /**
     * Piecewise progression curve for pinned 3D section:
     * Introduces deliberate dwell holds at key stages (0: Halo, 1: Global Grid, 2: Fabric)
     * connected by linear travel interpolation intervals across 3.2 viewports of scroll depth.
     */
    const map = (p) => {
      // hold 0 | travel to 1 | hold 1 | travel to 2 | hold 2
      if (p < 0.14) return 0;
      if (p < 0.42) return (p - 0.14) / 0.28;
      if (p < 0.58) return 1;
      if (p < 0.86) return 1 + (p - 0.58) / 0.28;
      return 2;
    };
    ScrollTrigger.create({
      trigger: '.morph', start: 'top top', end: () => '+=' + innerHeight * 3.2, pin: true, scrub: true,
      onUpdate: (s) => {
        const m = map(s.progress);
        setS('morph', m);
        railBar.style.transform = `scaleX(${s.progress})`;
        showStage(m < 0.5 ? 0 : m < 1.5 ? 1 : 2);
      },
    });
    showStage(0);

    /* Statement: scroll-fill per line */
    /**
     * Reading progress text illumination:
     * Uses SplitText to segment paragraph into distinct lines and scrubs the background-position
     * of a linear gradient mask from dim grey to brilliant white as each line traverses the viewport.
     */
    SplitText.create('.fill-text', {
      type: 'lines', linesClass: 'line', autoSplit: true,
      onSplit(self) {
        return self.lines.map((l) => gsap.to(l, { backgroundPosition: '0% 0', ease: 'none',
          scrollTrigger: { trigger: l, start: 'top 82%', end: 'bottom 42%', scrub: true } }));
      },
    });
    gsap.from('.statement-foot', { opacity: 0, y: 20, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: '.statement-foot', start: 'top 90%' } });

    /* Section headings: line mask rise */
    $$('[data-split]').forEach((el) => SplitText.create(el, {
      type: 'lines', mask: 'lines', autoSplit: true,
      onSplit(self) {
        return gsap.from(self.lines, { yPercent: 105, duration: 1.15, ease: 'expo.out', stagger: 0.1, scrollTrigger: { trigger: el, start: 'top 86%' } });
      },
    }));
    $$('[data-reveal-one]').forEach((el) => gsap.from(el, { y: 24, opacity: 0, duration: 1, ease: 'power3.out', delay: 0.15, scrollTrigger: { trigger: el, start: 'top 88%' } }));
    $$('[data-reveal]').forEach((g) => gsap.fromTo(g.children, { y: 50, opacity: 0 }, { y: 0, opacity: 1, duration: 1, ease: 'power3.out', stagger: 0.08, clearProps: 'transform,opacity', scrollTrigger: { trigger: g, start: 'top 84%' } }));
    gsap.from('.logos', { opacity: 0, y: 20, duration: 1.2, ease: 'power3.out', delay: 1.2 });

    /* Counters */
    /**
     * Numerical counter roll-up animations:
     * Triggers smooth power3.out numerical interpolation when stat cards enter the viewport,
     * applying locale-aware comma grouping and fixed decimal precision.
     */
    $$('[data-count]').forEach((el) => {
      const end = +el.dataset.count, dec = +(el.dataset.dec || 0), o = { v: 0 };
      gsap.to(o, { v: end, duration: 2.2, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' },
        onUpdate: () => el.textContent = o.v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) });
    });
    const so = { v: 0 };
    if(spendEl) gsap.to(so, { v: 19900, duration: 2.4, ease: 'power3.out', scrollTrigger: { trigger: spendEl, start: 'top 90%' }, onUpdate: () => spendEl.textContent = '$' + Math.round(so.v).toLocaleString('en-US') });

    /* Console: 3D tilt into place */
    /**
     * 3D isometric perspective entrance:
     * Smoothly rotates mock console interface from a 32-degree pitch angle back to orthographic alignment,
     * complemented by staggered reveals on peripheral floating status badges.
     */
    gsap.fromTo('#mock', { rotateX: 32, scale: 0.86, y: 60 }, { rotateX: 0, scale: 1, y: 0, ease: 'none',
      scrollTrigger: { trigger: '.mock-stage', start: 'top 95%', end: 'top 25%', scrub: 0.6 } });
    gsap.from('.float', { opacity: 0, scale: 0.9, duration: 1, ease: 'power3.out', stagger: 0.2, scrollTrigger: { trigger: '.mock-stage', start: 'top 45%' } });

    /* Generic parallax */
    /**
     * Declarative parallax translation engine:
     * Inspects data-speed coefficients across background and foreground decor elements,
     * mapping vertical displacement scrub timelines relative to the parent section boundary.
     */
    $$('[data-speed]').forEach((el) => gsap.to(el, { y: () => -80 * +el.dataset.speed, ease: 'none',
      scrollTrigger: { trigger: el.closest('section'), start: 'top bottom', end: 'bottom top', scrub: true, invalidateOnRefresh: true } }));

    /* Stacking cards */
    /**
     * Sticky card stacking deck effect:
     * Progressively scales down preceding cards (scale: 0.93) and applies brightness falloff (brightness: 0.5)
     * as subsequent cards scroll over them in the sticky stacking container.
     */
    const cards = $$('.stack-card');
    cards.forEach((card, i) => {
      if (i === cards.length - 1) return;
      gsap.to(card, { scale: 0.93, filter: 'brightness(0.5)', ease: 'none',
        scrollTrigger: { trigger: cards[i + 1], start: 'top bottom', end: 'top 120px', scrub: true } });
    });
    cards.forEach((card) => gsap.from(card.querySelector('.visual'), { clipPath: 'inset(12% 12% 12% 12% round 20px)', opacity: 0.2, duration: 1.3, ease: 'expo.out',
      scrollTrigger: { trigger: card, start: 'top 75%' } }));

    /* CTA headline grows slightly as the core rises */
    gsap.fromTo('.cta h2', { scale: 0.92 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: '.cta', start: 'top bottom', end: 'top 20%', scrub: true } });

    /* Footer wordmark rises */
    /**
     * Massive footer brand wordmark entrance:
     * Scrubs upward parallax translation from 40% vertical offset to flush alignment
     * as the footer landmark scrolls into view.
     */
    gsap.from('.wordmark', { yPercent: 40, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.footer', start: 'top bottom', end: 'bottom bottom', scrub: true } });

    // Global layout recalculation: guarantees pinpoint ScrollTrigger marker accuracy once web fonts and images fully settle
    addEventListener('load', () => ScrollTrigger.refresh());
  };

  document.fonts.ready.then(init);
})();

/* Mobile nav toggle (12 Dec 2026) */
(() => {
  const nav = document.getElementById("nav");
  const btn = document.getElementById("menuBtn");
  const links = document.getElementById("navLinks");
  if (!nav || !btn || !links) return;
  const setOpen = (open) => {
    nav.classList.toggle("nav-open", open);
    btn.setAttribute("aria-expanded", String(open));
    btn.setAttribute("aria-label", open ? "ปิดเมนู" : "เปิดเมนู");
    if (open) nav.classList.remove("hide");
  };
  btn.addEventListener("click", () => setOpen(!nav.classList.contains("nav-open")));
  links.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") setOpen(false); });
  const desk = matchMedia("(min-width:1081px)");
  desk.addEventListener("change", (e) => { if (e.matches) setOpen(false); });
})();

/* PLAN-007 P2: Continuity Dock + orbit badges — อ่าน localStorage จริงของเครื่องมือ (อ่านอย่างเดียว ไม่เขียนทับ) */
(() => {
  const K_POS = "sovereign_pos_bills", K_LAND = "sovereign_land_autosave", K_HARVEST = "sovereign_harvest_free_v1", K_BK = "sovereign_bk_check";
  const nameEl = document.getElementById("dockName");
  if (!nameEl) return;
  const subEl = document.getElementById("dockSub");
  const ctaEl = document.getElementById("dockCta");
  const raw = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const parse = (v, fb) => { try { const x = JSON.parse(v); return x == null ? fb : x; } catch (e) { return fb; } };
  let bills = parse(raw(K_POS), []);
  if (!Array.isArray(bills)) bills = [];
  let harvest = parse(raw(K_HARVEST), []);
  if (!Array.isArray(harvest)) harvest = [];
  harvest = harvest.filter((h) => h && typeof h === "object" && typeof h.title === "string");
  let land = parse(raw(K_LAND), null);
  if (!land || typeof land !== "object" || !Array.isArray(land.modules)) land = null;
  let bk = parse(raw(K_BK), {});
  if (!bk || typeof bk !== "object") bk = {};
  const bkDone = Object.keys(bk).filter((k) => bk[k]).length;
  const s = { bills: bills.length, harvest: harvest.length, land: land ? land.modules.length + 1 : 0, bkDone };
  const bkPending = bkDone > 0 && bkDone < 8;
  const total = s.bills + s.harvest + (s.land > 0 ? 1 : 0) + (bkPending ? 1 : 0);
  window.__deck__ = { total, bills: s.bills, harvest: s.harvest, land: s.land, bk: bkDone };

  const badge = (key, text) => {
    const b = document.querySelector('[data-orb-badge="' + key + '"]');
    if (!b) return;
    if (text) { b.textContent = String(text); b.hidden = false; } else { b.textContent = ""; b.hidden = true; }
  };
  badge("pos", s.bills ? s.bills : "");
  badge("harvest", s.harvest ? s.harvest : "");
  badge("land", s.land ? 1 : "");

  /* concept-3 dock ring: percent = pending items (12% per item, cap 100%) */
  const ringEl = document.getElementById("dockRing");
  const pctEl = document.getElementById("dockPct");
  const pct = total === 0 ? 0 : Math.max(12, Math.min(100, total * 12));
  if (ringEl) ringEl.style.setProperty("--p", String(pct));
  if (pctEl) pctEl.textContent = pct + "%";

  if (!total) return; /* สถานะยังไม่เริ่ม: คงข้อความเชิญในหน้าไว้ตามเดิม */
  const targets = [];
  if (s.bills) targets.push({ href: "pos.html", label: "ทำต่อที่ขายหน้าร้าน", part: "ขายหน้าร้าน " + s.bills + " บิล" });
  if (s.harvest) targets.push({ href: "demo.html", label: "ทำต่อที่ Harvest Ledger", part: "Harvest Ledger " + s.harvest + " รายการ" });
  if (s.land > 0) targets.push({ href: "land-design.html", label: "ทำต่อที่ออกแบบที่ดิน", part: "ผังที่ดินล่าสุด 1 งาน" });
  if (bkPending) targets.push({ href: "backup.html#check", label: "ทำต่อเช็กลิสต์สำรอง", part: "เช็กลิสต์สำรอง " + bkDone + "/8" });
  nameEl.textContent = total + " รายการค้างในเครื่อง";
  if (subEl) subEl.textContent = "รวม " + total + " รายการค้าง · " + targets.map((t) => t.part).join(" + ") + " — ข้อมูลอยู่ในเครื่องคุณเท่านั้น";
  if (ctaEl) {
    ctaEl.setAttribute("href", targets[0].href);
    ctaEl.textContent = targets[0].label + " ";
    const sp = document.createElement("span");
    sp.setAttribute("aria-hidden", "true");
    sp.textContent = "→";
    ctaEl.appendChild(sp);
  }
})();

/* PLAN-008 (1 Jan 2027): Living Orbit — the 6 Orbit Nav links really revolve around the core.
   Real geometry: the radius is clamped at runtime so the full circle + pill half-width never crosses
   the hero copy, the fixed navbar or the telemetry strip. It stops only when the user presses pause
   or when the tab is hidden — never on hover or focus (owner report 1 Jan 2027: a resting cursor
   over the ring froze the orbit under a passing pill). PLAN-009 owner decision 1 Jan 2027: the ring also
   revolves when the OS asks for reduced motion (the owner's PC turns Windows animation effects off and
   the white satellites must still spin). */
(() => {
  const nav = document.querySelector(".orbit-nav");
  if (!nav) return;
  const nodes = [...nav.querySelectorAll("a.orbit-node")];
  if (nodes.length !== 6) return;
  const btn = nav.querySelector(".orb-pause");
  /* 2 Jan 2027: the 2 satellites draw on a canvas inside .orbit-nav, on the exact same circle as the pills */
  const beacons = nav.querySelector(".orb-beacons");
  const bctx = beacons ? beacons.getContext("2d") : null;
  /* PLAN-009 P1.4: full tool name shown in the middle of the mobile ring when a satellite is hovered/focused */
  const cap = nav.querySelector(".orb-caption");
  const capHint = cap ? (cap.getAttribute("data-hint") || cap.textContent) : "";
  const setCaption = (el) => { if (cap) cap.textContent = el ? (el.getAttribute("aria-label") || el.textContent.trim()) : capHint; };
  const mq = matchMedia("(min-width:1260px)");
  const reduceMq = matchMedia("(prefers-reduced-motion: reduce)");
  const api = { active: false, reduced: false, paused: false, radius: 0, cx: 0, cy: 0, angle: (i) => angles[i] || 0 };
  window.__orbit__ = api;

  const TAU = Math.PI * 2;
  const SPEED = TAU / 44000; /* one quiet revolution every 44 seconds */
  const START = -Math.PI / 2;
  const angles = nodes.map((_, i) => START + (i * TAU) / 6);
  let radius = 0, cx = 0, cy = 0, raf = 0, last = 0, clock = 0;
  let userPaused = false;

  /* PLAN-009 (owner 2 Jan 2027): both satellites ride the SAME circle as the 6 pills (centre cx,cy · radius),
     one cyan-white and one white; they move at their own pace and stay behind the pills (canvas z-index 1) */
  const beaconAngles = () => [clock * 1.7 + Math.PI * 0.35, -clock * 1.25 + Math.PI * 1.15];
  const drawBeacons = () => {
    if (!bctx) return;
    const w = nav.clientWidth, h = nav.clientHeight;
    if (!w || !h || !radius) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (beacons.width !== Math.round(w * dpr) || beacons.height !== Math.round(h * dpr)) { beacons.width = Math.round(w * dpr); beacons.height = Math.round(h * dpr); }
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bctx.clearRect(0, 0, w, h);
    const ang = beaconAngles();
    const cols = ["165,243,252", "255,255,255"];
    const glow = Math.max(14, radius * 0.11), core = Math.max(2.2, radius * 0.016);
    for (let i = 0; i < 2; i++) {
      const x = cx + Math.cos(ang[i]) * radius, y = cy + Math.sin(ang[i]) * radius;
      const g = bctx.createRadialGradient(x, y, 0, x, y, glow);
      g.addColorStop(0, "rgba(" + cols[i] + ",.95)");
      g.addColorStop(0.18, "rgba(" + cols[i] + ",.5)");
      g.addColorStop(1, "rgba(" + cols[i] + ",0)");
      bctx.fillStyle = g;
      bctx.beginPath(); bctx.arc(x, y, glow, 0, TAU); bctx.fill();
      bctx.fillStyle = "rgba(255,255,255,.96)";
      bctx.beginPath(); bctx.arc(x, y, core, 0, TAU); bctx.fill();
    }
  };
  /* viewport-pixel positions of the 2 satellites — read by scripts/audit.js */
  api.sats = () => {
    if (!radius) return [];
    const r = nav.getBoundingClientRect();
    return beaconAngles().map((a) => ({ x: r.left + cx + Math.cos(a) * radius, y: r.top + cy + Math.sin(a) * radius }));
  };

  const place = () => {
    for (let i = 0; i < nodes.length; i++) {
      const a = angles[i] + clock;
      const x = Math.cos(a) * radius, y = Math.sin(a) * radius;
      nodes[i].style.transform = "translate(-50%,-50%) translate(" + x.toFixed(2) + "px," + y.toFixed(2) + "px)";
    }
    drawBeacons();
  };

  /* PLAN-009 P1.2: the Command Palette motion switch (html.reduce-motion) pauses the orbit too */
  const shouldPause = () => userPaused || document.hidden || document.documentElement.classList.contains("reduce-motion");
  const frame = (t) => {
    raf = 0;
    if (!api.active) return;
    if (!last) last = t;
    const dt = Math.max(0, Math.min(250, t - last));
    last = t;
    api.paused = shouldPause();
    if (!api.paused) { clock += dt * SPEED; place(); }
    raf = requestAnimationFrame(frame);
  };
  const start = () => { if (!raf && api.active) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; };

  const layout = () => {
    const desktop = mq.matches;
    api.reduced = reduceMq.matches;
    if (!desktop) {
      /* PLAN-009 P1.4: small revolving orbit on phones/tablets — six 44px satellites ride the ring edge */
      for (const a of nodes) { a.style.left = "50%"; a.style.top = "50%"; a.style.translate = "none"; }
      const nbM = nav.getBoundingClientRect();
      if (!nbM.width) { api.active = false; api.paused = false; api.radius = 0; stop(); return; }
      cx = nbM.width / 2; cy = nbM.height / 2;
      radius = Math.max(60, Math.floor(nbM.width / 2 - 24));
      api.radius = radius; api.cx = cx; api.cy = cy;
      place();
      api.active = true;
      start();
      return;
    }
    const nb = nav.getBoundingClientRect();
    const cb = document.querySelector(".hero-copy") ? document.querySelector(".hero-copy").getBoundingClientRect() : null;
    const topNav = document.querySelector(".nav") ? document.querySelector(".nav").getBoundingClientRect() : null;
    const tele = document.querySelector(".telemetry") ? document.querySelector(".telemetry").getBoundingClientRect() : null;
    cx = nb.width / 2; cy = nb.height / 2;
    for (const a of nodes) { a.style.left = "50%"; a.style.top = "50%"; a.style.translate = "none"; }
    const halfW = Math.max(...nodes.map((a) => a.offsetWidth / 2));
    const halfH = Math.max(...nodes.map((a) => a.offsetHeight / 2));
    let r = nb.width * 0.34;
    if (cb) r = Math.min(r, cx + nb.left - cb.right - halfW - 12);
    r = Math.min(r, innerWidth - (nb.left + cx) - halfW - 10);
    if (topNav) r = Math.min(r, cy + nb.top - topNav.bottom - halfH - 14);
    if (tele) r = Math.min(r, tele.top - (nb.top + cy) - halfH - 12);
    radius = Math.max(120, Math.floor(r));
    api.radius = radius; api.cx = cx; api.cy = cy;
    place();
    api.active = true;
    start();
  };

  let hovered = null;
  const focusedNode = () => { const el = document.activeElement; return el && el.closest && el.closest(".orbit-node") ? el : null; };
  for (const a of nodes) {
    a.addEventListener("pointerenter", () => { hovered = a; setCaption(a); });
    a.addEventListener("pointerleave", () => { if (hovered === a) hovered = null; if (!focusedNode()) setCaption(null); });
    a.addEventListener("pointercancel", () => { if (hovered === a) hovered = null; if (!focusedNode()) setCaption(null); });
    a.addEventListener("touchstart", () => { setCaption(a); }, { passive: true });
  }
  nav.addEventListener("focusin", (e) => {
    const n = e.target && e.target.closest && e.target.closest(".orbit-node");
    if (n) { setCaption(n); }
  });
  nav.addEventListener("focusout", (e) => { if (e.target && e.target.closest && e.target.closest(".orbit-node")) { setCaption(hovered); } });
  if (btn) {
    btn.addEventListener("click", () => {
      userPaused = !userPaused;
      btn.setAttribute("aria-pressed", String(userPaused));
      btn.textContent = userPaused ? "เล่น" : "หยุด";
      btn.setAttribute("aria-label", userPaused ? "เล่นการหมุนวงโคจรต่อ" : "หยุดการหมุนวงโคจร");
    });
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { last = 0; } });
  mq.addEventListener("change", layout);
  reduceMq.addEventListener("change", layout);
  addEventListener("resize", layout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => layout());
  layout();
})();
