// Read-only: find documents representative of each super_long font-scaling branch.
import mongodb from 'mongodb';

const { MongoClient } = mongodb;
const client = await MongoClient.connect('mongodb://127.0.0.1:7102/?directConnection=true', { useNewUrlParser: true });
const col = client.db('vls').collection('longsos');
for (const fs of [26.95, 44, 25.025, 21.56, 23.1]) {
  const q = { 'template.A3s.cells': { $elemMatch: { 'qn.style.fontSize': fs } } };
  const docs = await col.find(q, { projection: { _id: 1, name: 1, lang: 1, kind: 1 } }).limit(3).toArray();
  console.log(fs, JSON.stringify(docs));
}
await client.close();
