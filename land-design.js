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
      var rain = R.rain[m], e = R.evap[m], d = MDAYS[m], rainM = rain / 1000;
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

    var water = waterBalance({ region: regionKey, soil: soilKey, area: area, pondArea: pondArea, fishArea: fishArea, roofArea: roofArea, people: people, pondVol: pondVol, tankL: tankL });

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
    W.push('ค่าฝนและการระเหยเป็นค่าเฉลี่ยรายภาค ไม่ใช่สถานีตรวจวัดจริง — ตรวจข้อมูลสถานีใกล้แปลงและระดับน้ำจริงก่อนตัดสินใจขุด');

    return {
      ok: true, mode: isImg ? 'image' : 'rect', poly: poly, bbox: bb, area: area, areaRai: area / RAI,
      transform: T, rot: T.rot, mirror: T.mirror, score: best.sc,
      low: low, lowAuto: lowAuto, road: road, roadNone: road === 'none',
      regionKey: regionKey, regionName: region.name, soilKey: soilKey, soilName: soil.name, soilNote: soil.note,
      people: people, zones: zones, byId: byId, centroid: c0, M: M,
      pond: { area: pondArea, depth: depth, volume: pondVol, poly: pondPoly, center: M(pondC.u, pondC.v), r: Math.sqrt(pondArea / Math.PI), u: pondC.u, v: pondC.v, k: k, edge: pondEdge, perim: pondPerim },
      fish: { area: fishArea, depth: fishDepth, volume: fishVol, r: fishR, center: fishC, shrunk: fishShrunk },
      house: { center: houseC, w: houseW, d: houseD, footprint: footprint, desired: desiredFoot, scaled: houseScaled, roofArea: roofArea, solarKW: solarKW, panels: panels, panelArea: panelArea, tankL: tankL },
      waste: { reedArea: reedArea, reedR: reedR, reedC: reedC, septicC: septicC, septicDist: septicDist, compostC: compostC },
      boq: boq, water: water, warnings: W,
      image: isImg && opt.image ? opt.image : null
    };
  }


  /* ═══════════════ 7. สร้าง SVG แปลน (สตริง) ═══════════════ */
  function fmtPts(arr) { return arr.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' '); }
  function niceLen(v) {
    if (!(v > 0)) return 10;
    var e = Math.pow(10, Math.floor(Math.log(v) / Math.LN10)), f = v / e;
    return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * e;
  }

  function buildPlanSvg(plan) {
    var bb = plan.bbox, Wb = bb.w, Hb = bb.h, M = plan.M, poly = plan.poly;
    var pad = Math.max(Wb, Hb) * 0.075;
    var vb = [bb.x - pad, bb.y - pad, Wb + pad * 2, Hb + pad * 2];
    var fs = Math.max(Wb, Hb) * 0.026, fsS = fs * 0.72;
    var rMin = Math.min(Wb, Hb), dotR = rMin * 0.014;
    var o = [];
    o.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb.join(' ') + '" width="1000" height="' + Math.max(120, Math.round(1000 * vb[3] / vb[2])) + '" role="img" aria-label="แผนผังที่ดินค่ายกล 8 ทิศ" style="width:100%;height:auto;display:block">');
    o.push('<defs><clipPath id="ldClip"><polygon points="' + fmtPts(poly) + '"/></clipPath>' +
      '<radialGradient id="ldPond" cx="42%" cy="38%" r="75%"><stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#075985"/></radialGradient></defs>');
    o.push('<rect x="' + vb[0].toFixed(1) + '" y="' + vb[1].toFixed(1) + '" width="' + vb[2].toFixed(1) + '" height="' + vb[3].toFixed(1) + '" fill="#07101f" rx="' + (pad * 0.25).toFixed(1) + '"/>');

    if (plan.image && plan.image.matrix) {
      var im = plan.image.matrix;
      var mtx = [im.a, im.b, im.c, im.d, im.e, im.f].map(function (v) { return (+v).toFixed(5); }).join(' ');
      o.push('<image href="' + plan.image.dataUrl + '" x="0" y="0" width="' + plan.image.vbW + '" height="' + plan.image.vbH + '" preserveAspectRatio="none" opacity="0.5" clip-path="url(#ldClip)" transform="matrix(' + mtx + ')"/>');
    }

    o.push('<g clip-path="url(#ldClip)">');
    /* โซนทั้ง 9 */
    plan.zones.forEach(function (z, i) {
      var d = ZONES[i];
      o.push('<polygon points="' + fmtPts([M(d.u0, d.v0), M(d.u1, d.v0), M(d.u1, d.v1), M(d.u0, d.v1)]) + '" fill="' + d.color + '" fill-opacity="0.72" stroke="#0b1220" stroke-width="1" stroke-opacity="0.5"/>');
    });
    /* หลุมขนมครก (NE) */
    for (var i = 0; i < 4; i++) for (var j = 0; j < 3; j++) {
      var q = M(0.635 + i * 0.09, 0.045 + j * 0.055);
      o.push('<circle cx="' + q.x.toFixed(1) + '" cy="' + q.y.toFixed(1) + '" r="' + dotR.toFixed(2) + '" fill="#bbf7d0" fill-opacity="0.8"/>');
    }
    /* แนวกันลม (N) */
    for (var t = 0; t < 6; t++) {
      var qn = M(0.29 + t * 0.06, 0.10);
      o.push('<circle cx="' + qn.x.toFixed(1) + '" cy="' + qn.y.toFixed(1) + '" r="' + (dotR * 1.3).toFixed(2) + '" fill="#86efac" fill-opacity="0.85" stroke="#14532d" stroke-width="0.7" vector-effect="non-scaling-stroke"/>');
    }
    /* รางน้ำตามฤดูกาล + คูชะลอ (หลุมขนมครก) */
    var chA = [M(0.80, 0.20), M(0.86, 0.38), M(0.86, 0.52), M(0.82, 0.64)];
    var chB = [M(0.20, 0.54), M(0.42, 0.54), M(0.60, 0.58), M(0.80, 0.66)];
    var swA = [M(0.60, 0.02), M(0.79, 0.085), M(0.99, 0.03)];
    [chA, chB].forEach(function (ch) {
      o.push('<polyline points="' + fmtPts(ch) + '" fill="none" stroke="#38bdf8" stroke-width="2.4" stroke-dasharray="7 4" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" opacity="0.9"/>');
    });
    o.push('<polyline points="' + fmtPts(swA) + '" fill="none" stroke="#86efac" stroke-width="1.5" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" opacity="0.9"/>');
    /* สะพานฟันปลา */
    [[0.86, 0.45], [0.51, 0.56]].forEach(function (uv) {
      var c = M(uv[0], uv[1]), bwid = rMin * 0.105, bht = rMin * 0.032;
      o.push('<rect x="' + (c.x - bwid / 2).toFixed(1) + '" y="' + (c.y - bht / 2).toFixed(1) + '" width="' + bwid.toFixed(1) + '" height="' + bht.toFixed(1) + '" rx="' + (bht * 0.35).toFixed(1) + '" fill="#fde68a" stroke="#78350f" stroke-width="0.8" vector-effect="non-scaling-stroke"/>');
    });
    /* ทางเดินหลักจากประตู → ลานกลาง → บ้าน */
    var path = [M(0.42, 0.985), M(0.42, 0.60), M(0.21, 0.60), M(0.14, 0.64)];
    o.push('<polyline points="' + fmtPts(path) + '" fill="none" stroke="#e2e8f0" stroke-width="1.6" stroke-dasharray="5 4" stroke-linecap="round" vector-effect="non-scaling-stroke" opacity="0.75"/>');

    /* หนองน้ำหลัก + ทางล้น */
    var sp1 = M(0.997, 0.997);
    o.push('<line x1="' + plan.pond.edge.x.toFixed(1) + '" y1="' + plan.pond.edge.y.toFixed(1) + '" x2="' + sp1.x.toFixed(1) + '" y2="' + sp1.y.toFixed(1) + '" stroke="#7dd3fc" stroke-width="2.6" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>');
    o.push('<circle cx="' + sp1.x.toFixed(1) + '" cy="' + sp1.y.toFixed(1) + '" r="' + (dotR * 1.4).toFixed(2) + '" fill="#7dd3fc"/>');
    o.push('<polygon points="' + fmtPts(plan.pond.poly) + '" fill="url(#ldPond)" fill-opacity="0.92" stroke="#7dd3fc" stroke-width="1.8" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>');
    /* บ่อปลานิลแยก */
    var fc = plan.fish.center, fr = plan.fish.r;
    o.push('<circle cx="' + fc.x.toFixed(1) + '" cy="' + fc.y.toFixed(1) + '" r="' + fr.toFixed(2) + '" fill="#0891b2" stroke="#67e8f9" stroke-width="1.5" vector-effect="non-scaling-stroke"/>');
    o.push('<circle cx="' + (fc.x - fr * 0.25).toFixed(1) + '" cy="' + (fc.y - fr * 0.2).toFixed(1) + '" r="' + (fr * 0.42).toFixed(2) + '" fill="#22d3ee" fill-opacity="0.35"/>');
    /* บ้าน + หลังคาโซลาร์ */
    var hc = plan.house.center, hw = plan.house.w, hd = plan.house.d;
    var hx = hc.x - hw / 2, hy = hc.y - hd / 2;
    o.push('<rect x="' + hx.toFixed(1) + '" y="' + hy.toFixed(1) + '" width="' + hw.toFixed(1) + '" height="' + hd.toFixed(1) + '" rx="' + (rMin * 0.008).toFixed(1) + '" fill="#f59e0b" stroke="#fde68a" stroke-width="1.5" vector-effect="non-scaling-stroke"/>');
    var sx = hx + hw * 0.12, sy = hy + hd * 0.14, sw2 = hw * 0.76, sh2 = hd * 0.36;
    o.push('<rect x="' + sx.toFixed(1) + '" y="' + sy.toFixed(1) + '" width="' + sw2.toFixed(1) + '" height="' + sh2.toFixed(1) + '" fill="#1d4ed8" stroke="#93c5fd" stroke-width="0.8" vector-effect="non-scaling-stroke"/>');
    for (var p = 1; p < 4; p++) {
      var lx = sx + sw2 * p / 4;
      o.push('<line x1="' + lx.toFixed(1) + '" y1="' + sy.toFixed(1) + '" x2="' + lx.toFixed(1) + '" y2="' + (sy + sh2).toFixed(1) + '" stroke="#93c5fd" stroke-width="0.6" vector-effect="non-scaling-stroke"/>');
    }
    /* ถังพักน้ำ */
    var tk = M(0.235, 0.73), tkr = Math.max(rMin * 0.012, rMin * 0.02);
    o.push('<circle cx="' + tk.x.toFixed(1) + '" cy="' + tk.y.toFixed(1) + '" r="' + tkr.toFixed(2) + '" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1" vector-effect="non-scaling-stroke"/>');
    /* บ่อรากพืชบำบัดน้ำเทา + บ่อเกรอะ + ลานปุ๋ยหมัก */
    var rc = plan.waste.reedC, rr = plan.waste.reedR;
    o.push('<ellipse cx="' + rc.x.toFixed(1) + '" cy="' + rc.y.toFixed(1) + '" rx="' + rr.toFixed(2) + '" ry="' + (rr * 0.68).toFixed(2) + '" fill="#14b8a6" stroke="#99f6e4" stroke-width="1.2" vector-effect="non-scaling-stroke"/>');
    o.push('<line x1="' + (rc.x - rr * 0.6).toFixed(1) + '" y1="' + (rc.y - rr * 0.15).toFixed(1) + '" x2="' + (rc.x + rr * 0.6).toFixed(1) + '" y2="' + (rc.y + rr * 0.22).toFixed(1) + '" stroke="#99f6e4" stroke-width="0.8" vector-effect="non-scaling-stroke" opacity="0.8"/>');
    var sc = plan.waste.septicC, sr = rMin * 0.019;
    o.push('<circle cx="' + sc.x.toFixed(1) + '" cy="' + sc.y.toFixed(1) + '" r="' + sr.toFixed(2) + '" fill="#a78bfa" stroke="#ede9fe" stroke-width="1" vector-effect="non-scaling-stroke"/>');
    var cc = plan.waste.compostC, chs = rMin * 0.024;
    o.push('<rect x="' + (cc.x - chs / 2).toFixed(1) + '" y="' + (cc.y - chs / 2).toFixed(1) + '" width="' + chs.toFixed(1) + '" height="' + chs.toFixed(1) + '" fill="#a16207" stroke="#fde68a" stroke-width="0.9" vector-effect="non-scaling-stroke"/>');
    /* ประตูทางเข้า */
    var gt = M(0.42, 0.972), gs = rMin * 0.036;
    o.push('<polygon points="' + fmtPts([{ x: gt.x - gs, y: gt.y + gs * 0.6 }, { x: gt.x + gs, y: gt.y + gs * 0.6 }, { x: gt.x, y: gt.y - gs * 0.9 }]) + '" fill="#fbbf24" stroke="#78350f" stroke-width="1" vector-effect="non-scaling-stroke"/>');
    o.push('</g>');

    /* ชื่อโซน (วาดทับหลังฟีเจอร์ ให้อ่านชัด) */
    o.push('<g font-family="IBM Plex Sans Thai Looped, Noto Sans Thai Looped, sans-serif" text-anchor="middle">');
    plan.zones.forEach(function (z) {
      o.push('<text x="' + z.cx.toFixed(1) + '" y="' + z.cy.toFixed(1) + '" font-size="' + fs.toFixed(2) + '" font-weight="600" fill="#f8fafc" stroke="#030712" stroke-width="' + (fs * 0.24).toFixed(2) + '" paint-order="stroke" stroke-linejoin="round">' + z.short + '</text>');
    });
    var se = plan.byId.se, swz = plan.byId.sw;
    o.push('<text x="' + se.cx.toFixed(1) + '" y="' + (se.cy + fsS * 1.25).toFixed(1) + '" font-size="' + fsS.toFixed(2) + '" fill="#e0f2fe" stroke="#030712" stroke-width="' + (fsS * 0.24).toFixed(2) + '" paint-order="stroke" stroke-linejoin="round">' + nf(plan.pond.area, 0) + ' ตร.ม. · ลึก ' + nf(plan.pond.depth, 1) + ' ม.</text>');
    o.push('<text x="' + swz.cx.toFixed(1) + '" y="' + (swz.cy + fsS * 1.25).toFixed(1) + '" font-size="' + fsS.toFixed(2) + '" fill="#fde68a" stroke="#030712" stroke-width="' + (fsS * 0.24).toFixed(2) + '" paint-order="stroke" stroke-linejoin="round">บ้าน ' + nf(plan.house.footprint, 0) + ' ตร.ม. · ' + nf(plan.house.solarKW, 1) + ' kW</text>');
    o.push('</g>');

    /* เส้นขอบที่ดิน */
    o.push('<polygon points="' + fmtPts(poly) + '" fill="none" stroke="#e2e8f0" stroke-width="2.2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>');

    /* เข็มทิศเหนือ (ในมุมขวาบนของกรอบ) */
    var nx = bb.x + Wb + pad * 0.42, nTip = bb.y - pad * 0.52, nBase = bb.y - pad * 0.10;
    o.push('<g stroke="#e2e8f0" fill="#e2e8f0"><line x1="' + nx.toFixed(1) + '" y1="' + nBase.toFixed(1) + '" x2="' + nx.toFixed(1) + '" y2="' + nTip.toFixed(1) + '" stroke-width="1.8" vector-effect="non-scaling-stroke"/><polygon points="' + fmtPts([{ x: nx, y: nTip }, { x: nx - pad * 0.13, y: nTip + pad * 0.22 }, { x: nx + pad * 0.13, y: nTip + pad * 0.22 }]) + '" stroke="none"/></g>');
    o.push('<text x="' + nx.toFixed(1) + '" y="' + (nTip - fsS * 0.3).toFixed(1) + '" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="' + fsS.toFixed(2) + '" font-weight="700" fill="#e2e8f0">N</text>');

    /* มาตราส่วน (ขีด + ตัวเลขต่อท้ายเส้น — กันเส้นหนาเกินเพราะ stroke ต้องมี vector-effect รายเส้น) */
    var sl = niceLen(Wb * 0.28), sx0 = bb.x + pad * 0.15, sy0 = bb.y + Hb + pad * 0.58, sk = pad * 0.085;
    function sline(x1, y1, x2, y2) {
      return '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" vector-effect="non-scaling-stroke"/>';
    }
    o.push('<g stroke="#cbd5e1" stroke-width="2" stroke-linecap="round">' + sline(sx0, sy0, sx0 + sl, sy0) + sline(sx0, sy0 - sk, sx0, sy0 + sk) + sline(sx0 + sl, sy0 - sk, sx0 + sl, sy0 + sk) + '</g>');
    o.push('<text x="' + (sx0 + sl + pad * 0.14).toFixed(1) + '" y="' + (sy0 + fsS * 0.36).toFixed(1) + '" font-family="IBM Plex Sans Thai Looped, sans-serif" font-size="' + fsS.toFixed(2) + '" fill="#cbd5e1">' + nf(sl, 0) + ' ม.</text>');
    o.push('</svg>');
    return o.join('');
  }


  /* ═══════════════ 8. กราฟสมดุลน้ำรายเดือน (Traffic Light Bar 12 เดือน) ═══════════════ */
  function buildWaterChart(plan) {
    var ms = plan.water.months, W = 520, H = 214, x0 = 38, x1 = 512, y0 = 26, y1 = 170;
    function yP(p) { return y1 - clamp(p, 0, 1) * (y1 - y0); }
    var s = [];
    s.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="กราฟแท่งสมดุลน้ำรายเดือนแบบไฟจราจร: ส้มน้ำน้อยต้องสำรอง เขียวสมดุล ฟ้าน้ำหลากเต็มหนอง" style="width:100%;height:auto;display:block">');
    [0, 0.25, 0.5, 0.75, 1].forEach(function (p) {
      var gy = yP(p);
      s.push('<line x1="' + x0 + '" y1="' + gy.toFixed(1) + '" x2="' + x1 + '" y2="' + gy.toFixed(1) + '" stroke="#1e293b" stroke-width="1"/>');
      s.push('<text x="' + (x0 - 6) + '" y="' + (gy + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="#94a3b8">' + Math.round(p * 100) + '%</text>');
    });
    s.push('<line x1="' + x0 + '" y1="' + yP(0.3).toFixed(1) + '" x2="' + x1 + '" y2="' + yP(0.3).toFixed(1) + '" stroke="#fbbf24" stroke-width="1" stroke-dasharray="4 4" opacity="0.7"/>');
    s.push('<text x="' + (x1 - 2) + '" y="' + (yP(0.3) - 4).toFixed(1) + '" text-anchor="end" font-size="10" fill="#fbbf24">เส้นเตือน 30%</text>');
    var step = (x1 - x0) / 12, bw = Math.min(16, step * 0.56);
    ms.forEach(function (m, i) {
      var cx = x0 + step * (i + 0.5);
      var col = m.short > 0.5 ? '#fb923c' : m.spill > 0.5 ? '#38bdf8' : m.status === 'เฝ้าระวัง' ? '#fbbf24' : '#34d399';
      var yy = yP(m.pct), hh = Math.max(2, y1 - yy);
      s.push('<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + yy.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + hh.toFixed(1) + '" rx="3" fill="' + col + '" fill-opacity="0.9"><title>' + m.name + ': เหลือ ' + nf(m.pct * 100, 0) + '% · ' + m.status + '</title></rect>');
      s.push('<text x="' + cx.toFixed(1) + '" y="' + (y1 + 18) + '" text-anchor="middle" font-size="12" fill="#cbd5e1">' + m.name + '</text>');
      if (m.short > 0.5) s.push('<text x="' + cx.toFixed(1) + '" y="' + (y1 + 31) + '" text-anchor="middle" font-size="10" fill="#fb923c">ขาด ' + nf(m.short, 0) + '</text>');
      else if (m.spill > 0.5) s.push('<text x="' + cx.toFixed(1) + '" y="' + (y1 + 31) + '" text-anchor="middle" font-size="10" fill="#38bdf8">ล้น ' + nf(m.spill, 0) + '</text>');
    });
    s.push('</svg>');
    return s.join('');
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
  function sbScale(W, H) { return clamp(Math.min(W, H) / 50, 0.4, 1.5); }
  function sbGeom(type, W, H) {
    var s = sbScale(W, H);
    if (type === 'pond') return { r: 11 * s };
    if (type === 'fish') return { r: 4 * s };
    if (type === 'wetland') return { r: 3.5 * s };
    if (type === 'swale') return { len: 22 * s, wid: 3 * s };
    if (type === 'berm') return { len: 30 * s, wid: 6 * s };
    return { w: 10 * s, d: 10 * s };
  }
  function sbClampPos(type, x, y, W, H) {
    var g = sbGeom(type, W, H), hx, hy;
    if (type === 'pond' || type === 'fish' || type === 'wetland') { hx = hy = g.r; }
    else if (type === 'house') { hx = g.w / 2; hy = g.d / 2; }
    else { hx = g.len / 2; hy = g.wid / 2; }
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
  function sbContrib(m, x, y, W, H) {
    var t = m.type, T = SB_TYPES[t], g = sbGeom(t, W, H), dx, dy, q, d;
    if (t === 'pond' || t === 'fish' || t === 'wetland') {
      dx = x - m.x; dy = y - m.y; q = Math.sqrt(dx * dx + dy * dy) / (g.r * 1.7);
      return q >= 1 ? 0 : T.elev * (1 - q * q) * (1 - q * q);
    }
    if (t === 'swale') {
      d = sbSegDist(x, y, m.x, m.y, g.len); q = d / (g.wid * 0.9);
      return T.elev * Math.exp(-0.5 * q * q);
    }
    if (t === 'berm') {
      d = sbSegDist(x, y, m.x, m.y, g.len); q = d / (g.wid * 0.55);
      return T.elev * Math.exp(-0.5 * q * q);
    }
    dx = Math.abs(x - m.x) / (g.w / 2); dy = Math.abs(y - m.y) / (g.d / 2);
    q = Math.pow(Math.pow(dx, 4) + Math.pow(dy, 4), 0.25);
    return T.elev / (1 + Math.exp((q - 1.04) * 12));
  }
  function sbElevAt(sb, x, y) {
    var z = sbBase(x, y, sb.w, sb.h);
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
    if (m.type === 'swale') return Math.abs(dx) <= g.len / 2 && Math.abs(dy) <= g.wid / 2;
    return false;
  }
  function sbInsideHouse(m, x, y, W, H, pad) {
    var g = sbGeom('house', W, H);
    return Math.abs(x - m.x) <= g.w / 2 + (pad || 0) && Math.abs(y - m.y) <= g.d / 2 + (pad || 0);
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
    var mods = (sb.modules || []).filter(function (m) { return m && SB_TYPES[m.type]; }).map(function (m) {
      var g = sbGeom(m.type, W, H), p = sbClampPos(m.type, +m.x, +m.y, W, H), vol = sbVolumes(m.type, g);
      return { id: m.id, type: m.type, x: p.x, y: p.y, geom: g, area: vol.area, cut: vol.cut, fill: vol.fill, store: vol.store, elev: SB_TYPES[m.type].elev, label: SB_TYPES[m.type].label };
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
    var fieldState = { w: W, h: H, modules: mods };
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
      toggles: toggles, grid: G, warnings: Wn
    };
  }

  function sbArrow(px, py, dx, dy, size) {
    var L = Math.sqrt(dx * dx + dy * dy) || 1; dx /= L; dy /= L;
    var bx = px - dx * size, by = py - dy * size, wx = -dy * size * 0.5, wy = dx * size * 0.5;
    return '<polygon points="' + px.toFixed(2) + ',' + py.toFixed(2) + ' ' + (bx + wx).toFixed(2) + ',' + (by + wy).toFixed(2) + ' ' + (bx - wx).toFixed(2) + ',' + (by - wy).toFixed(2) + '" fill="#38bdf8"/>';
  }
  function sbLabel(m) {
    var T = SB_TYPES[m.type];
    return T.short + ' ' + (T.elev > 0 ? '+' : '') + T.elev.toFixed(1) + ' ม.';
  }
  function buildSandboxSvg(sb, res) {
    var W = res.w, H = res.h, pad = Math.max(W, H) * 0.05, vb = [-pad, -pad, W + pad * 2, H + pad * 2];
    var maxD = Math.max(W, H), lw = maxD * 0.0022, fs = maxD * 0.026, fsS = fs * 0.8;
    var o = [];
    o.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb.map(function (v) { return v.toFixed(2); }).join(' ') + '" width="1000" height="' + Math.max(140, Math.round(1000 * vb[3] / vb[2])) + '" role="img" aria-label="ผังความสูงต่ำ 2.5D และเส้นทางน้ำไหลตามแรงโน้มถ่วง" style="width:100%;height:auto;display:block;touch-action:none;user-select:none">');
    o.push('<defs><linearGradient id="sbPond" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#075985"/></linearGradient></defs>');
    o.push('<rect x="' + vb[0].toFixed(2) + '" y="' + vb[1].toFixed(2) + '" width="' + vb[2].toFixed(2) + '" height="' + vb[3].toFixed(2) + '" rx="' + (pad * 0.55).toFixed(2) + '" fill="#0b1522"/>');
    o.push('<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#0e1a2b"/>');
    var stepG = niceLen(Math.min(W, H) / 5), gx;
    var grid = '<g stroke="#1e293b" stroke-width="' + (lw * 0.6).toFixed(3) + '">';
    for (gx = stepG; gx < W - 0.01; gx += stepG) grid += '<line x1="' + gx.toFixed(2) + '" y1="0" x2="' + gx.toFixed(2) + '" y2="' + H + '"/>';
    for (gx = stepG; gx < H - 0.01; gx += stepG) grid += '<line x1="0" y1="' + gx.toFixed(2) + '" x2="' + W + '" y2="' + gx.toFixed(2) + '"/>';
    o.push(grid + '</g>');

    /* เส้นชั้นความสูง +3 ถึง −2.5 ม. (marching squares บนกริดความสูงจริง) */
    var levels = [-2.5, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 2.5, 3];
    var labelLv = { '-2.5': 1, '0': 1, '2.5': 1 };
    levels.forEach(function (lv) {
      var d = sbContour(res.grid, lv);
      if (!d) return;
      var col = lv < 0 ? '#38bdf8' : lv > 0 ? '#f59e0b' : '#e2e8f0';
      o.push('<path class="sb-contour" d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + (lv === 0 ? lw * 1.3 : lw * 0.8).toFixed(3) + '" stroke-opacity="' + (lv === 0 ? 0.6 : 0.34) + '" stroke-linecap="round"/>');
      var key = String(lv), mm = /^M([\d.\-]+) ([\d.\-]+)/.exec(d);
      if (labelLv[key] && mm) {
        o.push('<text x="' + mm[1] + '" y="' + mm[2] + '" dx="' + (fsS * 0.3).toFixed(2) + '" dy="' + (-fsS * 0.18).toFixed(2) + '" font-family="JetBrains Mono, monospace" font-size="' + (fsS * 0.82).toFixed(2) + '" fill="' + col + '" stroke="#0e1a2b" stroke-width="' + (fsS * 0.24).toFixed(2) + '" paint-order="stroke" stroke-linejoin="round">' + (lv > 0 ? '+' : '') + lv + ' ม.</text>');
      }
    });

    /* ลูกศรน้ำไหลตามแรงโน้มถ่วง (แสดงเมื่อเปิด Auto-Gravity Flow Check) */
    if (res.toggles.gravity && res.gravity.seeds > 0) {
      o.push('<g class="sb-flows" fill="none" stroke="#38bdf8" stroke-width="' + (lw * 0.7).toFixed(3) + '" stroke-opacity="0.34" stroke-linecap="round" stroke-linejoin="round">');
      res.gravity.flows.forEach(function (f) {
        if (f.pts.length < 2) return;
        o.push('<path d="M' + f.pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('L') + '"/>');
      });
      o.push('</g><g class="sb-arrows">');
      res.gravity.flows.forEach(function (f) {
        if (f.pts.length < 4) return;
        var marks = f.basin === 'out' ? [Math.floor(f.pts.length * 0.55)] : [Math.floor(f.pts.length * 0.45), f.pts.length - 1];
        marks.forEach(function (idx) {
          var a = f.pts[Math.max(0, idx - 1)], b = f.pts[idx];
          if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.05) return;
          o.push(sbArrow(b[0], b[1], b[0] - a[0], b[1] - a[1], fs * 0.44));
        });
      });
      o.push('</g>');
    }

    /* โมดูลที่วางอยู่ */
    res.modules.forEach(function (m) {
      var T = SB_TYPES[m.type], g = m.geom, sel = sb && sb.selected === m.id;
      var bx = m.x, by = m.y, ex, ey;
      if (m.type === 'pond' || m.type === 'fish' || m.type === 'wetland') { ex = ey = g.r; }
      else if (m.type === 'house') { ex = g.w / 2; ey = g.d / 2; }
      else { ex = g.len / 2; ey = g.wid / 2; }
      o.push('<g class="sb-mod" data-mid="' + m.id + '" style="cursor:grab">');
      if (m.type === 'pond' || m.type === 'fish' || m.type === 'wetland') {
        var fill = m.type === 'pond' ? 'url(#sbPond)' : T.color;
        o.push('<circle cx="' + m.x.toFixed(2) + '" cy="' + m.y.toFixed(2) + '" r="' + g.r.toFixed(2) + '" fill="' + fill + '" fill-opacity="0.92" stroke="' + T.edge + '" stroke-width="' + (lw * 1.4).toFixed(3) + '"/>');
        if (m.type === 'pond') o.push('<ellipse cx="' + (m.x - g.r * 0.24).toFixed(2) + '" cy="' + (m.y - g.r * 0.26).toFixed(2) + '" rx="' + (g.r * 0.4).toFixed(2) + '" ry="' + (g.r * 0.16).toFixed(2) + '" fill="#bae6fd" fill-opacity="0.32"/>');
      } else if (m.type === 'house') {
        var hx = m.x - g.w / 2, hy = m.y - g.d / 2, bad = res.toggles.gravity && res.gravity.hitHouse > 0;
        o.push('<rect x="' + hx.toFixed(2) + '" y="' + hy.toFixed(2) + '" width="' + g.w.toFixed(2) + '" height="' + g.d.toFixed(2) + '" rx="' + (g.w * 0.05).toFixed(2) + '" fill="' + T.color + '" stroke="' + (bad ? '#fb7185' : T.edge) + '" stroke-width="' + (lw * (bad ? 2.4 : 1.6)).toFixed(3) + '"/>');
        o.push('<rect x="' + (hx + g.w * 0.14).toFixed(2) + '" y="' + (hy + g.d * 0.14).toFixed(2) + '" width="' + (g.w * 0.72).toFixed(2) + '" height="' + (g.d * 0.34).toFixed(2) + '" fill="#1d4ed8" stroke="#93c5fd" stroke-width="' + (lw * 0.8).toFixed(3) + '"/>');
        for (var q = 1; q < 4; q++) o.push('<line x1="' + (hx + g.w * (0.14 + 0.72 * q / 4)).toFixed(2) + '" y1="' + (hy + g.d * 0.14).toFixed(2) + '" x2="' + (hx + g.w * (0.14 + 0.72 * q / 4)).toFixed(2) + '" y2="' + (hy + g.d * 0.48).toFixed(2) + '" stroke="#93c5fd" stroke-width="' + (lw * 0.5).toFixed(3) + '"/>');
      } else {
        o.push('<rect x="' + (m.x - g.len / 2).toFixed(2) + '" y="' + (m.y - g.wid / 2).toFixed(2) + '" width="' + g.len.toFixed(2) + '" height="' + g.wid.toFixed(2) + '" rx="' + (g.wid * 0.45).toFixed(2) + '" fill="' + T.color + '" fill-opacity="' + (m.type === 'berm' ? 0.88 : 0.55) + '" stroke="' + T.edge + '" stroke-width="' + (lw * 1.3).toFixed(3) + '"' + (m.type === 'swale' ? ' stroke-dasharray="' + (lw * 4).toFixed(2) + ' ' + (lw * 2.5).toFixed(2) + '"' : '') + '/>');
        if (m.type === 'berm') o.push('<line x1="' + (m.x - g.len * 0.36).toFixed(2) + '" y1="' + m.y.toFixed(2) + '" x2="' + (m.x + g.len * 0.36).toFixed(2) + '" y2="' + m.y.toFixed(2) + '" stroke="' + T.edge + '" stroke-width="' + (lw * 0.8).toFixed(3) + '" stroke-opacity="0.65"/>');
      }
      if (sel) {
        var sp = fs * 0.42;
        o.push('<rect x="' + (bx - ex - sp).toFixed(2) + '" y="' + (by - ey - sp).toFixed(2) + '" width="' + (ex * 2 + sp * 2).toFixed(2) + '" height="' + (ey * 2 + sp * 2).toFixed(2) + '" rx="' + (sp * 0.6).toFixed(2) + '" fill="none" stroke="#f8fafc" stroke-width="' + (lw * 1.3).toFixed(3) + '" stroke-dasharray="' + (lw * 5).toFixed(2) + ' ' + (lw * 3.5).toFixed(2) + '" style="pointer-events:none"/>');
      }
      var ly = by + ey + fsS * 0.95; ly = Math.min(H - fsS * 0.2, ly);
      var lm = Math.min(fs * 4.6, W / 2);
      var lx = clamp(bx, lm, W - lm);
      o.push('<text x="' + lx.toFixed(2) + '" y="' + ly.toFixed(2) + '" text-anchor="middle" font-family="IBM Plex Sans Thai Looped, Noto Sans Thai Looped, sans-serif" font-size="' + fsS.toFixed(2) + '" font-weight="600" fill="#f8fafc" stroke="#030712" stroke-width="' + (fsS * 0.28).toFixed(2) + '" paint-order="stroke" stroke-linejoin="round" style="pointer-events:none">' + sbLabel(m) + '</text>');
      o.push('</g>');
    });

    o.push('<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="none" stroke="#cbd5e1" stroke-width="' + (lw * 1.8).toFixed(3) + '"/>');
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
    renderSummary(plan); renderZones(plan); renderSystems(plan); renderWater(plan); renderWarnings(plan); renderChecklist(plan);
    if (el('waterFlowBadge')) el('waterFlowBadge').textContent = plan.water.cntShort ? 'มีเดือนขาดน้ำ ' + plan.water.cntShort + ' เดือน' : 'ไม่ขาดน้ำรายเดือน (ตามค่าประมาณ)';
  }

  /* ═══════════════ 10. ฟอร์มโหมดอัตโนมัติ + การวาดขอบเขตบนรูป ═══════════════ */
  var state = {
    tab: 'size', image: null, points: [], drag: -1, edgeIdx: 0, trace: null, last: null,
    sb: { w: 50, h: 64, modules: [], nextId: 1, selected: null, initialized: false, seededFromAuto: false, toggles: { gravity: true, balance: true }, pending: null, last: null }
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
        image: { dataUrl: state.image.dataUrl, matrix: state.trace.matrix, vbW: state.trace.vbW, vbH: state.trace.vbH } };
    } else {
      opt = { mode: 'rect', w: +el('landW').value, l: +el('landL').value, low: low, road: road, region: region, soil: soil, people: people };
    }
    var plan = computePlan(opt);
    if (plan.error) { el('genMsg').textContent = plan.error; return; }
    state.last = plan;
    renderAll(plan);
    el('genMsg').textContent = plan.mode === 'image'
      ? 'สร้างผังจากรูปที่วาดแล้ว · ' + nf(plan.area, 0) + ' ตร.ม. · ตรวจมาตราส่วนกับโฉนดอีกครั้ง'
      : 'สร้างผังแล้ว · ' + nf(plan.area, 0) + ' ตร.ม. (' + nf(plan.areaRai, 2) + ' ไร่)';
  }

  function downloadSvg() {
    if (!state.last) return;
    var svg = buildPlanSvg(state.last);
    var blob = new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + svg], { type: 'image/svg+xml;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = 'sovereign-land-design.svg';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  /* ═══════════════ 11. โหมดออกแบบเอง: คลังโมดูล + ผัง 2.5D + แผงวิศวกรรมเรียลไทม์ ═══════════════ */
  function sbModuleById(id) {
    var ms = state.sb.modules;
    for (var i = 0; i < ms.length; i++) if (ms[i].id === id) return ms[i];
    return null;
  }
  function sbCompute() { state.sb.last = computeSandbox(state.sb); return state.sb.last; }

  function sbAddModule(type, x, y) {
    if (!SB_TYPES[type]) return null;
    var sb = state.sb, p = sbClampPos(type, x, y, sb.w, sb.h);
    var m = { id: 'm' + (sb.nextId++), type: type, x: p.x, y: p.y };
    sb.modules.push(m); sb.selected = m.id; sb.pending = null;
    return m;
  }
  function sbRemoveSelected() {
    var sb = state.sb;
    if (!sb.selected) return false;
    sb.modules = sb.modules.filter(function (m) { return m.id !== sb.selected; });
    sb.selected = null;
    return true;
  }
  function sbSetSize(w, h) {
    var sb = state.sb;
    sb.w = clamp(+w || 50, 8, 500); sb.h = clamp(+h || 64, 8, 500);
    sb.modules.forEach(function (m) { var p = sbClampPos(m.type, m.x, m.y, sb.w, sb.h); m.x = p.x; m.y = p.y; });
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
    sb.toggles = { gravity: true, balance: true }; sb.initialized = true; sb.seededFromAuto = false;
    sbSyncToggles(); sbSyncSizeInputs(); renderSandbox();
  }
  function sbSeedFromPlan(plan) {
    var sb = state.sb;
    sb.nextId = 1; sb.modules = []; sb.selected = null; sb.pending = null; sb.toggles = { gravity: true, balance: true };
    if (!plan || plan.error) { sbStartBlank(); return; }
    var bb = plan.bbox;
    sb.w = Math.max(8, Math.round(bb.w * 10) / 10); sb.h = Math.max(8, Math.round(bb.h * 10) / 10);
    function add(type, x, y) {
      var p = sbClampPos(type, x - bb.x, y - bb.y, sb.w, sb.h);
      sb.modules.push({ id: 'm' + (sb.nextId++), type: type, x: p.x, y: p.y });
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
    if (el('sbPlotHint')) el('sbPlotHint').textContent = nf(sb.w * sb.h, 0) + ' ตร.ม. · ' + nf(sb.w * sb.h / RAI, 2) + ' ไร่';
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
    Array.prototype.forEach.call(document.querySelectorAll('#modLib .modlib'), function (b) {
      b.classList.toggle('pending', b.getAttribute('data-type') === sb.pending);
    });
    el('sbHint').hidden = sb.modules.length > 0;
    var selM = sb.selected ? sbModuleById(sb.selected) : null;
    if (el('sbSelInfo')) el('sbSelInfo').textContent = selM ? ('เลือก: ' + SB_TYPES[selM.type].label + ' — ลากเพื่อย้าย หรือกดลบโมดูล') : 'คลิกโมดูลบนผังเพื่อเลือก';
  }

  function sbCanvasClientToWorld(clientX, clientY) {
    var wrap = el('sbWrap'), svg = wrap && wrap.querySelector('svg');
    if (!svg) return null;
    var pt = svg.createSVGPoint(); pt.x = clientX; pt.y = clientY;
    var ctm = svg.getScreenCTM();
    if (!ctm) return null;
    var q = pt.matrixTransform(ctm.inverse());
    return { x: q.x, y: q.y };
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
    if (q.x < 0 || q.y < 0 || q.x > state.sb.w || q.y > state.sb.h) return false;
    sbAddModule(type, q.x, q.y);
    renderSandbox();
    el('sbMsg').textContent = 'วาง ' + SB_TYPES[type].label + ' แล้ว — ลากย้ายได้เลย';
    return true;
  }
  function downloadSandboxSvg() {
    var res = state.sb.last || sbCompute();
    var svg = buildSandboxSvg(state.sb, res);
    var blob = new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + svg], { type: 'image/svg+xml;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = 'sovereign-land-sandbox.svg';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  /* ═══════════════ 12. สลับ 3 หน้า (Mode Hub → Auto → Sandbox) ═══════════════ */
  var SCREENS = { mode: 'screenMode', auto: 'screenAuto', sandbox: 'screenSandbox' };
  var currentScreen = 'mode';
  function applyScreen(name) {
    if (!SCREENS[name]) name = 'mode';
    currentScreen = name;
    Object.keys(SCREENS).forEach(function (k) { el(SCREENS[k]).hidden = k !== name; });
    document.body.setAttribute('data-screen', name);
    Array.prototype.forEach.call(document.querySelectorAll('#flowNav [data-go]'), function (b) {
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
    if (SCREENS[h]) {
      if (h === 'sandbox' && !state.sb.initialized) sbStartBlank();
      applyScreen(h);
    } else applyScreen('mode');
  }

  window.__land__ = {
    computePlan: computePlan, traceWorld: traceWorld, buildPlanSvg: buildPlanSvg, buildWaterChart: buildWaterChart,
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
      seedFromPlan: sbSeedFromPlan, startBlank: sbStartBlank, render: renderSandbox,
      setSize: function (w, h) { sbSetSize(w, h); renderSandbox(); },
      dropAt: sbDropAt, download: downloadSandboxSvg
    },
    goScreen: goScreen,
    currentScreen: function () { return currentScreen; }
  };

  /* ═══════════════ 13. ผูกอีเวนต์ทั้งหมด ═══════════════ */
  var libDrag = null, libSuppressClick = false, sbDrag = null, suppressSbClick = false;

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
      setTab('size'); syncChips(); updateSizeHint(); generate();
    });
    el('dlSvg').addEventListener('click', downloadSvg);
    el('printBtn').addEventListener('click', function () { window.print(); });

    /* ---- แถบสลับ 3 หน้า + ปุ่มเชื่อมต่อ ---- */
    Array.prototype.forEach.call(document.querySelectorAll('#flowNav [data-go]'), function (b) {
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

    /* ---- หน้า 3: ลากย้ายโมดูลบนผัง + คลิกวาง ---- */
    var wrap = el('sbWrap');
    wrap.addEventListener('pointerdown', function (ev) {
      if (ev.button != null && ev.button !== 0) return;
      var sb = state.sb;
      var g = ev.target && ev.target.closest ? ev.target.closest('[data-mid]') : null;
      if (!g) return;
      var id = g.getAttribute('data-mid'), m = sbModuleById(id);
      if (!m) return;
      sb.selected = id; sb.pending = null;
      var q = sbCanvasClientToWorld(ev.clientX, ev.clientY);
      sbDrag = { id: id, pid: ev.pointerId, ox: m.x - (q ? q.x : m.x), oy: m.y - (q ? q.y : m.y), moved: false };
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
      var d = sbDrag; sbDrag = null;
      try { wrap.releasePointerCapture(d.pid); } catch (e) { /* ignore */ }
      if (d.moved) {
        suppressSbClick = true; setTimeout(function () { suppressSbClick = false; }, 140);
        var m = sbModuleById(d.id);
        el('sbMsg').textContent = m ? ('ย้าย ' + SB_TYPES[m.type].label + ' แล้ว — เส้นชั้นความสูงกับทางน้ำไหลคำนวณใหม่ทันที') : '';
      }
    }
    wrap.addEventListener('pointerup', sbEndDrag);
    wrap.addEventListener('pointercancel', function (ev) {
      if (!sbDrag) return;
      try { wrap.releasePointerCapture(sbDrag.pid); } catch (e) { /* ignore */ }
      sbDrag = null;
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
      if (sbRemoveSelected()) { renderSandbox(); el('sbMsg').textContent = 'ลบโมดูลที่เลือกแล้ว'; }
    });
    el('sbClear').addEventListener('click', function () {
      var sb = state.sb;
      sb.modules = []; sb.nextId = 1; sb.selected = null; sb.pending = null;
      renderSandbox();
      el('sbMsg').textContent = 'ล้างโมดูลทั้งหมดแล้ว — เริ่มลากวางใหม่ได้เลย';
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
    el('sbPrint').addEventListener('click', function () { window.print(); });

    /* ---- ค่าเริ่มต้น + หน้าเริ่มต้น ---- */
    setTab('size'); syncChips(); updateSizeHint(); renderTrace(); generate();
    sbSyncToggles(); sbSyncSizeInputs();
    var h0 = (location.hash || '').replace('#', '');
    if (h0 === 'auto') goScreen('auto', { replace: true, noScroll: true });
    else if (h0 === 'sandbox') goScreen('sandbox', { blank: true, replace: true, noScroll: true });
    else goScreen('mode', { replace: true, noScroll: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
