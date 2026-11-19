/**
 * Migration: legacy `vls` (read-only) -> `vls2`.
 *
 * Hai lớp trong một lần chạy:
 *   1. RENDER STORE — copy 13 collection engine cần sang vls2 y nguyên (BSON type,
 *      index giữ nguyên). Đây là hợp đồng với golden test.
 *   2. DOMAIN — chiếu dữ liệu cũ thành collection chuẩn hoá cho API
 *      (tenants, households, persons, templates, templateRules).
 *
 * Idempotent: mọi ghi đều replaceOne/updateOne upsert theo _id -> chạy lại nhiều lần
 * cho cùng kết quả. `--drop` xoá vls2 trước khi chạy (rollback = drop vls2).
 *
 * Source KHÔNG BAO GIỜ bị ghi: chỉ find / countDocuments / distinct / indexes.
 *
 * Chạy: node scripts/migrate.mjs [--drop] [--only=render|domain|all] [--src=uri] [--dst=uri]
 */
import mongoose from 'mongoose';

const { MongoClient } = mongoose.mongo;

const args = process.argv.slice(2);
const flag = (name, def) => {
    const hit = args.find(a => a === `--${name}` || a.startsWith(`--${name}=`));
    if (!hit) return def;
    const eq = hit.indexOf('=');
    return eq === -1 ? true : hit.slice(eq + 1);
};

const SRC = flag('src', process.env.VLS_SRC_URI || 'mongodb://127.0.0.1:7102/vls');
const DST = flag('dst', process.env.VLS_DST_URI || 'mongodb://127.0.0.1:7102/vls2');
const DROP = flag('drop', false) === true;
const ONLY = flag('only', 'all');

// Chỉ những collection mà engine (vendor/server/models + translator) đọc tới.
// Bỏ có chủ đích: checkrestores, duplicateds, recentusages (rác vận hành bản cũ).
const LEGACY_COLLECTIONS = [
    'BaseDict', 'autoincrements', 'bosos', 'chinhtiens', 'diachicungs', 'giatiens',
    'khachhangs', 'liemluatsos', 'longsos', 'nhomkhachhangs', 'settingssos',
    'thongtincungs', 'tinchus',
];

const BATCH = 50;
const log = (...a) => console.log(...a);
const SUB = v => (v && typeof v === 'object' ? v : {});

async function copyCollection(srcDb, dstDb, name) {
    const src = srcDb.collection(name);
    const dst = dstDb.collection(name);
    const total = await src.countDocuments();
    let done = 0;
    let batch = [];
    const flush = async () => {
        if (!batch.length) return;
        await dst.bulkWrite(
            batch.map(doc => ({ replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true } })),
            { ordered: false },
        );
        done += batch.length;
        batch = [];
    };
    for await (const doc of src.find({}, { batchSize: BATCH })) {
        batch.push(doc);
        if (batch.length >= BATCH) await flush();
    }
    await flush();

    for (const spec of await src.indexes()) {
        if (spec.name === '_id_') continue;
        const { key, name: idxName, v, ns, ...options } = spec;
        try {
            await dst.createIndex(key, { name: idxName, ...options });
        } catch (err) {
            log(`   ! index ${name}.${idxName}: ${err.message}`);
        }
    }

    const after = await dst.countDocuments();
    log(`   ${name}: src=${total} dst=${after} ${after === total ? 'OK' : 'MISMATCH'}`);
    return { name, src: total, dst: after, ok: after === total, wrote: done };
}

const TENANT = 'legacy';

