import p from "mongodb";
const mongodb = p.default ?? p;
const c = await mongodb.MongoClient.connect("mongodb://127.0.0.1:7102", { useUnifiedTopology: true });
for (const dbn of ["vls","vls2"]) {
  const db = c.db(dbn);
  const cols = (await db.listCollections().toArray()).map(x=>x.name).sort();
  console.log(`== ${dbn} (${cols.length} collections)`);
  console.log(cols.join(", "));
  for (const n of ["settingssos","baseDict","basedicts","longsos","khachhangs","boSos","bosos","liemluatsos","nhomkhachhangs","savedsos"]) {
    if (cols.includes(n)) console.log(`  ${n}: ${await db.collection(n).countDocuments()}`);
  }
  if (cols.includes("settingssos")) {
    const s = await db.collection("settingssos").findOne({});
    console.log("  settingssos keys:", s ? Object.keys(s).join(",") : "none");
    if (s) console.log("  cauHinhIn:", JSON.stringify(s.cauHinhIn), "| hienThiSo:", JSON.stringify(s.hienThiSo));
  }
}
await c.close();
