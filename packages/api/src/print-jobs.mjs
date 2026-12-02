import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { printJobDto } from './dto.mjs';
import { PAPER_NAMES } from './pdf.mjs';
import { frozenPaperProfile } from './paper-profiles.mjs';

const maxAttempts = 3;
const leaseMs = 120_000;
const copiesSchema = { type: 'integer', minimum: 1, maximum: 20 };
const printBody = {
    type: 'object',
    required: ['templateId', 'householdId'],
    additionalProperties: false,
    properties: {
        templateId: { type: 'integer' },
        householdId: { type: 'string', minLength: 1 },
        lang: { type: 'string', enum: ['qn', 'nom', 'songngu'] },
        paper: { type: 'string', enum: PAPER_NAMES },
        printer: { type: 'string', maxLength: 200 },
        copies: copiesSchema,
        paperProfileId: { type: 'string' },
        runId: { type: 'string' },
        calibrationPrint: { type: 'boolean' },
    },
};

const digest = (data) => createHash('sha256').update(data).digest('hex');
const history = (state, at, details = {}) => ({
    history: { $each: [{ state, at, ...details }], $slice: -32 },
});
const withoutContent = { projection: { snapshot: 0, snapshotJson: 0, frozenHtml: 0 } };
const clearClaim = { claimToken: '', leaseUntil: '' };

