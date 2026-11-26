// READ-ONLY forensic probe. Never writes to DB.
const { MongoClient } = require('C:/Users/THHTP/vls247-next/node_modules/mongodb');

function typ(v) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (v instanceof Date) return 'date';
  return typeof v;
}

(async () => {
  const client = new MongoClient('mongodb://127.0.0.1:7102', { directConnection: true });
  await client.connect();
  for (const dbName of ['vls', 'vls2']) {
    const db = client.db(dbName);
    const cols = (await db.listCollections().toArray()).map(c => c.name).sort();
    console.log(`\n=== DB ${dbName} :: ${cols.length} collections ===`);
    for (const name of cols) {
      let count = -1;
      try { count = await db.collection(name).estimatedDocumentCount(); } catch (e) { count = -2; }
      console.log(`${name}\t${count}`);
    }
  }
  await client.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
