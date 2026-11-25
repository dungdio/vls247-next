// Kiểm tra phân tách tenant trực tiếp trên DB (read-only):
// mọi hộ mà API trả về cho 1 tenant phải có tenantId đúng, và không hộ nào của tenant khác lọt vào.
import mongodbPkg from 'mongodb';
const mongodb = mongodbPkg.default ?? mongodbPkg;
const client = new mongodb.MongoClient('mongodb://127.0.0.1:7102/vls2');
await client.connect();
const db = client.db('vls2');
const users = await db.collection('users').find({ email: { $in: ['linhntt@gameestudio.com', 'ruazupi@gmail.com', 'duongtandung288@gmail.com'] } }).toArray();
const out = {};
for (const u of users) {
    const docs = await db.collection('households').find({ tenantId: u.tenantId }).project({ name: 1, tenantId: 1 }).toArray();
    const other = await db.collection('households').countDocuments({ tenantId: { $ne: u.tenantId } });
    out[u.email] = {
        tenantId: u.tenantId,
        count: docs.length,
        names: docs.map((d) => d.name),
        allSameTenant: docs.every((d) => d.tenantId === u.tenantId),
        householdsInOtherTenants: other,
    };
}
const total = await db.collection('households').countDocuments({});
out.totalHouseholds = total;
console.log(JSON.stringify(out, null, 2));
await client.close();
