import p from "mongodb";
const mongodb = p.default ?? p;
const c = new mongodb.MongoClient("mongodb://127.0.0.1:7102", { useUnifiedTopology: true });
await c.connect();
const db = c.db("vls2");
console.log("langs", JSON.stringify(await db.collection("longsos").aggregate([{ $group: { _id: "$lang", n: { $sum: 1 } } }, { $sort: { n: -1 } }]).toArray()));
console.log("kinds", JSON.stringify(await db.collection("longsos").aggregate([{ $group: { _id: "$kind", n: { $sum: 1 } } }]).toArray()));
const counts = {};
for (const n of ["households", "persons", "tinchus", "khachhangs", "giatiens", "chinhtiens", "dischicungs"]) counts[n] = await db.collection(n).countDocuments().catch(e => "ERR");
console.log("counts", JSON.stringify(counts));
const pr = await db.collection("persons").findOne();
console.log("person keys", pr ? Object.keys(pr).join(",") : "none");
if (pr) console.log("person sample", JSON.stringify(pr).slice(0, 500));
// gender + tuoi presence
if (await db.collection("persons").countDocuments()) {
  for (const f of ["gender", "gioiTinh", "tuoi", "birthYear", "sinhNam", "isMale"]) {
    const n = await db.collection("persons").countDocuments({ [f]: { $exists: true, $ne: null } });
    console.log("persons field", f, "non-null", n);
  }
}
// household member counts distribution
const hh = await db.collection("households").findOne();
console.log("hh keys", hh ? Object.keys(hh).join(",") : "none", hh ? JSON.stringify(hh).slice(0, 400) : "");
// templates count in `templates` collection (modern?)
console.log("templates collection", await db.collection("templates").countDocuments().catch(e => "ERR"));
const t = await db.collection("templates").findOne().catch(() => null);
if (t) console.log("tpl keys", Object.keys(t).join(","));
await c.close();
