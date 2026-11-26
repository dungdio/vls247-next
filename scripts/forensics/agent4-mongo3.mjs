// Agent 4: thống kê kind/lang + kiểm key nền trong template doc (chỉ đọc)
import mongodb from 'mongodb';
const { MongoClient } = mongodb;
const c = new MongoClient('mongodb://127.0.0.1:7102', { serverSelectionTimeoutMS: 5000 });
await c.connect();
for (const dbName of ['vls', 'vls2']) {
  const db = c.db(dbName);
  const col = db.collection('longsos');
  const kind = await col.aggregate([{ $group: { _id: '$kind', n: { $sum: 1 } } }]).toArray();
  const lang = await col.aggregate([{ $group: { _id: '$lang', n: { $sum: 1 } } }]).toArray();
  console.log(`## ${dbName}`, 'kind=', JSON.stringify(kind), 'lang=', JSON.stringify(lang));
  const one = await col.findOne({ kind: 'modern' });
  console.log('modern sample keys:', one ? Object.keys(one).join(',') : 'none');
  const tplKeys = new Set();
  for (const d of await col.find({}, { projection: { template: 1 } }).toArray()) {
    for (const t of Object.values(d.template || {})) for (const k of Object.keys(t)) tplKeys.add(k);
  }
  console.log('template keys (all docs):', [...tplKeys].join(','));
  const bgc = await col.countDocuments({ 'template.A3.cells.style.bgColor': { $exists: true } });
  console.log('cells có style.bgColor:', bgc);
}
await c.close();
