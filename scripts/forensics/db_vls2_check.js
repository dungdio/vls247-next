// READ-ONLY: vls2 integrity vs vls (Next state)
const { MongoClient, ObjectId } = require('C:/Users/THHTP/vls247-next/node_modules/mongodb');
(async () => {
  const c = new MongoClient('mongodb://127.0.0.1:7102', { directConnection: true });
  await c.connect();
  const d2 = c.db('vls2'), d1 = c.db('vls');
  const H = d2.collection('households');
  const hh = await H.find({}, { projection: { _id: 1, legacyId: 1, tenantId: 1, name: 1 } }).toArray();
  console.log('households:', hh.length, 'with legacyId:', hh.filter(x => x.legacyId).length,
    'distinct tenants:', new Set(hh.map(x => String(x.tenantId))).size);
  const legacyIds = hh.map(x => String(x.legacyId));
  // khachhangs trong vls2
  const kh2 = await d2.collection('khachhangs').find({}, { projection: { _id: 1 } }).toArray();
  const kh2set = new Set(kh2.map(x => String(x._id)));
  console.log('vls2.khachhangs:', kh2.length, 'households.legacyId in vls2.khachhangs:', legacyIds.filter(x => kh2set.has(x)).length);
  const kh1 = await d1.collection('khachhangs').find({}, { projection: { _id: 1 } }).toArray();
  const kh1set = new Set(kh1.map(x => String(x._id)));
  console.log('households.legacyId in vls.khachhangs:', legacyIds.filter(x => kh1set.has(x)).length);
  // persons orphan in vls2
  const P = d2.collection('persons');
  const pOrphan = await P.countDocuments({ hoGiaDinh: { $nin: hh.map(x => x._id) } });
  console.log('vls2.persons total:', await P.countDocuments(), 'hoGiaDinh not in vls2.households:', pOrphan);
  // same 'hoGiaDinh' refs as vls.tinchus?
  const t1 = await d1.collection('tinchus').countDocuments();
  console.log('vls.tinchus:', t1);
  // households sample mapping
  const s = hh.slice(0, 3).map(x => `${x.name} legacy=${x.legacyId}`);
  console.log('sample:', s.join(' | '));
  await c.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
