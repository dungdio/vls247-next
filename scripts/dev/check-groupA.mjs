/**
 * Kiểm tra 3 tab mới (Thông tin chung / Chính tiến / Gia tiên) + dòng sao–hạn–bát quái
 * trên Web đang chạy. Dùng Chrome thật, viewport điện thoại.
 *
 * Chạy: node scripts/dev/check-groupA.mjs http://127.0.0.1:3110 uat@vlso247.test 'UatTest2026!'
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.argv[2] || 'http://127.0.0.1:3110';
const EMAIL = process.argv[3] || 'uat@vlso247.test';
const PASS = process.argv[4] || 'UatTest2026!';
const OUT = path.resolve('docs/uat');
fs.mkdirSync(OUT, { recursive: true });

const errors = [];
const report = { url: BASE, steps: [] };
const step = (name, data = {}) => {
    report.steps.push({ name, ...data });
    console.log(name, JSON.stringify(data));
};

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'vi-VN' });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));

const api = async (p, opts = {}) => {
    const token = await page.evaluate(() => localStorage.getItem('vls.token'));
    const { body, ...rest } = opts;
    const res = await page.request.fetch(`${BASE}${p}`, {
        ...rest,
        // Playwright APIRequestContext dùng `data`, không phải `body`; gửi `body` thì payload bị bỏ.
        ...(body === undefined ? {} : { data: body }),
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(opts.headers || {}) },
    });
    return { status: res.status(), body: res.ok() ? await res.json() : await res.text() };
};

try {
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#auth-form', { timeout: 20000 });
    await page.fill('#email', EMAIL);
    await page.fill('#password', PASS);
    await page.click('#auth-submit');
    await page.waitForSelector('#shell', { timeout: 20000 });
    step('login', { ok: true });

    // Hộ mới để kiểm tra sạch
    const hh = await page.evaluate(async () => {
        const r = await fetch('/v1/households', {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${localStorage.getItem('vls.token')}` },
            body: JSON.stringify({ name: 'Hộ kiểm tra Nhóm A' }),
        });
        return r.json();
    });
    step('household', { id: hh.id });

    // Tín chủ có ngày sinh + giới tính để tính sao/hạn/bát quái
    const dict = await api('/v1/dict/GioiTinh');
    const genderId = dict.body.items?.[0]?.id;
    const person = await api(`/v1/households/${hh.id}/persons`, {
        method: 'POST',
        body: JSON.stringify({
            properName: { surname: 'Trần', midname: 'Văn', lastname: 'Nghiệm' },
            vaiTro: 'hoh', gioiTinhId: genderId,
            dob: { day: '1', month: '1', year: '1968' },
        }),
    });
    step('person', { status: person.status, gender: genderId, err: person.status === 201 ? undefined : person.body });

    await page.goto(`${BASE}/#/households/${hh.id}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-tab]', { timeout: 15000 });

    // B8: dòng sao/hạn/bát quái trong danh sách tín chủ
    const personsText = await page.locator('#tab-persons, [data-tab="persons"] ~ *').first().textContent().catch(() => '');
    const rowText = (await page.locator('#main .item').first().textContent().catch(() => '')) || '';
    const hasAstro = /sao/i.test(rowText) && /hạn/i.test(rowText) && /bát quái/i.test(rowText);
    step('astro-row', { rowText: (rowText || '').trim(), hasAstro });
    await page.screenshot({ path: path.join(OUT, 'groupA-1-persons.png'), fullPage: false });

    // Tab thông tin chung: thêm 1 dòng tiền mã rồi lưu
    await page.click('[data-tab="chung"]');
    await page.waitForSelector('#cmf', { timeout: 15000 });
    await page.screenshot({ path: path.join(OUT, 'groupA-2-chung.png') });
    const tienMa = await api('/v1/dict/TenMa');
    const donVi = await api('/v1/dict/DonViMa');
    await page.click('#cm-tienma [data-add]');
    const row = page.locator('#cm-tienma [data-row]').last();
    await row.locator('input[data-f="amount"]').fill('2');
    await row.locator('select[data-f="tenMaId"]').selectOption(tienMa.body.items[0].id);
    await row.locator('select[data-f="donviMaId"]').selectOption(donVi.body.items[0].id);
    await page.click('[data-save-common]');
    await page.waitForTimeout(1200);
    const commonErr = await page.locator('#cm-err').isVisible();
    const common = await api(`/v1/households/${hh.id}/common`);
    step('common-save', {
        errShown: commonErr,
        saved: common.body.tienMaChung?.length === 1,
        value: common.body.tienMaChung?.[0],
    });
    await page.screenshot({ path: path.join(OUT, 'groupA-3-chung-saved.png') });

    // Tab chính tiến: thêm người
    await page.click('[data-tab="chinh-tien"]');
    await page.waitForSelector('[data-add-rite]', { timeout: 15000 });
    await page.click('[data-add-rite]');
    await page.waitForSelector('#rf', { timeout: 15000 });
    await page.fill('#rf-sur', 'Trần');
    await page.fill('#rf-mid', 'Văn');
    await page.fill('#rf-last', 'Chính Tiến');
    await page.fill('#rf-yearBirth', '1950');
    await page.fill('#rf-yearDeath', '2020');
    await page.fill('#rf-dayDeath', '28');
    await page.fill('#rf-monthDeath', '8');
    await page.fill('#rf-hourDeath', 'mão');
    await page.screenshot({ path: path.join(OUT, 'groupA-4-chinh-tien-form.png') });
    await page.click('#rf-save');
    await page.waitForTimeout(1500);
    const ctList = await api(`/v1/households/${hh.id}/chinh-tien`);
    step('chinh-tien-add', { total: ctList.body.total, first: ctList.body.items?.[0]?.properName });
    await page.screenshot({ path: path.join(OUT, 'groupA-5-chinh-tien-list.png') });

    // Tab gia tiên: validate ngày sai rồi thêm đúng
    await page.click('[data-tab="gia-tien"]');
    await page.waitForSelector('[data-add-rite]', { timeout: 15000 });
    await page.click('[data-add-rite]');
    await page.waitForSelector('#rf', { timeout: 15000 });
    await page.fill('#rf-last', 'Gia Tiên');
    await page.fill('#rf-date', '2012-08-20');
    await page.click('#rf-save');
    await page.waitForTimeout(900);
    const badVisible = await page.locator('#rf [data-err="form"]').isVisible();
    await page.fill('#rf-date', '20-08-2012');
    await page.click('#rf-save');
    await page.waitForTimeout(1500);
    const gtList = await api(`/v1/households/${hh.id}/gia-tien`);
    step('gia-tien-add', {
        badDateBlocked: badVisible,
        total: gtList.body.total,
        dateOfDeath: gtList.body.items?.[0]?.dateOfDeath,
    });
    await page.screenshot({ path: path.join(OUT, 'groupA-6-gia-tien-list.png') });

    // Bố cục: không tràn ngang + vùng bấm đủ lớn trên màn 390px
    const layout = await page.evaluate(() => {
        const de = document.documentElement;
        const small = [...document.querySelectorAll('#main button, #main select, #main input')]
            .map((el) => ({ tag: el.tagName.toLowerCase(), h: Math.round(el.getBoundingClientRect().height) }))
            .filter((x) => x.h > 0 && x.h < 36);
        return { scrollWidth: de.scrollWidth, innerWidth: window.innerWidth, small };
    });
    step('layout', layout);

    // Dọn: xoá hộ kiểm tra
    const del = await api(`/v1/households/${hh.id}`, { method: 'DELETE' });
    step('cleanup', { status: del.status });
} catch (err) {
    errors.push(`runner: ${err.message}`);
    report.failure = err.message;
    await page.screenshot({ path: path.join(OUT, 'groupA-fail.png') }).catch(() => {});
} finally {
    report.errors = errors;
    // 400 do bước thử ngày sai cố tình gây ra — UI đã kiểm bằng `badDateBlocked`, không phải lỗi app.
    report.errors = errors.filter((e) => !/status of 400/.test(e));
    fs.writeFileSync(path.join(OUT, 'groupA-report.json'), JSON.stringify(report, null, 2));
    await browser.close();
    console.log('ERRORS', report.errors.length ? JSON.stringify(report.errors) : 'none');
    process.exit(report.failure || report.errors.length ? 1 : 0);
}
