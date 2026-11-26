import mongodbPkg from 'mongodb';
const mongodb = mongodbPkg.default ?? mongodbPkg;

const c = await mongodb.MongoClient.connect('mongodb://127.0.0.1:7102', { useUnifiedTopology: true });
const db = c.db('vls2');
const hh = await db.collection('households').find({}, { projection: { legacyId: 1, name: 1 } }).toArray();
const map = new Map(hh.map(h => [String(h.legacyId), h]));
const agg = await db.collection('tinchus').aggregate([
  { $group: { _id: '$hoGiaDinh', n: { $sum: 1 }, g: { $sum: { $cond: [{ $ne: ['$gender', null] }, 1, 0] } } } }
]).toArray();
const hits = agg.filter(a => map.has(String(a._id)) && a.g > 0).sort((a, b) => b.g - a.g);
console.log('households', hh.length, 'groups', agg.length, 'join+hits', hits.length);
for (const a of hits.slice(0, 8)) {
  console.log(String(a._id), 'persons=' + a.n, 'withGender=' + a.g, 'name=' + map.get(String(a._id)).name);
}
await c.close();
