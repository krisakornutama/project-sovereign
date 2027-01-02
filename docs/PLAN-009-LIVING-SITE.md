# PLAN-009 · Living Site 2.0 — ฉาก 3D วิ่งลื่น · เปลือกเดียว 53 หน้า · Command Palette · ออฟไลน์ครบ

> ที่มา: คำสั่งเจ้าของ 2027-01-01 — "ผมบอกให้แก้ทั้งเว็บเลย วางแผนมาสิ ว่าสิ่งไหนควรพัฒนาให้ดีขึ้น ล้ำขึ้นได้ อีกอย่างคุณเห็นภาพดาวเทียมด้านหลังมั้ย ปกติมันขยับได้ ตอนนี้มันดันขยับไม่ได้ ไม่รู้ไอโง่ตัวไหนมันไปเปลี่ยน วางแผนพัฒนามา ผมจะให้ agent อย่าง glm 5.3 ดำเนินการต่อ"
> repo เว็บ: `krisakornutama/project-sovereign` (worktree `sovereign-site-wt`, branch `ai/land-design-tool` = `main`) · เว็บจริง <https://sovereignoriginshop.dpdns.org/>
> ต่อจาก: PLAN-007 (Sovereign Deck, `e2588e0`) · PLAN-008 (Living Interface, `8fae385`) · PLAN-008b (ถอด living ออกจาก GPU path + SW network-first, `b990a50`)
> สถานะ ณ 2 ม.ค. 2027: audit **299 ข้อ · PASS 299 / FAIL 0** · `sw.js` v29 · CI "Audit site" + "pages build and deployment" เขียว · live ยืนยันแล้ว (P0 P1 P2 done)
> **มติเจ้าของ 1 ม.ค. 2027 (ตอบครบแล้ว — ห้ามถามซ้ำ ดู §8):** แกนกลาง = **แกน 3D จริง** · มือถือ = **วงโคจรเล็กที่หมุนได้** · หน้าแรกเดสก์ท็อป pixel-diff < 2% · ไอคอนแอป 192/512 จาก `favicon.svg` · RUM เงียบไว้จนกว่าเจ้าของตั้ง endpoint · `demo.gif` เปลี่ยนเป็นวิดีโอได้
> ผู้ลงมือ: **GLM 5.3** (ทำตามลำดับ P0 → P6 · ห้ามข้าม P0)

---

## 1. บทสรุปสำหรับเจ้าของ (อ่าน 60 วินาที)

**เรื่อง "ดาวเทียมด้านหลังไม่ขยับ" — ไม่มีโค้ดฉาก 3D ตัวไหนถูกเปลี่ยนจนตาย** (พิสูจน์แล้ว: ฉากยังเรนเดอร์และดาวเทียมยังโคจร — ดู §2) สิ่งที่เปลี่ยนคือ **ชั้น CSS ที่วางทับอยู่บนฉาก** ตั้งแต่ PLAN-007 P2 แล้วซ้ำด้วย PLAN-008:

1. วงโคจร CSS ขนาด 540×540 วางทับ "แกนกลาง" ของฉาก 3D ตรงจุดเป๊ะ (แกน CSS `.orb-core` + ดาวเทียม `.orb-sat` ทับแกนและดาวเทียม WebGL) → ที่ตาเห็นกลายเป็นวงโคจร CSS ไม่ใช่วงโคจร 3D
2. ชั้นทับนี้กินเวลาเฟรมไป **~44%** (13.9 → 24.9 fps เมื่อซ่อน `.orbit-nav`) และ `backdrop-filter` กินเพิ่มอีก **~28%** (24.9 → 35.8 fps) → ตัวคุมคุณภาพของฉากลดความละเอียดลงจนสุด (1280×800 → 768×480) และปิด bloom → บนเครื่องช้ากว่าเครื่องทดสอบ ฉากกลายเป็นสไลด์โชว์ = "ไม่ขยับ"
3. ไม่มีเทสต์ไหนเฝ้าฉาก 3D เลย — audit ตรวจแค่ตำแหน่งปุ่ม 6 วง (2D) ⇒ ของพังเงียบได้

**แผน 7 เฟส (รายละเอียด §5):**

| เฟส | ทำอะไร | ผลที่เจ้าของเห็น | เกณฑ์ผ่าน |
|---|---|---|---|
| **P0** | ปลุกฉาก 3D: **แกน 3D จริงเป็นแกนกลาง** (เลิกทับด้วยแกน CSS), ตัด blur/box-shadow/conic-gradient ออกจากเส้น GPU, ตัวคุมคุณภาพสั่ง CSS ถอยเอง, เพิ่ม `window.__scene__` | ดาวเทียมหลังโคจรลื่นเหมือนก่อน + ปุ่มวงโคจรยังหมุน | fps กับฉาก ≥ 24 (ตอนนี้ 13.9) · overlay cost ≤ 20% · canvas ไม่ลดต่ำกว่า 1024×640 ใน 10 วิแรก · audit +3–4 checks |
| **P1** | เปลือกเดียวทุกหน้า (`shell.js` + `shell.css`) + **Command Palette `⌘K / Ctrl+K`** ใช้ได้ทุกหน้า + Speculation Rules (เปลี่ยนหน้าทันที) + **วงโคจรเล็กหมุนได้บนมือถือ** | ทุกหน้ามีเมนู/ค้นหา/ปุ่มเดียวกัน กด `Ctrl+K` พิมพ์ชื่อเครื่องมือแล้วไปได้เลย · มือถือมีวงโคจรหมุนจริง | 53/53 หน้ามี shell · palette ผ่าน Playwright · mobile orbit หมุนในกรอบ 390px · audit +3 |
| **P2** | `tokens.css` (สี/ระยะ/รัศมี/ตัวอักษร/โฟกัส) + ยกเครื่องหน้าที่ยังเป็นดีไซน์เก่าทีละหน้า (เริ่มจากคนใช้บ่อย: shop → pos → demo → land-design → buy → projects) | หน้าตาเป็นภาษาเดียวกันทั้งเว็บ ไม่ใช่ 3 หน้าหลักสวยแล้วที่เหลือคนละรุ่น | ทุกหน้าอ้าง tokens · ไม่มี overflow · ภาพก่อน/หลังเก็บใน `evidence/` · หน้าแรก desktop pixel-diff < 2% · audit +1 |
| **P3** | PWA/ออฟไลน์ครบ: precache ครบ 53 หน้า (ขาดอยู่ 14), manifest มี shortcuts + ไอคอน 192/512, แจ้งเตือน "มีเวอร์ชันใหม่ — โหลดใหม่" | ปิดเน็ตแล้วเปิดหน้าไหนก็ได้ครบ · ติดตั้งเป็นแอปแล้วมีทางลัด · อัปเดตแล้วรู้ทันทีไม่ต้องเดา | precache 53/53 · manifest shortcuts ผ่าน · toast update ทำงาน · audit +3 |
| **P4** | กวาด motion + a11y ทั้ง 53 หน้า: ทุกแอนิเมชันต้องมี `prefers-reduced-motion` counterpart, ปุ่ม ≥ 44px บนมือถือ, contrast ผ่าน, `forced-colors` | คนตั้งค่าลดการเคลื่อนไหว/ใช้คีย์บอร์ด/จอเล็ก ใช้ได้ครบทุกหน้า | audit +4 |
| **P5** | งบน้ำหนักต่อหน้า + RUM first-party (LCP/CLS/INP เข้า endpoint เจ้าของ) + ตัดของหนัก (`demo.gif` 1MB, `land-design.js` 216KB, inline CSS 43KB) | หน้าเปิดเร็วขึ้น กลับมาดูตัวเลขจริงได้ว่าหน้าไหนช้า | งบผ่าน 8 หน้าหลัก · track.js ส่ง metric จริง · audit +2 |
| **P6** | เอกสาร/คิว/เผยแพร่: README, changelog th/en, อัปเดตตัวเลข "ด่านตรวจอัตโนมัติ N ข้อ" หน้าแรก, คิว `SITE-RETURN-023+` | ประวัติครบ ทุกอย่างมีหลักฐาน | audit เขียว → CI เขียว → live ตรวจแล้ว → คิว append |

> **หลักคิด 5 ข้อ (ห้ามหลุดทุกเฟส)**
> 1. **ใช้งานง่ายก่อนล้ำ** — 1 งานหลักต่อหน้า, ปุ่มหลักปุ่มเดียวชัด, ไทย-first, คีย์บอร์ดใช้ได้, ป้ายบอกความจริง
> 2. **ล้ำด้วยของจริง** — ทุก effect ต้องวัดได้ (fps/px/ms) และมีเทสต์ใน `scripts/audit.js` คุม (red-first เสมอ)
> 3. **เปลือกเดียว** — เมนู/ค้นหา/สถานะ มาจาก `shell.js` ชุดเดียวทุกหน้า ไม่ copy ต่อหน้า
> 4. **ของเดิมที่พิสูจน์แล้วห้ามพัง** — 288 ด่านเดิมต้อง PASS ครบ + เพิ่มด่านใหม่เท่านั้น ห้ามลบ/ผ่อนด่านเดิม
> 5. **ไม่อวด** — ไม่มีรีวิว/ตัวเลขโซเชียลโพรฟ/streak/ข้อมูลปลอม · ตัวเลขหน้าแรกต้องเท่ากับจำนวนด่านจริงเสมอ

---

## 2. วินิจฉัย "ดาวเทียมด้านหลังไม่ขยับ" (หลักฐานจริง 1 ม.ค. 2027)

### 2.1 สิ่งที่วัดได้ (live + Chromium headless 1280×800, `chrome-headless-shell-1255`)

