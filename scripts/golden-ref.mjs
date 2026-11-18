#!/usr/bin/env node
/**
 * Sinh lại baseline golden từ CHÍNH app gốc (nguồn sự thật).
 * Chạy trên máy có bản cài cũ + DB mẫu đang chạy.
 *
 *   LEGACY_APP=C:\Users\THHTP\vls247  VLS_MONGO_URI=mongodb://127.0.0.1:7102/vls  node scripts/golden-ref.mjs
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const legacy = process.env.LEGACY_APP || 'C:\\Users\\THHTP\\vls247';
const uri = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls';
const cases = (process.env.GOLDEN_CASES || '1,248,732,100,10')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
const familyId = process.env.GOLDEN_FAMILY || '5e77f928cbd52004309293d1';

const runner = path.join(legacy, 'tools', 'golden', 'golden-make.js');
const outDir = path.join(legacy, 'tools', 'golden', 'out');
const rows = [];

for (const id of cases) {
    const file = path.join(outDir, `ls${id}.json`);
    execFileSync(process.execPath, [runner, id, familyId, file], {
        env: { ...process.env, MONGODB_URI: uri, VLS_SKIP_ES: 'true' },
        stdio: 'inherit',
    });
    const { report } = JSON.parse(readFileSync(file, 'utf8'));
    rows.push({
        longSoId: String(report.longSoId),
        familyId: report.familyId,
        lsname: report.lsname,
        lslang: report.lslang,
        kind: report.kind,
        pages: report.pages,
        htmlLength: report.htmlLength,
        outSha256: report.outSha256,
    });
}

const target = new URL('../tests/golden/expected.json', import.meta.url);
writeFileSync(target, `${JSON.stringify(rows, null, 2)}\n`, 'utf8');
console.log(`wrote ${rows.length} baselines -> ${target.pathname}`);