async function buildDomain(dstDb) {
    const now = new Date();
    const out = {};

    await dstDb.collection('tenants').updateOne(
        { _id: TENANT },
        { $set: { name: 'Việt Lạc Sớ (migrated)', active: true, updatedAt: now }, $setOnInsert: { createdAt: now } },
        { upsert: true },
    );

    const khs = await dstDb.collection('khachhangs').find({}).toArray();
    const tinchus = await dstDb.collection('tinchus').find({}).toArray();

    const personCounts = new Map();
    for (const t of tinchus) {
        const k = String(t.hoGiaDinh);
        personCounts.set(k, (personCounts.get(k) || 0) + 1);
    }

    if (khs.length) {
        await dstDb.collection('households').bulkWrite(khs.map(kh => ({
            updateOne: {
                filter: { _id: kh._id },
                update: {
                    $set: {
                        tenantId: TENANT,
                        legacyId: kh._id,
                        name: kh.hoCung || kh.address || '(chưa đặt tên)',
                        address: kh.address || '',
                        groupIds: kh.groups || [],
                        active: kh.active !== false,
                        personCount: personCounts.get(String(kh._id)) || 0,
                        legacy: {
                            giaQuyen: kh.giaQuyen || [],
                            tienMaChung: kh.tienMaChung || [],
                            kinhChung: kh.kinhChung || [],
                            cacDiaChiCung: kh.cacDiaChiCung || [],
                            cacThongtinCung: kh.cacThongtinCung || [],
                            cacChinhTien: kh.cacChinhTien || [],
                            cacGiaTien: kh.cacGiaTien || [],
                        },
                        createdAt: kh.createdAt || now,
                        updatedAt: kh.latestModified || now,
                    },
                    $setOnInsert: { domainVersion: 1 },
                },
                upsert: true,
            },
        })), { ordered: false });
    }

    if (tinchus.length) {
        await dstDb.collection('persons').bulkWrite(tinchus.map(t => ({
            updateOne: {
                filter: { _id: t._id },
                update: {
                    $set: {
                        tenantId: TENANT,
                        householdId: t.hoGiaDinh,
                        name: SUB(t.properName),
                        nameRaw: t.nameRaw || '',
                        role: t.vaiTro || '',
                        isHead: !!t.hoh,
                        printable: t.printable !== false,
                        active: t.active !== false,
                        gender: SUB(t.gender),
                        birth: SUB(t.dob),
                        xungHo: SUB(t.xungHo),
                        phapDanh: SUB(t.phapDanh),
                        tuoiChuoc: t.tuoiChuoc,
                        ngachSoRieng: SUB(t.ngachSoRieng),
                        updatedAt: t.latestModified || now,
                    },
                    $setOnInsert: { createdAt: t.createdAt || now },
                },
                upsert: true,
            },
        })), { ordered: false });
    }

    // templates: metadata cho API. Payload (template đồ sộ, ~1.5MB/doc) vẫn nằm ở
    // vls2.longsos — engine đọc theo _id nên không cần nhân đôi dữ liệu.
    const lsList = await dstDb.collection('longsos')
        .find({}, { projection: { _id: 1, name: 1, lang: 1, kind: 1, shortUID: 1, placeholders: 1 } })
        .toArray();
    if (lsList.length) {
        await dstDb.collection('templates').bulkWrite(lsList.map(ls => ({
            updateOne: {
                filter: { _id: ls._id },
                update: {
                    $set: {
                        tenantId: TENANT,
                        name: ls.name || '',
                        lang: ls.lang || '',
                        kind: ls.kind || '',
                        shortUID: ls.shortUID || '',
                        placeholders: ls.placeholders || [],
                        placeholdersCount: (ls.placeholders || []).length,
                        payloadCollection: 'longsos',
                        updatedAt: now,
                    },
                    $setOnInsert: { createdAt: now },
                },
                upsert: true,
            },
        })), { ordered: false });
    }

    const rules = await dstDb.collection('liemluatsos').find({}).toArray();
    if (rules.length) {
        await dstDb.collection('templateRules').bulkWrite(rules.map(r => ({
            updateOne: {
                filter: { _id: r._id },
                update: {
                    $set: {
                        tenantId: TENANT,
                        longSoId: r.longso,
                        shortUID: r.shortUID,
                        name: r.name || '',
                        lang: r.lang || '',
                        config: r.config || {},
                        updatedAt: now,
                    },
                    $setOnInsert: { createdAt: now },
                },
                upsert: true,
            },
        })), { ordered: false });
    }

    out.tenants = await dstDb.collection('tenants').countDocuments();
    out.households = await dstDb.collection('households').countDocuments();
    out.persons = await dstDb.collection('persons').countDocuments();
    out.templates = await dstDb.collection('templates').countDocuments();
    out.templateRules = await dstDb.collection('templateRules').countDocuments();

    await dstDb.collection('households').createIndex({ tenantId: 1, name: 1 });
    await dstDb.collection('households').createIndex({ tenantId: 1, updatedAt: -1 });
    await dstDb.collection('persons').createIndex({ tenantId: 1, householdId: 1 });
    await dstDb.collection('persons').createIndex({ tenantId: 1, nameRaw: 1 });
    await dstDb.collection('templates').createIndex({ tenantId: 1, lang: 1, kind: 1 });
    await dstDb.collection('templateRules').createIndex({ tenantId: 1, longSoId: 1 });
    return out;
}

async function orphanPersons(db) {
    const householdIds = await db.collection('khachhangs').distinct('_id');
    return db.collection('tinchus').countDocuments({ hoGiaDinh: { $nin: householdIds } });
}