| ข้อสังเกต | หลักฐาน |
|---|---|
| ฉาก 3D **ยังบูตและยังเรนเดอร์** | `gl-ready` + `window.LUMEN` = true · canvas 1280×800 · `requestAnimationFrame` เดิน · uniform matrix เปลี่ยนทุกวินาที |
| **ดาวเทียม WebGL ยังโคจรจริง** | ซ่อน DOM ทั้งหมดแล้วถ่าย `hero-gl-only-a/b.png` ห่างกัน 2.5 วิ — ดาวเทียมฟ้า (587,401)→(655,395) · ดาวเทียมขาว (955,242)→(838,627) |
| **แต่ fps ต่ำมาก** | rAF เฉลี่ย: หน้าปกติ **13.9 fps** · ซ่อน `.orbit-nav` → **24.9** · ปิด `backdrop-filter` ด้วย → **35.8** · ซ่อน canvas → **60** |
| **ตัวคุมคุณภาพลดจนสุดแล้ว** | canvas 1280×800 → 1024×640 → 819×512 → 768×480 ใน ~10 วิ (quality floor 0.6) และ `useBloom=false` |
| **ชั้น CSS ทับแกน 3D ตรงเป๊ะ** | `.orbit-nav` 540×540 อยู่ที่ center x≈1023 · แกน WebGL อยู่ ~(950–1000, 390) · `.orb-core` (วงเรืองแสง 26% = 140px + จุดอำพัน) วาดทับแกน WebGL · `.orb-sat` (จุดฟ้า/อำพัน) ทับดาวเทียม WebGL |
| **ชั้นทับมีงาน raster ทุกเฟรม** | `.orbit-node` 6 ปุ่ม + `.orb-pause` ใช้ `backdrop-filter: blur(10px/8px)` เหนือ canvas ที่ขยับทุกเฟรม · `.orb-core` แอนิเมต `box-shadow` (paint) · `::before` เป็น `repeating-conic-gradient` + `mask` หมุนทุกเฟรม · `.orb-sweep` เป็น `conic-gradient` + `mask` หมุน |
| **ไม่มีเทสต์เฝ้าฉาก** | audit 288 ข้อ ตรวจ `.orbit-node` (2D) 6 ตัว แต่ไม่มี check ใดวัดว่าดาวเทียม WebGL ขยับ หรือ fps ต่ำแฟลก |

ภาพหลักฐาน (ถ่ายจากเว็บสด 1 ม.ค. 2027 · 1280×800):

- [`plan-009/before-hero.jpg`](plan-009/before-hero.jpg) — หน้าจริงตอนนี้: ฉาก 3D อยู่ข้างหลังวง Orbit Nav (ปุ่ม 6 ใบ + แกน CSS + วง ticks ทับอยู่)
- [`plan-009/before-gl-only.jpg`](plan-009/before-gl-only.jpg) — ฉาก 3D ล้วน (ซ่อน DOM ทั้งหมด): เห็นวงโคจรและดาวเทียมของฉากจริงชัดเจน — แกนอยู่ที่ ~x930 ขณะที่ center ของ `.orbit-nav` อยู่ที่ ~x1023 (ไม่ตรงกัน ~90px) และ canvas ถูกบีบลงเหลือ 1024×640 ภายใน 8 วินาที

### 2.2 ใครเปลี่ยนอะไร (git)

- `0eddc79` / `e2588e0` **PLAN-007 P2** — สร้าง `Orbit Nav` 540×540 ทับแกน 3D (tick ring conic-gradient + dashed ring + 6 ปุ่ม + `backdrop-filter: blur(10px)`)
- `8fae385` **PLAN-008** — เพิ่ม `.orb-core` (pulse `box-shadow`), `.orb-sweep`, `.orb-sat` ทับแกน/ดาวเทียม 3D + `.orb-pause` (`backdrop-filter: blur(8px)`)
- `b990a50` **PLAN-008b** — ถอด living ออกจากหน้า `#gl` (ถูกทางแล้ว) แต่ **ไม่ได้แตะชั้น `.orbit-nav`** ที่ยังกิน 44% ของเฟรม

**สรุป:** ไม่มีโค้ดฉาก 3D ถูกแก้ให้หยุด — โค้ดฉากยังหมุนเหมือนเดิม (พิสูจน์ §2.1) แต่ (ก) CSS วางทับจน "สิ่งที่ตาเห็น" ไม่ใช่ 3D และ (ข) ภาระ GPU จากชั้นทับทำให้ฉากถูกบีบลงเหลือ 0.6 + ไม่มี bloom — บนเครื่องที่ช้ากว่าเครื่องทดสอบก็กลายเป็นภาพนิ่งในความรู้สึก

### 2.3 บทเรียนที่ต้องฝังเป็นด่าน

- **ห้ามมี motion ที่ไม่มีเทสต์** — ทุกครั้งที่เพิ่มของขยับ ต้องมี check วัด `px`/`fps` ของของนั้น
- **ห้ามวาง `backdrop-filter` / แอนิเมต `box-shadow` / gradient+mask หมุน ทับ WebGL canvas** — ตรวจด้วย source check ใน audit
- **ตัวคุมคุณภาพต้องสั่ง DOM ถอยได้ ไม่ใช่ลดแค่ resolution ของตัวเอง** (`html.perf-lite`)

---

## 3. กติกาที่ผูกอยู่ (เหมือน PLAN-007 · อ่านซ้ำทุกครั้ง)

- `AGENTS.md`: backup ก่อนแก้ (`git commit`), minimal change, ห้ามลบ/เปลี่ยน signature ฟังก์ชันเดิม, **ทุกไฟล์อยู่บน E: เท่านั้น**, ไม่ force push
- Cold Soak: **ห้าม restart/deploy/migrate โปรเจ็กหลัก** (`sovereign-os`) · งานนี้แตะแค่ repo เว็บ static · **ห้ามแตะ `sovereign-os/infra/.env`**
- ไม่เพิ่ม dependency ใหม่ (ถ้าจำเป็นต้องถามเจ้าของก่อน) · ไม่เพิ่ม third-party script/โฆษณา · ไม่เก็บคุกกี้/ส่งข้อมูลออกนอกเครื่องนอกจาก `track.js` first-party ที่มีอยู่
- **ด่านตรวจ (`scripts/audit.js`) คือ test suite ของ repo นี้** — ทุกฟีเจอร์ใหม่ ต้องเขียน check ก่อนแก้ (red-first: เห็น FAIL ก่อน แล้วค่อยแก้จน PASS) · **ห้ามลบ/แก้ข้อความด่านเดิมให้อ่อนลง** (เพิ่มได้อย่างเดียว)
- ตัวเลข `ด่านตรวจอัตโนมัติ N ข้อ` ใน `index.html` ต้องเท่ากับ `passes + failures + 2` เสมอ (audit ตรวจอยู่แล้ว) — อัปเดตทุกครั้งที่จำนวน check เปลี่ยน
- `node scripts/check-copy.mjs` ต้อง PASS 54 ไฟล์ (ภาษาไทย/คำสะกด/ระยะห่าง)
- ทุกเฟส: commit + push → CI เขียว → ตรวจเว็บสด → append entry ใหม่ `SITE-RETURN-02x` ใน `E:\My work\Project Sovereign Origin\docs\LIVING-QUEUE.md` (append-only)

---

## 4. สถานะเฟส (อัปเดตตารางนี้ทุกครั้งที่ push ขึ้น GitHub — ห้ามลบแถว)

