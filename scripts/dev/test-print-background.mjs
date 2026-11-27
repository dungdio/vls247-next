// Đo thực tế: `printBackground: true` vs `false` có xoá nền giấy (CSS background-image) khỏi PDF hay không.
// Không ghi DB. Output: docs/product/evidence/bg-{true,false}.pdf + JSON tổng kết.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE = process.env.VLS_BASE || 'http://127.0.0.1:3110';
const EMAIL = process.env.VLS_EMAIL || 'uat@vlso247.test';
const PASSWORD = process.env.VLS_PASSWORD || 'UatTest2026!';
const TEMPLATE_ID = Number(process.env.VLS_TEMPLATE_ID || 504);
const HOUSEHOLD_ID = process.env.VLS_HOUSEHOLD_ID || '6b07b58ade67e9a8e4c64af8';
const OUT = 'docs/product/evidence';

const PAPER_MM = { A3s: [470, 300], A2: [600, 420], A3: [420, 297], long: [550, 300], super_long: [790, 300] };
const PAPER = process.env.VLS_PAPER || 'A3s';

async function login() {
  const res = await fetch(`${BASE}/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`login ${res.status} ${await res.text()}`);
  const body = await res.json();
  return body.token || body.accessToken;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const token = await login();
  const res = await fetch(`${BASE}/v1/render/preview`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ templateId: TEMPLATE_ID, householdId: HOUSEHOLD_ID, lang: 'qn' }),
  });
  if (!res.ok) throw new Error(`preview ${res.status} ${await res.text()}`);
  const body = await res.json();
  const html = body.html || body.body?.html;
  if (!html) throw new Error(`no html in preview response: ${Object.keys(body)}`);

  const [w, h] = PAPER_MM[PAPER];
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'networkidle' });

  const bgOn = path.join(OUT, 'bg-true.pdf');
  const bgOff = path.join(OUT, 'bg-false.pdf');
  await page.pdf({ path: bgOn, width: `${w}mm`, height: `${h}mm`, printBackground: true, pageRanges: '1' });
  await page.pdf({ path: bgOff, width: `${w}mm`, height: `${h}mm`, printBackground: false, pageRanges: '1' });

  const bgCss = await page.evaluate(() => {
    const el = document.querySelector('#vlscontent');
    return el ? getComputedStyle(el).backgroundImage.slice(0, 48) : null;
  });

  await browser.close();
  const summary = {
    measuredAt: new Date().toISOString(),
    base: BASE,
    templateId: TEMPLATE_ID,
    householdId: HOUSEHOLD_ID,
    paper: PAPER,
    htmlLength: html.length,
    hasVlsBg: html.includes('VLS_BG_BASE64'),
    computedBackgroundImage: bgCss,
    pdf: {
      bgTrue: { file: bgOn, bytes: fs.statSync(bgOn).size },
      bgFalse: { file: bgOff, bytes: fs.statSync(bgOff).size },
    },
    note: 'Cùng một HTML, cùng Chrome, chỉ khác cờ printBackground. Phân tích pixel bằng PyMuPDF: scripts/dev/analyze-pdf-bg.py',
  };
  fs.writeFileSync('docs/product/print-background-test.json', JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((e) => {
  console.error('FAIL', e.message);
  process.exit(1);
});
