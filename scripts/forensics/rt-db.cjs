const { MongoClient } = require("C:/Users/THHTP/vls247-next/node_modules/mongodb");
(async () => {
  const c = new MongoClient("mongodb://127.0.0.1:7102", { serverSelectionTimeoutMS: 4000 });
  await c.connect();
  for (const dbn of ["vls", "vls2"]) {
    const db = c.db(dbn);
    const cols = (await db.listCollections().toArray()).map(x => x.name).sort();
    console.log("== " + dbn + " collections=" + cols.length + " :: " + cols.join(","));
    const counts = {};
    for (const n of cols) counts[n] = await db.collection(n).estimatedDocumentCount();
    console.log("counts=" + JSON.stringify(counts));
    // orphan refs via $lookup, one collection at a time
    const tests = [
      ["persons", "householdId", "households"],
      ["tinchus", "householdId", "households"],
      ["khachhangs", "householdId", "households"],
      ["chinhtiens", "tinchuId", "tinchus"],
      ["giatiens", "tinchuId", "tinchus"],
    ];
    for (const [from, fk, to] of tests) {
      if (!cols.includes(from) || !cols.includes(to)) { console.log("skip " + from); continue; }
      const ids = new Set((await db.collection(to).find({}, { projection: { _id: 1 } }).toArray()).map(d => String(d._id)));
      const vals = await db.collection(from).distinct(fk);
      const orph = vals.filter(v => v != null && !ids.has(String(v)));
      const tot = await db.collection(from).countDocuments({});
      const miss = await db.collection(from).countDocuments({ [fk]: { $in: [null] } });
      console.log(`${from}.${fk}->${to}: total=${tot} distinctFk=${vals.length} orphanFk=${orph.length} nullFk=${miss} sampleOrphan=${JSON.stringify(orph.slice(0,3))}`);
    }
  }
  await c.close();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
