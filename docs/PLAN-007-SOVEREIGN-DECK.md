# PLAN-007 · Sovereign Deck — หน้าเว็บ "ล้ำ ใช้ง่าย และมีเหตุให้กลับมาใช้ซ้ำ"

> ที่มา: คำสั่งเจ้าของ 2026-12-31 ("อยากให้วางแผนออกแบบเว็บไซต์ … เอาให้ล้ำ แต่ยังคงคอนเซ็ปเดิมคือใช้งานได้ง่าย และอยากกลับมาใช้อีกได้เรื่อย ๆ" → "เอากว่านี้ได้มั้ย ออกแบบมาล้ำกว่านี้" → "เขียนแผนขึ้น github เลย แล้วดำเนินการ ทุกครั้งทุก phase นำขึ้น github … รวมถึงภาพที่สร้างนี้ด้วย เป็นเป้าหมาย และไว้ในคิวด้วย")
> repo เว็บ: `krisakornutama/project-sovereign` (worktree `sovereign-site-wt`, branch `ai/land-design-tool` = `main`) · คิว: `SITE-RETURN-012` (PLAN-006c) / `SITE-RETURN-013` (แผนนี้ + เฟส)
> กติกาที่ผูกอยู่: `AGENTS.md` (git safety, build before commit, minimal change, project drive E: เท่านั้น), `docs/LIVING-QUEUE.md` (append-only), Cold Soak (ห้าม deploy/restart โปรเจ็กหลัก · งานนี้เป็นเว็บ static ล้วน)

---

## 1. เป้าหมาย (ภาพที่ต้องไปให้ถึง — ห้ามลืม)

ภาพคอนเซ็ปต์ 4 ภาพอยู่ในโฟลเดอร์ [`plan-007/`](plan-007/) ของ repo นี้ (สร้างจาก HTML/CSS จริงด้วยฟอนต์และออร์ของเว็บ แล้วแคปเจอร์ที่ 1440px · ไม่ใช่ภาพ AI):

| ภาพ | หน้า | สาระสำคัญ |
|---|---|---|
| `plan-007/concept-1-home.jpg` | หน้าแรก (รอบแรก) | Hero + แถบ "ทำต่อจากเมื่อวาน" + การ์ดเลือกทาง 3 ใบ |
| `plan-007/concept-2-tools.jpg` | Tools Hub + มือถือ | การ์ดเครื่องมือ 6 ใบ + คอลัมน์ "มีอะไรใหม่" + "ติดตั้งไว้ใช้ซ้ำ" |
| **`plan-007/concept-3-deck.jpg`** | **หน้าแรก "Sovereign Deck" (เป้าหมายหลัก)** | **Orbit Nav** — ออร์กลางจอเป็นเมนู: วงแหวน ticks + เส้นโค้งเรืองแสง + ดาวเทียม 6 ดวง = 6 เครื่องมือ · headline iridescent "ทุกงานของร้าน โคจรรอบคุณ" · Continuity Dock ล่างจอ (Harvest Ledger 12 รายการ + วงแหวน 60% + ชิปงานล่าสุด + ปุ่ม "ทำต่อ") · HUD มุมกรอบ/กริด/telemetry |
| **`plan-007/concept-4-today.jpg`** | **"วันนี้" Today Deck + มือถือ (เป้าหมายหลัก)** | แถบไอคอนแนวตั้ง (rail) · ช่องค้นหา `⌘K` · การ์ด Continue + วงแหวน "12 รายการค้าง" · เครื่องมือด่วน 4 ใบ · "ล่าสุดในเครื่อง" · "มีอะไรใหม่" · แถบความเป็นส่วนตัว "0 คำขอออกนอกเครื่อง · 0 คุกกี้" · มือถือ: ออร์ + "มี 12 รายการรอส่งออกอยู่" + "ทำต่อ" |

**หลักคิด 4 ข้อ (ต้องอยู่ครบทุกเฟส):**

