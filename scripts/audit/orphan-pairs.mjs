// Read-only: test whether the 19 orphan bilingual ZIPs are the same sớ as the DB's
// nom-only / qn-only record pair (DB split one bilingual template into two single-lang docs).
// Writes docs/audit/orphan-pairs.json.
import mongodb from 'mongodb';
import fs from 'fs';
import { readZipJson } from './zipread.mjs';

const DIR = 'C:/Users/THHTP/Downloads/vlso247/x/VLSo247/longsogoc';
const PAPERS = ['A3s', 'A2', 'A3', 'long', 'super_long'];
const audit = JSON.parse(fs.readFileSync('docs/audit/data-audit.json', 'utf8'));

const { MongoClient } = mongodb;
const client = await MongoClient.connect('mongodb://127.0.0.1:7102/?directConnection=true', { useNewUrlParser: true });
const col = client.db('vls').collection('longsos');

const nameIndex = new Map();
for await (const d of col.find({}, { projection: { _id: 1, name: 1, lang: 1 }, sort: { _id: 1 } })) {
  if (!nameIndex.has(d.name)) nameIndex.set(d.name, []);
  nameIndex.get(d.name).push({ id: d._id, lang: d.lang });
}

const out = [];
for (const o of audit.orphans) {
  const zip = JSON.parse(readZipJson(`${DIR}/${o.id}.zip`).text);
  const peers = (nameIndex.get(o.name) || []);
  const nomPeer = peers.find((p) => p.lang === 'nom');
  const qnPeer = peers.find((p) => p.lang === 'qn');
  const rec = { zipId: o.id, name: o.name, zipLang: o.lang, peers, papers: {}, verdict: 'unverified' };
  if (!nomPeer || !qnPeer) { rec.note = 'no nom/qn pair by name'; out.push(rec); continue; }
  const nomDoc = await col.findOne({ _id: nomPeer.id });
  const qnDoc = await col.findOne({ _id: qnPeer.id });
  let allOk = true;
  for (const p of PAPERS) {
    const zc = zip.template?.[p]?.cells, nc = nomDoc.template?.[p]?.cells, qc = qnDoc.template?.[p]?.cells;
    if (!Array.isArray(zc) || !Array.isArray(nc) || !Array.isArray(qc)) {
      rec.papers[p] = { error: `non-array cells: zip=${typeof zc} nom=${typeof nc} qn=${typeof qc}` };
      allOk = false; continue;
    }
    const n = Math.min(zc.length, nc.length, qc.length);
    let nomDiff = 0, qnDiff = 0, cellTypeDiff = 0, firstNom = null, firstQn = null;
    for (let i = 0; i < n; i++) {
      const zw = zc[i].nom?.word, nw = nc[i].nom?.word;
      if (zw !== nw) { nomDiff++; if (!firstNom) firstNom = { i, zip: zw, db: nw }; }
      const zq = zc[i].qn?.word, qq = qc[i].qn?.word;
      if (zq !== qq) { qnDiff++; if (!firstQn) firstQn = { i, zip: zq, db: qq }; }
      if (zc[i].cellType !== nc[i].cellType || zc[i].cellType !== qc[i].cellType) cellTypeDiff++;
    }
    // Cell-count mismatch is often a single inserted/removed cell: find the shift that minimises qn-face diffs.
    let bestAlign = null;
    if (zc.length !== qc.length) {
      for (let off = -3; off <= 3; off++) {
        let diff = 0, ct = 0, checked = 0;
        for (let i = 0; i < zc.length; i++) {
          const j = i + off;
          if (j < 0 || j >= qc.length) continue;
          checked++;
          if (zc[i].qn?.word !== qc[j].qn?.word) diff++;
          if (zc[i].cellType !== qc[j].cellType) ct++;
        }
        if (!bestAlign || diff < bestAlign.qnDiffs) bestAlign = { zipQnOffsetToDb: off, qnDiffs: diff, cellTypeDiffs: ct, compared: checked };
      }
    }
    rec.papers[p] = {
      cells: { zip: zc.length, nomDb: nc.length, qnDb: qc.length },
      zipFaceOnlyOmits: {
        zipNomEmptyCells: zc.filter((c) => !c.nom?.word).length,
        zipQnEmptyCells: zc.filter((c) => !c.qn?.word).length,
        nomDbNomEmpty: nc.filter((c) => !c.nom?.word).length,
        qnDbQnEmpty: qc.filter((c) => !c.qn?.word).length,
      },
      nomFaceDiffs: nomDiff, qnFaceDiffs: qnDiff, cellTypeDiffs: cellTypeDiff,
      firstNomDiff: firstNom, firstQnDiff: firstQn, bestAlign,
    };
    if (nomDiff || qnDiff || cellTypeDiff) allOk = false;
  }
  rec.verdict = allOk ? 'faces-identical-to-split-pair' : 'faces-differ-from-split-pair';
  out.push(rec);
}
await client.close();
fs.writeFileSync('docs/audit/orphan-pairs.json', JSON.stringify(out, null, 1) + '\n', 'utf8');
for (const r of out) {
  const a3 = r.papers?.A3s || {};
  console.log(`#${r.zipId} ${r.name} -> ${r.peers.map((p) => `${p.id}:${p.lang}`).join(',')} | ${r.verdict} | A3s ${JSON.stringify(a3.cells)} nomDiff=${a3.nomFaceDiffs} qnDiff=${a3.qnFaceDiffs} ctDiff=${a3.cellTypeDiffs}`);
}
