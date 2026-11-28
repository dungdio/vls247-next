// D5 E2E: lịch sử xuất PDF — mở lượt cũ, tiếp tục lượt đang dừng, tải PDF đã có, xoá lượt.
// Không mock: dùng API thật + UI thật.
import { chromium } from 'playwright';

const BASE = process.env.VLS_BASE || 'http://127.0.0.1:3110';
const EMAIL = process.env.VLS_EMAIL || 'uat@vlso247.test';
const PASS = process.env.VLS_PASS || 'UatTest2026!';

const ensure = (cond, msg) => {
    if (!cond) throw new Error(`FAIL: ${msg}`);
};

async function api(token, path, init = {}) {
    const res = await fetch(`${BASE}${path}`, {
        ...init,
        headers: {
            'content-type': 'application/json',
            ...(token ? { authorization: `Bearer ${token}` } : {}),
            ...(init.headers || {}),
        },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const text = await res.text();
    let body = null;
    try {
        body = text ? JSON.parse(text) : null;
    } catch {
        body = text;
    }
    return { status: res.status, body };
}

const main = async () => {
    const login = await api('', '/v1/auth/login', { method: 'POST', body: { email: EMAIL, password: PASS } });
    ensure(login.status === 200, `login ${login.status}`);
    const token = login.body.token;

    const list = await api(token, '/v1/households?limit=50&hasPersons=1&sort=updated');
    ensure(list.status === 200 && list.body.items.length >= 2, 'cần ít nhất 2 hộ có tín chủ');
    const ids = list.body.items.slice(0, 2).map((h) => h.id);

    const tpls = await api(token, '/v1/templates?limit=50&q=Phúc Thọ');
    const tpl = tpls.body.items.find((t) => t.lang === 'songngu') || tpls.body.items[0];
    ensure(tpl, 'không có mẫu Phúc Thọ');

    // tạo một lượt rồi tạm dừng ngay để có trạng thái "đang dừng" thật
    const created = await api(token, '/v1/print/batches', {
        method: 'POST',
        body: { templateId: Number(tpl.id), householdIds: ids, paper: 'A3s' },
    });
    ensure(created.status === 201, `tạo lượt ${created.status}`);
    const batchId = created.body.id;
    await api(token, `/v1/print/batches/${batchId}/pause`, { method: 'POST', body: {} });

    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('dialog', (d) => d.accept());
    await page.addInitScript(
        ([t, u]) => {
            localStorage.setItem('vls.token', t);
            localStorage.setItem('vls.user', JSON.stringify(u));
        },
        [token, login.body.user || { email: EMAIL }],
    );

    await page.goto(`${BASE}/#/w`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#ws-history', { timeout: 45000 });
    await page.click('#ws-history');
    await page.waitForSelector('#h-list .ws-hist tbody tr', { timeout: 30000 });

    const rowsBefore = await page.locator('#h-list .ws-hist tbody tr').count();
    const rowText = await page.locator(`#h-list tr[data-bid="${batchId}"]`).innerText();
    ensure(rowText.includes('Tạm dừng'), `dòng lịch sử không hiện trạng thái tạm dừng: ${rowText}`);

    // mở chi tiết lượt đang dừng
    await page.click(`#h-list [data-open="${batchId}"]`);
    await page.waitForSelector('#h-detail .ws-batch-items', { timeout: 30000 });
    const itemRows = await page.locator('#h-detail .ws-batch-items tbody tr').count();
    ensure(itemRows === 2, `chi tiết lượt phải có 2 lá, nhận ${itemRows}`);
    const detailText = await page.locator('#h-detail').innerText();
    ensure(/Tạm dừng/.test(detailText), 'chi tiết không hiện trạng thái tạm dừng');

    // tiếp tục → chờ xong hết
    await page.click('#h-detail [data-act="resume"]');
    await page.waitForFunction(
        () => {
            const el = document.querySelector('#h-detail');
            return el && /Xong/.test(el.textContent);
        },
        null,
        { timeout: 90000 },
    );
    const afterResume = await page.locator('#h-detail').innerText();
    ensure(/Đã có PDF\s*2\/2/.test(afterResume.replace(/\s+/g, ' ')), `không xong 2/2: ${afterResume.slice(0, 200)}`);

    // tải 1 PDF đã có
    const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 30000 }),
        page.click('#h-detail [data-dl="0"]'),
    ]);
    const dlPath = await download.path();
    const { statSync } = await import('node:fs');
    const bytes = dlPath ? statSync(dlPath).size : 0;
    ensure(bytes > 50000, `PDF tải về quá nhỏ: ${bytes} B`);

    // xoá lượt
    await page.click(`#h-list [data-del="${batchId}"]`);
    await page.waitForFunction(
        (id) => !document.querySelector(`#h-list tr[data-bid="${id}"]`),
        batchId,
        { timeout: 30000 },
    );
    const rowsAfter = await page.locator('#h-list .ws-hist tbody tr').count();
    const gone = await api(token, `/v1/print/batches/${batchId}`);
    ensure(gone.status === 404, `lượt vẫn còn trên server (${gone.status})`);

    await page.screenshot({ path: 'docs/uat/d5/01-history.png' });
    await browser.close();
    ensure(errors.length === 0, `console errors: ${errors.join(' | ')}`);

    console.log(
        JSON.stringify(
            {
                rowsBefore,
                rowsAfter,
                batchId,
                itemRows,
                resumed: true,
                downloadBytes: bytes,
                downloadName: download.suggestedFilename(),
                serverGone: gone.status === 404,
                errors,
            },
            null,
            2,
        ),
    );
    console.log('OK d5-history');
};

main().catch((e) => {
    console.error(e?.message || e);
    process.exit(1);
});
