#!/usr/bin/env node
/**
 * Thu CANDIDATE từ engine port của ta cho toàn bộ lòng sớ.
 *
 *   VLS_FONTS_DIR=<…>\VLSo247\fonts node scripts/audit/capture-ours.mjs --all [--timeout 60000]
 *   node scripts/audit/capture-ours.mjs --retry-errors
 *
 * Checkpoint: docs/audit/cand/checkpoint.json (resume được). Phân loại OK / ERROR / TIMEOUT.
 */
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { FAMILY } from './samples.mjs';

const require = createRequire(import.meta.url);
const repo = path.resolve(import.meta.dirname, '..', '..');

const argv = process.argv.slice(2);
const flag = n => argv.includes(`--${n}`);
const arg = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };

const outDir = path.resolve(repo, arg('out', 'docs/audit/cand'));
const ckFile = path.join(outDir, 'checkpoint.json');
const timeoutMs = Number(arg('timeout', '60000'));
const family = arg('family', FAMILY);
const uri = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls2';

if (!process.env.VLS_FONTS_DIR) { console.error('VLS_FONTS_DIR chưa đặt.'); process.exit(2); }
process.env.MONGODB_URI = uri;
process.env.VLS_SKIP_ES = 'true';
process.env.VLS_LOGLEVEL = process.env.VLS_LOGLEVEL || '0';

const load = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };
const ck = load(ckFile, { source: 'our engine', uri, family, timeouts: {}, rows: {} });

async function allIds() {
    const mongodb = (await import('mongodb')).default ?? (await import('mongodb'));
    const { MongoClient } = mongodb;
    const cli = new MongoClient(uri, { useUnifiedTopology: true });
    await cli.connect();
    const ids = (await cli.db().collection('longsos').find({}, { projection: { _id: 1 } }).sort({ _id: 1 }).toArray())
        .map(d => Number(d._id)).filter(n => Number.isFinite(n));
    await cli.close();
    return ids;
}

let ids;
if (flag('all')) ids = await allIds();
else if (arg('ids', '')) ids = arg('ids', '').split(',').map(s => Number(s.trim())).filter(Boolean);
else { console.error('cần --all hoặc --ids 1,2,3'); process.exit(2); }

const retryOnly = flag('retry-errors');
const todo = ids.filter(id => {
    const st = ck.rows[id] && ck.rows[id].status;
    if (retryOnly) return st === 'ERROR' || st === 'TIMEOUT';
    return !(st === 'OK' && existsSync(path.join(outDir, `${id}.json`)));
});

const save = () => {
    ck.updatedAt = new Date().toISOString();
    ck.counts = Object.values(ck.rows).reduce((a, r) => (a[r.status] = (a[r.status] || 0) + 1, a), {});
    writeFileSync(`${ckFile}.tmp`, JSON.stringify(ck, null, 1), 'utf8');
    renameSync(`${ckFile}.tmp`, ckFile);
};

const engine = require('../../packages/engine/dist/engine.cjs');
const sha256 = s => createHash('sha256').update(s).digest('hex');

console.log(`OURS: ${ids.length} id, cần chạy ${todo.length}, timeout=${timeoutMs}ms`);
const access = await engine.createModelsAccess({ uri });
await engine.init({ access });
const started = Date.now();
let done = 0;

try {
    for (const id of todo) {
        const t0 = Date.now();
        let timer;
        try {
            const out = await Promise.race([
                engine.render(id, family),
                new Promise((_, rej) => { timer = setTimeout(() => rej(Object.assign(new Error('timeout'), { isTimeout: true })), timeoutMs); }),
            ]);
            const worships = (out.worships || []).map(w => ({ lshtml: w.lshtml, tinchu: w.tinchu }));
            const info = engine.describe(worships[0] ? worships[0].lshtml : null);
            const report = {
                longSoId: String(id), familyId: family, lsname: out.lsname, lslang: out.lslang,
                worshipCount: worships.length, ...info, outSha256: sha256(JSON.stringify(worships)),
                renderMs: Date.now() - t0,
            };
            writeFileSync(path.join(outDir, `${id}.json`), JSON.stringify({ report, result: { ...out, worships } }), 'utf8');
            ck.rows[id] = {
                status: 'OK', ms: report.renderMs, family, lsname: report.lsname, lslang: report.lslang,
                worships: report.worshipCount, kind: report.kind, htmlLength: report.htmlLength,
                outSha256: report.outSha256,
            };
        } catch (err) {
            ck.rows[id] = {
                status: err && err.isTimeout ? 'TIMEOUT' : 'ERROR',
                ms: Date.now() - t0, family,
                error: String((err && err.stack) || err).slice(-1500),
            };
        } finally {
            clearTimeout(timer);
        }
        save();
        done += 1;
        if (done % 100 === 0 || done === todo.length) {
            const c = ck.counts || {};
            console.log(`OURS ${done}/${todo.length} · OK=${c.OK || 0} ERROR=${c.ERROR || 0} TIMEOUT=${c.TIMEOUT || 0} · ${(done / ((Date.now() - started) / 60000)).toFixed(0)} mẫu/phút`);
        }
    }
} finally {
    await access.close();
}

save();
const c = ck.counts || {};
console.log(`\nOURS xong: OK=${c.OK || 0} ERROR=${c.ERROR || 0} TIMEOUT=${c.TIMEOUT || 0} → ${path.relative(repo, outDir)}`);
process.exit((c.ERROR || 0) + (c.TIMEOUT || 0) > 0 ? 1 : 0);
