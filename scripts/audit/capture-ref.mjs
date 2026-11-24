#!/usr/bin/env node
/**
 * Thu REFERENCE (code gốc) cho toàn bộ lòng sớ.
 *
 *   node scripts/audit/capture-ref.mjs --all [--concurrency 4] [--timeout 180000]
 *   node scripts/audit/capture-ref.mjs --retry-errors      # chỉ chạy lại mẫu ERROR/TIMEOUT
 *   node scripts/audit/capture-ref.mjs --ids 1,22,512
 *
 * - Checkpoint sau MỖI mẫu: docs/audit/ref/checkpoint.json (resume được, không chạy lại mẫu đã xong).
 * - Phân loại: OK / ERROR / TIMEOUT (timeout khác ERROR).
 * - Không sửa DB, không tạo service, không spawn sub-agent.
 */
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import { FAMILY } from './samples.mjs';

const repo = path.resolve(import.meta.dirname, '..', '..');
const legacy = process.env.LEGACY_APP || 'C:\\Users\\THHTP\\vls247';
const installer = process.env.VLS_LEGACY_INSTALL || 'C:\\Users\\THHTP\\Downloads\\vlso247\\x\\VLSo247';
const runner = path.join(legacy, 'tools', 'golden', 'golden-make.js');
const uri = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls';

const argv = process.argv.slice(2);
const flag = n => argv.includes(`--${n}`);
const arg = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };

const outDir = path.resolve(repo, arg('out', 'docs/audit/ref'));
const ckFile = path.join(outDir, 'checkpoint.json');
const concurrency = Math.max(1, Math.min(4, Number(arg('concurrency', '4'))));
const timeoutMs = Number(arg('timeout', '180000'));
const family = arg('family', FAMILY);

if (!existsSync(runner)) { console.error(`Không thấy harness gốc: ${runner}`); process.exit(2); }

const load = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };
const ck = load(ckFile, { source: 'original harness', uri, family, installer, timeouts: {}, rows: {} });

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

console.log(`REF: ${ids.length} id, cần chạy ${todo.length}, concurrency=${concurrency}, timeout=${timeoutMs}ms`);
let done = 0;
const started = Date.now();

function runOne(id) {
    return new Promise(resolve => {
        const out = path.join(outDir, `${id}.json`);
        const t0 = Date.now();
        execFile(process.execPath, [runner, String(id), family, out], {
            timeout: timeoutMs,
            killSignal: 'SIGKILL',
            maxBuffer: 8 * 1024 * 1024,
            cwd: legacy,
            env: {
                ...process.env,
                VLS_LEGACY_INSTALL: installer,
                VLS_FONTS_DIR: process.env.VLS_FONTS_DIR || path.join(installer, 'fonts'),
                MONGODB_URI: uri, VLS_SKIP_ES: 'true', VLS_LOGLEVEL: '0',
            },
        }, (err, stdout, stderr) => {
            const ms = Date.now() - t0;
            if (err) {
                const timedOut = err.killed || err.signal === 'SIGKILL';
                ck.rows[id] = {
                    status: timedOut ? 'TIMEOUT' : 'ERROR',
                    ms, family,
                    error: String(stderr || err.message || err).slice(-1500),
                };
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

async function worker() {
    for (;;) {
        const id = todo.shift();
        if (id === undefined) return;
        await runOne(id);
        save();
        done += 1;
        if (done % 25 === 0 || done === ids.length) {
            const c = ck.counts || {};
            const rate = done / ((Date.now() - started) / 60000);
            console.log(`REF ${done}/${todo.length + done} · OK=${c.OK || 0} ERROR=${c.ERROR || 0} TIMEOUT=${c.TIMEOUT || 0} · ${rate.toFixed(1)} mẫu/phút`);
        }
    }
}

await Promise.all(Array.from({ length: Math.min(concurrency, todo.length) }, worker));
save();
const c = ck.counts || {};
console.log(`\nREF xong: OK=${c.OK || 0} ERROR=${c.ERROR || 0} TIMEOUT=${c.TIMEOUT || 0} → ${path.relative(repo, outDir)}`);
process.exit((c.ERROR || 0) + (c.TIMEOUT || 0) > 0 ? 1 : 0);