async function integrity(srcDb, dstDb, srcCounts) {
    const problems = [];

    // Dữ liệu nguồn THẬT SỰ có tinchu trỏ tới hoGiaDinh không tồn tại (4069 hộ được
    // tham chiếu, chỉ 266 hộ còn trong khachhangs). Đó là hiện trạng bản gốc, không
    // phải lỗi migrate -> so sánh nguồn vs đích để chứng minh không mất dữ liệu.
    const srcOrphan = await orphanPersons(srcDb);
    const dstOrphan = await orphanPersons(dstDb);
    if (srcOrphan !== dstOrphan) problems.push(`persons mồ côi: nguồn ${srcOrphan} != đích ${dstOrphan}`);

    const dstHh = await dstDb.collection('households').countDocuments();
    if (srcCounts.khachhangs !== dstHh) problems.push(`households ${dstHh} != khachhangs ${srcCounts.khachhangs}`);

    const dstPersons = await dstDb.collection('persons').countDocuments();
    if (srcCounts.tinchus !== dstPersons) problems.push(`persons ${dstPersons} != tinchus ${srcCounts.tinchus}`);

    const dstTpl = await dstDb.collection('templates').countDocuments();
    if (srcCounts.longsos !== dstTpl) problems.push(`templates ${dstTpl} != longsos ${srcCounts.longsos}`);

    const dstRules = await dstDb.collection('templateRules').countDocuments();
    if (srcCounts.liemluatsos !== dstRules) problems.push(`templateRules ${dstRules} != liemluatsos ${srcCounts.liemluatsos}`);

    const dupShortUid = await dstDb.collection('templateRules').aggregate([
        { $group: { _id: '$shortUID', n: { $sum: 1 } } },
        { $match: { n: { $gt: 1 } } },
        { $count: 'dups' },
    ]).toArray();

    return {
        problems,
        sourceOrphanPersons: srcOrphan,
        targetOrphanPersons: dstOrphan,
        // ponytail: shortUID trùng là hệ quả của bug gốc (index unique bị mất) -> chỉ báo, không chặn.
        duplicateShortUID: (dupShortUid[0] && dupShortUid[0].dups) || 0,
    };
}

async function main() {
    const t0 = Date.now();
    const srcClient = await MongoClient.connect(SRC, { useNewUrlParser: true, useUnifiedTopology: true });
    const dstClient = await MongoClient.connect(DST, { useNewUrlParser: true, useUnifiedTopology: true });
    const srcDb = srcClient.db();
    let dstDb = dstClient.db();
    log(`source: ${SRC} -> ${srcDb.databaseName}`);
    log(`target: ${DST} -> ${dstDb.databaseName}`);
    if (srcDb.databaseName === dstDb.databaseName) throw new Error('source và target trùng database — từ chối chạy');

    if (DROP) {
        await dstDb.dropDatabase();
        log(`--drop: đã xoá ${dstDb.databaseName}`);
        dstDb = dstClient.db();
    }

    const report = { src: SRC, dst: DST, startedAt: new Date(t0).toISOString() };

    if (ONLY !== 'domain') {
        log('\n[1/3] render store');
        report.render = [];
        for (const name of LEGACY_COLLECTIONS) report.render.push(await copyCollection(srcDb, dstDb, name));
        report.renderOk = report.render.every(r => r.ok);
    }

    if (ONLY !== 'render') {
        log('\n[2/3] domain projection');
        report.domain = await buildDomain(dstDb);
    }

    log('\n[3/3] integrity');
    const srcCounts = {};
    for (const name of LEGACY_COLLECTIONS) srcCounts[name] = await srcDb.collection(name).countDocuments();
    report.integrity = await integrity(srcDb, dstDb, srcCounts);
    for (const p of report.integrity.problems) log(`   PROBLEM: ${p}`);
    if (!report.integrity.problems.length) log('   OK — không có vấn đề toàn vẹn');
    if (report.integrity.sourceOrphanPersons) {
        log(`   note: nguồn có ${report.integrity.sourceOrphanPersons} tinchu mồ côi (hiện trạng bản gốc, giữ nguyên)`);
    }
    if (report.integrity.duplicateShortUID) {
        log(`   note: ${report.integrity.duplicateShortUID} shortUID trùng (bug gốc, không chặn)`);
    }

    report.ms = Date.now() - t0;
    log(`\nmigrate ${report.integrity.problems.length ? 'DONE (có cảnh báo)' : 'OK'} — ${report.ms} ms`);
    console.log('\n' + JSON.stringify(report, null, 2));

    await srcClient.close();
    await dstClient.close();
    process.exit(report.integrity.problems.length ? 1 : 0);
}

main().catch(err => {
    console.error('MIGRATE FAILED:', err && (err.stack || err));
    process.exit(2);
});
