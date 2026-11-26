import p from "mongodb";
import crypto from "crypto";
const mongodb = p.default ?? p;
const PAPERS = ["A2", "A3", "A3s", "long", "super_long"];
const cli = new mongodb.MongoClient("mongodb://127.0.0.1:7102", { useUnifiedTopology: true });
await cli.connect();
const col = cli.db("vls2").collection("longsos");
const h = s => crypto.createHash("sha1").update(String(s)).digest("hex").slice(0, 10);

// (a) modern per-paper blob geometry
const modern = await col.find({ kind: "modern" }, { projection: { name: 1, template: 1 } }).toArray();
console.log("modern docs", modern.length);
const geo = [];
for (const d of modern) {
  const per = {};
  for (const pk of PAPERS) {
    const sub = d.template?.[pk];
    const s = sub?.cells;
    const isStr = typeof s === "string";
    const m = isStr ? s.match(/width:([\d.]+)px;height:([\d.]+)px/) : null;
    const fs = isStr ? (s.match(/font-size:([\d.]+)px/) || [])[1] : null;
    per[pk] = { type: typeof s, len: isStr ? s.length : (Array.isArray(s) ? s.length : null), w: m ? m[1] : null, h: m ? m[2] : null, fs, hash: h(s), pad: sub?.paddingTop !== undefined ? [sub.paddingTop, sub.paddingBottom, sub.paddingLeft, sub.paddingRight] : null, cpc: sub?.cellsPerColumn, seal: sub?.seal };
  }
  geo.push({ id: d._id, name: d.name, per });
}
const sameAcross = geo.filter(g => new Set(PAPERS.map(pk => g.per[pk].hash)).size === 1).length;
console.log("modern blobs identical across all 5:", sameAcross, "/", geo.length);
for (const g of geo.slice(0, 6)) console.log(g.id, g.name, PAPERS.map(pk => `${pk}:${g.per[pk].len}B/${g.per[pk].w}x${g.per[pk].h}/fs${g.per[pk].fs}`).join(" | "));
const lenSet = {}; for (const g of geo) for (const pk of PAPERS) { const k = `${pk}:${g.per[pk].len}`; lenSet[k] = (lenSet[k] || 0) + 1; }
console.log("modern len distinct per paper", JSON.stringify(Object.keys(lenSet).length), JSON.stringify(Object.entries(lenSet).slice(0, 10)));
console.log("modern paper has string cells everywhere:", geo.every(g => PAPERS.every(pk => g.per[pk].type === "string")));
console.log("modern seal sample", JSON.stringify(geo[0].per.A3s.seal), "padA3s", JSON.stringify(geo[0].per.A3s.pad), "cpc", geo[0].per.A3s.cpc);
// placeholder token presence inside blobs
console.log("blob tokens", ["_PADDING_", "_FONT-FAMILY_", "_WIDTH_", "_HEIGHT_", "vlscontainer"].map(t => t + "=" + geo.filter(g => PAPERS.every(pk => (g.per[pk].hash) && true)).length).join(" "));

// (b) tradition pairwise equality
const padKeys = ["paddingTop", "paddingBottom", "paddingLeft", "paddingRight"];
const pairs = [];
for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) pairs.push([PAPERS[i], PAPERS[j]]);
const eqStyle = {}, eqCount = {}, eqPad = {}, eqSeal = {};
for (const pr of pairs) { eqStyle[pr.join("~")] = 0; eqCount[pr.join("~")] = 0; eqPad[pr.join("~")] = 0; eqSeal[pr.join("~")] = 0; }
const cur = col.find({ kind: "tradition" }, { projection: { template: 1 } }).batchSize(20);
let n = 0;
for await (const d of cur) {
  n++;
  const t = d.template;
  const cw = pk => JSON.stringify((t[pk].cells || []).map(c => [c.qn?.word ?? null, c.nom?.word ?? null]));
  const cst = pk => JSON.stringify((t[pk].cells || []).map(c => c.style || null));
  const cpad = pk => JSON.stringify(padKeys.map(k => t[pk][k]));
  const cseal = pk => JSON.stringify(t[pk].seal);
  for (const [a, b] of pairs) {
    const k = a + "~" + b;
    if (cw(a) === cw(b)) eqCount[k]++;
    if (cst(a) === cst(b)) eqStyle[k]++;
    if (cpad(a) === cpad(b)) eqPad[k]++;
    if (cseal(a) === cseal(b)) eqSeal[k]++;
  }
}
console.log("tradition n", n);
console.log("WORDS equal pairs", JSON.stringify(eqCount));
console.log("STYLES equal pairs", JSON.stringify(eqStyle));
console.log("PADDING equal pairs", JSON.stringify(eqPad));
console.log("SEAL equal pairs", JSON.stringify(eqSeal));
await cli.close();