1. **ล้ำด้วย "แผงควบคุม" ไม่ใช่ของประดับ** — HUD/orbit/วงแหวนต้องทำหน้าที่จริง (นำทาง, แสดงสถานะงานค้าง, บอกทางกลับ) ไม่ใช่ภาพนิ่งสวยแต่กดไม่ได้
2. **ใช้ง่ายกวาดตาครั้งเดียว** — ปุ่มหลักปุ่มเดียวต่อหน้าจอ ("ทำต่อ" / "เปิดเครื่องมือฟรี"), ป้ายไทยชัด, ไม่มีคำอังกฤษล้วน, keyboard ใช้ได้ (`⌘K`/`/` โฟกัสช่องค้นหา)
3. **มีเหตุให้กลับมา** — ทุกครั้งที่เปิดเว็บต้องเห็น "งานที่ค้างอยู่ในเครื่อง" จาก `localStorage` จริง (ไม่ใช่เดโม/รีวิวปลอม/streak ปลอม) → ปุ่ม "ทำต่อ" เดียวไปทำงานต่อทันที
4. **ไม่แตะของเดิมที่พิสูจน์แล้ว** — static ล้วน ไม่มี backend/บัญชี/คุกกี้ · ไม่เพิ่ม dependency · ฟอนต์/three.js self-host เดิม · ไม่แตะ `worker/` หรือหน้าเว็บอื่นนอกจากที่ระบุ · งบน้ำหนักต่อหน้ายังอยู่ใต้ด่านเดิม

**Design tokens (ใช้ของเดิมใน `future-home.css`, ห้ามตั้งระบบใหม่):**

- พื้น: `#04060b` (หน้าจอ) / `#07080b` / การ์ด `rgba(17 20 27 / .82)` + `backdrop-filter: blur(14px)` + เส้น `rgb(160 172 196 / .14)`
- สีเน้น: ฟ้า `#22d3ee` (primary), อำพัน `#fbbf24` (งานค้าง/amber), ม่วง `#a78bfa` (ไฮไลต์รอง), เขียว `#45d483` (พร้อม/ออฟไลน์)
- ฟอนต์: `"IBM Plex Sans Thai Looped"` (400/500/600/700) + `"JetBrains Mono","Noto Sans Thai Looped"` สำหรับ telemetry — ต้องมี Noto Sans Thai Looped ต่อท้าย mono เสมอ (ไม่งั้นตัวไทยใน mono เพี้ยน)
- ทรง: การ์ด radius 18–22px, ปุ่มเป็นแคปซูล `999px`, เงาเรืองแสงบาง ๆ, พื้นหลังกริด 68px + scanline บาง (opacity ≤ .3)
- ภาษา: ไทย-first (คำอังกฤษเฉพาะชื่อสินค้า/ศัพท์เทคนิค) · ไม่มีรีวิว/ตัวเลขโซเชียลโพรฟ ปลอม

---

## 2. สถานะเฟส (อัปเดตทุกครั้งที่ push ขึ้น GitHub)

