const { MongoClient } = require("C:/Users/THHTP/vls247-next/node_modules/mongodb");
(async () => {
  const c = new MongoClient("mongodb://127.0.0.1:7102");
  await c.connect();
  const db = c.db("vls");
  for (const n of ["khachhangs","tinchus","chinhtiens","giatiens","longsos","thongtincungs","BaseDict"]) {
    const d = await db.collection(n).findOne({});
    console.log(n + " keys=" + Object.keys(d||{}).join(","));
    const s = JSON.stringify(d||{});
    console.log("  sample=" + s.slice(0,300).replace(/\s+/g," "));
  }
  // check refs by field name discovered
  const kh = await db.collection("khachhangs").find({}, {projection:{_id:1}}).toArray();
  const khIds = new Set(kh.map(x=>String(x._id)));
  for (const f of ["_idKhachHang","idKhachHang","khachHangId","idKH"]) {
    const vals = await db.collection("tinchus").distinct(f);
    console.log("tinchus." + f + " distinct=" + vals.length + " orphan=" + vals.filter(v=>v!=null&&!khIds.has(String(v))).length);
  }
  console.log("khachhangs total=" + (await db.collection("khachhangs").countDocuments({})) + " distinct _id=" + khIds.size);
  await c.close();
})().catch(e=>{console.error("ERR",e.message);process.exit(1);});
