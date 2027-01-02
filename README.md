# Portfolio — Project Sovereign

เว็บโชว์ผลงานแบบ static หลายหน้า (`index.html` = ทัวร์ทั้งระบบ + `projects.html` = ผลงานทีละชิ้น + ฟอร์มติดต่อ + `livestock.html` = ปศุสัตว์ + `fishery.html` = แบบแปลนการประมง + `farm.html` = เกษตร&สมุนไพร + `iot.html` = บ้าน IoT + `education.html` = โมดูล AI สอนลูก + `water.html` = ชัยภูมิน้ำ (แนวคิดรางน้ำ-บ่อ-พื้นที่เพาะปลูกแบบค่ายกล 8 ทิศ) + `land-design.html` + `land-design.js` = เครื่องมือออกแบบที่ดินค่ายกล 8 ทิศ (อัตโนมัติ 8 ทิศ / ลากวางโมดูลเองบนผัง 3D หมุน/เอียง/ซูม/เลื่อนภาพได้ (รองรับมือถือ: pinch สองนิ้ว + ปุ่มซูม − +) + บันทึก/เปิดไฟล์แบบแปลน JSON และลิงก์แชร์ผังพร้อมมุมมอง — ประมวลผลในเบราว์เซอร์ 100%) + `books.html` = คลังหนังสือของนักเขียน: ผลงานที่ลงพิมพ์+ลิงก์แหล่งเดิม และชั้นหนังสือที่อ่าน + `search.html` = ค้นหาทั้งเว็บจากช่องเดียว + `en.html` = หน้าแรกภาษาอังกฤษ + `me.html` = หน้ารวมช่องทางผู้เขียน (Person schema + link-in-bio สำหรับ SEO ชื่อ "กฤษกรณ์ อุตมะ / Krisakorn Utama") + `release-verify.html` = หน้าตรวจ release: ประกาศ fingerprint ของกุญแจที่เซ็นไฟล์และคำสั่งตรวจที่ผู้ใช้คัดลอกไปรันได้ (ช่องทางที่สองนอก GitHub) + `my.html` = หน้างานของฉัน: รวมบิลขายออฟไลน์ ออเดอร์เดโม และเช็กลิสต์สำรองไว้ที่เดียว พร้อมสำรอง/กู้คืนข้อมูลรวมเป็นไฟล์ JSON เดียว · แสดงผังออกแบบล่าสุดจาก land-design + เตือนสำรองทุก 7 วัน (ใช้เวลา backup ล่าสุดร่วมกับ my.html บน pos.html และ demo-os.html + ปุ่มไปสำรองข้อมูลที่ my.html) · แยกข้อมูลตัวอย่างออกจากงานจริง · pos.html จำรายการสินค้าประจำร้าน (`sovereign_pos_products`) + ปุ่ม "แก้ราคา" บนชิปสินค้าเพื่อเปลี่ยนราคาโดยไม่ต้องพิมพ์ชื่อใหม่ · land-design จำผังล่าสุดในเครื่องอัตโนมัติ (`sovereign_land_autosave` เปิดต่อได้ที่ `land-design.html#mine`) · search.html ค้นครบทุกเครื่องมือ · demo.html = Harvest Ledger โหมดใช้ฟรีไม่จำกัดในเบราว์เซอร์ (โหลดตัวอย่างใช้ฟรี 3 บทความ + ตัวอย่างชุดใหญ่ +6 บทความ · วางลิงก์หรือโค้ด HTML แล้วดึงหัวข้อ คำอธิบาย จำนวนคำ H1 ลิงก์ รูปภาพ · บัญชีเก็บในเครื่อง ค้นหา เรียงตามวัน/ชื่อ/จำนวนคำ ลบ แก้ชื่อ/โน้ต/แท็ก ติ๊กเลือกหลายรายการเพื่อลบเป็นชุด/ส่งออกเฉพาะที่เลือก และเลิกทำการลบได้ · ส่งออก JSON/CSV/Markdown ไม่จำกัดครั้ง ไม่มีเครดิต ไม่มีเพย์วอลล์ · คัดลอกลิงก์แชร์ (สูงสุด 30 รายการ) ผู้รับเปิดแล้วระบบเสนอเพิ่มเข้าบัญชีพร้อมข้ามรายการซ้ำ · เปิดไฟล์ HTML/TXT จากเครื่องหรือลากไฟล์มาวางก็ได้ · นำเข้า JSON ได้ทั้งไฟล์ส่งออก Harvest และไฟล์สำรองรวมจาก `my.html` (รวมรายการ + ข้ามรายการซ้ำด้วยชื่อกับลิงก์) · บุ๊กมาร์ก "เก็บหน้านี้" สำหรับคัดลอกโค้ด HTML ของหน้าปัจจุบัน · บัญชี Harvest ถูกสำรอง/กู้คืนรวมใน `my.html` (คีย์ `sovereign_harvest_free_v1` + การ์ดลิงก์ไป `demo.html#ledger`) — เวอร์ชันเซิร์ฟเวอร์เดิมเป็น iframe ที่โหลดเมื่อกดเท่านั้น) + `vendor/` = สำเนาไลบรารีที่หน้าแรกใช้ (GSAP 3.13.0 3 ไฟล์ + Lenis 1.3.4 + Three.js 0.170.0 core กับ addon 10 ไฟล์) ถือไว้ใน repo เอง ไม่โหลดจาก CDN ตอนรันไทม์ ลดความเสี่ยง supply chain และใช้ออฟไลน์ได้ + `pwa.js` = ลงทะเบียน `sw.js` (ออฟไลน์) เฉพาะเว็บจริงบน HTTPS + `manifest.webmanifest` = ติดทุกหน้าแล้ว (ทุกหน้าโหลด `pwa.js` และลิงก์ manifest) + `sitemap.xml`/`robots.txt` = ให้ bot ทุกตัว crawl ครบทุกหน้า) — ไม่มี build step ไม่มี dependency โฮสต์ฟรีด้วย GitHub Pages

