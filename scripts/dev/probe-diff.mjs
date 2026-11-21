/*
 * So sánh sâu giá trị gốc và giá trị sau khi đi qua codec (encode→decode),
 * in ra các đường dẫn khác nhau đầu tiên để biết codec làm mất/đổi gì.
 *
 * Chạy: node scripts/dev/probe-diff.mjs [longsoId] [familyId]
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const engine = require('../../packages/engine/dist/engine.cjs');

const [longsoId = '1', familyId = '5e77f928cbd52004309293d1'] = process.argv.slice(2);
const access = await engine.createModelsAccess({ uri: process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls' });
await engine.init({ access });

const diffs = [];
const walk = (a, b, path) => {
    if (diffs.length >= 12) return;
    if (a === b) return;
    const ta = Object.prototype.toString.call(a);
    const tb = Object.prototype.toString.call(b);
    if (ta !== tb) { diffs.push(`${path}: type ${ta} -> ${tb}`); return; }
    if (a && typeof a === 'object') {
        const ka = Object.keys(a);
        const kb = Object.keys(b);
        for (const k of ka) {
            if (!(k in b)) diffs.push(`${path}.${k}: key mất sau codec`);
            else walk(a[k], b[k], `${path}.${k}`);
        }
        for (const k of kb) if (!(k in a)) diffs.push(`${path}.${k}: key mới sau codec`);
        return;
    }
    diffs.push(`${path}: ${JSON.stringify(a)} -> ${JSON.stringify(b)}`);
};

const roundTrip = v => engine.decode(engine.encode(v));

const targets = [
    ['longso', () => engine.modelsLoaders.longso(Number(longsoId))],
    ['settings', () => engine.modelsLoaders.settings()],
    ['customer', () => engine.modelsLoaders.customer(familyId)],
    ['thayCung', () => engine.modelsLoaders.thayCung()],
];

for (const [name, fn] of targets) {
    let value;
    try { value = await fn(); } catch (err) { console.log(`${name}: LỖI ${err.message}`); continue; }
    diffs.length = 0;
    walk(value, roundTrip(value), name);
    if (!diffs.length) console.log(`${name}: round-trip OK`);
    else { console.log(`${name}: ${diffs.length}+ khác biệt`); for (const d of diffs) console.log('   ', d); }
}

await access.close();
