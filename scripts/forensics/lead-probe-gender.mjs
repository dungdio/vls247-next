// Lead probe 2: exact shape of gender + GioiTinh dict + where Next reads it.
import mongodbPkg from 'mongodb';
const mongodb = mongodbPkg.default ?? mongodbPkg;

const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:7102';

const desc = (v) => {
  if (v === undefined) return 'undefined';
  if (v === null) return 'null';
  const ctor = v?.constructor?.name || typeof v;
  let json;
  try { json = JSON.stringify(v); } catch { json = '<throws>'; }
  return ctor + ' json=' + json;
};

async function main() {
  const client = await mongodb.MongoClient.connect(uri, { useUnifiedTopology: true });
  const vls2 = client.db('vls2');
  const vls = client.db('vls');

  console.log('--- vls2.tinchus gender samples');
  const s2 = await vls2.collection('tinchus').find({}, { projection: { gender: 1, properName: 1 } }).limit(5).toArray();
  for (const d of s2) console.log(' ', d._id, desc(d.gender));

  console.log('--- vls.tinchus gender samples');
  const s1 = await vls.collection('tinchus').find({}, { projection: { gender: 1, properName: 1 } }).limit(5).toArray();
  for (const d of s1) console.log(' ', d._id, desc(d.gender));

  console.log('--- GioiTinh dict');
  const dict = await vls2.collection('BaseDict').find({ __t: 'GioiTinh' }, { projection: { name: 1, value: 1, key: 1, __t: 1 } }).toArray();
  console.log('  count', dict.length); for (const d of dict) console.log(' ', d._id, desc(d.name), desc(d.value));

  console.log('--- distinct gender values (raw, first 10 as strings)');
  const vals = await vls2.collection('tinchus').distinct('gender');
  console.log('  distinct count', vals.length);
  for (const v of vals.slice(0, 10)) console.log('  ', desc(v));

  console.log('--- households count by tenantId');
  const byTenant = await vls2.collection('households').aggregate([
    { $group: { _id: '$tenantId', n: { $sum: 1 } } }, { $sort: { n: -1 } },
  ]).toArray();
  console.log(' ', JSON.stringify(byTenant.slice(0, 8)));

  console.log('--- households legacyId sample');
  const hh = await vls2.collection('households').find({}, { projection: { legacyId: 1, name: 1, tenantId: 1 } }).limit(5).toArray();
  for (const d of hh) console.log(' ', d._id, String(d.legacyId), JSON.stringify(d.name), d.tenantId);

  console.log('--- tinchus.hoGiaDinh sample types');
  const tg = await vls2.collection('tinchus').find({}, { projection: { hoGiaDinh: 1 } }).limit(5).toArray();
  for (const d of tg) console.log(' ', desc(d.hoGiaDinh));

  await client.close();
}

main().catch(e => { console.error('FAIL', e.message); process.exit(1); });
