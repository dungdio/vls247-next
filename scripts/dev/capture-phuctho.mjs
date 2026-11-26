/**
 * Nghiệm thu Phúc Thọ trên HTML thật: tạo hộ + tín chủ qua UI (một ô họ tên, giới tính,
 * xưng hô), mở sớ Phúc Thọ, chụp màn hình form + preview + PDF.
 *
 * Chạy: node scripts/dev/capture-phuctho.mjs [--url http://127.0.0.1:3110]
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const argOf = (name, fallback) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : fallback;
};
const BASE = argOf('--url', 'http://127.0.0.1:3110');
const OUT = argOf('--out', 'docs/uat/phuctho');
const EMAIL = argOf('--email', 'uat@vlso247.test');
const PASSWORD = argOf('--password', 'UatTest2026!');
const STAMP = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
const MARKER = `PT${STAMP}`;
const PERSON = `Nguyễn Văn ${MARKER}`;

fs.mkdirSync(OUT, { recursive: true });
const log = [];
const note = (s) => { log.push(s); console.log(s); };

async function main() {
    const browser = await chromium.launch({ channel: 'chrome' });
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const consoleErrors = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => consoleErrors.push(String(e.message)));

    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#auth-form', { timeout: 20000 });
    await page.fill('#email', EMAIL);
    await page.fill('#password', PASSWORD);
    await page.click('#auth-submit');
    await page.waitForSelector('#hh-search', { timeout: 20000 });
    note('đăng nhập OK');

    // 1) Hộ mới
    await page.click('[data-new-household]');
    await page.waitForSelector('#nh-name');
    const hhName = `Hộ Phúc Thọ ${STAMP}`;
    await page.fill('#nh-name', hhName);
    await page.click('#nh-submit');
    await page.waitForSelector('[data-add-person]', { timeout: 20000 });
    note(`tạo hộ OK: ${hhName}`);

    // 2) Tín chủ qua form gốc (một ô họ tên + giới tính + xưng hô)
    await page.click('[data-add-person]');
    await page.waitForSelector('#pf-name', { timeout: 20000 });
    const genderOptions = await page.$$eval('#pf-gender option', (o) => o.map((x) => x.textContent.trim()));
    const xungHoOptions = await page.$$eval('#pf-xungho option', (o) => o.length);
    await page.screenshot({ path: path.join(OUT, '01-form-tin-chu.png') });

    await page.fill('#pf-name', PERSON);
    await page.fill('#pf-year', '1962');
    const namValue = await page.$eval('#pf-gender', (sel) => {
        const opt = [...sel.options].find((o) => /^nam\b/i.test(o.textContent.trim()));
        return opt ? opt.value : '';
    });
    if (namValue) await page.selectOption('#pf-gender', namValue);
    const xhValue = await page.$eval('#pf-xungho', (sel) => {
        const opt = [...sel.options].find((o) => o.value);
        return opt ? opt.value : '';
    });
    const xhLabel = xhValue ? await page.$eval(`#pf-xungho option[value="${xhValue}"]`, (o) => o.textContent.trim()) : '';
    if (xhValue) await page.selectOption('#pf-xungho', xhValue);
    await page.check('#pf input[name="isHead"]');
    await page.click('#pf-save');
    await page.waitForSelector('#pf', { state: 'detached', timeout: 20000 });
    await page.waitForSelector('[data-person-item]', { timeout: 20000 });
    note(`thêm tín chủ OK: ${PERSON} | giới tính: nam=${!!namValue} | xưng hô: ${xhLabel || '(không)'} | ${genderOptions.length} lựa chọn giới tính, ${xungHoOptions} lựa chọn xưng hô`);

    // Kiểm dữ liệu thật đã lưu (không chỉ DOM)
    const token = await page.evaluate(() => localStorage.getItem('vls.token'));
    const hhId = await page.evaluate(() => (location.hash.match(/#\/households\/([a-f0-9]{24})/) || [])[1] || null);
    const api = async (p) => {
        const r = await page.request.fetch(`${BASE}${p}`, { headers: { authorization: `Bearer ${token}` } });
        return r.ok() ? r.json() : { error: r.status() };
    };
    const persons = hhId ? await api(`/v1/households/${hhId}/persons`) : { items: [] };
    const saved = (persons.items || []).find((p) => (p.nameRaw || '').includes(MARKER));
    note(`lưu DB: nameRaw=${saved?.nameRaw || '(không thấy)'} | properName=${JSON.stringify(saved?.properName || {})} | dob=${JSON.stringify(saved?.dob || {})} | gioiTinhId=${saved?.gioiTinhId ? 'có' : 'NULL'} | xungHoId=${saved?.xungHoId ? 'có' : 'NULL'}`);

    // 2b) Địa chỉ + cung cúng: sớ Phúc Thọ lấy địa chỉ, nơi cúng, ngày/tháng cúng, ngạch sớ từ đây.
    if (hhId) {
        const addrRes = await page.request.fetch(`${BASE}/v1/households/${hhId}/addresses`, {
            method: 'POST',
            headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
            data: { rows: [{ dvhc: 'Xã Phúc Thọ', diaChi: 'Thôn Yên Phú 12' }], yNghe: 'Làm ruộng' },
        });
        note(`địa chỉ: HTTP ${addrRes.status()}`);
    }
    await page.click('[data-tab="ceremony"]');
    await page.waitForSelector('#cf-ngay', { timeout: 20000 });
    await page.fill('#cf-ngay', '2026-12-08');
    await page.fill('#cf-gio', '9 giờ sáng');
    const pickFirstReal = async (sel) => {
        const v = await page.$eval(sel, (s) => (s.options[1] ? s.options[1].value : ''));
        if (v) await page.selectOption(sel, v);
        return v ? await page.$eval(`${sel} option:checked`, (o) => o.textContent.trim()) : '';
    };
    const noiCung = await pickFirstReal('#cf-noi');
    const ngach1 = await pickFirstReal('#cf-ngach1');
    await page.screenshot({ path: path.join(OUT, '02b-cung-cung.png') });
    await page.click('[data-save-ceremony]');
    await page.waitForTimeout(1500);
    const cer = hhId ? await api(`/v1/households/${hhId}/ceremony`) : {};
    note(`cung: ngayCung=${cer.ngayCung || '(trống)'} | noiCung=${noiCung || '(trống)'} | ngach1=${ngach1 || '(trống)'}`);

    // 3) Mở sớ Phúc Thọ
    await page.click('[data-tab="sos"]');
    await page.waitForSelector('a[href^="#/so/"]', { timeout: 20000 });
    await page.click('a[href^="#/so/"]');
    await page.waitForSelector('#pk-list a.item', { timeout: 20000 });
    const items = await page.$$eval('#pk-list a.item', (els) => els.map((e) => e.textContent.trim()));
    const target = items.findIndex((t) => /phúc thọ/i.test(t));
    note(`danh sách sớ: ${items.length} mục | vị trí Phúc Thọ: ${target}`);
    if (target < 0) throw new Error(`không thấy mục Phúc Thọ trong picker: ${items.slice(0, 12).join(' | ')}`);
    await page.screenshot({ path: path.join(OUT, '02-picker-so.png') });
    await page.click(`#pk-list a.item >> nth=${target}`);
    await page.waitForSelector('.tab[data-tab="preview"]', { timeout: 20000 });
    await page.click('.tab[data-tab="preview"]');
    await page.waitForSelector('#ed-iframe', { timeout: 60000 });

    const frame = page.frames().find((f) => f !== page.mainFrame());
    await frame.waitForSelector('#vlscontent', { timeout: 30000 });
    const info = await frame.evaluate(() => {
        const el = document.querySelector('#vlscontent');
        const cs = el ? getComputedStyle(el) : null;
        return {
            hasBg: !!(window.VLS_BG_BASE64 && window.VLS_BG_BASE64.startsWith('data:image/jpeg')),
            bgLen: window.VLS_BG_BASE64 ? window.VLS_BG_BASE64.length : 0,
            bgImage: cs ? cs.backgroundImage.slice(0, 40) : '',
            box: el ? { w: el.style.width, h: el.style.height } : null,
            text: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 6000),
        };
    });
    note(`preview: bgBase64=${info.bgLen} ký tự | có window.VLS_BG_BASE64=${info.hasBg} | CSS backgroundImage=${info.bgImage} | #vlscontent=${JSON.stringify(info.box)}`);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(OUT, '03-preview-phuc-tho.png'), fullPage: false });
    // Ảnh riêng của khung sớ (không viền UI) để so với bản gốc
    const box = await frame.evaluate(() => {
        const el = document.querySelector('#vlscontent');
        const r = el ? el.getBoundingClientRect() : null;
        return r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;
    });
    if (box) await page.screenshot({ path: path.join(OUT, '04-so-phuc-tho-only.png'), clip: box });

    // 4) PDF
    await page.click('.tab[data-tab="output"]');
    await page.waitForSelector('#ed-pdf', { timeout: 20000 });
    let pdfStatus = null;
    page.on('response', (r) => { if (r.url().includes('/v1/render/pdf')) pdfStatus = r.status(); });
    await page.click('#ed-pdf');
    await page.waitForTimeout(6000);
    note(`PDF: HTTP ${pdfStatus}`);

    const report = {
        generatedAt: new Date().toISOString(),
        base: BASE,
        household: { name: hhName, id: hhId },
        person: { input: PERSON, saved: saved || null },
        form: { genderOptions, xungHoOptions, xungHoPicked: xhLabel || null },
        ceremony: { noiCung, ngach1, saved: cer || null, dateInput: '2026-12-08' },
        placeholdersLeft: (info.text.match(/<[^>]{2,40}>/g) || []).slice(0, 12),
        containsAddress: /Yên Phú|Phúc Thọ/.test(info.text),
        picker: { total: items.length, phucThoIndex: target, titles: items.slice(0, 20) },
        preview: info,
        pdfStatus,
        consoleErrors,
        log,
    };
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
    note(`ảnh + report: ${OUT}`);
    await browser.close();
}

main().catch((err) => {
    console.error('FAIL', err && err.message ? err.message : err);
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ error: String(err && err.stack || err), log }, null, 2), 'utf8');
    process.exit(1);
});
