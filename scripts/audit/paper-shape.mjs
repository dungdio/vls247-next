// Read-only: how do the five paper sizes differ inside one template? (DB only, streamed.)
import mongodb from 'mongodb';
import fs from 'fs';
import crypto from 'crypto';

const PAPERS = ['A3s', 'A2', 'A3', 'long', 'super_long'];
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const sortKeys = (o) => (Array.isArray(o) ? o.map(sortKeys)
  : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, sortKeys(o[k])])) : o);
const canon = (v) => JSON.stringify(sortKeys(v));

const { MongoClient } = mongodb;
const client = await MongoClient.connect('mongodb://127.0.0.1:7102/?directConnection=true', { useNewUrlParser: true });
const col = client.db('vls').collection('longsos');

const agg = {
  docs: 0,
  fourStandardPapersIdenticalCells: 0,
  superLongCellsDiffer: 0,
  allFiveIdenticalCells: 0,
  pad4Identical: 0,
  padVariants: {},
  fontSizeScaling: {},
  sampleFontByPaper: {},
  perPaperSealFieldCount: {},
  extraTemplateKeys: {},
};
for await (const d of col.find({}, { sort: { _id: 1 } })) {
  const t = d.template || {};
  if (!PAPERS.every((p) => t[p])) continue;
  agg.docs++;
  const csh = Object.fromEntries(PAPERS.map((p) => [p, sha(canon(t[p].cells))]));
  const fourSame = new Set(['A3s', 'A2', 'A3', 'long'].map((p) => csh[p])).size === 1;
  if (fourSame) agg.fourStandardPapersIdenticalCells++;
  if (csh.super_long !== csh.A3s) agg.superLongCellsDiffer++;
  if (new Set(Object.values(csh)).size === 1) agg.allFiveIdenticalCells++;
  const pads = PAPERS.map((p) => JSON.stringify([t[p].paddingTop, t[p].paddingBottom, t[p].paddingLeft, t[p].paddingRight]));
  if (new Set(pads.slice(0, 4)).size === 1) agg.pad4Identical++;
  agg.padVariants[JSON.stringify(pads)] = (agg.padVariants[JSON.stringify(pads)] || 0) + 1;
  // Font sizes of the first font-bearing cell, per paper => reveals per-paper scaling.
  const scale = {};
  for (const p of PAPERS) {
    const cells = Array.isArray(t[p].cells) ? t[p].cells : [];
    const c = cells.find((x) => x.qn?.style?.fontSize !== undefined);
    scale[p] = c ? c.qn.style.fontSize : null;
  }
  if (!agg.sampleFontByPaper[d._id]) agg.sampleFontByPaper[d._id] = scale;
  const key = PAPERS.map((p) => scale[p]).join('/');
  agg.fontSizeScaling[key] = (agg.fontSizeScaling[key] || 0) + 1;
  for (const p of PAPERS) {
    const n = t[p].seal ? Object.keys(t[p].seal).length : 0;
    agg.perPaperSealFieldCount[n] = (agg.perPaperSealFieldCount[n] || 0) + 1;
    for (const k of Object.keys(t[p])) if (!['cells', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'cellsPerColumn', 'seal'].includes(k)) agg.extraTemplateKeys[k] = (agg.extraTemplateKeys[k] || 0) + 1;
  }
}
await client.close();
agg.sampleFontByPaper = Object.fromEntries(Object.entries(agg.sampleFontByPaper).slice(0, 5));
agg.fontSizeScaling = Object.fromEntries(Object.entries(agg.fontSizeScaling).sort((a, b) => b[1] - a[1]).slice(0, 10));
agg.padVariants = Object.fromEntries(Object.entries(agg.padVariants).sort((a, b) => b[1] - a[1]).slice(0, 3));
fs.writeFileSync('docs/audit/paper-shape.json', JSON.stringify(agg, null, 1) + '\n', 'utf8');
console.log(JSON.stringify({ docs: agg.docs, fourSame: agg.fourStandardPapersIdenticalCells, superLongDiffers: agg.superLongCellsDiffer, allFive: agg.allFiveIdenticalCells, pad4Identical: agg.pad4Identical, scaling: agg.fontSizeScaling, seal: agg.perPaperSealFieldCount, extra: agg.extraTemplateKeys }, null, 1));
