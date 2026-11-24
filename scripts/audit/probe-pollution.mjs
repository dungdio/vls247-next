#!/usr/bin/env node
/** Tìm mẫu "làm bẩn" trạng thái engine: render từng mẫu gốc rồi render target, in sha target. */
import { createHash } from 'node:crypto';

const mongodb = (await import('mongodb')).default ?? (await import('mongodb'));
const { MongoClient } = mongodb;

const TARGET = Number(process.argv[2] || 252);
const FAMILY = process.argv[3] || '5e77f928cbd52004309293d1';
const uri = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls2';
process.env.MONGODB_URI = uri;
process.env.VLS_SKIP_ES = 'true';
process.env.VLS_LOGLEVEL = '0';

const engine = (await import('../../packages/engine/dist/engine.cjs')).default
    ?? (await import('../../packages/engine/dist/engine.cjs'));
const cli = new MongoClient(uri, { useUnifiedTopology: true });
await cli.connect();
const all = (await cli.db('vls2').collection('longsos').find({}, { projection: { _id: 1 } }).toArray())
    .map((d) => Number(d._id)).filter((n) => n !== TARGET).sort((a, b) => a - b);
await cli.close();

const access = await engine.createModelsAccess({ uri });
await engine.init({ access });
const sha = (w) => createHash('sha256').update(JSON.stringify(w)).digest('hex').slice(0, 12);
const target = async () => sha((await engine.render(String(TARGET), FAMILY)).worships);

const baseline = await target();
console.log(`baseline target=${TARGET} sha=${baseline}`);

let prev = baseline;
for (const w of all) {
    try { await engine.render(String(w), FAMILY); } catch { /* mẫu lỗi thì bỏ qua */ }
    const s = await target();
    if (s !== prev) {
        console.log(`ĐỔI sau khi render ${w}: ${prev} → ${s}`);
        prev = s;
    }
    if (prev === baseline && w % 50 === 0) console.log(`  … đã thử ${w}`);
}
console.log(`kết thúc: sha cuối=${prev} (baseline=${baseline})`);
process.exit(0);
