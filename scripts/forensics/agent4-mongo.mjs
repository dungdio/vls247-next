// Agent 4: quét DB vls.longsos (chỉ đọc) — cấu trúc template + bgColor
import mongodb from 'mongodb';
const { MongoClient } = mongodb;

const uri = 'mongodb://127.0.0.1:7102';
const dbName = process.argv[2] || 'vls';
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
await client.connect();
const db = client.db(dbName);
const cols = await db.listCollections().toArray();
console.log('DB', dbName, 'collections:', cols.map((c) => c.name).join(', '));

const coll = db.collection('longsos');
console.log('longsos count:', await coll.countDocuments());
const doc = await coll.findOne({}, { projection: { 'template.A3.cells': 0 } });
console.log('doc keys:', doc ? Object.keys(doc).join(', ') : 'NONE');
if (doc) {
  console.log('template keys:', Object.keys(doc.template || {}).join(', '));
  for (const [k, v] of Object.entries(doc.template || {})) {
    console.log(`  template.${k} keys:`, Object.keys(v || {}).join(', '));
  }
  const a3 = doc.template?.A3;
  if (a3 && a3.cells) {
    const c = JSON.stringify(a3.cells).slice(0, 1200);
    console.log('A3.cells sample:', c);
  }
}
// thống kê key style trong mọi cell của mọi doc
const styleKeys = new Map();
const tplKeys = new Map();
const bgVals = new Map();
let docs = 0;
const cur = coll.find({}, { projection: { template: 1 } });
for await (const d of cur) {
  docs++;
  for (const [tk, tv] of Object.entries(d.template || {})) {
    tplKeys.set(tk, (tplKeys.get(tk) || 0) + 1);
    for (const k of Object.keys(tv || {})) tplKeys.set(`${tk}.${k}`, (tplKeys.get(`${tk}.${k}`) || 0) + 1);
    const arr = tv?.cells || tv?.cell || [];
    for (const c of arr) {
      for (const [k, v] of Object.entries(c?.style || {})) {
        styleKeys.set(k, (styleKeys.get(k) || 0) + 1);
        if (/bg/i.test(k) && v) bgVals.set(`${k}=${JSON.stringify(v)}`, (bgVals.get(`${k}=${JSON.stringify(v)}`) || 0) + 1);
      }
    }
  }
}
console.log('docs scanned:', docs);
console.log('template field freq:', [...tplKeys.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(' | '));
console.log('style keys freq:', [...styleKeys.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(' | '));
console.log('bg-like values:', [...bgVals.entries()].join(' | ') || 'NONE');
await client.close();
