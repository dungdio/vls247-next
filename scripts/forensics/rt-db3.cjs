const { MongoClient } = require("C:/Users/THHTP/vls247-next/node_modules/mongodb");
(async () => {
  const c = new MongoClient("mongodb://127.0.0.1:7102");
  await c.connect();
  const vls = c.db("vls"), v2 = c.db("vls2");
  const kh = new Set((await vls.collection("khachhangs").find({}, {projection:{_id:1}}).toArray()).map(x=>String(x._id)));
  for (const n of ["tinchus","giatiens","diachicungs","thongtincungs","chinhtiens"]) {
    const vals = await vls.collection(n).distinct("hoGiaDinh");
    const tot = await vls.collection(n).countDocuments({});
    const nul = await vls.collection(n).countDocuments({ hoGiaDinh: null });
    const orph = vals.filter(v => v != null && !kh.has(String(v)));
    const orphCount = await vls.collection(n).countDocuments({ hoGiaDinh: { $in: orph } });
    console.log(`vls.${n}: total=${tot} null=${nul} distinctParent=${vals.length} distinctOrphan=${orph.length} docsOrphan=${orphCount}`);
  }
  console.log("vls.tinchus gender!=null=" + (await vls.collection("tinchus").countDocuments({ gender: { $ne: null } })) + " active=" + (await vls.collection("tinchus").countDocuments({active:true})));
  console.log("vls.khachhangs active=" + (await vls.collection("khachhangs").countDocuments({active:true})));
  // vls2 deltas
  const pairs = [["khachhangs"],["persons"],["tinchus"],["chinhtiens"],["giatiens"],["households"],["diachicungs"]];
  for (const [n] of pairs) {
    const a = await vls.collection(n).countDocuments({}).catch(()=>-1);
    const b = await v2.collection(n).countDocuments({}).catch(()=>-1);
    console.log(`count ${n}: vls=${a} vls2=${b}`);
  }
  console.log("vls2.persons with gioiTinhId=" + (await v2.collection("persons").countDocuments({gioiTinhId:{$ne:null}})) + " with nameRaw=" + (await v2.collection("persons").countDocuments({nameRaw:{$exists:true}})));
  console.log("vls2.persons sample=" + JSON.stringify(await v2.collection("persons").findOne({})));
  await c.close();
})().catch(e=>{console.error("ERR",e.message);process.exit(1);});
