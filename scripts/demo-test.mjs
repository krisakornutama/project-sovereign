// Functional test for demo-os.html — runs a local server, exercises every control.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

process.env.PORT = '4977';
await import('./serve.mjs');

const SHOTS = path.join(process.env.TEMP || '.', 'opencode', 'demo-shots');
fs.mkdirSync(SHOTS, { recursive: true });

let failures = 0;
const results = [];
function check(ok, label, detail) {
  results.push(`${ok ? 'PASS' : 'FAIL'} ${label}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
}
function eq(actual, expected, label) {
  check(actual === expected, label, actual === expected ? '' : `expected "${expected}", got "${actual}"`);
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const page = await context.newPage();
page.on('dialog', (d) => d.accept());
await page.addInitScript(() => {
  window.__printCalls = 0;
  window.print = () => { window.__printCalls++; };
});

const consoleErrors = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => consoleErrors.push(String(e)));

const URL = 'http://127.0.0.1:4977/demo-os.html';
await page.goto(URL, { waitUntil: 'networkidle' });

// ── T1: seeded initial state ─────────────────────────────────────────
eq(await page.locator('#kpiGrid .kpi').count(), 4, 'KPI cards rendered (4)');
eq(await page.locator('#chart .bar').count(), 7, 'chart has 7 bars');
eq(await page.locator('#orderRows tr').count(), 5, 'five seeded demo orders');
eq(await page.locator('#productRows tr').count(), 6, 'six seeded products');
const todayRevenue = await page.locator('#kpiGrid .kpi').first().locator('.value').textContent();
check(/^\d[\d,]*\.\d{2} บาท$/.test(todayRevenue.trim()), 'today revenue is formatted from data', todayRevenue.trim());
check(parseFloat(todayRevenue.replace(/[^\d.]/g, '')) > 0, 'seeded demo has revenue today even after midnight', todayRevenue.trim());
const todayBar = await page.getAttribute('#chart .bar.today', 'title');
check(!/· 0\.00 บาท$/.test(todayBar || ''), 'chart today bar is not empty', todayBar || '');
const seededId = (await page.locator('#orderRows tr').first().locator('td').first().textContent()).trim();
check(/^SO-DEMO-100\d$/.test(seededId), 'seeded order id present', seededId);

// seeded stock 0 product is disabled in the POS grid
const outBtn = page.locator('#posGrid button').filter({ hasText: 'ไส้กรอกย่าง' }).first();
check(await outBtn.isDisabled(), 'out-of-stock product cannot be sold');

// ── T2: cart math, stock guard, QR, payment ──────────────────────────
await page.locator('#posGrid button').filter({ hasText: 'ชาเย็น' }).first().click();
eq(await page.locator('#posCartRows tr').count(), 1, 'added one line to cart');
eq((await page.locator('#posSubTotal').textContent()).trim(), '35.00 บาท', 'subtotal 35.00');
eq((await page.locator('#posVatAmt').textContent()).trim(), '2.45 บาท', 'VAT 7% = 2.45');
eq((await page.locator('#posGrandTotal').textContent()).trim(), '37.45 บาท', 'grand total 37.45');

await page.locator('#posCartRows button[data-act="inc"]').first().click();
eq((await page.locator('#posSubTotal').textContent()).trim(), '70.00 บาท', 'inc qty → subtotal 70.00');
eq((await page.locator('#posGrandTotal').textContent()).trim(), '74.90 บาท', 'inc qty → grand 74.90');
await page.locator('#posCartRows button[data-act="dec"]').first().click();
eq((await page.locator('#posSubTotal').textContent()).trim(), '35.00 บาท', 'dec qty → back to 35.00');

// stock guard: SKU-006 has 3 in stock, asking for 4 must fail
await page.fill('#posQty', '4');
await page.locator('#posGrid button').filter({ hasText: 'ชาเขียว' }).first().click();
const guardMsg = (await page.locator('#posMsg').textContent()).trim();
check(guardMsg.includes('สต็อกไม่พอ'), 'stock guard blocks over-selling', guardMsg);
eq(await page.locator('#posCartRows tr').count(), 1, 'cart unchanged after blocked add');
await page.fill('#posQty', '1');

// QR preview only for promptpay, and it is labelled as demo
await page.selectOption('#payMethod', 'promptpay');
check(await page.locator('#qrArea').isVisible(), 'promptpay shows QR area');
const qrSrc = await page.getAttribute('#qrImg', 'src');
check(qrSrc.startsWith('data:image/svg+xml'), 'QR is inline SVG (not a real payment QR)');
await page.selectOption('#payMethod', 'cash');
check(await page.locator('#qrArea').isHidden(), 'cash hides QR area');

await page.locator('#posPay').click();
await page.locator('#receiptModal').waitFor({ state: 'visible' });
const receipt = (await page.locator('#receiptBody').textContent()).replace(/\s+/g, ' ');
check(receipt.includes('ใบเสร็จรับเงิน (ตัวอย่าง)'), 'receipt is marked as sample');
check(receipt.includes('37.45'), 'receipt total matches 37.45', receipt.slice(0, 90));
check(receipt.includes('เอกสารตัวอย่างสำหรับเดโม'), 'receipt footer says not for tax filing');
const newOrderId = (await page.locator('#orderRows tr').first().locator('td').first().textContent()).trim();
check(/^SO-\d{6}-/.test(newOrderId), 'new order id generated', newOrderId);
eq(await page.locator('#orderRows tr').count(), 6, 'paid order appended to list');
const stockAfter = (await page.locator('#productRows tr').filter({ hasText: 'SKU-001' }).first().locator('td').nth(5).textContent()).trim();
check(stockAfter.startsWith('49'), 'stock decremented 50 → 49', stockAfter);

// print button calls print, Escape closes and restores
await page.locator('#printReceipt').click();
eq(await page.evaluate(() => window.__printCalls), 1, 'print button calls window.print');
await page.keyboard.press('Escape');
check(await page.locator('#receiptModal').isHidden(), 'Escape closes receipt modal');

// ── T3: persistence across reload ────────────────────────────────────
await page.reload({ waitUntil: 'networkidle' });
eq(await page.locator('#orderRows tr').count(), 6, 'orders persist after reload');
const stockReload = (await page.locator('#productRows tr').filter({ hasText: 'SKU-001' }).first().locator('td').nth(5).textContent()).trim();
check(stockReload.startsWith('49'), 'stock persists after reload', stockReload);

// ── T4: tabs, keyboard, view receipt from orders ─────────────────────
await page.locator('#tabOrdersBtn').click();
check(await page.locator('#tab-orders').isVisible(), 'orders tab shows its panel');
check(await page.locator('#tab-pos').isHidden(), 'pos panel hidden when orders active');
await page.locator('#tabOrdersBtn').press('ArrowLeft');
eq(await page.getAttribute('#tabPosBtn', 'aria-selected'), 'true', 'ArrowLeft moves tab selection');
await page.locator('#tabOrdersBtn').click();
await page.locator('#orderRows button[data-act="view"]').first().click();
await page.locator('#receiptModal').waitFor({ state: 'visible' });
check((await page.locator('#receiptBody').textContent()).includes(newOrderId), 'order row opens its own receipt');
await page.locator('#receiptClose').click();

// ── T5: product CRUD ─────────────────────────────────────────────────
await page.fill('#pId', 'SKU-TEST');
await page.fill('#pName', 'ชามะนาว');
await page.fill('#pPrice', '20');
await page.fill('#pCost', '7');
await page.fill('#pStock', '10');
await page.fill('#pMin', '2');
await page.fill('#pUnit', 'แก้ว');
await page.fill('#pCat', 'เครื่องดื่ม');
await page.locator('#pSave').click();
eq(await page.locator('#productRows tr').count(), 7, 'product added (7 rows)');
check((await page.locator('#pMsg').textContent()).includes('SKU-TEST'), 'save confirmation shown');

await page.locator('#productRows tr').filter({ hasText: 'SKU-TEST' }).first().locator('button[data-act="edit"]').click();
await page.fill('#pPrice', '22');
await page.locator('#pSave').click();
const testPrice = (await page.locator('#productRows tr').filter({ hasText: 'SKU-TEST' }).first().locator('td').nth(3).textContent()).trim();
eq(testPrice, '22.00', 'product price edited to 22.00');

await page.locator('#productRows tr').filter({ hasText: 'SKU-TEST' }).first().locator('button[data-act="restock"]').click();
const testStock = (await page.locator('#productRows tr').filter({ hasText: 'SKU-TEST' }).first().locator('td').nth(5).textContent()).trim();
check(testStock.startsWith('15'), 'restock +5 → 15', testStock);

await page.fill('#pId', 'SKU-TEST');
await page.locator('#pDelete').click();
eq(await page.locator('#productRows tr').count(), 6, 'product deleted (6 rows)');

// ── T6: exports ──────────────────────────────────────────────────────
async function grabDownload(clickTarget, ext) {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator(clickTarget).click()]);
  const name = dl.suggestedFilename();
  const dest = path.join(SHOTS, name);
  await dl.saveAs(dest);
  check(name.endsWith(ext), `download ${clickTarget} → ${ext}`, name);
  return dest;
}
await page.locator('#tabOrdersBtn').click();
const ordersCsv = await grabDownload('#ordersExport', '.csv');
const ordersText = fs.readFileSync(ordersCsv, 'utf8');
check(ordersText.startsWith('\uFEFF') || ordersText.includes('order_id'), 'orders CSV has BOM/header');
check(ordersText.includes(newOrderId), 'orders CSV contains the new order');
const vatCsv = await grabDownload('#vatExport', '.csv');
const vatText = fs.readFileSync(vatCsv, 'utf8');
check(vatText.includes('vat_out,vat_in'), 'VAT CSV has expected columns');
await grabDownload('#vatExportAll', '.csv');
const jsonFile = await grabDownload('#exportJson', '.json');
const parsed = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
check(parsed.note.includes('ไม่ใช่ข้อมูลร้านจริง'), 'JSON export is labelled as demo data');
check(Array.isArray(parsed.products) && parsed.products.length === 6, 'JSON export contains 6 products');

// ── T7: reset restores seed ──────────────────────────────────────────
await page.locator('#resetAll').click();
eq(await page.locator('#orderRows tr').count(), 5, 'reset → 5 seeded orders');
eq(await page.locator('#productRows tr').count(), 6, 'reset → 6 seeded products');
const resetStock = (await page.locator('#productRows tr').filter({ hasText: 'SKU-001' }).first().locator('td').nth(5).textContent()).trim();
check(resetStock.startsWith('50'), 'reset → stock back to 50', resetStock);
check((await page.locator('#resetMsg').textContent()).includes('รีเซ็ตแล้ว'), 'reset confirmation shown');

// ── T8: cart persistence, then clear everything ──────────────────────
await page.locator('#tabPosBtn').click();
await page.locator('#posGrid button').filter({ hasText: 'น้ำเปล่า' }).first().click();
await page.reload({ waitUntil: 'networkidle' });
eq(await page.locator('#posCartRows tr').count(), 1, 'cart persists after reload');
await page.locator('#clearAll').click();
eq(await page.locator('#productRows tr td.empty').count(), 1, 'clear → empty product table message');
eq(await page.locator('#orderRows tr').count(), 0, 'clear → no orders');
check(await page.locator('#cartEmpty').isVisible(), 'clear → cart empty message');
check((await page.locator('#posGrid').textContent()).includes('ยังไม่มีสินค้า'), 'clear → POS grid empty message');
await page.reload({ waitUntil: 'networkidle' });
eq(await page.locator('#orderRows tr').count(), 0, 'cleared state persists after reload');

// restore seed and capture screenshots at three widths
await page.locator('#resetAll').click();
await page.screenshot({ path: path.join(SHOTS, 'demo-1280-full.png'), fullPage: true });

for (const [w, h, name] of [[768, 1024, 'demo-768-full.png'], [390, 844, 'demo-390-full.png']]) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: true });
}
await page.setViewportSize({ width: 1280, height: 900 });
await page.locator('#tabPosBtn').click();
await page.locator('#posGrid button').filter({ hasText: 'ชาเย็น' }).first().click();
await page.locator('#sell').scrollIntoViewIfNeeded();
await page.locator('#sell').screenshot({ path: path.join(SHOTS, 'demo-1280-sell.png') });
await page.locator('#posPay').click();
await page.locator('#receiptModal').waitFor({ state: 'visible' });
await page.screenshot({ path: path.join(SHOTS, 'demo-1280-receipt.png') });

check(consoleErrors.length === 0, 'no console/page errors', consoleErrors.slice(0, 3).join(' | '));

await browser.close();
console.log(results.join('\n'));
console.log(`\n${failures === 0 ? 'ALL PASS' : failures + ' FAILURE(S)'} — screenshots: ${SHOTS}`);
process.exit(failures === 0 ? 0 : 1);