| เฟส | ขอบเขต | สถานะ | หลักฐาน |
|---|---|---|---|
| P0 | แผน + ภาพเป้าหมาย + คิว | done 2026-12-31 | commit แผนนี้ (ดูหัวข้อ 5) |
| P1 | `tools.html` — Tools Hub (จาก concept-1/2/4) + ลิงก์เมนู | done 2026-12-31 | tools.html 9 การ์ด + 5 ชิป + resume จาก localStorage จริง + OG card `media/og/tools.jpg` + rail ทุกหน้า (20 หน้า) + audit 278 checks (`SITE-RETURN-014`) |
| P2 | หน้าแรก Sovereign Deck (จาก concept-3) — Continuity Dock + ทางเลือก 3 ใบ + แถบนำทางใหม่ | done 2026-12-31 · **redesign ตาม concept-3** 2026-12-31 | เดิม `0eddc79` (audit 282, `SITE-RETURN-015`) → **รื้อตามภาพเป้าหมาย `e2588e0`** (`SITE-RETURN-019`): Orbit Nav เป็น**วงแหวนพร้อมขีด ticks** (`repeating-conic-gradient` + dashed inner orbit) รอบออร์, ดาวเทียม 6 ลิงก์วางรายดวง, ปุ่มหลักไล่สี cyan→amber, headline `โคจรรอบคุณ` ไล่สี cyan→violet→amber, Continuity Dock การ์ดขอบบาง + แถบไล่สีซ้าย + วงแหวนเปอร์เซ็นต์ `#dockRing/#dockPct` + ปุ่ม "ทำต่อ" ไล่สี · จอ <1080px การ์ด 2 คอลัมน์ · OG `media/og/index.jpg` + `orb-poster.jpg` ถ่ายใหม่ · SW v19 · audit 286 checks · CI `52929848000` success · live errs=[] |
| P3 | "วันนี้" Today Deck (`my.html`) — วันที่ไทย, Continue ring, เครื่องมือด่วน 4 ใบ, มีอะไรใหม่, แถบความเป็นส่วนตัว | done 2026-12-31 · **redesign ตาม concept-4** 2026-12-31 | เดิม `0d72d83` (audit 286, `SITE-RETURN-016`) → **รื้อตามภาพเป้าหมาย `67c7401`** (`SITE-RETURN-018`): แถบบนแบรนด์ Sovereign Origin + ช่องค้นหา (⌘K → `search.html`) + ป้าย "โหมดในเครื่อง" + ปุ่ม "ติดตั้งแอป" · rail ไอคอนแนวตั้ง 5 ลิงก์ · หัว "วันนี้" + วันที่ไทย (`#todayDate`) · การ์ด Continue ขอบอำพัน + วงแหวน conic (`#contRing/#contCount/#contGo`) · เครื่องมือด่วน 4 ใบมีการ์ดไอคอนสี (`#quick a.qtool`) · สองคอลัมน์ "ล่าสุดในเครื่อง" / "มีอะไรใหม่" · แผงขวาแบบอุปกรณ์ (`#phCount/#phTitle/#phCta`) · แถบ `#privacyBar` "0 คำขอออกนอกเครื่อง · 0 คุกกี้" + "ลบข้อมูลทั้งหมด" · id เดิมทุกตัวคงไว้ · SW v18 · audit 286 checks · CI `52923812544` success |
| P4 | Polish — OG cards, sitemap, SW, README, คิว, ตรวจเว็บสด | done 2026-12-31 | `media/og/my.jpg` (1200×630, ถ่ายใหม่หลัง redesign `67c7401`) + `gen-og-cards.mjs` เพิ่ม my.html + `sitemap.xml` 52 urls lastmod 2026-12-31 + changelog 31 ธ.ค. 2026 + README + SW v17→v19 |

> ทุกเฟสต้อง **commit + push ขึ้น GitHub ทันทีที่เขียว** (branch `ai/land-design-tool` และ `origin HEAD:main`) แล้ว **append entry ใหม่ใน `docs/LIVING-QUEUE.md` ของ repo หลัก** (ห้ามแก้ entry เก่า) + อัปเดตตารางนี้ใน commit ถัดไป

---

## 3. รายละเอียดแต่ละเฟส

### เฟส P1 — Tools Hub (`tools.html`)

**เป้าหมาย:** หน้าเดียวรวมเครื่องมือฟรีทั้งหมด (จากภาพ concept-2/4) ให้คนใหม่เห็นของจริง และคนเก่าเห็น "งานค้างในเครื่อง" ทันที