**ที่อยู่จริงของเว็บนี้:** <https://sovereignoriginshop.dpdns.org/> — repo `project-sovereign` บน GitHub Pages ถูกตั้ง custom domain ชี้โดเมนนี้แล้ว canonical / og:url / og:image / JSON-LD / `sitemap.xml` / `robots.txt` ในโฟลเดอร์นี้ชี้ที่โดเมนนี้ทั้งหมด (อย่าใส่ที่อยู่ `<ชื่อผู้ใช้>.github.io/<ชื่อ repo>/` ลงในเนื้อหาหน้าเว็บ)

## วิธีขึ้น GitHub Pages (เลือกทางใดทางหนึ่ง)

### ทางที่ 1 — อัปโหลดผ่านหน้าเว็บ GitHub (ง่ายสุด ไม่ต้องใช้ git)

1. สมัคร/ล็อกอิน GitHub แล้วสร้าง repository ใหม่ ตั้งชื่อเช่น `project-sovereign` → **Public**
2. กด **uploading an existing file** แล้วลากไฟล์จากโฟลเดอร์ `portfolio/` ขึ้นไปให้ครบทุกไฟล์ที่เว็บใช้ — หน้าเว็บ 13 ไฟล์ (`index.html`, `projects.html`, `livestock.html`, `fishery.html`, `farm.html`, `iot.html`, `education.html`, `water.html`, `books.html`, `search.html`, `en.html`, `me.html`, `release-verify.html`) + `nav.css` + `nav.js` (เมนูหมวดฝั่งซ้าย + drawer มือถือ — ทุกหน้าโหลดสองไฟล์นี้) + `sitemap.xml` + `robots.txt` + **`og.png` (การ์ดแชร์เวลาแปะลิงก์ — ทุกหน้ามี meta ชี้ไฟล์นี้)** + **ไฟล์คีย์ IndexNow (`.txt` ชื่อ 32 ตัวอักษรอังกฤษ-ตัวเลข เนื้อหาในไฟล์ = ชื่อไฟล์เอง — ต้องอยู่ root เว็บ ไม่งั้นการยิง IndexNow จะถูกปฏิเสธ)** + `.nojekyll` + `README.md`
   - ถ้าหาไฟล์ `.nojekyll` ไม่เจอใน Explorer (เป็นไฟล์ที่ขึ้นต้นจุด) ให้ข้ามก่อน — ดูขั้น 4
3. กด **Commit changes**
4. ถ้ายังไม่ได้ใส่ `.nojekyll`: ใน repo กด **Add file → Create new file** ตั้งชื่อว่า `.nojekyll` (เนื้อหาว่าง) → Commit
5. ไปที่ **Settings → Pages** → Source: **Deploy from a branch** → Branch: `main` + `/ (root)` → Save
6. รอ 1–2 นาที แล้วเปิดลิงก์ที่หน้า Settings→Pages บอก (รูปแบบ `https://<ชื่อผู้ใช้>.github.io/<ชื่อ repo>/`)

### ทางที่ 2 — git (ถ้าคุ้นเคยใช้ command line)

```bash
# ในโฟลเดอร์ portfolio/
git init
# og.png + ไฟล์คีย์ IndexNow (.txt 32 ตัวอักษร) ต้องขึ้นไปด้วย ไม่งั้นการ์ดแชร์กับการยิง IndexNow ใช้ไม่ได้
git add *.html nav.css nav.js sitemap.xml robots.txt og.png .nojekyll README.md
git commit -m "portfolio: Project Sovereign showcase — self-hosted commerce OS with Thai tax engine + AI kids education"
git branch -M main
# สร้าง repo เปล่าบน GitHub ก่อน (ชื่อ project-sovereign) แล้วแก้ชื่อผู้ใช้ด้านล่าง:
git remote add origin https://github.com/<ชื่อผู้ใช้>/project-sovereign.git
git push -u origin main
```

แล้วเปิด **Settings → Pages → Deploy from a branch → main / (root)** เหมือนทางที่ 1

## อัปเดตหน้าเว็บภายหลัง

แก้ไฟล์ใน `portfolio/` แล้ว commit+push ขึ้น `main` — workflow **"Deploy portfolio"** จะ sync → push ไป mirror repo → รอ Pages deploy เสร็จ → ยิง IndexNow ให้เองทั้งหมด (ทำงานเมื่อไฟล์ใน `portfolio/**` เปลี่ยนบน main เท่านั้น; audit ต้องผ่านก่อนทุกครั้ง)

> ครั้งแรกที่ใช้: เพิ่ม secret `PAGES_TOKEN` (repo `sovereign-origin` → Settings → Secrets and variables → Actions) — token แบบ fine-grained ที่มีสิทธิ์ read/write contents ของ repo `project-sovereign` หนึ่งเดียว

หรือจะรัน publish จากเครื่องตัวเองก็ได้ (sync → commit → push → ยิง IndexNow — คำสั่งเดียวจบ):

