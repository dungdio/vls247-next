// Chứng minh nguyên nhân 500 của print job: snapshot chứa khoá bắt đầu bằng '$' (codec encode)
// KHÔNG chèn được vào MongoDB 3.4 (driver 3.x chặn field name bắt đầu bằng '$').
import mongodb from 'mongodb';

const { MongoClient } = mongodb;

const uri = process.env.VLS_TEST_URI || 'mongodb://127.0.0.1:7102/vls2';
const c = await MongoClient.connect(uri, { useNewUrlParser: true });
const col = c.db().collection('probeDollar');

for (const [label, doc] of [
    ['plain', { a: 1 }],
    ['nested $date', { a: { nested: { $date: '2026-11-23T00:00:00.000Z' } } }],
    ['top-level $special', { a: { $special: 'undefined' } }],
]) {
    try {
        await col.insertOne({ ...doc });
        console.log(label, '=> OK');
    } catch (e) {
        console.log(label, '=> FAIL:', e.name, '|', e.message);
    }
}

await col.drop().catch(() => { });
await c.close();
