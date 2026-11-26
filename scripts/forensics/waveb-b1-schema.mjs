import p from "mongodb";
const mongodb = p.default ?? p;
const cli = new mongodb.MongoClient("mongodb://127.0.0.1:7102");
await cli.connect();
const db = cli.db("vls2");
const col = db.collection("longsos");
console.log("count", await col.countDocuments({}));
const doc = await col.findOne({});
console.log("topkeys", Object.keys(doc));
function shape(v, d = 0) {
  if (Array.isArray(v)) return `Array(${v.length})` + (v.length ? " item:" + shape(v[0], d + 1) : "");
  if (v && typeof v === "object") {
    if (d > 2) return "obj{" + Object.keys(v).slice(0, 8).join(",") + "}";
    return "obj{" + Object.keys(v).map(k => k + ":" + shape(v[k], d + 1)).join(", ") + "}";
  }
  if (typeof v === "string") return "str(" + v.length + ")";
  return typeof v;
}
for (const k of Object.keys(doc)) {
  console.log(k, "=>", shape(doc[k]));
}
// sample paper subdoc
for (const k of Object.keys(doc)) {
  const v = doc[k];
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const ks = Object.keys(v);
    if (ks.some(x => /^(A2|A3|A3s|long|super_long)$/.test(x))) {
      console.log("PAPER KEY:", k, ks);
      const pk = ks.find(x => /^(A2|A3|A3s|long|super_long)$/.test(x));
      console.log("paper", pk, "subkeys", Object.keys(v[pk]));
      console.log(JSON.stringify(v[pk]).slice(0, 1200));
    }
  }
}
await cli.close();
