// Read-only: prove the <n>.zip <-> DB _id n mapping independently (name/shortUID/createdAt/kind/lang).
import mongodb from 'mongodb';
import fs from 'fs';
import { readZipJson } from './zipread.mjs';

const DIR = 'C:/Users/THHTP/Downloads/vlso247/x/VLSo247/longsogoc';
const { MongoClient } = mongodb;
const client = await MongoClient.connect('mongodb://127.0.0.1:7102/?directConnection=true', { useNewUrlParser: true });
const col = client.db('vls').collection('longsos');
const index = await col.find({}, { projection: { _id: 1, name: 1, shortUID: 1, kind: 1, lang: 1, createdAt: 1 } }).toArray();
const byId = new Map(index.map((d) => [d._id, d]));
const byName = new Map();
for (const d of index) {
  if (!byName.has(d.name)) byName.set(d.name, []);
  byName.get(d.name).push(d._id);
}

const ids = fs.readdirSync(DIR).filter((f) => /\.zip$/i.test(f)).map((f) => Number(f.replace(/\.zip$/i, ''))).sort((a, b) => a - b);
const r = { total: ids.length, matched: 0, nameEq: 0, uidEq: 0, kindEq: 0, langEq: 0, createdEq: 0, nameEqButDifferentId: [], mismatched: [] };
for (const id of ids) {
  const z = JSON.parse(readZipJson(`${DIR}/${id}.zip`).text);
  const d = byId.get(id);
  if (!d) { r.mismatched.push({ id, reason: 'no db doc', zipName: z.name, byNameIds: byName.get(z.name) || [] }); continue; }
  r.matched++;
  if (z.name === d.name) r.nameEq++; else r.mismatched.push({ id, reason: 'name differs', zipName: z.name, dbName: d.name });
  if (z.shortUID === d.shortUID) r.uidEq++; else r.mismatched.push({ id, reason: 'shortUID differs', zip: z.shortUID, db: d.shortUID });
  if (z.kind === d.kind) r.kindEq++;
  if (z.lang === d.lang) r.langEq++;
  if (String(z.createdAt) === String(d.createdAt)) r.createdEq++;
}
await client.close();
fs.writeFileSync('docs/audit/mapping-check.json', JSON.stringify(r, null, 1) + '\n', 'utf8');
console.log(JSON.stringify({ total: r.total, matched: r.matched, nameEq: r.nameEq, uidEq: r.uidEq, kindEq: r.kindEq, langEq: r.langEq, createdEq: r.createdEq, problems: r.mismatched.length }, null, 1));