- ไฟล์ใหม่ `tools.html` + CSS ฝังในหน้า (ตามแบบหน้า static เดิม) + สคริปต์เล็กฝังในหน้า
- โครงหน้าตามมาตรฐานเดิมทุกข้อ: `<!doctype html>`, `<html lang="th">`, skip link, `<main id="main">`, `<h1>` เดียว, nav/rail เดิม (ตรวจว่าหน้านี้ต้องโหลด `nav.css`/`nav.js`/`pwa.js` ตามหน้าอื่นอย่างไร), canonical/og/twitter ครบ, `theme-color`, manifest
- **การ์ดเครื่องมือ 9 ใบ** (ลิงก์จริงทุกใบ — ตรวจชื่อไฟล์จริงก่อนเขียน): ขายออฟไลน์ POS (`pos.html`), Harvest Ledger (`demo.html`), ออกแบบที่ดิน 8 ทิศ (`land-design.html`), ตราประทับไฟล์ (`seal.html`), สำรองข้อมูล FB/IG (`backup.html`), เลขที่คำสั่งซื้อ/ใบเสร็จ (`order.html`), ชุดเอกสารจัดซื้อ (`procurement.html`), ตรวจ release (`release-verify.html`), ค้นหาทั้งเว็บ (`search.html`)
  - แต่ละใบ: ไอคอนเส้น (inline SVG), ชื่อ, คำอธิบาย 1 บรรทัด, ป้าย "ฟรี/ออฟไลน์/ไม่ต้องล็อกอิน", ปุ่ม "เปิด →"
  - **สถานะจริงจาก `localStorage`** (อ่านอย่างเดียว ไม่เขียน): นับรายการ Harvest (`sovereign_harvest_free_v1`), ผังที่ดินล่าสุด (`sovereign_land_autosave`), บิล POS (`sovereign_pos_bills` — ตรวจชื่อคีย์จริงใน `my.html`/`pos.html` ก่อน) → ถ้ามีงานค้างแสดงป้ายอำพัน "N รายการค้าง · ทำต่อ" และปุ่มพาไปหน้าต่อ; ถ้าไม่มีแสดง "ยังไม่มีงานค้าง"
- **ช่องค้นหา + ชิปกรอง**: ทั้งหมด / ขายหน้าร้าน / เอกสาร / ที่ดิน & ฟาร์ม / ยูทิลิตี้ — กรองการ์ดด้วย `hidden` (ทำงานได้แม้ JS ปิด: มีข้อความ fallback)
- **คอลัมน์ขวา (เดสก์ท็อป)**: "มีอะไรใหม่" 3 รายการแรกจาก `changelog.html` (วันที่จริง) + การ์ด "ติดตั้งไว้ใช้ซ้ำ" ปุ่มเรียก `pwa.js`/`beforeinstallprompt` ถ้ามี (ห้ามทำปุ่มหลอก — ถ้าเบราว์เซอร์ไม่รองรับให้ลิงก์ไปคำอธิบาย)
- **แถบล่าง**: "ทุกเครื่องมือทำงานในเบราว์เซอร์ · ส่งออกไฟล์เก็บเองได้ · ลบข้อมูลทั้งหมดในคลิกเดียว" (ข้อความจริงตาม `my.html`)
- เพิ่มลิงก์ "เครื่องมือ" ในเมนู (`nav.js` ถ้าเมนูมาจากที่นั่น — ตรวจก่อนแก้) และการ์ด/ปุ่มบนหน้าแรกชี้ `tools.html`
- **ด่านตรวจใหม่ใน `scripts/audit.js`** (เขียนก่อนแก้ = red-first): หน้า 200 + skip link/main/h1 + การ์ดครบ 9 ใบและลิงก์ไม่เสีย + กรอง/ค้นหาทำงาน (Playwright: พิมพ์ "ที่ดิน" เหลือ 1 การ์ด, กดชิป "เอกสาร" เหลือตามจริง) + สถานะ resume อ่านจาก localStorage จริง (seed Harvest 2 รายการ → เห็น "2 รายการค้าง") + งบน้ำหนักหน้า ≤ 450KB (ไม่โหลด three/GSAP) + external host = 0
- **ไฟล์ที่ต้องแก้**: `tools.html` (ใหม่), `scripts/audit.js`, `sitemap.xml` (`node scripts/gen-sitemap.mjs`), `sw.js` (bump เวอร์ชัน + precache `/tools.html`), `README.md`, `scripts/gen-og-cards.mjs` (เพิ่ม tools.html เข้ารายการการ์ด), `media/og/tools.jpg` (สร้างด้วยสคริปต์เดิม), หน้าแรก (ลิงก์เข้า tools)

### เฟส P2 — หน้าแรก Sovereign Deck (`index.html` + `future-home.css/js`)

**เป้าหมาย:** ยกหน้าแรกให้เป็น "Mission Control" ตาม concept-3 โดย **ไม่ทำให้ check เดิมของ index พัง**

