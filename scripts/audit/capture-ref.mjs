#!/usr/bin/env node
/**
 * Thu REFERENCE từ harness chạy CODE GỐC (không phải engine port của ta).
 *
 * Harness: <legacy>\tools\golden\golden-make.js — nạp entry.bundle.js (esbuild bundle từ
 * src\server của bản app cũ) rồi gọi renderLongso(...) y như server gốc, đọc DB `vls`.
 *
 *   node scripts/audit/capture-ref.mjs [--ids 22,512] [--out docs/audit/ref]
 *
 * Mặc định chạy đủ 12 mẫu trong samples.mjs.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { FAMILY, SAMPLES } from './samples.mjs';

const repo = path.resolve(import.meta.dirname, '..', '..');
const legacy = process.env.LEGACY_APP || 'C:\\Users\\THHTP\\vls247';
const installer = process.env.VLS_LEGACY_INSTALL || 'C:\\Users\\THHTP\\Downloads\\vlso247\\x\\VLSo247';
const runner = path.join(legacy, 'tools', 'golden', 'golden-make.js');
const uri = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls';

const argv = process.argv.slice(2);
const arg = (name, dflt) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt;
};
const outDir = path.resolve(repo, arg('out', 'docs/audit/ref'));
const ids = arg('ids', '')
    ? arg('ids', '').split(',').map(s => Number(s.trim())).filter(Boolean)
    : SAMPLES.map(s => s.id);
const family = arg('family', FAMILY);

if (!existsSync(runner)) {
    console.error(`Không thấy harness gốc: ${runner}`);
    process.exit(2);
}
mkdirSync(outDir, { recursive: true });

const manifest = [];
for (const id of ids) {
    const out = path.join(outDir, `${id}.json`);
    const t0 = Date.now();
    try {
        execFileSync(process.execPath, [runner, String(id), family, out], {
            env: {
                ...process.env,
                VLS_LEGACY_INSTALL: installer,
                VLS_FONTS_DIR: process.env.VLS_FONTS_DIR || path.join(installer, 'fonts'),
                MONGODB_URI: uri,
                VLS_SKIP_ES: 'true',
                VLS_LOGLEVEL: '0',
            },
            stdio: ['ignore', 'pipe', 'pipe'],
            cwd: legacy,
        });
        const saved = JSON.parse(readFileSync(out, 'utf8'));
        manifest.push({ id, ok: true, ...saved.report, wallMs: Date.now() - t0, file: path.relative(repo, out) });
        console.log(`REF  ${id} ok  worships=${saved.report.worshipCount} html=${saved.report.htmlLength} ${Date.now() - t0}ms`);
    } catch (err) {
        const stderr = String((err && err.stderr) || '') || String((err && err.message) || err);
        manifest.push({ id, ok: false, error: stderr.slice(-2000), wallMs: Date.now() - t0 });
        console.log(`REF  ${id} FAIL ${stderr.split('\n').filter(Boolean).slice(-2).join(' | ')}`);
    }
}

writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify({
    source: 'original harness (tools/golden/golden-make.js) — code gốc, không phải engine port',
    runner, uri, family, installer, fonts: process.env.VLS_FONTS_DIR || path.join(installer, 'fonts'),
    capturedAt: new Date().toISOString(), rows: manifest,
}, null, 2), 'utf8');

const bad = manifest.filter(r => !r.ok).length;
console.log(`\nREF xong: ${manifest.length - bad}/${manifest.length} ok → ${path.relative(repo, outDir)}`);
process.exit(bad === 0 ? 0 : 1);
