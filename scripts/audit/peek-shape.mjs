// Peek: shape of zip JSON vs DB doc (read-only, prints structure only).
import mongodb from 'mongodb';
import fs from 'fs';
import path from 'path';
import { readZipJson } from './zipread.mjs';

const DIR = process.env.VLS_LONGSOGOC || 'C:/Users/THHTP/Downloads/vlso247/x/VLSo247/longsogoc';
const { MongoClient } = mongodb;
const c = await MongoClient.connect('mongodb://127.0.0.1:7102/?directConnection=true', { useNewUrlParser: true });
const doc = await c.db('vls').collection('longsos').findOne({ _id: 1 });
await c.close();

const z = readZipJson(path.join(DIR, '1.zip'));
const j = JSON.parse(z.text);

const keys = (o) => Object.keys(o).join(',');
console.log('zip entry:', z.entryName, 'entries:', z.entryCount, 'zipBytes:', z.bytes, 'jsonBytes:', z.text.length);
console.log('zip#1 top keys:', keys(j));
console.log('db#1  top keys:', keys(doc));
console.log('zip#1 template keys:', j.template ? keys(j.template) : '(no template)');
console.log('db#1  template keys:', keys(doc.template));
const zt = j.template || {};
const dt = doc.template || {};
for (const k of new Set([...Object.keys(zt), ...Object.keys(dt)])) {
  const a = JSON.stringify(zt[k]) ?? 'undefined';
  const b = JSON.stringify(dt[k]) ?? 'undefined';
  const same = a === b;
  const len = (s) => (s === undefined ? '-' : s.length);
  console.log(`  ${k.padEnd(18)} same=${same} zipLen=${len(a)} dbLen=${len(b)}`);
}
const zc = zt.cells || [];
const dc = dt.cells || [];
console.log('zip#1 cells:', zc.length, 'db#1 cells:', dc.length);
console.log('zip#1 cell0 keys:', keys(zc[0] || {}));
console.log('db#1  cell0 keys:', keys(dc[0] || {}));
console.log('zip#1 cell0 qn.word:', JSON.stringify(zc[0]?.qn?.word), 'db:', JSON.stringify(dc[0]?.qn?.word));
if (j.placeholders) console.log('zip placeholders sample:', JSON.stringify(j.placeholders).slice(0, 300));
console.log('db placeholders sample:', JSON.stringify(doc.placeholders).slice(0, 300));
console.log('zip _id:', JSON.stringify(j._id), 'db _id:', JSON.stringify(doc._id));
