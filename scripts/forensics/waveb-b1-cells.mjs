import p from "mongodb";
import fs from "fs";
import crypto from "crypto";
const mongodb = p.default ?? p;
const PAPERS = ["A2", "A3", "A3s", "long", "super_long"];
const cli = new mongodb.MongoClient("mongodb://127.0.0.1:7102", { useUnifiedTopology: true });
await cli.connect();
const col = cli.db("vls2").collection("longsos");
console.log("count", await col.countDocuments({}));
const cursor = col.find({}, { projection: { _id: 1, lang: 1, kind: 1, name: 1, placeholders: 1, template: 1 }, batchSize: 20 });
const rows = [];
let n = 0;
for await (const d of cursor) {
  n++;
  const t = d.template || {};
  const r = { id: d._id, lang: d.lang, kind: d.kind, name: d.name, ph: (d.placeholders || []).length, missing: [], counts: {}, cpc: {}, stamp: {}, hw: {}, hs: {}, maxWord: {}, longSample: null };
  for (const pk of PAPERS) {
    const sub = t[pk];
    if (!sub || !Array.isArray(sub.cells)) { r.missing.push(pk); continue; }
    const cells = sub.cells;
    r.counts[pk] = cells.length;
    r.cpc[pk] = sub.cellsPerColumn;
    r.stamp[pk] = Object.keys(sub).sort().join(",");
    const hw = crypto.createHash("sha1"), hs = crypto.createHash("sha1");
    let maxW = 0, sample = null;
    for (const c of cells) {
      const q = c?.qn?.word ?? null, nm = c?.nom?.word ?? null;
      hw.update(JSON.stringify([q, nm]) + "\n");
      hs.update(JSON.stringify(c?.style ?? null) + "\n");
      const L = (q ? q.length : 0) + (nm ? nm.length : 0);
      if (L > maxW) { maxW = L; if (d.kind === "modern" && pk === "A3s") sample = { q: q ? q.slice(0, 120) : null, nom: nm ? nm.slice(0, 120) : null, type: c?.cellType, anchor: c?.anchor }; }
    }
    r.hw[pk] = hw.digest("hex").slice(0, 12);
    r.hs[pk] = hs.digest("hex").slice(0, 12);
    r.maxWord[pk] = maxW;
    if (pk === "A3s") r.longSample = sample;
  }
  rows.push(r);
  if (n % 100 === 0) console.log("read", n, "heapMB", Math.round(process.memoryUsage().heapUsed / 1e6));
}
fs.writeFileSync("C:/Users/THHTP/vls247-next/docs/forensics/waveb-b1-raw.json", JSON.stringify(rows));
console.log("readTotal", rows.length, "heapMB", Math.round(process.memoryUsage().heapUsed / 1e6));
const byKind = {}; for (const r of rows) byKind[r.kind] = (byKind[r.kind] || 0) + 1;
console.log("byKind", JSON.stringify(byKind));
console.log("missingPaperSubdoc", rows.filter(r => r.missing.length).length);

const keyVariants = {}; for (const r of rows) { const k = Object.values(r.stamp).join("|"); keyVariants[k] = (keyVariants[k] || 0) + 1; }
console.log("stampVariants", JSON.stringify(keyVariants));

const countSets = {};
for (const r of rows) { const k = PAPERS.map(p => r.counts[p]).join(","); countSets[k] = (countSets[k] || 0) + 1; }
console.log("distinct count-tuples", Object.keys(countSets).length);
for (const [k, v] of Object.entries(countSets).sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log("  ", v, "->", k);

const diff = rows.filter(r => new Set(PAPERS.map(p => r.counts[p])).size > 1);
console.log("counts-differ-across-papers:", diff.length);
console.log(diff.slice(0, 20).map(r => `${r.id}/${r.kind}/${r.lang} ${PAPERS.map(p => r.counts[p]).join("/")}`).join(" | "));

const idw = rows.filter(r => new Set(PAPERS.map(p => r.hw[p])).size === 1);
console.log("identical cell WORDS across all 5:", idw.length, "byKind", JSON.stringify(idw.reduce((a, r) => (a[r.kind] = (a[r.kind] || 0) + 1, a), {})));
const ids = rows.filter(r => new Set(PAPERS.map(p => r.hs[p])).size === 1);
console.log("identical cell STYLES across all 5:", ids.length);
const nonId = rows.filter(r => !idw.includes(r));
console.log("non-identical words byKind:", JSON.stringify(nonId.reduce((a, r) => (a[r.kind] = (a[r.kind] || 0) + 1, a), {})));

// A3s-relative
const dCnt = rows.filter(r => PAPERS.filter(p => p !== "A3s").some(p => r.counts[p] !== r.counts.A3s));
const dHw = rows.filter(r => PAPERS.filter(p => p !== "A3s").some(p => r.hw[p] !== r.hw.A3s));
console.log("differ COUNT vs A3s:", dCnt.length, "differ WORDS vs A3s:", dHw.length);
console.log("dCnt sample:", dCnt.slice(0, 25).map(r => `${r.id} ${PAPERS.map(p => r.counts[p]).join("/")}`).join(" | "));
if (dCnt.length) console.log("dCnt kinds:", JSON.stringify(dCnt.reduce((a, r) => (a[r.kind] = (a[r.kind] || 0) + 1, a), {})));

const cpcVar = {}; for (const r of rows) { const k = PAPERS.map(p => r.cpc[p]).join(","); cpcVar[k] = (cpcVar[k] || 0) + 1; }
console.log("cpc tuples", JSON.stringify(Object.entries(cpcVar).sort((a, b) => b[1] - a[1]).slice(0, 12)));

const modern = rows.filter(r => r.kind === "modern");
console.log("modern n", modern.length, "ids", modern.map(r => r.id).join(","));
console.log("modern identical words", modern.filter(r => new Set(PAPERS.map(p => r.hw[p])).size === 1).length);
console.log("modern counts", JSON.stringify(modern.reduce((a, r) => (a[PAPERS.map(p => r.counts[p]).join("/")] = (a[PAPERS.map(p => r.counts[p]).join("/")] || 0) + 1, a), {})));
console.log("modern maxWord", JSON.stringify(modern.slice(0, 8).map(r => r.id + ":" + r.maxWord.A3s + " cpc=" + r.cpc.A3s)));
console.log("modern samples", JSON.stringify(modern.slice(0, 3).map(r => ({ id: r.id, name: r.name, s: r.longSample })), null, 1).slice(0, 2500));
console.log("modern wordLen distribution A3s:", JSON.stringify(modern.reduce((a, r) => { const b = r.maxWord.A3s > 1000 ? ">1000" : "<=1000"; a[b] = (a[b] || 0) + 1; return a; }, {})));
// cells total size proxy: maxWord vs count
await cli.close();
