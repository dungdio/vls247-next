import fs from "fs";
import p from "mongodb";
const mongodb = p.default ?? p;
const s = fs.readFileSync("C:/Users/THHTP/vls247-next/analysis/main.prod.js", "utf8");
console.log("main: modern=", (s.match(/modern/g) || []).length, "vlscontainer-style=", (s.match(/vlscontainer-style/g) || []).length, "MODERN_DANH_SACH=", (s.match(/MODERN_DANH_SACH/g) || []).length, "previewWorship=", (s.match(/previewWorship/g) || []).length);
const c = new mongodb.MongoClient("mongodb://127.0.0.1:7102", { useUnifiedTopology: true });
await c.connect();
for (const dbn of ["vls", "vls2"]) {
  const db = c.db(dbn);
  const n = await db.collection("longsos").countDocuments();
  const kinds = await db.collection("longsos").aggregate([{ $group: { _id: "$kind", n: { $sum: 1 } } }]).toArray();
  console.log(dbn, "longsos", n, "kinds", JSON.stringify(kinds));
}
const v = await c.db("vls").collection("longsos").findOne({ _id: 732 });
console.log("vls 732 present:", !!v, v ? v.kind : null, v ? typeof v.template?.A3s?.cells : null);
await c.close();
