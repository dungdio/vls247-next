#!/usr/bin/env node
/** Render nhiều lòng sớ trong MỘT tiến trình (WARM) rồi ghi mỗi mẫu 1 file, cùng shape với harness gốc.
 *  node scripts/audit/warm-batch.mjs <outDir> <family> <id...>
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';

const require = createRequire(import.meta.url);
const repo = path.resolve(import.meta.dirname, '..', '..');

const [outDir, family, ...ids] = process.argv.slice(2);
if (!outDir || !family || !ids.length) { console.error('usage: warm-batch.mjs <outDir> <family> <id...>'); process.exit(2); }

const uri = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls2';
if (!process.env.VLS_FONTS_DIR) { console.error('VLS_FONTS_DIR chưa đặt.'); process.exit(2); }
process.env.MONGODB_URI = uri;
process.env.VLS_SKIP_ES = 'true';
process.env.VLS_LOGLEVEL = process.env.VLS_LOGLEVEL || '0';

const engine = require('../../packages/engine/dist/engine.cjs');
const sha256 = (s) => createHash('sha256').update(s).digest('hex');
mkdirSync(outDir, { recursive: true });

const started = Date.now();
const access = await engine.createModelsAccess({ uri });
await engine.init({ access });
const initMs = Date.now() - started;

for (const id of ids) {
    const t0 = Date.now();
    try {
        const out = await engine.render(String(id), family);
        const worships = (out.worships || []).map((w) => ({ lshtml: w.lshtml, tinchu: w.tinchu }));
        const info = engine.describe(worships[0] ? worships[0].lshtml : null);
        const report = {
            longSoId: String(id), familyId: family, lsname: out.lsname, lslang: out.lslang,
            worshipCount: worships.length, ...info, outSha256: sha256(JSON.stringify(worships)),
            initMs, renderMs: Date.now() - t0,
        };
        writeFileSync(path.join(outDir, `${id}.json`), JSON.stringify({ report, result: { ...out, worships } }, null, 2), 'utf8');
        console.log(`${id}\t${report.outSha256.slice(0, 12)}\t${report.htmlLength}`);
    } catch (err) {
        writeFileSync(path.join(outDir, `${id}.error.txt`), String((err && err.stack) || err), 'utf8');
        console.log(`${id}\tLỖI\t${String(err.message || err).slice(0, 120)}`);
    }
}
process.exit(0);
