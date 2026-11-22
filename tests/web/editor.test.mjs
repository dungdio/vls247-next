/**
 * Editor web P2.3 — chạy server thật + engine thật + Mongo thật (vls2) trong Chrome headless,
 * viewport điện thoại 390x844. Kiểm: đăng ký/đăng nhập qua UI, mở sớ, thêm tín chủ có chữ
 * Hán/Nôm, lưu, reload còn nguyên (round-trip Unicode), sửa chữ trên sớ + preview, không tràn
 * ngang trên màn hình hẹp.
 *
 * Chạy tay: npm run build:engine && node --test tests/web/  (cần Chrome hệ thống, mongod 7102,
 * VLS_FONTS_DIR trỏ tới thư mục fonts của bản gốc).
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { chromium } from 'playwright';

process.env.VLS_DEFAULT_TENANT = 'legacy';
process.env.VLS_SINGLE_TENANT = 'true';
process.env.VLS_JWT_SECRET = process.env.VLS_JWT_SECRET || 'test-secret-web';

const URI = process.env.VLS_TEST_URI || 'mongodb://127.0.0.1:7102/vls2';
const MARKER = `ZZWEB${Date.now()}`;
const HAN = '陳文雲'; // chữ Hán/Nôm, kiểm round-trip UTF-8
const VAI_TRO = 'cha đẻ, mất ngày 12 tháng 3 âm lịch, mộ tại nghĩa trang làng'; // dài, có dấu

let db;
let app;
let baseUrl;
let browser;
let closeServer;

before(async () => {
    assert.ok(process.env.VLS_FONTS_DIR, 'cần VLS_FONTS_DIR (fonts bản gốc) để render preview');
    const { startServer } = await import('../../packages/api/src/server.mjs');
    // Dùng đúng bootstrap của production (engine thật, PDF thật, editor tĩnh).
    const server = await startServer({ port: 0, jwtSecret: 'test-secret-web', quiet: true });
    app = server.app;
    baseUrl = server.url;
    db = server.db;
    closeServer = server.close;
    browser = await chromium.launch({ channel: 'chrome' });
});

after(async () => {
    if (browser) await browser.close();
    // Dọn đúng dữ liệu test đã tạo (tenant legacy dùng chung với dữ liệu migrate).
    if (db) {
        try {
            await db.db.collection('tinchus').deleteMany({ 'properName.midname': MARKER });
            // Chỉ xoá override của chính lần chạy này (tenant legacy có dữ liệu migrate thật).
            const mine = await db.db.collection('soOverrides').find({ $where: "JSON.stringify(this).includes('ZZWEB')" }).toArray();
            if (mine.length) await db.db.collection('soOverrides').deleteMany({ _id: { $in: mine.map(d => d._id) } });
            await db.db.collection('users').deleteMany({ email: /@web\.local$/ });
        } catch (err) {
            console.error('cleanup lỗi (không che test result):', err.message);
        }
    }
    if (closeServer) await closeServer();
});

const noOverflow = async (page) => page.evaluate(() => document.scrollingElement.scrollWidth <= window.innerWidth + 1);

test('editor mobile: đăng ký -> sửa tín chủ Hán/Nôm -> lưu -> reload -> sửa chữ trên sớ -> preview', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    // 1. Trang đăng nhập hiện ra, không tràn ngang trên màn 390px.
    await page.goto(baseUrl + '/', { waitUntil: 'networkidle' });
    await page.waitForSelector('#view-login:not([hidden])');
    assert.ok(await noOverflow(page), 'trang đăng nhập không được tràn ngang');

    // 2. Đăng ký qua UI -> vào màn chọn sớ/hộ.
    const email = `ui${Date.now()}@web.local`;
    await page.fill('#email', email);
    await page.fill('#password', 'matkhau123');
    await page.click('#btn-register');
    await page.waitForSelector('#view-picker:not([hidden])', { timeout: 15000 });
    assert.ok(await noOverflow(page), 'màn chọn sớ không được tràn ngang');

    // 3. Chọn mẫu sớ + hộ có tín chủ, mở editor.
    const options = await page.$$eval('#sel-household option', os => os.map(o => ({ v: o.value, t: o.textContent })));
    const withPeople = options.find(o => !/^\(không tên\) — 0 /.test(o.t) && !/ — 0 tín chủ$/.test(o.t));
    assert.ok(withPeople, 'phải có ít nhất một hộ có tín chủ trong dữ liệu migrate');
    await page.selectOption('#sel-household', withPeople.v);
    await page.click('#btn-open');
    await page.waitForSelector('#view-editor:not([hidden])');
    await page.waitForSelector('#list-persons .card');

    // 4. Thêm tín chủ: chữ Hán/Nôm + chuỗi dài có dấu. Badge "chưa lưu" phải hiện.
    await page.click('#btn-add-person');
    const card = page.locator('#list-persons .card').first();
    await card.locator('[data-f="surname"]').fill('陳');
    await card.locator('[data-f="midname"]').fill(MARKER);
    await card.locator('[data-f="lastname"]').fill('雲');
    await card.locator('[data-f="vaiTro"]').fill(VAI_TRO);
    await card.locator('[data-f="dob.year"]').fill('1932');
    await page.waitForSelector('#dirty:not([hidden])', { timeout: 5000 });
    await card.locator('[data-act="save"]').click();
    await page.waitForFunction(() => /Đã thêm tín chủ/.test(document.querySelector('#editor-msg').textContent));
    assert.ok(await noOverflow(page), 'editor không được tràn ngang khi nhập chữ dài');

    // 5. Reload trang -> mở lại đúng hộ/mẫu -> dữ liệu Unicode còn nguyên từng ký tự.
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('#view-picker:not([hidden])', { timeout: 15000 });
    await page.selectOption('#sel-household', withPeople.v);
    await page.click('#btn-open');
    await page.waitForSelector('#list-persons .card');
    const saved = await page.$$eval('#list-persons .card', cards => cards.map(c => ({
        surname: c.querySelector('[data-f="surname"]').value,
        midname: c.querySelector('[data-f="midname"]').value,
        lastname: c.querySelector('[data-f="lastname"]').value,
        vaiTro: c.querySelector('[data-f="vaiTro"]').value,
    })));
    const mine = saved.find(p => p.midname === MARKER);
    assert.ok(mine, 'tín chủ vừa thêm phải còn sau khi reload');
    assert.equal(mine.surname, '陳');
    assert.equal(mine.lastname, '雲');
    // Ô "Vai vế" có maxlength=40 ở UI nên chuỗi dài bị cắt đúng 40 ký tự rồi trim khi lưu.
    assert.equal(mine.vaiTro, VAI_TRO.slice(0, 40).trim());

    // 6. Sửa chữ trên MỘT bản sớ (song ngữ: sửa cả mặt quốc ngữ lẫn Hán Nôm như người dùng
    // thật vẫn làm) -> lưu -> reload còn nguyên -> preview chứa chữ đã sửa.
    await page.click('.tabs button[data-tab="cells"]');
    await page.waitForSelector('#list-cells .card');
    const editable = page.locator('#list-cells .card:has(input[data-f="qn"]:not([disabled]))').first();
    await editable.locator('[data-f="qn"]').fill('ZZWEBSuaChu');
    await editable.locator('[data-f="nom"]').fill('ZZWEBSuaChu');
    await page.click('#btn-save-cells');
    await page.waitForFunction(() => /Đã lưu chữ trên sớ/.test(document.querySelector('#editor-msg').textContent));

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('#view-picker:not([hidden])', { timeout: 15000 });
    await page.click('#btn-open');
    await page.waitForSelector('#view-editor:not([hidden])');
    await page.click('.tabs button[data-tab="cells"]');
    await page.waitForSelector('#list-cells .card');
    const hasMarker = await page.$$eval('#list-cells input[data-f="qn"]', ins => ins.some(i => i.value.includes('ZZWEBSuaChu')));
    assert.ok(hasMarker, 'override chữ phải còn sau khi reload');

    await page.click('#btn-preview');
    await page.waitForFunction(() => {
        const f = document.querySelector('#preview');
        return f && !f.hidden && /k lưu|ĐÃ LƯU/.test(document.querySelector('#editor-msg').textContent);
    }, { timeout: 60000 });
    const frame = page.frameLocator('#preview');
    const html = await frame.locator('body').innerHTML();
    // HTML chia chữ thành nhiều span theo từng ký tự, nên so sau khi bỏ tag và khoảng trắng.
    const text = html.replace(/<[^>]+>/g, '').replace(/\s+/g, '');
    assert.ok(text.includes('ZZWEBSuaChu'), 'preview phải render đúng chữ đã lưu');

    await page.close();
});

test('editor desktop: cùng màn hình mở được ở 1280x800, không tràn ngang', async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.goto(baseUrl + '/', { waitUntil: 'networkidle' });
    // Đã đăng ký ở test trước nhưng mỗi context mới -> đăng nhập lại bằng localStorage thì cần token;
    // đơn giản nhất: đăng ký tài khoản mới rồi mở editor.
    await page.fill('#email', `desk${Date.now()}@web.local`);
    await page.fill('#password', 'matkhau123');
    await page.click('#btn-register');
    await page.waitForSelector('#view-picker:not([hidden])', { timeout: 15000 });
    assert.ok(await noOverflow(page), 'desktop không được tràn ngang');
    await page.waitForSelector('#sel-template option', { state: 'attached' });
    await page.click('#btn-open');
    await page.waitForSelector('#view-editor:not([hidden])');
    await page.waitForSelector('#list-persons .card');
    assert.ok(await noOverflow(page), 'editor desktop không được tràn ngang');
    await page.close();
});
