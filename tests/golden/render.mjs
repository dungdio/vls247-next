#!/usr/bin/env node
/**
 * Golden test: engine mới phải sinh ra đúng HTML như bản cũ.
 * Baseline sinh từ chính bản app gốc (xem scripts/golden-ref.mjs).
 *
 * Yêu cầu môi trường:
 *   VLS_MONGO_URI   mặc định mongodb://127.0.0.1:7102/vls (bản restore từ vlsdb.gz)
 *   VLS_FONTS_DIR   bắt buộc — thư mục fonts của bản cài cũ (…\VLSo247\fonts)
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';

const require = createRequire(import.meta.url);
const expected = JSON.parse(readFileSync(new URL('./expected.json', import.meta.url), 'utf8'));

const uri = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls';
if (!process.env.VLS_FONTS_DIR) {
    console.error('VLS_FONTS_DIR chưa đặt (trỏ tới thư mục fonts của bản cài cũ).');
    process.exit(2);
}
process.env.MONGODB_URI = uri;
process.env.VLS_SKIP_ES = 'true';
process.env.VLS_LOGLEVEL = process.env.VLS_LOGLEVEL || '0';

const engine = require('../../packages/engine/dist/engine.cjs');
const sha256 = (s) => createHash('sha256').update(s).digest('hex');

let failed = 0;
const rows = [];

const access = await engine.createModelsAccess({ uri });
await engine.init({ access });
try {
    for (const c of expected) {
        const started = Date.now();
        let verdict = 'PASS';
        let detail = '';
        try {
            const out = await engine.render(c.longSoId, c.familyId);
            const info = engine.describe(out.worships[0] ? out.worships[0].lshtml : null);
            const sha = sha256(JSON.stringify(out.worships));
            if (out.lsname !== c.lsname) { verdict = 'FAIL'; detail += `lsname "${out.lsname}" != "${c.lsname}"; `; }
            if (info.kind !== c.kind) { verdict = 'FAIL'; detail += `kind ${info.kind} != ${c.kind}; `; }
            if (info.htmlLength !== c.htmlLength) { verdict = 'FAIL'; detail += `length ${info.htmlLength} != ${c.htmlLength}; `; }
            if (sha !== c.outSha256) { verdict = 'FAIL'; detail += `sha ${sha.slice(0, 12)} != ${c.outSha256.slice(0, 12)}; `; }
        } catch (err) {
            verdict = 'FAIL';
            detail = String((err && err.message) || err);
        }
        if (verdict === 'FAIL') failed += 1;
        rows.push({ id: c.longSoId, lang: c.lslang, verdict, ms: Date.now() - started, detail });
    }
} finally {
    await access.close();
}

for (const r of rows) {
    console.log(`${r.verdict}  template=${r.id} lang=${r.lang} ${r.ms}ms ${r.detail}`);
}
console.log(failed === 0
    ? `\nGOLDEN OK — ${rows.length}/${rows.length} templates khớp bản gốc`
    : `\nGOLDEN FAILED — ${failed}/${rows.length} templates lệch`);
process.exit(failed === 0 ? 0 : 1);
