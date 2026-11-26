// Lead probe: (1) find Phúc Thọ templates, (2) verify red-team claim about gender loss.
import mongodbPkg from 'mongodb';
const mongodb = mongodbPkg.default ?? mongodbPkg;

const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:7102';

async function main() {
  const client = await mongodb.MongoClient.connect(uri, { useUnifiedTopology: true });
  const vls2 = client.db('vls2');
  const vls = client.db('vls');

  // 1. Phúc Thọ templates
  const rx = /ph[uú]c\s*th[oọ]/i;
  const all = await vls2.collection('longsos')
    .find({}, { projection: { name: 1, shortUID: 1, lang: 1, kind: 1 } })
    .toArray();
  const hits = all.filter(d => rx.test(d.name || ''));
  console.log('PHUC-THO matches:', hits.length);
  for (const d of hits) console.log(' ', d._id, JSON.stringify(d.name), d.lang, d.kind);

  // also check templates metadata + bosos membership
  const meta = await vls2.collection('templates')
    .find({ name: rx }, { projection: { name: 1, lang: 1, kind: 1 } }).toArray();
  console.log('templates meta matches:', meta.length);
  for (const d of meta) console.log(' ', d._id, JSON.stringify(d.name), d.lang, d.kind);

  const sets = await vls2.collection('templateSets')
    .find({}, { projection: { name: 1, members: 1, items: 1 } }).toArray();
  for (const s of sets) {
    const json = JSON.stringify(s);
    if (rx.test(json)) console.log('set hit:', s._id, JSON.stringify(s.name).slice(0, 120));
  }

  // 2. gender shape check
  const g2 = await vls2.collection('tinchus').find({}, { projection: { gender: 1, gioiTinh: 1 } }).toArray();
  const shape = {};
  for (const d of g2) {
    const v = d.gender;
    const k = v === undefined ? 'undefined' : v === null ? 'null'
      : typeof v === 'string' ? (v === '' ? 'empty-string' : 'string')
      : typeof v === 'object' ? (Object.keys(v).length === 0 ? 'empty-object' : 'object') : typeof v;
    shape[k] = (shape[k] || 0) + 1;
  }
  console.log('vls2.tinchus gender shapes:', JSON.stringify(shape));

  const gv = await vls.collection('tinchus').find({}, { projection: { gender: 1 } }).toArray();
  const shapeV = {};
  for (const d of gv) {
    const v = d.gender;
    const k = v === undefined ? 'undefined' : v === null ? 'null'
      : typeof v === 'string' ? (v === '' ? 'empty-string' : 'string')
      : typeof v === 'object' ? (Object.keys(v).length === 0 ? 'empty-object' : 'object') : typeof v;
    shapeV[k] = (shapeV[k] || 0) + 1;
  }
  console.log('vls.tinchus gender shapes:', JSON.stringify(shapeV));

  // 3. orphan persons in vls2
  const hhIds = new Set((await vls2.collection('households').find({}, { projection: { legacyId: 1 } }).toArray())
    .map(d => String(d.legacyId)));
  const persons = await vls2.collection('tinchus').find({}, { projection: { hoGiaDinh: 1 } }).toArray();
  let orphan = 0, noHh = 0;
  for (const p of persons) {
    if (!p.hoGiaDinh) { noHh++; continue; }
    if (!hhIds.has(String(p.hoGiaDinh))) orphan++;
  }
  console.log('vls2.tinchus: total', persons.length, 'orphan(no household by legacyId)', orphan, 'no hoGiaDinh', noHh);

  await client.close();
}

main().catch(e => { console.error('FAIL', e.message); process.exit(1); });
