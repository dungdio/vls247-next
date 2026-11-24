// Read-only probe of the 18 mismatching ids: what each difference actually is.
import mongodb from 'mongodb';
import { readZipJson } from './zipread.mjs';

const DIR = 'C:/Users/THHTP/Downloads/vlso247/x/VLSo247/longsogoc';
const { MongoClient } = mongodb;
const client = await MongoClient.connect('mongodb://127.0.0.1:7102/?directConnection=true', { useNewUrlParser: true });
const col = client.db('vls').collection('longsos');

const ids = process.argv.slice(2).map(Number);
const show = (v) => {
  const t = v === null ? 'null' : v instanceof Date ? 'Date' : Array.isArray(v) ? 'array' : typeof v;
  if (t === 'Date') return `Date(${v.toISOString()})`;
  if (t === 'string') return `string[${v.length}] ${JSON.stringify(v.slice(0, 60))}`;
  if (t === 'array') return `array[${v.length}] first=${JSON.stringify(v[0])?.slice(0, 80)} ctor=${v[0]?.constructor?.name}`;
  if (t === 'object') return `object{${Object.keys(v).slice(0, 6).join(',')}}`;
  return `${t} ${JSON.stringify(v)}`;
};
for (const id of ids) {
  const zip = JSON.parse(readZipJson(`${DIR}/${id}.zip`).text);
  const doc = await col.findOne({ _id: id });
  console.log(`\n=== ${id}  name(a/zip)=${zip.name}  name(b/db)=${doc.name}`);
  for (const k of ['latestModified', 'createdAt', 'latestSelected', 'cacBoSo', 'placeholders', 'kind', 'lang', 'active']) {
    if (k === 'placeholders') { console.log(`  ${k}: zip[${zip[k]?.length}] db[${doc[k]?.length}] equal=${JSON.stringify(zip[k]) === JSON.stringify(doc[k])}`); continue; }
    console.log(`  ${k}: zip=${show(zip[k])} | db=${show(doc[k])}`);
  }
  const pz = zip.template?.A3s, pd = doc.template?.A3s;
  if (pz && pd) {
    console.log(`  A3s.cells: zip=${show(pz.cells)} | db=${show(pd.cells)}`);
    if (typeof pz.cells === 'string' && typeof pd.cells === 'string') {
      let i = 0; while (i < pz.cells.length && pz.cells[i] === pd.cells[i]) i++;
      console.log(`  A3s.cells first char diff at ${i}/${pz.cells.length} vs ${pd.cells.length}`);
      console.log('   zip…' + JSON.stringify(pz.cells.slice(Math.max(0, i - 40), i + 60)));
      console.log('   db …' + JSON.stringify(pd.cells.slice(Math.max(0, i - 40), i + 60)));
    }
    for (const k of ['paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight']) {
      if (pz[k] !== pd[k]) console.log(`  A3s.${k}: zip=${pz[k]} (${typeof pz[k]}) db=${pd[k]} (${typeof pd[k]}) sameBits=${Object.is(pz[k], pd[k])}`);
    }
  }
  // All papers identical layout inside DB?
  const papers = Object.keys(doc.template || {});
  const sig = papers.map((p) => JSON.stringify(doc.template[p]?.cells?.length) + ':' + String(doc.template[p]?.paddingLeft));
  console.log('  papers', papers.join(','), '| layouts', sig.join(' / '));
}
await client.close();