export function registerPrintJobs(app, { printJobs, profiles, printRuns, requireUser, fail, asOid, freeze, render, agentToken, agentTenant }) {
    const token = Buffer.from(agentToken);
    const requireAgent = async (req, reply) => {
        const given = Buffer.from(String(req.headers['x-agent-token'] || ''));
        if (!token.length || given.length !== token.length || !timingSafeEqual(given, token)) {
            return fail(reply, 401, 'UNAUTHENTICATED', 'Sai agent token');
        }
        const tenant = String(req.headers['x-agent-tenant'] || '');
        if (!tenant) return fail(reply, 400, 'AGENT_TENANT_REQUIRED', 'Thiếu header x-agent-tenant');
        if (agentTenant && tenant !== agentTenant) return fail(reply, 403, 'FORBIDDEN', 'Agent không phục vụ tenant này');
        req.agentTenant = tenant;
    };
    const requireAgentOrUser = (req, reply) => req.headers['x-agent-token'] ? requireAgent(req, reply) : requireUser(req, reply);
    const leaseFilter = (req, oid, status, now) => ({
        _id: oid,
        tenantId: req.agentTenant,
        claimedBy: String(req.headers['x-agent-id'] || ''),
        claimToken: String(req.headers['x-claim-token'] || ''),
        leaseUntil: { $gt: now },
        status,
    });
    const jobScope = (req, oid) => ({ _id: oid, tenantId: req.user.tenantId });
    const stateConflict = (reply) => fail(reply, 409, 'PRINT_STATE_CONFLICT', 'Job đã đổi trạng thái hoặc lượt nhận job đã hết hạn');

    // Job cũ không có token nhận có thể đã đi qua driver. Giữ lại để người vận hành đối soát.
    const sweep = async (tenantId) => {
        const now = new Date();
        const scope = tenantId ? { tenantId } : {};
        await printJobs.updateMany({
            ...scope,
            $or: [
                { status: 'spooling', leaseUntil: { $lte: now } },
                { status: 'claimed', leaseUntil: { $exists: false } },
            ],
        }, {
            $set: { status: 'spooled-unknown', finishedAt: now, error: 'Chưa thể xác nhận tình trạng bản in' },
            $unset: clearClaim,
            $push: history('spooled-unknown', now),
        });
        await printJobs.updateMany({
            ...scope, status: 'claimed', leaseUntil: { $lte: now }, attempts: { $gte: maxAttempts },
        }, {
            $set: { status: 'failed', error: 'Đã hết lượt thử trước khi gửi máy in', finishedAt: now },
            $unset: clearClaim,
            $push: history('failed', now),
        });
        await printJobs.updateMany({
            ...scope, status: 'claimed', leaseUntil: { $lte: now },
        }, {
            $set: { status: 'queued' },
            $unset: { ...clearClaim, claimedBy: '', claimedAt: '' },
            $push: history('queued', now),
        });
    };
    let timer;
    app.addHook('onReady', async () => {
        await printJobs.createIndex(
            { tenantId: 1, idempotencyKey: 1 },
            { unique: true, partialFilterExpression: { idempotencyKey: { $exists: true } } },
        );
        await printJobs.createIndex({ tenantId: 1, status: 1, createdAt: 1 });
        await printJobs.createIndex({ status: 1, leaseUntil: 1 });
        await sweep(agentTenant);
        timer = setInterval(() => sweep(agentTenant).catch((err) => app.log.error(err)), 30_000);
        timer.unref();
    });
    app.addHook('onClose', async () => clearInterval(timer));

    // Cùng một ý định gửi lại phải trả đúng job, kể cả snapshot hiện tại đã đổi.
    const enqueue = async (req, reply, intent, makeJob, keyRequired = false) => {
        const key = req.headers['idempotency-key'];
        if ((keyRequired || key !== undefined) && !/^[\w.-]{1,128}$/.test(key || '')) {
            return fail(reply, 400, 'BAD_IDEMPOTENCY_KEY', 'Idempotency-Key phải có 1–128 ký tự hợp lệ');
        }
        const tenantId = req.user.tenantId;
        const requestHash = digest(JSON.stringify(intent));
        const respond = async (job, status) => {
            if (job.requestHash && job.requestHash !== requestHash) {
                return fail(reply, 409, 'IDEMPOTENCY_CONFLICT', 'Khoá này đã được dùng cho một lệnh khác');
            }
            if (job.runId && !await printRuns.attach(tenantId, job.runId, job._id)) {
                return fail(reply, 409, 'PRINT_RUN_STATE', 'Đợt in đã chốt danh sách');
            }
            return reply.code(status).send(printJobDto(job));
        };
        if (key) {
            const existing = await printJobs.findOne({ tenantId, idempotencyKey: key }, withoutContent);
            if (existing) return respond(existing, 200);
        }

        try {
            const now = new Date();
            const doc = {
                ...await makeJob(),
                tenantId,
                ...(key ? { idempotencyKey: key, requestHash } : {}),
                createdBy: req.user.sub,
                createdAt: now,
                status: 'queued',
                attempts: 0,
                history: [{ state: 'queued', at: now, by: req.user.sub }],
            };
            const result = await printJobs.insertOne(doc);
            return respond({ ...doc, _id: result.insertedId }, 201);
        } catch (err) {
            if (err.code === 11000 && key) {
                const existing = await printJobs.findOne({ tenantId, idempotencyKey: key }, withoutContent);
                if (existing) return respond(existing, 200);
            }
            if (err.status) return fail(reply, err.status, err.code, err.message);
            throw err;
        }
    };

    app.post('/v1/print/jobs', { preHandler: requireUser, schema: { body: printBody } }, async (req, reply) => {
        const householdId = asOid(req.body.householdId);
        if (!householdId) return fail(reply, 400, 'BAD_ID', 'householdId không hợp lệ');
        const intent = {
            householdId: String(householdId),
            templateId: req.body.templateId,
            lang: req.body.lang || null,
            paper: req.body.paper || 'A3s',
            printer: (req.body.printer || '').trim(),
            copies: req.body.copies || 1,
            paperProfileId: req.body.paperProfileId || null,
            runId: req.body.runId || null,
            calibrationPrint: !!req.body.calibrationPrint,
        };
        return enqueue(req, reply, intent, async () => {
            const tenantId = req.user.tenantId;
            let paperProfile;
            const runId = intent.runId ? asOid(intent.runId) : null;
            if (intent.runId) {
                if (intent.calibrationPrint || intent.paperProfileId || !runId) {
                    throw Object.assign(new Error('Job theo đợt dùng hồ sơ giấy của đợt'), { status: 400, code: 'VALIDATION' });
                }
                const run = await printRuns.getDraft(tenantId, runId);
                if (!run) throw Object.assign(new Error('Đợt in đã chốt danh sách'), { status: 409, code: 'PRINT_RUN_STATE' });
                paperProfile = run.paperProfile;
            } else if (intent.paperProfileId || intent.calibrationPrint) {
                const _id = asOid(intent.paperProfileId);
                const profile = _id && await profiles.findOne({ _id, tenantId });
                if (!profile) throw Object.assign(new Error('Không tìm thấy hồ sơ giấy'), { status: 404, code: 'PAPER_PROFILE_NOT_FOUND' });
                if (intent.calibrationPrint ? intent.copies !== 1 : !profile.verifiedAt) {
                    throw Object.assign(new Error('Hồ sơ này cần một tờ in thử đã đối soát'), { status: 409, code: 'TEST_PRINT_REQUIRED' });
                }
                paperProfile = frozenPaperProfile(profile);
            }
            const snapshot = await freeze({ ...intent, householdId, tenantId, paper: paperProfile?.paper, preserveHtml: true });
            return {
                ...intent, ...snapshot, householdId, runId,
                ...(paperProfile ? { paperProfile, paper: paperProfile.paper, printer: paperProfile.printer } : {}),
            };
        }, !!(intent.paperProfileId || intent.runId));
    });

    app.get('/v1/print/jobs', { preHandler: requireUser }, async (req, reply) => {
        const limit = Math.max(1, Math.min(Number(req.query.limit) || 20, 100));
        const offset = Math.max(Number(req.query.offset) || 0, 0);
        const filter = { tenantId: req.user.tenantId };
        if (req.query.runId) {
            filter.runId = asOid(req.query.runId);
            if (!filter.runId) return fail(reply, 400, 'BAD_ID', 'runId không hợp lệ');
        }
        if (req.query.status) filter.status = String(req.query.status);
        if (req.query.householdId) {
            filter.householdId = asOid(req.query.householdId);
            if (!filter.householdId) return fail(reply, 400, 'BAD_ID', 'householdId không hợp lệ');
        }
        const [items, total] = await Promise.all([
            printJobs.find(filter, withoutContent)
                .sort({ createdAt: -1, _id: -1 }).skip(Math.floor(offset)).limit(Math.floor(limit)).toArray(),
            printJobs.countDocuments(filter),
        ]);
        return { items: items.map(printJobDto), total, limit, offset };
    });

    app.get('/v1/print/jobs/:id', { preHandler: requireUser }, async (req, reply) => {
        const oid = asOid(req.params.id);
        if (!oid) return fail(reply, 400, 'BAD_ID', 'id không hợp lệ');
        const job = await printJobs.findOne(jobScope(req, oid), withoutContent);
        return job ? printJobDto(job) : fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy job in');
    });

    app.post('/v1/print/agent/claim', { preHandler: requireAgent }, async (req, reply) => {
        const claimedBy = String(req.headers['x-agent-id'] || '');
        if (req.headers['x-agent-protocol'] !== '2' || !claimedBy || claimedBy.length > 128) {
            return fail(reply, 426, 'AGENT_UPGRADE_REQUIRED', 'Cập nhật print agent để nhận job có lease');
        }
        await sweep(req.agentTenant);
        const now = new Date();
        const candidates = await printRuns.claimable(req.agentTenant);
        const filter = {
            status: 'queued', tenantId: req.agentTenant,
            $or: [{ runId: null }, { _id: { $in: candidates } }],
        };
        if (req.headers['x-agent-printer']) {
            let printer;
            try {
                printer = decodeURIComponent(req.headers['x-agent-printer']);
            } catch {
                return fail(reply, 400, 'INVALID_PRINTER', 'Tên máy in không hợp lệ');
            }
            filter.$and = [{ $or: [{ printer }, { printer: { $in: [null, ''] } }] }];
        }
        const claimToken = randomUUID();
        const { value: job } = await printJobs.findOneAndUpdate(filter, {
            $set: { status: 'claimed', claimedBy, claimToken, claimedAt: now, leaseUntil: new Date(+now + leaseMs) },
            $inc: { attempts: 1 },
            $push: history('claimed', now, { by: claimedBy }),
        }, { sort: { createdAt: 1, _id: 1 }, returnOriginal: false, ...withoutContent });
        if (!job) return reply.code(204).send();
        if (job.runId) {
            const status = await printRuns.status(req.agentTenant, job.runId);
            if (status !== 'running') {
                const next = status === 'paused' ? 'queued' : 'cancelled';
                await printJobs.updateOne({ _id: job._id, claimToken, status: 'claimed' }, {
                    $set: { status: next },
                    $unset: { ...clearClaim, claimedBy: '', claimedAt: '' },
                    $inc: { attempts: -1 },
                    $push: history(next, new Date()),
                });
                return reply.code(204).send();
            }
        }
        return { ...printJobDto(job), claimToken };
    });

    app.post('/v1/print/jobs/:id/:operation', { preHandler: requireAgent }, async (req, reply) => {
        const oid = asOid(req.params.id);
        if (!oid) return fail(reply, 400, 'BAD_ID', 'id không hợp lệ');
        const now = new Date();
        const leaseUntil = new Date(+now + leaseMs);
        const operation = req.params.operation;
        const by = String(req.headers['x-agent-id'] || '');
        if (operation === 'heartbeat') {
            const filter = leaseFilter(req, oid, { $in: ['claimed', 'spooling'] }, now);
            const result = await printJobs.updateOne(filter, { $set: { leaseUntil } });
            if (!result.matchedCount) return stateConflict(reply);
            return { leaseUntil };
        }
        if (operation === 'spool') {
            const claimed = leaseFilter(req, oid, 'claimed', now);
            const job = await printJobs.findOne(claimed, { projection: { paperProfile: 1, calibrationPrint: 1, runId: 1 } });
            if (!job) return stateConflict(reply);
            if (job.runId && !['running', 'paused'].includes(await printRuns.status(req.agentTenant, job.runId))) {
                return stateConflict(reply);
            }
            if (!job.paperProfile) return fail(reply, 409, 'PAPER_PROFILE_REQUIRED', 'Job chưa có hồ sơ giấy để in vật lý');
            const profile = await profiles.findOne({
                _id: asOid(job.paperProfile.id), tenantId: req.agentTenant, rev: job.paperProfile.rev,
            }, { projection: { verifiedAt: 1 } });
            if (!profile || (!job.calibrationPrint && !profile.verifiedAt)) {
                return fail(reply, 409, 'TEST_PRINT_REQUIRED', 'Hồ sơ giấy cần được kiểm tra lại');
            }
            const result = await printJobs.updateOne(leaseFilter(req, oid, 'claimed', new Date()), {
                $set: { status: 'spooling', leaseUntil, spoolingAt: now },
                $push: history('spooling', now, { by }),
            });
            if (!result.matchedCount) return stateConflict(reply);
            return { leaseUntil };
        }
        return fail(reply, 404, 'NOT_FOUND', 'Không có thao tác này');
    });

    app.get('/v1/print/jobs/:id/pdf', { preHandler: requireAgentOrUser }, async (req, reply) => {
        const oid = asOid(req.params.id);
        if (!oid) return fail(reply, 400, 'BAD_ID', 'id không hợp lệ');
        const filter = req.agentTenant ? leaseFilter(req, oid, 'claimed', new Date()) : jobScope(req, oid);
        const job = await printJobs.findOne(filter);
        if (!job) return req.agentTenant ? stateConflict(reply) : fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy job in');
        try {
            const { pdf, widthMm, heightMm, paper } = await render(job);
            reply.header('x-vls-paper', `${paper} ${widthMm}x${heightMm}mm`);
            reply.header('x-vls-content-sha256', job.contentSha256 || '');
            return reply.type('application/pdf').send(pdf);
        } catch (err) {
            req.log.error(err);
            return fail(reply, err.status || 422, err.code || 'RENDER_FAILED', err.message);
        }
    });

    app.post('/v1/print/jobs/:id/result', {
        preHandler: requireAgent,
        schema: {
            body: {
                type: 'object', required: ['ok'], additionalProperties: false,
                properties: {
                    ok: { type: 'boolean' },
                    pages: { type: ['integer', 'null'], minimum: 1 },
                    error: { type: 'string', maxLength: 2000 },
                    dryRun: { type: 'boolean' },
                },
            },
        },
    }, async (req, reply) => {
        const oid = asOid(req.params.id);
        if (!oid) return fail(reply, 400, 'BAD_ID', 'id không hợp lệ');
        const now = new Date();
        const { ok, pages, dryRun = false } = req.body;
        const fromClaim = leaseFilter(req, oid, 'claimed', now);
        const fromSpool = { ...fromClaim, status: 'spooling' };
        // Sau khi trao quyền gửi lệnh tới driver, kể cả báo lỗi cũng cần đối soát.
        if (!dryRun) {
            const { value } = await printJobs.findOneAndUpdate(fromSpool, {
                $set: {
                    status: 'spooled-unknown', finishedAt: now, dryRun: false,
                    error: ok ? null : String(req.body.error || 'Chưa thể xác nhận tình trạng bản in'),
                },
                $unset: clearClaim,
                $push: history('spooled-unknown', now, { by: fromSpool.claimedBy }),
            }, { returnOriginal: false });
            if (value) return printJobDto(value);
        }
        if (ok && !dryRun) return stateConflict(reply);
        const status = ok ? 'simulated' : 'failed';
        const { value } = await printJobs.findOneAndUpdate(fromClaim, {
            $set: {
                status, finishedAt: now, dryRun,
                error: ok ? null : String(req.body.error || 'Không chuẩn bị được job in'),
                ...(pages ? { pages } : {}),
            },
            $unset: clearClaim,
            $push: history(status, now, { by: fromClaim.claimedBy }),
        }, { returnOriginal: false });
        return value ? printJobDto(value) : stateConflict(reply);
    });

    app.post('/v1/print/jobs/:id/cancel', { preHandler: requireUser }, async (req, reply) => {
        const oid = asOid(req.params.id);
        if (!oid) return fail(reply, 400, 'BAD_ID', 'id không hợp lệ');
        const now = new Date();
        const { value } = await printJobs.findOneAndUpdate({
            ...jobScope(req, oid), status: { $in: ['queued', 'claimed'] },
        }, {
            $set: { status: 'cancelled', finishedAt: now },
            $unset: clearClaim,
            $push: history('cancelled', now, { by: req.user.sub }),
        }, { returnOriginal: false });
        return value ? printJobDto(value) : stateConflict(reply);
    });

    app.post('/v1/print/jobs/:id/resolve', {
        preHandler: requireUser,
        schema: {
            body: {
                type: 'object', required: ['printed'], additionalProperties: false,
                properties: { printed: { type: 'boolean' } },
            },
        },
    }, async (req, reply) => {
        const oid = asOid(req.params.id);
        if (!oid) return fail(reply, 400, 'BAD_ID', 'id không hợp lệ');
        const now = new Date();
        const status = req.body.printed ? 'printed' : 'failed';
        const { value } = await printJobs.findOneAndUpdate({
            ...jobScope(req, oid), status: 'spooled-unknown',
        }, {
            $set: {
                status, resolvedAt: now, resolvedBy: req.user.sub,
                error: req.body.printed ? null : 'Đã xác nhận chưa có bản in',
            },
            $push: history(status, now, { by: req.user.sub }),
        }, { returnOriginal: false });
        return value ? printJobDto(value) : stateConflict(reply);
    });

    app.post('/v1/print/jobs/:id/reprint', {
        preHandler: requireUser,
        schema: { body: { type: 'object', additionalProperties: false, properties: { copies: copiesSchema } } },
    }, async (req, reply) => {
        const oid = asOid(req.params.id);
        if (!oid) return fail(reply, 400, 'BAD_ID', 'id không hợp lệ');
        const intent = { reprintOf: String(oid), copies: req.body.copies ?? null };
        return enqueue(req, reply, intent, async () => {
            const original = await printJobs.findOne(jobScope(req, oid));
            if (!original) throw Object.assign(new Error('Không tìm thấy job in'), { status: 404, code: 'NOT_FOUND' });
            if (!['printed', 'failed', 'simulated', 'cancelled'].includes(original.status) || !(original.snapshotJson || original.snapshot)) {
                throw Object.assign(new Error('Cần đối soát job trước khi tạo lệnh in lại'), { status: 409, code: 'PRINT_STATE_CONFLICT' });
            }
            const { householdId, templateId, lang, paper, printer, pages, snapshotJson, snapshot, frozenHtml, contentSha256, paperProfile } = original;
            if (paperProfile && !await profiles.findOne({
                tenantId: req.user.tenantId, _id: asOid(paperProfile.id), rev: paperProfile.rev, verifiedAt: { $ne: null },
            }, { projection: { _id: 1 } })) {
                throw Object.assign(new Error('Hồ sơ in cũ cần được kiểm tra lại'), { status: 409, code: 'TEST_PRINT_REQUIRED' });
            }
            return {
                householdId, templateId, lang, paper, printer, pages, contentSha256,
                ...(paperProfile ? { paperProfile } : {}),
                snapshotJson: snapshotJson || JSON.stringify(snapshot),
                ...(frozenHtml ? { frozenHtml } : {}),
                copies: req.body.copies ?? original.copies ?? 1,
                reprintOf: oid,
            };
        }, true);
    });
}
