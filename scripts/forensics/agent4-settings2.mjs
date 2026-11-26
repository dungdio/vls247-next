import mongodb from 'mongodb';
const { MongoClient } = mongodb;
const c = new MongoClient('mongodb://127.0.0.1:7102', { serverSelectionTimeoutMS: 5000 });
await c.connect();
const d = await c.db('vls').collection('settingssos').findOne({});
console.log('keys:', Object.keys(d).join(','));
console.log('cauHinhIn:', JSON.stringify(d.cauHinhIn));
await c.close();
