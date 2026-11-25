import mongodb from 'mongodb';
const { MongoClient } = mongodb;
const c = await MongoClient.connect('mongodb://127.0.0.1:7102', { useUnifiedTopology: true });
const db = c.db('vls2');

const keys = async (name) => {
    const set = new Map();
    for await (const d of db.collection(name).find({})) {
        for (const k of Object.keys(d)) set.set(k, (set.get(k) || 0) + 1);
    }
    return Object.fromEntries([...set.entries()].sort());
};
for (const n of ['chinhtiens', 'giatiens']) {
    console.log('=== keys ' + n + ' ===');
    console.log(JSON.stringify(await keys(n)));
}
// một doc giatiens đầy đủ
console.log('=== giatiens sample ===');
console.log(JSON.stringify(await db.collection('giatiens').findOne({ 'anTang.0': { $exists: true } }), null, 1).slice(0, 1800));
console.log('=== chinhtiens sample ===');
console.log(JSON.stringify(await db.collection('chinhtiens').findOne({ yearOfDeath: { $gt: 0 } }), null, 1).slice(0, 1500));
// hộ có tienMaChung/kinhChung khác rỗng
const hh = await db.collection('khachhangs').findOne({ 'tienMaChung.0': { $exists: true } });
console.log('=== khachhangs tienMaChung ===');
console.log(JSON.stringify({ _id: hh && hh._id, tienMaChung: hh && hh.tienMaChung, kinhChung: hh && hh.kinhChung, hoCung: hh && hh.hoCung }, null, 1));
// BaseDict kinds có TenMa / KinhTriTung
console.log('=== BaseDict kinds ===');
console.log(JSON.stringify(await db.collection('BaseDict').aggregate([{ $group: { _id: '$__t', n: { $sum: 1 } } }, { $sort: { n: -1 } }]).toArray()));
await c.close();
