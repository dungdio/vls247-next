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
 * cho cùng kết quả.
 *
 * Chế độ:
 *   --dry-run        đọc source, in kế hoạch (số bản ghi sẽ copy/chiếu), KHÔNG ghi gì vào target.
 *   --drop           reset RENDER STORE (13 collection copy) rồi migrate lại. KHÔNG đụng
 *                    `users` và dữ liệu domain do API tạo — rollback an toàn.
 *   --reset-domain   (tuỳ chọn, nguy hiểm) xoá luôn tenants/households/persons/templates/
 *                    templateRules. Bị chặn nếu có household không do migrate tạo, trừ khi --force.
 *
 * Source KHÔNG BAO GIỜ bị ghi: chỉ find / countDocuments / distinct / indexes.
 *
 * Chạy: node scripts/migrate.mjs [--dry-run] [--drop] [--reset-domain [--force]]
 *                               [--only=render|domain|all] [--src=uri] [--dst=uri]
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
const DRY = flag('dry-run', false) === true;
const RESET_DOMAIN = flag('reset-domain', false) === true;
const FORCE = flag('force', false) === true;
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

    if (DRY) {
        log(`   ${name}: src=${total} (dry-run: không ghi)`);
        return { name, src: total, dst: null, ok: true, planned: total, dryRun: true };
    }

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

async function buildDomain(srcDb, dstDb) {
    const now = new Date();
    const out = {};
    // dry-run: đọc thẳng source (target sẽ không được ghi).
    const readDb = DRY ? srcDb : dstDb;
    const write = async (fn) => { if (!DRY) await fn(); };

    await write(() => dstDb.collection('tenants').updateOne(
        { _id: TENANT },
        { $set: { name: 'Việt Lạc Sớ (migrated)', active: true, updatedAt: now }, $setOnInsert: { createdAt: now } },
        { upsert: true },
    ));

    const khs = await readDb.collection('khachhangs').find({}).toArray();
    const tinchus = await readDb.collection('tinchus').find({}).toArray();

    const personCounts = new Map();
    for (const t of tinchus) {
        const k = String(t.hoGiaDinh);
        personCounts.set(k, (personCounts.get(k) || 0) + 1);
    }

    if (khs.length) {
        await write(() => dstDb.collection('households').bulkWrite(khs.map(kh => ({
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
        })), { ordered: false }));
    }

    if (tinchus.length) {
        await write(() => dstDb.collection('persons').bulkWrite(tinchus.map(t => ({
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
        })), { ordered: false }));
    }

    // templates: metadata cho API. Payload (template đồ sộ, ~1.5MB/doc) vẫn nằm ở
    // vls2.longsos — engine đọc theo _id nên không cần nhân đôi dữ liệu.
    const lsList = await readDb.collection('longsos')
        .find({}, { projection: { _id: 1, name: 1, lang: 1, kind: 1, shortUID: 1, placeholders: 1 } })
        .toArray();
    if (lsList.length) {
        await write(() => dstDb.collection('templates').bulkWrite(lsList.map(ls => ({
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
        })), { ordered: false }));
    }

    const rules = await readDb.collection('liemluatsos').find({}).toArray();
    if (rules.length) {
        await write(() => dstDb.collection('templateRules').bulkWrite(rules.map(r => ({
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
        })), { ordered: false }));
    }

    // bộ sớ: nguồn `bosos` chỉ có {name, active, cacLongSo[]} -> domain giữ đúng nghĩa
    // (tên + danh sách mẫu), không thêm trường suy diễn.
    const sets = await readDb.collection('bosos')
        .find({}, { projection: { name: 1, active: 1, cacLongSo: 1, createdAt: 1, latestModified: 1 } })
        .toArray();
    if (sets.length) {
        await write(() => dstDb.collection('templateSets').bulkWrite(sets.map(s => ({
            updateOne: {
                filter: { _id: s._id },
                update: {
                    $set: {
                        tenantId: TENANT,
                        name: s.name || '',
                        active: s.active !== false,
                        templateIds: s.cacLongSo || [],
                        templateCount: (s.cacLongSo || []).length,
                        updatedAt: now,
                    },
                    $setOnInsert: { createdAt: now },
                },
                upsert: true,
            },
        })), { ordered: false }));
    }

    if (DRY) {
        // Không ghi -> số "sẽ có" lấy từ nguồn, không đọc target.
        out.tenants = 1;
        out.households = khs.length;
        out.persons = tinchus.length;
        out.templates = lsList.length;
        out.templateRules = rules.length;
        out.templateSets = sets.length;
        out.dryRun = true;
        return out;
    }

    out.tenants = await dstDb.collection('tenants').countDocuments();
    out.households = await dstDb.collection('households').countDocuments();
    out.persons = await dstDb.collection('persons').countDocuments();
    out.templates = await dstDb.collection('templates').countDocuments();
    out.templateRules = await dstDb.collection('templateRules').countDocuments();
    out.templateSets = await dstDb.collection('templateSets').countDocuments();

    await dstDb.collection('households').createIndex({ tenantId: 1, name: 1 });
    await dstDb.collection('households').createIndex({ tenantId: 1, updatedAt: -1 });
    await dstDb.collection('persons').createIndex({ tenantId: 1, householdId: 1 });
    await dstDb.collection('persons').createIndex({ tenantId: 1, nameRaw: 1 });
    await dstDb.collection('templates').createIndex({ tenantId: 1, lang: 1, kind: 1 });
    await dstDb.collection('templateRules').createIndex({ tenantId: 1, longSoId: 1 });
    await dstDb.collection('templateSets').createIndex({ tenantId: 1, name: 1 });
    return out;
}

