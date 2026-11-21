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
const familyId = process.env.GOLDEN_FAMILY || '5e77f928cbd52004309293d1';
// GOLDEN_SPEC="<longsoId>:<familyId>,..." ưu tiên hơn GOLDEN_CASES (cùng một family cho mọi case)
const specs = process.env.GOLDEN_SPEC
    ? process.env.GOLDEN_SPEC.split(',').map(s => s.trim()).filter(Boolean).map(s => {
        const [id, fam] = s.split(':');
        return { id: id.trim(), familyId: (fam || familyId).trim() };
    })
    : (process.env.GOLDEN_CASES || '1,248,732,100,10')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
        .map(id => ({ id, familyId }));

const runner = path.join(legacy, 'tools', 'golden', 'golden-make.js');
const outDir = path.join(legacy, 'tools', 'golden', 'out');
const target = new URL('../tests/golden/expected.json', import.meta.url);

// giữ lại baseline cũ của các case không chạy lần này (regen một phần không được làm mất case khác)
let previous = [];
try { previous = JSON.parse(readFileSync(target, 'utf8')); } catch { previous = []; }
const key = row => `${row.longSoId}:${row.familyId}`;
const rows = [...previous];

for (const { id, familyId: fam } of specs) {
    const file = path.join(outDir, `ls${id}.json`);
    execFileSync(process.execPath, [runner, id, fam, file], {
        env: { ...process.env, MONGODB_URI: uri, VLS_SKIP_ES: 'true' },
        stdio: 'inherit',
    });
    const { report } = JSON.parse(readFileSync(file, 'utf8'));
    const row = {
        longSoId: String(report.longSoId),
        familyId: report.familyId,
        lsname: report.lsname,
        lslang: report.lslang,
        kind: report.kind,
        pages: report.pages,
        htmlLength: report.htmlLength,
        outSha256: report.outSha256,
    };
    const at = rows.findIndex(r => key(r) === key(row));
    if (at >= 0) rows[at] = row; else rows.push(row);
}

writeFileSync(target, `${JSON.stringify(rows, null, 2)}\n`, 'utf8');
console.log(`wrote ${rows.length} baselines -> ${target.pathname}`);
