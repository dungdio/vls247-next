import { createHash } from 'node:crypto';
import { frozenPaperProfile } from './paper-profiles.mjs';

const ROOT = '/v1/print/runs';
const OPEN = ['queued', 'claimed', 'spooling'];
const dto = ({ _id, tenantId, idempotencyKey, requestHash, jobIds, ...run }) => ({
    ...run, id: String(_id), total: jobIds.length,
});

export function registerPrintRuns(app, { runs, profiles, printJobs, requireUser, fail, asOid }) {
    app.addHook('onReady', async () => {
        await runs.createIndex({ tenantId: 1, idempotencyKey: 1 }, { unique: true });
        await runs.createIndex({ tenantId: 1, status: 1 });
        await printJobs.createIndex({ tenantId: 1, runId: 1 });
    });

    const detail = async (run) => {
        const counts = Object.fromEntries((await printJobs.aggregate([
            { $match: { tenantId: run.tenantId, runId: run._id, _id: { $in: run.jobIds } } },
            { $group: { _id: '$status', count: { $sum: 1 } } },
        ]).toArray()).map((row) => [row._id, row.count]));
        const active = OPEN.some((state) => counts[state] > 0);
        const status = ['running', 'paused'].includes(run.status) && !active ? 'done' : run.status;
        if (status === 'done' && run.status !== 'done') {
            await runs.updateOne({ _id: run._id, status: run.status }, { $set: { status: 'done' } });
        }
        return { ...dto(run), counts, status };
    };
    const filterFor = (req) => ({ _id: asOid(req.params.id), tenantId: req.user.tenantId });
    const missing = (reply) => fail(reply, 404, 'PRINT_RUN_NOT_FOUND', 'Không tìm thấy đợt in');
    const conflict = (reply) => fail(reply, 409, 'PRINT_RUN_STATE', 'Trạng thái đợt in không còn phù hợp');

    app.post(ROOT, {
        preHandler: requireUser,
        schema: {
            body: {
                type: 'object', required: ['name', 'paperProfileId'], additionalProperties: false,
                properties: {
                    name: { type: 'string', minLength: 1, maxLength: 200 },
                    paperProfileId: { type: 'string', minLength: 1 },
                },
            },
        },
    }, async (req, reply) => {
        const tenantId = req.user.tenantId;
        const idempotencyKey = req.headers['idempotency-key'];
        if (!/^[\w.-]{1,128}$/.test(idempotencyKey || '')) return fail(reply, 400, 'BAD_IDEMPOTENCY_KEY', 'Cần Idempotency-Key hợp lệ');
        const name = req.body.name.trim();
        const profileId = asOid(req.body.paperProfileId);
        if (!name || !profileId) return fail(reply, 400, 'VALIDATION', 'Cần tên đợt và hồ sơ giấy hợp lệ');
        const requestHash = createHash('sha256').update(JSON.stringify([name, String(profileId)])).digest('hex');
        const scope = { tenantId, idempotencyKey };
        const replay = (doc) => doc.requestHash === requestHash
            ? reply.code(200).send(dto(doc))
            : fail(reply, 409, 'IDEMPOTENCY_CONFLICT', 'Khoá đã dùng cho đợt khác');
        const existing = await runs.findOne(scope);
        if (existing) return replay(existing);
        const profile = await profiles.findOne({ _id: profileId, tenantId });
        if (!profile?.verifiedAt) return fail(reply, 409, 'TEST_PRINT_REQUIRED', 'Cần hồ sơ giấy đã được xác nhận');
        const run = {
            ...scope, requestHash, name, paperProfile: frozenPaperProfile(profile),
            status: 'draft', jobIds: [], createdAt: new Date(),
        };
        try {
            const { insertedId } = await runs.insertOne(run);
            return reply.code(201).send(dto({ ...run, _id: insertedId }));
        } catch (err) {
            if (err.code !== 11000) throw err;
            return replay(await runs.findOne(scope));
        }
    });

    app.get(ROOT, {
        preHandler: requireUser,
        schema: {
            querystring: {
                type: 'object',
                properties: { limit: { type: 'integer', minimum: 1, maximum: 100 }, offset: { type: 'integer', minimum: 0 } },
            },
        },
    }, async (req) => {
        const scope = { tenantId: req.user.tenantId };
        const limit = req.query.limit || 20;
        const offset = req.query.offset || 0;
        const [docs, total] = await Promise.all([
            runs.find(scope).sort({ createdAt: -1, _id: -1 }).skip(offset).limit(limit).toArray(),
            runs.countDocuments(scope),
        ]);
        return { items: await Promise.all(docs.map(detail)), total, offset, limit };
    });

    app.get(ROOT + '/:id', { preHandler: requireUser }, async (req, reply) => {
        const run = await runs.findOne(filterFor(req));
        return run ? detail(run) : missing(reply);
    });

    app.post(ROOT + '/:id/:action', { preHandler: requireUser }, async (req, reply) => {
        const filter = filterFor(req);
        const run = await runs.findOne(filter);
        if (!run) return missing(reply);
        const action = req.params.action;
        const transitions = { start: ['draft'], pause: ['running'], resume: ['paused'], cancel: ['draft', 'running', 'paused'] };
        if (!Object.hasOwn(transitions, action)) return fail(reply, 400, 'BAD_ACTION', 'Không hỗ trợ thao tác này');
        const from = transitions[action];
        const status = { start: 'running', pause: 'paused', resume: 'running', cancel: 'cancelled' }[action];
        const condition = { ...filter, status: { $in: from } };
        if (action === 'start') condition['jobIds.0'] = { $exists: true };
        if (status === 'running') {
            const profile = await profiles.findOne({
                _id: asOid(run.paperProfile.id), tenantId: run.tenantId, rev: run.paperProfile.rev,
            });
            if (!profile?.verifiedAt) return fail(reply, 409, 'TEST_PRINT_REQUIRED', 'Cần hồ sơ giấy đã được xác nhận');
        }
        const { value } = await runs.findOneAndUpdate(condition, { $set: { status } }, { returnOriginal: false });
        if (!value && !(action === 'cancel' && run.status === 'cancelled')) return conflict(reply);
        if (status === 'cancelled') {
            await printJobs.updateMany(
                { tenantId: run.tenantId, runId: run._id, status: { $in: ['queued', 'claimed'] } },
                { $set: { status: 'cancelled', finishedAt: new Date() }, $unset: { claimToken: '', leaseUntil: '' } },
            );
        }
        return detail(value || run);
    });

    return {
        async claimable(tenantId) {
            const active = await runs.find({ tenantId, status: 'running' }, { projection: { jobIds: 1 } }).toArray();
            return active.flatMap((run) => run.jobIds);
        },
        async getDraft(tenantId, id) {
            return runs.findOne({ _id: id, tenantId, status: 'draft' }, { projection: { paperProfile: 1 } });
        },
        async attach(tenantId, runId, jobId) {
            const filter = { _id: runId, tenantId };
            const attached = await runs.updateOne({ ...filter, status: 'draft' }, { $addToSet: { jobIds: jobId } });
            if (attached.matchedCount || await runs.findOne({ ...filter, jobIds: jobId }, { projection: { _id: 1 } })) return true;
            await printJobs.updateOne({ _id: jobId, tenantId, status: 'queued' }, { $set: { status: 'cancelled', finishedAt: new Date() } });
            return false;
        },
        async status(tenantId, id) {
            const run = await runs.findOne({ _id: id, tenantId }, { projection: { status: 1 } });
            return run?.status;
        },
    };
}