```bash
node tools/publish-portfolio.mjs --watch        # --watch = รอ CI จนจบ · --no-indexnow = ข้ามการยิง IndexNow
```

> ถ้า publish ด้วยมือ (push เอง) ให้ยิง IndexNow เองด้วย `node tools/indexnow-notify.mjs` — เครื่องมือค้นหา (Bing/Yandex/Seznam/Naver) จะได้คิวมา crawl หน้าใหม่ทันทีแทนที่จะรอเป็นเดือน

## ให้ Google จัดทำดัชนีเว็บ (ทำครั้งเดียว ~10 นาที)

ทำใน Google Search Console ด้วยบัญชี Google ของเจ้าของ — แท็กยืนยันวางรอบนหน้าแรกแล้ว ทำตามคู่มือทีละคลิก: [`docs/google-search-console-guide.md`](../docs/google-search-console-guide.md)

## ตั้งค่าฟอร์มติดต่อให้ส่งเข้าอีเมลจริง (สมัครฟรี 1 ครั้ง ~3 นาที)

ฟอร์มใน `projects.html` ทำงานได้ทันทีแม้ไม่ตั้งค่า (กดส่ง = เปิดแอปอีเมลของผู้ใช้) แต่ถ้าอยากให้ส่งเข้าอีเมลคุณตรง ๆ:

