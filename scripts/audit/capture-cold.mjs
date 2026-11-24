#!/usr/bin/env node
/**
 * Thu CANDIDATE kiểu COLD: mỗi lòng sớ một tiến trình riêng (giống cách harness gốc chạy),
 * để so sánh như-for-like. Checkpoint + timeout + phân loại OK/ERROR/TIMEOUT.
 *
 *   VLS_FONTS_DIR=<…>\VLSo247\fonts node scripts/audit/capture-cold.mjs --all [--concurrency 3]
 */
import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { FAMILY } from './samples.mjs';

const repo = path.resolve(import.meta.dirname, '..', '..');
const runner = path.join(repo, 'scripts/audit/render-one.mjs');

const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const arg = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };

const outDir = path.resolve(repo, arg('out', 'docs/audit/cand-cold'));
const ckFile = path.join(outDir, 'checkpoint.json');
const concurrency = Math.max(1, Math.min(4, Number(arg('concurrency', '3'))));
const timeoutMs = Number(arg('timeout', '120000'));
const family = arg('family', FAMILY);
const uri = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls2';

if (!process.env.VLS_FONTS_DIR) { console.error('VLS_FONTS_DIR chưa đặt.'); process.exit(2); }
mkdirSync(outDir, { recursive: true });

const load = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };
const ck = load(ckFile, { source: 'our engine, cold per sample', uri, family, rows: {} });

async function allIds() {
    const mongodb = (await import('mongodb')).default ?? (await import('mongodb'));
    const { MongoClient } = mongodb;
    const cli = new MongoClient(uri, { useUnifiedTopology: true });
    await cli.connect();
    const ids = (await cli.db().collection('longsos').find({}, { projection: { _id: 1 } }).sort({ _id: 1 }).toArray())
        .map((d) => Number(d._id)).filter((n) => Number.isFinite(n));
    await cli.close();
    return ids;
}

let ids;
if (flag('all')) ids = await allIds();
else if (arg('ids', '')) ids = arg('ids', '').split(',').map((s) => Number(s.trim())).filter(Boolean);
else { console.error('cần --all hoặc --ids 1,2,3'); process.exit(2); }

const retryOnly = flag('retry-errors');
const todo = ids.filter((id) => {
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

console.log(`COLD: ${ids.length} id, cần chạy ${todo.length}, concurrency=${concurrency}, timeout=${timeoutMs}ms`);

function runOne(id) {
    return new Promise((resolve) => {
        const out = path.join(outDir, `${id}.json`);
        const t0 = Date.now();
        execFile(process.execPath, [runner, String(id), family, out], {
            timeout: timeoutMs,
            killSignal: 'SIGKILL',
            maxBuffer: 8 * 1024 * 1024,
            cwd: repo,
            env: {
                ...process.env,
                MONGODB_URI: uri, VLS_MONGO_URI: uri, VLS_SKIP_ES: 'true', VLS_LOGLEVEL: '0',
            },
        }, (err, stdout, stderr) => {
            const ms = Date.now() - t0;
            if (err) {
                const timedOut = err.killed || err.signal === 'SIGKILL';
                ck.rows[id] = { status: timedOut ? 'TIMEOUT' : 'ERROR', ms, family, error: String(stderr || err.message || err).slice(-1500) };
                resolve();
                return;
            }
            try {
                const saved = JSON.parse(readFileSync(out, 'utf8'));
                ck.rows[id] = {
                    status: 'OK', ms, family,
                    lsname: saved.report.lsname, lslang: saved.report.lslang,
                    worships: saved.report.worshipCount, kind: saved.report.kind,
                    htmlLength: saved.report.htmlLength, outSha256: saved.report.outSha256,
                };
            } catch (e) {
                ck.rows[id] = { status: 'ERROR', ms, family, error: `parse out.json: ${e.message}` };
            }
            resolve();
        });
    });
}

let done = 0;
const started = Date.now();
let cursor = 0;
const progress = () => {
    done += 1;
    save();
    if (done % 25 === 0 || done === todo.length) {
        const c = ck.counts || {};
        const mins = (Date.now() - started) / 60000;
        console.log(`COLD ${done}/${todo.length} · OK=${c.OK || 0} ERROR=${c.ERROR || 0} TIMEOUT=${c.TIMEOUT || 0} · ${(done / mins).toFixed(1)} mẫu/phút`);
    }
};

await Promise.all(Array.from({ length: Math.min(concurrency, todo.length) }, async () => {
    while (cursor < todo.length) {
        const id = todo[cursor];
        cursor += 1;
        await runOne(id);
        progress();
    }
}));

save();
const c = ck.counts || {};
console.log(`\nCOLD xong: OK=${c.OK || 0} ERROR=${c.ERROR || 0} TIMEOUT=${c.TIMEOUT || 0} → ${outDir}`);
process.exit(0);
