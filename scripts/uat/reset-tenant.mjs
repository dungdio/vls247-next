// Reset dữ liệu UAT của MỘT tài khoản (tenant riêng). Không đụng thư viện mẫu sớ dùng chung,
// không đụng tenant 'legacy' (dữ liệu migrate thật).
// node scripts/uat/reset-tenant.mjs <email> [--yes]
import mongodb from 'mongodb';

const email = String(process.argv[2] || '').trim().toLowerCase();
const confirmed = process.argv.includes('--yes');
if (!email) {
    console.error('Cách dùng: node scripts/uat/reset-tenant.mjs <email> [--yes]');
    process.exit(2);
}

const uri = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls2';
const client = await mongodb.MongoClient.connect(uri, { useUnifiedTopology: true });
const db = client.db();

try {
    const user = await db.collection('users').findOne({ email }, { projection: { tenantId: 1 } });
    if (!user) throw new Error(`Không có tài khoản ${email}`);
    const tenantId = user.tenantId;
    if (!tenantId || tenantId === (process.env.VLS_DEFAULT_TENANT || 'legacy')) {
        throw new Error(`Tenant "${tenantId}" là dữ liệu thật/migrate — từ chối reset`);
    }

    const households = await db.collection('households').find({ tenantId }, { projection: { legacyId: 1 } }).toArray();
    const legacyIds = households.map((h) => h.legacyId).filter(Boolean);
    const counts = { households: households.length, legacyIds: legacyIds.length };

    console.log(`tenant=${tenantId} hộ=${counts.households} legacyIds=${counts.legacyIds}`);
    if (!confirmed) {
        console.log('Chưa xoá gì. Thêm --yes để thực thi.');
        process.exit(0);
    }

    const inLegacy = legacyIds.length ? { hoGiaDinh: { $in: legacyIds } } : null;
    const plan = [
        ['printJobs', { tenantId }],
        ['soOverrides', { tenantId }],
        ['addresses', { tenantId }],
        ['persons', { tenantId }],
        ['households', { tenantId }],
    ];
    for (const [name, filter] of plan) {
        const r = await db.collection(name).deleteMany(filter);
        console.log(`${name}: -${r.deletedCount}`);
    }
    if (inLegacy) {
        for (const name of ['tinchus', 'diachicungs', 'thongtincungs']) {
            const r = await db.collection(name).deleteMany(inLegacy);
            console.log(`${name}: -${r.deletedCount}`);
        }
        const r = await db.collection('khachhangs').deleteMany({ _id: { $in: legacyIds } });
        console.log(`khachhangs: -${r.deletedCount}`);
    }
    console.log('Xong. Tài khoản vẫn giữ nguyên; chỉ dữ liệu nghiệp vụ của tenant bị xoá.');
} catch (err) {
    console.error('LỖI:', err.message);
    process.exitCode = 1;
} finally {
    await client.close();
}
