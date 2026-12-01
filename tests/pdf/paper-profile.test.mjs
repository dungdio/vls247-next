import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { applyPrintProfile, closePdfRenderer, mmToPt, readMediaBox, renderPdf } from '../../packages/api/src/pdf.mjs';

test('hồ sơ giấy: PDF thật đúng khổ, chỉ giấy trắng có ảnh nền', {
    skip: !process.env.VLS_CHROMIUM_PATH && !process.env.VLS_FONTS_DIR && 'cần Chromium để render PDF',
}, async (t) => {
    const fontsDir = await mkdtemp(path.join(tmpdir(), 'vls-paper-test-'));
    t.after(async () => {
        await closePdfRenderer();
        await rm(fontsDir, { recursive: true, force: true });
    });
    const asset = await readFile(new URL('../../artifacts/bg/a3s.jpg', import.meta.url), 'base64');
    const html = `<div id="vlscontent" style="width:1000px;height:600px">Sớ kiểm thử</div>
<script>window.VLS_BG_BASE64 = "data:image/jpeg;base64,${asset}";</script>`;
    assert.throws(() => applyPrintProfile('<p>missing</p>', { mode: 'blank' }), { code: 'PAPER_BACKGROUND_UNAVAILABLE' });
    const output = await Promise.all(['preprinted', 'blank'].map(async (mode) => {
        const configured = applyPrintProfile(html, { mode, offsetXMm: 1, offsetYMm: 2, scale: .98 });
        assert.match(configured, /translate\(1mm,2mm\) scale\(0.98\)/);
        return renderPdf(configured, { fontsDir, paper: 'A3s', printBackground: mode === 'blank' });
    }));
    for (const { pdf } of output) {
        const box = readMediaBox(pdf);
        assert.ok(Math.abs(box.widthPt - mmToPt(470)) < 2);
        assert.ok(Math.abs(box.heightPt - mmToPt(300)) < 2);
    }
    assert.ok(output[1].pdf.length > output[0].pdf.length + 50_000, 'ảnh JPEG thực sự được đưa vào PDF giấy trắng');
});