async function orphanPersons(db) {
    const householdIds = await db.collection('khachhangs').distinct('_id');
    return db.collection('tinchus').countDocuments({ hoGiaDinh: { $nin: householdIds } });
}

async function integrity(srcDb, dstDb, srcCounts) {
    const problems = [];
    const srcOrphan = await orphanPersons(srcDb);
    const dstOrphan = DRY ? null : await orphanPersons(dstDb);

    if (DRY) {
        // dry-run không ghi gì -> không có gì để so với đích; chỉ báo hiện trạng nguồn.
        return { problems, dryRun: true, skipped: 'so sánh nguồn/đích bỏ qua vì target không đổi', sourceOrphanPersons: srcOrphan, targetOrphanPersons: null, duplicateShortUID: null };
    }

    // Dữ liệu nguồn THẬT SỰ có tinchu trỏ tới hoGiaDinh không tồn tại (4069 hộ được
    // tham chiếu, chỉ 266 hộ còn trong khachhangs). Đó là hiện trạng bản gốc, không
    // phải lỗi migrate -> so sánh nguồn vs đích để chứng minh không mất dữ liệu.
    if (srcOrphan !== dstOrphan) problems.push(`persons mồ côi: nguồn ${srcOrphan} != đích ${dstOrphan}`);

    // Đếm theo PHẦN MIGRATE (tenant legacy). Dữ liệu người dùng tạo qua API (tenant t_*)
    // nằm cùng collection nhưng không thuộc migration -> không được tính vào đây, nếu không
    // lần chạy sau `--drop` (giữ dữ liệu mới) sẽ báo sai lệch.
    const migrated = { tenantId: TENANT };

    const dstHh = await dstDb.collection('households').countDocuments(migrated);
    if (srcCounts.khachhangs !== dstHh) problems.push(`households ${dstHh} != khachhangs ${srcCounts.khachhangs}`);

    const dstPersons = await dstDb.collection('persons').countDocuments(migrated);
    if (srcCounts.tinchus !== dstPersons) problems.push(`persons ${dstPersons} != tinchus ${srcCounts.tinchus}`);

    const dstTpl = await dstDb.collection('templates').countDocuments(migrated);
    if (srcCounts.longsos !== dstTpl) problems.push(`templates ${dstTpl} != longsos ${srcCounts.longsos}`);

    const dstRules = await dstDb.collection('templateRules').countDocuments(migrated);
    if (srcCounts.liemluatsos !== dstRules) problems.push(`templateRules ${dstRules} != liemluatsos ${srcCounts.liemluatsos}`);

    const dstSets = await dstDb.collection('templateSets').countDocuments(migrated);
    if (srcCounts.bosos !== dstSets) problems.push(`templateSets ${dstSets} != bosos ${srcCounts.bosos}`);

    const dupShortUid = await dstDb.collection('templateRules').aggregate([
        { $match: migrated },
        { $group: { _id: '$shortUID', n: { $sum: 1 } } },
        { $match: { n: { $gt: 1 } } },
        { $count: 'dups' },
    ]).toArray();

    return {
        problems,
        migratedOnly: `tenantId=${TENANT}`,
        sourceOrphanPersons: srcOrphan,
        targetOrphanPersons: dstOrphan,
        // ponytail: shortUID trùng là hệ quả của bug gốc (index unique bị mất) -> chỉ báo, không chặn.
        duplicateShortUID: (dupShortUid[0] && dupShortUid[0].dups) || 0,
    };
}

