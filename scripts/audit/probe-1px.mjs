#!/usr/bin/env node
/** Điều tra 65 FAIL L1/L2: phân nhóm khác biệt + so dữ liệu hai DB. Chỉ đọc. */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const repo = path.resolve(import.meta.dirname, '..', '..');
const failDir = path.join(repo, 'docs/audit/fails');
const files = readdirSync(failDir).filter(f => f.endsWith('.json'));

const sig = new Map();
const samples = [];
for (const f of files) {
    const j = JSON.parse(readFileSync(path.join(failDir, f), 'utf8'));
    const d = j.diffs && j.diffs[0];
    if (!d) { sig.set('no-diff', (sig.get('no-diff') || 0) + 1); continue; }
    const key = `text=${d.textDiff.total} tag=${d.tagDiff.total}`;
    sig.set(key, (sig.get(key) || 0) + 1);
    if (samples.length < 12) {
        const changes = [];
        for (let i = 0; i < d.tagDiff.diffs.length; i += 1) {
            const t = d.tagDiff.diffs[i];
            const refStyle = /style="([^"]*)"/.exec(t.ref || '');
            const candStyle = /style="([^"]*)"/.exec(t.cand || '');
            if (refStyle && candStyle) {
                const rs = refStyle[1].split(';').filter(Boolean);
                const cs = candStyle[1].split(';').filter(Boolean);
                const diffs = [];
                for (let k = 0; k < Math.max(rs.length, cs.length); k += 1) if (rs[k] !== cs[k]) diffs.push(`${rs[k]} → ${cs[k]}`);
                if (diffs.length) changes.push(diffs.join(' ; '));
            } else changes.push(`${(t.ref || '').slice(0, 80)} → ${(t.cand || '').slice(0, 80)}`);
        }
        samples.push({ id: j.id, name: j.meta && j.meta.name, text: d.textDiff.total, tag: d.tagDiff.total, changes: changes.slice(0, 4) });
    }
}
console.log('Số file FAIL:', files.length);
console.log('\nNhóm theo chữ ký khác biệt:');
for (const [k, v] of [...sig.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${v.toString().padStart(3)} × ${k}`);
console.log('\nMẫu chi tiết (style thay đổi):');
for (const s of samples) {
    console.log(`\n#${s.id} ${s.name || ''} — text=${s.text} tag=${s.tag}`);
    for (const c of s.changes) console.log(`   ${c}`);
}

// --- so dữ liệu hai DB cho 1 mẫu bị lệch
const mongodb = (await import('mongodb')).default ?? (await import('mongodb'));
const { MongoClient } = mongodb;

const vls = new MongoClient('mongodb://127.0.0.1:7102/vls', { useUnifiedTopology: true });
const vls2 = new MongoClient('mongodb://127.0.0.1:7102/vls2', { useUnifiedTopology: true });
await vls.connect();
await vls2.connect();

const idOf = (j) => j.id;
const first = JSON.parse(readFileSync(path.join(failDir, files[0]), 'utf8'));
const id = idOf(first);
const a = await vls.db().collection('longsos').findOne({ _id: id });
const b = await vls2.db().collection('templates').findOne({ _id: id });
console.log(`\n=== So DB cho #${id} ===`);
console.log('có trong vls:', !!a, '| có trong vls2:', !!b);
if (a && b) {
    const sa = JSON.stringify(a.template && a.template.A3s && a.template.A3s.cells ? a.template.A3s.cells.slice(0, 3) : null);
    const sb = JSON.stringify(b.template && b.template.A3s && b.template.A3s.cells ? b.template.A3s.cells.slice(0, 3) : null);
    console.log('A3s.cells[0..2] giống nhau:', sa === sb);
    if (sa !== sb) console.log(' vls :', sa.slice(0, 400), '\n vls2:', sb.slice(0, 400));
    for (const k of ['ngachCoDinh', 'cacBoSo', 'placeholders', 'seal']) {
        const ja = JSON.stringify(a[k]);
        const jb = JSON.stringify(b[k]);
        console.log(`  ${k}: ${ja === jb ? 'giống' : 'KHÁC'} (${ja ? ja.length : 0} vs ${jb ? jb.length : 0} ký tự)`);
    }
    const keysA = Object.keys(a).sort();
    const keysB = Object.keys(b).sort();
    console.log('  field chỉ có ở vls :', keysA.filter(k => !keysB.includes(k)).join(', ') || '(không)');
    console.log('  field chỉ có ở vls2:', keysB.filter(k => !keysA.includes(k)).join(', ') || '(không)');
}

for (const [label, cli] of [['vls', vls], ['vls2', vls2]]) {
    const cols = await cli.db().listCollections().toArray();
    const out = [];
    for (const c of cols) out.push(`${c.name}(${await cli.db().collection(c.name).countDocuments()})`);
    console.log(`\n${label} collections: ${out.join(' ')}`);
}

await vls.close();
await vls2.close();
