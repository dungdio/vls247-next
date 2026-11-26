import mongodb from 'mongodb';
const { MongoClient, ObjectId } = mongodb;
const uri = 'mongodb://127.0.0.1:7102';

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
await client.connect();
const db = client.db('vls2');

const ids = [15, 262, 504];
const col = db.collection('longsos');
const out = { ids, docs: [], settings: null };

for (const id of ids) {
  const d = await col.findOne({ _id: id });
  if (!d) { out.docs.push({ id, missing: true }); continue; }
  const rec = { id, keys: Object.keys(d), name: d.name, lang: d.lang };
  rec.templateKeys = d.template ? Object.keys(d.template) : null;
  const raw = JSON.stringify(d);
  rec.rawBytes = raw.length;

  // fontName values
  const fn = {};
  for (const m of raw.matchAll(/fontName\\?"\s*:\s*\\?"([^"\\]+)/g)) fn[m[1]] = (fn[m[1]] || 0) + 1;
  rec.fontNameCounts = fn;

  // font-family in CSS strings
  const ff = {};
  for (const m of raw.matchAll(/font-family:\s*([^;"\\}]+)/g)) ff[m[1].trim()] = (ff[m[1].trim()] || 0) + 1;
  rec.fontFamilyCounts = ff;

  // per-paper shape
  rec.papers = {};
  if (d.template) {
    for (const [paper, sub] of Object.entries(d.template)) {
      if (!sub || typeof sub !== 'object') { rec.papers[paper] = { type: typeof sub }; continue; }
      const cells = sub.cells;
      const shape = {
        keys: Object.keys(sub),
        cellsType: Array.isArray(cells) ? 'array' : typeof cells,
        cellsLen: typeof cells === 'string' ? cells.length : (Array.isArray(cells) ? cells.length : null),
      };
      const s = typeof cells === 'string' ? cells : JSON.stringify(cells ?? '');
      shape.head = s.slice(0, 160);
      const f2 = {};
      for (const m of s.matchAll(/fontName\\?"\s*:\s*\\?"([^"\\]+)/g)) f2[m[1]] = (f2[m[1]] || 0) + 1;
      for (const m of s.matchAll(/font-family:\s*([^;"\\}]+)/g)) f2['css:' + m[1].trim()] = (f2['css:' + m[1].trim()] || 0) + 1;
      shape.fonts = f2;
      shape.width = sub.width; shape.height = sub.height;
      rec.papers[paper] = shape;
    }
  }
  out.docs.push(rec);
}

// settings
const st = await db.collection('settingssos').findOne({});
if (st) {
  const keep = ['fontChuMacDinh', 'cauHinhIn', 'dpi'];
  out.settings = Object.fromEntries(keep.filter(k => k in st).map(k => [k, st[k]]));
}
// collection listing
const cols = await db.listCollections().toArray();
out.collections = cols.map(c => c.name);

console.log(JSON.stringify(out, null, 1));
await client.close();