const DOMAIN_COLLECTIONS = ['tenants', 'households', 'persons', 'templates', 'templateRules', 'templateSets'];

/**
 * Rollback/reset an toàn: chỉ xoá dữ liệu thuộc về migration.
 *   - luôn: render store (13 collection copy) — xoá được rồi copy lại, không mất gì của người dùng.
 *   - chỉ khi --reset-domain: các collection domain. `users` KHÔNG BAO GIỜ bị xoá ở đây.
 * Kiểm tra household lạ TRƯỚC khi xoá bất cứ thứ gì, để lần chặn không để lại trạng thái nửa vời.
 */
async function resetTarget(dstDb) {
    if (RESET_DOMAIN) {
        const foreign = await dstDb.collection('households').countDocuments({ legacyId: { $exists: false } });
        if (foreign && !FORCE) {
            throw new Error(`--reset-domain: có ${foreign} household KHÔNG do migrate tạo (thiếu legacyId). Thêm --force nếu chắc chắn muốn xoá.`);
        }
    }
    const cleared = [];
    const drop = async (name) => {
        const n = await dstDb.collection(name).countDocuments();
        if (!n) return;
        await dstDb.collection(name).deleteMany({});
        cleared.push(`${name}:${n}`);
    };
    for (const name of LEGACY_COLLECTIONS) await drop(name);
    if (RESET_DOMAIN) for (const name of DOMAIN_COLLECTIONS) await drop(name);
    return cleared;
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
        if (DRY) {
            log('--dry-run: bỏ qua --drop (không ghi gì)');
        } else {
            const cleared = await resetTarget(dstDb);
            log(`--drop: đã reset ${cleared.length} collection (${cleared.join(', ') || 'rỗng'}) — users/domain giữ nguyên${RESET_DOMAIN ? ' (trừ domain)' : ''}`);
        }
    }

    const report = { src: SRC, dst: DST, dryRun: DRY, startedAt: new Date(t0).toISOString() };

    if (ONLY !== 'domain') {
        log('\n[1/3] render store');
        report.render = [];
        for (const name of LEGACY_COLLECTIONS) report.render.push(await copyCollection(srcDb, dstDb, name));
        report.renderOk = report.render.every(r => r.ok);
    }

    if (ONLY !== 'render') {
        log('\n[2/3] domain projection');
        report.domain = await buildDomain(srcDb, dstDb);
    }

    log('\n[3/3] integrity');
    const srcCounts = {};
    for (const name of LEGACY_COLLECTIONS) srcCounts[name] = await srcDb.collection(name).countDocuments();
    report.integrity = await integrity(srcDb, dstDb, srcCounts);
    for (const p of report.integrity.problems) log(`   PROBLEM: ${p}`);
    if (report.integrity.dryRun) log(`   (dry-run) ${report.integrity.skipped}`);
    else if (!report.integrity.problems.length) log('   OK — không có vấn đề toàn vẹn');
    if (report.integrity.sourceOrphanPersons) {
        log(`   note: nguồn có ${report.integrity.sourceOrphanPersons} tinchu mồ côi (hiện trạng bản gốc, giữ nguyên)`);
    }
    if (report.integrity.duplicateShortUID) {
        log(`   note: ${report.integrity.duplicateShortUID} shortUID trùng (bug gốc, không chặn)`);
    }

    report.ms = Date.now() - t0;
    const verdict = report.integrity.problems.length ? 'DONE (có cảnh báo)' : 'OK';
    log(`\nmigrate ${verdict}${DRY ? ' [DRY-RUN — không ghi gì]' : ''} — ${report.ms} ms`);
    console.log('\n' + JSON.stringify(report, null, 2));

    await srcClient.close();
    await dstClient.close();
    process.exit(report.integrity.problems.length ? 1 : 0);
}

main().catch(err => {
    console.error('MIGRATE FAILED:', err && (err.stack || err));
    process.exit(2);
});
