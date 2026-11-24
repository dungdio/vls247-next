#!/usr/bin/env node
/** So dữ liệu phụ trợ engine đọc (đúng tên field gốc ↔ bản migrate). Chỉ đọc. */
import { createHash } from 'node:crypto';

const mongodb = (await import('mongodb')).default ?? (await import('mongodb'));
const { MongoClient } = mongodb;

const TEMPLATE = Number(process.argv[2] || 252);
const FAMILY = process.argv[3] || '5e77f928cbd52004309293d1';
const cli = new MongoClient('mongodb://127.0.0.1:7102', { useUnifiedTopology: true });
await cli.connect();
const A = cli.db('vls');
const B = cli.db('vls2');
const free = mongodb.ObjectId.createFromHexString;

const h = (v) => createHash('sha256').update(JSON.stringify(v ?? null)).digest('hex').slice(0, 12);
function firstDiff(a, b, p = '') {
    if (h(a) === h(b)) return null;
    if (typeof a !== typeof b) return `${p}: kiểu ${typeof a} vs ${typeof b}`;
    if (a && b && typeof a === 'object') {
        for (const k of Object.keys(a)) {
            if (!(k in b)) return `${p}.${k}: chỉ có bên ref`;
            const d = firstDiff(a[k], b[k], `${p}.${k}`);
            if (d) return d;
        }
        for (const k of Object.keys(b)) if (!(k in a)) return `${p}.${k}: chỉ có bên cand`;
        return `${p}: object khác`;
    }
    return `${p}: ${JSON.stringify(a).slice(0, 90)} ≠ ${JSON.stringify(b).slice(0, 90)}`;
}

const fam = free(FAMILY);
const cases = [
    ['liemluatsos', { $or: [{ longso: TEMPLATE }, { longso: String(TEMPLATE) }] }, 'liemluatsos', { longSoId: TEMPLATE }],
    ['settingssos', {}, 'settingssos', {}],
    ['khachhangs', { _id: fam }, 'households', { $or: [{ _id: fam }, { legacyId: FAMILY }] }],
    ['khachhangs', { _id: fam }, 'khachhangs', { _id: fam }],
    ['tinchus', { hoGiaDinh: fam }, 'tinchus', { hoGiaDinh: fam }],
    ['tinchus', { hoGiaDinh: fam }, 'persons', { hoGiaDinh: fam }],
    ['diachicungs', { $or: [{ hoGiaDinh: fam }, { khachHang: fam }] }, 'diachicungs', { $or: [{ hoGiaDinh: fam }, { khachHang: fam }] }],
    ['diachicungs', {}, 'diachicungs', {}],
    ['thongtincungs', {}, 'thongtincungs', {}],
];

for (const [ca, fa, cb, fb] of cases) {
    const da = await A.collection(ca).find(fa).sort({ _id: 1 }).limit(30).toArray();
    const db = await B.collection(cb).find(fb).sort({ _id: 1 }).limit(30).toArray();
    const label = `${ca}(${JSON.stringify(fa).slice(0, 40)}) ↔ ${cb}`;
    const same = h(da) === h(db);
    console.log(`${label.padEnd(64)} ref=${String(da.length).padStart(2)} cand=${String(db.length).padStart(2)} ${same ? 'giống' : 'KHÁC'}`);
    if (!same) {
        for (let i = 0; i < Math.min(da.length, db.length); i += 1) {
            const d = firstDiff(da[i], db[i], `${ca}[${i}]`);
            if (d) { console.log(`   ${d}`); break; }
        }
        if (da.length !== db.length) console.log('   (số lượng doc khác nhau)');
    }
}

await cli.close();
