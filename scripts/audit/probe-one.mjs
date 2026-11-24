#!/usr/bin/env node
/** So 1 collection theo cùng một filter trên vls ↔ vls2, in firstDiff sâu. Chỉ đọc. */
import { createHash } from 'node:crypto';

const mongodb = (await import('mongodb')).default ?? (await import('mongodb'));
const { MongoClient } = mongodb;

const coll = process.argv[2] || 'liemluatsos';
const filter = JSON.parse(process.argv[3] || '{"longso":252}');
const limit = Number(process.argv[4] || 5);

const cli = new MongoClient('mongodb://127.0.0.1:7102', { useUnifiedTopology: true });
await cli.connect();
const h = (v) => createHash('sha256').update(JSON.stringify(v ?? null)).digest('hex').slice(0, 12);
function firstDiff(a, b, p = '') {
    if (h(a) === h(b)) return null;
    if (typeof a !== typeof b) return `${p}: kiểu ${typeof a} vs ${typeof b}`;
    if (a && b && typeof a === 'object') {
        for (const k of Object.keys(a)) {
            if (!(k in b)) return `${p}.${k}: chỉ ref có`;
            const d = firstDiff(a[k], b[k], `${p}.${k}`);
            if (d) return d;
        }
        for (const k of Object.keys(b)) if (!(k in a)) return `${p}.${k}: chỉ cand có`;
        return `${p}: object khác`;
    }
    return `${p}: ${JSON.stringify(a).slice(0, 120)} ≠ ${JSON.stringify(b).slice(0, 120)}`;
}

const A = await cli.db('vls').collection(coll).find(filter).sort({ _id: 1 }).limit(limit).toArray();
const B = await cli.db('vls2').collection(coll).find(filter).sort({ _id: 1 }).limit(limit).toArray();
console.log(`${coll} ${JSON.stringify(filter)}: vls=${A.length} vls2=${B.length}`);
for (let i = 0; i < Math.max(A.length, B.length); i += 1) {
    const a = A[i]; const b = B[i];
    if (!a || !b) { console.log(`  [${i}] thiếu một bên`); continue; }
    const d = firstDiff(a, b, `${coll}[${i}]`);
    console.log(`  [${i}] _id=${a._id} ${d ? `KHÁC → ${d}` : 'giống'}`);
}

await cli.close();