1. สมัครฟรีที่ [formspree.io](https://formspree.io) → สร้าง **New form** → ตั้งชื่อว่า Project Sovereign
2. คัดลอก **endpoint** ที่ได้ (หน้าตาแบบนี้: `https://formspree.io/f/abcd1234`)
3. เปิดไฟล์ `projects.html` หาบรรทัด `var FORM_ENDPOINT = '';` แล้วใส่ endpoint ไว้ในเครื่องหมายคำพูด
4. ใน Formspree → Settings → ใส่อีเมลคุณเป็นปลายทางรับ
5. อัปโหลดไฟล์ทับขึ้น GitHub — เสร็จ ฟอร์มจะส่งเข้าอีเมลคุณจริง (ฟรี 50 ข้อความ/เดือน พอสำหรับเว็บโชว์)

## หมายเหตุ

- ทุกหน้าเป็น static HTML ไฟล์เดียวจบในตัวเอง: CSS/JS ฝังในไฟล์นั้น ๆ อยู่แล้ว (ไม่มี build step ไม่มี dependency), **ฟอนต์ self-hosted** ที่ `/fonts/fonts.css` (ดูหัวข้อ PLAN-001 — ไม่มี request ไป Google CDN แล้ว)

## PLAN-009 · Living Site 2.0 — P0: ฉาก 3D วิ่งลื่น + เทสต์เฝ้าฉาก

- **แผน**: [`docs/PLAN-009-LIVING-SITE.md`](docs/PLAN-009-LIVING-SITE.md) — วินิจฉัย "ดาวเทียมไม่ขยับ" (ชั้น CSS ทับฉากกินเฟรม ~44% + blur ~28% จนตัวคุมคุณภาพลดจนสุด) + แผน 7 เฟส P0→P6
- **P0 ทำแล้ว**: `window.__scene__` (fps/quality/beads/core วัดได้จากเทสต์) · แกน 3D จริงอยู่กลางวง Orbit Nav (≤ 40px ที่ 1280/1440) · ตัด `backdrop-filter` ปุ่มโคจร · แกน CSS นิ่งเป็นวงบาง · tick ring/sweep เป็น SVG หมุนด้วย transform ล้วน · ตัวคุมคุณภาพสั่ง `html.perf-lite` (level 1 = ตัด blur ของ `.nav` · ต่ำกว่า ~38fps) / `html.perf-min` (level 2 = ตัดของตกแต่งนิ่ง tick/halo/แกน CSS · ต่ำกว่า ~22fps) — **ไม่แตะวงที่หมุนได้ (sweep, ปุ่ม 6 ใบ) และฉาก 3D** · fallback poster 8s → 3.5s + `__orbFallback__`
- audit กลุ่ม `PLAN-009` เพิ่ม 4 checks (scene motion ≥ 18px/1.2s + fps ตามชนิด GPU · overlay budget + source ไร้ blur/box-shadow-keyframes/conic/mask · governor force 1/2/0 · core align) — รวม **292 ด่าน**
- **P1–P2 ทำแล้ว**: เปลือกเดียวทุกหน้า (`shell.css`/`shell.js` + `header.sh-bar`) · Command Palette `Ctrl/⌘+K` + `search-index.json` + Speculation Rules · `tokens.css` กลางทุกหน้า + ยกเครื่อง 6 หน้าดีไซน์เก่า (`land-design.css` แยกไฟล์)
- **P3–P6 ทำแล้ว (2 ม.ค. 2027)**: PWA ออฟไลน์ครบ 54 หน้า (`sw.js` v30, `PRECACHE` ครบ + fallback) · `offline.html` หน้า static จริง (noindex, อยู่ใน precache) · manifest มี `id`/`start_url`/`scope` `/`, 3 shortcuts, PNG icon 192/512 (เรนเดอร์จาก `favicon.svg`, `scripts/gen-pwa-icons.mjs`) + 2 screenshots จริง · update toast แท่งล่าง `role=status` "มีเวอร์ชันใหม่ — โหลดใหม่" (ไม่ reload เอง, กดแล้วส่ง `SKIP_WAITING` ถึง `sw.js`) · a11y sweep (ทุกปุ่มบนมือถือ ≥ 44×44 · ข้อความใน `<main>` 6 หน้าหลักผ่าน WCAG AA · `@media (forced-colors: active)` + `prefers-contrast: more` · reduced-motion ทุกหน้ายกเว้นหน้าแรกตามมติ) · งบ 8 หน้าหลัก (JS ≤ 300KB · CSS ≤ 80KB · รวม ≤ 700KB · external 0 · failed 0) · `buy.html` เปลี่ยน `demo.gif` (1.06MB) เป็น `<video preload="none" poster>` (webm+mp4+poster, ไม่โหลดในวิวแรก) · RUM first-party (`track.js` วัด LCP/CLS/INP ด้วย buffered PerformanceObserver เก็บใน `sessionStorage` คีย์ `sovereign_rum_v1`, อ่านได้ทาง `window.__track.metrics()`, ส่งเมื่อตั้ง `RUM_ENDPOINT` เท่านั้น) · แก้หน้าดาวเทียม: 2 ดวงหมุนทิศเดียวกับ 6 ปุ่ม · `perf-min` ยังเห็นเส้นวงประ · แกน 3D หด 0.86 เท่าและ lerp ตามเวลา (`1 - exp(-dt*6)`)
- audit รวม **312 ด่าน** — เพิ่ม 11 checks: `pwa precache all pages` · `pwa manifest` · `pwa update toast` · `motion` (reduced-motion sweep) · `touch targets` · `contrast main text` · `forced-colors` · `budget 8 key pages` · `rum` · `satellite orbit coherence` · `core glide-in`
- **หมายเหตุ**: ด่านเดิม `PLAN-008 orbit motion` ปรับเงื่อนไข hasCore ตามมติเจ้าของ (ห้ามมี `.orb-sat` ซ้อนทับดาวเทียม 3D) · บนเครื่อง software-GL (SwiftShader/CI) ด่าน budget ใช้ floor 0.55 (composite ของปุ่มเหนือ canvas มีต้นทุนคงที่) ส่วนการ์ดจอจริงใช้ 0.78

## PLAN-007 · Sovereign Deck — เครื่องมือทุกตัวอยู่ที่เดียว

- **แผน + ภาพเป้าหมาย**: [`docs/PLAN-007-SOVEREIGN-DECK.md`](docs/PLAN-007-SOVEREIGN-DECK.md) · ภาพคอนเซ็ปต์ 4 ใบ [`docs/plan-007/`](docs/plan-007/) (สกรีนช็อตจาก HTML/CSS จริง) — P1 Tools Hub · P2 หน้าแรก Sovereign Deck · P3 Today Deck (`my.html`) · P4 polish
- **P1 `tools.html` (Tools Hub)**: หน้าเดียวรวมเครื่องมือฟรี **9 ใบ** (ขายออฟไลน์ · ออกแบบที่ดิน 8 ทิศ · Harvest Ledger · ตราประทับไฟล์ · เลขที่คำสั่งซื้อ · ชุดเอกสารจัดซื้อ · ตรวจไฟล์ที่ดาวน์โหลด · สำรองข้อมูล Facebook และ Instagram · ค้นหาทั้งเว็บ) — การ์ดทุกใบลิงก์หน้าจริง (audit ตรวจว่า href มีไฟล์อยู่จริงและไม่ซ้ำ) · ช่องค้นหา + ชิปกรอง 5 หมวด (ทั้งหมด / ขายหน้าร้าน / ที่ดิน &amp; ฟาร์ม / เอกสาร / ยูทิลิตี้) ทำงานด้วย `hidden` ล้วน · **การ์ด "ทำต่อจากที่ค้าง"** อ่านค่าจริงจาก `localStorage` เท่านั้น (`sovereign_pos_bills`, `sovereign_harvest_free_v1`, `sovereign_land_autosave`, `sovereign_bk_check`) → แสดงจำนวนงานค้าง + ลิงก์ไปทำงานต่อ + ป้ายบนการ์ดที่เกี่ยวข้อง โดยไม่เขียนทับข้อมูลของเครื่องมืออื่น (ถ้าในเครื่องว่างแสดงสถานะเชิญชวน ไม่สร้างข้อมูลตัวอย่าง) · คอลัมน์ขวา "มีอะไรใหม่" (วันที่จริงจาก `changelog.html`) + "ติดตั้งไว้ใช้ซ้ำ" (ปุ่มติดตั้งโผล่เฉพาะเมื่อเบราว์เซอร์ยิง `beforeinstallprompt` จริง ไม่มีปุ่มหลอก + วิธีติดตั้งเอง) · ลิงก์เข้าเมนูจาก rail ของ `my.html`/`search.html`, ส่วนเครื่องมือฟรีของ `index.html`, เพิ่มในดัชนี `search.html`, `sitemap.xml` (52 urls), SW v15 precache `/tools.html`
- audit กลุ่ม `PLAN-007` ระยะ P1 เพิ่ม 4 checks (source 9 การ์ด+5 หมวด+ไม่มีทรัพยากรนอกเว็บ · behavior ค้น/กรอง · resume จาก localStorage จริง · งบ ≤ 450KB + ปุ่มติดตั้งไม่หลอก) รวมเป็น **278 checks**
- **P2 หน้าแรก Sovereign Deck**: headline ใหม่ "ทุกงานของร้าน โคจรรอบคุณ" (คำหลังเป็นตัวอักษร gradient ไล่สี — เพิ่มกฎให้ word span ของ SplitText ด้วย เพราะ `background-clip:text` บน `<em>` เปล่ามองไม่เห็น) · **Orbit Nav** 6 ดาวเทียมเป็น `<a>` จริง (`demo.html` Harvest Ledger · `land-design.html` · `seal.html` · `pos.html` · `order.html` · `backup.html`) มี focus ring, จอ <1080px เปลี่ยนเป็นการ์ด 2 คอลัมน์ · **Continuity Dock** (`#dock`) อ่าน `localStorage` ชุดเดียวกับ `tools.html` (อ่านอย่างเดียว) → ว่าง = ข้อความเชิญ "ยังไม่เริ่ม" + ปุ่มไป `tools.html`, มีงานค้าง = "N รายการค้างในเครื่อง" + ปุ่ม "ทำต่อ" ไปเครื่องมือที่มีงาน + ป้ายตัวเลขบนดาวเทียม · ปุ่มหลัก "เปิดแผงควบคุม" → `tools.html` และ "ดูราคา Sovereign OS" → `buy.html` · การ์ด OG หน้าแรกถ่ายใหม่ (`media/og/index.jpg`) + orb poster ถ่ายใหม่ · SW v16
- audit กลุ่ม `PLAN-007` ระยะ P2 เพิ่ม 4 checks (source 6 ลิงก์จริง+headline+dock+keys+gradient · behavior 6 ดาวเทียม desktop/mobile ไม่ทับ hero copy + focus ได้ · dock อ่าน localStorage จริงทั้งตอนว่างและตอนมีข้อมูลตัวอย่าง · ประตูด่าน: เลข "ด่านตรวจอัตโนมัติ N ข้อ" บนหน้าแรกต้องเท่ากับจำนวน check จริง) รวมเป็น **282 checks**
- **P3 Today Deck (`my.html`)**: หัว "วันนี้" + วันที่ไทยสร้างฝั่ง client (`#todayDate`, `toLocaleDateString('th-TH')` ใน try/catch — timezone ไหนก็ไม่ error) · การ์ด **Continue** + วงแหวน conic (`#contRing`/`#contCount`/`#contGo`) นับรายการค้างจาก `localStorage` จริง (บิล + บทความ Harvest + ผังที่ดิน + เช็กลิสต์สำรองที่ยังไม่ครบ 8 ข้อ) → ว่าง = "ยังไม่มีงานค้าง" + ปุ่มไป `tools.html`, มีงาน = "ทำต่อจาก …" + ปุ่มไปงานล่าสุด · **เครื่องมือด่วน 4 ใบ** (`#quick a.qtool`: `pos.html`, `land-design.html`, `demo.html#ledger`, `verify.html`) · "มีอะไรใหม่" 3 รายการจาก `changelog.html` · แถบ `#privacyBar` "0 คำขอออกนอกเครื่อง · 0 คุกกี้" + ลิงก์ "ลบข้อมูลทั้งหมด" → `#backup` · id เดิมทั้งหมดของ `my.html` คงไว้ · SW v17
- audit กลุ่ม `PLAN-007` ระยะ P3 เพิ่ม 4 checks (source: h1/date/ring/4 ลิงก์จริง/whatsnew/privacyBar · behavior: ring อ่าน localStorage จริงทั้งตอนว่างและตอน seed 2 บทความ + 1 บิล = 3 ค้าง → CTA `demo.html#ledger` · timezone `America/Los_Angeles` วันที่ไทยไม่ error · มือถือ 390px วงแหวน/ปุ่ม/การ์ดไม่ล้นจอ ≥ 40px) รวมเป็น **286 checks**
- **P4 Polish (31/12/69)**: OG card จริงของ `my.html` (`media/og/my.jpg` 1200×630, ตรวจ bytes + ไฟล์มีจริง; `scripts/gen-og-cards.mjs` เพิ่ม `['my.html','my.jpg']`) → `my.html` ชี้ `og:image`/`twitter:image` ของตัวเอง · `sitemap.xml` regenerate (52 urls, lastmod 2026-12-31) · `changelog.html` เพิ่มรายการ 31 ธันวาคม 2026 — Sovereign Deck (หน้าแรก, tools.html, my.html วันนี้, เตือนสำรองข้อมูล) + `#whatsnew` ของ `my.html` ชี้รายการนี้ · SW v17 precache `/my.html` · ตรวจเว็บสด + ภาพหลักฐาน `today-deck-desktop.png`, `today-deck-mobile.png`
- **P3 redesign + P2 redesign (31/12/69)**: `my.html` รื้อตาม concept-4 (แถบบนแบรนด์ + ช่องค้นหา, rail ไอคอน, การ์ด Continue ขอบอำพัน + วงแหวน conic, การ์ดเครื่องด่วนมีไอคอน, สองคอลัมน์ล่าสุด/มีอะไรใหม่, แผงขวาแบบอุปกรณ์, แถบความเป็นส่วนตัว) · หน้าแรกจัดวางใหม่ตาม concept-3 — Orbit Nav 6 ดาวเทียมเป็น**วงแหวนพร้อมขีด ticks** (`repeating-conic-gradient` + dashed inner orbit) รอบออร์กลางจอ, ปุ่มหลักไล่สี cyan→amber, headline `โคจรรอบคุณ` ไล่สี cyan→violet→amber, Continuity Dock เป็นการ์ดขอบบางมีแถบไล่สีซ้าย + วงแหวนเปอร์เซ็นต์ (`#dockRing/#dockPct`) + ปุ่ม "ทำต่อ" ไล่สี · จอ <1080px ยังเป็นการ์ด 2 คอลัมน์ · OG card `media/og/index.jpg` + `media/orb-poster.jpg` ถ่ายใหม่ · SW v19

## PLAN-006 · Accessibility baseline + share cards จริงรายหน้า

- **skip link ทุกหน้า**: `<a class="skip-link" href="#main">ข้ามไปเนื้อหาหลัก</a>` (EN: `Skip to main content`) เป็น focusable ตัวแรกของหน้า ซ่อนไว้จนกด Tab (CSS ใน `legal.css`, `future-home.css`, `nav.css` + inline ของหน้าที่ไม่มี shared CSS) — audit วัดจริงในเบราว์เซอร์ว่าโฟกัสแล้วลอยขึ้นมาเห็นได้ + ชี้เป้า `<main id="main">` เดียว
- **`<main id="main">` ครบ 52 หน้า** (เดิม 41 หน้าไม่มี id · `reel.html` ไม่มี `<main>` เลย และมี 3 `<h1>` → เหลือ 1 + scene อื่นเป็น `<h2 class="h1">`)
- **id ซ้ำแก้แล้ว**: `index.html` เคยมี `id="faq"` สองที่ (span ซ่อน + section) → section เป็นเจ้าของ id + `scroll-margin-top:90px`
- **focus-visible ครบ**: ทุกหน้ามี `:focus-visible` outline ใน CSS ที่โหลดจริง (audit สแกน CSSOM)
- **share cards จริง 12 ใบ** (`media/og/*.jpg` 1200×630): สกรีนช็อตหน้าจริงด้วย `scripts/gen-og-cards.mjs` (Playwright + static server ในตัว · ไม่ใช้ `reducedMotion: 'reduce'` เพราะหน้าอย่าง index จะข้ามฉาก WebGL แล้วได้พื้นหลังดำเปล่า — รอ `gl-ready` + fade 2.6 วิ ก่อนถ่าย) — `index`, `buy`, `buy-intl`, `demo`, `demo-os`, `pos`, `compare`, `compare-en`, `for-restaurant`, `for-farm`, `for-retail`, `en` ชี้ `og:image` / `twitter:image` ของตัวเอง (ไม่ใช่ `og.png` ก้อนเดียว)
- **meta ครบทุกหน้าที่ indexed**: canonical + og:title/description/url/image/width/height + twitter:card/title/description/image (เดิม 23 หน้าไม่มี og:image, 17 หน้าไม่มี og:title, 7 หน้าไม่มี canonical) — `404.html`/`reel.html` เป็น noindex จึงยกเว้น
- audit กลุ่ม `PLAN-006`: 6 checks runtime (skip link/first focusable/visible + main, h1 เดียว, ไม่มี id ซ้ำ, alt + ชื่อปุ่ม, focus-visible, lang) + 2 checks source (skip link + CSS, main id) + 3 checks share cards (meta ครบ, ไฟล์จริง 1200×630, การ์ดรายหน้า + generator) — รวม 11 checks ใหม่ · SW v13 (v13: การ์ด index สร้างด้วยฉาก WebGL จริง ไม่ใช่โหมด reduced-motion ที่ฉากถูกข้าม)
- **ฉากพื้นหลังหน้าแรกไม่หายอีก (fix 31/12/69)**: เดิมเครื่องที่ตั้ง `prefers-reduced-motion: reduce` หรือเครื่องที่ WebGL ใช้ไม่ได้ จะได้ hero ดำเปล่า (ฉาก three.js ถูกข้ามทั้งก้อน) → เพิ่ม `media/orb-poster.jpg` (เรนเดอร์ฉากวงโคจร/ดาวเทียมจริง 1440×900, 29KB, สร้างโดย `gen-og-cards.mjs`) เป็นเลเยอร์ `.orb-fallback` ที่โผล่ทันทีเมื่อ `future-home.js` เติม class `gl-fallback` (reduce-motion หรือฉากไม่ส่ง `gl-ready` ภายใน 8 วิ, ถ้าฉากมาช้ากว่านั้นค่อยลบ class ทิ้งเมื่อ `lumen:ready`) — โหมดปกติไม่โหลดรูปนี้เลย ฉาก WebGL เดิมยังอยู่ · **ดาวเทียมยังหมุนแม้ไม่มี WebGL**: `<canvas class="orb-sats">` วาดจุดดาวเทียม 2 ดวงโคจรบนวงรี (`SAT_RINGS` ใน `future-home.js` — ดาวเทียมบน poster อยู่ที่พิกัด (1107,246)/(1098,577) ใน design space 1440×900) ด้วย Canvas 2D ล้วน ไม่ต้องใช้ WebGL และไม่เริ่มเลยถ้า reduce-motion · audit เพิ่ม checks `PLAN-006 fix` (poster runtime + source) และ `PLAN-006 fix motion` (จำลองเครื่องไม่มี WebGL: บล็อก `three.module.js` → canvas วาดและขยับจริง · reduce-motion → canvas ว่าง) รวม 272 checks · SW v14 (ให้เครื่องที่เคยแคช future-home.js/css เก่าได้ของใหม่)

## PLAN-005 · SEO โครงสร้าง + หน้าช่วยตัดสินใจซื้อ

- **sitemap.xml**: สร้างใหม่ด้วย `scripts/gen-sitemap.mjs` (ใช้ซ้ำได้ — ครอบทุกหน้าจริง 51 หน้า lastmod สด ตัด 404 ออก) · เดิมเก่าและขาด 18 หน้า (รวมหน้าแรก) · audit คุมว่าครบ + lastmod ไม่เก่าเกิน 30 วัน — **เพิ่มหน้าใหม่ต้องรัน gen ก่อน push ไม่งั้น audit ตก**
- **404.html**: ใหม่ (เดิมไม่มี) — ภาษาไทย + noindex + **absolute path ทั้งหมด** (`/index.html`, `/legal.css` เพราะ GitHub Pages serve 404 ที่ path ใดก็ได้) + ลิงก์นำทางไปเดโม/ราคา/ค้นหา/สนับสนุน
- **compare.html + compare-en.html**: หน้า "จ่ายครั้งเดียว vs คลาวด์รายเดือน" — ตารางตรงไปตรงมา **ยอมรับจุดแข็งของคลาวด์ด้วย** (การดูแลระบบ) + ระบุชัดว่าใครควรใช้คลาวด์ · FAQPage JSON-LD 4 ข้อ · hreflang คู่ที่ 13 · ลิงก์จาก footer หน้าแรก + หน้าซื้อ
- **SoftwareApplication JSON-LD**: `demo.html` (Harvest Ledger) + `pos.html` (POS ฟรี) — price 0 + `isAccessibleForFree` ตรงกับข้อความบนหน้า (ใช้ฟรีไม่จำกัด)
- audit กลุ่ม `PLAN-005`: sitemap ครบ/ไม่มี phantom/lastmod สด · robots ชี้ sitemap · 404 ครบคุณสมบัติ · compare มี schema+ลิงก์ · SoftwareApplication ทั้งสองหน้า

## PLAN-004 · Harvest Ledger Phase 2 — ดึงบทความข้ามโดเมน (fetch worker)

- **ปัญหา**: ช่อง "ลิงก์บทความ" ใน `demo.html` ดึงตรงจากเบราว์เซอร์ จึงใช้ได้เฉพาะเว็บที่เปิด CORS — เว็บส่วนใหญ่ล้ม
- **ทางแก้ (โค้ดพร้อมแล้ว)**: `worker/` — Cloudflare Worker (`harvest-fetch`) รับ `?url=` ดึงฝั่งเซิร์ฟเวอร์แล้วคืน HTML ให้ `harvestUrl()` ใน `demo.html` parse ต่อด้วย `parseArticle` เดิม · การ parse ยังอยู่ในเบราว์เซอร์ผู้ใช้ · **worker ไม่เก็บ/ไม่แคชอะไรเลย**
- **ความปลอดภัย**: GET เท่านั้น · ห้าม private/loopback host (SSRF guard) · จำกัด 2MB + timeout 12 วินาที · rate limit ~20 คำขอ/นาที/IP (best-effort) · CORS echo เฉพาะ origin ใน allowlist · `Cache-Control: no-store`
- **เปิดใช้**: `cd worker && npx wrangler deploy` (เจ้าของกดเอง — ดู `worker/README.md`) แล้วใส่ URL ที่ `window.__HARVEST_FETCH` ใน `demo.html` บรรทัดคอมเมนต์ "Harvest Ledger Phase 2" · ปล่อยว่างได้ — หน้าเว็บใช้โหมดเดิมได้ปกติ และแจ้งเหตุผลภาษาไทยเมื่อดึงไม่ได้
- **เทสต์**: audit กลุ่ม `PLAN-004` — unit test ใน Node (เรียกโมดูล worker ตรง: 405 non-GET, 400/403 url ผิด/ภายในเครือข่าย, 200 + CORS echo, cap 2MB ตัดพร้อม `X-Truncated`) + ตรวจว่า `demo.html` เดินสาย `__HARVEST_FETCH` พร้อม fallback แจ้งเหตุผลภาษาไทย

## PLAN-003 · เว็บอังกฤษเต็มรูปแบบ + hreflang

- **คู่ไทย–อังกฤษ 12 คู่** (`scripts/apply-hreflang.mjs` ใส่ซ้ำได้): index↔en, buy↔buy-intl, support↔support-en, seal↔seal-en, pay↔pay-en, privacy↔privacy-en, refund↔refund-en, terms↔terms-en, changelog↔changelog-en, for-restaurant↔for-restaurant-en, for-farm↔for-farm-en, for-retail↔for-retail-en
- ทุกคู่มี `<link rel="alternate" hreflang="th|en|x-default">` สองฝั่ง + ลิงก์สลับภาษาในหน้า (ไทย ↔ EN) · หน้า EN ตั้ง `<html lang="en">`
- หน้า EN ใหม่: กฎหมาย 4 หน้า + หน้าโซลูชัน 3 หน้า (มี FAQPage + HowTo JSON-LD และลิงก์ demo-os/buy-intl) · audit คุมด้วย checks กลุ่ม `PLAN-003`
- **ยังต้องทำโดยเจ้าของ** (อยู่นอกโค้ด): ซื้อโดเมนของตัวเองก่อนแล้วจึงตั้งอีเมลถาวร (Cloudflare Email Routing ฟรี → forward ไป Gmail) — ยังไม่ใส่ `support@` ลงเว็บเพราะที่สมัครไว้เป็นแบบทดลองมีอายุจำกัด · ช่องทางรับเงินใช้ Gumroad + PromptPay/โอน ที่มีอยู่แล้ว (Lemon Squeezy สมัครจากไทยไม่ได้ จึงไม่ใช้) · endpoint analytics เลือก Umami (โฮสต์เอง) หรือ Cloudflare Web Analytics — ดู `docs/OWNER-ACTIONS-2026-12.md` ใน repo หลัก

## PLAN-002 · หน้ากฎหมาย · schema.org · หน้าแยกกลุ่มลูกค้า · หลักฐานจริง

- **หน้ากฎหมาย**: `privacy.html` (PDPA), `refund.html` (คืนเงิน 7 วัน), `terms.html` (ข้อกำหนด/สัญญาอนุญาต), `changelog.html` (บันทึกการเปลี่ยนแปลง) — ใช้ `legal.css` ร่วมกัน และลิงก์จาก footer ของ `index.html` + `buy.html`
- **schema.org**: `buy.html` มี Product (ของเดิม) + `FAQPage` (7 คำถามตรงกับที่แสดง) + `HowTo` (4 ขั้นตอนสั่งซื้อ) · หน้า `for-*.html` แต่ละหน้ามี `FAQPage` + `HowTo`
- **หน้าแยกกลุ่มลูกค้า**: `for-restaurant.html`, `for-farm.html`, `for-retail.html` — ปัญหา/สิ่งที่ระบบทำ, ขั้นเริ่มใช้, ลิงก์เดโม+ซื้อ, ลิงก์ถึงกัน
- **หลักฐานจริง**: `media/site/` — ภาพหน้าจอจริงจาก `demo.html`, `demo-os.html`, `index.html` (จับด้วย Playwright) แสดงในส่วน `#proof` ของหน้าแรก **ไม่มีรีวิวปลอม/ภาพเรนเดอร์**
- audit เพิ่ม checks กลุ่ม `PLAN-002` (ไฟล์กฎหมาย exist+linked, เนื้อหาสำคัญ, JSON-LD parse ได้, หน้า segment ครบ, รูปจริงมีอยู่) — หน้าทั้งหมดถูก sweep ฟอนต์/overflow/error อัตโนมัติเหมือนเดิม

## PLAN-001 · ฟอนต์ในเครื่อง · three.js แบบ lazy · analytics privacy-first · งบน้ำหนัก

- **ฟอนต์**: `fonts/` เก็บ woff2 (subset latin + thai) ของ IBM Plex Sans Thai Looped · JetBrains Mono · Noto Sans Thai Looped (SIL OFL 1.1 — ดู `fonts/LICENSE.txt`) · ทุกหน้าอ้าง `/fonts/fonts.css` · หน้า index/demo/en preload น้ำหนัก 400 thai+latin · ถ้าต้องดึงฟอนต์ใหม่/เพิ่มน้ำหนัก: แก้ `FAMILIES` ใน `scripts/fetch-fonts.mjs` แล้วรัน `node scripts/fetch-fonts.mjs` (ต้องมีเน็ต) · ทุกหน้าใน html ต้องมี `/fonts/fonts.css` — audit คุมไว้
- **three.js lazy**: `future-scene.js` ไม่มี static import ของ `three` แล้ว — เรียก `await import('three')` หลัง `requestIdleCallback` และ **ข้ามทั้งหมดถ้าผู้ใช้ตั้ง reduced-motion** (ประหยัด ~1.3MB บนหน้าแรก) · ฉากยังทำงานเหมือนเดิม (`canvas`, `lumen:ready`)
- **Analytics (`track.js`)**: ของเราเอง cookieless — ไม่มีคุกกี้ ไม่มี fingerprint · เก็บเหตุการณ์ล่าสุด 100 แถวใน `sessionStorage` คีย์ `sovereign_track_v1` (ดูในคอนโซลด้วย `window.__trackLog()`) · นับ `pageview` และคลิกออกนอกโดเมนเป็น `buy_click` (gumroad/lemonsqueezy/sovereign-os) หรือ `outbound` · ปุ่มใดใส่ `data-track="ชื่อ"` จะถูกนับ · **ถ้าจะส่งเข้าเซิร์ฟเวอร์**: ใส่ `window.__TRACK_CONFIG = { endpoint: 'https://<umami>/api/send', website: '<uuid>' }` ในหน้า (หรือปล่อยว่าง = เก็บในเครื่องอย่างเดียว) ส่งด้วย `navigator.sendBeacon` รูปแบบ Umami
- **งบน้ำหนัก (audit gate)**: index แบบ reduced-motion ต้อง JS ≤ 300KB และรวม ≤ 650KB · แบบมีฉากรวม ≤ 2300KB · ต้องมี external host = 0 · audit ตรวจ `fonts.css` 3 ตระกูลครบ + ไม่มี `fonts.googleapis` ในทุกหน้า
- สคริปต์ช่วย (รันซ้ำได้): `scripts/apply-plan-001.mjs` (สลับลิงก์ฟอนต์ทุกหน้า), `scripts/insert-track.mjs` (ใส่ `track.js` ก่อน `nav.js`/`pwa.js`)
- ไม่มีข้อมูลจริงในหน้า — ตัวเลขบนหน้าเป็นข้อมูลสาธิต
- `.nojekyll` ทำให้ GitHub Pages เสิร์ฟไฟล์ตรง ๆ ไม่ผ่าน Jekyll (จำเป็นเฉพาะเมื่ออัปโหลดเป็น repo แยก)
- ถ้า push repo นี้เป็นโฟลเดอร์ย่อยของ repo ใหญ่ ให้ตั้ง Pages source เป็น branch `main` + โฟลเดอร์ `/portfolio`
