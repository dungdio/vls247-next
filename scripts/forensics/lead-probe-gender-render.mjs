// U6 probe — does `gender` change the rendered sớ? Render the same Phúc Thọ template twice,
// changing only the person's gender inside the snapshot (no DB writes).
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const repo = path.resolve(import.meta.dirname, '..', '..');
if (!process.env.VLS_FONTS_DIR) {
  console.error('VLS_FONTS_DIR chưa đặt (cần cho engine load font).');
  process.exit(2);
}
process.env.VLS_LOGLEVEL = process.env.VLS_LOGLEVEL || '0';
process.env.VLS_SKIP_ES = 'true';

const mongodbPkg = require('mongodb');
const mongodb = mongodbPkg.default ?? mongodbPkg;
const engine = require('../../packages/engine/dist/engine.cjs');

const uri = 'mongodb://127.0.0.1:7102/vls2';

const stripTags = (html) => String(html || '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

async function main() {
  const client = await mongodb.MongoClient.connect(uri, { useUnifiedTopology: true });
  const db = client.db('vls2');

  // dict GioiTinh
  const dict = await db.collection('BaseDict')
    .find({ __t: 'GioiTinh' }, { projection: { qn: 1, nom: 1 } }).toArray();
  console.log('GioiTinh dict:', dict.map(d => `${d._id}=${d.qn}/${d.nom}`).join(' | '));
  const nam = dict.find(d => d.qn === 'nam');
  const nu = dict.find(d => d.qn === 'nữ');

  // hộ thật đã xác định có người + giới tính (xem lead-find-family-with-gender.mjs)
  const legacyId = process.env.VLS_FAMILY || '5e6ba55461f2960994c74637';
  const href = mongodb.ObjectId.createFromHexString(String(legacyId));
  const family = await db.collection('households')
    .findOne({ $or: [{ legacyId: String(legacyId) }, { legacyId: href }, { legacyId: Number(legacyId) || -1 }] });
  if (!family) throw new Error('không thấy household legacyId ' + legacyId);
  const oid = href;
  const persons = await db.collection('tinchus')
    .find({ hoGiaDinh: { $in: [oid, String(legacyId)] } }, { projection: { gender: 1, nameRaw: 1, hoh: 1 } }).toArray();
  const person = persons.find(p => String(p.gender) === String(nam._id)) || persons[0];
  if (!person) throw new Error('hộ không có tín chủ');
  console.log('family legacyId', family.legacyId, 'name', family.name, '| person', person._id, person.nameRaw);

  await engine.init({ access: await engine.createModelsAccess({ uri }) });

  const LONGSO = '504'; // Phúc Thọ — quốc ngữ (tradition)
  const built = await engine.buildSnapshot({ longsoId: LONGSO, familyId: String(family.legacyId), lang: 'qn' });
  const snap = built.snapshot;
  const h1 = built.output.worships.map(w => engine.html(w.lshtml)).join('\n');
  console.log('record keys:', Object.keys(snap.records).length, Object.keys(snap.records).slice(0, 6));

  const swapped = JSON.parse(JSON.stringify(snap)
    .split(String(nam._id)).join(String(nu._id))
    .split(String(nu._id) + '"').join(String(nu._id) + '"'));
  const out2 = await engine.renderSnapshot(swapped, { longsoId: LONGSO, familyId: String(family.legacyId), lang: 'qn' });
  const h2 = out2.worships.map(w => engine.html(w.lshtml)).join('\n');

  console.log('html length: nam', h1.length, '| nữ', h2.length, '| identical:', h1 === h2);
  const t1 = stripTags(h1), t2 = stripTags(h2);
  console.log('text identical:', t1 === t2);
  if (t1 !== t2) {
    const w1 = t1.split(' '), w2 = t2.split(' ');
    const diffs = [];
    for (let i = 0; i < Math.max(w1.length, w2.length); i++) {
      if (w1[i] !== w2[i]) diffs.push(`[${i}] ${w1[i]} -> ${w2[i]}`);
      if (diffs.length > 25) break;
    }
    console.log('word diffs:', diffs.join(' | '));
  }
  // có chữ Hán/Nôm cũng đổi?
  console.log('gender ids in html?', h1.includes(String(nam._id)), h2.includes(String(nu._id)));
  await client.close();
}

main().catch(e => { console.error('FAIL', e.message); process.exit(1); });

