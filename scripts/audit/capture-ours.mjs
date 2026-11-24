#!/usr/bin/env node
/**
 * Thu CANDIDATE từ engine port của ta (packages/engine), cùng shape với capture-ref.mjs.
 *
 *   VLS_FONTS_DIR=<…>\VLSo247\fonts node scripts/audit/capture-ours.mjs [--ids 22,512]
 *
 * Mặc định: engine đọc DB vls2 (bản migrate từ vls của app gốc).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { FAMILY, SAMPLES } from './samples.mjs';

const require = createRequire(import.meta.url);
const repo = path.resolve(import.meta.dirname, '..', '..');

const argv = process.argv.slice(2);
const arg = (name, dflt) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt;
};
const outDir = path.resolve(repo, arg('out', 'docs/audit/cand'));
const ids = arg('ids', '')
    ? arg('ids', '').split(',').map(s => Number(s.trim())).filter(Boolean)
    : SAMPLES.map(s => s.id);
const family = arg('family', FAMILY);
const uri = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls2';

if (!process.env.VLS_FONTS_DIR) {
    console.error('VLS_FONTS_DIR chưa đặt (trỏ tới thư mục fonts của bản cài cũ).');
    process.exit(2);
}
process.env.MONGODB_URI = uri;
process.env.VLS_SKIP_ES = 'true';
process.env.VLS_LOGLEVEL = process.env.VLS_LOGLEVEL || '0';

const engine = require('../../packages/engine/dist/engine.cjs');
const sha256 = s => createHash('sha256').update(s).digest('hex');

mkdirSync(outDir, { recursive: true });
const access = await engine.createModelsAccess({ uri });
await engine.init({ access });

const manifest = [];
try {
    for (const id of ids) {
        const t0 = Date.now();
        try {
            const result = await engine.render(id, family);
            const worships = (result.worships || []).map(w => ({ lshtml: w.lshtml, tinchu: w.tinchu }));
            const info = engine.describe(worships[0] ? worships[0].lshtml : null);
            const report = {
                longSoId: String(id), familyId: family,
                lsname: result.lsname, lslang: result.lslang,
                worshipCount: worships.length, ...info,
                outSha256: sha256(JSON.stringify(worships)),
                renderMs: Date.now() - t0,
            };
            const file = path.join(outDir, `${id}.json`);
            writeFileSync(file, JSON.stringify({ report, result: { ...result, worships } }), 'utf8');
            manifest.push({ id, ok: true, ...report, wallMs: Date.now() - t0, file: path.relative(repo, file) });
            console.log(`OURS ${id} ok  worships=${report.worshipCount} html=${report.htmlLength} sha=${report.outSha256.slice(0, 12)} ${Date.now() - t0}ms`);
        } catch (err) {
            manifest.push({ id, ok: false, error: String((err && err.stack) || err).slice(-2000), wallMs: Date.now() - t0 });
            console.log(`OURS ${id} FAIL ${(err && err.message) || err}`);
        }
    }
} finally {
    await access.close();
}

writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify({
    source: 'our engine (packages/engine/dist/engine.cjs)',
    uri, family, fonts: process.env.VLS_FONTS_DIR,
    capturedAt: new Date().toISOString(), rows: manifest,
}, null, 2), 'utf8');

const bad = manifest.filter(r => !r.ok).length;
console.log(`\nOURS xong: ${manifest.length - bad}/${manifest.length} ok → ${path.relative(repo, outDir)}`);
process.exit(bad === 0 ? 0 : 1);