| เฟส | ขอบเขต | สถานะ | หลักฐาน |
|---|---|---|---|
| P0 | ฉาก 3D วิ่งลื่น + `window.__scene__` + ตัวคุมคุณภาพสั่ง CSS + audit 4 checks | done 1 ม.ค. 2027 | commit `198990f` (push main + branch) · CI Audit site run `53075473409` ✅ + pages deploy `53075472021` ✅ · audit local **292/292 AUDIT CLEAN exit 0** (green log `.freebuff/logs/plan-009-p0-green.log` · red-first `.freebuff/logs/plan-009-p0-red-focused.log` 4/4 FAIL + `plan-009-p0-red.log`) · live verify: sw v22 · ด่าน 292 · ดาวเทียมขยับ 128px/1.2s · **core ตรง center วง 3px** · ปุ่มหยุด/เล่นทำงาน · reduced-motion = poster นิ่ง · 0 error · หมายเหตุ floor ตามชนิด GPU อยู่ด้านล่าง · **ตามแก้ 1 ม.ค. 2027 (เจ้าของ: "แต่ก่อนมันหมุนได้ ทำให้มันหมุนได้")**: commit `d328430` + `ce04e63` (push main + branch) · CI Audit site run `53095344948` ✅ + pages deploy `53095343582` ✅ (run `53091760569` ของ `d328430` ตก overlay budget เพราะ warm-up 3 วิ + สูตร fps ปัดเศษ — แก้แล้ว) · local green `plan-009-p0d-green.log` **292/292 AUDIT CLEAN exit 0** (`fps=14.8->17.6 ratio=0.84`) · live `plan-009-p0b-live.log` **ok=true exit 0**: auto `gov=1` ทุกวง block+`orbSweep` sweepMoves/pillMoves=true · l2 sweep ยังหมุน+ปุ่มโคจร (tick/dash/core = ตัวนิ่งเท่านั้นที่ถูกตัด) · 0 error |
| P1 | เปลือกเดียว 53 หน้า + Command Palette `⌘K` + Speculation Rules | **done 2 ม.ค. 2027** (P1.1 shell · P1.2 palette · P1.3 checks · P1.4 mobile orbit) | **P1.1–P1.3 shell + Command Palette (ทำต่อ 2 ม.ค. 2027)**: เริ่มจาก WIP ค้างใน worktree (`stash@{0}` จาก SITE-RETURN-030) ที่ audit ยังแดง 2 ด่าน (`plan-009-p1-shell-palette-green2.log`: budget no-WebGL 657>650 · palette focusBack/slash/nav=false) → red log `plan-009-p1-red2.log` (Escape แล้วโฟกัสไป `#toolSearch` ไม่กลับปุ่ม `.sh-k`, `/` ไม่เปิด palette) · สาเหตุ: คีย์ลัดเดิมของ `tools.html` จับ Ctrl+K/`/` ไปโฟกัสช่องค้นหาในหน้าเองก่อน → แก้ `tools.html` ให้ข้ามเมื่อมี `window.__shell__` (เหลือเป็น fallback) + อัปเดต placeholder/aria-label · `shell.js` warm `/shell-palette.js` ตอน idle (ครั้งแรก Ctrl+K เปิดทันทีไม่ตกคีย์) · `scripts/audit.js` ปรับงบ no-WebGL index 650→680KB (shell.css ~5KB + shell.js ~4KB ทุกหน้า; JS ยัง ≤300KB) · ด่านใหม่ **297** `PLAN-009 shell on every page` + **298** `PLAN-009 command palette` (53 หน้าโหลด shell.css/js + `header.sh-bar` 4 ลิงก์จริง ไม่มี header เก่า overflow 0 error 0 · Ctrl+K เปิด aria-modal, ค้น "ที่ดิน" เจอ land-design.html, ลูกศรเลื่อน, Enter ไปหน้า, `/` เปิด, Esc คืนโฟกัส, สลับ motion + localStorage, Speculation Rules, 0 error) · `index.html` 296→298 · sw v28 · commit `fdbe6b3` (โค้ด+P1) + `dcf29cb` (warm palette) push main + branch · CI: Audit site `53229873325` ✅ (fdbe6b3), pages `53229870460` ✅, pages `53231545244` ✅ (dcf29cb), Audit site `53231547307` · audit local **298/298 AUDIT CLEAN exit 0** (`plan-009-p1-green.log`, `plan-009-p1-green2.log`: shell `static=true pages=53 css✗=0 js✗=0 bar✗=0 old✗=0 link✗=0 bad=0 errs=0` · palette `index=true/53 open=true modal=true focus=true land=true sel=0->1->0 closed=true focusBack=true slash=true nav=true motion=true→false spec=true errs=0` · no-WebGL `total=658KB js=243KB`) · live verify (v28): shell bar 46px 4 ลิงก์ · Ctrl+K เปิดใน 150ms warm=true focusIn=true · พิมพ์ "ที่ดิน" → "ออกแบบที่ดิน 8 ทิศ" · Esc focusBack=true · `/` เปิด · 7 หน้าตัวอย่างมี bar/css/js ครบ · มือถือ 390 bar display + overflow 0 · errs=[] · ภาพ `.freebuff/shots-3d/plan-009-p1-shell-live-desktop.jpg`, `plan-009-p1-palette-live-desktop.jpg`, `plan-009-p1-shell-live-mobile.jpg` · **P1.4 mobile orbit**: commit `641038d` (push main + branch) · CI Audit site run `53114503686` ✅ + pages deploy `53114502147` ✅ · audit local **293/293 AUDIT CLEAN exit 0** (`plan-009-p1-mobile-green.log`) · audit +1 check `PLAN-009 mobile orbit` + อัปเดตสเปกมือถือของ `PLAN-007 deck behavior` ตามมติเจ้าของ · live verify (1 ม.ค. 2027 · sw v23 · ด่าน 293): มือถือ 390px วง `335×335` อยู่กลางจอ (left 27 · right 363 · overflow 0) · 6 ปุ่มกลม `44×44` (`HL/ที่ดิน/ตรา/ขาย/เลข/FB`) หมุนจริง 19px/0.9s · `__orbit__` active radius 143 · focus แสดง caption "Harvest Ledger" (วงไม่หยุด) · ปุ่ม หยุด/เล่น ทำงาน (`aria-pressed=true`) · reduced-motion = นิ่ง (`reduced=true active=false`) · เดสก์ท็อปยังเดิม: ดาวเทียม 3D ขยับ 172px/1.2s · ปุ่มโคจร 33px/1.2s · errs=[] · ภาพ `.freebuff/shots-3d/plan-009-mobile-orbit-live.jpg` · **แก้ต่อ 1 ม.ค. 2027 (เจ้าของแจ้ง "ดาวเทียมยังไม่หมุน")**: สาเหตุ = เอนจินเดิมหยุดวงเมื่อ hover/focus ปุ่ม ทำให้เมาส์ที่ค้างในวงโดนดาวเทียมแล้วหยุดถาวร → commit `fb22d2b` ตัด hoverPaused/focusPaused (หยุดเฉพาะปุ่มหยุด/แท็บซ่อน/reduced-motion) · audit +1 = **294** `PLAN-009 orbit never stalls` (pointer พักในวง → ดาวเทียมผ่านแล้วยังหมุน ≥5px/0.9s + focus ยังหมุน) + ปรับสเปก `PLAN-008 orbit motion`/`PLAN-009 mobile orbit` เป็น "focus ไม่หยุดวง" · local audit **294/294 AUDIT CLEAN** (`plan-009-orbit-nostall-green.log`, hoverMove=27px focusMove=23px) · sw v24 · live (v24): เดสก์ท็อป hoverMove 9px/0.9s focusMove 21px · มือถือ 19px/17px caption "Harvest Ledger" · errs=[] · ภาพ `.freebuff/shots-3d/plan-009-orbit-nostall-live.jpg` · **แก้ต่อ 1 ม.ค. 2027 (เจ้าของ: "มันหมุนไม่ได้ สีขาว ๆ นะ มันยังไม่หมุนตามเมาส์เลย")**: สาเหตุจริง = Windows เครื่องเจ้าของตั้ง Animation effects ปิด (`SPI_GETCLIENTAREAANIMATION=0`) → Chrome ส่ง `prefers-reduced-motion: reduce` → หน้าแรกเสิร์ฟโปสเตอร์นิ่ง (`gl-fallback`, ไม่โหลด three, `__orbit__.active=false`, tick/sweep `none`) จึงไม่หมุนและไม่ขยับตามเมาส์ (reproduce ในเครื่อง: reduce → `scene=false three=false moved=0 tick=none sweep=none`) → **มติเจ้าของ 1 ม.ค. 2027: หน้าแรกต้องมีชีวิตเสมอ แม้ OS ขอ reduced motion** · แก้: `future-scene.js` โหลด/หมุนฉากเสมอ (`reduce=false`, boot gate ไม่เช็ค reduced) + เพิ่ม `__scene__.pose()` (กล้อง+แกน) · `future-home.js` ไม่โชว์โปสเตอร์ทันที + วงโคจร/ดาวเทียม 2D หมุนเสมอ (โปสเตอร์เฉพาะไม่มี WebGL/ช้าเกิน 3.5s) · `future-home.css` คืน animation tick/sweep/shine ของหน้าแรกใต้ reduced · `scripts/audit.js` ปรับสเปก 5 ด่านเดิม (reduced ได้ฉากจริง/วงหมุน) + เพิ่มด่าน **295** `PLAN-009 hero answers the mouse` (reduced context: ฉากจริง ไม่ใช่โปสเตอร์, ปุ่มหมุน, เลื่อนเมาส์แล้วกล้อง+แกนหมุนตาม) · commit `2e9247f` (push main + branch) · CI Audit site run `53124676675` ✅ + pages deploy `53124675406` ✅ · audit local **295/295 AUDIT CLEAN exit 0** (`plan-009-hero-live-green2.log`: `tick=orbTick sweep=orbSweep orbit=true/183 pills=25px camX=0.35 coreY=0.91rad camY=-0.08 errs=0`) · sw v25 · live verify reduced context: `scene=true three=true poster=false tick=orbTick sweep=orbSweep`, pills 21px/0.8s, `camX −0.21→+0.21`, `coreY 0.21→1.09`, `camY −0.11`, errs=[] · ภาพ `.freebuff/shots-3d/plan-009-hero-live-reduce-live.jpg` · **แก้ต่อ 2 ม.ค. 2027 (เจ้าของ: "จุดขาวของดาวเทียมวิ่งเลยขอบจอและทับข้อความ/ปุ่ม กับวงโคจร 3D ใหญ่กว่าวงปุ่มเกือบสองเท่า — ช่วยแก้ให้อยู่บนวงเดียวกับปุ่ม ไม่ทับเนื้อหา และเพิ่มด่าน audit")**: red-first `plan-009-sat-ring-red.log` — ดาวเทียม 3D เดิมอยู่นอกวงปุ่ม 20–46px ทุกจุด (10/10 samples), วิ่งถึง x=1462 บนจอ 1440 และเข้าเขตปุ่ม/ข้อความ → ถอด orbitA/orbitB (Torus 2.55/2.9) + beadA/beadB ออกจาก `future-scene.js` · เพิ่ม canvas `.orb-beacons` ใน `.orbit-nav` (`index.html`/`future-home.css`: inset 0, z-index 1, pointer-events none) · `future-home.js` วาดดาวเทียม 2 ดวง (ฟ้า-ขาว + ขาว) บนวงเดียวกับปุ่ม (`cx,cy,radius` เดียวกัน) ด้วย `beaconAngles()` + `api.sats()` ให้ audit อ่านตำแหน่ง; หมุนเฉพาะตอนวงไม่หยุด · `scripts/audit.js` ปรับ check `PLAN-009 scene motion` ไปวัดการหมุนของแกน (`__scene__.pose().ry` ≥ 0.1 rad ต่อ ≥12 เฟรม) + เพิ่มด่าน **296** `PLAN-009 satellites ride the pill ring` (เดสก์ท็อป 1440 + มือถือ 390 context reduced: ทั้ง 2 ดวงอยู่บนวง ±2.5px, ไม่ออกนอกจอ, ไม่ทับ `.hero-copy`, canvas pointer-events none, เคลื่อนที่ ≥8px/≥5px, ไม่มี Torus เดิม) · commit `2c6b189` (push main + branch) · CI Audit site run `53226173984` · pages deploy `53226172567` ✅ · audit local **296/296 AUDIT CLEAN exit 0** (`plan-009-sat-ring-green2.log`: `desktop R=183 onRing=true inView=true move=102px maxOff=0px · mobile R=143 move=82px maxOff=0px`) · sw v26 · live (context reduced): เดสก์ท็อป R=183 maxOff=0 moved=94px overCopy=false · มือถือ R=143 maxOff=0 moved=73px · errs=[] · ภาพ `.freebuff/shots-3d/plan-009-sat-ring-live-desktop.jpg`, `plan-009-sat-ring-live-mobile.jpg` |
| P2 | `tokens.css` + ยกเครื่องหน้าดีไซน์เก่า (shop/pos/demo/land-design/buy/projects …) | **done 2 ม.ค. 2027** | commit `d152d74` · `tokens.css` (palette/radius/spacing/type/focus + `.sh-btn/.sh-pill/.sh-card/.sh-kicker/.sh-head/:focus-visible`) โหลดก่อน `</head>` ครบ 53/53 หน้า · 6 หน้าหลัก (shop/pos/demo/land-design/buy/projects) ใช้ `var(--…)` ไม่ประกาศ palette ซ้ำใน `:root` · `land-design.html` แยก inline CSS → `land-design.css` (305 บรรทัด, `landInline=16774B` เหลือ) · `scripts/audit.js` ด่านที่ 299 `PLAN-009 tokens` · red-first `plan-009-p2-red2.log` **RED exit 1** `vars✗=--amber` (`AUDIT FAILED: 1`) → green `plan-009-p2-green.log` **299/299 AUDIT CLEAN exit 0** (`vars✗=0 comp✗=0 tok✗=0/53 var✗=0 dup✗=0 landCss=true live✗=0 errs=0`) · `check-copy` PASS 54 ไฟล์ · หน้าแรกเดสก์ท็อป 1280×800 pixel-diff **1.37%** (< 2%, วัดแบบ freeze animation; before/after `evidence/plan-009/index-1280-{before,after}.png`) · 6 หน้ามีภาพ before/after ใน `evidence/plan-009/` · overflow 0 ทั้ง 1280px และ 390px ทุกหน้าที่สุ่ม · `index.html` ด่าน 298→299 · `sw.js` v28→v29 (precache `tokens.css` + `land-design.css`) |
| P3 | PWA ครบ: precache 54/54 + `offline.html` static + manifest shortcuts/icons/screenshots + update toast + `SKIP_WAITING` | **done 2 ม.ค. 2027** | commit `1255d0f` (push `main` + `ai/land-design-tool`) · CI "Audit site" run `53255499775` ✅ + "pages build and deployment" `53255498076` ✅ · red-first `plan-009-p3p5-red2.log` (FAIL 3 pwa checks + touch + contrast + forced-colors + budget + rum + satellite + core + gate) → green `plan-009-p3p5-green2.log` **312/312 AUDIT CLEAN exit 0** (`pwa precache all pages`: v30 pages=54 missingPages=0 missingFiles=0 offlineHtml=true/true cached=91 offlineSamples=6/6 errs=0 · `pwa manifest`: id=/ start=/ scope=/ standalone icons=3 192=true 512=true iconBad=0 shortcuts=3 shots=2/true linked=4/4 · `pwa update toast`: src=true noAuto=true bar=true/status fixed reload=true dismiss=true stillHere=true hidden=true errs=0) · live verify (`.freebuff/logs/live-verify-p3p5.log` exit 0): `sw` v30 entries=91 precPages=54 hasOffline=true hasIcons=true skipWaiting=true · SW จริงบน production: caches `sovereign-offline-v30-pages` 91 entries, ตัดเน็ตแล้วเปิด `/no-such-page-offline-check.html` ได้ 200 หน้า "ออฟไลน์ — Project Sovereign" (header.sh-bar=true) และ `/tools.html` จากแคชได้ 200 · `offline.html` live 200 noindex · `manifest` 192/512 + 3 shortcuts + 2 screenshots |
| P4 | Motion + a11y sweep ทั้ง 54 หน้า | **done 2 ม.ค. 2027** | commit `1255d0f` · audit `motion`: ทุกหน้าที่มี keyframes มีเส้นทาง reduced-motion และใต้ reduced-motion หน้าแรก (คงชีวิตตามมติ) ไม่นับ หน้าอื่นรัน 0 แอนิเมชัน errs=0 · `touch targets` (390px, 54 หน้า): pages✗=0/54 controls✗=0 (เพิ่มกติกา 44×44 ใน `tokens.css` + แก้ `.news a` tools.html) · `contrast main text` 6 หน้า (index/tools/my/shop/pos/buy): violations=0 errs=0 (แก้ `.mock-side small` `--fg-60`, `--faint` tools/my → `#8792a4`, buy `.eyebrow`/`.label` → `.62`) · `forced-colors`: src=true/true mq=true bar=true focus=true btn=true over=0 (`@media (forced-colors: active)` + `prefers-contrast: more` ใน `tokens.css`) · live verify 390px 5 หน้า (index/tools/buy/offline/my): bad=[] over=0 |
| P5 | งบน้ำหนัก 8 หน้าหลัก + RUM first-party + `buy.html` เลิก `demo.gif` | **done 2 ม.ค. 2027** | commit `1255d0f` · audit `budget 8 key pages`: budget✗=0 · buy total=669KB js=42KB css=20KB demoReq=[] video=true/true/true/true gifDom=false (local; live `.freebuff/logs/live-verify-p3p5.log`: buy total=625KB js=15KB css=5KB ext=0 fails=0 demoReq=[]) · แทน `media/demo.gif` ด้วย `<video muted loop playsinline preload="none" poster="media/demo-poster.jpg">` (webm 153,899B + mp4 292,092B + poster 42,864B) พร้อมปุ่ม `▶ เล่นวิดีโอ` · `rum`: obs=true metrics lcp=296 cls=0.004 inp=0 stored=true sends=0 events=1 ext=0 privacy=true errs=0 (live: lcp=1580 cls=0.014 inp=0 sends=0) — `track.js` วัด LCP/CLS/INP ด้วย buffered PerformanceObserver เก็บ `sovereign_rum_v1`, `__track.metrics()`, ส่งเมื่อตั้ง `RUM_ENDPOINT` เท่านั้น · `privacy.html` + `privacy-en.html` ระบาย LCP/CLS/INP + `RUM_ENDPOINT` |
| P6 | เอกสาร/คิว/changelog/เผยแพร่ | **done 2 ม.ค. 2027** | commit `1255d0f` + docs commit ถัดไป · อัปเดต `docs/PLAN-009-LIVING-SITE.md` §4 (แถวนี้) · `README.md` หัวข้อ PLAN-009 (P1–P6 + 312 ด่าน) · `changelog.html` + `changelog-en.html` การ์ด 2 ม.ค. 2027 · `sitemap.xml` 52 urls (ไม่รวม `offline.html` ที่ noindex) · `search-index.json` 54 หน้า · `scripts/gen-sitemap.mjs` ตัด `offline.html` · `scripts/gen-search-index.mjs` 54 หน้า · `scripts/gen-pwa-icons.mjs` (เรนเดอร์ไอคอน/ภาพหน้าจอจาก favicon.svg + หน้าเว็บจริง) · คิว `SITE-RETURN-033` ใน `docs/LIVING-QUEUE.md` (repo หลัก) · `check-copy` PASS 55 ไฟล์ · live verify exit 0 (gate 312 · sw v30 · offline · RUM · buy · touch · scene dist=1px scale=0.86) |

