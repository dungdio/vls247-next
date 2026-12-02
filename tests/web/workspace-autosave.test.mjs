import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { chromium } from 'playwright';

test('Bàn làm việc D0–D9', async (t) => {
    const browser = await chromium.launch(
        process.env.VLS_TEST_CHROMIUM ? { executablePath: process.env.VLS_TEST_CHROMIUM } : { channel: 'chrome' },
    );
    // Serve native browser modules without starting MongoDB or the PDF engine.
    const server = createServer(async (req, res) => {
        if (req.url === '/') return res.writeHead(200, { 'Content-Type': 'text/html' }).end('<main></main><div id="toasts"></div>');
        if (req.url === '/so-mau.pdf') return res.writeHead(200, { 'Content-Type': 'application/pdf' }).end('%PDF-1.4\n%%EOF\n');
        if (req.url === '/fixture.js') {
            const fixture = await readFile(new URL('../fixtures/workspace-autosave.mjs', import.meta.url));
            return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(fixture);
        }
        if (!/^\/js\/(?:[\w-]+\/)*[\w-]+\.js$/.test(req.url)) return res.writeHead(404).end();
        try {
            const file = await readFile(new URL('../../packages/web' + req.url, import.meta.url));
            res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(file);
        } catch {
            res.writeHead(404).end();
        }
    });
    try {
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const { port } = server.address();
        const newWorkspace = async () => {
            const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
            await page.goto(`http://127.0.0.1:${port}`);
            page.setDefaultTimeout(8000);
            await page.evaluate(async () => {
                const { installFixture } = await import('/fixture.js');
                window.fixture = installFixture();
                const { mountWorkspace } = await import('/js/views/workspace.js');
                await mountWorkspace({ params: ['a'], main: document.querySelector('main'), setTitle() {}, setActions() {} });
            });
            return page;
        };
        const read = (page, path) => page.evaluate(async (url) => (await fetch(url)).json(), path);
        const saved = (page) => page.waitForFunction(() => document.querySelector('#ws-save')?.textContent.startsWith('Đã lưu'));
        const saveError = (page) => page.locator('#ws-save-retry').waitFor();
        const select = (page, id) => page.locator(`.ws-row[data-id="${id}"] .ws-row-main`).click();
        const preview = (page, text) => page.frameLocator('#ws-iframe').getByText(text, { exact: false }).first().waitFor();
        const closeSheet = (page) => page.locator('dialog[open] [data-close]').click();

        await t.test('D2 · chuyển hộ ngay sau khi nhập giữ đúng hộ', async () => {
            const page = await newWorkspace();
            try {
                await page.evaluate(() => {
                    const input = document.querySelector('#ws-hh-name');
                    input.value = 'Hộ A đã sửa';
                    input.dispatchEvent(new Event('input', { bubbles: true }));
                    document.querySelector('.ws-row[data-id="b"]').click();
                });
                await page.waitForFunction(() => document.querySelector('#ws-hh-name')?.value === 'Hộ B');
                assert.equal((await read(page, '/v1/households/a')).name, 'Hộ A đã sửa');
                assert.equal((await read(page, '/v1/households/b')).name, 'Hộ B');
                await select(page, 'a');
                await page.waitForFunction(() => document.querySelector('#ws-hh-name')?.value === 'Hộ A đã sửa');
            } finally {
                await page.close();
            }
        });

        await t.test('D2 · giữ bản sửa khi 503 và 409, lưu các trường còn lại', async () => {
            const page = await newWorkspace();
            try {
                await page.evaluate(() => {
                    window.fixture.failHousehold = true;
                    window.fixture.conflictCeremony = true;
                    const edit = (selector, value) => {
                        const input = document.querySelector(selector);
                        input.value = value;
                        input.dispatchEvent(new Event('input', { bubbles: true }));
                    };
                    edit('#ws-hh-name', 'Hộ A lưu lại');
                    edit('#ws-cere-date', '2026-12-15');
                    edit('.ws-edit-name', 'Nguyễn Minh Anh');
                });
                await saveError(page);
                assert.match(await page.locator('#ws-save').innerText(), /2 thay đổi/);
                assert.equal((await read(page, '/v1/households/a/persons')).items[0].nameRaw, 'Nguyễn Minh Anh');
                await select(page, 'b');
                await page.getByText('Lưu hoặc bỏ thay đổi trước khi chuyển hộ.').waitFor();
                assert.equal(await page.locator('#ws-hh-name').inputValue(), 'Hộ A lưu lại');
                assert.equal((await read(page, '/v1/households/a')).name, 'Hộ A');
                page.once('dialog', (d) => d.accept());
                await page.click('#ws-save-retry');
                await saved(page);
                assert.equal((await read(page, '/v1/households/a')).name, 'Hộ A lưu lại');
                assert.equal((await read(page, '/v1/households/a/ceremony')).ngayCung, '2026-12-15');
            } finally {
                await page.close();
            }
        });

        const page = await newWorkspace();
        await t.test('D0/D0.1 · preview, đổi mẫu, kéo khung bằng bàn phím và tải PDF', async () => {
            await preview(page, 'Nguyễn Minh An');
            await page.selectOption('#ws-tpl', '15');
            await page.waitForFunction(() => document.querySelector('#ws-stage-info').textContent.includes('Song ngữ'));
            await page.locator('#ws-grip').press('ArrowRight');
            assert.equal(await page.locator('.ws').evaluate((el) => el.style.getPropertyValue('--ws-mid')), '356px');
            const [download] = await Promise.all([page.waitForEvent('download'), page.click('#ws-pdf')]);
            assert.match(download.suggestedFilename(), /\.pdf$/);
        });
        await t.test('D1 · sắp xếp, lọc và chọn nhiều hộ', async () => {
            await page.selectOption('#ws-sort', 'name-desc');
            await page.waitForFunction(() => document.querySelector('.ws-row')?.dataset.id === 'c');
            await page.fill('#ws-q', 'Hộ B');
            await page.locator('.ws-row').filter({ hasText: 'Hộ B' }).waitFor();
            await page.waitForFunction(() => document.querySelectorAll('.ws-row').length === 1);
            await page.fill('#ws-q', '');
            await page.waitForFunction(() => document.querySelectorAll('.ws-row').length === 3);
            await page.click('.ws-pick[data-id="c"]');
            await page.click('.ws-pick[data-id="a"]', { modifiers: ['Shift'] });
            assert.match(await page.locator('#ws-seltext').innerText(), /3 hộ/);
        });
        await t.test('D3 · xuất PDF hàng loạt, tạm dừng, tiếp tục và thử lại lá lỗi', async () => {
            await page.click('#ws-bulk');
            await page.click('#b-start');
            await page.click('[data-act="pause"]');
            await page.click('[data-act="resume"]');
            await page.click('[data-act="retry"]');
            await page.waitForFunction(() => /Đã có PDF\s*3\/3/.test(document.querySelector('#ws-batch-counts')?.textContent));
            const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-dl="0"]')]);
            assert.match(download.suggestedFilename(), /\.pdf$/);
            await closeSheet(page);
        });
        await t.test('D4 · sửa cả quốc ngữ lẫn Nôm trong cùng ô và bỏ sửa', async () => {
            await page.click('#ws-edit');
            await page.fill('.ws-cell-qn', 'Lời thử nghiệm');
            await page.fill('.ws-cell-nom', '新字');
            await page.click('#c-save');
            await preview(page, 'Lời thử nghiệm');
            await preview(page, '新字');
            await page.click('#ws-edit');
            await page.click('#c-reset');
            await preview(page, '福壽');
        });
        await t.test('D5 · mở lịch sử, tải lại và xoá lượt PDF', async () => {
            await page.click('#ws-history');
            await page.click('[data-open]');
            const [download] = await Promise.all([page.waitForEvent('download'), page.click('#h-detail [data-dl="0"]')]);
            assert.match(download.suggestedFilename(), /\.pdf$/);
            page.once('dialog', (d) => d.accept());
            await page.click('[data-del]');
            await page.getByText('Chưa có lượt xuất nào.', { exact: false }).waitFor();
            await closeSheet(page);
        });
        await t.test('D6 · ngày giờ cúng lưu và hoàn tác', async () => {
            await page.fill('#ws-cere-date', '2026-12-16');
            await page.fill('#ws-cere-time', '9h sáng');
            await saved(page);
            await preview(page, '9h sáng');
            await page.locator('#ws-grip').press('Control+z');
            await page.getByText('Đã hoàn tác', { exact: true }).waitFor();
            assert.equal((await read(page, '/v1/households/a/ceremony')).gioCung, '');
        });
        await t.test('D7 · tạo hộ, thêm/xoá tín chủ, rồi xoá hộ', async () => {
            page.once('dialog', (d) => d.accept('Hộ mới kiểm thử'));
            await page.click('#ws-newhh');
            await page.waitForFunction(() => document.querySelector('#ws-hh-name')?.value === 'Hộ mới kiểm thử');
            await page.click('#ws-addperson');
            await page.locator('.ws-edit-name').waitFor();
            page.once('dialog', (d) => d.accept());
            await page.click('.ws-del');
            await page.locator('.ws-edit-name').waitFor({ state: 'detached' });
            page.once('dialog', (d) => d.accept());
            await page.click('#ws-delhh');
            await page.locator('.ws-row').filter({ hasText: 'Hộ mới kiểm thử' }).waitFor({ state: 'detached' });
            await select(page, 'a');
        });
        await t.test('D8 · chọn nơi cúng và ngạch sớ', async () => {
            await page.selectOption('#ws-cere-noi', 'chua');
            await page.selectOption('#ws-cere-ngach', 'cau-an');
            await saved(page);
            await preview(page, 'Tại chùa · Cầu an');
            assert.deepEqual((await read(page, '/v1/households/a/ceremony')).ngachSoIds, ['cau-an']);
        });
        await t.test('D9 · sửa xưng hô và tuổi chước, xem lại trong sớ', async () => {
            await page.click('.ws-more');
            await page.selectOption('#p-xungho', 'chau');
            await page.fill('#p-tuoi', '61');
            await page.locator('#p-tuoi').blur();
            await closeSheet(page);
            await saved(page);
            await preview(page, 'Cháu Nguyễn Minh An 61');
            const [person] = (await read(page, '/v1/households/a/persons')).items;
            assert.equal(person.xungHoId, 'chau');
            assert.equal(person.tuoiChuoc, 61);
        });
    } finally {
        await browser.close();
        server.close();
    }
});
