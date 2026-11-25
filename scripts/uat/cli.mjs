// CLI nghiệm thu (UAT) cho ứng dụng web — chạy headless, không chiếm màn hình.
//   node scripts/uat/cli.mjs prep            # kiểm tra server + tài khoản thử
//   node scripts/uat/cli.mjs w1              # quy trình 1: hộ + tín chủ + địa chỉ
//   node scripts/uat/cli.mjs w1 --show       # mở cửa sổ Chrome thật để xem
// Ảnh chụp lưu ở docs/uat/, log JSON in ra stdout.
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const argv = process.argv.slice(2);
const cmd = argv.find((a) => !a.startsWith('-')) || 'prep';
const flag = (n) => argv.includes(`--${n}`);
const opt = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};

const BASE = opt('base', 'http://127.0.0.1:3100');
const EMAIL = opt('email', 'uat@vlso247.test');
const PASS = opt('pass', 'UatTest2026!');
const SHOTS = path.resolve(opt('shots', 'docs/uat'));
const MARK = opt('mark', 'UAT01');

const report = { cmd, base: BASE, account: EMAIL, startedAt: new Date().toISOString(), steps: [], issues: [], shots: [] };
const t0 = Date.now();

function step(name, detail) {
  report.steps.push({ name, ms: Date.now() - t0, ...detail });
  console.log(`[ok] ${name}${detail?.note ? ' — ' + detail.note : ''}`);
}
function issue(kind, severity, title, repro, actual, expected, fix) {
  report.issues.push({ kind, severity, title, repro, actual, expected, fix });
  console.log(`[issue:${severity}] ${kind}: ${title}`);
}