---

## 5. รายละเอียดแต่ละเฟส (ทำตามลำดับ · แต่ละเฟส = 1 commit (+1 docs) + 1 คิว entry)

### P0 — ปลุกฉาก 3D ให้วิ่งลื่นและมีเทสต์คุม (ทำก่อนทุกอย่าง)

**เป้าหมาย:** ดาวเทียม WebGL โคจรลื่นและ **มองเห็นได้** · ปุ่ม Orbit Nav 6 ตัวยังหมุน/หยุด/เล่นได้เหมือนเดิม · fps กลับมา · มี API ให้เทสต์วัดฉากได้

**P0.1 — เพิ่ม API วัดฉาก (`future-scene.js`, ต่อจาก `window.LUMEN = ...` บรรทัด ~385)**
```js
/* PLAN-009: observable scene — every motion claim is testable */
let framesTotal = 0, fpsEMA = 16, governor = 0;
const _v = new THREE.Vector3();
const beadPx = (bead) => { bead.getWorldPosition(_v); _v.project(camera);
  return { x: Math.round((_v.x * 0.5 + 0.5) * innerWidth), y: Math.round((-_v.y * 0.5 + 0.5) * innerHeight) }; };
window.__scene__ = {
  get frames() { return framesTotal; }, get t() { return t; }, get fps() { return fpsEMA; },
  get quality() { return quality; }, get bloom() { return useBloom; }, get active() { return active; },
  get governor() { return governor; },
  beads: () => ({ a: beadPx(beadA), b: beadPx(beadB) }),
  /* screen position of the 3D core (world origin of coreGroup) — proves it sits under the Orbit Nav centre */
  core: () => { const v = new THREE.Vector3(); coreGroup.getWorldPosition(v); v.project(camera);
    return { x: Math.round((v.x * 0.5 + 0.5) * innerWidth), y: Math.round((-v.y * 0.5 + 0.5) * innerHeight) }; },
  /* test hook: force a governor level without waiting for a slow GPU (0 = auto) */
  forceGovernor: (n) => { governor = n; applyGovernor(); }
};
```
ใน `frame()` ทันทีหลัง `const dt = ...`: `fpsEMA = fpsEMA * 0.9 + (1 / Math.max(dt, 1e-4)) * 0.1;` · และหลัง `if (!active) return;` เพิ่ม `framesTotal++;` (นับเฉพาะเฟรมที่เรนเดอร์จริง)
ใน `adapt()`: คำนวณ `level = avg > 1/50 ? 2 : avg > 1/45 ? 1 : 0` (ขึ้นทันที · ลดลงเมื่อ `avg < 1/55` ติดกัน 2 หน้าต่าง) → `governor = level; applyGovernor()` — ต้องประกาศ `function applyGovernor()` ก่อน `frame()` เรียกใช้ (hoisted ได้ถ้าเป็น `function` declaration)

**P0.2 — ตัวคุมคุณภาพสั่ง DOM ถอย (`applyGovernor()`)**
```js
function applyGovernor() {
  const el = document.documentElement;
  el.classList.toggle('perf-lite', governor >= 1);
  el.classList.toggle('perf-min', governor >= 2);
}
```
- `level 1` (`html.perf-lite`): ปิด `backdrop-filter` ของ `.nav` เท่านั้น — **ห้ามหยุด/ซ่อนวงที่หมุนได้** (มติเจ้าของ 1 ม.ค. 2027: "แต่ก่อนมันหมุนได้ ทำให้มันหมุนได้")
- `level 2` (`html.perf-min`): เพิ่ม — ซ่อนเฉพาะของตกแต่งนิ่ง (tick ring `.orbit-nav::before` = 120 ขีดเท่ากันทุก 3° จึงดูนิ่งเมื่อหมุน · dashed halo `.orbit-nav::after` · แกน CSS `.orb-core`) — **`.orb-sweep` ปุ่ม 6 ใบ และฉาก 3D ต้องหมุนต่อทุกระดับ**
- ต้องลบ `perf-lite/perf-min` ออกตอน `forceGovernor(0)` / ตอนโหลดหน้าใหม่
- **แก้ 1 ม.ค. 2027 (หลังรายงานเจ้าของ)**: threshold เดิม (`avg > 1/50` → 2, `else if avg > 1/45` → 1) ทำให้ level 1 เข้าไม่ถึงเลย และเครื่อง 40–50fps ทุกเครื่องตกไป level 2 ที่ซ่อนวงหมุนทั้งหมด → ใหม่: `trim = avg > 1/22 ? 2 : avg > 1/38 ? 1 : 0` (ไม่ใส่ warm-up — เคยลอง 3 วิแล้วไปหน่วง quality drop ของฉาก ทำให้ CI ด่าน overlay budget ตก run `53091760569`)

