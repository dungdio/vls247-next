import p from "mongodb"; const mongodb=p.default??p;
const c=await mongodb.MongoClient.connect("mongodb://127.0.0.1:7102",{useUnifiedTopology:true});
const db=c.db("vls");
console.log("checkrestores count", await db.collection("checkrestores").countDocuments());
console.log(JSON.stringify((await db.collection("checkrestores").find({}).limit(2).toArray())));
const s=await db.collection("settingssos").findOne({});
console.log("backupFolder=",JSON.stringify(s.backupFolder),"printingPriority=",s.printingPriority,"soTetNamCuNamMoi=",s.soTetNamCuNamMoi,"soSaoLuonInSao=",JSON.stringify(s.soSaoLuonInSao),"soDangSaoMoiNguoiMotLa=",s.soDangSaoMoiNguoiMotLa);
console.log("baseDict groups:", JSON.stringify(await db.collection("BaseDict").aggregate([{$group:{_id:"$__t",n:{$sum:1}}},{$sort:{n:-1}}]).toArray()));
await c.close();
