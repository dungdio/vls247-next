// Lead probe 3: GioiTinh dict raw docs + Phúc Thọ template anatomy.
import mongodbPkg from 'mongodb';
const mongodb = mongodbPkg.default ?? mongodbPkg;

const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:7102';

async function main() {
  const client = await mongodb.MongoClient.connect(uri, { useUnifiedTopology: true });
  const vls2 = client.db('vls2');

  console.log('--- GioiTinh raw docs');
  const dict = await vls2.collection('BaseDict').find({ __t: 'GioiTinh' }).toArray();
  for (const d of dict) console.log(JSON.stringify(d));

  console.log('--- other dict kinds counts');
  const kinds = await vls2.collection('BaseDict').aggregate([
    { $group: { _id: '$__t', n: { $sum: 1 } } }, { $sort: { n: -1 } },
  ]).toArray();
  console.log(kinds.map(k => k._id + ':' + k.n).join(' '));

  for (const id of [15, 262, 504]) {
    const doc = await vls2.collection('longsos').findOne({ _id: id });
    if (!doc) { console.log('--- id', id, 'MISSING'); continue; }
    const tpl = doc.template || {};
    const papers = Object.keys(tpl);
    const a3s = tpl.A3s || tpl.A3 || {};
    const cells = a3s.cells || [];
    const cellTypes = {};
    for (const c of cells) cellTypes[c.cellType] = (cellTypes[c.cellType] || 0) + 1;
    console.log('--- id', id, JSON.stringify(doc.name), 'lang', doc.lang, 'kind', doc.kind, 'shortUID', doc.shortUID);
    console.log('   papers:', papers.join(','));
    console.log('   A3s cells:', cells.length, 'cellTypes:', JSON.stringify(cellTypes));
    console.log('   placeholders:', (doc.placeholders || []).length, JSON.stringify((doc.placeholders || []).map(p => p.name || p)));
    console.log('   cacBoSo:', JSON.stringify(doc.cacBoSo || []), 'ngachCoDinh:', JSON.stringify(doc.ngachCoDinh || []).slice(0, 300));
    console.log('   seal keys:', JSON.stringify(Object.keys(doc.template?.A3s?.seal || {})));
    console.log('   paper props:', JSON.stringify(Object.keys(a3s).filter(k => k !== 'cells')));
    console.log('   A3s padding:', JSON.stringify(a3s.padding || a3s.paddingTop || {}));
  }

  await client.close();
}

main().catch(e => { console.error('FAIL', e.message); process.exit(1); });
