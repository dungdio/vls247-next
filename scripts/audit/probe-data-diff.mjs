#!/usr/bin/env node
/** So sâu dữ liệu vls ↔ vls2 cho các mẫu FAIL: khác ở đâu, có khác không. Chỉ đọc. */
import { createHash } from 'node:crypto';
import path from 'node:path';

const mongodb = (await import('mongodb')).default ?? (await import('mongodb'));
const { MongoClient } = mongodb;

const IDS = process.argv.slice(2).map(Number).filter(Boolean);
const ids = IDS.length ? IDS : [158, 160, 188, 252, 263, 265, 284];
const FAMILY = '5e77f928cbd52004309293d1';
const uri = 'mongodb://127.0.0.1:7102';

const h = (v) => createHash('sha256').update(JSON.stringify(v ?? null)).digest('hex').slice(0, 16);

function firstDiff(a, b, p = '') {
    if (h(a) === h(b)) return null;
    if (typeof a !== typeof b) return `${p}: kiểu ${typeof a} vs ${typeof b}`;
    if (a && b && typeof a === 'object') {
        const ka = Object.keys(a);
        const kb = Object.keys(b);
        for (const k of ka) {
            if (!(k in b)) return `${p}.${k}: chỉ có bên ref`;
            const d = firstDiff(a[k], b[k], `${p}.${k}`);
            if (d) return d;
        }
        for (const k of kb) if (!(k in a)) return `${p}.${k}: chỉ có bên cand`;
        return `${p}: object khác nhưng không tìm thấy field lệch`;
    }
    return `${p}: ${JSON.stringify(a).slice(0, 120)} ≠ ${JSON.stringify(b).slice(0, 120)}`;
}

const cli = new MongoClient(uri, { useUnifiedTopology: true });
await cli.connect();
const dbVls = cli.db('vls');
const dbVls2 = cli.db('vls2');

for (const id of ids) {
    const a = await dbVls.collection('longsos').findOne({ _id: id });
    const b = await dbVls2.collection('longsos').findOne({ _id: id });
    console.log(`\n#${id} ${a ? a.name : '(thiếu bên ref)'}`);
    for (const k of ['template', 'placeholders', 'ngachCoDinh', 'cacBoSo', 'seal', 'lang', 'kind']) {
        const av = a ? a[k] : undefined;
        const bv = b ? b[k] : undefined;
        const same = h(av) === h(bv);
        console.log(`  ${k}: ${same ? 'giống' : 'KHÁC'}`);
        if (!same) console.log(`     ${firstDiff(av, bv, k)}`);
    }
}

// dữ liệu hộ + tín chủ + địa chỉ cung của hộ golden
const pairs = [
    ['khachhangs', 'households'],
    ['tinchus', 'persons'],
    ['diachicungs', 'addresses'],
];
for (const [refCol, candCol] of pairs) {
    const refDoc = await dbVls.collection(refCol).findOne({ _id: { $in: [FAMILY] } });
    const candDoc = await dbVls2.collection(candCol).findOne({ _id: { $in: [FAMILY] } });
    console.log(`\n${refCol} ↔ ${candCol} (hộ ${FAMILY}): ref=${!!refDoc} cand=${!!candDoc}`);
    if (refDoc && candDoc) {
        const d = firstDiff(refDoc, candDoc, refCol);
        console.log(d ? `  ${d}` : '  giống hệt');
    }
}
const personsRef = await dbVls.collection('tinchus').find({ hoGiaDinh: FAMILY }).project({ _id: 1, properName: 1, printable: 1, active: 1, vaiTro: 1 }).sort({ _id: 1 }).toArray();
const personsCand = await dbVls2.collection('persons').find({ hoGiaDinh: FAMILY }).project({ _id: 1, properName: 1, printable: 1, active: 1, vaiTro: 1 }).sort({ _id: 1 }).toArray();
console.log(`tín chủ của hộ: ref=${personsRef.length} cand=${personsCand.length} · ${h(personsRef) === h(personsCand) ? 'nội dung giống' : 'NỘI DUNG KHÁC'}`);

await cli.close();
