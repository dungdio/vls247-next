import mongodb from 'mongodb';
const { MongoClient } = mongodb;
const c = await MongoClient.connect('mongodb://127.0.0.1:7102', { useUnifiedTopology: true });
const db = c.db('vls2');
for (const name of ['households', 'thongtincungs', 'chinhtiens', 'giatiens']) {
    const doc = await db.collection(name).findOne({});
    console.log('=== ' + name + ' ===');
    console.log(JSON.stringify(doc, null, 1).slice(0, 2600));
    console.log('count=' + (await db.collection(name).countDocuments({})));
}
await c.close();
