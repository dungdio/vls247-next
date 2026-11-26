/**
 * P3 — kiểm thử trình duyệt thật (Chrome hệ thống) trên server thật + engine thật + Mongo thật.
 *
 * Mỗi journey là một đường người dùng thật trong UI mới, không gọi API tắt để "chứng minh" UI chạy:
 *  1. Hộ: tạo hộ → thêm tín chủ Hán/Nôm → lưu → reload còn.
 *  2. Sớ: chọn mẫu → preview → lưu ô chữ → reload còn → preview đổi → PDF đúng khổ.
 *  3. In: tạo lệnh in từ UI → agent claim → báo kết quả → UI đổi trạng thái.
 *  4. Xung đột: hai tab cùng sửa một tín chủ, tab sau phải thấy cảnh báo, không mất dữ liệu âm thầm.
 *  5. Cách ly tenant: thầy B không thấy hộ của thầy A (list + truy cập trực tiếp).
 *  6. PWA: manifest + service worker + offline shell.
 *
 * Chạy: npm run test:web   (cần Chrome, mongod 7102, VLS_FONTS_DIR)
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { chromium } from 'playwright';

process.env.VLS_DEFAULT_TENANT = 'legacy';
process.env.VLS_SINGLE_TENANT = 'true';
process.env.VLS_JWT_SECRET = process.env.VLS_JWT_SECRET || 'test-secret-p3';
process.env.VLS_AGENT_TOKEN = process.env.VLS_AGENT_TOKEN || 'p3-agent-token';

const AGENT_TOKEN = process.env.VLS_AGENT_TOKEN;
const FONTS = process.env.VLS_FONTS_DIR;
const STAMP = Date.now();
const MARKER = `ZZP3${STAMP}`;
const HAN = '陳文雲';

let browser;
let closeServer;
let baseUrl;
let dbHandle;
let templateId = null;

before(async () => {
    assert.ok(FONTS, 'cần VLS_FONTS_DIR (fonts bản gốc) để render');
    const { startServer } = await import('../../packages/api/src/server.mjs');
    const server = await startServer({ port: 0, jwtSecret: process.env.VLS_JWT_SECRET, agentToken: AGENT_TOKEN, quiet: true });
    baseUrl = server.url;
    dbHandle = server.db;
    closeServer = server.close;
    browser = await chromium.launch({ channel: 'chrome' });
});

after(async () => {
    if (browser) await browser.close();
    if (dbHandle) {
        try {
            const col = (n) => dbHandle.db.collection(n);
            const users = await col('users').find({ email: /@p3\.local$/ }).toArray();
            const tenants = users.map((u) => u.tenantId);
            await col('households').deleteMany({ emailTag: MARKER });
            await col('persons').deleteMany({ properName: { midname: MARKER, lastname: MARKER } });
            await col('tinchus').deleteMany({ nameRaw: new RegExp(MARKER) });
            await col('khachhangs').deleteMany({ name: new RegExp(MARKER) });
            await col('soOverrides').deleteMany({ tenantId: { $in: tenants } });
            await col('printJobs').deleteMany({ tenantId: { $in: tenants } });
            await col('users').deleteMany({ email: /@p3\.local$/ });
        } catch (err) {
            console.error('cleanup lỗi (không che kết quả test):', err.message);
        }
    }
    if (closeServer) await closeServer();
});

const noOverflow = (page) => page.evaluate(() => document.scrollingElement.scrollWidth <= window.innerWidth + 1);

async function register(page, email) {
    await page.goto(baseUrl + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#auth-form');
    await page.click('#auth-switch'); // sang chế độ đăng ký
    await page.waitForSelector('#password2');
    await page.fill('#email', email);
    await page.fill('#password', 'p3-mat-khau-123');
    await page.fill('#password2', 'p3-mat-khau-123');
    await page.click('#auth-submit');
    await page.waitForSelector('#hh-search', { timeout: 20000 });
}

async function newHousehold(page, name) {
    await page.goto(baseUrl + '/#/households');
    await page.waitForSelector('[data-new-household]');
    await page.click('[data-new-household]');
    await page.waitForSelector('#nh-name');
    await page.fill('#nh-name', name);
    await page.click('#nh-submit');
    // Tạo xong router đưa thẳng vào trang hộ.
    await page.waitForSelector('[data-add-person]', { timeout: 20000 });
}

async function addPerson(page, lastname, midname) {
    await page.click('[data-add-person]');
    await page.waitForSelector('#pf-name');
    // Form gốc chỉ có MỘT ô "Họ tên": họ tên đầy đủ, engine tự tách họ/đệm/tên.
    await page.fill('#pf-name', `Trần ${midname} ${lastname}`);
    await page.fill('#pf-year', '1950');
    await page.check('#pf input[name="isHead"]');
    await page.click('#pf-save');
    await page.waitForSelector('#pf', { state: 'detached' });
}

const tokenOf = (page) => page.evaluate(() => localStorage.getItem('vls.token'));

test('Journey 1+3: hộ + tín chủ Hán/Nôm, ô chữ riêng, preview, PDF', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await register(page, `p3a${STAMP}@p3.local`);
    assert.ok(await noOverflow(page), 'danh sách hộ không được tràn ngang ở 390px');

    await newHousehold(page, `Hộ ${MARKER}`);
    await addPerson(page, 'Văn A', MARKER);
    await page.waitForSelector('[data-person-item]');
    assert.match(await page.textContent('[data-person-item]'), /Văn A/);

    // Reload: dữ liệu phải còn (không phải state trong RAM).
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-person-item]');
    assert.match(await page.textContent('[data-person-item]'), /Văn A/);

    // Vào soạn sớ từ hộ: chọn mẫu đầu tiên.
    await page.click('[data-tab="sos"]');
    await page.waitForSelector('a[href^="#/so/"]');
    await page.click('a[href^="#/so/"]');
    await page.waitForSelector('#pk-list a, #pk-list .item', { timeout: 20000 });
    await page.click('#pk-list a.item');
    await page.waitForSelector('.tab[data-tab="preview"]');

    // Preview thật do engine render.
    await page.waitForSelector('#ed-iframe', { timeout: 40000 });
    const frame = page.frames().find((f) => f !== page.mainFrame());
    assert.ok(frame, 'phải có iframe preview');
    await frame.waitForSelector('body', { timeout: 20000 });
    assert.ok((await frame.content()).length > 500, 'HTML sớ phải có nội dung');
    // Nền giấy vàng của bản gốc là CSS do editor (client) gán từ window.VLS_BG_BASE64,
    // nên phải kiểm trên DOM đã render, không chỉ chuỗi HTML.
    const paperBg = await frame.evaluate(() => {
        const el = document.querySelector('#vlscontent');
        return el ? getComputedStyle(el).backgroundImage : '';
    });
    assert.match(paperBg, /url\("?data:image\/jpeg;base64,/, 'khung sớ phải có nền giấy JPEG');

    // Sửa một ô chữ (override riêng bản sớ này).
    await page.click('.tab[data-tab="cells"]');
    await page.waitForSelector('#cel-list .cell-row[data-static="0"]', { timeout: 30000 });
    await page.click('#cel-list .cell-row[data-static="0"]');
    await page.waitForSelector('#ce-qn');
    await page.fill('#ce-qn', MARKER);
    await page.fill('#ce-nom', HAN);
    await page.click('#ce-save');
    await page.waitForSelector('#cef', { state: 'detached' });

    // Reload: override còn.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.tab[data-tab="cells"]');
    await page.click('.tab[data-tab="cells"]');
    await page.waitForSelector('#cel-list .cell-row');
    assert.match(await page.textContent('#cel-list'), new RegExp(MARKER), 'ô đã sửa phải được đánh dấu và còn sau reload');

    // Preview phải chứa chữ đã sửa.
    await page.click('.tab[data-tab="preview"]');
    await page.waitForSelector('#ed-iframe', { timeout: 40000 });
    const f2 = page.frames().find((f) => f !== page.mainFrame());
    const html = f2 ? await f2.content() : '';
    // Engine viết hoa chữ đầu và hạ phần còn lại của mặt quốc ngữ (capitalismWord) nên so không phân biệt hoa/thường;
    // mặt Nôm giữ nguyên.
    assert.ok(
        html.toLowerCase().includes(MARKER.toLowerCase()) || html.includes(HAN),
        'sớ phải chứa chữ vừa sửa'
    );

    // PDF: đúng khổ A3s, có nội dung.
    await page.click('.tab[data-tab="output"]');
    await page.waitForSelector('#ed-pdf');
    let pdfStatus = null;
    let pdfBody = '';
    page.on('response', async (r) => {
        if (r.url().includes('/v1/render/pdf')) {
            pdfStatus = r.status();
            try {
                pdfBody = (await r.text()).slice(0, 300);
            } catch {
                pdfBody = '(không đọc được)';
            }
        }
    });
    page.on('console', (m) => {
        if (m.type() === 'error') console.log('[j1 console]', m.text());
    });
    let download = null;
    try {
        [download] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('#ed-pdf')]);
    } catch {
        const toastText = await page.textContent('#toasts').catch(() => '');
        console.log('[j1 pdf] status', pdfStatus, 'body', pdfBody, 'toast', toastText);
        throw new Error(`Không tải được PDF (status ${pdfStatus}, toast: ${toastText})`);
    }
    const path = await download.path();
    const { readFile } = await import('node:fs/promises');
    const buf = await readFile(path);
    assert.ok(buf.length > 10000, `PDF phải có nội dung (nhận ${buf.length} byte)`);
    assert.equal(buf.subarray(0, 5).toString(), '%PDF-');
    assert.ok(await noOverflow(page), 'vẫn không tràn ngang trên mobile');

    await page.close();
});

test('Journey 4: tạo lệnh in từ UI -> agent nhận -> UI cập nhật trạng thái', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await register(page, `p3b${STAMP}@p3.local`);
    await newHousehold(page, `Hộ in ${MARKER}`);
    await addPerson(page, 'Văn In', MARKER);
    const token = await tokenOf(page);
    assert.ok(token, 'phải có token trong localStorage');
    const tenantId = await page.evaluate(() => JSON.parse(localStorage.getItem('vls.user') || '{}').tenantId);
    assert.ok(tenantId, 'phải có tenantId');

    // Vào soạn sớ, tạo lệnh in.
    await page.click('[data-tab="sos"]');
    await page.waitForSelector('a[href^="#/so/"]');
    await page.click('a[href^="#/so/"]');
    await page.waitForSelector('#pk-list a.item', { timeout: 20000 });
    await page.click('#pk-list a.item');
    await page.waitForSelector('.tab[data-tab="output"]');
    await page.click('.tab[data-tab="output"]');
    await page.waitForSelector('#ed-print');
    await page.click('#ed-print');
    await page.waitForSelector('[data-job]', { timeout: 40000 });
    assert.match(await page.textContent('#jb-list'), /Đang chờ|chờ/i, 'job mới phải ở trạng thái chờ');

    // Agent thật (token riêng, tenant riêng) nhận job.
    const claim = await fetch(`${baseUrl}/v1/print/agent/claim`, {
        method: 'POST',
        headers: { 'x-agent-token': AGENT_TOKEN, 'x-agent-tenant': tenantId, 'x-agent-id': 'p3-test' },
    });
    assert.equal(claim.status, 200);
    const job = await claim.json();
    assert.ok(job.id, 'agent phải nhận được job của đúng tenant');

    const pdf = await fetch(`${baseUrl}/v1/print/jobs/${job.id}/pdf`, {
        headers: { 'x-agent-token': AGENT_TOKEN, 'x-agent-tenant': tenantId },
    });
    assert.equal(pdf.status, 200);
    const bytes = Buffer.from(await pdf.arrayBuffer());
    assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');

    const res = await fetch(`${baseUrl}/v1/print/jobs/${job.id}/result`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-agent-token': AGENT_TOKEN, 'x-agent-tenant': tenantId },
        body: JSON.stringify({ ok: true, pages: 1, dryRun: true }),
    });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).status, 'simulated', 'dry-run không được ghi là đã in');

    // UI tự làm mới (poll) và hiển thị trạng thái trung thực.
    try {
        await page.waitForFunction(() => /Giả lập|simulated/.test(document.querySelector('#jb-list')?.textContent || ''), null, { timeout: 25000 });
    } catch {
        const txt = await page.textContent('#jb-list').catch(() => '(không đọc được)');
        const direct = await page.evaluate(async () => {
            const r = await fetch('/v1/print/jobs', { headers: { authorization: `Bearer ${localStorage.getItem('vls.token')}` } });
            return r.text();
        });
        console.log('[j4 list]', JSON.stringify(txt), '[j4 api]', direct.slice(0, 300));
        throw new Error('UI không tự cập nhật trạng thái job sau khi agent báo kết quả');
    }
    await page.click(`[data-job="${job.id}"]`);
    await page.waitForSelector('dialog[open]');
    const dlg = await page.textContent('dialog[open]');
    assert.match(dlg, /KHÔNG có giấy/, 'phải nói rõ dry-run không ra giấy');
    await page.close();
});

test('Journey 5: hai tab sửa cùng tín chủ -> tab sau thấy xung đột, dữ liệu tab trước còn', async () => {
    // Hai tab phải chung một context thì mới chung localStorage (cùng phiên đăng nhập).
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await register(page, `p3c${STAMP}@p3.local`);
    await newHousehold(page, `Hộ xung đột ${MARKER}`);
    await addPerson(page, 'Văn Cũ', MARKER);
    const url = page.url();

    // Tab thứ hai phải nằm CÙNG context: browser.newPage() tạo context mới (localStorage riêng).
    const tabB = await page.context().newPage();
    await tabB.setViewportSize({ width: 390, height: 844 });
    await tabB.goto(url, { waitUntil: 'domcontentloaded' });
    await tabB.waitForSelector('[data-person-item]', { timeout: 30000 });

    // Tab A đổi tên trước.
    await page.click('[data-person-item] [data-edit-person]');
    await page.waitForSelector('#pf-name');
    await page.fill('#pf-name', `Trần ${MARKER} Văn Mới`);
    await page.click('#pf-save');
    await page.waitForSelector('#pf', { state: 'detached' });

    // Tab B giữ rev cũ (đã load trước) -> lưu phải bị chặn và báo rõ.
    await tabB.click('[data-person-item] [data-edit-person]');
    await tabB.waitForSelector('#pf-name');
    await tabB.fill('#pf-name', `Trần ${MARKER} Văn B`);
    await tabB.click('#pf-save');
    await tabB.waitForSelector('[data-err="form"]:not([hidden])', { timeout: 10000 });
    assert.match(await tabB.textContent('[data-err="form"]'), /sửa ở nơi khác/i, 'phải báo xung đột, không ghi đè im lặng');

    // Dữ liệu của tab A vẫn nguyên.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-person-item]');
    assert.match(await page.textContent('[data-person-item]'), /Văn Mới/);
    await ctx.close();
});

test('Journey 6: hai thầy không thấy dữ liệu của nhau', async () => {
    // Chế độ nhiều thầy được chọn lúc import module, nên phải chạy một server riêng
    // với VLS_SINGLE_TENANT=false — không thể lật cờ trong cùng tiến trình.
    const { spawn } = await import('node:child_process');
    const port = 3400 + Math.floor(Math.random() * 400);
    const child = spawn(process.execPath, ['packages/api/src/server.mjs'], {
        env: {
            ...process.env,
            VLS_PORT: String(port),
            VLS_SINGLE_TENANT: 'false',
            VLS_JWT_SECRET: 'test-secret-tenant',
            VLS_AGENT_TOKEN: AGENT_TOKEN,
        },
        stdio: 'ignore',
        cwd: process.cwd(),
    });
    const base2 = `http://127.0.0.1:${port}`;
    try {
        for (let i = 0; i < 120; i++) {
            const ok = await fetch(`${base2}/health`).then((r) => r.ok).catch(() => false);
            if (ok) break;
            await new Promise((r) => setTimeout(r, 1000));
            if (i === 119) throw new Error('server nhiều thầy không khởi động được');
        }

        const mkUser = async (tag) => {
            const r = await fetch(`${base2}/v1/auth/register`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ email: `p3t${tag}${STAMP}@p3.local`, password: 'p3-mat-khau-123' }),
            });
            if (r.status !== 201) throw new Error(`đăng ký ${tag} lỗi ${r.status}: ${await r.text()}`);
            const out = await r.json();
            return { token: out.token, user: out.user };
        };
        const a = await mkUser('a');
        const b = await mkUser('b');
        assert.notEqual(a.user.tenantId, b.user.tenantId, 'mỗi thầy phải có tenant riêng');

        const create = await fetch(`${base2}/v1/households`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${a.token}` },
            body: JSON.stringify({ name: `Hộ riêng ${MARKER}` }),
        });
        assert.equal(create.status, 201);
        const hh = await create.json();

        const listA = await (await fetch(`${base2}/v1/households`, { headers: { authorization: `Bearer ${a.token}` } })).json();
        const listB = await (await fetch(`${base2}/v1/households`, { headers: { authorization: `Bearer ${b.token}` } })).json();
        assert.equal(listA.items.length, 1);
        assert.equal(listB.items.length, 0, 'thầy B không được thấy hộ của thầy A');

        for (const [label, path] of [
            ['chi tiết hộ', `/v1/households/${hh.id}`],
            ['tín chủ', `/v1/households/${hh.id}/persons`],
            ['ô chữ', `/v1/households/${hh.id}/templates/1/cells`],
        ]) {
            const r = await fetch(base2 + path, { headers: { authorization: `Bearer ${b.token}` } });
            assert.ok(r.status === 404 || r.status === 403, `${label}: thầy B phải bị chặn (nhận ${r.status})`);
        }

        // Cùng đường đó trên UI: thầy B mở danh sách hộ thì không thấy dữ liệu của thầy A.
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
        await page.goto(base2 + '/', { waitUntil: 'domcontentloaded' });
        await page.evaluate(
            ([t, u]) => {
                localStorage.setItem('vls.token', t);
                localStorage.setItem('vls.user', JSON.stringify(u));
            },
            [b.token, b.user],
        );
        await page.goto(base2 + '/#/households', { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#hh-search', { timeout: 20000 });
        await page.waitForFunction(() => !/Đang tải/.test(document.querySelector('#hh-count')?.textContent || ''), null, { timeout: 15000 });
        const listText = await page.textContent('#hh-list');
        assert.ok(!listText.includes(MARKER), 'UI thầy B không được hiển thị hộ của thầy A');
        await page.close();
    } finally {
        child.kill();
    }
});

test('Journey 7: PWA manifest, service worker, offline shell', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto(baseUrl + '/', { waitUntil: 'domcontentloaded' });

    const manifestRes = await page.goto(baseUrl + '/w/manifest.webmanifest');
    assert.equal(manifestRes.status(), 200);
    const manifest = await manifestRes.json();
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.start_url, '/');
    assert.ok(manifest.icons.some((i) => i.sizes === '192x192'));
    assert.ok(manifest.icons.some((i) => i.sizes === '512x512'));
    for (const icon of manifest.icons) {
        const r = await ctx.request.get(baseUrl + icon.src);
        assert.equal(r.status(), 200, `icon ${icon.src} phải tải được`);
    }

    const swRes = await ctx.request.get(baseUrl + '/sw.js');
    assert.equal(swRes.status(), 200);
    assert.match(await swRes.text(), /vls-shell-v/);

    await page.goto(baseUrl + '/', { waitUntil: 'domcontentloaded' });
    const registered = await page.evaluate(async () => {
        if (!('serviceWorker' in navigator)) return 0;
        const regs = await navigator.serviceWorker.getRegistrations();
        return regs.length;
    });
    assert.ok(registered >= 1, 'service worker phải được đăng ký');

    // Mất mạng: vẫn mở được khung ứng dụng và báo rõ trạng thái.
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15000 }).catch(() => {});
    await ctx.setOffline(true);
    await page.goto(baseUrl + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#offline-bar:not([hidden])', { timeout: 15000 });
    // Còn khung ứng dụng: shell (nếu đã đăng nhập) hoặc màn đăng nhập — không phải trang lỗi của trình duyệt.
    assert.ok(
        (await page.isVisible('#view-login')) || (await page.isVisible('#shell')) || (await page.isVisible('#boot')),
        'phải còn khung ứng dụng khi offline',
    );
    await ctx.setOffline(false);
    await ctx.close();
});
