import p from "mongodb";
const mongodb = p.default ?? p;
const PAPERS = ["A2", "A3", "A3s", "long", "super_long"];
const cli = new mongodb.MongoClient("mongodb://127.0.0.1:7102", { useUnifiedTopology: true });
await cli.connect();
const col = cli.db("vls2").collection("longsos");

const m = await col.findOne({ _id: 732 });
console.log("=== modern 732 keys:", JSON.stringify(Object.keys(m)));
for (const k of Object.keys(m)) {
  const v = m[k];
  if (typeof v === "string") console.log("  ", k, "str", v.length, k !== "name" ? JSON.stringify(v.slice(0, 160)) : v);
  else if (Array.isArray(v)) console.log("  ", k, "arr", v.length, JSON.stringify(v[0])?.slice(0, 240));
  else if (v && typeof v === "object") console.log("  ", k, "obj keys", Object.keys(v).join(","), JSON.stringify(v).slice(0, 400));
  else console.log("  ", k, typeof v, v);
}
const m2 = await col.findOne({ _id: 763 });
console.log("=== modern 763 keys:", JSON.stringify(Object.keys(m2)), "template=", JSON.stringify(m2.template)?.slice(0, 200));

const padKeys = ["paddingTop", "paddingBottom", "paddingLeft", "paddingRight"];
const out = { n: 0, padDiff: [], sealDiff: [], cpcDiff: [], cpcVals: {}, padSamples: [], sealSample: null };
const cursor = col.find({ kind: "tradition" }, { projection: { template: 1 } }).batchSize(20);
for await (const d of cursor) {
  const t = d.template; out.n++;
  const sig = pk => {
    const s = t[pk];
    return JSON.stringify([...padKeys.map(k => s[k]), s.seal]);
  };
  const padSig = pk => JSON.stringify(padKeys.map(k => t[pk][k]));
  const sealSig = pk => JSON.stringify(t[pk].seal);
  const base = padSig("A3s"), baseSeal = sealSig("A3s");
  const pads = new Set(PAPERS.map(padSig)), seals = new Set(PAPERS.map(sealSig)), cpcs = new Set(PAPERS.map(pk => t[pk].cellsPerColumn));
  if (pads.size > 1) out.padDiff.push(d._id);
  if (seals.size > 1) out.sealDiff.push(d._id);
  if (cpcs.size > 1) out.cpcDiff.push(d._id);
  const key = PAPERS.map(pk => t[pk].cellsPerColumn).join(",");
  out.cpcVals[key] = (out.cpcVals[key] || 0) + 1;
  if (out.padSamples.length < 3 && pads.size > 1) out.padSamples.push({ id: d._id, v: PAPERS.map(pk => pk + "=" + padSig(pk)) });
  if (!out.sealSample && seals.size > 1) out.sealSample = { id: d._id, v: PAPERS.map(pk => pk + "=" + sealSig(pk)) };
}
console.log("=== tradition n", out.n);
console.log("padDiff", out.padDiff.length, out.padDiff.slice(0, 20).join(","));
console.log("sealDiff", out.sealDiff.length, out.sealDiff.slice(0, 20).join(","));
console.log("cpcDiff", out.cpcDiff.length, "vals", JSON.stringify(out.cpcVals));
console.log("padSamples", JSON.stringify(out.padSamples, null, 1).slice(0, 1200));
console.log("sealSample", JSON.stringify(out.sealSample, null, 1).slice(0, 900));
await cli.close();