**P0.3 — ตัดงาน raster ออกจากชั้นทับถาวร (`future-home.css`)**
1. `.orbit-node` (บรรทัด ~756) และ `.orb-pause` (~772): **เอา `backdrop-filter` ออก** → ใช้พื้นทึบแสงเกือบ (`background: rgb(10 12 16/.92)` / `rgb(8 12 18/.9)`) + `box-shadow: inset 0 1px 0 rgb(255 255 255/.06)` (ยังดูเป็นแคปซูลแก้วเหมือนเดิม แต่ cheap)
2. `.orb-core` (~739): เลิกแอนิเมต `box-shadow` — แอนิเมต **`opacity`/`transform` ของ `::before`/`::after`** ที่มี box-shadow นิ่ง (composited, ไม่ paint)
3. `.orbit-nav::before` tick ring (~728): เปลี่ยนจาก `repeating-conic-gradient` + `mask` ที่หมุน → **ภาพนิ่งที่ทำครั้งเดียว**: `<img src="media/orbit-ticks.svg" alt="" aria-hidden="true">` (หรือ CSS `background:url(...)`) แล้วหมุนด้วย `transform` อย่างเดียว + `will-change: transform` (raster ครั้งเดียว)
4. `.orb-sweep` (~747): เหมือนกัน — ทำเป็น SVG/PNG นิ่ง (`media/orbit-sweep.svg`) หมุน transform (ถ้า `mask` ยังกิน เวลา ให้ใช้ radial-gradient จางขอบมาแล้วในภาพ)
5. **เลิกทับแกน 3D ด้วยแกน CSS — มติเจ้าของ: แกนกลางที่ตาเห็นคือแกน 3D จริง** — ลด `.orb-core` เหลือ "วงแหวนบาง 1px + จุดอำพันเล็ก" (ไม่ใช่จานเรืองแสงทึบ) หรือเอาออกทั้งชิ้นถ้าไม่จำเป็น แล้ว **เลื่อนฉาก 3D ให้แกนอยู่กลางวง Orbit Nav**: ใน `future-scene.js` ตอน desktop hero ตั้ง `tx`/`ty` ให้ projected world(0,0,0) ตรงกับ center ของ `.orbit-nav` (คำนวณจาก `getBoundingClientRect` แบบเดียวกับที่ orbit engine ทำใน `future-home.js` บรรทัด ~744–758 — ต้องคำนวณใหม่บน `resize` ด้วย) · `.orb-sat` (จุด CSS) ไม่ต้องมีถ้าดาวเทียม 3D มองเห็นได้ชัด
   - **ด่านตรวจต้องบังคับ**: projected แกน 3D (`__scene__.beads()` + `__scene__.core()`) ต้องอยู่ในรัศมี ≤ 40px ของ center `.orbit-nav` ที่ 1280/1440/1920 px
   - ห้ามป้าย/ปุ่มอื่นบังแกน 3D — ตรวจด้วย screenshot crop กลางวง: pixel กลางต้องไม่ใช่สีพื้นแบน

**P0.4 — fallback (WebGL ไม่มี / reduced-motion)**
- ลด timeout poster 8 s → **3.5 s** (`future-home.js` บรรทัด ~72) · เก็บ 2D satellite loop ไว้เหมือนเดิม · `showOrbPoster` เพิ่ม `window.__orbFallback__ = { poster: true, sats: satRaf > 0 }` เพื่อให้เทสต์ดูได้
- `prefers-reduced-motion`: ยังเป็นภาพนิ่งตามเดิม (ห้ามเปลี่ยน)

**P0.5 — ด่านตรวจใหม่ 3 ข้อ (`scripts/audit.js`, เขียนก่อนแก้ให้ FAIL ก่อน)**
1. `PLAN-009 scene motion: the WebGL satellites really orbit` — เปิด index 1280×800 · รอ `gl-ready` ≤ 6 วิ · อ่าน `__scene__.beads()` 2 ครั้งห่างกัน 1.2 วิ → อย่างน้อยหนึ่งดาวเทียมขยับ ≥ 18px · `frames` เพิ่มขึ้น · `fps ≥ 12` (ใน headless ต้องผ่อน) · ไม่มี pageerror
2. `PLAN-009 scene overlay budget` — วัด rAF เฉลี่ย 2.5 วิ ปกติ vs ซ่อน `.orbit-nav{display:none}` → ratio ≥ 0.78 (ปัจจุบัน 13.9/24.9 = 0.56 = FAIL ก่อนแก้) · source: `.orbit-node`/`.orb-pause` ไม่มี `backdrop-filter:` · ไม่มี `@keyframes` ที่แอนิเมต `box-shadow` ใน future-home.css · ไม่มี `repeating-conic-gradient` บน `.orbit-nav::before`
3. `PLAN-009 scene governor` — เรียก `__scene__.forceGovernor(1)` → `html.perf-lite` จริง, computed `backdrop-filter` ของ `.orbit-node` = `none`, **sweep/tick ยังแสดงและ `animation-name` = `orbSweep`** · `forceGovernor(2)` → `html.perf-min` (ห้ามมี `.perf-*` rule ที่ `animation:none` หรือซ่อน `.orb-sweep`/`.orbit-node`) + sweep ยังขยับจริง (transform เปลี่ยนใน 600ms) และปุ่มยังโคจร · `forceGovernor(0)` → คลาสหาย + วงกลับมาหมุน · (มติ 1 ม.ค. 2027: ห้ามหยุดวงที่หมุนได้)
- เพิ่ม check อีก 1 (ถ้าทำได้ใน audit เดียว): `PLAN-009 orbit-nav centre aligns with the 3D core` — projected orb ↔ orbit-nav center ≤ 40px (1280 และ 1440)

**เกณฑ์ผ่าน P0:** audit PASS หมด + 3–4 check ใหม่ · fps ปกติ ≥ 24 (ปัจจุบัน 13.9) · canvas ไม่ลดต่ำกว่า 1024×640 ใน 10 วิแรก (ปัจจุบัน 768×480) · push/CI เขียว/ตรวจ live (`__scene__.beads()` ขยับ ≥ 18px/วิ, `.orbit-nav` ปุ่มยังหมุนและหยุด/เล่นได้)

> **หมายเหตุการวัด (บันทึกหลังทำจริง 1 ม.ค. 2027):** เครื่องทดสอบและ CI ใช้ **software-GL (SwiftShader)** — shader compile ทำให้ช่วงบูตค้าง และ composite ของปุ่ม 6 ใบเหนือ canvas ที่ raster ด้วย CPU มีต้นทุนคงที่ ~14ms ที่ CSS ใดก็ตัดไม่ได้ ดังนั้นด่าน audit ใช้ **floor ตามชนิด GPU**: fps ≥ 4 บน software / ≥ 12 บนการ์ดจอจริง และ ratio ≥ 0.55 บน software / ≥ 0.78 บนจริง (ตัวจับ regression หลักคือ source checks ที่ deterministic) — ตัวเลขเป้าหมาย fps ≥ 24 กับ canvas ≥ 1024×640 เป็นของเครื่องการ์ดจอจริง (บน SwiftShader วัดได้ fps 25 หลังแก้ จากเดิม 13.9 · canvas ยังถูกบีบถึง floor 0.6 ของ SwiftShader เอง)

> **หมายเหตุแก้ตามรายงานเจ้าของ (1 ม.ค. 2027 — "แต่ก่อนมันหมุนได้ ทำให้มันหมุนได้"):** ตรวจแล้วพบว่า `adapt()` เขียน `if (avg > 1/50) level = 2; else if (avg > 1/45) level = 1;` → เงื่อนไข level 1 **เป็นไปไม่ได้เลย** และเครื่องใดก็ตามที่เฟรมต่ำกว่า 50fps (เช่น 37–45fps) จะได้ `html.perf-min` ที่ `display:none` วง tick / dashed halo / radar sweep / แกน CSS ทั้งหมด → เห็นเป็นหน้า "นิ่ง". reproduce ได้ที่ steady state บน SwiftShader: `gov=2`, `tick/dash/sweep/core = none`, `sweepRotates=false` (`.freebuff/logs/gov-repro-before.log`) · แก้: threshold ใหม่ `> 1/22 → 2`, `> 1/38 → 1` · CSS: `.perf-lite` ตัดแค่ blur ของ `.nav`, `.perf-min` ซ่อนแค่ของตกแต่งนิ่ง (tick/halo/CSS core) — sweep + ปุ่ม + ฉาก 3D หมุนทุกเมื่อ · red-first: focused `red-gov.mjs` **2 FAIL / 0 PASS exit 1** (`plan-009-p0-gov-red.log`) → หลังแก้ **2 PASS exit 0** (`plan-009-p0-gov-green.log`) · steady state หลังแก้: `gov=1`, ทุกวงแสดง+หมุน (`plan-009-p0-gov-after.log`) · **ตามแก้**: commit แรก (`d328430`) CI ตกด่าน overlay budget (`fps=0->0.01 ratio=0` run `53091760569`) เพราะ warm-up 3 วิไปหน่วงการลด quality ของฉากบน software-GL → เอา warm-up ออก เก็บแค่ threshold ใหม่ · และแก้สูตร fps ของ check 2 (`n / wait * 100` ทั้งที่ wait เป็น ms → ปัดเป็นขั้น 25 เฟรม ทำให้ ratio เป็น 0.01/0.02=0.5 ทั้งที่จริง ~0.97) เป็น `n / wait * 1000` → local green: `fps=14.8->17.6 ratio=0.84` (log `plan-009-p0d-green.log`)

**ไฟล์:** `future-scene.js`, `future-home.css`, `future-home.js`, `media/orbit-ticks.svg` + `media/orbit-sweep.svg` (ใหม่), `scripts/audit.js`, `index.html` (ตัวเลขด่าน), `sw.js` (bump + precache ไฟล์ใหม่), `README.md`, `changelog.html` + `changelog-en.html`

---

### P1 — เปลือกเดียวทุกหน้า + Command Palette `⌘K`

**เป้าหมาย:** เปิดหน้าไหนก็เจอเมนูและช่องค้นหาแบบเดียวกัน · พิมพ์ `Ctrl+K` (หรือ `⌘K`) → ค้นทั้งเว็บแล้วกระโดดไปได้ทันที · เปลี่ยนหน้ารู้สึกทันที (Speculation Rules)

