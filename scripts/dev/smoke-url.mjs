// Smoke HTTP thật trên một URL đang chạy: mở trang, đăng nhập, vào danh sách hộ, bắt lỗi console/pageerror.
// Dùng: node scripts/dev/smoke-url.mjs http://192.168.206.108:3110 [email] [password]
import { chromium } from 'playwright';

const url = process.argv[2] || 'http://127.0.0.1:3100';
const email = process.argv[3] || 'uat@vlso247.test';
const password = process.argv[4] || 'UatTest2026!';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
const t0 = Date.now();

await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
const dcl = Date.now() - t0;
await page.locator('#auth-form').waitFor({ state: 'visible', timeout: 20000 });
await page.fill('#email', email);
await page.fill('#password', password);
await page.click('#auth-submit');
await page.locator('#shell').waitFor({ state: 'visible', timeout: 20000 });
const afterLogin = Date.now() - t0;
const households = await page.locator('[data-household], .hh-card, .card').count();

console.log(JSON.stringify({ url, ok: errors.length === 0, dclMs: dcl, loginMs: afterLogin, householdNodes: households, errors }, null, 1));
await browser.close();
process.exit(errors.length === 0 ? 0 : 1);