- **ใช้ฉากออร์/ดาวเทียมตัวจริงเดิม** (WebGL + poster fallback + canvas 2D satellites ของ PLAN-006b/c) เป็นหัวใจกลางจอ — ห้ามเปลี่ยนเป็นภาพนิ่ง
- **หัวเรื่องใหม่**: "ทุกงานของร้าน / โคจรรอบคุณ" (iridescent gradient บนคำว่า "โคจรรอบคุณ" — ใช้ `background-clip:text`)
- **Orbit Nav** (`<nav aria-label="เครื่องมือ">`): ดาวเทียม 6 ปุ่มจริงรอบออร์ = 6 เครื่องมือ (ขายหน้าร้าน → `pos.html`, ที่ดิน 8 ทิศ → `land-design.html`, Harvest Ledger → `demo.html` + badge จำนวนงานค้างจาก localStorage, ตราประทับไฟล์ → `seal.html`, เลขที่เอกสาร → `order.html`, สำรอง FB/IG → `backup.html`) — ต้องเป็น `<a>` จริง กดได้ด้วยคีย์บอร์ด มี focus ring, บนจอ < 900px เรียงเป็นการ์ด/แถว Below hero (ไม่ทับข้อความ) และ **ต้องไม่บังฉาก/เนื้อหาเดิมที่ check อยู่** (ตรวจรายการ check ของ index ใน `scripts/audit.js` ก่อนลงมือ)
- **ปุ่มหลัก**: "เปิดแผงควบคุม →" (`tools.html`) + "ดูราคา Sovereign OS" (`buy.html`) — เก็บปุ่ม/ลิงก์เดิมของ index ที่ check อาจผูก (เช่นปุ่ม buy / my / #console) ไว้ ไม่ลบ
- **Continuity Dock** (แถบใหม่ก่อน footer หรือใต้ hero): "ทำต่อจากเมื่อวาน" + ชื่องานล่าสุดจาก localStorage (Harvest/ที่ดิน/POS) + ปุ่ม "ทำต่อ" + ป้าย "เก็บในเครื่องคุณเท่านั้น · ลบได้ในคลิกเดียว" — ถ้าไม่มีข้อมูลในเครื่อง แสดงสถานะเชิญชวน "ยังไม่เริ่ม — เปิดเครื่องมือฟรี" (ห้ามสร้างข้อมูลตัวอย่างเอง)
- **การ์ดเลือกทาง 3 ใบ** (ขายหน้าร้าน / เอกสาร & บัญชี / ระบบเต็ม Sovereign OS) ถ้าหน้ายังไม่มี — ต้องไม่ซ้ำซ้อนกับ bento เดิม ให้รวมเข้ากับส่วนเดิมอย่างประหยัด
- HUD เบา ๆ: เส้นกริด/มุมกรอบ/telemetry ใน `future-home.css` — ระวังงบน้ำหนัก: reduced-motion ≤ 650KB / JS ≤ 300KB, ปกติ ≤ 2300KB, external = 0 (ด่านเดิม)
- **ด่านตรวจใหม่**: Orbit Nav มี 6 ลิงก์จริง + ทุก href เป็นไฟล์มีจริง + กดคีย์บอร์ดถึงได้ + มือถือ 390px ไม่ล้น + Dock อ่าน localStorage (seed Harvest 2 รายการ → แสดง 2 รายการค้าง + ลิงก์ `demo.html`) + headline ใหม่มีจริง + ข้อความ "272 ข้อ" (หรือจำนวน checks ล่าสุด) ยังตรงกับผล audit จริง
- **ไฟล์**: `index.html`, `future-home.css`, `future-home.js`, `scripts/audit.js`, `scripts/gen-og-cards.mjs` + `media/og/index.jpg`, `sw.js` (bump), `README.md`

### เฟส P3 — "วันนี้" Today Deck (`my.html` + ลูปกลับมาใช้ซ้ำ)

**เป้าหมาย:** หน้าภารกิจรายวันตาม concept-4 — เปิดมาแล้วรู้ทันทีว่ามีอะไรค้างและทำต่อได้ในคลิกเดียว

- ยกเครื่อง `my.html` เป็น Today Deck: หัว "วันนี้" + วันที่ภาษาไทย (สร้างจาก `new Date()` ฝั่ง client), การ์ด Continue ใหญ่ + วงแหวน conic แสดงจำนวนรายการค้าง (จากข้อมูลจริงใน localStorage เหมือน P2), เครื่องมือด่วน 4 ใบ (ลิงก์จริง), "ล่าสุดในเครื่อง" (จากข้อมูลจริง), "มีอะไรใหม่" (จาก changelog), แถบความเป็นส่วนตัว "0 คำขอออกนอกเครื่อง · 0 คุกกี้ · ลบข้อมูลทั้งหมด" (ปุ่มลบเดิมต้องทำงานเหมือนเดิม — **ห้ามทำลาย check เดิมของ my.html** ใน `audit.js`)
- เพิ่มปุ่ม/ลิงก์ `my.html` จาก nav (`nav.js`) ให้เข้าถึงง่ายขึ้น ถ้าเมนูเป็นที่เดียวของทุกหน้า
- รองรับมือถือจริง (390px): rail แนวนอนหรือยุบ, วงแหวนไม่ล้นจอ, ปุ่ม ≥ 40px
- **ด่านตรวจใหม่**: Continue ring แสดงยอดจริงหลัง seed ข้อมูล, ลิงก์เครื่องมือด่วน 4 ใบ, แถบความเป็นส่วนตัว, วันที่ไทยไม่ error ในเบราว์เซอร์ที่ timezone ต่าง (ทดสอบใน Playwright ด้วย timezoneId ต่างกัน 1 รอบ), overflow 0, ไม่มี console error
- **ห้ามทำ**: streak รายวัน/แจ้งเตือนปลอม/รีวิว/ตัวนับยอดผู้ใช้ปลอม

### เฟส P4 — Polish + หลักฐาน

- `scripts/gen-og-cards.mjs` สร้างการ์ดจริงของ `tools.html` (และ `my.html` ถ้ายังไม่มี) → `media/og/*.jpg` 1200×630
- `node scripts/gen-sitemap.mjs` (lastmod สด ครบทุกหน้า) · `sw.js` bump + precache หน้าใหม่
- `README.md` เพิ่มหัวข้อ PLAN-007 + อัปเดตตัวเลข audit/หน้าแรก
- ตรวจ live ด้วย `curl.exe` + node UTF-8 และ Playwright กับเว็บจริง; ดู CI `gh run list --repo krisakornutama/project-sovereign --limit 6`
- append entry `SITE-RETURN-0xx` ใน `docs/LIVING-QUEUE.md` (repo หลัก) ต่อเฟส พร้อม commit sha / CI run id / live checks

---

## 4. ขั้นตอนทำงาน + ด่านผ่าน (ทุกเฟสเหมือนกัน)

```powershell
cd 'E:\My work\sovereign-site-wt'
# 1) red-first: เพิ่ม check ใหม่ใน scripts/audit.js ก่อนแก้หน้า (ต้องเห็น FAIL + exit 1)
node scripts/audit.js *> 'E:\My work\Project Sovereign Origin\.freebuff\logs\site-audit-<phase>-red.log'
# 2) แก้หน้า/สคริปต์
# 3) green: ต้องได้ AUDIT CLEAN exit 0
node scripts/check-copy.mjs
node scripts/audit.js *> 'E:\My work\Project Sovereign Origin\.freebuff\logs\site-audit-<phase>-green.log'
# 4) commit + push ทั้ง branch และ main
git add -A; git commit -m "<type>(deck) PLAN-007 P<phase>: ..."
git push origin ai/land-design-tool
git push origin HEAD:main
# 5) เฝ้า CI (Audit site ~9-10 นาที, Pages ~30-45 วิ)
gh run list --repo krisakornutama/project-sovereign --limit 6
# 6) ตรวจเว็บสด + append LIVING-QUEUE (repo หลัก, ผ่าน temp branch จาก origin/main)
```

- `PLAYWRIGHT_CHROMIUM_PATH="$env:LOCALAPPDATA\ms-playwright\chromium_headless_shell-1255\chrome-headless-shell-win64\chrome-headless-shell.exe"`
- audit sweep ใช้พอร์ต 4919 ห้ามเอาไปใช้ซ้ำกับเซิร์ฟเวอร์ทดลอง (ใช้ 492x)
- ห้าม commit `.tmp-*` / `.freebuff` logs ลง repo เว็บ · ไฟล์ชั่วคราวทุกตัวอยู่ใน `E:\My work\Project Sovereign Origin\.freebuff\`
- **ทุก phase: ต้องเขียว + push + ตรวจ live ก่อนเริ่ม phase ถัดไป**

## 5. ข้อห้าม (ห้ามละเมิด)

- ห้ามเพิ่ม dependency / เปลี่ยน `package.json` ของ repo เว็บ (เป็นสคริปต์เทสต์เท่านั้น) โดยไม่ถามเจ้าของ
- ห้ามแตะ `sovereign-os/infra/.env`, ห้าม restart/migrate/deploy โปรเจ็กหลัก (Cold Soak), ห้าม force push
- ห้ามแตะไฟล์ critical ของโปรเจ็กหลัก (`src/pages/_app.tsx`, `_document.tsx`, `globals.css`, `navigation.ts`, stores, `package.json`) — งานนี้เป็น repo เว็บ static เท่านั้น
- ห้ามลบ/แก้ entry เก่าใน `docs/LIVING-QUEUE.md` (append-only) และใน `docs/` ของ repo นี้
- ห้ามใส่รีวิว/ตัวเลขผู้ใช้/ความเห็นปลอม · ห้ามใช้คำรับรองที่ไม่มีหลักฐาน · ห้ามเพิ่ม analytics/คุกกี้ (endpoint analytics เป็นงานเจ้าของเท่านั้น)
- ปุ่ม/ฟีเจอร์ที่ทำไม่ได้จริง (เช่น install prompt ที่เบราว์เซอร์ไม่รองรับ) ต้องบอกตรง ๆ ไม่ทำปุ่มหลอก
- บนมือถือต้องไม่ล้นจอ (`overflow=0`), ปุ่มแตะ ≥ 40px, ไม่มี console/page error

## 6. ไฟล์ที่เกี่ยวข้อง (แผนที่เร็ว)

- `index.html`, `future-home.css`, `future-home.js`, `future-scene.js` — หน้าแรก + ฉากออร์ (PLAN-006b/c อยู่ที่นี่)
- `my.html`, `pos.html`, `demo.html`, `land-design.html`, `seal.html`, `backup.html`, `order.html`, `procurement.html`, `release-verify.html`, `search.html` — เครื่องมือ
- `nav.css`, `nav.js`, `pwa.js`, `sw.js`, `manifest.webmanifest`, `fonts/fonts.css` — โครงเว็บ
- `scripts/audit.js` — ด่านตรวจหลัก (272 checks ก่อนเริ่ม PLAN-007 → ปัจจุบัน 286 checks) · `scripts/check-copy.mjs` — ตรวจภาษาไทย/มาร์กอัป
- `scripts/gen-sitemap.mjs`, `scripts/gen-og-cards.mjs`, `scripts/serve.mjs`
- `docs/PLAN-007-SOVEREIGN-DECK.md` (ไฟล์นี้), `docs/plan-007/*.jpg` (ภาพเป้าหมาย)
- `README.md` — สรุปฟีเจอร์และประวัติ PLAN

---

## 7. ความคืบหน้า (progress log — อัปเดต 2026-12-31)

### เป้าหมายที่ตกลงกัน (จากภาพอ้างอิง 4 ใบใน `docs/plan-007/`)

| # | เป้าหมาย | สถานะ | หลักฐาน |
|---|---|---|---|
| G1 | หน้าแรกเป็น Sovereign Deck **ตรงภาพ concept-3** — Orbit Nav วงแหวน + ขีด ticks รอบออร์, headline ไล่สี, Continuity Dock ด้านล่าง, ปุ่มไล่สี cyan→amber | ✅ done | `e2588e0` · audit 286 · CI `52929848000` · live `index-deck-live.jpg` |
| G2 | `my.html` เป็น Today Deck **ตรงภาพ concept-4** — แถบบนแบรนด์+ค้นหา, rail ไอคอน, การ์ด Continue + วงแหวน, เครื่องมือด่วน 4 ใบ, สองคอลัมน์ล่าสุด/มีอะไรใหม่, แผงขวาแบบอุปกรณ์, แถบความเป็นส่วนตัว | ✅ done | `67c7401` · audit 286 · CI `52923812544` · live `my-new.jpg` |
| G3 | `tools.html` Tools Hub (Tools / concept-2) ใช้งานได้จริง — 9 การ์ด, ค้นหา+ชิป, resume จาก localStorage, ติดตั้ง PWA แบบซื่อสัตย์ | ✅ done (ฟังก์ชัน) · ⬜ ยังไม่รื้อดีไซน์ตาม concept-2 | `7dc9360` · audit 278 ณ ตอนนั้น (รวมใน 286 ปัจจุบัน) |
| G4 | งบน้ำหนัก/ความปลอดภัย/ความเป็นส่วนตัว — external host 0, ไม่มี analytics/คุกกี้, มือถือ overflow 0, ปุ่ม ≥ 40px | ✅ done | audit กลุ่ม PLAN-006/PLAN-007 ทุกครั้งเขียว |
| G5 | หลักฐานครบทุกเฟส — commit + CI + live + ภาพ + คิว `docs/LIVING-QUEUE.md` | ✅ done | SITE-RETURN-003, 015, 016, 017, 018, 019 |

### บันทึกเหตุการณ์

- **2026-12-31 · P0–P1** — แผน + ภาพเป้าหมาย (`da53f42`, `SITE-RETURN-013`) · `tools.html` 9 การ์ด (`7dc9360`, `SITE-RETURN-014`, audit 278)
- **2026-12-31 · P2 รอบแรก** — Orbit Nav 6 ลิงก์ + Continuity Dock (`0eddc79`, `SITE-RETURN-015`, audit 282, SW v16)
- **2026-12-31 · P3 รอบแรก + P4** — `my.html` เพิ่มส่วน Today Deck (`0d72d83`, `SITE-RETURN-016`, audit 286) · OG card `my.jpg` + sitemap + changelog (`17c1409`, `SITE-RETURN-017`)
- **2026-12-31 · ทบทวนการออกแบบ** — เจ้าของทักว่า "การออกแบบไม่ตรงกับที่วางแผนไว้" → รื้อ `my.html` ตามภาพ concept-4 (`67c7401`, `SITE-RETURN-018`, audit 286, CI `52923812544`, SW v18) → รื้อ `index.html` ตามภาพ concept-3 (`e2588e0`, `SITE-RETURN-019`, audit 286, CI `52929848000`, SW v19)
- **2026-12-31 · สถานะปัจจุบัน** — หน้าแรก + `my.html` ตรงภาพเป้าหมายทั้งคู่ · audit **286 checks เขียวทุกครั้ง** · `check-copy` PASS 54 ไฟล์ · sitemap 52 urls · SW v19

### งานที่ยังเหลือ / ทางเลือกถัดไป

- ⬜ **รื้อ `tools.html` ตามภาพ concept-2** (ถ้าเจ้าของต้องการ): แถบบนแบรนด์ + ช่องค้นหา, การ์ดเครื่องมือ 6+ ใบพร้อมไอคอน, คอลัมน์ "มีอะไรใหม่" + "ติดตั้งไว้ใช้ซ้ำ", แถบความเป็นส่วนตัวล่าง — ฟังก์ชันเดิมครบแล้ว เหลือแค่จัดวาง/สีให้ตรงภาพ
- ⬜ อัปเดตภาพ `concept-*.jpg` ใน `docs/plan-007/` ให้ตรงกับของจริงหลัง redesign (ถ้าต้องการให้ภาพเป้าหมายกับหน้าจริงเป็นชุดเดียวกัน)
- ✅ ไม่มีงานค้างอื่นใน PLAN-007
