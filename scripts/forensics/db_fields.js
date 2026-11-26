// READ-ONLY: field inventory per collection of DB vls
const { MongoClient, ObjectId } = require('C:/Users/THHTP/vls247-next/node_modules/mongodb');

function typ(v) {
  if (v === null || v === undefined) return 'null';
  if (Array.isArray(v)) return 'array';
  if (v instanceof Date) return 'date';
  if (v instanceof ObjectId) return 'ObjectId';
  return typeof v;
}
function short(v) {
  let s;
  if (v instanceof ObjectId) s = 'OID(' + v.toHexString() + ')';
  else if (v instanceof Date) s = v.toISOString();
  else if (Array.isArray(v)) s = JSON.stringify(v).slice(0, 90);
  else if (typeof v === 'object' && v) s = JSON.stringify(v).slice(0, 150);
  else s = String(v).slice(0, 90);
  return s.replace(/\n/g, ' ');
}

(async () => {
  const client = new MongoClient('mongodb://127.0.0.1:7102', { directConnection: true });
  await client.connect();
  const db = client.db('vls');
  const cols = (await db.listCollections().toArray()).map(c => c.name).sort();
  for (const name of cols) {
    const docs = await db.collection(name).aggregate([{ $sample: { size: 8 } }]).toArray();
    const fields = new Map();
    for (const d of docs) for (const [k, v] of Object.entries(d)) {
      if (!fields.has(k)) fields.set(k, { types: new Set(), samples: [] });
      const f = fields.get(k);
      f.types.add(typ(v));
      if (v !== null && v !== undefined && f.samples.length < 2) f.samples.push(short(v));
    }
    console.log(`\n### ${name} (samples=${docs.length})`);
    for (const [k, f] of [...fields.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      console.log(`${k}|${[...f.types].join(',')}|${f.samples.join(' ~ ')}`);
    }
  }
  await client.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
