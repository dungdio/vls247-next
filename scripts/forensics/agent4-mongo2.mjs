// Agent 4: thống kê bosos + seal + templateSets (chỉ đọc)
import mongodb from 'mongodb';
const { MongoClient } = mongodb;
const client = new MongoClient('mongodb://127.0.0.1:7102', { serverSelectionTimeoutMS: 5000 });
await client.connect();
for (const dbName of ['vls', 'vls2']) {
  const db = client.db(dbName);
  console.log(`\n##### DB ${dbName}`);
  const bosos = await db.collection('bosos').countDocuments();
  console.log('bosos count:', bosos);
  const b1 = await db.collection('bosos').findOne({});
  if (b1) {
    console.log('boso keys:', Object.keys(b1).join(', '));
    const s = JSON.stringify(b1);
    console.log('boso sample (500):', s.slice(0, 500));
  }
  for (const c of ['templates', 'templateSets', 'templateRules', 'settingssos']) {
    const cnt = await db.collection(c).countDocuments().catch(() => -1);
    if (cnt < 0) continue;
    const d = await db.collection(c).findOne({}).catch(() => null);
    console.log(`${c}: count=${cnt} keys=${d ? Object.keys(d).join(',') : '-'}`);
    if (c === 'templates' && d) console.log('  sample:', JSON.stringify(d).slice(0, 700));
    if (c === 'templateSets' && d) console.log('  sample:', JSON.stringify(d).slice(0, 700));
  }
  // seal: phân bố seal trong longsos
  const agg = await db.collection('longsos').aggregate([
    { $project: { A3: '$template.A3.seal', A2: '$template.A2.seal' } },
    { $limit: 3 },
  ]).toArray();
  console.log('seal samples:', JSON.stringify(agg));
}
await client.close();