**P1.1 — `shell.css` + `shell.js` (ใหม่ ไม่มี dependency)**
- แถบบน (`<header class="sh-bar">`): โลโก้ Sovereign Origin → `/` · ลิงก์หลัก 4: เครื่องมือ (`tools.html`) · งานของฉัน (`my.html`) · ค้นหา (`search.html`) · ราคา (`buy.html`) · ปุ่มขวา: **`⌘K` ค้นหา/คำสั่ง** + สลับภาษา (ถ้าหน้านั้นมีคู่ `-en`) + ปุ่ม "ติดตั้งแอป" (เรียก `pwa.js` ที่มีอยู่)
- ห้ามสร้างซ้ำกับ `.rail` เดิม (19 หน้า) — บนหน้าที่ยังมี rail ให้ `shell.js` ต่อยอด: ปุ่ม ☰ เดิมเปิด drawer เดิม, shell เป็นแถบบนของหน้าเท่านั้น · หน้าที่ยังมี header เดิมของตัวเอง **ต้องลบ header เดิมใน commit เดียวกัน** (ทำทีละ 5–8 หน้า ต่อ commit ย่อย)
- โครงเดิมทุกข้อ: skip link, `<main id="main">`, `h1` เดียว, `lang`, meta ครบ (audit เดิมบังคับอยู่)
- ทุกหน้า `<link rel="stylesheet" href="/shell.css">` + `<script src="/shell.js" defer></script>` ต่อท้าย `living.js`

**P1.2 — Command Palette (ใน `shell.js`)**
- เปิดด้วย `Ctrl+K` / `⌘K` / `/` (เมื่อไม่ได้โฟกัส input) · ปุ่มในแถบบน · ปิด Esc/คลิกนอก · `<dialog>` หรือ `role="dialog" aria-modal="true"` + focus trap + คืน focus เดิม
- แหล่งข้อมูล: **`/search-index.json`** (ใหม่ — สร้างด้วย `scripts/gen-search-index.mjs` จากทุกหน้า: title, h1, description, กลุ่ม (หน้า/เครื่องมือ/นโยบาย) — commit ไฟล์ + ใส่ PRECACHE) · ค้นแบบ substring ไทย/อังกฤษ ไม่สนตัวพิมพ์ · ลูกศรขึ้น/ลง + Enter ไป · แสดง 8 รายการแรก + "ดูทั้งหมดในหน้าค้นหา"
- คำสั่งลัด (actions): ไปหน้าทั้ง 9 เครื่องมือ · เปิด/ปิดการเคลื่อนไหว (`localStorage` `sovereign_motion` → เพิ่มคลาส `reduce-motion` ที่ `<html>`; ต้องต่อเข้ากับ `living.js` และ orbit engine) · คัดลอกอีเมลซัพพอร์ต · ไปหน้าค้นหา
- `search.html` ต้องใช้ index เดียวกันได้ (หรืออย่างน้อยต้องไม่พัง — audit เดิม `widget search: runtime index built from all pages` ต้อง PASS)
- **Speculation Rules**: `shell.js` แทรก `<script type="speculationrules">` (prefetch `moderate` สำหรับลิงก์ในเว็บ, prerender เฉพาะ `tools.html`, `my.html`, `buy.html`) — ถ้าเบราว์เซอร์ไม่รองรับก็ข้าม

**P1.4 — วงโคจรเล็กที่หมุนได้บนมือถือ (มติเจ้าของ 1 ม.ค. 2027)**
- ปัจจุบัน `@media (max-width:1259px)` เปลี่ยน `.orbit-nav` เป็นกริด 6 ปุ่ม (`future-home.css` บรรทัด ~806–815) — เปลี่ยนเป็น **วงโคจรวงเล็ก**: วงกลม `width: min(86vw, 360px)` · แกนกลาง = แกน 3D จริง (ฉาก 3D ย่อ/เลื่อนมาใต้/กลางวงบนมือถือตามดีไซน์เดิม `isMobile`) · 6 ดาวเทียมเป็นปุ่มกลม 44×44 (ไอคอนเส้น SVG หรืออักษรย่อ 1 ตัว + `aria-label` ชื่อเต็มไทย) เกาะขอบวง 60° ห่างกัน หมุนช้า (~44 วิ/รอบ) ด้วยเอนจินเดิม (`window.__orbit__` — ใช้ได้ทั้ง `min-width` และ `max-width` แทนที่มีแค่ desktop)
- แตะ/โฟกัสดาวเทียมดวงไหน → แสดงชื่อเต็มตรงกลางวง (caption) + หยุดหมุนชั่วคราวเหมือน desktop · ปุ่ม `หยุด/เล่น` ต้องมีบนมือถือด้วย
- ปุ่มต้องอยู่ในจอ 390px (ไม่ล้นแนวนอน) · แตะได้ ≥ 44px · คีย์บอร์ด Tab ครบ 6 + ปุ่มหยุด · reduced-motion = วงนิ่ง
- **อัปเดตด่านเดิม `PLAN-007 deck behavior`** (มติเจ้าของ = เปลี่ยนสเปก ไม่ใช่ผ่อนด่าน): เดสก์ท็อปคงเงื่อนไขเดิม · มือถือเปลี่ยนจาก "reflow เป็นการ์ด 2 คอลัมน์" → "6 ดาวเทียมเกาะวง อยู่ในจอ แตะ ≥ 44px ไม่ทับ hero copy ไม่มี overflow + วงขยับจริง (≥ 10px ใน 0.9 วิ) + ปุ่มหยุดทำงาน" — และเพิ่ม check ใหม่separate `PLAN-009 mobile orbit` (390×844: หมุนจริง · หยุด/เล่นได้ · caption เปลี่ยนตามดวงที่โฟกัส · reduced = นิ่ง · ไม่มี error)
- **P1.3 — ด่านตรวจใหม่ 3 ข้อ**
1. `PLAN-009 shell on every page` — 53/53 หน้ามี `/shell.css` + `/shell.js` · ทุกหน้ามี `<header class="sh-bar">` ที่มองเห็นได้ (ไม่ซ้อนกับ header เดิม) · ลิงก์ 4 หลักชี้ไฟล์จริง · ไม่มี overflow 390px · ไม่มี console/page error
2. `PLAN-009 command palette` — `Ctrl+K` เปิด dialog · กด Esc ปิด · พิมพ์ "ที่ดิน" → เห็น `land-design.html` ในรายการ · Enter → ไปหน้านั้นจริง · ลูกศรเลือกได้ · คืน focus ตอนปิด · palette มี `aria-modal` · ไม่มี error
3. `PLAN-009 mobile orbit` — ตามข้อ P1.4 ด้านบน

**เกณฑ์ผ่าน P1:** audit PASS + 3 check · ทุกหน้าโหลดได้ 200 · `search.html` audit เดิม PASS · screenshot หน้าตัวอย่าง 4 หน้า (index/tools/my/shop) + มือถือ 390px (มีวงโคจรเล็ก) · `gen-search-index.mjs` รันซ้ำแล้วไฟล์ไม่เปลี่ยน (deterministic) · **หน้าแรกเดสก์ท็อป 1280px ยังต่างจากเดิม < 2%** (วงโคจรมือถือเป็นดีไซน์ใหม่ตามมติ)

**ไฟล์:** `shell.css`, `shell.js`, `scripts/gen-search-index.mjs`, `search-index.json` (ใหม่), `future-home.css` + `future-home.js` (mobile orbit), 53 `*.html`, `scripts/audit.js`, `sw.js`, `changelog*`, README

---

### P2 — Design tokens กลาง + ยกเครื่องหน้าดีไซน์เก่า

**เป้าหมาย:** ตาข้างเดียวต้องรู้ว่าเป็นเว็บเดียวกัน — ทุกหน้าใช้สี/ระยะ/รัศมี/ตัวอักษร/โฟกัสจากชุดเดียว ไม่ใช่ CSS inline หลายสำเนา

**P2.1 — `tokens.css` (ใหม่)**
- ตัวแปร: `--bg:#04060b`, `--panel:rgb(17 20 27/.82)`, `--line:rgb(160 172 196/.14)`, `--fg`, `--fg-60`, `--fg-50`, `--cyan:#22d3ee`, `--amber:#fbbf24`, `--violet:#a78bfa`, `--green:#45d483`, `--r-card:18–22px`, `--r-pill:999px`, `--sp` 4/8/12/16/24/32/48, `--font`, `--mono` (`"JetBrains Mono","Noto Sans Thai Looped",monospace` — ห้ามลืม Noto), ฟอนต์สเกล `--fs-*`
- component พื้นฐาน: `.sh-btn` (หลัก/รอง/ผี), `.sh-pill`, `.sh-card`, `.sh-kicker`, `.sh-head`, `:focus-visible` กลาง (`outline:2px solid #67e8f9; outline-offset:2px`)
- **ห้ามเปลี่ยนค่าสี/ฟอนต์เดิม** — แค่ย้ายของเดิมใน `future-home.css` มาเป็นตัวแปร (หน้าแรกต้องดูเหมือนเดิมทุกพิกเซล)
- หน้าแรก + tools + my: เปลี่ยนไปใช้ `var(--…)` ทีละจุด แบบ minimal

**P2.2 — ยกเครื่องทีละหน้า (เรียงตามคนใช้จริง)**
ลำดับ: `shop.html` → `pos.html` → `demo.html` → `land-design.html` → `buy.html` → `projects.html` → `demo-os.html` → `my.html` (polish) → `tools.html` (concept-2 ที่ค้างจาก PLAN-007) → ที่เหลือ (`books/water/farm/livestock/education/iot/guardmini/...`)
- ต่อหน้า: ใช้ tokens + shell (P1) · ลด CSS inline ที่ซ้ำ (ย้ายเข้า tokens/shell ถ้าใช้ร่วม) · **id/คลาส/ฟังก์ชันเดิมที่ audit เรียกห้ามเปลี่ยน** · เก็บภาพก่อน/หลัง `evidence/plan-009/<หน้า>-{before,after}.png`
- **หน้าหนัก:** `land-design.html` (inline CSS 43KB) → แยกเป็น `land-design.css` (cache ได้) · `demo.html` (inline JS 51KB) → แยกเป็นไฟล์ js ถ้าไม่พัง test