async function ensureAccount() {
  const res = await fetch(`${BASE}/v1/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASS }),
  });
  if (res.status === 201) return 'đã tạo tài khoản mới';
  if (res.status === 409) return 'tài khoản đã có, dùng lại';
  throw new Error(`đăng ký thất bại ${res.status}: ${await res.text()}`);
}

async function health() {
  const r = await fetch(`${BASE}/health`);
  if (!r.ok) throw new Error(`health ${r.status}`);
  return r.json();
}

async function open({ mobile = true } = {}) {
  await fs.mkdir(SHOTS, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: !flag('show') });
  const ctx = await browser.newContext(
    mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } },
  );
  const page = await ctx.newPage();
  const noise = [];
  page.on('console', (m) => m.type() === 'error' && noise.push(`console: ${m.text().slice(0, 200)}`));
  page.on('pageerror', (e) => noise.push(`pageerror: ${String(e.message).slice(0, 200)}`));
  page.on('requestfailed', (r) => noise.push(`requestfailed: ${r.url()} ${r.failure()?.errorText || ''}`));
  const shot = async (name) => {
    const file = path.join(SHOTS, `${MARK}-${name}.png`);
    await page.screenshot({ path: file, fullPage: false });
    report.shots.push(file);
    return file;
  };
  return { browser, ctx, page, noise, shot };
}

async function login(page) {
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#auth-form');
  await page.fill('#email', EMAIL);
  await page.fill('#password', PASS);
  await page.click('#auth-submit');
  await page.waitForSelector('#hh-search', { timeout: 20000 });
}

async function w1({ page, shot, noise }) {
  await login(page);
  step('đăng nhập', { note: 'vào được danh sách hộ' });
  await shot('w1-01-danh-sach-ho');

  await page.click('[data-new-household]');
  await page.waitForSelector('#nh-name');
  await page.fill('#nh-name', `Hộ ${MARK}`);
  await page.click('#nh-submit');
  await page.waitForSelector('[data-add-person]', { timeout: 20000 });
  step('tạo hộ', { note: `Hộ ${MARK}` });
  await shot('w1-02-ho-moi');

  await page.click('[data-add-person]');
  await page.waitForSelector('#pf-last');
  await page.fill('#pf-last', 'Văn Nghiệm');
  await page.fill('#pf-mid', 'Thu');
  await page.fill('#pf-sur', 'Trần');
  await page.fill('#pf-year', '1950');
  await page.check('#pf input[name="isHead"]');
  await page.click('#pf-save');
  await page.waitForSelector('#pf', { state: 'detached' });
  await page.waitForSelector('[data-person-item]');
  step('thêm tín chủ', { note: 'Văn Nghiệm Thu Trần, 1950, là chủ hộ' });
  await shot('w1-03-tin-chu');

  await page.click('[data-tab="addresses"]');
  await page.waitForSelector('[data-add-address]');
  await page.click('[data-add-address]');
  await page.waitForSelector('#af-rows [data-f="dvhc"]');
  await page.fill('#af [data-f="dvhc"]', 'Xã Nghiệm Thu');
  await page.fill('#af [data-f="diaChi"]', `Thôn ${MARK}, số 1`);
  await page.fill('#af-nghe', 'Nông');
  await page.click('#af-save');
  await page.waitForSelector('#af', { state: 'detached' });
  step('thêm địa chỉ', { note: 'Xã Nghiệm Thu / Thôn UAT01' });
  await shot('w1-04-dia-chi');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-person-item]', { timeout: 20000 });
  const personText = await page.textContent('#main');
  const kept = /Văn Nghiệm/.test(personText);
  step('tải lại trang', { note: kept ? 'tín chủ còn sau reload' : 'MẤT dữ liệu sau reload' });
  if (!kept) issue('Bug', 'Critical', 'Mất tín chủ sau khi tải lại trang', 'thêm tín chủ → F5', 'không thấy tín chủ', 'còn tín chủ', 'kiểm tra lưu DB/refresh');
  await shot('w1-05-sau-reload');

  const overflow = await page.evaluate(() => document.scrollingElement.scrollWidth - window.innerWidth);
  if (overflow > 1) issue('UX weakness', 'Medium', 'Trang hộ tràn ngang trên điện thoại', 'mở trang hộ ở 390px', `tràn ${overflow}px`, 'không tràn', 'sửa width/min-width của item');
  step('kiểm tra bố cục 390px', { note: overflow > 1 ? `tràn ${overflow}px` : 'không tràn ngang' });

  if (noise.length) issue('Bug', 'Medium', 'Lỗi console/network khi dùng quy trình 1', 'xem log', noise.slice(0, 5).join(' | '), 'không có lỗi', 'điều tra từng dòng');
  report.consoleNoise = noise;
}

// Đọc thẳng DOM thay vì chụp màn hình: text hiển thị, nút bấm, vùng bấm quá nhỏ, tràn ngang.
async function dump({ page }) {
  const route = opt('route', '#/households');
  await login(page);
  await page.goto(`${BASE}/${route}`, { waitUntil: 'domcontentloaded' });
  const click = opt('click', '');
  if (click) {
    await page.waitForSelector(click, { timeout: 15000 });
    await page.click(click);
  }
  await page.waitForTimeout(1500);
  const data = await page.evaluate(() => {
    const vis = (el) => el.getClientRects().length > 0;
    const box = (el) => el.getBoundingClientRect();
    const small = [...document.querySelectorAll('button, a, input, select, [role="tab"], [data-person-item]')]
      .filter(vis)
      .map((el) => ({ tag: el.tagName.toLowerCase(), text: (el.textContent || el.value || el.getAttribute('aria-label') || '').trim().slice(0, 40), w: Math.round(box(el).width), h: Math.round(box(el).height) }))
      .filter((x) => x.h < 44 || x.w < 44);
    return {
      title: document.title,
      text: (document.querySelector('#main')?.innerText || document.body.innerText).replace(/\n{3,}/g, '\n\n'),
      tabs: [...document.querySelectorAll('[role="tab"], .tab')].map((t) => (t.textContent || '').trim()),
      buttons: [...document.querySelectorAll('button, .btn')].filter(vis).map((b) => (b.textContent || '').trim()).filter(Boolean),
      overflowX: document.scrollingElement.scrollWidth - window.innerWidth,
      viewport: { w: window.innerWidth, h: window.innerHeight },
      smallTargets: small.slice(0, 20),
    };
  });
  console.log(JSON.stringify(data, null, 2));
  step(`đọc DOM ${route}`, { note: `${data.overflowX <= 1 ? 'không tràn ngang' : `tràn ${data.overflowX}px`}, ${data.smallTargets.length} vùng bấm < 44px` });
}

const commands = { prep: null, w1, dump };

const main = async () => {
  const h = await health();
  step('server sẵn sàng', { note: JSON.stringify(h) });
  const acc = await ensureAccount();
  step('tài khoản thử', { note: acc });

  const run = commands[cmd];
  if (!run) {
    report.note = `chưa có lệnh "${cmd}" — hiện có: ${Object.keys(commands).join(', ')}`;
  } else {
    const s = await open({ mobile: !flag('desktop') });
    try {
      await run(s);
    } finally {
      await s.browser.close();
    }
  }
  report.ms = Date.now() - t0;
  report.ok = report.issues.filter((i) => i.severity === 'Critical').length === 0;
  const out = path.join(SHOTS, `${MARK}-${cmd}.json`);
  await fs.writeFile(out, JSON.stringify(report, null, 2), 'utf8');
  console.log(JSON.stringify({ ok: report.ok, ms: report.ms, issues: report.issues.length, shots: report.shots, report: out }, null, 2));
};

main().catch((e) => {
  console.error('UAT CLI lỗi:', e.message);
  process.exit(1);
});
