import p from "mongodb";
const mongodb = p.default ?? p;
const c = new mongodb.MongoClient("mongodb://127.0.0.1:7102", { useUnifiedTopology: true });
await c.connect();
const P = c.db("vls2").collection("persons");
const arr = await P.find({ gender: { $ne: {} } }).limit(3).project({ gender: 1, birth: 1, nameRaw: 1 }).toArray();
console.log("samples", JSON.stringify(arr));
const f = await P.aggregate([{ $match: { gender: { $ne: {} } } }, { $group: { _id: "$gender", n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 6 }]).toArray();
console.log("gendervals", JSON.stringify(f));
// gender as string?
const gs = await P.aggregate([{ $group: { _id: { $type: "$gender" }, n: { $sum: 1 } } }]).toArray();
console.log("gender types", JSON.stringify(gs));
await c.close();