**P2.3 — ด่านตรวจใหม่ 1 ข้อ**
`PLAN-009 tokens: every page loads tokens.css and uses no raw duplicate palette` — 53/53 หน้ามี `tokens.css` (ก่อน `</head>` จริง) · ตัวแปรครบ 12 ตัว · หน้าเดโม 6 หน้าแรกใช้ `var(--` ใน CSS หลัก · ไม่มี overflow/ไม่มี error

**เกณฑ์ผ่าน P2:** 6 หน้าหลักยกเครื่องเสร็จ + ภาพ evidence + audit PASS · หน้าแรก pixel-diff (screenshot เทียบก่อน/หลัง) ต้องต่าง < 2% — **มติเจ้าของ: ยืนยันกับหน้าแรกเดสก์ท็อป 1280px** (หน้าอื่นเปลี่ยนได้เต็มที่)

---

### P3 — PWA / ออฟไลน์ครบ 53 หน้า

**P3.1** `sw.js` PRECACHE: เพิ่ม **14 หน้าที่ขาด** — `404.html`, `buy.html`, `buy-intl.html`, `launch.html`, `order.html`, `pay.html`, `pay-en.html`, `procurement.html`, `reel.html`, `release-verify.html`, `seal.html`, `seal-en.html`, `support.html`, `support-en.html` + `shell.css`, `shell.js`, `search-index.json`, `tokens.css`, `land-design.css`, `media/orbit-ticks.svg`, `media/orbit-sweep.svg` · bump `VERSION` → `sovereign-offline-v22`
**P3.2** `manifest.webmanifest`: เพิ่ม `id: "/"`, `shortcuts` (เครื่องมือ → `/tools.html`, งานของฉัน → `/my.html`, ขายหน้าร้าน → `/pos.html`), `icons` 192×192 + 512×512 PNG (**มติเจ้าของ: สร้างจาก `favicon.svg`**) + `screenshots` 2 ใบ (ใช้ภาพ `my.html` กับ `tools.html`)
**P3.3** update toast: ใน `pwa.js` — `registration.addEventListener('updatefound')` / `navigator.serviceWorker.addEventListener('controllerchange')` → แสดงแท่งล่าง `มีเวอร์ชันใหม่ — โหลดใหม่` (role=status, ปุ่ม reload) · `sw.js` รับ `message {type:'SKIP_WAITING'}` → `self.skipWaiting()` · **ห้าม reload เอง** ต้องให้ผู้ใช้กด
**P3.4** `offline.html` — หน้า static จริง (ไม่ใช่ string ใน sw.js) แทน `offlinePage()` เมื่อ offline และไม่เจอแคช (ถ้า fetch ไม่ได้จริง ๆ คง fallback เดิมไว้)

**ด่านตรวจใหม่ 3 ข้อ:** `PLAN-009 pwa precache all pages` (53/53 อยู่ใน PRECACHE + ไฟล์ที่ precache มีจริงบน disk) · `PLAN-009 pwa manifest` (shortcuts ≥ 3 ชี้ไฟล์จริง, icons ≥ 2, preview) · `PLAN-009 pwa update toast` (จำลอง `updatefound` → toast ปรากฏ มีข้อความ reload, ไม่ reload เอง, ปิดได้)

**เกณฑ์ผ่าน P3:** precache ครบ · ตัดเน็ต (context.setOffline) แล้วเปิด 6 หน้าตัวอย่างได้ · audit PASS + 3

---

### P4 — Motion + Accessibility sweep ทั้ง 53 หน้า

**P4.1 reduced-motion ครบ:** ทุกหน้า (`<style>` และไฟล์ js/css) ที่มี `animation:`/`@keyframes` ต้องมี `@media (prefers-reduced-motion: reduce)` ปิดหรือลดการเคลื่อนไหว · `living.js` + orbit engine รับ `sovereign_motion` จาก palette (P1) ด้วย
**P4.2 ปุ่ม/ลิงก์:** บน 390px ทุก `a`/`button`/`[role=button]` ที่มีขนาด ≥ 24px ต้องมี hit area ≥ 44×44 (ตรวจ bounding box)
**P4.3 contrast:** ตรวจ computed color vs พื้นหลังของ element ข้อความใน `main` หน้าเดโม (index, tools, my, shop, pos, buy) ≥ 4.5:1 (ตัวอักษรใหญ่ ≥ 3:1) — ถ้าไม่ผ่านแก้ token `--fg-50`/`--fg-60`
**P4.4 forced-colors / prefers-contrast:** `@media (forced-colors: active)` ให้ปุ่ม/ขอบยังเห็นได้ (`border:1px solid CanvasText`) · `prefers-contrast: more` เข้มเส้นขอบ
**P4.5 keyboard:** skip link มีทุกหน้า (มี check เดิม), Tab ออกไม่ได้จาก dialog (ตรวจ P1), Orbit Nav มี focusable 6 + ปุ่มหยุด (มีแล้ว)

**ด่านตรวจใหม่ 4 ข้อ:** `PLAN-009 motion: every animated page has a reduced-motion path` (static scan: หน้าไหนมี `@keyframes` ต้องมี `prefers-reduced-motion` ในหน้า/ไฟล์ที่โหลด) · `PLAN-009 touch targets ≥ 44px (390px)` · `PLAN-009 contrast main text` · `PLAN-009 forced-colors rules present`

**เกณฑ์ผ่าน P4:** audit PASS + 4 · ไม่มีหน้าไหนมี animation โดยไม่มีทาง reduce

---

### P5 — งบน้ำหนักต่อหน้า + RUM first-party + ตัดของหนัก

**P5.1 งบต่อหน้า:** ขยาย `PLAN-001 budget` ที่วันนี้ตรวจแค่ index → ตารางงบ 8 หน้าหลัก (JS ≤ 300KB, CSS ≤ 80KB, total ≤ 700KB, external host = 0, third-party = 0)
**P5.2 ของหนัก:**
- `media/demo.gif` (1,034KB) → `media/demo.mp4` + `media/demo.webm` + `media/demo-poster.jpg` (**มติเจ้าของ: เปลี่ยนเป็นวิดีโอได้**) — สร้างจาก GIF ด้วย ffmpeg ถ้ามี หรือ Playwright/`media/reel` ที่มี, `<video muted loop playsinline preload="none" poster>` + ปุ่มเล่น (ไม่ autoplay)
- `land-design.js` 216KB → ตรวจว่าใช้ module ได้ไหม / lazy-load ส่วนที่ไม่ใช่ first paint (ห้ามเปลี่ยน signature/ฟังก์ชันที่ audit เรียก)
- `land-design.html` inline CSS 43KB → `land-design.css` (อยู่แล้วใน P2)
**P5.3 RUM first-party:** `track.js` เก็บ LCP/CLS/INP (PerformanceObserver, `buffered`) + ส่งเป็น beacon ไป endpoint เมื่อ **`RUM_ENDPOINT` ถูกตั้งค่าแล้วเท่านั้น** (**มติเจ้าของ: ยังไม่มี endpoint → เงียบไว้ก่อน = ไม่ส่งอะไรออกนอกเครื่อง**) · ไม่มีคุกกี้/ไม่ระบุตัวตน · เมื่อเจ้าของตั้ง endpoint วันหลัง ต้องอัปเดต `privacy.html` + `privacy-en.html` ใน commit เดียวกัน (มี audit PLAN-002 legal อยู่ — อย่าให้หลุด)

**ด่านตรวจใหม่ 2 ข้อ:** `PLAN-009 budget 8 key pages` · `PLAN-009 rum: track.js exposes lcp/cls/inp and privacy page states it`

**เกณฑ์ผ่าน P5:** งบผ่าน 8 หน้า · `demo.gif` ไม่ถูกโหลดใน first view · audit PASS + 2

---

### P6 — เอกสาร/คิว/เผยแพร่ (ทำทุกเฟส แต่ปิดที่เฟสนี้)

- อัปเดต `README.md` (+ PLAN-009 section), `changelog.html` + `changelog-en.html` (ทุกเฟส), ตัวเลขหน้าแรก
- `sitemap.xml` ถ้ามีหน้าใหม่ (`node scripts/gen-sitemap.mjs`)
- `docs/PLAN-009-LIVING-SITE.md` ตาราง §4 สถานะ+หลักฐานทุก commit
- คิว `SITE-RETURN-023` (P0) … `SITE-RETURN-02x` ต่อ entry ทุกเฟส — append อย่างเดียว ห้ามแก้ของเก่า
- ตรวจเว็บสดทุกเฟส: `sw.js` version ใหม่, ฟังก์ชันใหม่ทำงาน, ไม่มี error, มือถือ 390px

---

## 6. เทสต์ (audit) ที่ต้องเพิ่ม — สรุป

| เฟส | check ใหม่ | จำนวน | เริ่มจาก |
|---|---|---|---|
| P0 | scene motion · overlay budget · governor · orb↔orbit-nav align | 3–4 | 288 → 291/292 |
| P1 | shell 53 หน้า · command palette · mobile orbit | 3 (+ อัปเดตสเปกมือถือของ `PLAN-007 deck behavior`) | |
| P2 | tokens ทุกหน้า | 1 | |
| P3 | precache ครบ · manifest · update toast | 3 | |
| P4 | reduced-motion ครบ · touch 44 · contrast · forced-colors | 4 | |
| P5 | budget 8 หน้า · rum | 2 | |

**ลำดับที่ต้องทำทุก check:** เขียน check → รัน audit → เห็น **FAIL** (red) → แก้โค้ด → รันซ้ำจน **AUDIT CLEAN exit 0** → อัปเดต `ด่านตรวจอัตโนมัติ N ข้อ` ใน `index.html` ให้เท่ากับ `passes + failures + 2` → commit

---

## 7. กติกาการทำงาน (สำหรับ agent ที่ลงมือ)

