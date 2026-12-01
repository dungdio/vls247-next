import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { chromium } from 'playwright';
import { installFixture } from '../fixtures/workspace-autosave.mjs';

test('đổi hộ ngay sau khi nhập vẫn lưu vào hộ đã sửa', async () => {
    const browser = await chromium.launch(
        process.env.VLS_TEST_CHROMIUM ? { executablePath: process.env.VLS_TEST_CHROMIUM } : { channel: 'chrome' },
    );
    // Serve native browser modules without starting MongoDB or the PDF engine.
    const server = createServer(async (req, res) => {
        if (req.url === '/') return res.writeHead(200, { 'Content-Type': 'text/html' }).end('<main></main>');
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
        const page = await browser.newPage();
        await page.goto(`http://127.0.0.1:${port}`);
        await page.evaluate(installFixture);
        await page.evaluate(async () => {
            const { mountWorkspace } = await import('/js/views/workspace.js');
            await mountWorkspace({ params: ['a'], main: document.querySelector('main'), setTitle() {}, setActions() {} });
            const input = document.querySelector('#ws-hh-name');
            input.value = 'Hộ A đã sửa';
            input.dispatchEvent(new Event('input', { bubbles: true }));
            document.querySelector('.ws-row[data-id="b"]').click();
        });
        await page.waitForFunction(() => document.querySelector('#ws-hh-name')?.value === 'Hộ B', null, { timeout: 3000 });
        await page.waitForFunction(async () => {
            for (const id of ['a', 'b']) {
                const { name } = await (await fetch('/v1/households/' + id)).json();
                if (name === 'Hộ A đã sửa') return true;
            }
            return false;
        }, null, { timeout: 5000 });
        const names = await page.evaluate(async () => {
            const read = async (id) => (await (await fetch('/v1/households/' + id)).json()).name;
            return [await read('a'), await read('b')];
        });
        assert.deepEqual(names, ['Hộ A đã sửa', 'Hộ B']);
    } finally {
        await browser.close();
        server.close();
    }
});
