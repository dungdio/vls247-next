import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { householdDto, templateDto } from './dto.mjs';
import { personDto } from './legacy.mjs';

const { ObjectId } = mongoose.mongo;
export const literalRegex = (q) => new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

const selectProps = (record, schema) => Object.fromEntries(
    Object.keys(schema.properties).filter((key) => record[key] !== undefined).map((key) => [key, record[key]]),
);
const withoutRev = (schema) => {
    const { rev, ...properties } = schema.properties;
    return { ...schema, properties };
};

export function registerHouseholdTools(app, {
    db, households, templates, repo, authenticate, loadHousehold, libraryScope, fail, schemas,
}) {
    const overrides = db.collection('soOverrides');
    const { household, person, address, ceremony, common, chinhTien, giaTien } = schemas;
    const archiveChinhTien = withoutRev(chinhTien);
    const archiveGiaTien = withoutRev(giaTien);
    const archiveCeremony = withoutRev(ceremony);

    app.addHook('onReady', async () => {
        await households.createIndex({ legacyId: 1 });
        await households.createIndex(
            { tenantId: 1, archiveImportKey: 1 },
            { unique: true, partialFilterExpression: { archiveImportKey: { $exists: true } } },
        );
    });

    const readContext = async (hh) => {
        const [persons, addresses, ritual, shared, chinhTiens, giaTiens] = await Promise.all([
            repo.listPersons(hh), repo.listAddresses(hh), repo.getCeremony(hh), repo.commonOf(hh),
            repo.listChinhTien(hh), repo.listGiaTien(hh),
        ]);
        return {
            household: householdDto(hh),
            persons: persons.map((item) => ({ ...item, householdId: String(hh._id) })),
            addresses: addresses.map((item) => ({ ...item, householdId: String(hh._id) })),
            ceremony: { ...ritual, householdId: String(hh._id) },
            common: shared,
            chinhTien: chinhTiens,
            giaTien: giaTiens,
        };
    };

    app.get('/v1/households/:id/context', { preHandler: authenticate }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (hh) return readContext(hh);
    });

    app.get('/v1/search', {
        preHandler: authenticate,
        schema: {
            querystring: {
                type: 'object', required: ['q'], additionalProperties: false,
                properties: { q: { type: 'string', minLength: 2, maxLength: 120 }, limit: { type: 'integer', minimum: 1, maximum: 30 } },
            },
        },
    }, async (req, reply) => {
        const q = req.query.q.trim();
        if (q.length < 2) return fail(reply, 400, 'VALIDATION', 'Nhập ít nhất 2 ký tự để tìm');
        const rx = literalRegex(q);
        const limit = req.query.limit || 15;
        const tenantId = req.user.tenantId;
        const active = { $ne: false };
        const [matches, people, library] = await Promise.all([
            households.find({ tenantId, active, $or: [{ name: rx }, { address: rx }] }).sort({ updatedAt: -1, _id: 1 }).limit(limit).toArray(),
            db.collection('tinchus').aggregate([
                { $match: { active, $or: [{ nameRaw: rx }, { 'properName.lastname': rx }, { 'properName.midname': rx }] } },
                { $lookup: { from: 'households', localField: 'hoGiaDinh', foreignField: 'legacyId', as: 'family' } },
                { $unwind: '$family' },
                { $match: { 'family.tenantId': tenantId, 'family.active': active } },
                { $sort: { nameRaw: 1, _id: 1 } },
                { $limit: limit },
            ]).toArray(),
            templates.find({ ...libraryScope(tenantId), name: rx }).sort({ name: 1, _id: 1 }).limit(limit).toArray(),
        ]);
        return {
            households: matches.map(householdDto),
            persons: people.map((p) => ({
                id: String(p._id), name: personDto(p).nameRaw,
                householdId: String(p.family._id), householdName: p.family.name,
            })),
            templates: library.map(templateDto),
        };
    });

    app.get('/v1/households/:id/export', { preHandler: authenticate }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        const scope = { tenantId: req.user.tenantId, householdId: String(hh._id) };
        const [ctx, entries] = await Promise.all([
            readContext(hh),
            overrides.find(scope, { projection: { templateId: 1, cells: 1 } }).sort({ templateId: 1 }).toArray(),
        ]);
        const archive = {
            version: 1,
            household: selectProps(ctx.household, household),
            persons: ctx.persons.map((row) => selectProps(row, person)),
            addresses: ctx.addresses.map((row) => ({
                ...selectProps(row, address),
                rows: row.rows.map(({ dvhc, diaChi }) => ({ dvhc, diaChi })),
            })),
            ceremony: ctx.ceremony.id === null ? null : selectProps(ctx.ceremony, archiveCeremony),
            common: ctx.common,
            chinhTien: ctx.chinhTien.map((row) => {
                const result = selectProps(row, archiveChinhTien);
                if (result.monthOfDeath === null) delete result.monthOfDeath;
                if (result.dayOfDeath === null) delete result.dayOfDeath;
                return result;
            }),
            giaTien: ctx.giaTien.map((row) => selectProps(row, archiveGiaTien)),
            overrides: entries.map(({ templateId, cells }) => ({ templateId, cells })),
        };
        return reply.header('cache-control', 'no-store')
            .header('content-disposition', `attachment; filename="vls-ho-${hh._id}.json"`)
            .send(archive);
    });

    app.post('/v1/households/import', {
        preHandler: authenticate,
        bodyLimit: 16 * 1024 * 1024,
        schema: {
            body: {
                type: 'object', required: ['version', 'household'], additionalProperties: false,
                properties: {
                    version: { type: 'integer', enum: [1] },
                    household,
                    persons: { type: 'array', items: person },
                    addresses: { type: 'array', items: address },
                    ceremony: { anyOf: [archiveCeremony, { type: 'null' }] },
                    common,
                    chinhTien: { type: 'array', items: archiveChinhTien },
                    giaTien: { type: 'array', items: archiveGiaTien },
                    overrides: {
                        type: 'array',
                        items: {
                            type: 'object', required: ['templateId', 'cells'], additionalProperties: false,
                            properties: { templateId: { type: 'integer' }, cells: { type: 'object' } },
                        },
                    },
                },
            },
        },
    }, async (req, reply) => {
        const archive = req.body;
        const key = req.headers['idempotency-key'];
        if (!/^[\w.-]{1,128}$/.test(key || '')) return fail(reply, 400, 'BAD_IDEMPOTENCY_KEY', 'Cần Idempotency-Key có 1–128 ký tự hợp lệ');
        const tenantId = req.user.tenantId;
        const scope = { tenantId, archiveImportKey: key };
        const hash = createHash('sha256').update(JSON.stringify(archive)).digest('hex');
        const replay = (doc) => doc.archiveHash === hash
            ? reply.code(200).send(householdDto(doc))
            : fail(reply, 409, 'IDEMPOTENCY_CONFLICT', 'Khoá đã dùng với tệp khác');
        const existing = await households.findOne(scope);
        if (existing) return replay(existing);

        const name = archive.household.name.trim();
        if (!name) return fail(reply, 400, 'VALIDATION', 'Tên hộ không được để trống');
        if ((archive.persons || []).some((p) => p.fullName !== undefined || ![p.nameRaw, ...Object.values(p.properName || {})].some((part) => part?.trim()))) {
            return fail(reply, 400, 'VALIDATION', 'Tín chủ trong tệp phải có tên ở nameRaw hoặc properName');
        }
        const templateIds = (archive.overrides || []).map((entry) => entry.templateId);
        if (templateIds.length !== new Set(templateIds).size) return fail(reply, 400, 'VALIDATION', 'Mỗi mẫu chỉ được có một bản sửa');
        if (templateIds.length && await templates.countDocuments({ ...libraryScope(tenantId), _id: { $in: templateIds } }) !== templateIds.length) {
            return fail(reply, 422, 'TEMPLATE_UNAVAILABLE', 'Có mẫu trong tệp không thuộc thư viện của tài khoản');
        }

        const when = new Date();
        const hh = {
            ...scope, archiveHash: hash, _id: new ObjectId(), legacyId: new ObjectId(),
            name, address: (archive.household.address || '').trim(),
            groupIds: [], active: true, personCount: 0,
            createdAt: when, updatedAt: when,
        };
        const check = (r) => {
            if (r.status >= 400) throw Object.assign(new Error(r.message), { status: r.status, code: r.code });
        };
        try {
            await repo.createLegacyHousehold(hh);
            for (const row of archive.persons || []) await repo.createPerson(hh, row, { inferHead: false });
            hh.personCount = await repo.countPersons(hh);
            for (const row of archive.addresses || []) check(await repo.createAddress(hh, row));
            if (archive.ceremony) check(await repo.putCeremony(hh, archive.ceremony));
            if (archive.common) await repo.putCommon(hh, archive.common);
            for (const row of archive.chinhTien || []) check(await repo.addChinhTien(hh, row));
            for (const row of archive.giaTien || []) check(await repo.addGiaTien(hh, row));
            for (const row of archive.overrides || []) check(await repo.putOverride({
                tenantId, householdId: hh._id, templateId: row.templateId, cells: row.cells, rev: 0,
            }));
            // Tạo bản ghi hiển thị sau cùng để list/search không đọc được bản sao đang nhập.
            await households.insertOne(hh);
        } catch (err) {
            // Timer/timeout có thể làm client mất phản hồi dù tệp đã được nhập xong.
            const published = await households.findOne(scope);
            if (published && String(published._id) === String(hh._id)) return replay(published);
            await repo.dropUnpublishedHousehold(hh);
            if (published && err.code === 11000) return replay(published);
            if (err.status) return fail(reply, err.status, err.code, err.message);
            throw err;
        }
        return reply.code(201).send(householdDto(hh));
    });
}