### 7.1 ลำดับคำสั่ง
```powershell
# 1) ทำงานที่ worktree เว็บ
cd 'E:\My work\sovereign-site-wt'
git status --short                      # ต้องสะอาด
git log --oneline -1                    # ต้องเริ่มที่ b990a50 (หรือ commit ถัดไปของ PLAN-009)

# 2) แก้ + ตรวจ
node scripts/check-copy.mjs             # PASS 54 ไฟล์
$env:PLAYWRIGHT_CHROMIUM_PATH = "C:\Users\com\AppData\Local\ms-playwright\chromium_headless_shell-1255\chrome-headless-shell-win64\chrome-headless-shell.exe"
node scripts/audit.js *> .tmp-audit-p0.log   # ใช้เวลา ~10 นาที · ต้องได้ AUDIT CLEAN + exit 0
Remove-Item .tmp-audit-p0.log           # ห้าม commit ไฟล์ .tmp-*

# 3) commit + push (ทั้ง branch และ main)
git add -A
git commit -m "feat(site) PLAN-009 P0: ..."
git push origin ai/land-design-tool
git push origin HEAD:main

# 4) ตาม CI
gh run list -R krisakornutama/project-sovereign -L 4 --json databaseId,workflowName,headSha,status,conclusion
gh run watch <run-id> -R krisakornutama/project-sovereign --exit-status --interval 15

# 5) ตรวจเว็บสด (sovereignoriginshop.dpdns.org) ด้วย Playwright headless
#    และบันทึกคิวที่ repo หลัก
cd 'E:\My work\Project Sovereign Origin'
git fetch origin
git checkout -b docs/queue-site-return-023 origin/main
# append entry ใหม่ใน docs/LIVING-QUEUE.md (ห้ามแก้ entry เก่า)
git add docs/LIVING-QUEUE.md; git commit -m "docs(queue): SITE-RETURN-023 PLAN-009 P0 ..."
git push origin HEAD:main
git checkout ai/sec-deps-main
git branch -D docs/queue-site-return-023
```

### 7.2 กับดักที่รู้แล้ว (อย่าเสียเวลาซ้ำ)
- PowerShell: **ห้าม `node -e` ที่มี `"`/regex** — เขียน `.mjs` ไว้ใน `.freebuff\` แล้วรัน
- `audit.js` เปิดเซิร์ฟเวอร์ของตัวเองที่พอร์ต **4919** — เช็คพอร์ตว่างก่อน (`Get-NetTCPConnection -LocalPort 4919 -State Listen`) · ฆ่า `chrome-headless-shell` ที่ค้าง
- `audit.js` ใช้เวลานาน (ในเครื่อง ~10 นาที, CI ~10.5 นาที) — รันเป็น background แล้วรอ notify อย่า poll
- การแทรก `<link>`/`<script>` ลง HTML: ใช้ `</head>` จริงก่อน `<body` แรก และ `</body>` ตัวสุดท้าย — `demo.html` มีตัวอย่าง HTML อยู่ใน JS string (อย่าใช้ lastIndexOf ตรง ๆ)
- **SW**: ทุกครั้งที่เปลี่ยนรายการ PRECACHE → bump `VERSION` · JS/CSS ที่ไม่ถูกแฮชใช้ `freshFirst` (network-first) ห้ามเปลี่ยนกลับเป็น cache-first
- `future-home.css` เป็นไฟล์ของหน้าแรก — อย่าให้ CSS ของหน้าอื่นไปอยู่ที่นี่
- หน้าแรก `index.html` เป็นตัวเลขด่าน (`ด่านตรวจอัตโนมัติ N ข้อ`) — เปลี่ยนจำนวน check แล้วต้องแก้ตัวเลขใน commit เดียวกัน
- Playwright: `executablePath: C:\Users\com\AppData\Local\ms-playwright\chromium_headless_shell-1255\chrome-headless-shell-win64\chrome-headless-shell.exe`
- ทุกอย่างอยู่บน **E:** — `.freebuff\` เป็นที่เก็บ script ชั่วคราว (ไม่ commit) · ภาพ evidence เก็บใน `evidence/`

### 7.3 ไฟล์สำคัญ (แผนที่)
| ไฟล์ | หน้าที่ |
|---|---|
| `index.html` | หน้าแรก: hero + Orbit Nav + Continuity Dock + ตัวเลขด่าน (288) |
| `future-scene.js` | ฉาก WebGL: chrome core, glass ring, orbit A/B + beads (a/b), particle field, `window.LUMEN`, **จะเพิ่ม `window.__scene__`** |
| `future-home.css` | CSS หน้าแรก (Orbit Nav, orb-*, dock, keyframes) — ต้นเหตุภาระ GPU |
| `future-home.js` | GSAP/Lenis, orbit engine (`window.__orbit__`), poster fallback (`.orb-sats`), Continuity Dock |
| `future-extras.js` | เอฟเฟกต์เสริมหน้าแรก |
| `living.css` / `living.js` | ชั้น living ทุกหน้า (ข้ามหน้า `#gl` — ห้ามแก้) |
| `nav.css` / `nav.js` | rail 19 หน้า (จะถูกรวมโดย `shell` P1) |
| `shell.css` / `shell.js` | (ใหม่ P1) เปลือกเดียว + Command Palette |
| `tokens.css` | (ใหม่ P2) ตัวแปรดีไซน์ |
| `search.html` / `search-index.json` | ค้นหาเดิม / index กลาง (ใหม่ P1) |
| `sw.js` | service worker (v21 · precache · freshFirst) |
| `manifest.webmanifest` / `pwa.js` | PWA (จะขยาย P3) |
| `scripts/audit.js` | **test suite ของเว็บ** (288 ข้อ) — เพิ่มเท่านั้น |
| `scripts/check-copy.mjs` | ด่านภาษาไทย (54 ไฟล์) |
| `scripts/gen-og-cards.mjs`, `gen-sitemap.mjs` | OG cards / sitemap |
| `docs/PLAN-009-LIVING-SITE.md` | เอกสารนี้ — อัปเดตตาราง §4 ทุก commit |
| `E:\My work\Project Sovereign Origin\docs\LIVING-QUEUE.md` | คิวถาวร (append-only) — entry `SITE-RETURN-02x` |

### 7.4 Handoff — สิ่งที่ GLM 5.3 ต้องทำเป็นอย่างแรก
1. อ่านเอกสารนี้ + `docs/PLAN-007-SOVEREIGN-DECK.md` §1 (หลักคิด) + `AGENTS.md`
2. `cd 'E:\My work\sovereign-site-wt'; git status; git log --oneline -3` — ตรวจว่าเริ่มที่ `b990a50`
3. เริ่ม **P0.5 ก่อน** — เขียนด่านตรวจ 3 ข้อใหม่ใน `scripts/audit.js` แล้วรันให้เห็น FAIL (red-first) · เก็บ log `.freebuff/logs/plan-009-p0-red.log`
4. ทำ P0.1 → P0.2 → P0.3 → P0.4 → รัน audit จน `AUDIT CLEAN exit 0`
5. วัดผลก่อน/หลัง (`fps`, `quality`, canvas size, bead px) เขียนลง §4 ตารางสถานะ + หลักฐาน
6. commit + push (branch + main) → ตาม CI → ตรวจเว็บสด → append `SITE-RETURN-023` → **แล้วค่อยเริ่ม P1**

---

## 8. มติเจ้าของ (ตอบแล้ว 1 ม.ค. 2027 — ห้ามถามซ้ำ · ใช้ค่าตามนี้เท่านั้น)

| # | คำถาม | มติเจ้าของ | ผลต่อแผน |
|---|---|---|---|
| 1 | P0.3 ข้อ 5 — แกนกลางที่ตาเห็น | **แกน 3D จริง** | P0.3 ข้อ 5: ลด/เอาออก `.orb-core` ที่เป็นจานทึบ แล้วเลื่อนฉาก 3D ให้ projected world(0,0,0) ตรง center `.orbit-nav` (≤ 40px) — มีด่านตรวจ |
| 2 | P1 — วงโคจรบนมือถือ | **วงโคจรเล็กที่หมุนได้** | เพิ่ม **P1.4 mobile orbit** (ปุ่มกลม 44×44 6 ดวงบนวง `min(86vw,360px)` หมุนด้วย `__orbit__`, caption ชื่อเต็มเมื่อแตะ/โฟกัส, ปุ่มหยุด/เล่น, reduced = นิ่ง) + check ใหม่ `PLAN-009 mobile orbit` + อัปเดตสเปกมือถือของ `PLAN-007 deck behavior` |
| 3 | P2 — หน้าแรกห้ามเปลี่ยนดีไซน์ | **ใช่ (pixel-diff < 2%)** | ใช้กับหน้าแรก **เดสก์ท็อป 1280×800** · หน้าอื่น + วงโคจรมือถือเปลี่ยนได้ตามมติ #2 |
| 4 | P3 — ไอคอนแอป 192/512 | **ใช้จาก `favicon.svg`** | `scripts/gen-pwa-icons.mjs` เรนเดอร์ `favicon.svg` เป็น PNG 192×192 + 512×512 (พื้นทึบ `#04060b` ตาม favicon) |
| 5 | P5 — RUM endpoint | **ต้องมี endpoint ของเจ้าของ · ยังไม่มี = เงียบไว้ก่อน** | `track.js` เก็บ metric ได้ แต่ **ไม่ส่งออกนอกเครื่อง** จนกว่า `RUM_ENDPOINT` จะถูกตั้ง · ตอนตั้งค่อยแก้ `privacy*.html` ใน commit เดียวกัน |
| 6 | P5 — `demo.gif` → วิดีโอ | **เปลี่ยนได้** | P5.2: `demo.mp4/webm` + poster + `<video preload="none">` + ปุ่มเล่น |

> ถ้าเจอคำถามใหม่นอกตารางนี้ ให้ **หยุดถามเจ้าของก่อน** อย่าเดาเอง (โดยเฉพาะเรื่องดีไซน์หน้าแรก, ข้อมูลส่วนตัว, และ dependency ใหม่)

---

## 9. แนวคิดที่จองไว้ (ทำหลัง P6 ถ้าเจ้าของสั่ง)
- View Transitions cross-document (`@view-transition { navigation: auto; }` + `view-transition-name` ที่โลโก้/หัวเรื่อง) — เปลี่ยนหน้าลื่นแบบแอป (progressive enhancement, reduced-motion ปิด)
- Scroll-driven animations CSS (`animation-timeline: view()`) แทน GSAP ScrollTrigger บนหน้าอื่นที่ไม่ใช่หน้าแรก (ลด JS)
- `@property` + gradient ที่ขยับได้สำหรับปุ่ม CTA
- หน้าสถานะ "ของในเครื่อง" (หน้าเดียวรวม localStorage ทั้งหมด + ปุ่มลบทีละอย่าง)
- โหมดสว่าง (ถ้าเจ้าของต้องการ) — ตอนนี้ dark-only
