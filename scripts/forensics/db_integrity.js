// READ-ONLY referential integrity + discriminator census for DB vls
const { MongoClient, ObjectId } = require('C:/Users/THHTP/vls247-next/node_modules/mongodb');
const asOid = v => (v ? new ObjectId(String(v)) : null);
(async () => {
  const c = new MongoClient('mongodb://127.0.0.1:7102', { directConnection: true });
  await c.connect();
  const db = c.db('vls');
  const K = db.collection('khachhangs'), T = db.collection('tinchus'),
    CT = db.collection('chinhtiens'), GT = db.collection('giatiens'),
    TC = db.collection('thongtincungs'), DC = db.collection('diachicungs'),
    L = db.collection('longsos'), B = db.collection('bosos'), LL = db.collection('liemluatsos');
  const ids = async (col) => new Set((await col.find({}, { projection: { _id: 1 } }).toArray()).map(d => String(d._id)));

  // 1) tinchus.hoGiaDinh orphan
  const khIds = await ids(K);
  const orphanTin = await T.aggregate([
    { $group: { _id: '$hoGiaDinh', n: { $sum: 1 } } },
    { $match: { _id: { $nin: [...khIds].map(asOid) } } },
  ]).toArray();
  console.log('tinchus.hoGiaDinh orphan groups:', orphanTin.length,
    'docs:', orphanTin.reduce((a, x) => a + x.n, 0),
    'sample:', orphanTin.slice(0, 3).map(x => String(x._id)).join(','));

  // 2) khachhangs.giaQuyen refs missing tinchus
  const tcIds = await ids(T);
  let missingGQ = 0, totalGQ = 0;
  for await (const k of K.find({}, { projection: { giaQuyen: 1 } })) {
    for (const g of (k.giaQuyen || [])) { totalGQ++; if (!tcIds.has(String(g))) missingGQ++; }
  }
  console.log('khachhangs.giaQuyen total:', totalGQ, 'missing:', missingGQ);

  // 3) hoGiaDinh orphans for CT/GT/TC/DC
  for (const [name, col] of [['chinhtiens', CT], ['giatiens', GT], ['thongtincungs', TC], ['diachicungs', DC]]) {
    const n = await col.countDocuments({ hoGiaDinh: { $nin: [...khIds].map(asOid) } });
    console.log(`${name}.hoGiaDinh orphan docs:`, n);
  }

  // 4) bosos.cacLongSo -> longsos._id (number)
  const lsIds = new Set((await L.find({}, { projection: { _id: 1 } }).toArray()).map(d => Number(d._id)));
  let badLs = 0, totalLs = 0;
  for await (const b of B.find({}, { projection: { cacLongSo: 1 } })) {
    for (const x of (b.cacLongSo || [])) { totalLs++; if (!lsIds.has(Number(x))) badLs++; }
  }
  console.log('bosos.cacLongSo total:', totalLs, 'missing in longsos:', badLs);

  // 5) liemluatsos.longso -> longsos._id
  const llMissing = await LL.countDocuments({ longso: { $nin: [...lsIds] } });
  console.log('liemluatsos.longso missing:', llMissing, '/', await LL.countDocuments());

  // 6) BaseDict discriminator census
  const census = await db.collection('BaseDict').aggregate([{ $group: { _id: '$__t', n: { $sum: 1 } } }, { $sort: { n: -1 } }]).toArray();
  console.log('BaseDict __t:', census.map(x => `${x._id}=${x.n}`).join(', '));

  // 7) active flags / soft-delete census
  for (const [name, col] of [['khachhangs', K], ['tinchus', T], ['chinhtiens', CT], ['giatiens', GT], ['longsos', L]]) {
    console.log(`${name}: inactive=`, await col.countDocuments({ active: false }), 'total=', await col.countDocuments());
  }
  // 8) loaiThayCung ref
  const s = await db.collection('settingssos').findOne({});
  const ndc = await db.collection('BaseDict').countDocuments({ _id: s.loaiThayCung });
  console.log('settingssos.loaiThayCung exists in BaseDict:', ndc);
  await c.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
