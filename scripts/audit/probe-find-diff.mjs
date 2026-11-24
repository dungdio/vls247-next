#!/usr/bin/env node
/** Tìm doc khác nhau giữa vls ↔ vls2 cho 1 collection (theo _id + hash nội dung). Chỉ đọc. */
import { createHash } from 'node:crypto';

const mongodb = (await import('mongodb')).default ?? (await import('mongodb'));
const { MongoClient } = mongodb;

const coll = process.argv[2];
const show = Number(process.argv[3] || 5);
if (!coll) throw new Error('cần tên collection');

const cli = new MongoClient('mongodb://127.0.0.1:7102', { useUnifiedTopology: true });
await cli.connect();
const hashDoc = (d) => createHash('sha256').update(JSON.stringify(d)).digest('hex');

const idx = async (dbName) => {
    const map = new Map();
    const cur = cli.db(dbName).collection(coll).find({}, { projection: {} });
    for await (const d of cur) map.set(String(d._id), hashDoc(d));
    return map;
};

const A = await idx('vls');
const B = await idx('vls2');
const onlyA = [...A.keys()].filter((k) => !B.has(k));
const onlyB = [...B.keys()].filter((k) => !A.has(k));
const diff = [...A.keys()].filter((k) => B.has(k) && A.get(k) !== B.get(k));
console.log(`${coll}: vls=${A.size} vls2=${B.size} | chỉ vls=${onlyA.length} chỉ vls2=${onlyB.length} nội dung khác=${diff.length}`);
if (onlyA.length) console.log('  chỉ vls:', onlyA.slice(0, show).join(', '));
if (onlyB.length) console.log('  chỉ vls2:', onlyB.slice(0, show).join(', '));
for (const k of diff.slice(0, show)) {
    const a = await cli.db('vls').collection(coll).findOne({ _id: a_id(k) });
    const b = await cli.db('vls2').collection(coll).findOne({ _id: a_id(k) });
    const sa = JSON.stringify(a);
    const sb = JSON.stringify(b);
    let i = 0;
    while (i < sa.length && sa[i] === sb[i]) i += 1;
    console.log(`  khác _id=${k}: …${sa.slice(Math.max(0, i - 40), i + 60)}… ↔ …${sb.slice(Math.max(0, i - 40), i + 60)}…`);
}
await cli.close();

function a_id(k) {
    return /^[0-9a-f]{24}$/.test(k) ? mongodb.ObjectId.createFromHexString(k) : k;
}
