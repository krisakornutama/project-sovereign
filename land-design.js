/* land-design.js — เครื่องมือออกแบบที่ดินค่ายกล 8 ทิศ (ทำงานในเบราว์เซอร์ 100%)
   ฟังก์ชันหลัก: computePlan(opt) → ผัง + พิกัด + สมดุลน้ำ (บริสุทธิ์ ไม่แตะ DOM)
   ใช้คู่กับ land-design.html เท่านั้น — ไม่มี dependency ภายนอก ไม่ส่งข้อมูลออก */
(function () {
  'use strict';

  /* ═══════════════ 1. ค่าคงที่และข้อมูลภูมิอากาศ (ค่าประมาณรายภาค) ═══════════════ */
  var DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  var DIR_TH = { N: 'เหนือ', NE: 'ตะวันออกเฉียงเหนือ', E: 'ตะวันออก', SE: 'ตะวันออกเฉียงใต้', S: 'ใต้', SW: 'ตะวันตกเฉียงใต้', W: 'ตะวันตก', NW: 'ตะวันตกเฉียงเหนือ', C: 'กลางแปลง' };
  var DIR_VEC = { N: [0, -1], NE: [0.7071, -0.7071], E: [1, 0], SE: [0.7071, 0.7071], S: [0, 1], SW: [-0.7071, 0.7071], W: [-1, 0], NW: [-0.7071, -0.7071] };
  var OPP = { N: 'S', NE: 'SW', E: 'W', SE: 'NW', S: 'N', SW: 'NE', W: 'E', NW: 'SE' };
  var MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  var MDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  var RAI = 1600;

  /* ฝนรายเดือน (มม.) และการระเหยผิวน้ำเปิด (มม./วัน) — ค่าเฉลี่ยภูมิอากาศเพื่อดูแนวโน้ม ไม่ใช่สถานีตรวจวัด */
  var REGIONS = {
    central: { name: 'ภาคกลาง', rain: [10, 20, 35, 75, 190, 180, 175, 200, 290, 240, 45, 8], evap: [3.3, 3.9, 4.5, 4.8, 4.4, 4.0, 3.9, 3.8, 3.5, 3.3, 3.1, 3.1] },
    ne: { name: 'ภาคตะวันออกเฉียงเหนือ', rain: [5, 18, 40, 80, 180, 190, 170, 220, 240, 100, 15, 5], evap: [3.6, 4.2, 4.9, 5.3, 4.9, 4.5, 4.3, 4.1, 3.8, 3.6, 3.4, 3.4] },
    north: { name: 'ภาคเหนือ', rain: [8, 12, 25, 60, 170, 180, 200, 230, 250, 120, 40, 12], evap: [3.2, 3.8, 4.5, 5.0, 4.6, 4.2, 4.0, 3.9, 3.6, 3.4, 3.0, 3.0] },
    east: { name: 'ภาคตะวันออก', rain: [30, 50, 70, 120, 250, 380, 400, 380, 400, 270, 80, 20], evap: [3.5, 4.0, 4.4, 4.6, 4.1, 3.6, 3.6, 3.5, 3.3, 3.2, 3.2, 3.3] },
    west: { name: 'ภาคตะวันตก', rain: [10, 25, 40, 90, 170, 160, 150, 170, 230, 180, 50, 10], evap: [3.4, 4.0, 4.6, 4.9, 4.4, 4.0, 3.8, 3.7, 3.5, 3.3, 3.1, 3.1] },
    south: { name: 'ภาคใต้', rain: [100, 60, 90, 120, 180, 160, 170, 190, 200, 240, 330, 230], evap: [3.6, 3.9, 4.3, 4.2, 3.9, 3.6, 3.6, 3.5, 3.4, 3.3, 3.0, 3.1] }
  };
  /* runoff = สัดส่วนฝนที่ไหลลงหนอง, seepMM = น้ำซึม losses มม./วัน, depth = ความลึกหนองหลักที่แนะนำ (ม.) */
  var SOILS = {
    clay: { name: 'ดินเหนียว', runoff: 0.35, seepMM: 1.2, depth: 3.5, note: 'เก็บน้ำได้ดี บดอัดคันดินได้' },
    loam: { name: 'ดินร่วน / ร่วนปนทราย', runoff: 0.26, seepMM: 2.4, depth: 3.75, note: 'ซึมปานกลาง ควรบดอัดฐานหนอง' },
    sandy: { name: 'ดินทราย / ลูกรัง', runoff: 0.16, seepMM: 5.0, depth: 4.0, note: 'ซึมเร็วมาก ควรปูแผ่นรองก้นบ่อหรือหุ้มดินเหนียว' }
  };

  /* 9 ช่อง = ค่ายกล 8 ทิศ + แกนกลาง (สัดส่วนคอลัมน์/แถวของกรอบที่ดิน) */
  var COLS = [0.26, 0.32, 0.42], ROWS = [0.20, 0.36, 0.44];
  var ZONES = [
    { id: 'nw', r: 0, c: 0, short: 'ป่าพักฟื้น', name: 'ป่าพักฟื้น (ป่าชุ่มน้ำสำรอง)', gate: 'NW · ประตูพักใจ', color: '#14532d' },
    { id: 'n', r: 0, c: 1, short: 'แนวกันลม', name: 'แนวกันลมไผ่และไม้ผล', gate: 'N · ประตูกันลม', color: '#166534' },
    { id: 'ne', r: 0, c: 2, short: 'ป่าซับน้ำ', name: 'ป่าซับน้ำ + หลุมขนมครก', gate: 'NE · ประตูดูดซับ', color: '#15803d' },
    { id: 'w', r: 1, c: 0, short: 'แปลงปลูก', name: 'แปลงเพาะปลูกหลัก', gate: 'W · ประตูปลูก', color: '#4d7c0f' },
    { id: 'c', r: 1, c: 1, short: 'ลานกลาง', name: 'ลานส่วนตัว + สวนครัว', gate: 'C · แกนกลาง', color: '#0f766e' },
    { id: 'e', r: 1, c: 2, short: 'บำบัดน้ำ', name: 'บำบัดน้ำเทา + ปุ๋ยหมัก', gate: 'E · ประตูระบาย', color: '#0e7490' },
    { id: 'sw', r: 2, c: 0, short: 'บ้าน+โซลาร์', name: 'บ้าน + โซลาร์ + บ่อปลานิล', gate: 'SW · ประตูพัก', color: '#b45309' },
    { id: 's', r: 2, c: 1, short: 'ทางเข้า', name: 'ทางเข้า + ลานจอด', gate: 'S · ประตูเปิด', color: '#475569' },
    { id: 'se', r: 2, c: 2, short: 'หนองน้ำหลัก', name: 'หนองน้ำหลัก + ทางล้น', gate: 'SE · ประตูภาพ', color: '#0369a1' }
  ];
  (function () {
    var cu = [0, COLS[0], COLS[0] + COLS[1]], cv = [0, ROWS[0], ROWS[0] + ROWS[1]];
    ZONES.forEach(function (z) {
      z.u0 = cu[z.c]; z.u1 = cu[z.c] + COLS[z.c];
      z.v0 = cv[z.r]; z.v1 = cv[z.r] + ROWS[z.r];
      z.uc = (z.u0 + z.u1) / 2; z.vc = (z.v0 + z.v1) / 2;
    });
  })();

  /* ═══════════════ 2. เรขาคณิตพื้นฐาน ═══════════════ */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rectPoly(w, l) { return [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: l }, { x: 0, y: l }]; }
  function polyArea(poly) {
    var a = 0;
    for (var i = 0; i < poly.length; i++) { var p = poly[i], q = poly[(i + 1) % poly.length]; a += p.x * q.y - q.x * p.y; }
    return Math.abs(a) / 2;
  }
  function polyCentroid(poly) {
    var a = 0, cx = 0, cy = 0;
    for (var i = 0; i < poly.length; i++) {
      var p = poly[i], q = poly[(i + 1) % poly.length], f = p.x * q.y - q.x * p.y;
      a += f; cx += (p.x + q.x) * f; cy += (p.y + q.y) * f;
    }
    if (Math.abs(a) < 1e-9) {
      var sx = 0, sy = 0; poly.forEach(function (p) { sx += p.x; sy += p.y; });
      return { x: sx / poly.length, y: sy / poly.length };
    }
    a /= 2; return { x: cx / (6 * a), y: cy / (6 * a) };
  }
  function bbox(poly) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    poly.forEach(function (p) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  function pointInPoly(x, y, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function polyPerim(poly) {
    var s = 0;
    for (var i = 0; i < poly.length; i++) { var p = poly[i], q = poly[(i + 1) % poly.length]; s += Math.hypot(q.x - p.x, q.y - p.y); }
    return s;
  }
  function distPointToPoly(px, py, poly) {
    var best = Infinity;
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i], b = poly[(i + 1) % poly.length];
      var vx = b.x - a.x, vy = b.y - a.y, L2 = vx * vx + vy * vy;
      var t = L2 > 0 ? clamp(((px - a.x) * vx + (py - a.y) * vy) / L2, 0, 1) : 0;
      var d = Math.hypot(px - (a.x + t * vx), py - (a.y + t * vy));
      if (d < best) best = d;
    }
    return best;
  }

  /* ═══════════════ 3. การหมุน/พลิกค่ายกล (dihedral 8 แบบ) ═══════════════ */
  function applyT(t, u, v) {
    if (t.mirror) u = 1 - u;
    if (t.rot === 90) return { u: 1 - v, v: u };
    if (t.rot === 180) return { u: 1 - u, v: 1 - v };
    if (t.rot === 270) return { u: v, v: 1 - u };
    return { u: u, v: v };
  }
  function invT(t, U, V) {
    var u, v;
    if (t.rot === 90) { u = V; v = 1 - U; }
    else if (t.rot === 180) { u = 1 - U; v = 1 - V; }
    else if (t.rot === 270) { u = 1 - V; v = U; }
    else { u = U; v = V; }
    if (t.mirror) u = 1 - u;
    return { u: u, v: v };
  }
  var T_LIST = [];
  [0, 90, 180, 270].forEach(function (r) { T_LIST.push({ rot: r, mirror: false }); });
  [0, 90, 180, 270].forEach(function (r) { T_LIST.push({ rot: r, mirror: true }); });

  function unitToWorld(t, u, v, bb) {
    var q = applyT(t, u, v);
    return { x: bb.x + q.u * bb.w, y: bb.y + q.v * bb.h };
  }
  function dirFrom(c0, p) {
    var dx = p.x - c0.x, dy = p.y - c0.y;
    if (Math.hypot(dx, dy) < 1e-6) return 'C';
    var ang = Math.atan2(dx, -dy);
    var idx = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8;
    return DIRS[idx];
  }
  var CANON_DIR = { nw: 'NW', n: 'N', ne: 'NE', w: 'W', c: 'C', e: 'E', sw: 'SW', s: 'S', se: 'SE' };
  function dirAfterT(t, key) {
    if (key === 'C' || !DIR_VEC[key]) return 'C';
    var v = DIR_VEC[key], dx = v[0], dy = v[1], nx, ny;
    if (t.mirror) dx = -dx;
    if (t.rot === 90) { nx = -dy; ny = dx; dx = nx; dy = ny; }
    else if (t.rot === 180) { dx = -dx; dy = -dy; }
    else if (t.rot === 270) { nx = dy; ny = -dx; dx = nx; dy = ny; }
    var idx = ((Math.round(Math.atan2(dx, -dy) / (Math.PI / 4)) % 8) + 8) % 8;
    return DIRS[idx];
  }
  function cosTo(p, c0, dirKey) {
    var v = DIR_VEC[dirKey]; if (!v) return 0;
    var dx = p.x - c0.x, dy = p.y - c0.y, len = Math.hypot(dx, dy) || 1;
    return (dx * v[0] + dy * v[1]) / len;
  }
  function zoneAtUnit(u, v) {
    for (var i = 0; i < ZONES.length; i++) {
      var z = ZONES[i];
      if (u >= z.u0 && u <= z.u1 && v >= z.v0 && v <= z.v1) return i;
    }
    return v < ROWS[0] ? (u < COLS[0] ? 0 : u < COLS[0] + COLS[1] ? 1 : 2)
      : v < ROWS[0] + ROWS[1] ? (u < COLS[0] ? 3 : u < COLS[0] + COLS[1] ? 4 : 5)
        : (u < COLS[0] ? 6 : u < COLS[0] + COLS[1] ? 7 : 8);
  }

  /* ═══════════════ 4. แปลงรูปที่ลากในภาพ → พิกัดจริง (เมตร, เหนือขึ้น) ═══════════════ */
  var NORTH_ROT = { up: [1, 0, 0, 1], right: [0, 1, -1, 0], down: [-1, 0, 0, -1], left: [0, -1, 1, 0] };
  function traceWorld(points, edgeIdx, edgeLen, north, vbW, vbH) {
    if (!points || points.length < 3 || !(edgeLen > 0)) return null;
    var n = points.length, i = ((edgeIdx % n) + n) % n, j = (i + 1) % n;
    var px = Math.hypot(points[j].x - points[i].x, points[j].y - points[i].y);
    if (!(px > 0.5)) return null;
    var s = edgeLen / px, R = NORTH_ROT[north] || NORTH_ROT.up;
    var raw = points.map(function (p) { return { x: s * (R[0] * p.x + R[1] * p.y), y: s * (R[2] * p.x + R[3] * p.y) }; });
    var minx = Infinity, miny = Infinity;
    raw.forEach(function (p) { if (p.x < minx) minx = p.x; if (p.y < miny) miny = p.y; });
    var poly = raw.map(function (p) { return { x: p.x - minx, y: p.y - miny }; });
    return {
      poly: poly, area: polyArea(poly), vbW: vbW || 1, vbH: vbH || 1,
      matrix: { a: s * R[0], b: s * R[2], c: s * R[1], d: s * R[3], e: -minx, f: -miny }
    };
  }


  function nf(v, d) {
    if (!isFinite(v)) return '—';
    d = d == null ? 0 : d;
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  /* ═══════════════ 5. สมดุลน้ำรายเดือน (หนองหลัก + หลังคา → ถัง → ใช้น้ำ) ═══════════════ */
  function waterBalance(o) {
    var R = REGIONS[o.region] || REGIONS.central, soil = SOILS[o.soil] || SOILS.clay;
    var land = o.area, pondA = o.pondArea, fishA = o.fishArea, roofA = o.roofArea, people = o.people, pondVol = o.pondVol;
    var tankCap = o.tankL / 1000, tank = tankCap * 0.35, storage = pondVol;
    var months = [], roofYear = 0, overflowYear = 0, shortYear = 0, tankSpillYear = 0, useYear = 0;
    for (var m = 0; m < 12; m++) {
      var rain = o.rain ? +o.rain[m] : R.rain[m], e = R.evap[m], d = MDAYS[m], rainM = rain / 1000;
      var landCatch = Math.max(0, land - pondA - roofA);
      var runIn = rainM * (pondA * 0.95 + landCatch * soil.runoff);
      var roofIn = rainM * roofA * 0.85;
      roofYear += roofIn;
      var preTank = tank + roofIn, tankSpill = Math.max(0, preTank - tankCap); tank = Math.min(tankCap, preTank);
      var use = people * 150 / 1000 * d;
      var useTank = Math.min(tank, people * 60 / 1000 * d); tank -= useTank;
      var usePond = Math.max(0, use - useTank);
      var evap = e / 1000 * d * (pondA + fishA * 0.6);
      var seep = soil.seepMM / 1000 * d * (pondA + fishA * 0.8);
      var inflow = runIn + tankSpill, outflow = evap + seep + usePond;
      var after = storage + inflow - outflow;
      var spill = Math.max(0, after - pondVol), short = Math.max(0, -after);
      storage = clamp(after, 0, pondVol);
      overflowYear += spill; shortYear += short; tankSpillYear += tankSpill; useYear += use;
      var pct = pondVol > 0 ? storage / pondVol : 0;
      var status = short > 0.5 ? 'ขาดน้ำ' : spill > 0.5 ? 'ล้น' : pct < 0.3 ? 'เฝ้าระวัง' : 'ปกติ';
      months.push({ name: MONTHS[m], rain: rain, inflow: inflow, outflow: outflow, storage: storage, pct: pct, spill: spill, short: short, status: status, evap: evap, seep: seep, usePond: usePond, runIn: runIn, tankSpill: tankSpill, roofIn: roofIn, tank: tank });
    }
    var minPct = 1, minMonth = 0, cntShort = 0, cntSpill = 0, cntWatch = 0;
    months.forEach(function (x, i) {
      if (x.pct < minPct) { minPct = x.pct; minMonth = i; }
      if (x.short > 0.5) cntShort++; if (x.spill > 0.5) cntSpill++; if (x.status === 'เฝ้าระวัง') cntWatch++;
    });
    return { months: months, roofYear: roofYear, overflowYear: overflowYear, shortYear: shortYear, tankSpillYear: tankSpillYear, useYear: useYear, tankCap: tankCap, minPct: minPct, minMonth: minMonth, cntShort: cntShort, cntSpill: cntSpill, cntWatch: cntWatch };
  }

  /* ═══════════════ 5b. ข้อมูลหน้างานจริง: ฝนรายเดือน CSV + ประมาณราคา BOQ ═══════════════ */
  function cleanRainMonths(arr) {
    if (!Array.isArray(arr) || arr.length !== 12) return null;
    var out = [];
    for (var i = 0; i < 12; i++) {
      var v = +arr[i];
      if (!isFinite(v) || v < 0 || v > 3000) return null;
      out.push(Math.round(v * 10) / 10);
    }
    return out;
  }
  /* รับ CSV 12 ค่า (มม./เดือน) — รองรับ 1 บรรทัด 12 ค่า หรือ 12 บรรทัด "ชื่อเดือน,ค่า" หรือ "x,y" */
  function parseRainCsv(text) {
    if (typeof text !== 'string') return { ok: false, error: 'ไฟล์ CSV ฝนว่างหรืออ่านไม่ได้' };
    var raw = text.replace(/^\uFEFF/, '').split(/\r?\n/), vals = [], nums = [], bad = [];
    raw.forEach(function (line) {
      var ln = line.trim();
      if (!ln || ln.charAt(0) === '#') return;
      var parts = ln.split(/[;,\t\s]+/).filter(Boolean);
      for (var i = parts.length - 1; i >= 0; i--) {
        var n = Number(parts[i]);
        if (isFinite(n) && parts[i] !== '') { nums.push({ v: n, line: ln }); break; }
      }
    });
    if (nums.length !== 12) return { ok: false, error: 'ต้องมีฝนรายเดือนครบ 12 ค่า (มม./เดือน) — พบ ' + nums.length + ' ค่า' };
    var arr = nums.map(function (x) { return x.v; });
    vals = cleanRainMonths(arr);
    if (!vals) return { ok: false, error: 'ค่าฝนต้องเป็นตัวเลข 0–3,000 มม./เดือน' };
    var total = vals.reduce(function (a, b) { return a + b; }, 0);
    return { ok: true, mm: vals, total: Math.round(total) };
  }

  var BOQ_RATES = {
    excav: 180, haul: 1500, vetiver: 12, bamboo: 120, fruit: 150, catchPit: 320,
    pipe: 220, channel: 85, solar: 32000, tank: 6, pumpSet: 28500, reed: 900, septic: 18000
  };
  /* ประมาณราคาเบื้องต้นจากปริมาณจริงใน plan.boq — ราคาต่อหน่วยเป็นค่ากลางเพื่อตั้งงบ ไม่ใช่ใบเสนอราคา */
  function computeBoqCost(plan) {
    if (!plan || !plan.boq) return { items: [], subtotal: 0, contingency: 0, total: 0 };
    var q = plan.boq, h = plan.house || {}, w = plan.waste || {};
    var raw = [
      ['pondExc', 'ขุดดินหนองน้ำหลัก', q.pondExc, 'ลบ.ม.', BOQ_RATES.excav],
      ['fishExc', 'ขุดดินบ่อปลาแยก', q.fishExc, 'ลบ.ม.', BOQ_RATES.excav],
      ['trucks', 'ขนย้ายดินส่วนเกิน (รถ 10 ล้อ)', q.trucks, 'เที่ยว', BOQ_RATES.haul],
      ['vetiver', 'หญ้าแฝกกันเซาะรอบหนอง', q.vetiver, 'กล้า', BOQ_RATES.vetiver],
      ['bamboo', 'ไผ่แนวกันลม', q.bamboo, 'กอ', BOQ_RATES.bamboo],
      ['fruitTrees', 'ไม้ผลและไม้ยืนต้น', q.fruitTrees, 'ต้น', BOQ_RATES.fruit],
      ['catchPits', 'หลุมขนมครก', q.catchPits, 'หลุม', BOQ_RATES.catchPit],
      ['pipes', 'ท่อส่งน้ำและรางน้ำ', q.pipes, 'ม.', BOQ_RATES.pipe],
      ['channel', 'คูชะลอและคลองไส้ไก่', (q.channelLen || 0) + (q.swaleLen || 0), 'ม.', BOQ_RATES.channel],
      ['solar', 'ชุดโซลาร์หลังคา', Math.round((h.solarKW || 0) * 10) / 10, 'kW', BOQ_RATES.solar],
      ['tank', 'ถังพักน้ำ', h.tankL || 0, 'ลิตร', BOQ_RATES.tank],
      ['pumpSet', 'ปั๊มโซลาร์ + ทุ่นลอย + ชุดกรอง', 1, 'ชุด', BOQ_RATES.pumpSet],
      ['reed', 'บ่อรากพืชบำบัดน้ำเทา', w.reedArea || 0, 'ตร.ม.', BOQ_RATES.reed],
      ['septic', 'บ่อเกรอะ + บ่อดักไขมัน', 1, 'ชุด', BOQ_RATES.septic]
    ];
    var items = raw.map(function (r) {
      var qty = Math.round((+r[2] || 0) * 10) / 10;
      return { key: r[0], label: r[1], qty: qty, unit: r[3], rate: r[4], amount: Math.round(qty * r[4]) };
    });
    var subtotal = items.reduce(function (s, it) { return s + it.amount; }, 0);
    var contingency = Math.round(subtotal * 0.1);
    return { items: items, subtotal: subtotal, contingency: contingency, total: subtotal + contingency, currency: 'THB', note: 'ราคากลางประมาณเพื่อตั้งงบเบื้องต้น — ต้องสอบราคาหน้างานจริง' };
  }

  /* ═══════════════ 6. คำนวณผังทั้งหมด (pure) ═══════════════ */
  function computePlan(opt) {
    opt = opt || {};
    var isImg = opt.mode === 'image', poly;
    if (isImg) {
      poly = (opt.poly || []).map(function (p) { return { x: +p.x, y: +p.y }; });
    } else {
      var w = +opt.w, l = +opt.l;
      if (!(w >= 4) || !(l >= 4)) return { error: 'กรุณากรอกกว้างและยาวเป็นตัวเลขตั้งแต่ 4 เมตรขึ้นไป' };
      if (w > 5000 || l > 5000) return { error: 'ด้านยาวเกิน 5,000 เมตร — ตรวจตัวเลขอีกครั้ง' };
      poly = rectPoly(w, l);
    }
    if (!poly || poly.length < 3) return { error: 'ขอบเขตที่ดินต้องมีอย่างน้อย 3 จุด' };
    var area = polyArea(poly);
    if (!(area > 20)) return { error: 'พื้นที่น้อยกว่า 20 ตร.ม. หรือแนวเขตซ้อนทับกัน — วาดขอบเขตใหม่' };
    var bb = bbox(poly);
    if (!(bb.w > 0.5) || !(bb.h > 0.5)) return { error: 'ขอบเขตที่ดินแคบเกินไป' };
    var c0 = polyCentroid(poly);
    var lowAuto = !opt.low || opt.low === 'auto';
    var low = (!lowAuto && DIR_VEC[opt.low]) ? opt.low : 'S';
    var road = (opt.road && opt.road !== 'none' && DIR_VEC[opt.road]) ? opt.road : 'none';
    var high = OPP[low];

    /* เลือกการหมุน/พลิก 8 แบบที่ทำให้ หนองน้ำ→จุดต่ำ, ประตู→ถนน, บ้าน→ด้านแดด, ป่าซับน้ำ→ด้านสูง */
    var best = null;
    T_LIST.forEach(function (T) {
      var pSE = unitToWorld(T, 0.79, 0.78, bb), pS = unitToWorld(T, 0.42, 0.78, bb);
      var pSW = unitToWorld(T, 0.13, 0.78, bb), pNE = unitToWorld(T, 0.79, 0.10, bb);
      var sc = 3.2 * cosTo(pSE, c0, low)
        + (road !== 'none' ? 2.2 * cosTo(pS, c0, road) : 0.25 * cosTo(pS, c0, 'S'))
        + 0.9 * cosTo(pSW, c0, 'S')
        + 0.7 * cosTo(pNE, c0, high);
      if (!best || sc > best.sc + 1e-9) best = { T: T, sc: sc };
    });
    var T = best.T;
    function M(u, v) { return unitToWorld(T, u, v, bb); }

    /* สุ่มกริดในขอบเขตที่ดิน → แปลงกลับเป็นพิกัดค่ายกล → สะสมพื้นที่/จุดศูนย์กลางรายโซน */
    var zs = ZONES.map(function () { return { raw: 0, sx: 0, sy: 0 }; });
    var NX = 130, NY = clamp(Math.round(NX * bb.h / bb.w), 16, 230);
    var cw = bb.w / NX, ch = bb.h / NY, cellA = cw * ch;
    for (var iy = 0; iy < NY; iy++) {
      var y = bb.y + (iy + 0.5) * ch;
      for (var ix = 0; ix < NX; ix++) {
        var x = bb.x + (ix + 0.5) * cw;
        if (!pointInPoly(x, y, poly)) continue;
        var U = (x - bb.x) / bb.w, V = (y - bb.y) / bb.h, q = invT(T, U, V), zi = zoneAtUnit(q.u, q.v), s = zs[zi];
        s.raw += cellA; s.sx += x * cellA; s.sy += y * cellA;
      }
    }
    var sumRaw = 0; zs.forEach(function (s) { sumRaw += s.raw; });
    if (!(sumRaw > 0)) return { error: 'อ่านขอบเขตที่ดินไม่ได้ — ลองวาดขอบเขตใหม่ให้เป็นรูปปิด' };
    var corr = area / sumRaw;
    var zones = ZONES.map(function (z, i) {
      var s = zs[i];
      var o = {
        id: z.id, name: z.name, short: z.short, gate: z.gate, color: z.color, r: z.r, c: z.c,
        area: s.raw * corr,
        cx: s.raw > 0 ? s.sx / s.raw : c0.x, cy: s.raw > 0 ? s.sy / s.raw : c0.y
      };
      o.dir = z.id === 'c' ? 'C' : dirAfterT(T, CANON_DIR[z.id]);
      return o;
    });
    var byId = {}; zones.forEach(function (z) { byId[z.id] = z; });

    var regionKey = REGIONS[opt.region] ? opt.region : 'central', region = REGIONS[regionKey];
    var soilKey = SOILS[opt.soil] ? opt.soil : 'clay', soil = SOILS[soilKey];
    var rainOverride = cleanRainMonths(opt.rain);
    var rainCustom = !!rainOverride;
    var people = clamp(Math.round(+opt.people || 4), 1, 30);
    var se = byId.se, sw = byId.sw, ne = byId.ne, n = byId.n, nw = byId.nw;
    if (se.area < 4) return { error: 'ไม่พบพื้นที่โซนหนองน้ำหลักในผังนี้ — ขอบเขตที่ดินแคบหรือผิดรูปเกินไป' };

    /* ── หนองน้ำหลัก: วงรีธรรมชาติในโซน SE (จุดต่ำสุด) ── */
    var depth = soil.depth;
    var pa = 0.203 * bb.w, pb = 0.213 * bb.h;
    var pondArea = Math.min(se.area * 0.82, Math.PI * pa * pb);
    if (!(pondArea > 3)) return { error: 'โซนหนองน้ำหลักเล็กเกินไป (ต่ำกว่า 4 ตร.ม.)' };
    var k = Math.sqrt(pondArea / (Math.PI * pa * pb));
    var pondC = { u: 0.79, v: 0.78 };
    var pondPoly = [];
    for (var bi = 0; bi < 24; bi++) {
      var th = bi / 24 * Math.PI * 2;
      var mod = 1 + 0.05 * Math.sin(3 * th + 0.7) + 0.035 * Math.cos(2 * th - 0.4) + 0.02 * Math.sin(5 * th);
      pondPoly.push(M(pondC.u + 0.203 * k * mod * Math.cos(th), pondC.v + 0.213 * k * mod * Math.sin(th)));
    }
    pondArea = polyArea(pondPoly);
    var pondVol = pondArea * depth;
    var pondPerim = polyPerim(pondPoly);
    var pondEdge = { x: M(pondC.u + 0.203 * k * 0.72, pondC.v + 0.213 * k * 0.72).x, y: M(pondC.u + 0.203 * k * 0.72, pondC.v + 0.213 * k * 0.72).y };

    /* ── บ่อปลานิลแยกจากหนองหลัก ── */
    var fishArea = area >= 800 ? 16 : 9, fishDepth = 1.3, fishShrunk = false;
    var fishR = Math.sqrt(fishArea / Math.PI);
    var maxFishR = Math.min(0.10 * bb.w, 0.11 * bb.h);
    if (fishR > maxFishR) { fishR = maxFishR; fishArea = Math.PI * fishR * fishR; fishShrunk = true; }
    var fishVol = fishArea * fishDepth;
    var fishC = M(0.055 + 0.8 * fishR / bb.w, 0.885);

    /* ── บ้าน + โซลาร์ + ถังน้ำ (โซน SW) ── */
    var desiredFoot = 60 + people * 10;
    var maxFit = sw.area * 0.5;
    var footprint = Math.max(8, Math.round(Math.min(desiredFoot, Math.max(8, maxFit))));
    var houseScaled = footprint < desiredFoot - 1;
    var houseW = Math.sqrt(footprint * 1.25), houseD = footprint / houseW;
    var houseC = M(0.13, 0.675);
    var solarKW = Math.round((2 + people * 0.6) * 10) / 10;
    var panels = Math.ceil(solarKW * 1000 / 450), panelArea = panels * 2.1;
    var tankL = clamp(2000 + people * 500, 2000, 5000);
    var roofArea = footprint * 1.15;

    /* ── บำบัดน้ำเทา + บ่อเกรอะ (โซน E) ── */
    var reedArea = Math.max(6, Math.round(people * 150 * 0.7 / 40 * 10) / 10);
    var reedR = Math.min(Math.sqrt(reedArea / Math.PI), 0.085 * Math.min(bb.w, bb.h));
    var reedC = M(0.79, 0.50);
    var septicC = M(0.635, 0.235);
    var septicDist = distPointToPoly(septicC.x, septicC.y, pondPoly);
    var compostC = M(0.93, 0.24);

    /* ── ประมาณการดิน/อุปกรณ์ ── */
    var pondExc = pondVol * 1.15, fishExc = fishVol * 1.12, totalExc = pondExc + fishExc;
    var boq = {
      pondExc: Math.round(pondExc), fishExc: Math.round(fishExc), totalExc: Math.round(totalExc), trucks: Math.ceil(totalExc / 10),
      vetiver: Math.ceil(pondPerim / 0.15 / 10) * 10,
      bamboo: Math.max(8, Math.ceil((n.area / 5) / 2) * 2),
      fruitTrees: Math.max(4, Math.floor((ne.area + nw.area) / 16)),
      catchPits: Math.max(6, Math.round(ne.area / 5)),
      pipes: Math.round((bb.w + bb.h) * 0.7 + 25),
      swaleLen: Math.round((bb.w + bb.h) * 0.55 + 15),
      channelLen: Math.round((bb.w + bb.h) * 0.85 + 20),
      spillWidth: 1.5
    };

    var water = waterBalance({ region: regionKey, soil: soilKey, area: area, pondArea: pondArea, fishArea: fishArea, roofArea: roofArea, people: people, pondVol: pondVol, tankL: tankL, rain: rainOverride });

    /* ── จุดเสี่ยง/ข้อควรระวัง (สร้างจากตัวเลขจริงของผัง) ── */
    var W = [];
    var shortNames = water.months.filter(function (m) { return m.short > 0.5; }).map(function (m) { return m.name; });
    var spillNames = water.months.filter(function (m) { return m.spill > 0.5; }).map(function (m) { return m.name; });
    var watchNames = water.months.filter(function (m) { return m.status === 'เฝ้าระวัง'; }).map(function (m) { return m.name; });
    if (shortNames.length) W.push('เดือนที่น้ำในหนองไม่พอ: ' + shortNames.join(' ') + ' — รวมขาด ' + nf(water.shortYear, 0) + ' ลบ.ม. ควรขุดหนองลึกขึ้น เพิ่มถังสำรอง หรือลดพื้นที่ปลูกในหน้าแล้ง');
    if (spillNames.length) W.push('เดือนที่น้ำล้นทางล้น: ' + spillNames.join(' ') + ' — ทำทางน้ำล้นกว้าง ~' + nf(boq.spillWidth, 1) + ' ม. ปูหญ้าแฝกกันดินเซาะ และคุมทางไหลเข้าหนอง');
    if (watchNames.length) W.push('เดือนที่ระดับน้ำต่ำกว่า 30% ของหนอง: ' + watchNames.join(' ') + ' — ควรมีบ่อซับน้ำสำรองและลดการใช้น้ำช่วงแล้ง');
    if (soilKey === 'sandy') W.push('ดินทราย/ลูกรังน้ำซึมเร็วมาก — ควรปูแผ่นรองก้นบ่อ (HDPE) หรือบดอัดชั้นดินเหนียวหนา ≥ 30 ซม. ก่อนเก็บน้ำ');
    if (septicDist < 30) W.push('บ่อเกรอะห่างจากขอบหนองหลัก ~' + nf(septicDist, 1) + ' ม. (ต่ำกว่าเกณฑ์ 30 ม.) — ย้ายจุดบ่อเกรอะไปทางเหนือ/ตะวันตกของแปลง หรือเพิ่มระยะกันซึม');
    if (houseScaled) W.push('โซนบ้านมีพื้นที่ ' + nf(sw.area, 0) + ' ตร.ม. ไม่พอต่อบ้าน ' + nf(desiredFoot, 0) + ' ตร.ม. — ผังย่อบ้านเหลือ ' + nf(footprint, 0) + ' ตร.ม. หรือควรขยายที่ดิน');
    if (fishShrunk) W.push('พื้นที่ไม่พอบ่อปลาขนาด 4×4 ม. — ผังย่อบ่อปลาเหลือ ' + nf(fishArea, 1) + ' ตร.ม. ควรขยายที่ดินหรือทำบ่อปลาร่วมกับระบบอื่น');
    if (se.area < area * 0.06) W.push('โซนหนองน้ำหลักเล็กกว่า 6% ของที่ดิน — น้ำสำรองอาจไม่พอ ควรขยายโซนหนองหรือเพิ่มบ่อซับน้ำ');
    if (road === 'none') W.push('ไม่ได้ระบุด้านติดถนน — ระบบสมมติประตูทางเข้าด้านทิศใต้ของค่ายกล ควรตรวจทางเข้าจริงอีกครั้ง');
    if (people >= 12) W.push('จำนวนคนในบ้านมาก (' + people + ' คน) — ตรวจขนาดถังสำรอง บ่อเกรอะ และพื้นที่โซลาร์ให้พอจริง');
    if (isImg) W.push('มาตราส่วนภาพคำนวณจากด้านอ้างอิงที่คุณกรอก (' + nf(+opt.edgeLen || 0, 1) + ' ม.) — ควรเทียบกับโฉนดหรือพิกัด GPS ก่อนขุด');
    if (rainCustom) W.push('ใช้ข้อมูลฝนรายเดือนจากไฟล์ที่นำเข้า (รวม ' + nf(rainOverride.reduce(function (a, b) { return a + b; }, 0), 0) + ' มม./ปี) แทนค่าเฉลี่ยภาค — ตรวจที่มาของข้อมูลสถานีและช่วงปีให้ชัดเจนก่อนใช้');
    else W.push('ค่าฝนและการระเหยเป็นค่าเฉลี่ยรายภาค ไม่ใช่สถานีตรวจวัดจริง — ตรวจข้อมูลสถานีใกล้แปลงและระดับน้ำจริงก่อนตัดสินใจขุด');

    var plan = {
      ok: true, mode: isImg ? 'image' : 'rect', poly: poly, bbox: bb, area: area, areaRai: area / RAI,
      transform: T, rot: T.rot, mirror: T.mirror, score: best.sc,
      low: low, lowAuto: lowAuto, road: road, roadNone: road === 'none',
      regionKey: regionKey, regionName: region.name, soilKey: soilKey, soilName: soil.name, soilNote: soil.note,
      rainOverride: rainOverride, rainCustom: rainCustom,
      people: people, zones: zones, byId: byId, centroid: c0, M: M,
      pond: { area: pondArea, depth: depth, volume: pondVol, poly: pondPoly, center: M(pondC.u, pondC.v), r: Math.sqrt(pondArea / Math.PI), u: pondC.u, v: pondC.v, k: k, edge: pondEdge, perim: pondPerim },
      fish: { area: fishArea, depth: fishDepth, volume: fishVol, r: fishR, center: fishC, shrunk: fishShrunk },
      house: { center: houseC, w: houseW, d: houseD, footprint: footprint, desired: desiredFoot, scaled: houseScaled, roofArea: roofArea, solarKW: solarKW, panels: panels, panelArea: panelArea, tankL: tankL },
      waste: { reedArea: reedArea, reedR: reedR, reedC: reedC, septicC: septicC, septicDist: septicDist, compostC: compostC },
      boq: boq, water: water, warnings: W,
      image: isImg && opt.image ? opt.image : null
    };
    plan.cost = computeBoqCost(plan);
    return plan;
  }


  /* ═══════════════ 7. สร้าง SVG แปลน (สตริง) ═══════════════ */
  function fmtPts(arr) { return arr.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' '); }
  function niceLen(v) {
    if (!(v > 0)) return 10;
    var e = Math.pow(10, Math.floor(Math.log(v) / Math.LN10)), f = v / e;
    return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * e;
  }

  var GATE_NO = { n: '1', ne: '2', e: '3', se: '4', s: '5', sw: '6', w: '7', nw: '8' };
  function gateCall(id) {
    switch (id) {
      case 'n': return ['กันลม', 'ป่าไผ่ / ไม้ผล'];
      case 'ne': return ['ดูดซับ', 'คลองไส้ไก่ & ป่า 3 ชั้น'];
      case 'e': return ['บำบัด', 'บ่อดักไขมัน / กรองน้ำ'];
      case 'se': return ['หนองหลัก', 'บ่อน้ำ / จุดต่ำสุด'];
      case 's': return ['ทางเข้า', 'ลานจอด & อาคารบริการ'];
      case 'sw': return ['บ้าน & โซลาร์เซลล์', 'บ้านพัก โซลาร์ ถังน้ำ'];
      case 'w': return ['แปลงปลูก', 'ผักผลไม้หมุนเวียน'];
      default: return ['ป่าชุ่มน้ำ', 'ไม้พี่เลี้ยงเก็บความชื้น'];
    }
  }

  function buildPlanSvg(plan) {
    var bb = plan.bbox, Wb = bb.w, Hb = bb.h, M = plan.M, poly = plan.poly;
    var C = 0.86, SV = 0.42, CX = 500, CY = 300, VW = 1000, VH = 560;
    var sc = 520 / Math.max(1e-6, (Wb + Hb) * C);
    var xc = bb.x + Wb / 2, yc = bb.y + Hb / 2;
    function P(x, y) { return { x: CX + sc * C * ((x - xc) - (y - yc)), y: CY + sc * SV * ((x - xc) + (y - yc)) }; }
    function PS(x, y) { var q = P(x, y); return q.x.toFixed(1) + ',' + q.y.toFixed(1); }
    function MU(u, v) { var q = M(u, v); return P(q.x, q.y); }
    function mus(u, v) { var q = M(u, v); return PS(q.x, q.y); }
    function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
    var o = [];
    o.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + VW + ' ' + VH + '" width="1000" height="560" role="img" aria-label="แผนผังค่ายกล 8 ทิศอัตโนมัติ — ไดอะแกรมไอโซเมตริกพร้อมคำอธิบายทั้ง 8 ประตู" style="width:100%;height:auto;display:block">');
    o.push('<defs>' +
      '<clipPath id="ldClip"><polygon points="' + poly.map(function (q) { return PS(q.x, q.y); }).join(' ') + '"/></clipPath>' +
      '<linearGradient id="ldSurf" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#123c3a"/><stop offset="52%" stop-color="#0d2f30"/><stop offset="100%" stop-color="#0a2230"/></linearGradient>' +
      '<linearGradient id="ldSide" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0b2a2c"/><stop offset="100%" stop-color="#06141d"/></linearGradient>' +
      '<radialGradient id="ldPond" cx="40%" cy="36%" r="76%"><stop offset="0%" stop-color="#38bdf8"/><stop offset="55%" stop-color="#0e7490"/><stop offset="100%" stop-color="#083344"/></radialGradient>' +
      '<linearGradient id="ldRoof" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1d4ed8"/><stop offset="100%" stop-color="#0e7490"/></linearGradient>' +
      '<radialGradient id="ldGlow" cx="50%" cy="46%" r="55%"><stop offset="0%" stop-color="#34d399" stop-opacity=".16"/><stop offset="100%" stop-color="#34d399" stop-opacity="0"/></radialGradient>' +
      '<filter id="ldSoft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter>' +
      '</defs>');
    o.push('<rect x="0" y="0" width="' + VW + '" height="' + VH + '" rx="14" fill="#07121c"/>');
    o.push('<rect x="0" y="0" width="' + VW + '" height="' + VH + '" rx="14" fill="url(#ldGlow)"/>');
    /* faint blueprint grid */
    var grid = '<g stroke="#3f7f8c" stroke-opacity=".10" stroke-width="1">';
    for (var gx = 40; gx < VW; gx += 40) grid += '<line x1="' + gx + '" y1="0" x2="' + gx + '" y2="' + VH + '"/>';
    for (var gy = 40; gy < VH; gy += 40) grid += '<line x1="0" y1="' + gy + '" x2="' + VW + '" y2="' + gy + '"/>';
    o.push(grid + '</g>');

    /* projected plot corners (order follows poly: TL, TR, BR, BL) */
    var corners = poly.map(function (q) { return P(q.x, q.y); });
    var cMinX = Math.min.apply(null, corners.map(function (q) { return q.x; })), cMaxX = Math.max.apply(null, corners.map(function (q) { return q.x; }));
    var cMaxY = Math.max.apply(null, corners.map(function (q) { return q.y; }));
    var TH = 22;
    /* under-glow + extruded earth sides */
    o.push('<ellipse cx="' + CX + '" cy="' + (CY + 12) + '" rx="270" ry="128" fill="#0a2a2a" opacity=".55" filter="url(#ldSoft)"/>');
    o.push('<polygon points="' + corners.map(function (q) { return q.x.toFixed(1) + ',' + (q.y + TH).toFixed(1); }).join(' ') + '" fill="url(#ldSide)" stroke="#0e3a3a" stroke-width="1"/>');
    o.push('<polyline points="' + corners[3].x.toFixed(1) + ',' + corners[3].y.toFixed(1) + ' ' + corners[2].x.toFixed(1) + ',' + (corners[2].y + TH).toFixed(1) + ' ' + corners[1].x.toFixed(1) + ',' + (corners[1].y + TH).toFixed(1) + ' ' + corners[1].x.toFixed(1) + ',' + corners[1].y.toFixed(1) + '" fill="none" stroke="#1f6b5c" stroke-width="1.2" opacity=".8"/>');

    if (plan.image && plan.image.matrix) {
      var im = plan.image.matrix;
      var imx = [sc * C * (im.a - im.b), sc * SV * (im.a + im.b), sc * C * (im.c - im.d), sc * SV * (im.c + im.d),
        CX + sc * C * (im.e - im.f - xc + yc), CY + sc * SV * (im.e + im.f - xc - yc)].map(function (v) { return (+v).toFixed(4); }).join(' ');
      o.push('<g clip-path="url(#ldClip)"><image href="' + plan.image.dataUrl + '" x="0" y="0" width="' + plan.image.vbW + '" height="' + plan.image.vbH + '" preserveAspectRatio="none" opacity="0.42" transform="matrix(' + imx + ')"/></g>');
    }

    o.push('<g clip-path="url(#ldClip)">');
    o.push('<polygon points="' + poly.map(function (q) { return PS(q.x, q.y); }).join(' ') + '" fill="url(#ldSurf)"/>');
    /* zone fills */
    plan.zones.forEach(function (z, i) {
      var d = ZONES[i];
      var pts = [MU(d.u0, d.v0), MU(d.u1, d.v0), MU(d.u1, d.v1), MU(d.u0, d.v1)];
      var isPond = z.id === 'se', isHouse = z.id === 'sw';
      o.push('<polygon points="' + pts.map(function (q) { return q.x.toFixed(1) + ',' + q.y.toFixed(1); }).join(' ') + '" fill="' + z.color + '" fill-opacity="' + (isPond ? '.36' : isHouse ? '.30' : '.24') + '" stroke="#5eead4" stroke-opacity=".22" stroke-width="1"/>');
    });
    /* internal field rows / texture (world-space lines) */
    var tex = '<g fill="none" stroke="#8fe3c3" stroke-opacity=".22" stroke-width="1">';
    for (var row = 0; row < 5; row++) {
      var v = 0.24 + row * 0.026;
      tex += '<line x1="' + MU(0.03, v).x.toFixed(1) + '" y1="' + MU(0.03, v).y.toFixed(1) + '" x2="' + MU(0.24, v).x.toFixed(1) + '" y2="' + MU(0.24, v).y.toFixed(1) + '"/>';
    }
    for (var q2 = 0; q2 < 4; q2++) {
      var u2 = 0.30 + q2 * 0.035;
      tex += '<line x1="' + MU(u2, 0.24).x.toFixed(1) + '" y1="' + MU(u2, 0.24).y.toFixed(1) + '" x2="' + MU(u2, 0.56).x.toFixed(1) + '" y2="' + MU(u2, 0.56).y.toFixed(1) + '"/>';
    }
    o.push(tex + '</g>');

    /* catchment pits (NE) */
    for (var i2 = 0; i2 < 4; i2++) for (var j2 = 0; j2 < 3; j2++) {
      var pq = MU(0.635 + i2 * 0.09, 0.045 + j2 * 0.055);
      o.push('<ellipse cx="' + pq.x.toFixed(1) + '" cy="' + pq.y.toFixed(1) + '" rx="4.2" ry="2.2" fill="#0b3b3b" stroke="#5eead4" stroke-width="1" stroke-opacity=".75"/>');
    }
    /* windbreak bamboo / trees (N) + forest clumps (NW, NE, W) */
    function trees(list) {
      var t = '<g>';
      list.forEach(function (uv) {
        var q = MU(uv[0], uv[1]), r = uv[2];
        t += '<ellipse cx="' + q.x.toFixed(1) + '" cy="' + (q.y + r * 0.25).toFixed(1) + '" rx="' + (r * 0.95).toFixed(1) + '" ry="' + (r * 0.5).toFixed(1) + '" fill="#04151a" opacity=".55"/>';
        t += '<circle cx="' + q.x.toFixed(1) + '" cy="' + q.y.toFixed(1) + '" r="' + r.toFixed(1) + '" fill="#166534" stroke="#4ade80" stroke-width="1" stroke-opacity=".85"/>';
        t += '<circle cx="' + (q.x - r * 0.28).toFixed(1) + '" cy="' + (q.y - r * 0.3).toFixed(1) + '" r="' + (r * 0.42).toFixed(1) + '" fill="#22c55e" opacity=".5"/>';
      });
      return t + '</g>';
    }
    o.push(trees([
      [0.30, 0.10, 6], [0.36, 0.085, 6.5], [0.42, 0.105, 6], [0.48, 0.085, 6.5], [0.54, 0.10, 6],
      [0.04, 0.10, 6.4], [0.09, 0.06, 7], [0.14, 0.10, 6], [0.19, 0.065, 6.6], [0.06, 0.155, 5.6],
      [0.70, 0.07, 6], [0.76, 0.10, 6.4], [0.82, 0.065, 5.6], [0.90, 0.08, 6.6], [0.96, 0.06, 5.8],
      [0.03, 0.27, 5.4], [0.08, 0.32, 5.9], [0.05, 0.38, 5.2]
    ]));

    /* canals / swales from NE & W toward the pond (SE) */
    function canal(uvs, col, w, dash, op) {
      var pts = uvs.map(function (uv) { return mus(uv[0], uv[1]); }).join(' ');
      return '<polyline points="' + pts + '" fill="none" stroke="' + col + '" stroke-width="' + w + '"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + ' stroke-linecap="round" stroke-linejoin="round" opacity="' + op + '"/>';
    }
    o.push(canal([[0.66, 0.14], [0.72, 0.26], [0.76, 0.40], [0.80, 0.56], [0.83, 0.68]], '#38bdf8', 3.4, '9 6', '.9'));
    o.push(canal([[0.62, 0.66], [0.70, 0.70], [0.78, 0.73]], '#38bdf8', 2.6, '7 5', '.85'));
    o.push(canal([[0.24, 0.72], [0.42, 0.74], [0.60, 0.78], [0.74, 0.82]], '#38bdf8', 2.6, '7 5', '.75'));

    /* access path: S gate → center → house */
    o.push(canal([[0.48, 0.975], [0.47, 0.82], [0.44, 0.66], [0.30, 0.66], [0.19, 0.70]], '#e2e8f0', 2.2, '6 5', '.7'));

    /* pond (SE) */
    var pc = P(plan.pond.center.x, plan.pond.center.y);
    var prx = plan.pond.r * sc * C * 1.19, pry = plan.pond.r * sc * SV * 1.19;
    o.push('<ellipse cx="' + pc.x.toFixed(1) + '" cy="' + pc.y.toFixed(1) + '" rx="' + (prx * 1.14).toFixed(1) + '" ry="' + (pry * 1.16).toFixed(1) + '" fill="#0a2a2a" stroke="#34d399" stroke-opacity=".55" stroke-width="1.6"/>');
    o.push('<ellipse cx="' + pc.x.toFixed(1) + '" cy="' + pc.y.toFixed(1) + '" rx="' + prx.toFixed(1) + '" ry="' + pry.toFixed(1) + '" fill="url(#ldPond)" stroke="#7dd3fc" stroke-width="1.8"/>');
    o.push('<ellipse cx="' + (pc.x - prx * 0.24).toFixed(1) + '" cy="' + (pc.y - pry * 0.26).toFixed(1) + '" rx="' + (prx * 0.42).toFixed(1) + '" ry="' + (pry * 0.36).toFixed(1) + '" fill="#bae6fd" opacity=".3"/>');
    o.push('<path d="M' + (pc.x - prx * 0.42).toFixed(1) + ' ' + (pc.y + pry * 0.2).toFixed(1) + 'q' + (prx * 0.42).toFixed(1) + ' ' + (pry * 0.3).toFixed(1) + ' ' + (prx * 0.84).toFixed(1) + ' 0" fill="none" stroke="#bae6fd" stroke-width="1.3" opacity=".65"/>');

    /* fish pond (in SW zone near house) */
    var fc = P(plan.fish.center.x, plan.fish.center.y);
    var frx = plan.fish.r * sc * C * 1.19, fry = plan.fish.r * sc * SV * 1.19;
    o.push('<ellipse cx="' + fc.x.toFixed(1) + '" cy="' + fc.y.toFixed(1) + '" rx="' + frx.toFixed(1) + '" ry="' + fry.toFixed(1) + '" fill="#0891b2" stroke="#67e8f9" stroke-width="1.5"/>');
    o.push('<ellipse cx="' + (fc.x - frx * 0.22).toFixed(1) + '" cy="' + (fc.y - fry * 0.24).toFixed(1) + '" rx="' + (frx * 0.4).toFixed(1) + '" ry="' + (fry * 0.34).toFixed(1) + '" fill="#22d3ee" opacity=".4"/>');

    /* house + solar roof (isometric box) */
    var hc = P(plan.house.center.x, plan.house.center.y), hs = plan.house.w * sc;
    var hw2 = hs * C * 0.62, hd2 = hs * SV * 0.62, hh = hs * 0.52;
    var fx = hc.x, fy = hc.y;
    var B = { t: [fx, fy - hd2 * 1.25], r: [fx + hw2, fy - hd2 * 0.42], b: [fx, fy + hd2 * 0.42], l: [fx - hw2, fy - hd2 * 0.42] };
    o.push('<ellipse cx="' + fx.toFixed(1) + '" cy="' + (fy + 5).toFixed(1) + '" rx="' + (hw2 * 1.25).toFixed(1) + '" ry="' + (hd2 * 1.1).toFixed(1) + '" fill="#03101a" opacity=".55"/>');
    o.push('<polygon points="' + [B.l, B.b, [B.b[0], B.b[1] + hh], [B.l[0], B.l[1] + hh]].map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '" fill="#b45309" stroke="#fbbf24" stroke-width="1.2"/>');
    o.push('<polygon points="' + [B.b, B.r, [B.r[0], B.r[1] + hh], [B.b[0], B.b[1] + hh]].map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '" fill="#78350f" stroke="#fbbf24" stroke-width="1.2"/>');
    o.push('<polygon points="' + [B.l, B.b, B.r, B.t].map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '" fill="url(#ldRoof)" stroke="#93c5fd" stroke-width="1.4"/>');
    for (var s2 = 1; s2 < 4; s2++) {
      var f2 = s2 / 4;
      o.push('<line x1="' + (B.l[0] + (B.b[0] - B.l[0]) * f2).toFixed(1) + '" y1="' + (B.l[1] + (B.b[1] - B.l[1]) * f2).toFixed(1) + '" x2="' + (B.t[0] + (B.r[0] - B.t[0]) * f2).toFixed(1) + '" y2="' + (B.t[1] + (B.r[1] - B.t[1]) * f2).toFixed(1) + '" stroke="#bfdbfe" stroke-width="1" opacity=".7"/>');
    }

    /* treatment reed bed (E) + compost + tank */
    var rc = P(plan.waste.reedC.x, plan.waste.reedC.y), rr = plan.waste.reedR * sc;
    o.push('<ellipse cx="' + rc.x.toFixed(1) + '" cy="' + rc.y.toFixed(1) + '" rx="' + (rr * 1.5 * C).toFixed(1) + '" ry="' + (rr * 1.5 * SV * 1.3).toFixed(1) + '" fill="#115e59" stroke="#5eead4" stroke-width="1.3"/>');
    o.push('<g stroke="#99f6e4" stroke-width="1.2" stroke-linecap="round" opacity=".85">' +
      '<line x1="' + (rc.x - 9).toFixed(1) + '" y1="' + (rc.y + 3).toFixed(1) + '" x2="' + (rc.x - 8).toFixed(1) + '" y2="' + (rc.y - 8).toFixed(1) + '"/>' +
      '<line x1="' + rc.x.toFixed(1) + '" y1="' + (rc.y + 3).toFixed(1) + '" x2="' + (rc.x + 1).toFixed(1) + '" y2="' + (rc.y - 9).toFixed(1) + '"/>' +
      '<line x1="' + (rc.x + 9).toFixed(1) + '" y1="' + (rc.y + 3).toFixed(1) + '" x2="' + (rc.x + 9).toFixed(1) + '" y2="' + (rc.y - 8).toFixed(1) + '"/></g>');
    var tk = M(0.235, 0.73), tkp = P(tk.x, tk.y);
    o.push('<ellipse cx="' + tkp.x.toFixed(1) + '" cy="' + tkp.y.toFixed(1) + '" rx="6" ry="4.2" fill="#0e7490" stroke="#7dd3fc" stroke-width="1.2"/>');
    o.push('<ellipse cx="' + tkp.x.toFixed(1) + '" cy="' + (tkp.y - 3).toFixed(1) + '" rx="6" ry="4.2" fill="#22d3ee" stroke="#e0f2fe" stroke-width="1"/>');

    /* entry gate (S) */
    var gt = MU(0.48, 0.965);
    o.push('<polygon points="' + (gt.x - 10).toFixed(1) + ',' + (gt.y + 3).toFixed(1) + ' ' + (gt.x + 10).toFixed(1) + ',' + (gt.y + 3).toFixed(1) + ' ' + gt.x.toFixed(1) + ',' + (gt.y - 10).toFixed(1) + '" fill="#fbbf24" stroke="#78350f" stroke-width="1"/>');
    o.push('</g>'); /* end clip */

    /* plot outline (class is asserted by audit: gate anchors must sit on it) */
    o.push('<polygon class="ld-plot" points="' + poly.map(function (q) { return PS(q.x, q.y); }).join(' ') + '" fill="none" stroke="#5eead4" stroke-width="2" stroke-linejoin="round" opacity=".9"/>');

    /* lowest point pill */
    var lowPillX = clamp(pc.x, 420, 660), lowPillY = Math.min(506, cMaxY + 46);
    o.push('<line x1="' + pc.x.toFixed(1) + '" y1="' + (pc.y + pry).toFixed(1) + '" x2="' + lowPillX.toFixed(1) + '" y2="' + (lowPillY - 10).toFixed(1) + '" stroke="#7dd3fc" stroke-width="1.2" stroke-dasharray="4 3"/>');
    o.push('<rect x="' + (lowPillX - 82).toFixed(1) + '" y="' + (lowPillY - 12).toFixed(1) + '" width="164" height="26" rx="13" fill="#082338" stroke="#38bdf8" stroke-width="1.2"/>');
    o.push('<text x="' + lowPillX.toFixed(1) + '" y="' + (lowPillY + 5).toFixed(1) + '" text-anchor="middle" font-family="IBM Plex Sans Thai Looped, Noto Sans Thai Looped, sans-serif" font-size="12" font-weight="700" fill="#bae6fd">จุดต่ำสุด ' + nf(-plan.pond.depth, 1) + ' ม.</text>');

    /* gate anchors + callout columns — each anchor is the point where the ray from the plot centre
       toward that zone's real compass side meets the plot boundary (so the leader line always lands
       on the correct edge after rotation/mirror/polygon tracing) */
    var ctr = plan.centroid || polyCentroid(poly);
    function gateTarget(z) {
      if (z.id === 'n') return M(z.uc, 0);
      if (z.id === 's') return M(z.uc, 1);
      if (z.id === 'w') return M(0, z.vc);
      if (z.id === 'e') return M(1, z.vc);
      if (z.id === 'nw') return M(0, 0);
      if (z.id === 'ne') return M(1, 0);
      if (z.id === 'sw') return M(0, 1);
      if (z.id === 'se') return M(1, 1);
      return { x: z.cx, y: z.cy };
    }
    function rayEdge(tx, ty) {
      var dx = tx - ctr.x, dy = ty - ctr.y, L = Math.sqrt(dx * dx + dy * dy);
      if (L < 1e-9) return null;
      dx /= L; dy /= L;
      var bestT = Infinity, hit = null;
      for (var i = 0; i < poly.length; i++) {
        var a = poly[i], b = poly[(i + 1) % poly.length];
        var ex = b.x - a.x, ey = b.y - a.y, den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-12) continue;
        var t = ((a.x - ctr.x) * ey - (a.y - ctr.y) * ex) / den;
        var s = ((a.x - ctr.x) * dy - (a.y - ctr.y) * dx) / den;
        if (t > 1e-6 && s >= -1e-6 && s <= 1 + 1e-6 && t < bestT) { bestT = t; hit = { x: ctr.x + dx * bestT, y: ctr.y + dy * bestT }; }
      }
      return hit;
    }
    var gates = [];
    plan.zones.forEach(function (z) {
      if (z.id === 'c') return;
      var tg = gateTarget(z), bp = rayEdge(tg.x, tg.y);
      if (!bp) { bp = rayEdge(z.cx, z.cy); }
      if (!bp) return;
      var gp = P(bp.x, bp.y);
      gates.push({ id: z.id, dir: z.dir, x: gp.x, y: gp.y });
    });
    gates.sort(function (a, b) { return (a.x - b.x) || (a.y - b.y); });
    var mid = Math.ceil(gates.length / 2);
    var left = gates.slice(0, mid), right = gates.slice(mid);
    var CBH = 52, CGAP = 8, CTOP = 92, CBOT = 500;
    function layoutCol(list) {
      list.sort(function (a, b) { return a.y - b.y; });
      var n = list.length;
      var ys = list.map(function (g) { return clamp(g.y - CBH / 2, CTOP, CBOT - CBH); });
      for (var i = 1; i < n; i++) ys[i] = Math.max(ys[i], ys[i - 1] + CBH + CGAP);
      if (n && ys[n - 1] > CBOT - CBH) {
        ys[n - 1] = CBOT - CBH;
        for (var j = n - 2; j >= 0; j--) ys[j] = Math.min(ys[j], ys[j + 1] - CBH - CGAP);
      }
      return ys;
    }
    var leftY = layoutCol(left), rightY = layoutCol(right);
    function callout(g, by, side) {
      var bx = side === 'L' ? 12 : 776, bw = 212, bh = CBH;
      var call = gateCall(g.id), num = GATE_NO[g.id] || '';
      var ax = side === 'L' ? bx + bw : bx, ay = by + bh / 2;
      var knee = side === 'L' ? ax + 16 : ax - 16;
      var s = [];
      s.push('<path d="M' + ax + ' ' + ay.toFixed(1) + ' H' + knee + ' L' + g.x.toFixed(1) + ' ' + g.y.toFixed(1) + '" fill="none" stroke="#4fd1b5" stroke-width="1.2" stroke-opacity=".78"/>');
      s.push('<circle class="ld-gate" data-gate="' + g.id + '" data-dir="' + (g.dir || '') + '" cx="' + g.x.toFixed(1) + '" cy="' + g.y.toFixed(1) + '" r="5.5" fill="#04161c" stroke="#5eead4" stroke-width="1.8"/>');
      s.push('<circle cx="' + g.x.toFixed(1) + '" cy="' + g.y.toFixed(1) + '" r="2" fill="#a7f3d0" style="pointer-events:none"/>');
      s.push('<rect x="' + bx + '" y="' + by.toFixed(1) + '" width="' + bw + '" height="' + bh + '" rx="9" fill="#0a1a27" stroke="#2c5566" stroke-width="1.2"/>');
      s.push('<rect x="' + bx + '" y="' + by.toFixed(1) + '" width="3.5" height="' + bh + '" rx="1.7" fill="' + (side === 'L' ? '#34d399' : '#22d3ee') + '" opacity=".85"/>');
      s.push('<circle cx="' + (bx + 25) + '" cy="' + (by + bh / 2).toFixed(1) + '" r="12" fill="' + (side === 'L' ? '#0f3f36' : '#0f3547') + '" stroke="' + (side === 'L' ? '#34d399' : '#22d3ee') + '" stroke-width="1.3"/>');
      s.push('<text x="' + (bx + 25) + '" y="' + (by + bh / 2 + 4.5).toFixed(1) + '" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="13" font-weight="700" fill="#eafff5">' + num + '</text>');
      s.push('<text x="' + (bx + 45) + '" y="' + (by + 22).toFixed(1) + '" font-family="IBM Plex Sans Thai Looped, Noto Sans Thai Looped, sans-serif" font-size="13.5" font-weight="700" fill="#f2fbf7">ประตู ' + num + ' ' + esc(call[0]) + '</text>');
      s.push('<text x="' + (bx + 45) + '" y="' + (by + 40).toFixed(1) + '" font-family="IBM Plex Sans Thai Looped, Noto Sans Thai Looped, sans-serif" font-size="11" font-weight="500" fill="#93b3c2">' + esc(call[1]) + '</text>');
      return s.join('');
    }
    left.forEach(function (g, i) { o.push(callout(g, leftY[i], 'L')); });
    right.forEach(function (g, i) { o.push(callout(g, rightY[i], 'R')); });

    /* auto banner */
    o.push('<g><rect x="12" y="14" width="520" height="32" rx="16" fill="#0c2f2b" stroke="#34d399" stroke-width="1.2"/>' +
      '<circle cx="32" cy="30" r="4.5" fill="#34d399"/><circle cx="32" cy="30" r="8" fill="none" stroke="#34d399" stroke-opacity=".45" stroke-width="1.2"/>' +
      '<text x="48" y="34.5" font-family="IBM Plex Sans Thai Looped, Noto Sans Thai Looped, sans-serif" font-size="12.5" font-weight="600" fill="#c9f7e6">ระบบคำนวณอัตโนมัติ: หนองน้ำอยู่จุดต่ำสุด · ทางเข้าติดถนน · บ้านรับทิศแดด</text></g>');

    /* compass */
    var cpx = 946, cpy = 50;
    o.push('<g transform="translate(' + cpx + ' ' + cpy + ')">' +
      '<circle r="24" fill="#081a26" stroke="#3f7f96" stroke-width="1.4"/><circle r="18" fill="none" stroke="#3f7f96" stroke-opacity=".5" stroke-width="1"/>' +
      '<g transform="rotate(' + (Math.atan2(C, SV) * 180 / Math.PI).toFixed(1) + ')"><polygon points="0,-17 5.5,0 0,-3 -5.5,0" fill="#5eead4"/><polygon points="0,17 5.5,0 0,3 -5.5,0" fill="#1e4a5e"/></g>' +
      '<circle r="2.4" fill="#e2e8f0"/></g>');
    o.push('<text x="' + (cpx - 36) + '" y="' + (cpy - 2) + '" text-anchor="end" font-family="IBM Plex Sans Thai Looped, Noto Sans Thai Looped, sans-serif" font-size="13" font-weight="700" fill="#e6f4fb">ทิศเหนือ (N)</text>');
    o.push('<text x="' + (cpx - 36) + '" y="' + (cpy + 15) + '" text-anchor="end" font-family="IBM Plex Sans Thai Looped, Noto Sans Thai Looped, sans-serif" font-size="10.5" fill="#7fa4b8">8 ประตูตามทิศจริงของแปลง</text>');

    /* scale bar */
    var sl = niceLen(Wb * 0.25), sxp = 24, syp = 536, sk = sl * sc * C;
    o.push('<g stroke="#9fc4d3" stroke-width="2" stroke-linecap="round"><line x1="' + sxp + '" y1="' + syp + '" x2="' + (sxp + sk).toFixed(1) + '" y2="' + syp + '"/><line x1="' + sxp + '" y1="' + (syp - 5) + '" x2="' + sxp + '" y2="' + (syp + 5) + '"/><line x1="' + (sxp + sk).toFixed(1) + '" y1="' + (syp - 5) + '" x2="' + (sxp + sk).toFixed(1) + '" y2="' + (syp + 5) + '"/></g>');
    o.push('<text x="' + (sxp + sk + 10).toFixed(1) + '" y="' + (syp + 4) + '" font-family="JetBrains Mono, monospace" font-size="11" fill="#9fc4d3">' + nf(sl, 0) + ' ม.</text>');
    o.push('<text x="' + (VW - 20) + '" y="' + (syp + 4) + '" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="10.5" fill="#52788c">' + nf(Wb, 0) + ' × ' + nf(Hb, 0) + ' ม. · ' + nf(plan.area, 0) + ' ตร.ม.</text>');
    o.push('</svg>');
    return o.join('');
  }


  /* ═══════════════ 8. กราฟสมดุลน้ำรายเดือน (Traffic Light Bar 12 เดือน) ═══════════════ */
  function buildWaterChart(plan) {
    var ms = plan.water.months, W = 660, H = 240, x0 = 42, x1 = 650, y0 = 22, y1 = 164;
    function yP(p) { return y1 - clamp(p, 0, 1) * (y1 - y0); }
    var s = [];
    s.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="กราฟแท่งสมดุลน้ำรายเดือน 12 เดือน: ส้มน้ำน้อยต้องสำรอง เขียวสมดุล ฟ้าน้ำหลากกักเก็บเต็ม เหลืองเฝ้าระวัง" style="width:100%;height:auto;display:block">');
    s.push('<defs>' +
      '<linearGradient id="wcAm" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stop-color="#c2410c"/><stop offset="100%" stop-color="#fdba74"/></linearGradient>' +
      '<linearGradient id="wcGr" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stop-color="#047857"/><stop offset="100%" stop-color="#6ee7b7"/></linearGradient>' +
      '<linearGradient id="wcCy" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stop-color="#0369a1"/><stop offset="100%" stop-color="#7dd3fc"/></linearGradient>' +
      '<linearGradient id="wcYe" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stop-color="#b45309"/><stop offset="100%" stop-color="#fde68a"/></linearGradient>' +
      '</defs>');
    [0, 0.25, 0.5, 0.75, 1].forEach(function (p) {
      var gy = yP(p);
      s.push('<line x1="' + x0 + '" y1="' + gy.toFixed(1) + '" x2="' + x1 + '" y2="' + gy.toFixed(1) + '" stroke="#1c3347" stroke-width="1"/>');
      s.push('<text x="' + (x0 - 7) + '" y="' + (gy + 3.6).toFixed(1) + '" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="9.5" fill="#6f8aa1">' + Math.round(p * 100) + '%</text>');
    });
    s.push('<line x1="' + x0 + '" y1="' + yP(0.3).toFixed(1) + '" x2="' + x1 + '" y2="' + yP(0.3).toFixed(1) + '" stroke="#fbbf24" stroke-width="1" stroke-dasharray="5 4" opacity="0.75"/>');
    s.push('<text x="' + (x1 - 2) + '" y="' + (yP(0.3) - 4).toFixed(1) + '" text-anchor="end" font-family="IBM Plex Sans Thai Looped, sans-serif" font-size="9.5" fill="#fbbf24">เส้นเตือน 30%</text>');
    var step = (x1 - x0) / 12, bw = Math.min(30, step * 0.62);
    ms.forEach(function (m, i) {
      var cx = x0 + step * (i + 0.5);
      var key = m.short > 0.5 ? 'wcAm' : m.spill > 0.5 ? 'wcCy' : m.status === 'เฝ้าระวัง' ? 'wcYe' : 'wcGr';
      var yy = yP(m.pct), hh = Math.max(4, y1 - yy);
      s.push('<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + yy.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + hh.toFixed(1) + '" rx="7" fill="url(#' + key + ')"><title>' + m.name + ': เหลือ ' + nf(m.pct * 100, 0) + '% · ' + m.status + '</title></rect>');
      s.push('<text x="' + cx.toFixed(1) + '" y="' + (y1 + 17) + '" text-anchor="middle" font-family="IBM Plex Sans Thai Looped, Noto Sans Thai Looped, sans-serif" font-size="11" fill="#b8cbdb">' + m.name + '</text>');
      if (m.short > 0.5) s.push('<text x="' + cx.toFixed(1) + '" y="' + (y1 + 30) + '" text-anchor="middle" font-family="IBM Plex Sans Thai Looped, sans-serif" font-size="9" fill="#fdba74">ขาด ' + nf(m.short, 0) + '</text>');
      else if (m.spill > 0.5) s.push('<text x="' + cx.toFixed(1) + '" y="' + (y1 + 30) + '" text-anchor="middle" font-family="IBM Plex Sans Thai Looped, sans-serif" font-size="9" fill="#7dd3fc">ล้น ' + nf(m.spill, 0) + '</text>');
    });
    /* group captions (legend circles + text, no extra rects) */
    var caps = [
      [x0, '#fdba74', 'ระวังน้ำน้อย / ควรสำรอง'],
      [202, '#6ee7b7', 'สมดุลพอดี'],
      [326, '#7dd3fc', 'น้ำหลาก / กักเก็บเต็ม'],
      [488, '#fde68a', 'น้ำพอเพียง']
    ];
    caps.forEach(function (c) {
      s.push('<circle cx="' + (c[0] + 5) + '" cy="212" r="5" fill="' + c[1] + '"/>');
      s.push('<text x="' + (c[0] + 16) + '" y="216" font-family="IBM Plex Sans Thai Looped, Noto Sans Thai Looped, sans-serif" font-size="10.5" font-weight="600" fill="#9fb6c9">' + c[2] + '</text>');
    });
    s.push('</svg>');
    return s.join('');
  }

  /* ═══════════════ 8a. ส่งออกแบบแปลนเป็น CAD (DXF R12 แบบข้อความ เปิดได้ใน AutoCAD/LibreCAD) ═══════════════ */
  function dxfAscii(s) { return String(s == null ? '' : s).replace(/[^\x20-\x7E]/g, ' ').replace(/[\r\n]+/g, ' ').trim(); }
  function dxfNum(v) { v = +v; if (!isFinite(v)) v = 0; return (Math.round(v * 1000) / 1000).toString(); }
  function dxfLine(layer, x1, y1, x2, y2) {
    return '0\nLINE\n8\n' + layer + '\n10\n' + dxfNum(x1) + '\n20\n' + dxfNum(y1) + '\n30\n0\n11\n' + dxfNum(x2) + '\n21\n' + dxfNum(y2) + '\n31\n0\n';
  }
  function dxfCircle(layer, x, y, r) {
    return '0\nCIRCLE\n8\n' + layer + '\n10\n' + dxfNum(x) + '\n20\n' + dxfNum(y) + '\n30\n0\n40\n' + dxfNum(r) + '\n';
  }
  function dxfText(layer, x, y, h, txt) {
    return '0\nTEXT\n8\n' + layer + '\n10\n' + dxfNum(x) + '\n20\n' + dxfNum(y) + '\n30\n0\n40\n' + dxfNum(h) + '\n1\n' + dxfAscii(txt) + '\n';
  }
  function dxfPoly(layer, pts) {
    var s = '';
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      s += dxfLine(layer, a.x, a.y, b.x, b.y);
    }
    return s;
  }
  function dxfWrap(layers, entities) {
    var s = '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n0\nENDSEC\n';
    s += '0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n' + layers.length + '\n';
    layers.forEach(function (l) {
      s += '0\nLAYER\n2\n' + l[0] + '\n70\n0\n62\n' + l[1] + '\n6\nCONTINUOUS\n';
    });
    s += '0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n' + entities + '0\nENDSEC\n0\nEOF\n';
    return s;
  }
  function buildPlanDxf(plan) {
    var bb = plan.bbox, W = bb.w, H = bb.h, MIN = Math.min(W, H);
    function X(x) { return x - bb.x; }
    function Y(y) { return bb.y + H - y; }
    function WPt(p) { return { x: X(p.x), y: Y(p.y) }; }
    function txtC(layer, p, txt, sz) { return dxfText(layer, X(p.x) + 0.4, Y(p.y) - 0.4, sz || Math.max(0.9, MIN * 0.022), txt); }
    var layers = [['BOUNDARY', 7], ['ZONES', 3], ['WATER', 5], ['BUILDING', 2], ['PATHS', 6], ['NOTES', 7]];
    var e = '';
    /* plot boundary + zone labels */
    e += dxfPoly('BOUNDARY', plan.poly.map(WPt));
    plan.zones.forEach(function (z) {
      if (z.id === 'c') return;
      e += dxfCircle('ZONES', X(z.cx), Y(z.cy), Math.max(0.25, MIN * 0.008));
      e += dxfText('ZONES', X(z.cx) + 0.5, Y(z.cy) + 0.5, Math.max(0.8, MIN * 0.02), z.id.toUpperCase() + ' ' + Math.round(z.area) + ' sqm');
    });
    /* water features */
    e += dxfPoly('WATER', plan.pond.poly.map(WPt));
    e += txtC('WATER', plan.pond.center, 'POND ' + Math.round(plan.pond.volume) + ' m3', Math.max(1, MIN * 0.026));
    e += dxfCircle('WATER', X(plan.fish.center.x), Y(plan.fish.center.y), plan.fish.r);
    e += txtC('WATER', plan.fish.center, 'FISH POND ' + Math.round(plan.fish.volume) + ' m3', Math.max(0.8, MIN * 0.022));
    e += dxfCircle('WATER', X(plan.waste.reedC.x), Y(plan.waste.reedC.y), plan.waste.reedR);
    e += txtC('WATER', plan.waste.reedC, 'REED BED ' + plan.waste.reedArea + ' sqm', Math.max(0.8, MIN * 0.02));
    e += dxfCircle('WATER', X(plan.waste.septicC.x), Y(plan.waste.septicC.y), Math.max(0.6, MIN * 0.02));
    e += txtC('WATER', plan.waste.septicC, 'SEPTIC', Math.max(0.7, MIN * 0.018));
    /* house + solar */
    var hc = plan.house, hw = hc.w / 2, hd = hc.d / 2;
    var hpoly = [{ x: hc.center.x - hw, y: hc.center.y - hd }, { x: hc.center.x + hw, y: hc.center.y - hd }, { x: hc.center.x + hw, y: hc.center.y + hd }, { x: hc.center.x - hw, y: hc.center.y + hd }];
    e += dxfPoly('BUILDING', hpoly.map(WPt));
    e += txtC('BUILDING', hc.center, 'HOUSE ' + Math.round(hc.footprint) + ' sqm / SOLAR ' + hc.solarKW + ' kW', Math.max(0.9, MIN * 0.024));
    /* conceptual gravity/channel routes */
    var routes = [
      [plan.pond.center, hc.center, 'channel'],
      [plan.pond.center, plan.fish.center, 'fish inlet'],
      [hc.center, plan.waste.reedC, 'greywater'],
      [plan.pond.center, plan.waste.reedC, 'overflow'],
      [plan.byId.ne, plan.pond.center, 'swale']
    ];
    routes.forEach(function (r) {
      var a = r[0], b = r[1];
      if (!a || !b) return;
      e += dxfLine('PATHS', X(a.x), Y(a.y), X(b.x), Y(b.y));
    });
    /* title block (ASCII only) */
    e += dxfText('NOTES', 0, -2.2, Math.max(0.8, MIN * 0.02), 'SOVEREIGN LAND DESIGN - 8-DIRECTION CONCEPT PLAN');
    e += dxfText('NOTES', 0, -3.8, Math.max(0.7, MIN * 0.017), 'AREA ' + Math.round(plan.area) + ' SQM (' + (Math.round(plan.area / RAI * 100) / 100) + ' RAI) | ROT ' + plan.rot + (plan.mirror ? ' MIRROR' : '') + ' | REGION ' + plan.regionKey + ' | SOIL ' + plan.soilKey);
    e += dxfText('NOTES', 0, -5.2, Math.max(0.6, MIN * 0.015), 'CONCEPT ONLY - NOT FOR CONSTRUCTION - VERIFY LEVELS AND BOUNDARY ON SITE');
    return dxfWrap(layers, e);
  }
  function buildSandboxDxf(sb, res) {
    var W = res.w, H = res.h, MIN = Math.min(W, H);
    function Y(y) { return H - y; }
    function wpt(m, lx, ly) { var q = sbWorldXY(m, lx, ly); return { x: q.x, y: Y(q.y) }; }
    var layers = [['BOUNDARY', 7], ['HOUSE', 2], ['BERM', 3], ['POND', 5], ['FISH', 4], ['SWALE', 6], ['WETLAND', 3], ['NOTES', 7]];
    var e = '';
    e += dxfPoly('BOUNDARY', [{ x: 0, y: 0 }, { x: 0, y: Y(H) }, { x: W, y: Y(H) }, { x: W, y: 0 }]);
    res.modules.forEach(function (m) {
      var g = m.geom, T = SB_TYPES[m.type], lab = m.type.toUpperCase() + ' ' + (T.elev > 0 ? '+' : '') + T.elev + 'm';
      if (m.type === 'pond' || m.type === 'fish' || m.type === 'wetland') {
        var ly = m.type === 'pond' ? 'POND' : m.type === 'fish' ? 'FISH' : 'WETLAND';
        e += dxfCircle(ly, m.x, Y(m.y), g.r);
        e += dxfText('NOTES', m.x - g.r * 0.7 + 0.4, Y(m.y) + 0.4, Math.max(0.8, MIN * 0.02), lab);
      } else {
        var hw = m.type === 'house' ? g.w / 2 : g.len / 2, hd = m.type === 'house' ? g.d / 2 : g.wid / 2;
        var quad = [wpt(m, -hw, -hd), wpt(m, hw, -hd), wpt(m, hw, hd), wpt(m, -hw, hd)];
        e += dxfPoly(m.type === 'house' ? 'HOUSE' : m.type === 'berm' ? 'BERM' : 'SWALE', quad);
        e += dxfText('NOTES', m.x - hw * 0.6 + 0.3, Y(m.y) + 0.3, Math.max(0.7, MIN * 0.018), lab);
      }
    });
    e += dxfText('NOTES', 0, -2.2, Math.max(0.8, MIN * 0.02), 'SOVEREIGN LAND DESIGN - SANDBOX CONCEPT PLAN');
    e += dxfText('NOTES', 0, -3.7, Math.max(0.7, MIN * 0.016), 'PLOT ' + W + ' x ' + H + ' M | CUT ' + Math.round(res.cut) + ' M3 | FILL ' + Math.round(res.fill) + ' M3 | CONCEPT ONLY');
    return dxfWrap(layers, e);
  }

  /* ═══════════════ 8b. เอนจินสนามความสูง + ผัง 2.5D ของโหมดออกแบบเอง (pure) ═══════════════ */
  var SB_TYPES = {
    house:   { label: 'บ้านพัก', short: 'บ้านพัก', elev: 1.8, kind: 'fill', color: '#f59e0b', edge: '#fde68a', note: 'ฐานยก +1.8 ม. · หลังคาโซลาร์' },
    berm:    { label: 'เนินดินกันลม', short: 'เนินกันลม', elev: 2.5, kind: 'fill', color: '#84cc16', edge: '#d9f99d', note: 'สันเนิน +2.5 ม. ยาว 30 ม.' },
    pond:    { label: 'หนองน้ำหลัก', short: 'หนองหลัก', elev: -2.5, kind: 'cut', color: '#38bdf8', edge: '#bae6fd', note: 'ขุดลึก −2.5 ม. รัศมี 11 ม.' },
    fish:    { label: 'บ่อปลาแยก', short: 'บ่อปลา', elev: -1.5, kind: 'cut', color: '#0891b2', edge: '#67e8f9', note: 'ลึก −1.5 ม. รัศมี 4 ม.' },
    swale:   { label: 'ป่าซับน้ำ / คลองไส้ไก่', short: 'คลองไส้ไก่', elev: -0.5, kind: 'cut', color: '#0d9488', edge: '#5eead4', note: 'ร่องซับน้ำ −0.5 ม. ยาว 22 ม.' },
    wetland: { label: 'บ่อบำบัดธรรมชาติ', short: 'บ่อบำบัด', elev: -1.2, kind: 'cut', color: '#14b8a6', edge: '#99f6e4', note: 'บ่อรากพืช −1.2 ม. รัศมี 3.5 ม.' }
  };
  var SB_ORDER = ['house', 'berm', 'pond', 'fish', 'swale', 'wetland'];
  var SB_CIRC = { pond: true, fish: true, wetland: true };
  function sbScale(W, H) { return clamp(Math.min(W, H) / 50, 0.4, 1.5); }
  function sbNormRot(r) { r = Math.round((+r || 0) / 90) * 90; r = ((r % 360) + 360) % 360; return r; }
  /* แปลงพิกัดโลก → พิกัดท้องถิ่นของโมดูล (หมุนรอบจุดศูนย์กลางตาม rot) */
  function sbLocalXY(m, x, y) {
    var dx = x - m.x, dy = y - m.y, r = sbNormRot(m.rot);
    if (r === 90) return { x: dy, y: -dx };
    if (r === 180) return { x: -dx, y: -dy };
    if (r === 270) return { x: -dy, y: dx };
    return { x: dx, y: dy };
  }
  /* แปลงพิกัดท้องถิ่น → พิกัดโลก */
  function sbWorldXY(m, lx, ly) {
    var r = sbNormRot(m.rot), dx, dy;
    if (r === 90) { dx = -ly; dy = lx; }
    else if (r === 180) { dx = -lx; dy = -ly; }
    else if (r === 270) { dx = ly; dy = -lx; }
    else { dx = lx; dy = ly; }
    return { x: m.x + dx, y: m.y + dy };
  }
  function sbGeom(type, W, H) {
    var s = sbScale(W, H);
    if (type === 'pond') return { r: 11 * s };
    if (type === 'fish') return { r: 4 * s };
    if (type === 'wetland') return { r: 3.5 * s };
    if (type === 'swale') return { len: 22 * s, wid: 3 * s };
    if (type === 'berm') return { len: 30 * s, wid: 6 * s };
    return { w: 10 * s, d: 10 * s };
  }
  function sbClampPos(type, x, y, W, H, rot) {
    var g = sbGeom(type, W, H), hx, hy, swap = sbNormRot(rot) === 90 || sbNormRot(rot) === 270;
    if (SB_CIRC[type]) { hx = hy = g.r; }
    else if (type === 'house') { hx = (swap ? g.d : g.w) / 2; hy = (swap ? g.w : g.d) / 2; }
    else { hx = (swap ? g.wid : g.len) / 2; hy = (swap ? g.len : g.wid) / 2; }
    hx = Math.min(hx, W / 2); hy = Math.min(hy, H / 2);
    return { x: clamp(x, hx, W - hx), y: clamp(y, hy, H - hy) };
  }
  function sbAreas(type, g) {
    if (type === 'pond' || type === 'fish' || type === 'wetland') return Math.PI * g.r * g.r;
    if (type === 'house') return g.w * g.d;
    return g.len * g.wid;
  }
  function sbVolumes(type, g) {
    var a = sbAreas(type, g);
    if (type === 'pond') return { area: a, cut: a * 2.5 * 1.15, fill: 0, store: a * 2.5 * 0.86 };
    if (type === 'fish') return { area: a, cut: a * 1.5 * 1.15, fill: 0, store: a * 1.5 * 0.8 };
    if (type === 'wetland') return { area: a, cut: a * 1.2 * 1.1, fill: 0, store: a * 1.2 * 0.48 };
    if (type === 'swale') return { area: a, cut: a * 0.5 * 0.6, fill: 0, store: a * 0.5 * 0.2 };
    if (type === 'house') return { area: a, cut: 0, fill: a * 1.8 * 1.1, store: 0 };
    if (type === 'berm') return { area: a, cut: 0, fill: a * 2.5 * 0.5, store: 0 };
    return { area: a, cut: 0, fill: 0, store: 0 };
  }
  function sbSegDist(px, py, cx, cy, len) {
    var dx = Math.abs(px - cx) - len / 2;
    if (dx < 0) dx = 0;
    return Math.sqrt(dx * dx + (py - cy) * (py - cy));
  }
  function sbBase(x, y, W, H) { return 0.35 - 0.85 * (0.55 * (y / H) + 0.45 * (x / W)); }
  /* ── ข้อมูลระดับดินสำรวจจริงจาก CSV (x,y,z เมตร; มุมบนซ้าย = 0,0) → ตาราง raster ด้วย IDW ── */
  function parseTerrainCsv(text) {
    if (typeof text !== 'string' || !text.trim()) return { ok: false, error: 'ไฟล์ CSV ว่างหรืออ่านไม่ได้' };
    var lines = text.replace(/^\uFEFF/, '').split(/\r?\n/), pts = [], skipped = 0, badRows = 0;
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i].trim();
      if (!ln || ln.charAt(0) === '#') continue;
      var parts = ln.split(/[;,\t]+|\s+/).filter(function (s) { return s !== ''; });
      if (parts.length < 3) { skipped++; continue; }
      var x = +parts[0], y = +parts[1], z = +parts[2];
      if (!isFinite(x) || !isFinite(y) || !isFinite(z)) { skipped++; continue; }
      if (x < -10000 || x > 10000 || y < -10000 || y > 10000 || z < -500 || z > 3000) { badRows++; continue; }
      var dup = false;
      for (var k = 0; k < pts.length; k++) { if (Math.abs(pts[k][0] - x) < 0.01 && Math.abs(pts[k][1] - y) < 0.01) { pts[k][2] = z; dup = true; break; } }
      if (!dup) pts.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(z * 100) / 100]);
      if (pts.length >= 1500) break;
    }
    if (badRows > 0 && pts.length === 0) return { ok: false, error: 'ค่าพิกัด/ระดับดินอยู่นอกช่วงที่รองรับ (x,y ไม่เกิน ±10,000 ม. · z ระหว่าง −500 ถึง 3,000 ม.)' };
    if (pts.length < 4) return { ok: false, error: 'ต้องมีจุดสำรวจรูปแบบ x,y,z อย่างน้อย 4 จุด — พบ ' + pts.length + ' จุด' + (skipped ? ' (ข้ามหัวตาราง/บรรทัดที่ไม่ใช่ตัวเลข ' + skipped + ' บรรทัด)' : '') };
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    pts.forEach(function (p) {
      if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
      if (p[2] < minZ) minZ = p[2]; if (p[2] > maxZ) maxZ = p[2];
    });
    if (maxX - minX < 0.5 && maxY - minY < 0.5) return { ok: false, error: 'จุดสำรวจกระจายอยู่ในตำแหน่งเดียว — ต้องมีจุดกระจายทั่วแปลงอย่างน้อย 4 จุด' };
    return { ok: true, points: pts, count: pts.length, minZ: minZ, maxZ: maxZ, skipped: skipped, badRows: badRows };
  }
  function sbMakeTerrain(points, W, H, meta) {
    if (!Array.isArray(points) || points.length < 4) return null;
    var clean = [], minZ = Infinity, maxZ = -Infinity;
    for (var pi = 0; pi < points.length && clean.length < 1500; pi++) {
      var p = points[pi];
      if (!p || !isFinite(+p[0]) || !isFinite(+p[1]) || !isFinite(+p[2])) continue;
      var zz = Math.round(clamp(+p[2], -500, 3000) * 100) / 100;
      clean.push([Math.round(clamp(+p[0], -10000, 10000) * 100) / 100, Math.round(clamp(+p[1], -10000, 10000) * 100) / 100, zz]);
      if (zz < minZ) minZ = zz; if (zz > maxZ) maxZ = zz;
    }
    if (clean.length < 4) return null;
    var sumZ = 0;
    clean.forEach(function (p) { sumZ += p[2]; });
    var meanZ = sumZ / clean.length;
    var nx = 48, ny = clamp(Math.round(48 * H / W), 24, 72), dx = W / nx, dy = H / ny;
    var z = new Float64Array((nx + 1) * (ny + 1)), n = clean.length;
    for (var j = 0; j <= ny; j++) for (var i = 0; i <= nx; i++) {
      var x = i * dx, y = j * dy, sw = 0, sz = 0, exact = null;
      for (var k = 0; k < n; k++) {
        var ddx = x - clean[k][0], ddy = y - clean[k][1], d2 = ddx * ddx + ddy * ddy;
        if (d2 < 1e-4) { exact = clean[k][2]; break; }
        var w = 1 / (d2 + 1e-3);
        sw += w; sz += w * clean[k][2];
      }
      z[j * (nx + 1) + i] = (exact != null ? exact : (sw > 0 ? sz / sw : (clean[0] ? clean[0][2] : 0))) - meanZ;
    }
    return {
      points: clean, count: clean.length, minZ: meta && isFinite(meta.minZ) ? meta.minZ : minZ, maxZ: meta && isFinite(meta.maxZ) ? meta.maxZ : maxZ,
      meanZ: Math.round(meanZ * 100) / 100, offset: Math.round(meanZ * 100) / 100,
      skipped: meta && meta.skipped ? meta.skipped : 0, w: W, h: H, raster: { nx: nx, ny: ny, dx: dx, dy: dy, z: z }
    };
  }
  function sbTerrainClone(t) {
    if (!t || !Array.isArray(t.points) || t.points.length < 4) return null;
    return { points: t.points.map(function (p) { return [p[0], p[1], p[2]]; }), minZ: t.minZ, maxZ: t.maxZ, skipped: t.skipped || 0 };
  }
  function sbContrib(m, x, y, W, H) {
    var t = m.type, T = SB_TYPES[t], g = sbGeom(t, W, H), dx, dy, q, d, loc;
    if (t === 'pond' || t === 'fish' || t === 'wetland') {
      dx = x - m.x; dy = y - m.y; q = Math.sqrt(dx * dx + dy * dy) / (g.r * 1.7);
      return q >= 1 ? 0 : T.elev * (1 - q * q) * (1 - q * q);
    }
    if (t === 'swale') {
      loc = sbLocalXY(m, x, y);
      d = sbSegDist(loc.x, loc.y, 0, 0, g.len); q = d / (g.wid * 0.9);
      return T.elev * Math.exp(-0.5 * q * q);
    }
    if (t === 'berm') {
      loc = sbLocalXY(m, x, y);
      d = sbSegDist(loc.x, loc.y, 0, 0, g.len); q = d / (g.wid * 0.55);
      return T.elev * Math.exp(-0.5 * q * q);
    }
    loc = sbLocalXY(m, x, y);
    dx = Math.abs(loc.x) / (g.w / 2); dy = Math.abs(loc.y) / (g.d / 2);
    q = Math.pow(Math.pow(dx, 4) + Math.pow(dy, 4), 0.25);
    return T.elev / (1 + Math.exp((q - 1.04) * 12));
  }
  function sbElevAt(sb, x, y) {
    var tr = sb.terrain && sb.terrain.raster ? sb.terrain.raster : null;
    var z = tr ? sbGridAt(tr, clamp(x, 0, sb.w), clamp(y, 0, sb.h)) : sbBase(x, y, sb.w, sb.h);
    for (var i = 0; i < sb.modules.length; i++) z += sbContrib(sb.modules[i], x, y, sb.w, sb.h);
    return z;
  }
  function sbGrid(sb, nx, ny) {
    var arr = new Float64Array((nx + 1) * (ny + 1)), dx = sb.w / nx, dy = sb.h / ny;
    for (var j = 0; j <= ny; j++) for (var i = 0; i <= nx; i++) arr[j * (nx + 1) + i] = sbElevAt(sb, i * dx, j * dy);
    return { nx: nx, ny: ny, dx: dx, dy: dy, z: arr };
  }
  function sbGridAt(G, x, y) {
    var fx = clamp(x / G.dx, 0, G.nx), fy = clamp(y / G.dy, 0, G.ny);
    var i = Math.min(G.nx - 1, Math.floor(fx)), j = Math.min(G.ny - 1, Math.floor(fy));
    var tx = fx - i, ty = fy - j, k = G.nx + 1;
    var a = G.z[j * k + i], b = G.z[j * k + i + 1], c = G.z[(j + 1) * k + i], d = G.z[(j + 1) * k + i + 1];
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  }
  function sbContour(G, level) {
    var seg = [], nx = G.nx, ny = G.ny, k = nx + 1;
    function ip(x0, y0, v0, x1, y1, v1) {
      var t = (level - v0) / (v1 - v0);
      return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
    }
    for (var j = 0; j < ny; j++) for (var i = 0; i < nx; i++) {
      var v0 = G.z[j * k + i], v1 = G.z[j * k + i + 1], v2 = G.z[(j + 1) * k + i + 1], v3 = G.z[(j + 1) * k + i];
      var m = (v0 >= level ? 1 : 0) | (v1 >= level ? 2 : 0) | (v2 >= level ? 4 : 0) | (v3 >= level ? 8 : 0);
      if (m === 0 || m === 15) continue;
      var x0 = i * G.dx, x1 = (i + 1) * G.dx, y0 = j * G.dy, y1 = (j + 1) * G.dy, pts = [];
      if ((v0 >= level) !== (v1 >= level)) pts.push(ip(x0, y0, v0, x1, y0, v1));
      if ((v1 >= level) !== (v2 >= level)) pts.push(ip(x1, y0, v1, x1, y1, v2));
      if ((v3 >= level) !== (v2 >= level)) pts.push(ip(x0, y1, v3, x1, y1, v2));
      if ((v0 >= level) !== (v3 >= level)) pts.push(ip(x0, y0, v0, x0, y1, v3));
      if (pts.length === 2) { seg.push(pts[0], pts[1]); }
      else if (pts.length === 4) { seg.push(pts[0], pts[1], pts[2], pts[3]); }
    }
    if (!seg.length) return '';
    var d = '';
    for (var q = 0; q < seg.length; q += 2) {
      d += 'M' + seg[q][0].toFixed(2) + ' ' + seg[q][1].toFixed(2) + 'L' + seg[q + 1][0].toFixed(2) + ' ' + seg[q + 1][1].toFixed(2);
    }
    return d;
  }
  function sbInsideWater(m, x, y, W, H) {
    var g = sbGeom(m.type, W, H), dx = x - m.x, dy = y - m.y;
    if (m.type === 'pond' || m.type === 'fish' || m.type === 'wetland') return dx * dx + dy * dy <= g.r * g.r;
    if (m.type === 'swale') { var loc = sbLocalXY(m, x, y); return Math.abs(loc.x) <= g.len / 2 && Math.abs(loc.y) <= g.wid / 2; }
    return false;
  }
  function sbInsideHouse(m, x, y, W, H, pad) {
    var g = sbGeom('house', W, H), loc = sbLocalXY(m, x, y);
    return Math.abs(loc.x) <= g.w / 2 + (pad || 0) && Math.abs(loc.y) <= g.d / 2 + (pad || 0);
  }
  function sbTraceFlow(G, W, H, mods, house, sx, sy) {
    var step = Math.max(W, H) / 140, e = Math.min(G.dx, G.dy) * 0.5;
    var x = sx, y = sy, pts = [[x, y]], basin = null, hitH = false, steps = 0;
    while (steps++ < 170) {
      var w = null;
      for (var k = 0; k < mods.length; k++) {
        var m = mods[k];
        if ((m.type === 'shore' || m.type === 'house' || m.type === 'berm')) continue;
        if (sbInsideWater(m, x, y, W, H)) { w = m.type; break; }
      }
      if (w) { basin = w; break; }
      if (house && sbInsideHouse(house, x, y, W, H, 0.25)) hitH = true;
      var gx = sbGridAt(G, x + e, y) - sbGridAt(G, x - e, y);
      var gy = sbGridAt(G, x, y + e) - sbGridAt(G, x, y - e);
      var gn = Math.sqrt(gx * gx + gy * gy);
      if (gn < 1e-8) break;
      x -= step * gx / gn; y -= step * gy / gn;
      if (x < 0 || y < 0 || x > W || y > H) { basin = 'out'; break; }
      if (steps % 2 === 0) pts.push([x, y]);
    }
    return { pts: pts, basin: basin, house: hitH };
  }

  function computeSandbox(sb) {
    sb = sb || {};
    var W = clamp(+sb.w || 50, 8, 500), H = clamp(+sb.h || 64, 8, 500);
    var tg = sb.toggles || {};
    var toggles = { gravity: tg.gravity !== false, balance: tg.balance !== false };
    var terrain = null;
    var reqT = sb.terrain && Array.isArray(sb.terrain.points) && sb.terrain.points.length >= 4 ? sb.terrain : null;
    if (reqT && reqT.points.every(function (p) { return p && isFinite(+p[0]) && isFinite(+p[1]) && isFinite(+p[2]); })) {
      terrain = (reqT.raster && reqT.w === W && reqT.h === H) ? reqT : sbMakeTerrain(reqT.points, W, H, reqT);
    }
    var mods = (sb.modules || []).filter(function (m) { return m && SB_TYPES[m.type]; }).map(function (m) {
      var rot = sbNormRot(m.rot), g = sbGeom(m.type, W, H), p = sbClampPos(m.type, +m.x, +m.y, W, H, rot), vol = sbVolumes(m.type, g);
      return { id: m.id, type: m.type, x: p.x, y: p.y, rot: rot, geom: g, area: vol.area, cut: vol.cut, fill: vol.fill, store: vol.store, elev: SB_TYPES[m.type].elev, label: SB_TYPES[m.type].label };
    });
    var cut = 0, fill = 0, store = 0, has = {}, mainPond = null, house = null;
    mods.forEach(function (m) {
      cut += m.cut; fill += m.fill; store += m.store; has[m.type] = true;
      if (m.type === 'pond' && !mainPond) mainPond = m;
      if (m.type === 'house' && !house) house = m;
    });
    var diff = fill - cut, bal, tol = Math.max(15, 0.08 * Math.max(cut, fill));
    if (cut + fill < 1) bal = { status: 'blank', diff: 0, note: 'ยังไม่มีโมดูลที่ขุดหรือถม' };
    else if (Math.abs(diff) <= tol) bal = { status: 'balanced', diff: diff, note: 'ดินขุดกับดินถมใกล้เคียงกัน (ต่าง ~' + nf(Math.abs(diff), 0) + ' ลบ.ม.)' };
    else if (diff > 0) bal = { status: 'fill', diff: diff, note: 'ขาดดินถม ~' + nf(diff, 0) + ' ลบ.ม. — หาดินเพิ่มหรือลดฐานบ้าน/เนินดิน' };
    else bal = { status: 'cut', diff: diff, note: 'ดินขุดเหลือ ~' + nf(-diff, 0) + ' ลบ.ม. — ใช้ยกแปลงผักหรือทำคันดินกันน้ำ' };

    var nx = 48, ny = clamp(Math.round(48 * H / W), 24, 72);
    var fieldState = { w: W, h: H, modules: mods, terrain: terrain };
    var G = sbGrid(fieldState, nx, ny);

    var flows = [], captured = 0, totalSeeds = 0, hitHouse = 0, pondHits = 0, fishHits = 0;
    var sxs = 9, sys = clamp(Math.round(9 * H / W), 6, 14);
    for (var j = 0; j < sys; j++) for (var i = 0; i < sxs; i++) {
      var sx = (i + 0.5) / sxs * W, sy = (j + 0.5) / sys * H, skip = false;
      for (var mi = 0; mi < mods.length; mi++) {
        var mm = mods[mi];
        if (mm.type === 'house' || mm.type === 'berm') continue;
        if (sbInsideWater(mm, sx, sy, W, H)) { skip = true; break; }
      }
      if (skip) continue;
      if (house && sbInsideHouse(house, sx, sy, W, H, -0.5)) continue;
      totalSeeds++;
      var tr = sbTraceFlow(G, W, H, mods, house, sx, sy);
      var okB = tr.basin === 'pond' || tr.basin === 'fish' || tr.basin === 'wetland' || tr.basin === 'swale';
      flows.push({ pts: tr.pts, basin: tr.basin, house: tr.house });
      if (okB) captured++;
      if (tr.basin === 'pond') pondHits++;
      if (tr.basin === 'fish') fishHits++;
      if (tr.house) hitHouse++;
    }
    var pct = totalSeeds ? Math.round(captured / totalSeeds * 100) : 0;
    var pondPct = totalSeeds ? Math.round(pondHits / totalSeeds * 100) : 0;

    var waterMonths = null;
    if (store > 20) {
      var fishA = mods.filter(function (m) { return m.type === 'fish'; }).reduce(function (a, m) { return a + m.area; }, 0);
      waterMonths = waterBalance({
        region: 'central', soil: 'clay', area: W * H,
        pondArea: mainPond ? mainPond.area : 0, fishArea: fishA,
        roofArea: house ? house.area * 1.15 : 0, people: 4, pondVol: store, tankL: house ? 4000 : 2000
      });
    }
    var survive = waterMonths ? 12 - waterMonths.cntShort : 0;
    var energy = house ? (hitHouse > 0 ? 18 : 30) : 0;
    var food = (has.fish ? 10 : 0) + (has.swale ? 10 : 0) + (has.wetland ? 6 : 0) + (house ? 4 : 0);
    var waterScore = store > 20 ? Math.min(1, store / 1100) * 40 * (0.6 + 0.4 * pct / 100) : 0;
    var scoreTotal = Math.round(clamp(waterScore + energy + food, 0, 100));

    var Wn = [];
    if (toggles.gravity) {
      if (!has.pond && !has.fish && !has.wetland && !has.swale) Wn.push('ยังไม่มีแหล่งกักหรือบ่อบำบัด — ลากโมดูลจากคลังมาวางก่อนตรวจเส้นทางน้ำ');
      else {
        if (pct < 65) Wn.push('น้ำไหลถึงแหล่งกักตามแรงโน้มถ่วงเพียง ' + pct + '% — วางหนองน้ำหลักไว้จุดต่ำหรือปรับเนินดิน');
        if (has.pond && pondPct < Math.max(35, pct - 30)) Wn.push('มีน้ำไปถึงหนองหลักเพียง ' + pondPct + '% — ตรวจว่ามีบ่อหรือเนินขวางทางไหลหรือไม่');
        if (hitHouse > 0) Wn.push('น้ำไหลผ่านฐานบ้าน ' + hitHouse + ' เส้นทาง — ย้ายบ้านขึ้นที่สูงหรือทำคันดินล้อม');
      }
    }
    if (toggles.balance && (bal.status === 'fill' || bal.status === 'cut')) Wn.push('สมดุลดิน: ' + bal.note);

    return {
      ok: true, w: W, h: H, modules: mods, cut: cut, fill: fill, diff: diff, balance: bal, storage: store, has: has,
      gravity: { pct: pct, pondPct: pondPct, seeds: totalSeeds, captured: captured, hitHouse: hitHouse, fishHits: fishHits, flows: flows },
      score: { total: scoreTotal, water: Math.round(waterScore), energy: energy, food: food },
      months: { survive: survive, short: waterMonths ? waterMonths.cntShort : 0, spill: waterMonths ? waterMonths.cntSpill : 0, water: waterMonths },
      toggles: toggles, grid: G, warnings: Wn,
      terrain: terrain ? { active: true, count: terrain.points.length, minZ: terrain.minZ, maxZ: terrain.maxZ, skipped: terrain.skipped || 0 } : { active: false, count: 0 }
    };
  }

  /* ═══════════════ 8c. มุมมอง 3D: กล้อง การฉายภาพ และฉากภูมิประเทศ (pure) ═══════════════ */
  var SB_VIEW_W = 1000, SB_VIEW_H = 620, SB_VZ = 2.4, SB_BASE_Z = -7.2;
  var SB_VIEW_DEF = { yaw: -32, pitch: 52, zoom: 1, panX: 0, panY: 0 };
  function sbNum(v, fb) { v = +v; return isFinite(v) ? v : fb; }
  function sbViewOf(sb) {
    var v = (sb && sb.view) || {};
    var zoom = clamp(sbNum(v.zoom, SB_VIEW_DEF.zoom), 0.55, 2.3);
    var maxX = Math.max(0, zoom - 1) * 260, maxY = Math.max(0, zoom - 1) * 160;
    return {
      yaw: sbNum(v.yaw, SB_VIEW_DEF.yaw),
      pitch: clamp(sbNum(v.pitch, SB_VIEW_DEF.pitch), 24, 86),
      zoom: zoom,
      panX: clamp(sbNum(v.panX, 0), -maxX, maxX),
      panY: clamp(sbNum(v.panY, 0), -maxY, maxY)
    };
  }
  function sbSetViewOf(sb, patch) {
    var v = sbViewOf(sb);
    if (patch.yaw != null) v.yaw = sbNum(patch.yaw, v.yaw);
    if (patch.pitch != null) v.pitch = clamp(sbNum(patch.pitch, v.pitch), 24, 86);
    if (patch.zoom != null) v.zoom = clamp(sbNum(patch.zoom, v.zoom), 0.55, 2.3);
    if (patch.panX != null) v.panX = sbNum(patch.panX, v.panX);
    if (patch.panY != null) v.panY = sbNum(patch.panY, v.panY);
    sb.view = sbViewOf({ view: v });
    return sb.view;
  }
  function sbCam(v, W, H) {
    var yr = v.yaw * Math.PI / 180, pr = clamp(v.pitch, 24, 86) * Math.PI / 180;
    var S = (SB_VIEW_H / (Math.max(W, H) * 1.63)) * v.zoom;
    return {
      cosY: Math.cos(yr), sinY: Math.sin(yr), cosP: Math.cos(pr), sinP: Math.sin(pr),
      S: S, ox: SB_VIEW_W / 2 + (v.panX || 0), oy: SB_VIEW_H * 0.5 + 3.0 * S + (v.panY || 0), W: W, H: H
    };
  }
  function sbProj(c, x, y, z) {
    var dx = x - c.W / 2, dy = y - c.H / 2, zb = (z || 0) * SB_VZ;
    var xr = dx * c.cosY + dy * c.sinY;
    var yr = -dx * c.sinY + dy * c.cosY;
    return [c.ox + xr * c.S, c.oy + (yr * c.sinP - zb * c.cosP) * c.S, yr * c.cosP + zb * c.sinP];
  }
  function sbUnproj(c, sx, sy, z) {
    var zb = (z || 0) * SB_VZ;
    var yr = ((sy - c.oy) / c.S + zb * c.cosP) / c.sinP;
    var xr = (sx - c.ox) / c.S;
    return { x: xr * c.cosY - yr * c.sinY + c.W / 2, y: xr * c.sinY + yr * c.cosY + c.H / 2 };
  }
  function sbRamp(z) {
    var st = [[-3.2, [12, 58, 82]], [-1.8, [17, 76, 98]], [-0.9, [25, 96, 94]], [-0.1, [34, 106, 76]], [0.6, [48, 120, 66]], [1.4, [78, 142, 68]], [2.2, [116, 160, 74]], [3.4, [160, 184, 100]]];
    var i = 0;
    while (i < st.length - 2 && z > st[i + 1][0]) i++;
    var a = st[i], b = st[i + 1], t = clamp((z - a[0]) / (b[0] - a[0]), 0, 1);
    return [a[1][0] + (b[1][0] - a[1][0]) * t, a[1][1] + (b[1][1] - a[1][1]) * t, a[1][2] + (b[1][2] - a[1][2]) * t];
  }
  function sbShade(rgb, f) {
    return 'rgb(' + Math.round(clamp(rgb[0] * f, 0, 255)) + ',' + Math.round(clamp(rgb[1] * f, 0, 255)) + ',' + Math.round(clamp(rgb[2] * f, 0, 255)) + ')';
  }
  function sbNorm(a, b, d) {
    var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    var vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    var L = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    return [nx / L, ny / L, nz / L];
  }
  function sbTxt1(v) { return (Math.round(v * 10) / 10).toString(); }
  function sbPts(pts) {
    var s = [];
    for (var i = 0; i < pts.length; i++) s.push(sbTxt1(pts[i][0]) + ',' + sbTxt1(pts[i][1]));
    return s.join(' ');
  }
  function sbArrowPoly(px, py, dx, dy, size) {
    var L = Math.sqrt(dx * dx + dy * dy) || 1; dx /= L; dy /= L;
    var bx = px - dx * size, by = py - dy * size, wx = -dy * size * 0.55, wy = dx * size * 0.55;
    return '<polygon points="' + sbTxt1(px) + ',' + sbTxt1(py) + ' ' + sbTxt1(bx + wx) + ',' + sbTxt1(by + wy) + ' ' + sbTxt1(bx - wx) + ',' + sbTxt1(by - wy) + '" fill="#38bdf8" stroke="#e0f2fe" stroke-width="0.6"/>';
  }
  function sbLabel(m) {
    var T = SB_TYPES[m.type];
    return T.short + ' ' + (T.elev > 0 ? '+' : '') + T.elev.toFixed(1) + ' ม.';
  }
  function sbBadge(t) {
    return (t.elev > 0 ? '+' : '−') + Math.abs(t.elev).toFixed(1) + 'm';
  }
  function sbRingPts(c, cx, cy, rx, ry, z, n) {
    var pts = [];
    for (var k = 0; k < n; k++) {
      var a = k / n * Math.PI * 2;
      pts.push(sbProj(c, cx + rx * Math.cos(a), cy + ry * Math.sin(a), typeof z === 'function' ? z(cx + rx * Math.cos(a), cy + ry * Math.sin(a)) : z));
    }
    return pts;
  }
  function buildSandboxSvg(sb, res) {
    var W = res.w, H = res.h, maxD = Math.max(W, H);
    var v = sbViewOf(sb), c = sbCam(v, W, H);
    var G = res.grid;
    var mods = res.modules || [];
    if (!G) G = sbGrid({ w: W, h: H, modules: mods }, 24, 24);
    var selected = sb && sb.selected;
    var k = G.nx + 1;
    var zAt = function (x, y) { return sbGridAt(G, clamp(x, 0, W), clamp(y, 0, H)); };
    var LX = -0.46, LY = -0.42, LZ = 0.78;
    var o = [];
    var fontT = 'IBM Plex Sans Thai Looped, Noto Sans Thai Looped, sans-serif';
    var fontM = 'JetBrains Mono, Noto Sans Thai Looped, monospace';

    o.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + SB_VIEW_W + ' ' + SB_VIEW_H + '" width="1000" height="620" role="img" aria-label="แผนผังวิศวกรรม 3D หมุนและซูมได้ พร้อมเส้นชั้นความสูงและเส้นทางน้ำไหลตามแรงโน้มถ่วง" style="width:100%;height:auto;display:block;touch-action:none;user-select:none;-webkit-user-select:none">');
    o.push('<defs>' +
      '<linearGradient id="sb3dBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0a1a28"/><stop offset="55%" stop-color="#071320"/><stop offset="100%" stop-color="#040c15"/></linearGradient>' +
      '<radialGradient id="sb3dGlow" cx="50%" cy="48%" r="52%"><stop offset="0%" stop-color="#1b6a7a" stop-opacity=".28"/><stop offset="70%" stop-color="#0b2a3a" stop-opacity=".08"/><stop offset="100%" stop-color="#0b2a3a" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="sb3dShadow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#01060c" stop-opacity=".78"/><stop offset="62%" stop-color="#01060c" stop-opacity=".42"/><stop offset="100%" stop-color="#01060c" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="sb3dWater" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0%" stop-color="#7dd3fc"/><stop offset="38%" stop-color="#38bdf8"/><stop offset="72%" stop-color="#0e7490"/><stop offset="100%" stop-color="#082f49"/></linearGradient>' +
      '<linearGradient id="sb3dFish" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0%" stop-color="#a5f3fc"/><stop offset="55%" stop-color="#22d3ee"/><stop offset="100%" stop-color="#0e7490"/></linearGradient>' +
      '<linearGradient id="sb3dWet" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0%" stop-color="#99f6e4"/><stop offset="55%" stop-color="#2dd4bf"/><stop offset="100%" stop-color="#115e59"/></linearGradient>' +
      '<linearGradient id="sb3dFlow" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#bae6fd"/><stop offset="100%" stop-color="#0ea5e9"/></linearGradient>' +
      '</defs>');
    o.push('<rect x="0" y="0" width="' + SB_VIEW_W + '" height="' + SB_VIEW_H + '" fill="url(#sb3dBg)"/>');
    o.push('<ellipse cx="500" cy="318" rx="470" ry="292" fill="url(#sb3dGlow)"/>');
    var bgRings = '<g fill="none" stroke="#2f7d86" stroke-opacity=".12" stroke-width="1">';
    for (var br = 1; br <= 4; br++) bgRings += '<ellipse cx="500" cy="330" rx="' + (250 + br * 62) + '" ry="' + (150 + br * 38) + '"/>';
    o.push(bgRings + '</g>');

    /* ── block shadow ── */
    var shC = sbProj(c, W / 2, H / 2, SB_BASE_Z - 0.5);
    var shR = maxD * 0.72 * c.S;
    o.push('<ellipse cx="' + sbTxt1(shC[0] + shR * 0.10) + '" cy="' + sbTxt1(shC[1] + shR * 0.20) + '" rx="' + sbTxt1(shR) + '" ry="' + sbTxt1(shR * 0.42) + '" fill="url(#sb3dShadow)"/>');

    /* ── extruded earth block (visible sides only) ── */
    var stepI = Math.max(1, Math.ceil(G.nx / 22)), stepJ = Math.max(1, Math.ceil(G.ny / 22));
    var sI = Math.max(1, Math.ceil(G.nx / 14)), sJ = Math.max(1, Math.ceil(G.ny / 14));
    function idxList(n, st) { var a = []; for (var i = 0; i < n; i += st) a.push(i); if (a[a.length - 1] !== n) a.push(n); return a; }
    function edgeSouth() { return idxList(G.nx, sI).map(function (i) { return [i * G.dx, H, G.z[G.ny * k + i]]; }); }
    function edgeNorth() { return idxList(G.nx, sI).map(function (i) { return [i * G.dx, 0, G.z[i]]; }); }
    function edgeEast() { return idxList(G.ny, sJ).map(function (j) { return [W, j * G.dy, G.z[j * k + G.nx]]; }); }
    function edgeWest() { return idxList(G.ny, sJ).map(function (j) { return [0, j * G.dy, G.z[j * k]]; }); }
    function sideChunk(edge, light, dark) {
      var s = [];
      for (var i = 0; i < edge.length - 1; i++) {
        var A = edge[i], B = edge[i + 1];
        function quad(da, db, col) {
          var aT = [A[0], A[1], Math.max(SB_BASE_Z, A[2] - da)], bT = [B[0], B[1], Math.max(SB_BASE_Z, B[2] - da)];
          var aB = [A[0], A[1], Math.max(SB_BASE_Z, A[2] - db)], bB = [B[0], B[1], Math.max(SB_BASE_Z, B[2] - db)];
          return '<polygon points="' + sbPts([sbProj(c, aT[0], aT[1], aT[2]), sbProj(c, bT[0], bT[1], bT[2]), sbProj(c, bB[0], bB[1], bB[2]), sbProj(c, aB[0], aB[1], aB[2])]) + '" fill="' + col + '" stroke="#120b07" stroke-width="0.45"/>';
        }
        s.push(quad(0, 99, dark));
        s.push(quad(0, 1.15, light));
        s.push(quad(1.15, 2.5, '#3d2a1c'));
        s.push(quad(2.5, 4.0, '#2e2017'));
      }
      return s.join('');
    }
    if (c.cosY > 0.001) o.push('<g class="sb-side">' + sideChunk(edgeSouth(), '#6a4a30', '#2a1c14') + '</g>');
    if (-c.sinY > 0.001) o.push('<g class="sb-side">' + sideChunk(edgeEast(), '#573b26', '#1f140e') + '</g>');
    if (c.cosY < -0.001) o.push('<g class="sb-side">' + sideChunk(edgeNorth(), '#4c3422', '#1b110c') + '</g>');
    if (c.sinY > 0.001) o.push('<g class="sb-side">' + sideChunk(edgeWest(), '#5c4029', '#22160f') + '</g>');

    /* ── terrain mesh (far → near) ── */
    var quads = [];
    for (var j = 0; j < G.ny; j += stepJ) for (var i = 0; i < G.nx; i += stepI) {
      var i2 = Math.min(G.nx, i + stepI), j2 = Math.min(G.ny, j + stepJ);
      var x0 = i * G.dx, x1 = i2 * G.dx, y0 = j * G.dy, y1 = j2 * G.dy;
      var z00 = G.z[j * k + i], z10 = G.z[j * k + i2], z11 = G.z[j2 * k + i2], z01 = G.z[j2 * k + i];
      var sx = ((z10 - z00) + (z11 - z01)) / (2 * (x1 - x0)) * SB_VZ * 0.5;
      var sy2 = ((z01 - z00) + (z11 - z10)) / (2 * (y1 - y0)) * SB_VZ * 0.5;
      var nx = -sx, ny = -sy2, nz = 1, nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx /= nl; ny /= nl; nz /= nl;
      var lit = Math.max(0, nx * LX + ny * LY + nz * LZ);
      var f = 0.68 + 0.52 * lit;
      var zm = (z00 + z10 + z11 + z01) / 4;
      var col = sbShade(sbRamp(zm), f);
      var p00 = sbProj(c, x0, y0, z00), p10 = sbProj(c, x1, y0, z10), p11 = sbProj(c, x1, y1, z11), p01 = sbProj(c, x0, y1, z01);
      quads.push({ d: (p00[2] + p10[2] + p11[2] + p01[2]) / 4, s: '<polygon points="' + sbPts([p00, p10, p11, p01]) + '" fill="' + col + '" stroke="' + col + '" stroke-width="0.5" stroke-linejoin="round"/>' });
    }
    quads.sort(function (a, b) { return a.d - b.d; });
    o.push('<g class="sb-terrain">' + quads.map(function (q) { return q.s; }).join('') + '</g>');

    /* ── contours (projected onto the 3D surface; levels follow grid range so imported surveys show contours) ── */
    var gMin = Infinity, gMax = -Infinity;
    for (var gi = 0; gi < G.z.length; gi++) { if (G.z[gi] < gMin) gMin = G.z[gi]; if (G.z[gi] > gMax) gMax = G.z[gi]; }
    var levels = [];
    if (gMax - gMin > 0.25) {
      var step = (gMax - gMin) / 12;
      for (var li = 0; li <= 12; li++) levels.push(Math.round((gMin + step * li) * 100) / 100);
    } else levels = [Math.round((gMin + gMax) / 2 * 100) / 100];
    o.push('<g class="sb-contours" fill="none" stroke-linecap="round" stroke-linejoin="round">');
    levels.forEach(function (lv) {
      var d = sbContour(G, lv);
      if (!d) return;
      var re = /[ML]([\d.\-]+) ([\d.\-]+)/g, m;
      /* rebuild projected path respecting each M/L command */
      var out = '';
      while ((m = re.exec(d))) {
        var q = sbProj(c, +m[1], +m[2], lv);
        out += m[0].charAt(0) + sbTxt1(q[0]) + ' ' + sbTxt1(q[1]);
      }
      if (!out) return;
      var col = lv < 0 ? '#7dd3fc' : lv > 0 ? '#86efac' : '#f8fafc';
      var op = lv === 0 ? 0.66 : (Math.abs(lv) === 2.5 || lv === 3 ? 0.34 : 0.44);
      o.push('<path class="sb-contour" d="' + out + '" stroke="' + col + '" stroke-width="' + (lv === 0 ? 1.6 : 1.05) + '" stroke-opacity="' + op + '"' + (lv === 0 ? ' stroke-dasharray="7 5"' : '') + '/>');
    });
    o.push('</g>');

    /* ── gravity flows + arrows ── */
    if (res.toggles.gravity && res.gravity.seeds > 0) {
      var fl = [], ar = [];
      res.gravity.flows.forEach(function (f) {
        if (f.pts.length < 2) return;
        var d = '';
        for (var q = 0; q < f.pts.length; q++) {
          var zp = sbGridAt(G, f.pts[q][0], f.pts[q][1]) + 0.07;
          var pp = sbProj(c, f.pts[q][0], f.pts[q][1], zp);
          d += (q === 0 ? 'M' : 'L') + sbTxt1(pp[0]) + ' ' + sbTxt1(pp[1]);
        }
        fl.push('<path d="' + d + '"/>');
        if (f.pts.length >= 4) {
          var marks = f.basin === 'out' ? [Math.floor(f.pts.length * 0.55)] : [Math.floor(f.pts.length * 0.45), f.pts.length - 1];
          marks.forEach(function (idx) {
            var a = f.pts[Math.max(0, idx - 1)], b = f.pts[idx];
            if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.05) return;
            var za = sbGridAt(G, a[0], a[1]) + 0.07, zb = sbGridAt(G, b[0], b[1]) + 0.07;
            var pa = sbProj(c, a[0], a[1], za), pb = sbProj(c, b[0], b[1], zb);
            ar.push(sbArrowPoly(pb[0], pb[1], pb[0] - pa[0], pb[1] - pa[1], 6.2));
          });
        }
      });
      o.push('<g class="sb-flows" fill="none" stroke="url(#sb3dFlow)" stroke-width="1.5" stroke-opacity="0.66" stroke-linecap="round" stroke-linejoin="round">' + fl.join('') + '</g>');
      o.push('<g class="sb-arrows">' + ar.join('') + '</g>');
    }

    /* ── 3D objects: modules + trees (painter's order far → near) ── */
    var objs = [], labels = [];
    function faceItem(pts3, rgb, stroke, sw) {
      var n = sbNorm(pts3[0], pts3[1], pts3[2]);
      var lit = Math.max(0, n[0] * LX + n[1] * LY + n[2] * LZ);
      var f = 0.62 + 0.58 * lit;
      var pr = pts3.map(function (q) { return sbProj(c, q[0], q[1], q[2]); });
      var dd = 0;
      pr.forEach(function (q) { dd += q[2]; });
      return { d: dd / pr.length, s: '<polygon points="' + sbPts(pr) + '" fill="' + sbShade(rgb, f) + '" stroke="' + stroke + '" stroke-width="' + sw + '" stroke-linejoin="round"/>' };
    }
    function rectFoot(x0, y0, x1, y1, z) {
      return [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
    }
    function boxFaces(x0, y0, x1, y1, zA, zB, rgb, stroke) {
      var out = [];
      out.push(faceItem([[x0, y0, zA], [x1, y0, zA], [x1, y0, zB], [x0, y0, zB]], rgb, stroke, 0.5));
      out.push(faceItem([[x1, y0, zA], [x1, y1, zA], [x1, y1, zB], [x1, y0, zB]], rgb, stroke, 0.5));
      out.push(faceItem([[x1, y1, zA], [x0, y1, zA], [x0, y1, zB], [x1, y1, zB]], rgb, stroke, 0.5));
      out.push(faceItem([[x0, y1, zA], [x0, y0, zA], [x0, y0, zB], [x0, y1, zB]], rgb, stroke, 0.5));
      return out;
    }
    function selRing(cx, cy, rx, ry, z) {
      var p = sbRingPts(c, cx, cy, rx, ry, z, 40);
      return '<polygon points="' + sbPts(p) + '" fill="none" stroke="#f8fafc" stroke-width="1.9" stroke-dasharray="9 6" opacity=".95"/>' +
        '<polygon points="' + sbPts(p) + '" fill="none" stroke="#34d399" stroke-width="4.2" stroke-opacity=".32"/>';
    }
    function hitRing(cx, cy, rx, ry, z) {
      var p = sbRingPts(c, cx, cy, rx, ry, z, 20);
      return '<polygon points="' + sbPts(p) + '" fill="#000" fill-opacity="0" pointer-events="all"/>';
    }
    function rectPath(x0, y0, x1, y1, z) {
      return sbPts([sbProj(c, x0, y0, z), sbProj(c, x1, y0, z), sbProj(c, x1, y1, z), sbProj(c, x0, y1, z)]);
    }
    function localRect(m, hw, hd) {
      return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(function (q) { return sbWorldXY(m, q[0], q[1]); });
    }
    function polyPathPts(pts2, z) {
      return sbPts(pts2.map(function (q) { return sbProj(c, q.x, q.y, z); }));
    }
    function localRingPts(m, rx, ry, z, n, follow) {
      var pts = [];
      for (var k = 0; k < n; k++) {
        var a = k / n * Math.PI * 2, q = sbWorldXY(m, rx * Math.cos(a), ry * Math.sin(a));
        pts.push(sbProj(c, q.x, q.y, follow ? zAt(q.x, q.y) + (follow === true ? 0.08 : follow) : z));
      }
      return pts;
    }
    function boxFromCorners(cs, zA, zB, rgb, stroke) {
      var out = [];
      for (var i = 0; i < cs.length; i++) {
        var a = cs[i], b = cs[(i + 1) % cs.length];
        out.push(faceItem([[a.x, a.y, zA], [b.x, b.y, zA], [b.x, b.y, zB], [a.x, a.y, zB]], rgb, stroke, 0.5));
      }
      return out;
    }

    mods.forEach(function (m) {
      var T = SB_TYPES[m.type], g = m.geom, sel = selected === m.id;
      var bad = m.type === 'house' && res.toggles.gravity && res.gravity.hitHouse > 0;
      var s = [], zAnchor = 0;
      var cid = 'data-mid="' + m.id + '"';
      if (m.type === 'pond' || m.type === 'fish' || m.type === 'wetland') {
        var r = g.r;
        var wl = m.type === 'pond' ? -0.95 : m.type === 'fish' ? -0.6 : -0.5;
        var grad = m.type === 'pond' ? 'sb3dWater' : m.type === 'fish' ? 'sb3dFish' : 'sb3dWet';
        var ringOut = sbRingPts(c, m.x, m.y, r * 1.24, r * 1.24, wl - 0.3, 30);
        var ringW = sbRingPts(c, m.x, m.y, r, r, wl, 30);
        s.push('<polygon points="' + sbPts(ringOut) + '" fill="#143a2f" opacity=".92"/>');
        s.push('<polygon points="' + sbPts(ringW) + '" fill="url(#' + grad + ')" stroke="' + T.edge + '" stroke-width="1.3"/>');
        s.push('<polygon points="' + sbPts(sbRingPts(c, m.x - r * 0.12, m.y - r * 0.1, r * 0.6, r * 0.56, wl + 0.02, 26)) + '" fill="#e0f2fe" opacity=".13"/>');
        s.push('<polygon points="' + sbPts(sbRingPts(c, m.x, m.y, r * 0.72, r * 0.72, wl + 0.03, 28)) + '" fill="none" stroke="#e0f2fe" stroke-width="0.9" opacity=".3" stroke-dasharray="5 5"/>');
        s.push('<polygon points="' + sbPts(sbRingPts(c, m.x, m.y, r * 0.46, r * 0.46, wl + 0.03, 24)) + '" fill="none" stroke="#bae6fd" stroke-width="0.9" opacity=".28"/>');
        if (m.type === 'pond') {
          [[-0.34, 0.2, 0.16], [0.28, -0.26, 0.13], [0.12, 0.4, 0.11]].forEach(function (uv) {
            var lp = sbRingPts(c, m.x + r * uv[0], m.y + r * uv[1], r * uv[2], r * uv[2], wl + 0.05, 10);
            s.push('<polygon points="' + sbPts(lp) + '" fill="#34d399" opacity=".82" stroke="#bbf7d0" stroke-width="0.5"/>');
          });
        } else if (m.type === 'fish') {
          var fc = sbProj(c, m.x, m.y, wl + 0.05), fpx = r * c.S;
          s.push('<polygon points="' + sbTxt1(fc[0] - fpx * 0.1) + ',' + sbTxt1(fc[1]) + ' ' + sbTxt1(fc[0] - fpx * 0.42) + ',' + sbTxt1(fc[1] - fpx * 0.2) + ' ' + sbTxt1(fc[0] - fpx * 0.42) + ',' + sbTxt1(fc[1] + fpx * 0.2) + '" fill="#bae6fd" opacity=".85"/>');
          s.push('<ellipse cx="' + sbTxt1(fc[0] + fpx * 0.06) + '" cy="' + sbTxt1(fc[1]) + '" rx="' + sbTxt1(fpx * 0.3) + '" ry="' + sbTxt1(fpx * 0.17) + '" fill="#e0f2fe" opacity=".88"/>');
        } else {
          for (var ri = 0; ri < 6; ri++) {
            var ra = (ri / 6) * Math.PI * 2 + 0.4, rxp = m.x + r * 0.82 * Math.cos(ra), ryp = m.y + r * 0.82 * Math.sin(ra);
            var rb = sbProj(c, rxp, ryp, wl), rt = sbProj(c, rxp, ryp, wl + 1.9 + (ri % 2) * 0.5);
            s.push('<path d="M' + sbTxt1(rb[0]) + ' ' + sbTxt1(rb[1]) + ' Q' + sbTxt1((rb[0] + rt[0]) / 2 + 4) + ' ' + sbTxt1((rb[1] + rt[1]) / 2) + ' ' + sbTxt1(rt[0]) + ' ' + sbTxt1(rt[1]) + '" fill="none" stroke="#99f6e4" stroke-width="1.6" stroke-linecap="round" opacity=".9"/>');
            s.push('<ellipse cx="' + sbTxt1(rt[0]) + '" cy="' + sbTxt1(rt[1] - 2) + '" rx="2.4" ry="4" fill="#a7f3d0"/>');
          }
        }
        var hit = sbRingPts(c, m.x, m.y, Math.max(r * 1.15, 3), Math.max(r * 1.15, 3), 0.1, 20);
        if (sel) s.push(selRing(m.x, m.y, r * 1.24, r * 1.24, 0.35));
        s.push('<polygon points="' + sbPts(hit) + '" fill="#000" fill-opacity="0" pointer-events="all"/>');
        zAnchor = wl;
      } else if (m.type === 'house') {
        var w = g.w, d = g.d;
        var zp = T.elev, zw = zp + 2.7, zr = zw + 0.42, za = zw + 1.6;
        var e = w * 0.2;
        var corners = localRect(m, w / 2, d / 2);
        var baseC = localRect(m, w / 2 + e, d / 2 + e);
        var faces = [];
        faces = faces.concat(boxFromCorners(baseC, 0, zp, [100, 116, 139], '#1e293b'));
        faces = faces.concat(boxFromCorners(corners, zp, zw, bad ? [190, 60, 80] : [180, 83, 9], bad ? '#fecdd3' : '#7c2d12'));
        var e2 = w * 0.17;
        var apex = [m.x, m.y, za];
        var roofW = localRect(m, w / 2 + e2, d / 2 + e2);
        var rc = roofW.map(function (q) { return [q.x, q.y, zr]; });
        var apex3 = [m.x, m.y, za];
        var roofCols = [[30, 64, 175], [29, 78, 216], [37, 99, 235], [23, 55, 150]];
        for (var rf = 0; rf < 4; rf++) {
          faces.push(faceItem([rc[rf], rc[(rf + 1) % 4], apex3], roofCols[rf], '#bfdbfe', 0.7));
        }
        faces.sort(function (a, b) { return a.d - b.d; });
        s.push(faces.map(function (f) { return f.s; }).join(''));
        /* sun-bolt badge on the roof */
        var ap = sbProj(c, apex[0], apex[1], apex[2]);
        s.push('<circle cx="' + sbTxt1(ap[0] + 13) + '" cy="' + sbTxt1(ap[1] - 8) + '" r="8" fill="#0b1a27" stroke="#6ee7b7" stroke-width="1.5" pointer-events="none"/>');
        s.push('<polygon points="' + sbTxt1(ap[0] + 14) + ',' + sbTxt1(ap[1] - 13) + ' ' + sbTxt1(ap[0] + 8) + ',' + sbTxt1(ap[1] - 8) + ' ' + sbTxt1(ap[0] + 12) + ',' + sbTxt1(ap[1] - 8) + ' ' + sbTxt1(ap[0] + 10) + ',' + sbTxt1(ap[1] - 3) + ' ' + sbTxt1(ap[0] + 18) + ',' + sbTxt1(ap[1] - 9) + ' ' + sbTxt1(ap[0] + 14) + ',' + sbTxt1(ap[1] - 9) + '" fill="#6ee7b7" pointer-events="none"/>');
        if (sel) {
          var hp = polyPathPts(localRect(m, w / 2 + e + w * 0.12, d / 2 + e + w * 0.12), 0.3);
          s.push('<polygon points="' + hp + '" fill="none" stroke="#f8fafc" stroke-width="1.9" stroke-dasharray="9 6" opacity=".95"/>');
          s.push('<polygon points="' + hp + '" fill="none" stroke="#34d399" stroke-width="4.2" stroke-opacity=".3"/>');
        }
        if (bad) {
          s.push('<polygon points="' + sbPts(localRingPts(m, Math.max(w, d) * 0.65, Math.max(w, d) * 0.65, 0.2, 24)) + '" fill="none" stroke="#fb7185" stroke-width="2.2" stroke-dasharray="4 4"/>');
        }
        s.push('<polygon points="' + polyPathPts(baseC, 0.2) + '" fill="#000" fill-opacity="0" pointer-events="all"/>');
        zAnchor = za;
      } else if (m.type === 'berm') {
        var bl = g.len, bw = g.wid;
        /* crest highlight follows terrain */
        var crest = localRingPts(m, bl * 0.44, bw * 0.42, 0, 20, true);
        s.push('<polygon points="' + sbPts(crest) + '" fill="none" stroke="#bbf7d0" stroke-width="1.2" stroke-dasharray="6 5" opacity=".45"/>');
        if (sel) s.push('<polygon points="' + sbPts(localRingPts(m, bl * 0.56, bw * 1.3, 0.6, 40)) + '" fill="none" stroke="#f8fafc" stroke-width="1.9" stroke-dasharray="9 6" opacity=".95"/><polygon points="' + sbPts(localRingPts(m, bl * 0.56, bw * 1.3, 0.6, 40)) + '" fill="none" stroke="#34d399" stroke-width="4.2" stroke-opacity=".3"/>');
        s.push('<polygon points="' + sbPts(localRingPts(m, bl * 0.56, bw * 1.35, 0.2, 24)) + '" fill="#000" fill-opacity="0" pointer-events="all"/>');
        zAnchor = zAt(m.x, m.y) + 0.4;
      } else {
        /* swale */
        var sll = g.len, slw = g.wid;
        var up = [], dn = [];
        for (var si = 0; si <= 10; si++) {
          var lxp = -sll / 2 + sll * si / 10;
          var qu = sbWorldXY(m, lxp, -slw * 0.38), qd = sbWorldXY(m, lxp, slw * 0.38);
          up.push(sbProj(c, qu.x, qu.y, zAt(qu.x, qu.y) + 0.07));
          dn.push(sbProj(c, qd.x, qd.y, zAt(qd.x, qd.y) + 0.07));
        }
        s.push('<polygon points="' + sbPts(up.concat(dn.slice().reverse())) + '" fill="#0e7490" fill-opacity=".9" stroke="#67e8f9" stroke-width="1" stroke-dasharray="6 3"/>');
        var wave = '';
        for (var wi = 0; wi <= 12; wi++) {
          var lxw = -sll * 0.45 + sll * 0.9 * wi / 12, qw = sbWorldXY(m, lxw, Math.sin(wi * 1.5) * slw * 0.16);
          var wp = sbProj(c, qw.x, qw.y, zAt(qw.x, qw.y) + 0.09);
          wave += (wi === 0 ? 'M' : 'L') + sbTxt1(wp[0]) + ' ' + sbTxt1(wp[1]);
        }
        s.push('<path d="' + wave + '" fill="none" stroke="#e0f2fe" stroke-width="1.3" opacity=".7" stroke-linecap="round"/>');
        if (sel) s.push('<polygon points="' + sbPts(localRingPts(m, sll * 0.56, slw * 1.35, 0.4, 40)) + '" fill="none" stroke="#f8fafc" stroke-width="1.9" stroke-dasharray="9 6" opacity=".95"/><polygon points="' + sbPts(localRingPts(m, sll * 0.56, slw * 1.35, 0.4, 40)) + '" fill="none" stroke="#34d399" stroke-width="4.2" stroke-opacity=".3"/>');
        s.push('<polygon points="' + sbPts(localRingPts(m, sll * 0.56, slw * 1.4, 0.15, 20)) + '" fill="#000" fill-opacity="0" pointer-events="all"/>');
        zAnchor = zAt(m.x, m.y) + 0.2;
      }
      var anc = sbProj(c, m.x, m.y, zAnchor);
      objs.push({ d: anc[2], s: '<g class="sb-mod" ' + cid + ' style="cursor:grab">' + s.join('') + '</g>' });
      labels.push({ m: m, T: T, sel: sel, bad: bad, anchor: anc });
    });

    /* ── procedural trees on high green ground + berm ── */
    var trees = [];
    function addTree(x, y, h) {
      if (x < 1 || y < 1 || x > W - 1 || y > H - 1) return;
      var z = zAt(x, y);
      var base = sbProj(c, x, y, z), top = sbProj(c, x, y, z + h);
      var rpx = Math.max(3.5, (0.9 + h * 0.26) * c.S);
      var td = base[2];
      var g = '<g pointer-events="none">';
      g += '<ellipse cx="' + sbTxt1(base[0] + rpx * 0.35) + '" cy="' + sbTxt1(base[1] + rpx * 0.18) + '" rx="' + sbTxt1(rpx * 0.95) + '" ry="' + sbTxt1(rpx * 0.4) + '" fill="#020a12" opacity=".38"/>';
      g += '<line x1="' + sbTxt1(base[0]) + '" y1="' + sbTxt1(base[1]) + '" x2="' + sbTxt1((base[0] + top[0]) / 2) + '" y2="' + sbTxt1((base[1] + top[1]) / 2) + '" stroke="#4a2f1d" stroke-width="' + sbTxt1(Math.max(1.6, 0.3 * c.S)) + '" stroke-linecap="round"/>';
      g += '<circle cx="' + sbTxt1(base[0] * 0.45 + top[0] * 0.55) + '" cy="' + sbTxt1(base[1] * 0.45 + top[1] * 0.55) + '" r="' + sbTxt1(rpx) + '" fill="#14532d"/>';
      g += '<circle cx="' + sbTxt1(base[0] * 0.3 + top[0] * 0.7 - rpx * 0.2) + '" cy="' + sbTxt1(base[1] * 0.3 + top[1] * 0.7 - rpx * 0.15) + '" r="' + sbTxt1(rpx * 0.82) + '" fill="#1f7a3d"/>';
      g += '<circle cx="' + sbTxt1(top[0] - rpx * 0.22) + '" cy="' + sbTxt1(top[1] - rpx * 0.05) + '" r="' + sbTxt1(rpx * 0.62) + '" fill="#2f9a4a"/>';
      g += '<circle cx="' + sbTxt1(top[0] - rpx * 0.34) + '" cy="' + sbTxt1(top[1] - rpx * 0.24) + '" r="' + sbTxt1(rpx * 0.28) + '" fill="#86efac" opacity=".38"/>';
      g += '</g>';
      trees.push({ d: td, s: g });
    }
    mods.forEach(function (m) {
      if (m.type !== 'berm') return;
      var g = m.geom;
      for (var ti = 0; ti < 6; ti++) {
        var ox = (ti - 2.5) / 3 * g.len * 0.74, oy = (ti % 2 ? 1 : -1) * g.wid * 0.22;
        var tq = sbWorldXY(m, ox, oy);
        addTree(tq.x, tq.y, 3.4 + (ti % 3) * 0.5);
      }
    });
    var tg = Math.max(W, H) / 9, nTree = 0;
    for (var ty = tg * 0.55; ty < H; ty += tg) for (var tx = tg * 0.55; tx < W; tx += tg) {
      if (nTree >= 10) break;
      var hs = Math.sin(tx * 12.9898 + ty * 78.233) * 43758.5453; hs -= Math.floor(hs);
      if (hs < 0.58) continue;
      var ptx = clamp(tx + (hs - 0.5) * tg * 0.55, 1, W - 1), pty = clamp(ty + ((hs * 7) % 1 - 0.5) * tg * 0.55, 1, H - 1);
      if (sbGridAt(G, ptx, pty) < 1.02) continue;
      var blocked = false;
      for (var mi = 0; mi < mods.length; mi++) {
        var mm = mods[mi];
        if (mm.type === 'berm') continue;
        if (mm.type === 'house' && sbInsideHouse(mm, ptx, pty, W, H, 1.5)) { blocked = true; break; }
        if (mm.type === 'swale' && sbInsideWater(mm, ptx, pty, W, H)) { blocked = true; break; }
        if ((mm.type === 'pond' || mm.type === 'fish' || mm.type === 'wetland') && sbInsideWater(mm, ptx, pty, W, H)) { blocked = true; break; }
      }
      if (blocked) continue;
      addTree(ptx, pty, 3.1 + hs * 1.6);
      nTree++;
    }
    trees.forEach(function (t) { objs.push(t); });
    objs.sort(function (a, b) { return a.d - b.d; });
    o.push('<g class="sb-objs">' + objs.map(function (q) { return q.s; }).join('') + '</g>');

    /* ── floating labels (always on top) ── */
    var lab = [], placed = [{ x: 216, y: 35, w: 400, h: 42 }, { x: 940, y: 58, w: 66, h: 66 }];
    labels.sort(function (a, b) { return a.anchor[2] - b.anchor[2]; });
    labels.forEach(function (L) {
      var m = L.m, T = L.T, ax = L.anchor[0], ay = L.anchor[1];
      var txt = sbLabel(m);
      if (L.bad) txt += ' · น้ำผ่าน!';
      if (L.sel) txt = (sbDragActive ? 'กำลังย้าย: ' : 'เลือกอยู่: ') + txt;
      var bw = Math.max(72, txt.length * 7.3 + 24), bh = 24;
      var sgn = m.x < W / 2 ? -1 : 1;
      var cands = [[sgn * 46, -44], [sgn * 46, -78], [sgn * 46, -12], [-sgn * 66, -46], [-sgn * 66, -80], [0, -100], [sgn * 98, -58], [-sgn * 104, -30]];
      var lx = 0, ly = 0, best = null;
      for (var ci2 = 0; ci2 < cands.length; ci2++) {
        var tx = clamp(ax + cands[ci2][0], bw / 2 + 8, SB_VIEW_W - bw / 2 - 8);
        var ty = clamp(ay + cands[ci2][1], 22, SB_VIEW_H - 78);
        var hitBox = false;
        for (var pi = 0; pi < placed.length; pi++) {
          var pb2 = placed[pi];
          if (Math.abs(tx - pb2.x) < (bw + pb2.w) / 2 + 4 && Math.abs(ty - pb2.y) < (bh + pb2.h) / 2 + 3) { hitBox = true; break; }
        }
        if (!hitBox) { lx = tx; ly = ty; break; }
        if (!best) best = [tx, ty];
      }
      if (!lx && !ly) { lx = best[0]; ly = best[1]; }
      placed.push({ x: lx, y: ly, w: bw, h: bh });
      var stroke = L.sel ? '#5eead4' : (L.bad ? '#fb7185' : T.edge);
      lab.push('<line x1="' + sbTxt1(ax) + '" y1="' + sbTxt1(ay) + '" x2="' + sbTxt1(lx) + '" y2="' + sbTxt1(ly + bh / 2 - 2) + '" stroke="' + stroke + '" stroke-width="1" stroke-opacity=".6"/>');
      lab.push('<circle cx="' + sbTxt1(ax) + '" cy="' + sbTxt1(ay) + '" r="2.6" fill="' + stroke + '"/>');
      lab.push('<rect x="' + sbTxt1(lx - bw / 2) + '" y="' + sbTxt1(ly - bh / 2) + '" width="' + sbTxt1(bw) + '" height="' + bh + '" rx="12" fill="#07141f" fill-opacity=".93" stroke="' + stroke + '" stroke-width="' + (L.sel ? 1.8 : 1.1) + '"/>');
      lab.push('<text x="' + sbTxt1(lx) + '" y="' + sbTxt1(ly + 4.2) + '" text-anchor="middle" font-family="' + fontT + '" font-size="12.4" font-weight="700" fill="' + (L.sel ? '#ccfbf1' : '#f1f5f9') + '">' + txt + '</text>');
    });
    o.push('<g class="sb-labels" pointer-events="none">' + lab.join('') + '</g>');

    /* ── compass (rotates with yaw) ── */
    var cp0 = sbProj(c, W / 2, H / 2, 0), cpn = sbProj(c, W / 2, H / 2 - 1, 0);
    var ndx = cpn[0] - cp0[0], ndy = cpn[1] - cp0[1], nL = Math.hypot(ndx, ndy) || 1;
    ndx /= nL; ndy /= nL;
    var ccx = 940, ccy = 58, cr = 24;
    o.push('<g class="sb-compass" pointer-events="none">');
    o.push('<circle cx="' + ccx + '" cy="' + ccy + '" r="' + cr + '" fill="#081a26" fill-opacity=".88" stroke="#3f7f96" stroke-width="1.4"/>');
    o.push('<line x1="' + sbTxt1(ccx - ndx * 15) + '" y1="' + sbTxt1(ccy - ndy * 15) + '" x2="' + sbTxt1(ccx + ndx * 15) + '" y2="' + sbTxt1(ccy + ndy * 15) + '" stroke="#1e4a5e" stroke-width="1.2"/>');
    o.push('<polygon points="' + sbTxt1(ccx + ndx * 18) + ',' + sbTxt1(ccy + ndy * 18) + ' ' + sbTxt1(ccx - ndx * 2 - ndy * 6) + ',' + sbTxt1(ccy - ndy * 2 + ndx * 6) + ' ' + sbTxt1(ccx + ndx * 3) + ',' + sbTxt1(ccy + ndy * 3) + '" fill="#5eead4"/>');
    o.push('<polygon points="' + sbTxt1(ccx - ndx * 16) + ',' + sbTxt1(ccy - ndy * 16) + ' ' + sbTxt1(ccx - ndx * 2 + ndy * 6) + ',' + sbTxt1(ccy - ndy * 2 - ndx * 6) + ' ' + sbTxt1(ccx + ndx * 3) + ',' + sbTxt1(ccy + ndy * 3) + '" fill="#1e4a5e"/>');
    o.push('<text x="' + sbTxt1(ccx + ndx * (cr + 12)) + '" y="' + sbTxt1(ccy + ndy * (cr + 12) + 4) + '" text-anchor="middle" font-family="' + fontM + '" font-size="12" font-weight="700" fill="#d6ecf7">N</text>');
    o.push('</g>');

    /* ── info line, scale bar, elevation legend ── */
    o.push('<g class="sb-hud" pointer-events="none">');
    o.push('<rect x="16" y="14" width="400" height="42" rx="10" fill="#06121c" fill-opacity=".62" stroke="#1d3b4d" stroke-width="1"/>');
    o.push('<text x="26" y="31" font-family="' + fontT + '" font-size="12.5" font-weight="700" fill="#b9e6f2">3D · มุมมอง ' + Math.round(((v.yaw % 360) + 360) % 360) + '° · เงย ' + Math.round(v.pitch) + '° · ซูม ' + Math.round(v.zoom * 100) + '%</text>');
    o.push('<text x="26" y="47" font-family="' + fontT + '" font-size="10" fill="#6f93a8">ลากพื้นหลังหมุน/เอียง · ลูกกลิ้ง/ปุ่มซูมเข้า-ออก · Shift+ลาก หรือสองนิ้วเพื่อเลื่อนภาพ</text>');
    var sc0 = sbProj(c, W / 2, H / 2, 0), sc1 = sbProj(c, W / 2 + 10, H / 2, 0);
    var scL = Math.max(24, Math.hypot(sc1[0] - sc0[0], sc1[1] - sc0[1]));
    o.push('<line x1="28" y1="594" x2="' + sbTxt1(28 + scL) + '" y2="594" stroke="#9fd6e8" stroke-width="1.6"/>');
    o.push('<line x1="28" y1="588" x2="28" y2="600" stroke="#9fd6e8" stroke-width="1.6"/><line x1="' + sbTxt1(28 + scL) + '" y1="588" x2="' + sbTxt1(28 + scL) + '" y2="600" stroke="#9fd6e8" stroke-width="1.6"/>');
    o.push('<text x="' + sbTxt1(28 + scL + 8) + '" y="598" font-family="' + fontM + '" font-size="11" fill="#9fb9c9">10 ม.</text>');
    var leg = [['#86efac', 'ถม +2.5m'], ['#f8fafc', 'เดิม 0m'], ['#7dd3fc', 'ขุด −2.5m']];
    var lxLeg = 706;
    leg.forEach(function (it) {
      o.push('<circle cx="' + (lxLeg + 5) + '" cy="594" r="4.2" fill="' + it[0] + '"/>');
      o.push('<text x="' + (lxLeg + 14) + '" y="598" font-family="' + fontT + '" font-size="10.5" font-weight="600" fill="#9fb9c9">' + it[1] + '</text>');
      lxLeg += it[1].length > 8 ? 96 : 86;
    });
    o.push('</g>');

    o.push('</svg>');
    return o.join('');
  }

  /* ═══════════════ 9. วาดผลลัพธ์โหมดอัตโนมัติลง DOM ═══════════════ */
  function el(id) { return document.getElementById(id); }

  function zoneNote(z, plan) {
    switch (z.id) {
      case 'se': return 'ขุดลึก ' + nf(plan.pond.depth, 1) + ' ม. ผิวน้ำ ' + nf(plan.pond.area, 0) + ' ตร.ม. คันดินรอบ ทางล้นฉุกเฉินกว้าง ~' + nf(plan.boq.spillWidth, 1) + ' ม. + หญ้าแฝกกันเซาะ';
      case 'sw': return 'บ้าน ' + nf(plan.house.footprint, 0) + ' ตร.ม. + โซลาร์ ' + nf(plan.house.solarKW, 1) + ' kW (' + plan.house.panels + ' แผง) + บ่อปลานิล ' + nf(plan.fish.area, 1) + ' ตร.ม. + ถัง ' + nf(plan.house.tankL, 0) + ' ลิตร + ชุดกรอง';
      case 'w': return 'ข้าว/ผักหมุนเวียนตามฤดู รางน้ำเข้า-ออกคนละทาง พื้นที่ ' + nf(z.area, 0) + ' ตร.ม.';
      case 'e': return 'บ่อดักไขมัน → บ่อรากพืชบำบัดน้ำเทา ~' + nf(plan.waste.reedArea, 1) + ' ตร.ม. + ลานปุ๋ยหมัก + บ่อเกรอะ (ห่างขอบหนอง ~' + nf(plan.waste.septicDist, 1) + ' ม.)';
      case 'ne': return 'ป่าซับน้ำ + หลุมขนมครก ~' + nf(plan.boq.catchPits, 0) + ' หลุม + หญ้าแฝกชะลอน้ำก่อนถึงหนอง';
      case 'n': return 'ไผ่และไม้ผลสูง 3 ชั้น กันลม กันสายตา (~' + nf(plan.boq.bamboo, 0) + ' กอ)';
      case 'nw': return 'ป่าพักฟื้น/ป่าชุ่มน้ำสำรอง เก็บความชื้นให้แปลง (~' + nf(plan.boq.fruitTrees, 0) + ' ต้น)';
      case 'c': return 'ลานส่วนตัวในวงพืชบังตา สะพานเยื้องฟันปลาเข้าโซนใน';
      case 's': return 'ประตูทางเข้าหักมุม + ลานจอด + กำแพงพืชบังสายตา';
    }
    return '';
  }

  function renderSummary(plan) {
    var cards = [
      { lab: 'พื้นที่รวม', val: nf(plan.areaRai, 2) + ' <small>ไร่</small>', sub2: nf(plan.area, 0) + ' ตร.ม. · กรอบกว้าง×ยาว ' + nf(plan.bbox.w, 1) + '×' + nf(plan.bbox.h, 1) + ' ม.' },
      { lab: 'หนองน้ำหลัก (จุดต่ำสุด)', val: nf(plan.pond.area, 0) + ' <small>ตร.ม.</small>', sub2: 'ลึก ' + nf(plan.pond.depth, 1) + ' ม. · จุ ' + nf(plan.pond.volume, 0) + ' ลบ.ม. · ' + nf(plan.pond.area / plan.area * 100, 1) + '% ของที่ดิน' },
      { lab: 'บ้าน + โซลาร์', val: nf(plan.house.footprint, 0) + ' <small>ตร.ม.</small>', sub2: 'โซลาร์ ' + nf(plan.house.solarKW, 1) + ' kW (' + plan.house.panels + ' แผง) · ถังเก็บน้ำ ' + nf(plan.house.tankL, 0) + ' ลิตร' },
      { lab: 'บ่อปลานิล (แยกจากหนอง)', val: nf(plan.fish.area, 1) + ' <small>ตร.ม.</small>', sub2: 'ลึก 1.3 ม. · จุ ' + nf(plan.fish.volume, 1) + ' ลบ.ม. · ต่างหากจากหนองหลัก' }
    ];
    el('summaryCards').innerHTML = cards.map(function (c) {
      return '<div class="scard"><p class="lab">' + c.lab + '</p><p class="val">' + c.val + '</p><p class="sub2">' + c.sub2 + '</p></div>';
    }).join('');
  }

  function renderZones(plan) {
    el('zoneRows').innerHTML = plan.zones.map(function (z, i) {
      return '<tr><td><span class="gatetag">' + (i + 1) + ' · ' + z.gate + '</span></td>' +
        '<td><span class="zone-name">' + z.name + '</span><span class="zone-note">' + zoneNote(z, plan) + '</span></td>' +
        '<td>' + (DIR_TH[z.dir] || 'กลาง') + ' <span class="gatetag">' + (z.dir === 'C' ? 'C' : z.dir) + '</span></td>' +
        '<td class="num">' + nf(z.area, 0) + '</td>' +
        '<td class="num">' + nf(z.area / plan.area * 100, 1) + '%</td></tr>';
    }).join('');
  }

  function renderSystems(plan) {
    var b = plan.byId, p = plan.pond, h = plan.house, f = plan.fish, w = plan.waste, q = plan.boq, wt = plan.water;
    var cards = [
      ['หนองน้ำหลัก + ระบบสูบน้ำโซลาร์',
        '<b>' + nf(p.area, 0) + ' ตร.ม.</b> ลึก ' + nf(p.depth, 1) + ' ม. จุ <b>' + nf(p.volume, 0) + ' ลบ.ม.</b> อยู่โซน' + DIR_TH[b.se.dir] + ' (จุดต่ำสุดของค่ายกล) · ทางล้นฉุกเฉินกว้าง ~' + nf(q.spillWidth, 1) + ' ม. + หญ้าแฝกโดยรอบ ~' + nf(q.vetiver, 0) + ' กล้า · ทุ่นลอยดูดน้ำ → ปั๊มโซลาร์ 1 ชุด → ถังพัก ' + nf(h.tankL, 0) + ' ลิตร → กรองหยาบ → คาร์บอน/RO หรือ UF+UV'],
      ['บ้านพัก โซลาร์ และน้ำอุปโภค',
        'บ้าน <b>' + nf(h.footprint, 0) + ' ตร.ม.</b> สำหรับ ' + plan.people + ' คน · หลังคาโซลาร์ <b>' + nf(h.solarKW, 1) + ' kW</b> ~' + h.panels + ' แผง หน้าบ้านโล่งรับแดด · หลังคาดักฝนได้ ~<b>' + nf(wt.roofYear, 0) + ' ลบ.ม./ปี</b> ลงถัง ' + nf(h.tankL, 0) + ' ลิตร (ล้นเข้าหนอง ~' + nf(wt.tankSpillYear, 0) + ' ลบ.ม./ปี) · ใช้น้ำรวม ~' + nf(wt.useYear, 0) + ' ลบ.ม./ปี'],
      ['บ่อปลานิลแยกจากหนองหลัก',
        'พื้นที่ <b>' + nf(f.area, 1) + ' ตร.ม.</b> (ราว 4×4 ม. หรือย่อตามพื้นที่) ลึก 1.3 ม. จุ ' + nf(f.volume, 1) + ' ลบ.ม. · คันดินรอบ + หลักไม้ไผ่ · ปลูกแหนเป็ด/แทนแดง 25–30% ของผิวน้ำ · เติมน้ำจากหนองผ่านท่อเล็ก ห้ามให้น้ำจากบ่อไหลกลับหนอง'],
      ['แปลงปลูกและรางน้ำตามฤดูกาล',
        'แปลงหลักโซน' + DIR_TH[b.w.dir] + ' <b>' + nf(b.w.area, 0) + ' ตร.ม.</b> + สวนครัวกลางแปลง · รางน้ำ/คูรวม ~' + nf(q.channelLen, 0) + ' ม. + สะพานฟันปลา 2 จุด · หลุมขนมครก ~' + nf(q.catchPits, 0) + ' หลุม + หญ้าแฝก · บ่อรากพืชบำบัดน้ำเทา ~' + nf(w.reedArea, 1) + ' ตร.ม. + ลานปุ๋ยหมัก'],
      ['ป่าซับน้ำ แนวกันลม และปุ๋ย',
        'โซนรับน้ำ ' + DIR_TH[b.ne.dir] + ' ' + nf(b.ne.area, 0) + ' ตร.ม. + ป่าพักฟื้น ' + DIR_TH[b.nw.dir] + ' ' + nf(b.nw.area, 0) + ' ตร.ม. · ไม้ผล/ไม้ยืนต้น ~' + nf(q.fruitTrees, 0) + ' ต้น · แนวกันลม ' + DIR_TH[b.n.dir] + ' ~' + nf(q.bamboo, 0) + ' กอ (ไผ่ + ไม้ผลสูง 3 ชั้น) กันแดดให้บ้านและลดลมร้อน'],
      ['ประมาณการดินและอุปกรณ์ (คร่าว)',
        'ดินขุดหนองหลัก ~<b>' + nf(q.pondExc, 0) + ' ลบ.ม.</b> + บ่อปลา ~' + nf(q.fishExc, 0) + ' ลบ.ม. = <b>' + nf(q.totalExc, 0) + ' ลบ.ม.</b> (~' + nf(q.trucks, 0) + ' คันรถ 10 ล้อ) · หญ้าแฝก ~' + nf(q.vetiver, 0) + ' กล้า · ไผ่/ไม้ผล ~' + nf(q.bamboo + q.fruitTrees, 0) + ' ต้น · ท่อ/รางน้ำ ~' + nf(q.pipes, 0) + ' ม. · ปั๊มโซลาร์ 1 ชุด + ทุ่นลอย 1 + ชุดกรอง 1 + ถัง ' + nf(h.tankL, 0) + ' ลิตร · ต้องวัดระดับจริงและเผื่อดินทรุดก่อนขุด']
    ];
    el('systemList').innerHTML = cards.map(function (c) {
      return '<div class="syscard"><h4>' + c[0] + '</h4><p>' + c[1] + '</p></div>';
    }).join('');
  }

  function renderWater(plan) {
    var w = plan.water;
    el('waterRows').innerHTML = w.months.map(function (m) {
      var cls = m.status === 'ปกติ' ? 'okline' : 'watch';
      return '<tr><td>' + m.name + '<span class="zone-note">ฝน ' + nf(m.rain, 0) + ' มม.</span></td>' +
        '<td class="num">' + nf(m.inflow, 1) + '</td>' +
        '<td class="num">' + nf(m.outflow, 1) + '</td>' +
        '<td class="num">' + nf(m.storage, 0) + '<span class="zone-note">' + nf(m.pct * 100, 0) + '% ของหนอง</span></td>' +
        '<td><span class="' + cls + '">' + m.status + '</span>' +
        (m.spill > 0.5 ? '<span class="zone-note">ล้น ' + nf(m.spill, 1) + ' ลบ.ม.</span>' : '') +
        (m.short > 0.5 ? '<span class="zone-note">ขาด ' + nf(m.short, 1) + ' ลบ.ม.</span>' : '') + '</td></tr>';
    }).join('');
    el('waterChart').innerHTML = buildWaterChart(plan);
    if (el('waterStats')) {
      var st = [
        ['น้ำเข้า/ปี (หนอง+หลังคา)', nf(w.months.reduce(function (a, m) { return a + m.inflow; }, 0), 0) + ' <small>ลบ.ม.</small>'],
        ['ใช้น้ำ/ปี (อุปโภค)', nf(w.useYear, 0) + ' <small>ลบ.ม.</small>'],
        ['น้ำขาดรวม/ปี', nf(w.shortYear, 0) + ' <small>ลบ.ม.</small>', w.cntShort ? 'warn' : ''],
        ['น้ำล้นรวม/ปี', nf(w.overflowYear, 0) + ' <small>ลบ.ม.</small>', w.cntSpill ? 'info' : '']
      ];
      el('waterStats').innerHTML = st.map(function (c) {
        return '<div class="wstat ' + (c[2] || '') + '"><span>' + c[0] + '</span><b>' + c[1] + '</b></div>';
      }).join('');
    }
  }

  function renderWarnings(plan) {
    el('warnList').innerHTML = plan.warnings.map(function (t) { return '<li>' + t + '</li>'; }).join('');
  }

  function renderChecklist(plan) {
    var b = plan.byId, p = plan.pond, h = plan.house, f = plan.fish, w = plan.waste, q = plan.boq;
    var items = [
      '<b>สำรวจก่อนขุด:</b> ตรวจแนวเขตโฉนด/พิกัด GPS และวัดระดับดินด้วยเครื่องระดับ — ยืนยันว่าจุดต่ำสุดอยู่โซน' + DIR_TH[b.se.dir] + ' และขออนุญาตตามกฎหมายท้องถิ่น (ไม่ขุดล้ำเขตทางน้ำสาธารณะ)',
      '<b>ขุดหนองหลัก:</b> ' + nf(p.area, 0) + ' ตร.ม. ลึก ' + nf(p.depth, 1) + ' ม. ดินขุด ~' + nf(q.pondExc, 0) + ' ลบ.ม. ทำคันดินรอบ ทางล้นฉุกเฉินกว้าง ~' + nf(q.spillWidth, 1) + ' ม. เยื้องออกนอกแปลง',
      '<b>กันเซาะและซึม:</b> ปลูกหญ้าแฝกโดยรอบหนอง ~' + nf(q.vetiver, 0) + ' กล้า' + (plan.soilKey === 'sandy' ? ' และปูแผ่นรองก้นบ่อ/บดอัดดินเหนียวหนา 30 ซม. ขึ้นไป' : ' และบดอัดก้นบ่อก่อนเก็บน้ำ'),
      '<b>รางน้ำและคูชะลอ:</b> ขุดราง/คูรวม ~' + nf(q.channelLen, 0) + ' ม. หลุมขนมครกโซน' + DIR_TH[b.ne.dir] + ' ~' + nf(q.catchPits, 0) + ' หลุม + สะพานฟันปลา 2 จุด + บ่อรากพืชบำบัดน้ำเทา ~' + nf(w.reedArea, 1) + ' ตร.ม.',
      '<b>บ้านและน้ำใช้:</b> ก่อบ้าน ' + nf(h.footprint, 0) + ' ตร.ม. หลังคาโซลาร์ ' + nf(h.solarKW, 1) + ' kW (~' + h.panels + ' แผง) + ถังพักน้ำ ' + nf(h.tankL, 0) + ' ลิตร + ชุดกรอง (ถังหยาบ → คาร์บอน/RO หรือ UF+UV) + ปั๊มโซลาร์พร้อมทุ่นลอยดูดน้ำ',
      '<b>บ่อปลานิลแยก:</b> ' + nf(f.area, 1) + ' ตร.ม. ลึก 1.3 ม. คันดินรอบ + หลักไม้ไผ่ ใส่แหนเป็ด/แทนแดง 25–30% ของผิวน้ำ และเติมน้ำจากหนองผ่านท่อเล็ก',
      '<b>สุขาภิบาล:</b> บ่อเกรอะ' + (w.septicDist < 30 ? 'ต้องย้ายให้ห่างขอบหนอง 30 ม. ขึ้นไป (ตอนนี้ ~' + nf(w.septicDist, 1) + ' ม.)' : 'ห่างขอบหนอง ~' + nf(w.septicDist, 1) + ' ม.') + ' + บ่อดักไขมันก่อนบ่อรากพืช + ลานปุ๋ยหมักโซน' + DIR_TH[b.e.dir],
      '<b>ปลูกแนวป้องกัน:</b> แนวกันลมโซน' + DIR_TH[b.n.dir] + ' ~' + nf(q.bamboo, 0) + ' กอ · ป่าซับน้ำ/ไม้ผลโซน' + DIR_TH[b.ne.dir] + ' และ ' + DIR_TH[b.nw.dir] + ' ~' + nf(q.fruitTrees, 0) + ' ต้น · กำแพงพืชบังตารอบลานกลาง',
      '<b>รอบดูแล:</b> เดือนละครั้ง — ล้างตะแกรง/ใบพัด ดูระดับน้ำและออกซิเจนบ่อปลา; ปีละครั้ง — ลอกตะกอนหนอง/บ่อปลา และตัดหญ้าแฝก'
    ];
    el('checkList').innerHTML = items.map(function (t) { return '<li>' + t + '</li>'; }).join('');
  }

  function renderAll(plan) {
    el('planWrap').innerHTML = buildPlanSvg(plan);
    el('layoutTag').textContent = 'แบบแปลนแนวคิด · หมุน ' + plan.rot + '°' + (plan.mirror ? ' + พลิกซ้าย-ขวา' : '');
    el('planCaption').textContent = 'จุดต่ำสุด/หนองหลัก: ' + DIR_TH[plan.byId.se.dir] + ' · ทางเข้า: ' + DIR_TH[plan.byId.s.dir] + ' · บ้าน: ' + DIR_TH[plan.byId.sw.dir] + ' · ป่าซับน้ำ: ' + DIR_TH[plan.byId.ne.dir] + ' · ' + plan.regionName + ' · ' + plan.soilName + ' · ' + plan.people + ' คน' + (plan.roadNone ? ' · (ไม่ได้ระบุด้านถนน)' : '');
    renderSummary(plan); renderZones(plan); renderSystems(plan); renderWater(plan); renderBoq(plan); renderWarnings(plan); renderChecklist(plan);
    if (el('waterFlowBadge')) el('waterFlowBadge').textContent = plan.water.cntShort ? 'มีเดือนขาดน้ำ ' + plan.water.cntShort + ' เดือน' : 'ไม่ขาดน้ำรายเดือน (ตามค่าประมาณ)';
  }

  /* ═══════════════ 10. ฟอร์มโหมดอัตโนมัติ + การวาดขอบเขตบนรูป ═══════════════ */
  var state = {
    tab: 'size', image: null, points: [], drag: -1, edgeIdx: 0, trace: null, last: null, rainCsv: null,
    sb: { w: 50, h: 64, modules: [], nextId: 1, selected: null, initialized: false, seededFromAuto: false, toggles: { gravity: true, balance: true }, pending: null, last: null, terrain: null, history: [], future: [], view: { yaw: -32, pitch: 52, zoom: 1, panX: 0, panY: 0 } }
  };
  var suppressClick = false;

  function setTab(name) {
    state.tab = name === 'image' ? 'image' : 'size';
    var onSize = state.tab === 'size';
    el('tabSize').setAttribute('aria-selected', onSize ? 'true' : 'false');
    el('tabImage').setAttribute('aria-selected', onSize ? 'false' : 'true');
    el('panelSize').hidden = !onSize;
    el('panelImage').hidden = onSize;
  }

  function updateSizeHint() {
    var w = +el('landW').value, l = +el('landL').value;
    el('areaHint').textContent = (w > 0 && l > 0) ? nf(w * l, 0) + ' ตร.ม. · ' + nf(w * l / RAI, 2) + ' ไร่' : '—';
    if (el('landWRange')) el('landWRange').value = clamp(w || 8, 8, 160);
    if (el('landLRange')) el('landLRange').value = clamp(l || 8, 8, 200);
    if (el('landWVal')) el('landWVal').textContent = w > 0 ? nf(w, w % 1 ? 1 : 0) + ' ม.' : '—';
    if (el('landLVal')) el('landLVal').textContent = l > 0 ? nf(l, l % 1 ? 1 : 0) + ' ม.' : '—';
  }

  function syncChips() {
    var w = String(+el('landW').value), l = String(+el('landL').value);
    Array.prototype.forEach.call(document.querySelectorAll('#presetChips .chipbtn'), function (b) {
      if (b.getAttribute('data-w') === w && b.getAttribute('data-l') === l) b.classList.add('on');
      else b.classList.remove('on');
    });
  }

  function defaultTracePoints(w, h) {
    var mx = w * 0.12, my = h * 0.12;
    return [{ x: mx, y: my }, { x: w - mx, y: my }, { x: w - mx, y: h - my }, { x: mx, y: h - my }];
  }

  function rebuildEdgeSel() {
    var sel = el('edgeSel'), n = state.points.length;
    if (!state.image || n < 2) {
      sel.disabled = true; sel.innerHTML = '<option value="0">ด้าน 1</option>'; state.edgeIdx = 0; return;
    }
    if (state.edgeIdx >= n) state.edgeIdx = 0;
    var h = '';
    for (var i = 0; i < n; i++) h += '<option value="' + i + '">ด้าน ' + (i + 1) + ' (จุด ' + (i + 1) + '→' + ((i + 1) % n + 1) + ')</option>';
    sel.innerHTML = h; sel.disabled = false; sel.value = String(state.edgeIdx);
  }

  function computeTrace() {
    var areaEl = el('imgArea');
    if (!state.image || state.points.length < 3) { state.trace = null; areaEl.textContent = 'พื้นที่ —'; return null; }
    var len = +el('edgeLen').value;
    state.trace = len > 0 ? traceWorld(state.points, state.edgeIdx, len, el('northSel').value, state.image.vbW, state.image.vbH) : null;
    if (state.trace && state.trace.area > 0) areaEl.textContent = 'พื้นที่ ~' + nf(state.trace.area / RAI, 2) + ' ไร่ · ' + nf(state.trace.area, 0) + ' ตร.ม.';
    else areaEl.textContent = 'พื้นที่ —';
    return state.trace;
  }

  function renderTrace() {
    var svg = el('traceSvg'), im = state.image;
    if (!im) {
      svg.setAttribute('viewBox', '0 0 400 260'); svg.innerHTML = '';
      el('imgMeta').textContent = 'ยังไม่ได้เลือกรูป'; el('imgArea').textContent = 'พื้นที่ —';
      el('edgeLen').disabled = true; el('edgeSel').disabled = true;
      el('traceUndo').disabled = true; el('traceReset').disabled = true; el('traceFull').disabled = true;
      state.trace = null; return;
    }
    svg.setAttribute('viewBox', '0 0 ' + im.vbW + ' ' + im.vbH);
    el('edgeLen').disabled = false;
    var n = state.points.length, r = Math.max(im.vbW, im.vbH) * 0.018;
    var h = '<image href="' + im.dataUrl + '" x="0" y="0" width="' + im.vbW + '" height="' + im.vbH + '" preserveAspectRatio="none" opacity="0.88"/>';
    if (n >= 3) {
      h += '<polygon points="' + state.points.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ') + '" fill="rgba(34,211,238,.16)" stroke="#22d3ee" stroke-width="' + Math.max(1.5, r * 0.16).toFixed(1) + '" stroke-dasharray="8 5"/>';
    } else if (n === 2) {
      h += '<polyline points="' + state.points.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ') + '" fill="none" stroke="#22d3ee" stroke-width="2"/>';
    }
    state.points.forEach(function (p, i) {
      h += '<circle data-idx="' + i + '" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + r.toFixed(1) + '" fill="#22d3ee" stroke="#030712" stroke-width="' + (r * 0.3).toFixed(1) + '" style="cursor:grab"/>';
      h += '<text x="' + p.x.toFixed(1) + '" y="' + (p.y + r * 0.35).toFixed(1) + '" text-anchor="middle" font-size="' + (r * 0.95).toFixed(1) + '" fill="#030712" font-weight="700" style="pointer-events:none">' + (i + 1) + '</text>';
    });
    svg.innerHTML = h;
    el('imgMeta').textContent = im.iw + '×' + im.ih + ' px · ' + n + ' จุด';
    el('traceUndo').disabled = n === 0; el('traceReset').disabled = n === 0; el('traceFull').disabled = false;
    rebuildEdgeSel(); computeTrace();
  }

  function loadImageFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { el('genMsg').textContent = 'ไฟล์ต้องเป็นรูปภาพ (JPG / PNG / WebP)'; return; }
    var fr = new FileReader();
    fr.onload = function () {
      var img = new Image();
      img.onload = function () {
        var iw = img.naturalWidth || 800, ih = img.naturalHeight || 600;
        var sc = Math.min(1, 820 / Math.max(iw, ih));
        var vbW = Math.max(80, Math.round(iw * sc)), vbH = Math.max(80, Math.round(ih * sc));
        state.image = { dataUrl: fr.result, vbW: vbW, vbH: vbH, iw: iw, ih: ih };
        state.points = defaultTracePoints(vbW, vbH); state.edgeIdx = 0; state.trace = null;
        el('traceEmpty').hidden = true;
        if (!(+el('edgeLen').value > 0)) el('edgeLen').value = 40;
        renderTrace();
        el('genMsg').textContent = 'โหลดรูปแล้ว — ลากจุดมุมให้ตรงขอบเขตที่ดิน แล้วระบุด้านที่รู้ความยาวจริง';
      };
      img.onerror = function () { el('genMsg').textContent = 'เปิดรูปนี้ไม่ได้ — ลองไฟล์ JPG / PNG / WebP อีกครั้ง'; };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  }

  function svgPoint(evt) {
    var svg = el('traceSvg');
    var pt = svg.createSVGPoint(); pt.x = evt.clientX; pt.y = evt.clientY;
    var ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    var q = pt.matrixTransform(ctm.inverse());
    return { x: clamp(q.x, 0, state.image.vbW), y: clamp(q.y, 0, state.image.vbH) };
  }

  function generate() {
    var low = el('lowSel').value, road = el('roadSel').value, region = el('regionSel').value, soil = el('soilSel').value, people = +el('peopleIn').value || 4;
    var opt;
    if (state.tab === 'image') {
      if (!state.trace) {
        el('genMsg').textContent = state.points.length < 3 ? 'เลือกรูปและทำเครื่องหมายขอบเขตอย่างน้อย 3 จุดก่อน' : 'กรุณาระบุด้านอ้างอิงและความยาวจริง (เมตร) ก่อนออกแบบ';
        return;
      }
      opt = { mode: 'image', poly: state.trace.poly, edgeLen: +el('edgeLen').value, low: low, road: road, region: region, soil: soil, people: people,
        rain: state.rainCsv || null,
        image: { dataUrl: state.image.dataUrl, matrix: state.trace.matrix, vbW: state.trace.vbW, vbH: state.trace.vbH } };
    } else {
      opt = { mode: 'rect', w: +el('landW').value, l: +el('landL').value, low: low, road: road, region: region, soil: soil, people: people, rain: state.rainCsv || null };
    }
    var plan = computePlan(opt);
    if (plan.error) { el('genMsg').textContent = plan.error; return; }
    state.last = plan;
    renderAll(plan);
    el('genMsg').textContent = plan.mode === 'image'
      ? 'สร้างผังจากรูปที่วาดแล้ว · ' + nf(plan.area, 0) + ' ตร.ม. · ตรวจมาตราส่วนกับโฉนดอีกครั้ง'
      : 'สร้างผังแล้ว · ' + nf(plan.area, 0) + ' ตร.ม. (' + nf(plan.areaRai, 2) + ' ไร่)';
  }

  function downloadText(name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }
  function downloadSvg() {
    if (!state.last) return;
    downloadText('sovereign-land-design.svg', '<?xml version="1.0" encoding="UTF-8"?>\n' + buildPlanSvg(state.last), 'image/svg+xml;charset=utf-8');
  }
  function downloadPlanDxf() {
    if (!state.last) return;
    downloadText('sovereign-land-design.dxf', buildPlanDxf(state.last), 'application/dxf;charset=us-ascii');
  }
  function formatBaht(v) { return Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 0 }); }
  function renderBoq(plan) {
    if (!el('boqRows') || !plan || !plan.cost) return;
    var c = plan.cost;
    el('boqRows').innerHTML = c.items.map(function (it) {
      return '<tr><td>' + it.label + '</td><td class="num">' + nf(it.qty, it.qty % 1 ? 1 : 0) + '</td><td>' + it.unit + '</td>' +
        '<td class="num">' + formatBaht(it.rate) + '</td><td class="num">' + formatBaht(it.amount) + '</td></tr>';
    }).join('');
    if (el('boqSubtotal')) el('boqSubtotal').textContent = formatBaht(c.subtotal) + ' บาท';
    if (el('boqContingency')) el('boqContingency').textContent = formatBaht(c.contingency) + ' บาท';
    if (el('boqTotal')) el('boqTotal').textContent = formatBaht(c.total) + ' บาท';
    if (el('boqNote')) el('boqNote').textContent = c.note + ' · ราคาต่อหน่วยเป็นค่ากลาง (บาท/หน่วย) รวมเผื่อเหลือเผื่อขาด 10%';
  }
  function boqCsv(plan) {
    var c = plan && plan.cost;
    if (!c) return '';
    var header = ['รายการ', 'ปริมาณ', 'หน่วย', 'ราคาต่อหน่วย (บาท)', 'รวม (บาท)'];
    var rows = [header].concat(c.items.map(function (it) { return [it.label, String(it.qty), it.unit, String(it.rate), String(it.amount)]; }));
    rows.push(['รวมค่าวัสดุและค่าแรง', '', '', '', String(c.subtotal)]);
    rows.push(['เผื่อเหลือเผื่อขาด 10%', '', '', '', String(c.contingency)]);
    rows.push(['รวมทั้งสิ้น (บาท)', '', '', '', String(c.total)]);
    return '\uFEFF' + rows.map(function (r) {
      return r.map(function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n') + '\r\n';
  }
  function downloadBoqCsv() {
    if (!state.last) return;
    downloadText('sovereign-land-boq.csv', boqCsv(state.last), 'text/csv;charset=utf-8');
  }
  function importRainFile(file) {
    if (!file) return;
    var fr = new FileReader();
    fr.onload = function () {
      var r = parseRainCsv(String(fr.result));
      if (!r.ok) {
        if (el('rainInfo')) el('rainInfo').textContent = r.error;
        return;
      }
      state.rainCsv = r.mm;
      if (el('rainInfo')) el('rainInfo').textContent = 'ใช้ข้อมูลฝนจากไฟล์: ' + r.mm.join(', ') + ' มม./เดือน (รวม ' + nf(r.total, 0) + ' มม./ปี)';
      if (el('rainResetBtn')) el('rainResetBtn').hidden = false;
      generate();
    };
    fr.onerror = function () { if (el('rainInfo')) el('rainInfo').textContent = 'อ่านไฟล์ฝนไม่สำเร็จ'; };
    fr.readAsText(file);
  }
  function resetRain() {
    state.rainCsv = null;
    if (el('rainResetBtn')) el('rainResetBtn').hidden = true;
    if (el('rainInfo')) el('rainInfo').textContent = 'ใช้ค่าเฉลี่ยฝนรายภาค — นำเข้าไฟล์ 12 ค่า (มม./เดือน) เพื่อใช้ข้อมูลสถานีจริง';
    generate();
  }

  /* ═══════════════ 11. โหมดออกแบบเอง: คลังโมดูล + ผัง 3D + แผงวิศวกรรมเรียลไทม์ ═══════════════ */
  function sbModuleById(id) {
    var ms = state.sb.modules;
    for (var i = 0; i < ms.length; i++) if (ms[i].id === id) return ms[i];
    return null;
  }
  function sbCompute() { state.sb.last = computeSandbox(state.sb); return state.sb.last; }

  function sbTakeSnap() {
    var sb = state.sb;
    return {
      w: sb.w, h: sb.h,
      modules: (sb.modules || []).map(function (m) { return { id: m.id, type: m.type, x: m.x, y: m.y, rot: sbNormRot(m.rot) }; }),
      terrain: sbTerrainClone(sb.terrain)
    };
  }
  function sbCommitSnap(before) {
    var sb = state.sb;
    if (!before) return;
    var after = sbTakeSnap();
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    if (!Array.isArray(sb.history)) sb.history = [];
    if (!Array.isArray(sb.future)) sb.future = [];
    sb.history.push(before);
    if (sb.history.length > 60) sb.history.shift();
    sb.future = [];
  }
  function sbNextIdFrom(mods) {
    var mx = 0;
    (mods || []).forEach(function (m) { var n = parseInt(String(m.id || '').replace(/^m/, ''), 10); if (isFinite(n) && n > mx) mx = n; });
    return mx + 1;
  }
  function sbApplySnap(snap) {
    var sb = state.sb;
    sb.w = snap.w; sb.h = snap.h;
    sb.modules = (snap.modules || []).map(function (m) {
      var rot = sbNormRot(m.rot), p = sbClampPos(m.type, +m.x, +m.y, sb.w, sb.h, rot);
      return { id: m.id, type: m.type, x: p.x, y: p.y, rot: rot };
    });
    sb.nextId = Math.max(sbNextIdFrom(sb.modules), 1);
    sb.selected = null; sb.pending = null;
    sb.terrain = sbTerrainClone(snap.terrain);
    if (sb.terrain) sb.terrain = sbMakeTerrain(sb.terrain.points, sb.w, sb.h, sb.terrain) || sb.terrain;
  }
  function sbResetHistory() { state.sb.history = []; state.sb.future = []; }
  function sbUndo() {
    var sb = state.sb;
    if (!Array.isArray(sb.history) || !sb.history.length) return false;
    if (!Array.isArray(sb.future)) sb.future = [];
    sb.future.push(sbTakeSnap());
    sbApplySnap(sb.history.pop());
    sbSyncSizeInputs(); renderSandbox();
    return true;
  }
  function sbRedo() {
    var sb = state.sb;
    if (!Array.isArray(sb.future) || !sb.future.length) return false;
    if (!Array.isArray(sb.history)) sb.history = [];
    sb.history.push(sbTakeSnap());
    sbApplySnap(sb.future.pop());
    sbSyncSizeInputs(); renderSandbox();
    return true;
  }

  function sbAddModule(type, x, y) {
    if (!SB_TYPES[type]) return null;
    var sb = state.sb, before = sbTakeSnap();
    var p = sbClampPos(type, x, y, sb.w, sb.h, 0);
    var m = { id: 'm' + (sb.nextId++), type: type, x: p.x, y: p.y, rot: 0 };
    sb.modules.push(m); sb.selected = m.id; sb.pending = null;
    sbCommitSnap(before);
    return m;
  }
  function sbRemoveSelected() {
    var sb = state.sb;
    if (!sb.selected) return false;
    var before = sbTakeSnap();
    sb.modules = sb.modules.filter(function (m) { return m.id !== sb.selected; });
    sb.selected = null;
    sbCommitSnap(before);
    return true;
  }
  function sbDuplicateSelected() {
    var sb = state.sb;
    if (!sb.selected) return null;
    var src = sbModuleById(sb.selected);
    if (!src) return null;
    var before = sbTakeSnap(), rot = sbNormRot(src.rot);
    var off = 3;
    var p = sbClampPos(src.type, src.x + off, src.y + off, sb.w, sb.h, rot);
    if (Math.abs(p.x - src.x) < 0.05 && Math.abs(p.y - src.y) < 0.05) p = sbClampPos(src.type, src.x - off, src.y - off, sb.w, sb.h, rot);
    var m = { id: 'm' + (sb.nextId++), type: src.type, x: p.x, y: p.y, rot: rot };
    sb.modules.push(m); sb.selected = m.id; sb.pending = null;
    sbCommitSnap(before);
    return m;
  }
  function sbRotateSelected() {
    var sb = state.sb;
    if (!sb.selected) return { ok: false, reason: 'none' };
    var m = sbModuleById(sb.selected);
    if (!m) return { ok: false, reason: 'none' };
    if (SB_CIRC[m.type]) return { ok: false, reason: 'circle', type: m.type };
    var before = sbTakeSnap();
    var rot = (sbNormRot(m.rot) + 90) % 360;
    var p = sbClampPos(m.type, m.x, m.y, sb.w, sb.h, rot);
    m.rot = rot; m.x = p.x; m.y = p.y;
    sbCommitSnap(before);
    return { ok: true, rot: rot, type: m.type };
  }
  function sbNudgeSelected(dx, dy) {
    var sb = state.sb;
    if (!sb.selected) return false;
    var m = sbModuleById(sb.selected);
    if (!m) return false;
    var before = sbTakeSnap();
    var p = sbClampPos(m.type, m.x + dx, m.y + dy, sb.w, sb.h, m.rot);
    if (Math.abs(p.x - m.x) < 0.01 && Math.abs(p.y - m.y) < 0.01) return false;
    m.x = p.x; m.y = p.y;
    sbCommitSnap(before);
    return true;
  }
  function sbSetSize(w, h) {
    var sb = state.sb, nw = clamp(+w || 50, 8, 500), nh = clamp(+h || 64, 8, 500);
    if (nw === sb.w && nh === sb.h) return;
    var before = sbTakeSnap();
    sb.w = nw; sb.h = nh;
    sb.modules.forEach(function (m) { var p = sbClampPos(m.type, m.x, m.y, sb.w, sb.h, m.rot); m.x = p.x; m.y = p.y; });
    if (sb.terrain && sb.terrain.points) sb.terrain = sbMakeTerrain(sb.terrain.points, sb.w, sb.h, sb.terrain) || sb.terrain;
    sbCommitSnap(before);
  }
  function sbImportTerrain(text) {
    var r = parseTerrainCsv(text);
    if (!r.ok) return r;
    var sb = state.sb, before = sbTakeSnap();
    var t = sbMakeTerrain(r.points, sb.w, sb.h, r);
    if (!t) return { ok: false, error: 'สร้างตารางระดับดินจากจุดสำรวจไม่สำเร็จ' };
    sb.terrain = t;
    sbCommitSnap(before);
    renderSandbox();
    return { ok: true, count: r.count, minZ: r.minZ, maxZ: r.maxZ, skipped: r.skipped, badRows: r.badRows };
  }
  function sbResetTerrain() {
    var sb = state.sb;
    if (!sb.terrain) return false;
    var before = sbTakeSnap();
    sb.terrain = null;
    sbCommitSnap(before);
    renderSandbox();
    return true;
  }
  function terrainSampleCsv(w, h) {
    var W = +w || 50, H = +h || 64, rows = ['x,y,z'];
    for (var j = 0; j < 5; j++) for (var i = 0; i < 5; i++) {
      var x = Math.round(W * i / 4 * 10) / 10, y = Math.round(H * j / 4 * 10) / 10;
      var z = 12.5 - 4.2 * (y / H) - 1.6 * (x / W) + 0.35 * Math.sin(i * 1.1 + j * 1.7);
      rows.push(x + ',' + y + ',' + (Math.round(z * 100) / 100));
    }
    return rows.join('\n') + '\n';
  }
  function sbSyncSizeInputs() {
    if (!el('sbW')) return;
    el('sbW').value = state.sb.w; el('sbL').value = state.sb.h;
    if (el('sbPlotHint')) el('sbPlotHint').textContent = nf(state.sb.w * state.sb.h, 0) + ' ตร.ม. · ' + nf(state.sb.w * state.sb.h / RAI, 2) + ' ไร่';
  }
  function sbSyncToggles() {
    var t = state.sb.toggles;
    if (el('tgGravity')) el('tgGravity').checked = t.gravity;
    if (el('tgBalance')) el('tgBalance').checked = t.balance;
  }
  function sbStartBlank() {
    var sb = state.sb;
    sb.w = 50; sb.h = 64; sb.modules = []; sb.nextId = 1; sb.selected = null; sb.pending = null;
    sb.toggles = { gravity: true, balance: true }; sb.initialized = true; sb.seededFromAuto = false; sb.terrain = null;
    sbResetHistory();
    sbSyncToggles(); sbSyncSizeInputs(); renderSandbox();
  }
  function sbSeedFromPlan(plan) {
    var sb = state.sb;
    sb.nextId = 1; sb.modules = []; sb.selected = null; sb.pending = null; sb.toggles = { gravity: true, balance: true }; sb.terrain = null;
    sbResetHistory();
    if (!plan || plan.error) { sbStartBlank(); return; }
    var bb = plan.bbox;
    sb.w = Math.max(8, Math.round(bb.w * 10) / 10); sb.h = Math.max(8, Math.round(bb.h * 10) / 10);
    function add(type, x, y) {
      var p = sbClampPos(type, x - bb.x, y - bb.y, sb.w, sb.h, 0);
      sb.modules.push({ id: 'm' + (sb.nextId++), type: type, x: p.x, y: p.y, rot: 0 });
    }
    add('house', plan.house.center.x, plan.house.center.y);
    add('berm', plan.byId.n.cx, plan.byId.n.cy);
    add('pond', plan.pond.center.x, plan.pond.center.y);
    add('fish', plan.fish.center.x, plan.fish.center.y);
    add('swale', plan.byId.ne.cx, plan.byId.ne.cy + bb.h * 0.1);
    add('wetland', plan.waste.reedC.x, plan.waste.reedC.y - bb.h * 0.05);
    sb.initialized = true; sb.seededFromAuto = true;
    sbSyncToggles(); sbSyncSizeInputs(); renderSandbox();
  }
  function sbCard(id, cls) {
    var c = el(id);
    if (c) c.className = 'engcard' + (cls ? ' ' + cls : '');
  }
  function renderSandbox() {
    if (!el('sbWrap')) return;
    var sb = state.sb, res = sbCompute();
    el('sbWrap').innerHTML = buildSandboxSvg(sb, res);
    el('sbW').value = sb.w; el('sbL').value = sb.h;
    if (el('sbZoom')) el('sbZoom').value = Math.round(sbViewOf(sb).zoom * 100);
    if (el('sbPlotHint')) el('sbPlotHint').textContent = nf(sb.w * sb.h, 0) + ' ตร.ม. · ' + nf(sb.w * sb.h / RAI, 2) + ' ไร่';
    if (el('sbMetaPlot')) el('sbMetaPlot').textContent = 'แปลง ' + nf(sb.w * sb.h / RAI, 1) + ' ไร่ (' + nf(sb.w * sb.h, 0) + ' ตร.ม.) · กว้าง ' + nf(sb.w, 0) + ' ม. × ยาว ' + nf(sb.h, 0) + ' ม.';
    if (el('sbMetaDir')) {
      var lp = state.last;
      el('sbMetaDir').textContent = lp && lp.byId
        ? 'ด้านติดถนน: ' + (lp.roadNone ? 'ไม่มีถนนติด' : DIR_TH[lp.road]) + ' · จุดต่ำสุด: ' + DIR_TH[lp.byId.se.dir]
        : 'ด้านติดถนน: ทิศเหนือ · จุดต่ำสุด: ทิศใต้';
    }
    Array.prototype.forEach.call(document.querySelectorAll('#sbSizeChips .chipbtn'), function (b) {
      b.classList.toggle('on', +b.getAttribute('data-w') === sb.w && +b.getAttribute('data-l') === sb.h);
    });
    var bal = res.balance;
    el('mCut').textContent = nf(res.cut, 0) + ' ลบ.ม.';
    el('mFill').textContent = nf(res.fill, 0) + ' ลบ.ม.';
    el('mBalance').textContent = !res.toggles.balance ? 'ปิดตรวจ' : bal.status === 'blank' ? '—' : bal.status === 'balanced' ? 'สมดุล' : bal.status === 'fill' ? 'ขาดดินถม' : 'ดินขุดเหลือ';
    el('mBalanceSub').textContent = res.toggles.balance ? bal.note : 'เปิด Cut & Fill Balance เพื่อตรวจดินขุด–ถม';
    sbCard('cardBalance', !res.toggles.balance || bal.status === 'blank' ? 'muted' : bal.status === 'balanced' ? 'good' : bal.status === 'fill' ? 'bad' : 'warn');

    el('mGravity').textContent = res.toggles.gravity ? res.gravity.pct + '%' : 'ปิดตรวจ';
    if (el('mGravityBar')) el('mGravityBar').style.width = (res.toggles.gravity ? clamp(res.gravity.pct, 0, 100) : 0) + '%';
    el('mGravitySub').textContent = res.toggles.gravity
      ? 'น้ำไหลถึงแหล่งกักเอง ' + res.gravity.captured + '/' + res.gravity.seeds + ' เส้นทาง · เข้าหนองหลัก ' + res.gravity.pondPct + '%'
      : 'เปิด Auto-Gravity Flow Check เพื่อดูลูกศรและเส้นทางน้ำ';
    sbCard('cardGravity', !res.toggles.gravity ? 'muted' : res.gravity.pct >= 75 ? 'good' : res.gravity.pct >= 45 ? 'warn' : 'bad');

    el('mScore').textContent = res.score.total + '%';
    el('mScoreSub').textContent = 'น้ำ ' + res.score.water + '/40 · พลังงาน ' + res.score.energy + '/30 · อาหาร ' + res.score.food + '/30';
    sbCard('cardScore', res.score.total >= 75 ? 'good' : res.score.total >= 45 ? 'warn' : res.score.total > 0 ? 'bad' : 'muted');

    el('mMonths').textContent = res.storage > 20 ? res.months.survive + ' เดือน' : '—';
    el('mMonthsSub').textContent = res.storage > 20
      ? 'สำรองน้ำ ' + nf(res.storage, 0) + ' ลบ.ม. · ขาดน้ำ ' + res.months.short + ' เดือน/ปี (ประมาณ)'
      : 'ยังไม่มีแหล่งกักน้ำ';
    sbCard('cardMonths', res.storage > 20 ? (res.months.survive >= 10 ? 'good' : res.months.survive >= 7 ? 'warn' : 'bad') : 'muted');

    el('sbWarnList').innerHTML = res.warnings.length
      ? res.warnings.map(function (t) { return '<li>' + t + '</li>'; }).join('')
      : '<li>ไม่พบจุดเสี่ยงจากเงื่อนไขที่เปิดตรวจ</li>';
    el('sbDelete').disabled = !sb.selected;
    if (el('sbUndo')) el('sbUndo').disabled = !(sb.history && sb.history.length);
    if (el('sbRedo')) el('sbRedo').disabled = !(sb.future && sb.future.length);
    if (el('sbDup')) el('sbDup').disabled = !sb.selected;
    var selM = sb.selected ? sbModuleById(sb.selected) : null;
    if (el('sbRotate')) el('sbRotate').disabled = !selM || !!SB_CIRC[selM.type];
    if (el('sbTerrainReset')) el('sbTerrainReset').hidden = !(res.terrain && res.terrain.active);
    if (el('sbTerrainInfo')) {
      el('sbTerrainInfo').textContent = res.terrain && res.terrain.active
        ? 'ระดับดินจริง: ' + res.terrain.count + ' จุดสำรวจ · z ' + nf(res.terrain.minZ, 2) + ' ถึง ' + nf(res.terrain.maxZ, 2) + ' ม. (อ้างอิงระดับแปลง)'
        : 'ระดับดิน: แปลงจำลอง — นำเข้าไฟล์สำรวจ x,y,z (เมตร) เพื่อใช้ระดับดินจริง';
    }
    if (el('sbZoomTag')) el('sbZoomTag').textContent = res.terrain && res.terrain.active
      ? 'สำรวจ ' + res.terrain.count + ' จุด · ' + nf(res.terrain.minZ, 1) + ' ถึง ' + nf(res.terrain.maxZ, 1) + ' ม.'
      : '−2.5 ถึง +3 ม.';
    Array.prototype.forEach.call(document.querySelectorAll('#modLib .modlib'), function (b) {
      b.classList.toggle('pending', b.getAttribute('data-type') === sb.pending);
    });
    el('sbHint').hidden = sb.modules.length > 0;
    if (!sb._noAuto && (sb.modules.length > 0 || sb.terrain)) sbAutosaveSoon();
    if (el('sbSelInfo')) el('sbSelInfo').textContent = selM
      ? ('เลือก: ' + SB_TYPES[selM.type].label + (!SB_CIRC[selM.type] ? ' · หมุน ' + sbNormRot(selM.rot) + '°' : '') + ' — ลากย้าย · ลูกศรขยับ · R หมุน · Ctrl+D สำเนา · Delete ลบ')
      : 'คลิกโมดูลบนผังเพื่อเลือก (Ctrl+Z ย้อนกลับ · Ctrl+Shift+Z ทำซ้ำ · ลูกศรขยับโมดูลที่เลือก)';
  }

  function sbCanvasClientToWorld(clientX, clientY) {
    var wrap = el('sbWrap'), svg = wrap && wrap.querySelector('svg');
    if (!svg) return null;
    var pt = svg.createSVGPoint(); pt.x = clientX; pt.y = clientY;
    var ctm = svg.getScreenCTM();
    if (!ctm) return null;
    var q = pt.matrixTransform(ctm.inverse());
    var sb = state.sb, cam = sbCam(sbViewOf(sb), sb.w, sb.h);
    var p = sbUnproj(cam, q.x, q.y, 0);
    var G = sb.last && sb.last.grid;
    if (G) {
      for (var i = 0; i < 2; i++) {
        var z = sbGridAt(G, clamp(p.x, 0, sb.w), clamp(p.y, 0, sb.h));
        p = sbUnproj(cam, q.x, q.y, clamp(z, -3, 3));
      }
    }
    return { x: p.x, y: p.y };
  }
  function sbInCanvas(clientX, clientY) {
    var wrap = el('sbWrap');
    if (!wrap) return false;
    var r = wrap.getBoundingClientRect();
    return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
  }
  function sbDropAt(clientX, clientY, type) {
    var q = sbCanvasClientToWorld(clientX, clientY);
    if (!q || !SB_TYPES[type]) return false;
    /* canvas keeps a dark margin around the plot: snap drops onto the nearest plot point */
    sbAddModule(type, clamp(q.x, 0, state.sb.w), clamp(q.y, 0, state.sb.h));
    renderSandbox();
    el('sbMsg').textContent = 'วาง ' + SB_TYPES[type].label + ' แล้ว — ลากย้ายได้เลย';
    return true;
  }
  function downloadSandboxSvg() {
    var res = state.sb.last || sbCompute();
    downloadText('sovereign-land-sandbox.svg', '<?xml version="1.0" encoding="UTF-8"?>\n' + buildSandboxSvg(state.sb, res), 'image/svg+xml;charset=utf-8');
  }
  function downloadSandboxDxf() {
    var res = state.sb.last || sbCompute();
    downloadText('sovereign-land-sandbox.dxf', buildSandboxDxf(state.sb, res), 'application/dxf;charset=us-ascii');
  }
  function importTerrainFile(file) {
    if (!file) return;
    var fr = new FileReader();
    fr.onload = function () {
      var r = sbImportTerrain(String(fr.result));
      if (!r.ok) {
        if (el('sbIoMsg')) el('sbIoMsg').textContent = r.error;
        if (el('sbMsg')) el('sbMsg').textContent = 'นำเข้าระดับดินไม่สำเร็จ — ' + r.error;
        return;
      }
      sbSyncSizeInputs();
      var msg = 'นำเข้าระดับดินแล้ว: ' + r.count + ' จุดสำรวจ · z ' + nf(r.minZ, 2) + ' ถึง ' + nf(r.maxZ, 2) + ' ม.' +
        (r.skipped ? ' · ข้ามหัวตาราง/บรรทัดไม่ใช่ตัวเลข ' + r.skipped : '') + (r.badRows ? ' · นอกช่วง ' + r.badRows + ' บรรทัด' : '');
      if (el('sbIoMsg')) el('sbIoMsg').textContent = msg;
      if (el('sbMsg')) el('sbMsg').textContent = 'อัปเดตระดับดินจากจุดสำรวจจริง — เส้นชั้นความสูงกับทางน้ำไหลคำนวณใหม่ทันที';
    };
    fr.onerror = function () { if (el('sbIoMsg')) el('sbIoMsg').textContent = 'อ่านไฟล์ระดับดินไม่สำเร็จ'; };
    fr.readAsText(file);
  }
  function downloadTerrainSample() {
    downloadText('sovereign-terrain-sample.csv', terrainSampleCsv(state.sb.w, state.sb.h), 'text/csv;charset=utf-8');
  }

  /* ═══════════════ 11c. บันทึก/เปิดไฟล์แบบแปลน + ลิงก์แชร์ (pure + DOM) ═══════════════ */
  var SB_CODE = { house: 'h', berm: 'b', pond: 'p', fish: 'f', swale: 's', wetland: 'w' };
  var SB_TYPE_BY_CODE = { h: 'house', b: 'berm', p: 'pond', f: 'fish', s: 'swale', w: 'wetland' };
  function sbB64Enc(s) {
    var bytes = new TextEncoder().encode(s), bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function sbB64Dec(t) {
    try {
      t = String(t || '').replace(/-/g, '+').replace(/_/g, '/');
      while (t.length % 4) t += '=';
      var bin = atob(t), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder().decode(bytes);
    } catch (e) { return null; }
  }
  function sbOptNum(v, fb) {
    if (v === null || v === undefined || v === '') return fb;
    var n = +v;
    return isFinite(n) ? n : fb;
  }
  function sbPackState(sb) {
    var v = sbViewOf(sb);
    return {
      tool: 'sovereign-land-design', version: 1,
      plot: { width: Math.round(sb.w * 10) / 10, length: Math.round(sb.h * 10) / 10 },
      modules: (sb.modules || []).map(function (m) {
        var o = { type: m.type, x: Math.round(m.x * 100) / 100, y: Math.round(m.y * 100) / 100 };
        var r = sbNormRot(m.rot);
        if (r) o.rot = r;
        return o;
      }),
      terrain: (sb.terrain && Array.isArray(sb.terrain.points) && sb.terrain.points.length >= 4)
        ? { points: sb.terrain.points.map(function (p) { return [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100, Math.round(p[2] * 100) / 100]; }) }
        : null,
      view: { yaw: Math.round(v.yaw * 10) / 10, pitch: Math.round(v.pitch * 10) / 10, zoom: Math.round(v.zoom * 100) / 100, panX: Math.round(v.panX * 10) / 10, panY: Math.round(v.panY * 10) / 10 },
      toggles: { gravity: sb.toggles.gravity !== false, balance: sb.toggles.balance !== false }
    };
  }
  function sbEncodeToken(sb) {
    var p = sbPackState(sb);
    var tok = {
      v: 1, w: p.plot.width, h: p.plot.length,
      m: p.modules.map(function (m) { return [SB_CODE[m.type] || m.type, m.x, m.y, m.rot || 0]; }),
      c: [p.view.yaw, p.view.pitch, p.view.zoom, p.view.panX, p.view.panY],
      t: [p.toggles.gravity ? 1 : 0, p.toggles.balance ? 1 : 0]
    };
    if (p.terrain && p.terrain.points && p.terrain.points.length) tok.g = p.terrain.points;
    return sbB64Enc(JSON.stringify(tok));
  }
  function sbDecodeToken(token) {
    if (!token || typeof token !== 'string' || token.length > 24000) return null;
    var json = sbB64Dec(token);
    if (!json) return null;
    var d;
    try { d = JSON.parse(json); } catch (e) { return null; }
    if (!d || typeof d !== 'object' || !Array.isArray(d.m) || d.v !== 1) return null;
    var mods = [];
    d.m.forEach(function (a) {
      if (!Array.isArray(a)) return;
      mods.push({ type: SB_TYPE_BY_CODE[a[0]] || a[0], x: a[1], y: a[2], rot: sbNormRot(a[3]) });
    });
    return {
      version: 1, width: d.w, length: d.h, modules: mods,
      terrain: Array.isArray(d.g) ? { points: d.g } : null,
      view: Array.isArray(d.c) ? { yaw: d.c[0], pitch: d.c[1], zoom: d.c[2], panX: d.c[3] || 0, panY: d.c[4] || 0 } : null,
      toggles: Array.isArray(d.t) ? { gravity: !!d.t[0], balance: !!d.t[1] } : { gravity: true, balance: true }
    };
  }
  function sbCleanTerrain(raw) {
    var pts = raw && Array.isArray(raw.points) ? raw.points : (Array.isArray(raw) ? raw : null);
    if (!pts) return null;
    var out = [], bad = 0;
    pts.slice(0, 1500).forEach(function (p) {
      if (!Array.isArray(p) || p.length < 3) { bad++; return; }
      var x = +p[0], y = +p[1], z = +p[2];
      if (!isFinite(x) || !isFinite(y) || !isFinite(z) || Math.abs(x) > 10000 || Math.abs(y) > 10000 || z < -500 || z > 3000) { bad++; return; }
      out.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(z * 100) / 100]);
    });
    if (out.length < 4) return null;
    var minZ = Infinity, maxZ = -Infinity;
    out.forEach(function (p) { if (p[2] < minZ) minZ = p[2]; if (p[2] > maxZ) maxZ = p[2]; });
    return { points: out, minZ: minZ, maxZ: maxZ, skipped: bad };
  }
  function sbCleanPlan(data) {
    if (!data || typeof data !== 'object') return { error: 'ข้อมูลแบบแปลนไม่ถูกต้อง' };
    var plot = data.plot && typeof data.plot === 'object' ? data.plot : {};
    var w = clamp(sbOptNum(data.width != null ? data.width : (data.w != null ? data.w : plot.width), 50), 8, 500);
    var h = clamp(sbOptNum(data.length != null ? data.length : (data.h != null ? data.h : plot.length), 64), 8, 500);
    var raw = Array.isArray(data.modules) ? data.modules : null;
    if (!raw) return { error: 'ไม่พบรายการโมดูลในไฟล์แบบแปลน' };
    var mods = [], skipped = 0;
    raw.slice(0, 80).forEach(function (rm) {
      var type = rm && (SB_TYPES[rm.type] ? rm.type : SB_TYPE_BY_CODE[rm.type]);
      if (!type) { skipped++; return; }
      var rot = sbNormRot(rm.rot);
      var p = sbClampPos(type, sbOptNum(rm.x, w / 2), sbOptNum(rm.y, h / 2), w, h, rot);
      mods.push({ id: 'm' + (mods.length + 1), type: type, x: p.x, y: p.y, rot: rot });
    });
    if (raw.length > 80) skipped += raw.length - 80;
    var tg = data.toggles && typeof data.toggles === 'object' ? data.toggles : {};
    var vw = data.view && typeof data.view === 'object' ? data.view : null;
    var ter = sbCleanTerrain(data.terrain);
    if (data.terrain && !ter) skipped++;
    return {
      w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10, modules: mods, skipped: skipped, terrain: ter,
      toggles: { gravity: tg.gravity !== false, balance: tg.balance !== false },
      view: vw ? { yaw: clamp(sbOptNum(vw.yaw, SB_VIEW_DEF.yaw), -360, 360), pitch: sbOptNum(vw.pitch, SB_VIEW_DEF.pitch), zoom: sbOptNum(vw.zoom, SB_VIEW_DEF.zoom), panX: clamp(sbOptNum(vw.panX, 0), -400, 400), panY: clamp(sbOptNum(vw.panY, 0), -300, 300) } : null
    };
  }
  /* ── จำผังล่าสุดในเครื่อง (autosave) — เปิดต่อได้จากหน้า Hub และหน้า "งานของฉัน" ── */
  var SB_AUTOSAVE_KEY = 'sovereign_land_autosave';
  var sbAutoTimer = 0;
  function sbReadAutosave() {
    try {
      var raw = localStorage.getItem(SB_AUTOSAVE_KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || d.tool !== 'sovereign-land-design' || !Array.isArray(d.modules) || !d.plot) return null;
      return d;
    } catch (e) { return null; }
  }
  function sbPersistNow() {
    if (sbAutoTimer) { clearTimeout(sbAutoTimer); sbAutoTimer = 0; }
    var sb = state.sb;
    if (!sb.initialized) return;
    try {
      var data = sbPackState(sb);
      data.savedAt = new Date().toISOString();
      localStorage.setItem(SB_AUTOSAVE_KEY, JSON.stringify(data));
    } catch (e) { /* localStorage เต็มหรือถูกปิด — ใช้เครื่องมือต่อได้ตามปกติ */ }
  }
  function sbAutosaveSoon() {
    if (sbAutoTimer) clearTimeout(sbAutoTimer);
    sbAutoTimer = setTimeout(sbPersistNow, 250);
  }
  function sbRestoreAutosave() {
    var d = sbReadAutosave();
    if (!d) return false;
    var r = sbApplyPlan(d, { noAuto: true });
    return !r.error;
  }
  function sbApplyPlan(data, opts) {
    var p = sbCleanPlan(data);
    if (p.error) return p;
    var sb = state.sb;
    sb._noAuto = !!(opts && opts.noAuto);
    sb.w = p.w; sb.h = p.h; sb.modules = p.modules; sb.nextId = p.modules.length + 1;
    sb.selected = null; sb.pending = null; sb.toggles = p.toggles;
    sb.initialized = true; sb.seededFromAuto = false;
    sb.terrain = p.terrain ? sbMakeTerrain(p.terrain.points, p.w, p.h, p.terrain) : null;
    sbResetHistory();
    if (p.view) sb.view = sbViewOf({ view: p.view });
    sbSyncToggles(); sbSyncSizeInputs(); renderSandbox();
    sb._noAuto = false;
    return p;
  }
  function downloadSandboxJson() {
    if (!state.sb.initialized) sbStartBlank();
    var data = sbPackState(state.sb);
    data.exportedAt = new Date().toISOString();
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = 'sovereign-land-plan.json';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    return data;
  }
  function importSandboxFile(file) {
    if (!file) return;
    var fr = new FileReader();
    fr.onload = function () {
      var data;
      try { data = JSON.parse(String(fr.result)); } catch (e) {
        if (el('sbIoMsg')) el('sbIoMsg').textContent = 'เปิดไฟล์ไม่ได้ — ต้องเป็นไฟล์ JSON ที่บันทึกจากหน้านี้';
        return;
      }
      var p = sbApplyPlan(data);
      if (p.error) { if (el('sbIoMsg')) el('sbIoMsg').textContent = p.error; return; }
      if (el('sbIoMsg')) el('sbIoMsg').textContent = 'เปิดแบบแปลนแล้ว: ' + p.modules.length + ' โมดูล · แปลง ' + nf(p.w, 0) + '×' + nf(p.h, 0) + ' ม.' + (p.skipped ? ' · ข้ามรายการที่ไม่รู้จัก ' + p.skipped : '');
      if (el('sbMsg')) el('sbMsg').textContent = 'โหลดแบบแปลนจากไฟล์แล้ว — แก้ต่อได้เลย';
    };
    fr.onerror = function () { if (el('sbIoMsg')) el('sbIoMsg').textContent = 'อ่านไฟล์ไม่สำเร็จ'; };
    fr.readAsText(file);
  }
  function sbShareUrl() {
    var base = (location.origin && location.origin !== 'null') ? location.origin + location.pathname : location.href.split('#')[0];
    return base + '#sandbox~' + sbEncodeToken(state.sb);
  }
  function sbLegacyCopy(txt) {
    var ta = document.createElement('textarea');
    ta.value = txt; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0';
    document.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
  function copySandboxLink() {
    if (!state.sb.initialized) sbStartBlank();
    var tok = sbEncodeToken(state.sb), url = sbShareUrl(), msg = el('sbIoMsg');
    try { history.replaceState(null, '', '#sandbox~' + tok); } catch (e) { /* file:// or sandboxed */ }
    function report(ok) {
      if (msg) msg.textContent = ok ? 'คัดลอกลิงก์แชร์แล้ว — เปิดลิงก์นี้จะได้ผัง ขนาดแปลง และมุมมอง 3D เดิมครบ' : 'ลิงก์แชร์พร้อมแล้ว (คัดลอกอัตโนมัติไม่ได้): ' + url;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { report(true); }, function () { report(sbLegacyCopy(url)); });
    } else report(sbLegacyCopy(url));
    return url;
  }

  /* ═══════════════ 12. สลับ 3 หน้า (Mode Hub → Auto → Sandbox) ═══════════════ */
  var SCREENS = { mode: 'screenMode', auto: 'screenAuto', sandbox: 'screenSandbox' };
  var currentScreen = 'mode';
  function applyScreen(name) {
    if (!SCREENS[name]) name = 'mode';
    currentScreen = name;
    Object.keys(SCREENS).forEach(function (k) { el(SCREENS[k]).hidden = k !== name; });
    document.body.setAttribute('data-screen', name);
    Array.prototype.forEach.call(document.querySelectorAll('[data-go]'), function (b) {
      if (b.getAttribute('data-go') === name) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    });
    if (name === 'sandbox') {
      if (!state.sb.initialized) sbStartBlank(); else renderSandbox();
    }
  }
  function goScreen(name, opts) {
    opts = opts || {};
    if (!SCREENS[name]) name = 'mode';
    if (name === 'sandbox') {
      if (opts.seed) sbSeedFromPlan(state.last);
      else if (opts.blank || !state.sb.initialized) sbStartBlank();
    }
    applyScreen(name);
    var h = '#' + name;
    try {
      if (opts.replace) history.replaceState(null, '', h);
      else if (location.hash !== h) history.pushState(null, '', h);
    } catch (e) { /* file:// or sandboxed */ }
    if (!opts.noScroll) window.scrollTo(0, 0);
  }
  function applyScreenFromHash() {
    var h = (location.hash || '').replace('#', '');
    if (h === 'mine') {
      if (sbRestoreAutosave()) {
        applyScreen('sandbox');
        if (el('sbMsg')) el('sbMsg').textContent = 'เปิดผังล่าสุดจากเครื่องแล้ว — แก้ต่อได้เลย';
      } else {
        sbStartBlank();
        applyScreen('sandbox');
        if (el('sbIoMsg')) el('sbIoMsg').textContent = 'ยังไม่มีผังที่บันทึกไว้ในเครื่องนี้ — เริ่มผังว่างแทน';
      }
      return;
    }
    var share = /^sandbox~(.+)$/.exec(h);
    if (share) {
      var data = sbDecodeToken(share[1]);
      var r = data ? sbApplyPlan(data, { noAuto: true }) : { error: true };
      if (!r.error) {
        applyScreen('sandbox');
        if (el('sbMsg')) el('sbMsg').textContent = 'เปิดแบบแปลนจากลิงก์แล้ว — ' + r.modules.length + ' โมดูล (แก้ต่อได้เลย)';
        return;
      }
      if (!state.sb.initialized) sbStartBlank();
      applyScreen('sandbox');
      if (el('sbIoMsg')) el('sbIoMsg').textContent = 'ลิงก์แชร์ไม่ถูกต้องหรือเสียหาย — เริ่มผังว่างแทน';
      return;
    }
    if (SCREENS[h]) {
      if (h === 'sandbox' && !state.sb.initialized) sbStartBlank();
      applyScreen(h);
    } else applyScreen('mode');
  }

  window.__land__ = {
    computePlan: computePlan, traceWorld: traceWorld, buildPlanSvg: buildPlanSvg, buildWaterChart: buildWaterChart,
    buildPlanDxf: buildPlanDxf, buildSandboxDxf: buildSandboxDxf, boqCsv: boqCsv, parseRainCsv: parseRainCsv, parseTerrainCsv: parseTerrainCsv,
    computeBoqCost: computeBoqCost, terrainSampleCsv: terrainSampleCsv,
    generate: generate, setTab: setTab, state: state,
    last: function () { return state.last; },
    svg: function () { return state.last ? buildPlanSvg(state.last) : ''; },
    SB_TYPES: SB_TYPES, SB_ORDER: SB_ORDER, computeSandbox: computeSandbox, buildSandboxSvg: buildSandboxSvg,
    sandbox: state.sb,
    sb: {
      compute: function () { return computeSandbox(state.sb); },
      last: function () { return state.sb.last; },
      add: function (type, x, y) { var m = sbAddModule(type, x, y); renderSandbox(); return m; },
      removeSelected: function () { var ok = sbRemoveSelected(); renderSandbox(); return ok; },
      duplicate: function () { var m = sbDuplicateSelected(); renderSandbox(); return m; },
      rotate: function () { var r = sbRotateSelected(); renderSandbox(); return r; },
      nudge: function (dx, dy) { var ok = sbNudgeSelected(+dx || 0, +dy || 0); renderSandbox(); return ok; },
      undo: sbUndo, redo: sbRedo,
      canUndo: function () { return !!(state.sb.history && state.sb.history.length); },
      canRedo: function () { return !!(state.sb.future && state.sb.future.length); },
      importTerrainCsv: function (text) { return sbImportTerrain(String(text == null ? '' : text)); },
      resetTerrain: sbResetTerrain,
      terrain: function () { var sb = state.sb; return sb.terrain ? { active: true, count: sb.terrain.points.length, minZ: sb.terrain.minZ, maxZ: sb.terrain.maxZ, meanZ: sb.terrain.meanZ, points: sb.terrain.points.map(function (p) { return p.slice(); }) } : { active: false, count: 0 }; },
      dxf: function () { var res = state.sb.last || sbCompute(); return buildSandboxDxf(state.sb, res); },
      seedFromPlan: sbSeedFromPlan, startBlank: sbStartBlank, render: renderSandbox,
      setSize: function (w, h) { sbSetSize(w, h); renderSandbox(); },
      dropAt: sbDropAt, download: downloadSandboxSvg, downloadDxf: downloadSandboxDxf,
      project: function (x, y, z) {
        var sb = state.sb, cam = sbCam(sbViewOf(sb), sb.w, sb.h), p = sbProj(cam, x, y, z || 0);
        return { x: p[0], y: p[1], depth: p[2] };
      },
      unproject: function (sx, sy, z) {
        var sb = state.sb, cam = sbCam(sbViewOf(sb), sb.w, sb.h), p = sbUnproj(cam, sx, sy, z || 0);
        return { x: p.x, y: p.y };
      },
      view: function () { return sbViewOf(state.sb); },
      setView: function (patch) { var v = sbSetViewOf(state.sb, patch || {}); renderSandbox(); return v; },
      resetView: function () { state.sb.view = { yaw: SB_VIEW_DEF.yaw, pitch: SB_VIEW_DEF.pitch, zoom: SB_VIEW_DEF.zoom, panX: 0, panY: 0 }; renderSandbox(); return sbViewOf(state.sb); },
      pack: function () { return sbPackState(state.sb); },
      encodeToken: function () { return sbEncodeToken(state.sb); },
      decodeToken: sbDecodeToken,
      applyData: function (data) { return sbApplyPlan(data); },
      shareUrl: sbShareUrl,
      downloadJson: downloadSandboxJson,
      importFile: importSandboxFile,
      copyLink: copySandboxLink
    },
    autosave: function () { var d = sbReadAutosave(); return d ? { modules: d.modules.length, savedAt: d.savedAt || '', w: d.plot && d.plot.width, length: d.plot && d.plot.length } : null; },
    readAutosave: sbReadAutosave,
    restoreAutosave: sbRestoreAutosave,
    goScreen: goScreen,
    currentScreen: function () { return currentScreen; }
  };

  /* ═══════════════ 13. ผูกอีเวนต์ทั้งหมด ═══════════════ */
  var libDrag = null, libSuppressClick = false, sbDrag = null, suppressSbClick = false, sbDragActive = false;

  /* segmented pill controls mirror their hidden/expanded <select> (roadSel / lowSel) */
  function syncSegs() {
    Array.prototype.forEach.call(document.querySelectorAll('.seg[data-seg]'), function (seg) {
      var sel = el(seg.getAttribute('data-seg'));
      if (!sel) return;
      Array.prototype.forEach.call(seg.querySelectorAll('button[data-val]'), function (b) {
        b.classList.toggle('on', b.getAttribute('data-val') === sel.value);
      });
    });
  }
  function wireSegs() {
    Array.prototype.forEach.call(document.querySelectorAll('.seg[data-seg]'), function (seg) {
      var sel = el(seg.getAttribute('data-seg'));
      if (!sel) return;
      Array.prototype.forEach.call(seg.querySelectorAll('button[data-val]'), function (b) {
        b.addEventListener('click', function () {
          var v = b.getAttribute('data-val');
          var opt = Array.prototype.some.call(sel.options, function (o) { return o.value === v; });
          sel.value = opt ? v : (b.getAttribute('data-fallback') || sel.value);
          syncSegs();
          if (state.last) generate();
        });
      });
    });
    ['roadSel', 'lowSel'].forEach(function (id) {
      if (el(id)) el(id).addEventListener('change', syncSegs);
    });
    syncSegs();
  }

  function boot() {
    /* ---- หน้า 2: ฟอร์มโหมดอัตโนมัติ ---- */
    el('tabSize').addEventListener('click', function () { setTab('size'); });
    el('tabImage').addEventListener('click', function () { setTab('image'); });
    Array.prototype.forEach.call(document.querySelectorAll('#presetChips .chipbtn'), function (b) {
      b.addEventListener('click', function () {
        el('landW').value = b.getAttribute('data-w'); el('landL').value = b.getAttribute('data-l');
        syncChips(); updateSizeHint(); setTab('size'); generate();
      });
    });
    function onRangeW() { el('landW').value = el('landWRange').value; syncChips(); updateSizeHint(); generate(); }
    function onRangeL() { el('landL').value = el('landLRange').value; syncChips(); updateSizeHint(); generate(); }
    if (el('landWRange')) el('landWRange').addEventListener('input', onRangeW);
    if (el('landLRange')) el('landLRange').addEventListener('input', onRangeL);
    el('landW').addEventListener('input', function () { syncChips(); updateSizeHint(); });
    el('landL').addEventListener('input', function () { syncChips(); updateSizeHint(); });
    el('landW').addEventListener('change', function () { syncChips(); updateSizeHint(); generate(); });
    el('landL').addEventListener('change', function () { syncChips(); updateSizeHint(); generate(); });
    el('mapFile').addEventListener('change', function (evt) { loadImageFile(evt.target.files && evt.target.files[0]); });

    var svg = el('traceSvg');
    svg.addEventListener('pointerdown', function (evt) {
      if (!state.image) return;
      var idx = evt.target && evt.target.getAttribute ? evt.target.getAttribute('data-idx') : null;
      if (idx == null || idx === '') return;
      state.drag = +idx;
      try { svg.setPointerCapture(evt.pointerId); } catch (e) { /* ignore */ }
      evt.preventDefault();
    });
    svg.addEventListener('pointermove', function (evt) {
      if (state.drag < 0 || !state.image) return;
      state.points[state.drag] = svgPoint(evt);
      renderTrace();
    });
    function endDrag(evt) {
      if (state.drag < 0) return;
      state.drag = -1; suppressClick = true;
      setTimeout(function () { suppressClick = false; }, 80);
      try { svg.releasePointerCapture(evt.pointerId); } catch (e) { /* ignore */ }
    }
    svg.addEventListener('pointerup', endDrag);
    svg.addEventListener('pointercancel', function (evt) { state.drag = -1; try { svg.releasePointerCapture(evt.pointerId); } catch (e) { /* ignore */ } });
    svg.addEventListener('click', function (evt) {
      if (!state.image || suppressClick) return;
      var idx = evt.target && evt.target.getAttribute ? evt.target.getAttribute('data-idx') : null;
      if (idx != null && idx !== '') return;
      if (state.points.length >= 40) { el('genMsg').textContent = 'จุดมุมสูงสุด 40 จุด'; return; }
      state.points.push(svgPoint(evt));
      renderTrace();
    });
    el('edgeSel').addEventListener('change', function () { state.edgeIdx = +el('edgeSel').value || 0; computeTrace(); });
    el('edgeLen').addEventListener('input', function () { computeTrace(); });
    el('northSel').addEventListener('change', function () { computeTrace(); });
    el('traceUndo').addEventListener('click', function () {
      if (!state.image) return;
      state.points.pop();
      if (state.edgeIdx >= state.points.length) state.edgeIdx = 0;
      renderTrace();
    });
    el('traceReset').addEventListener('click', function () {
      if (!state.image) return;
      state.points = []; state.edgeIdx = 0; renderTrace();
      el('genMsg').textContent = 'คลิกในช่องว่างของรูปเพื่อเพิ่มจุดมุมทีละจุด (อย่างน้อย 3 จุด)';
    });
    el('traceFull').addEventListener('click', function () {
      if (!state.image) return;
      var w = state.image.vbW, h = state.image.vbH, m = Math.min(w, h) * 0.025;
      state.points = [{ x: m, y: m }, { x: w - m, y: m }, { x: w - m, y: h - m }, { x: m, y: h - m }];
      state.edgeIdx = 0; renderTrace();
    });
    ['lowSel', 'roadSel', 'regionSel', 'soilSel', 'peopleIn'].forEach(function (id) {
      el(id).addEventListener('change', function () { if (state.last) generate(); });
    });
    el('genBtn').addEventListener('click', generate);
    el('resetBtn').addEventListener('click', function () {
      el('landW').value = 70; el('landL').value = 70;
      el('lowSel').value = 'SE'; el('roadSel').value = 'S'; el('regionSel').value = 'central'; el('soilSel').value = 'clay'; el('peopleIn').value = 4;
      el('edgeLen').value = 40; el('northSel').value = 'up';
      setTab('size'); syncChips(); syncSegs(); updateSizeHint(); generate();
    });
    el('dlSvg').addEventListener('click', downloadSvg);
    if (el('dlDxf')) el('dlDxf').addEventListener('click', downloadPlanDxf);
    if (el('boqCsv')) el('boqCsv').addEventListener('click', downloadBoqCsv);
    if (el('rainCsvBtn')) el('rainCsvBtn').addEventListener('click', function () { if (el('rainFile')) el('rainFile').click(); });
    if (el('rainFile')) el('rainFile').addEventListener('change', function () { importRainFile(this.files && this.files[0]); this.value = ''; });
    if (el('rainResetBtn')) el('rainResetBtn').addEventListener('click', resetRain);
    el('printBtn').addEventListener('click', function () { window.print(); });
    if (el('hdrPrintAuto')) el('hdrPrintAuto').addEventListener('click', function () { window.print(); });

    /* ---- แถบสลับ 3 หน้า + ปุ่มเชื่อมต่อ ---- */
    Array.prototype.forEach.call(document.querySelectorAll('[data-go]'), function (b) {
      b.addEventListener('click', function () {
        var name = b.getAttribute('data-go');
        if (name === 'sandbox') goScreen('sandbox', { blank: !state.sb.initialized });
        else goScreen(name);
      });
    });
    el('goAuto').addEventListener('click', function () { goScreen('auto'); });
    el('goSandbox').addEventListener('click', function () { goScreen('sandbox', { blank: true }); });
    el('toSandbox').addEventListener('click', function () { goScreen('sandbox', { seed: true }); });
    el('sbBack').addEventListener('click', function () { goScreen('auto'); });
    if (el('sbConfirm')) el('sbConfirm').addEventListener('click', downloadSandboxSvg);
    Array.prototype.forEach.call(document.querySelectorAll('.sbtab[data-sbtab]'), function (b) {
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(document.querySelectorAll('.sbtab[data-sbtab]'), function (x) {
          var on = x === b;
          x.classList.toggle('on', on);
          x.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        var which = b.getAttribute('data-sbtab');
        if (which === 'contour' || which === 'water') {
          var card = el(which === 'contour' ? 'cardScore' : 'cardMonths');
          if (card && card.scrollIntoView) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      });
    });
    window.addEventListener('hashchange', applyScreenFromHash);
    window.addEventListener('popstate', applyScreenFromHash);

    /* ---- หน้า 3: คลังโมดูล (ลากมาวาง / คลิกเลือกแล้วคลิกวาง) ---- */
    Array.prototype.forEach.call(document.querySelectorAll('#modLib .modlib'), function (btn) {
      var type = btn.getAttribute('data-type');
      btn.addEventListener('pointerdown', function (ev) {
        if (ev.button != null && ev.button !== 0) return;
        libDrag = { type: type, pid: ev.pointerId, sx: ev.clientX, sy: ev.clientY, moved: false, ghost: null };
      });
      btn.addEventListener('click', function () {
        if (libSuppressClick) { libSuppressClick = false; return; }
        var sb = state.sb;
        sb.pending = sb.pending === type ? null : type;
        sb.selected = null;
        renderSandbox();
        el('sbMsg').textContent = sb.pending ? ('เลือก ' + SB_TYPES[type].label + ' แล้ว — คลิกในผังเพื่อวาง (หรือลากมาวาง)') : 'ยกเลิกการเลือกโมดูล';
      });
    });
    window.addEventListener('pointermove', function (ev) {
      if (!libDrag) return;
      if (!libDrag.moved) {
        if (Math.hypot(ev.clientX - libDrag.sx, ev.clientY - libDrag.sy) < 7) return;
        libDrag.moved = true;
        var gh = document.createElement('div'); gh.className = 'drag-ghost';
        gh.textContent = SB_TYPES[libDrag.type].label + ' · ปล่อยในผัง';
        document.body.appendChild(gh); libDrag.ghost = gh;
      }
      libDrag.ghost.style.left = (ev.clientX + 12) + 'px'; libDrag.ghost.style.top = (ev.clientY + 12) + 'px';
      el('sbWrap').classList.toggle('drop-hover', sbInCanvas(ev.clientX, ev.clientY));
      if (ev.cancelable) ev.preventDefault();
    });
    window.addEventListener('pointerup', function (ev) {
      if (!libDrag) return;
      var d = libDrag; libDrag = null;
      if (d.moved) {
        libSuppressClick = true; setTimeout(function () { libSuppressClick = false; }, 140);
        if (d.ghost && d.ghost.parentNode) d.ghost.parentNode.removeChild(d.ghost);
        el('sbWrap').classList.remove('drop-hover');
        if (!sbInCanvas(ev.clientX, ev.clientY) || !sbDropAt(ev.clientX, ev.clientY, d.type)) {
          el('sbMsg').textContent = 'ปล่อยนอกผัง — ยังไม่ได้วางโมดูล';
        }
      }
    });
    window.addEventListener('pointercancel', function () {
      if (!libDrag) return;
      if (libDrag.ghost && libDrag.ghost.parentNode) libDrag.ghost.parentNode.removeChild(libDrag.ghost);
      libDrag = null; el('sbWrap').classList.remove('drop-hover');
    });

    /* ---- หน้า 3: กล้อง 3D (หมุน/เอียง/ซูม/เลื่อนภาพ) ---- */
    var wrap = el('sbWrap');
    var sbRaf = 0;
    function sbScheduleRender() {
      if (sbRaf) return;
      sbRaf = requestAnimationFrame(function () { sbRaf = 0; renderSandbox(); });
    }
    function sbFlushRender() {
      if (sbRaf) { cancelAnimationFrame(sbRaf); sbRaf = 0; renderSandbox(); }
    }
    function sbViewScale() {
      var svg = wrap && wrap.querySelector('svg'), w = svg && svg.getBoundingClientRect().width;
      return w ? SB_VIEW_W / w : 1;
    }
    function sbViewRender(msg) { renderSandbox(); if (msg && el('sbMsg')) el('sbMsg').textContent = msg; }
    function sbNudge(dyaw, dpitch, dzoom) {
      var v = sbViewOf(state.sb), patch = {};
      if (dyaw) patch.yaw = v.yaw + dyaw;
      if (dpitch) patch.pitch = v.pitch + dpitch;
      if (dzoom) patch.zoom = v.zoom * dzoom;
      sbSetViewOf(state.sb, patch); sbViewRender();
    }
    Array.prototype.forEach.call(document.querySelectorAll('#sbViewBar [data-view]'), function (b) {
      b.addEventListener('click', function () {
        var a = b.getAttribute('data-view');
        if (a === 'rotL') sbNudge(18, 0, 1);
        else if (a === 'rotR') sbNudge(-18, 0, 1);
        else if (a === 'tiltUp') sbNudge(0, -7, 1);
        else if (a === 'tiltDown') sbNudge(0, 7, 1);
        else if (a === 'zoomIn') sbNudge(0, 0, 1.16);
        else if (a === 'zoomOut') sbNudge(0, 0, 1 / 1.16);
        else if (a === 'reset') {
          state.sb.view = { yaw: SB_VIEW_DEF.yaw, pitch: SB_VIEW_DEF.pitch, zoom: SB_VIEW_DEF.zoom, panX: 0, panY: 0 };
          sbViewRender('รีเซ็ตมุมมอง 3D แล้ว');
        }
      });
    });
    if (el('sbZoom')) {
      el('sbZoom').addEventListener('input', function () {
        sbSetViewOf(state.sb, { zoom: (+this.value || 100) / 100 });
        sbScheduleRender();
      });
      el('sbZoom').addEventListener('change', function () {
        el('sbMsg').textContent = 'ซูม ' + Math.round(sbViewOf(state.sb).zoom * 100) + '% — เลื่อนขึ้น-ลงเพื่อซูมเข้า-ออก · สองนิ้วหรือ Shift+ลากเพื่อเลื่อนภาพ';
      });
    }
    wrap.addEventListener('wheel', function (ev) {
      ev.preventDefault();
      var v = sbViewOf(state.sb);
      sbSetViewOf(state.sb, { zoom: v.zoom * Math.exp(-ev.deltaY * 0.0012) });
      sbScheduleRender();
    }, { passive: false });

    /* ลากพื้นหลัง = หมุน/เอียง · Shift+ลาก = เลื่อนภาพ · สองนิ้ว = ซูมพร้อมเลื่อนภาพ */
    var sbPointers = {}, sbOrbit = null, sbPinch = null;
    function sbPts2() { var a = []; for (var id in sbPointers) a.push(sbPointers[id]); return a; }
    function sbCentroid() {
      var a = sbPts2();
      return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: Math.max(12, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y)) };
    }
    wrap.addEventListener('pointerdown', function (ev) {
      if (ev.button != null && ev.button !== 0) return;
      if (ev.target && ev.target.closest && ev.target.closest('[data-mid]')) return;
      sbPointers[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      var n = sbPts2().length, v = sbViewOf(state.sb);
      if (n === 1) {
        sbOrbit = { pid: ev.pointerId, mode: ev.shiftKey ? 'pan' : 'orbit', sx: ev.clientX, sy: ev.clientY, yaw: v.yaw, pitch: v.pitch, panX: v.panX, panY: v.panY, moved: false };
        sbPinch = null;
      } else if (n === 2) {
        var cc = sbCentroid();
        sbPinch = { d: cc.d, zoom: v.zoom, panX: v.panX, panY: v.panY, cx: cc.x, cy: cc.y };
        sbOrbit = null;
      }
      try { wrap.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
    });
    wrap.addEventListener('pointermove', function (ev) {
      if (sbPointers[ev.pointerId]) { sbPointers[ev.pointerId].x = ev.clientX; sbPointers[ev.pointerId].y = ev.clientY; }
      if (sbPinch && sbPts2().length >= 2) {
        var cc = sbCentroid(), k = sbViewScale();
        sbSetViewOf(state.sb, {
          zoom: sbPinch.zoom * cc.d / sbPinch.d,
          panX: sbPinch.panX + (cc.x - sbPinch.cx) * k,
          panY: sbPinch.panY + (cc.y - sbPinch.cy) * k
        });
        sbScheduleRender();
        if (ev.cancelable) ev.preventDefault();
        return;
      }
      if (!sbOrbit) return;
      var dx = ev.clientX - sbOrbit.sx, dy = ev.clientY - sbOrbit.sy;
      if (!sbOrbit.moved && Math.hypot(dx, dy) < 4) return;
      sbOrbit.moved = true;
      if (sbOrbit.mode === 'pan') {
        var k2 = sbViewScale();
        sbSetViewOf(state.sb, { panX: sbOrbit.panX + dx * k2, panY: sbOrbit.panY + dy * k2 });
      } else {
        sbSetViewOf(state.sb, { yaw: sbOrbit.yaw + dx * 0.42, pitch: sbOrbit.pitch + dy * 0.28 });
      }
      sbScheduleRender();
      if (ev.cancelable) ev.preventDefault();
    });
    function sbEndView(ev) {
      delete sbPointers[ev.pointerId];
      try { wrap.releasePointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      if (sbPinch) {
        if (sbPts2().length < 2) sbPinch = null;
        suppressSbClick = true; setTimeout(function () { suppressSbClick = false; }, 140);
        sbFlushRender();
        return;
      }
      if (!sbOrbit) return;
      var o2 = sbOrbit; sbOrbit = null;
      if (o2.moved) {
        suppressSbClick = true; setTimeout(function () { suppressSbClick = false; }, 140);
        if (o2.mode === 'pan') el('sbMsg').textContent = 'เลื่อนภาพแล้ว — ลากต่อได้ หรือกดรีเซ็ตเพื่อจัดกึ่งกลางใหม่';
        else el('sbMsg').textContent = 'หมุน/เอียงมุมมอง 3D แล้ว — ลากพื้นหลังหมุนต่อ หรือเลื่อนล้อเมาส์เพื่อซูม';
        renderSandbox();
      } else sbFlushRender();
    }
    wrap.addEventListener('pointerup', sbEndView);
    wrap.addEventListener('pointercancel', sbEndView);

    /* ---- หน้า 3: ลากย้ายโมดูลบนผัง + คลิกวาง ---- */
    wrap.addEventListener('pointerdown', function (ev) {
      if (ev.button != null && ev.button !== 0) return;
      var sb = state.sb;
      var g = ev.target && ev.target.closest ? ev.target.closest('[data-mid]') : null;
      if (!g) return;
      var id = g.getAttribute('data-mid'), m = sbModuleById(id);
      if (!m) return;
      sb.selected = id; sb.pending = null;
      var q = sbCanvasClientToWorld(ev.clientX, ev.clientY);
      sbDrag = { id: id, pid: ev.pointerId, ox: m.x - (q ? q.x : m.x), oy: m.y - (q ? q.y : m.y), moved: false, snap: sbTakeSnap() };
      sbDragActive = true;
      try { wrap.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      suppressSbClick = true; setTimeout(function () { suppressSbClick = false; }, 140);
      renderSandbox();
      if (ev.cancelable) ev.preventDefault();
    });
    wrap.addEventListener('pointermove', function (ev) {
      if (!sbDrag) return;
      var m = sbModuleById(sbDrag.id);
      if (!m) return;
      var q = sbCanvasClientToWorld(ev.clientX, ev.clientY);
      if (!q) return;
      var sb = state.sb, p = sbClampPos(m.type, q.x + sbDrag.ox, q.y + sbDrag.oy, sb.w, sb.h);
      if (!sbDrag.moved && Math.hypot(p.x - m.x, p.y - m.y) < 0.12) return;
      sbDrag.moved = true;
      m.x = p.x; m.y = p.y;
      renderSandbox();
      if (ev.cancelable) ev.preventDefault();
    });
    function sbEndDrag(ev) {
      if (!sbDrag) return;
      var d = sbDrag; sbDrag = null; sbDragActive = false;
      try { wrap.releasePointerCapture(d.pid); } catch (e) { /* ignore */ }
      if (d.moved) {
        suppressSbClick = true; setTimeout(function () { suppressSbClick = false; }, 140);
        var m = sbModuleById(d.id);
        sbCommitSnap(d.snap);
        el('sbMsg').textContent = m ? ('ย้าย ' + SB_TYPES[m.type].label + ' แล้ว — เส้นชั้นความสูงกับทางน้ำไหลคำนวณใหม่ทันที (Ctrl+Z ย้อนกลับได้)') : '';
        renderSandbox();
      }
    }
    wrap.addEventListener('pointerup', sbEndDrag);
    wrap.addEventListener('pointercancel', function (ev) {
      if (!sbDrag) return;
      try { wrap.releasePointerCapture(sbDrag.pid); } catch (e) { /* ignore */ }
      sbDrag = null; sbDragActive = false; renderSandbox();
    });
    wrap.addEventListener('click', function (ev) {
      if (suppressSbClick) { suppressSbClick = false; return; }
      var sb = state.sb;
      var g = ev.target && ev.target.closest ? ev.target.closest('[data-mid]') : null;
      if (g) { sb.selected = g.getAttribute('data-mid'); renderSandbox(); return; }
      if (sb.pending) {
        var type = sb.pending, q = sbCanvasClientToWorld(ev.clientX, ev.clientY);
        if (q) {
          sbAddModule(type, q.x, q.y); renderSandbox();
          el('sbMsg').textContent = 'วาง ' + SB_TYPES[type].label + ' แล้ว — ลากย้ายได้เลย';
        }
        return;
      }
      if (sb.selected) { sb.selected = null; renderSandbox(); }
    });

    el('sbDelete').addEventListener('click', function () {
      if (sbRemoveSelected()) { renderSandbox(); el('sbMsg').textContent = 'ลบโมดูลที่เลือกแล้ว — Ctrl+Z ย้อนกลับได้'; }
    });
    if (el('sbUndo')) el('sbUndo').addEventListener('click', function () {
      if (sbUndo()) el('sbMsg').textContent = 'ย้อนกลับหนึ่งขั้นแล้ว — กด Ctrl+Shift+Z เพื่อทำซ้ำ';
      else el('sbMsg').textContent = 'ไม่มีขั้นตอนให้ย้อนกลับ';
    });
    if (el('sbRedo')) el('sbRedo').addEventListener('click', function () {
      if (sbRedo()) el('sbMsg').textContent = 'ทำซ้ำขั้นตอนที่ย้อนไว้แล้ว';
      else el('sbMsg').textContent = 'ไม่มีขั้นตอนให้ทำซ้ำ';
    });
    if (el('sbDup')) el('sbDup').addEventListener('click', function () {
      var src = state.sb.selected ? sbModuleById(state.sb.selected) : null;
      var m = sbDuplicateSelected();
      if (m) { renderSandbox(); el('sbMsg').textContent = 'ทำสำเนา ' + SB_TYPES[src.type].label + ' แล้ว — ลากย้ายตำแหน่งได้เลย'; }
      else el('sbMsg').textContent = 'เลือกโมดูลก่อนจึงจะทำสำเนาได้';
    });
    if (el('sbRotate')) el('sbRotate').addEventListener('click', function () {
      var r = sbRotateSelected();
      if (r.ok) { renderSandbox(); el('sbMsg').textContent = 'หมุน ' + SB_TYPES[r.type].label + ' เป็น ' + r.rot + '° แล้ว'; }
      else if (r.reason === 'circle') el('sbMsg').textContent = 'โมดูลวงกลม (หนองน้ำ/บ่อปลา/บ่อบำบัด) หมุนแล้วหน้าตาเหมือนเดิม — เลือกบ้านหรือแนวคลอง/เนินดินเพื่อหมุน';
      else el('sbMsg').textContent = 'เลือกโมดูลก่อนจึงจะหมุนได้';
    });
    document.addEventListener('keydown', function (ev) {
      if (currentScreen !== 'sandbox') return;
      var t = ev.target, tag = t && t.tagName ? String(t.tagName).toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable)) return;
      var sb = state.sb, k = (ev.key || '').toLowerCase(), ctrl = ev.ctrlKey || ev.metaKey;
      if (ctrl && k === 'z') {
        ev.preventDefault();
        if (ev.shiftKey) { if (sbRedo()) el('sbMsg').textContent = 'ทำซ้ำขั้นตอนที่ย้อนไว้แล้ว'; }
        else if (sbUndo()) el('sbMsg').textContent = 'ย้อนกลับหนึ่งขั้นแล้ว';
        return;
      }
      if (ctrl && k === 'y') {
        ev.preventDefault();
        if (sbRedo()) el('sbMsg').textContent = 'ทำซ้ำขั้นตอนที่ย้อนไว้แล้ว';
        return;
      }
      if (ctrl && k === 'd') {
        ev.preventDefault();
        if (sbDuplicateSelected()) { renderSandbox(); el('sbMsg').textContent = 'ทำสำเนาโมดูลที่เลือกแล้ว'; }
        return;
      }
      if (ctrl || ev.altKey) return;
      if (k === 'delete' || k === 'backspace') {
        if (sb.selected) {
          ev.preventDefault();
          if (sbRemoveSelected()) { renderSandbox(); el('sbMsg').textContent = 'ลบโมดูลที่เลือกแล้ว — Ctrl+Z ย้อนกลับได้'; }
        }
        return;
      }
      if (k === 'r') {
        if (!sb.selected) return;
        ev.preventDefault();
        var rr = sbRotateSelected();
        if (rr.ok) { renderSandbox(); el('sbMsg').textContent = 'หมุน ' + SB_TYPES[rr.type].label + ' เป็น ' + rr.rot + '° แล้ว'; }
        else if (rr.reason === 'circle') el('sbMsg').textContent = 'โมดูลวงกลมหมุนแล้วหน้าตาเหมือนเดิม — เลือกบ้านหรือแนวคลอง/เนินดินเพื่อหมุน';
        return;
      }
      if (k === 'arrowleft' || k === 'arrowright' || k === 'arrowup' || k === 'arrowdown') {
        if (!sb.selected) return;
        ev.preventDefault();
        var st2 = ev.shiftKey ? 2 : 0.5;
        var dx = k === 'arrowleft' ? -st2 : k === 'arrowright' ? st2 : 0;
        var dy = k === 'arrowup' ? -st2 : k === 'arrowdown' ? st2 : 0;
        if (sbNudgeSelected(dx, dy)) {
          renderSandbox();
          var nm = sbModuleById(sb.selected);
          el('sbMsg').textContent = nm ? ('ขยับ ' + SB_TYPES[nm.type].label + ' ' + st2 + ' ม. — ตำแหน่ง (' + nf(nm.x, 1) + ', ' + nf(nm.y, 1) + ')') : '';
        }
        return;
      }
      if (k === 'escape') {
        if (sb.pending || sb.selected) { sb.pending = null; sb.selected = null; renderSandbox(); el('sbMsg').textContent = 'ยกเลิกการเลือกแล้ว'; }
      }
    });
    el('sbClear').addEventListener('click', function () {
      var sb = state.sb, before = sbTakeSnap();
      sb.modules = []; sb.nextId = 1; sb.selected = null; sb.pending = null;
      sbCommitSnap(before);
      renderSandbox();
      sbPersistNow();
      el('sbMsg').textContent = 'ล้างโมดูลทั้งหมดแล้ว — เริ่มลากวางใหม่ได้เลย (Ctrl+Z ย้อนกลับได้)';
    });
    el('tgGravity').addEventListener('change', function () {
      state.sb.toggles.gravity = this.checked; renderSandbox();
      el('sbMsg').textContent = this.checked ? 'เปิด Auto-Gravity Flow Check — คำนวณเส้นทางน้ำตามแรงโน้มถ่วงใหม่' : 'ปิด Auto-Gravity Flow Check — ซ่อนลูกศรและตรวจน้ำไหล';
    });
    el('tgBalance').addEventListener('change', function () {
      state.sb.toggles.balance = this.checked; renderSandbox();
      el('sbMsg').textContent = this.checked ? 'เปิด Cut & Fill Balance — ตรวจสมดุลดินขุด–ถมอีกครั้ง' : 'ปิด Cut & Fill Balance — หยุดแจ้งเตือนสมดุลดิน';
    });
    function sbSizeChanged() {
      var w = clamp(+el('sbW').value || 50, 8, 500), h = clamp(+el('sbL').value || 64, 8, 500);
      sbSetSize(w, h); renderSandbox();
      el('sbMsg').textContent = 'ปรับขนาดแปลงเป็น ' + nf(state.sb.w, 0) + '×' + nf(state.sb.h, 0) + ' ม. — คำนวณผังใหม่แล้ว';
    }
    el('sbW').addEventListener('change', sbSizeChanged);
    el('sbL').addEventListener('change', sbSizeChanged);
    Array.prototype.forEach.call(document.querySelectorAll('#sbSizeChips .chipbtn'), function (b) {
      b.addEventListener('click', function () {
        el('sbW').value = b.getAttribute('data-w'); el('sbL').value = b.getAttribute('data-l');
        sbSizeChanged();
      });
    });
    el('sbDlSvg').addEventListener('click', downloadSandboxSvg);
    if (el('sbDlDxf')) el('sbDlDxf').addEventListener('click', downloadSandboxDxf);
    if (el('sbTerrainCsv')) el('sbTerrainCsv').addEventListener('click', function () { if (el('sbTerrainFile')) el('sbTerrainFile').click(); });
    if (el('sbTerrainFile')) el('sbTerrainFile').addEventListener('change', function () { importTerrainFile(this.files && this.files[0]); this.value = ''; });
    if (el('sbTerrainSample')) el('sbTerrainSample').addEventListener('click', function () {
      downloadTerrainSample();
      if (el('sbIoMsg')) el('sbIoMsg').textContent = 'ดาวน์โหลดตัวอย่าง CSV ระดับดิน (x,y,z เมตร · 25 จุดทั่วแปลง) แล้วแก้ตัวเลขเป็นค่าระดับจริงจากหน้างานได้';
    });
    if (el('sbTerrainReset')) el('sbTerrainReset').addEventListener('click', function () {
      if (sbResetTerrain()) {
        if (el('sbIoMsg')) el('sbIoMsg').textContent = 'กลับไปใช้ระดับดินจำลองของแปลงแล้ว';
        if (el('sbMsg')) el('sbMsg').textContent = 'รีเซ็ตระดับดินเป็นแปลงจำลองแล้ว — Ctrl+Z ย้อนกลับได้';
      }
    });
    el('sbPrint').addEventListener('click', function () { window.print(); });

    /* ---- หน้า 3: บันทึก/เปิดไฟล์แบบแปลน + ลิงก์แชร์ ---- */
    if (el('sbSaveJson')) el('sbSaveJson').addEventListener('click', function () {
      downloadSandboxJson();
      if (el('sbIoMsg')) el('sbIoMsg').textContent = 'บันทึกไฟล์แบบแปลนแล้ว (sovereign-land-plan.json) — เปิดกลับมาแก้ต่อได้';
    });
    if (el('sbOpenJson')) el('sbOpenJson').addEventListener('click', function () { if (el('sbImportFile')) el('sbImportFile').click(); });
    if (el('sbImportFile')) el('sbImportFile').addEventListener('change', function () {
      importSandboxFile(this.files && this.files[0]);
      this.value = '';
    });
    if (el('sbShareLink')) el('sbShareLink').addEventListener('click', copySandboxLink);

    /* ---- ค่าเริ่มต้น + หน้าเริ่มต้น ---- */
    setTab('size'); syncChips(); wireSegs(); updateSizeHint(); renderTrace(); generate();
    sbSyncToggles(); sbSyncSizeInputs();
    var lastAuto = sbReadAutosave();
    if (lastAuto && el('sbLastBox')) {
      el('sbLastBox').hidden = false;
      if (el('sbLastInfo')) el('sbLastInfo').textContent = lastAuto.modules.length + ' โมดูล · แปลง ' + nf(lastAuto.plot.width, 0) + '×' + nf(lastAuto.plot.length, 0) + ' ม.';
      if (el('sbResume')) el('sbResume').addEventListener('click', function () {
        if (sbRestoreAutosave()) {
          goScreen('sandbox', { noScroll: true });
          if (el('sbMsg')) el('sbMsg').textContent = 'เปิดผังล่าสุดจากเครื่องแล้ว — แก้ต่อได้เลย';
        } else goScreen('sandbox', { blank: true });
      });
    }
    var h0 = (location.hash || '').replace('#', '');
    if (h0 === 'auto') goScreen('auto', { replace: true, noScroll: true });
    else if (h0 === 'sandbox') goScreen('sandbox', { blank: true, replace: true, noScroll: true });
    else if (h0.indexOf('sandbox~') === 0) applyScreenFromHash();
    else if (h0 === 'mine') {
      if (sbRestoreAutosave()) {
        goScreen('sandbox', { replace: true, noScroll: true });
        if (el('sbMsg')) el('sbMsg').textContent = 'เปิดผังล่าสุดจากเครื่องแล้ว — แก้ต่อได้เลย';
      } else goScreen('sandbox', { blank: true, replace: true, noScroll: true });
    }
    else goScreen('mode', { replace: true, noScroll: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
