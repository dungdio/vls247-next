/**
 * Fastify app: tách 3 lớp rõ ràng
 *   - route: HTTP contract + validation (JSON schema) + status code
 *   - service: logic nghiệp vụ (hàm nhỏ trong file này, không biết HTTP)
 *   - repo: truy vấn Mongo (collections truyền vào, luôn lọc tenantId)
 *
 * Không expose document thô: mọi response đi qua dto.mjs.
 */
import Fastify from 'fastify';
import jwt from '@fastify/jwt';
import cors from '@fastify/cors';
import mongoose from 'mongoose';
import crypto from 'node:crypto';

import { hashPassword, verifyPassword, passwordPolicy } from './password.mjs';
import { userDto, householdDto, personDto, templateDto, templateSetDto, templateRuleDto, printJobDto } from './dto.mjs';

const { ObjectId } = mongoose.mongo;

const DEFAULT_TENANT = process.env.VLS_DEFAULT_TENANT || 'legacy';
// Mặc định: mỗi tài khoản tự đăng ký = 1 tenant riêng ("mỗi thầy 1 dữ liệu riêng").
// VLS_SINGLE_TENANT=true thì mọi tài khoản dùng chung DEFAULT_TENANT (chế độ 1 thầy / dữ liệu migrate sẵn).
const SINGLE_TENANT = process.env.VLS_SINGLE_TENANT === 'true';
const LIMIT_DEFAULT = 20;
const LIMIT_MAX = 100;

const fail = (reply, status, code, message) => reply.code(status).send({ error: { code, message } });

const asOid = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : null);

export function buildApp({ db, engine, jwtSecret, logger = false, makePdf = null, agentToken = process.env.VLS_AGENT_TOKEN || '' } = {}) {
    if (!db) throw new Error('buildApp: thiếu db');
    if (!jwtSecret) throw new Error('buildApp: thiếu jwtSecret');

    const app = Fastify({ logger });
    const { users, households, persons, templates, templateRules, templateSets, templatePayloads, printJobs } = db.collections;

    app.register(cors, { origin: true });
    app.register(jwt, { secret: jwtSecret });

    app.setErrorHandler((err, req, reply) => {
        if (err.validation) return fail(reply, 400, 'VALIDATION', err.message);
        req.log.error(err);
        return fail(reply, err.statusCode && err.statusCode >= 400 ? err.statusCode : 500, 'INTERNAL', 'Lỗi hệ thống');
    });

    app.get('/health', async () => ({ ok: true, engine: !!engine, db: db.client.db().databaseName }));

    const authenticate = async (req, reply) => {
        try {
            await req.jwtVerify();
        } catch {
            return fail(reply, 401, 'UNAUTHENTICATED', 'Thiếu hoặc sai token');
        }
    };

    // ---------------- auth ----------------
    const credsSchema = {
        type: 'object',
        required: ['email', 'password'],
        additionalProperties: false,
        properties: {
            email: { type: 'string', format: 'email', maxLength: 200 },
            password: { type: 'string', minLength: passwordPolicy.minLength, maxLength: 200 },
        },
    };

    app.post('/v1/auth/register', { schema: { body: credsSchema } }, async (req, reply) => {
        const email = String(req.body.email).trim().toLowerCase();
        const exists = await users.findOne({ email });
        if (exists) return fail(reply, 409, 'EMAIL_TAKEN', 'Email đã được dùng');
        const doc = {
            email,
            passwordHash: await hashPassword(req.body.password),
            tenantId: SINGLE_TENANT ? DEFAULT_TENANT : `t_${new ObjectId().toHexString()}`,
            role: 'owner',
            createdAt: new Date(),
        };
        const { insertedId } = await users.insertOne(doc);
        doc._id = insertedId;
        const token = app.jwt.sign({ sub: String(insertedId), tenantId: doc.tenantId, role: doc.role });
        return reply.code(201).send({ token, user: userDto(doc) });
    });

    app.post('/v1/auth/login', { schema: { body: credsSchema } }, async (req, reply) => {
        const email = String(req.body.email).trim().toLowerCase();
        const user = await users.findOne({ email });
        const ok = user && await verifyPassword(req.body.password, user.passwordHash);
        if (!ok) return fail(reply, 401, 'BAD_CREDENTIALS', 'Sai email hoặc mật khẩu');
        const token = app.jwt.sign({ sub: String(user._id), tenantId: user.tenantId, role: user.role });
        return { token, user: userDto(user) };
    });

    app.get('/v1/me', { preHandler: authenticate }, async (req, reply) => {
        const user = await users.findOne({ _id: asOid(req.user.sub) });
        if (!user) return fail(reply, 401, 'UNAUTHENTICATED', 'Tài khoản không còn tồn tại');
        return { user: userDto(user) };
    });

    // ---------------- households ----------------
    app.get('/v1/households', { preHandler: authenticate }, async (req) => {
        const limit = Math.min(Number(req.query.limit) || LIMIT_DEFAULT, LIMIT_MAX);
        const offset = Math.max(Number(req.query.offset) || 0, 0);
        const q = (req.query.q || '').trim();
        const filter = { tenantId: req.user.tenantId };
        if (q) filter.name = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
        const [items, total] = await Promise.all([
            households.find(filter).sort({ updatedAt: -1 }).skip(offset).limit(limit).toArray(),
            households.countDocuments(filter),
        ]);
        return { items: items.map(householdDto), total, limit, offset };
    });

    const householdBody = {
        type: 'object',
        required: ['name'],
        additionalProperties: false,
        properties: {
            name: { type: 'string', minLength: 1, maxLength: 200 },
            address: { type: 'string', maxLength: 500 },
        },
    };

    app.post('/v1/households', { preHandler: authenticate, schema: { body: householdBody } }, async (req, reply) => {
        const now = new Date();
        const doc = {
            _id: new ObjectId(),
            tenantId: req.user.tenantId,
            name: req.body.name.trim(),
            address: (req.body.address || '').trim(),
            groupIds: [],
            active: true,
            personCount: 0,
            createdAt: now,
            updatedAt: now,
        };
        await households.insertOne(doc);
        return reply.code(201).send(householdDto(doc));
    });

    app.get('/v1/households/:id', { preHandler: authenticate }, async (req, reply) => {
        const _id = asOid(req.params.id);
        if (!_id) return fail(reply, 400, 'BAD_ID', 'id không hợp lệ');
        const doc = await households.findOne({ _id, tenantId: req.user.tenantId });
        if (!doc) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy hộ');
        return householdDto(doc);
    });

    app.patch('/v1/households/:id', { preHandler: authenticate, schema: { body: { ...householdBody, required: [] , properties: { ...householdBody.properties, active: { type: 'boolean' } } } } }, async (req, reply) => {
        const _id = asOid(req.params.id);
        if (!_id) return fail(reply, 400, 'BAD_ID', 'id không hợp lệ');
        const set = { updatedAt: new Date() };
        if (req.body.name !== undefined) set.name = req.body.name.trim();
        if (req.body.address !== undefined) set.address = req.body.address.trim();
        if (req.body.active !== undefined) set.active = req.body.active;
        const r = await households.findOneAndUpdate(
            { _id, tenantId: req.user.tenantId },
            { $set: set },
            { returnOriginal: false },
        );
        if (!r.value) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy hộ');
        return householdDto(r.value);
    });

    // Xoá mềm: dữ liệu sớ/tín chủ tham chiếu hộ nên không hard delete.
    app.delete('/v1/households/:id', { preHandler: authenticate }, async (req, reply) => {
        const _id = asOid(req.params.id);
        if (!_id) return fail(reply, 400, 'BAD_ID', 'id không hợp lệ');
        const r = await households.findOneAndUpdate(
            { _id, tenantId: req.user.tenantId },
            { $set: { active: false, updatedAt: new Date() } },
            { returnOriginal: false },
        );
        if (!r.value) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy hộ');
        return householdDto(r.value);
    });

    // ---------------- persons ----------------
    app.get('/v1/households/:id/persons', { preHandler: authenticate }, async (req, reply) => {
        const _id = asOid(req.params.id);
        if (!_id) return fail(reply, 400, 'BAD_ID', 'id không hợp lệ');
        const hh = await households.findOne({ _id, tenantId: req.user.tenantId }, { projection: { _id: 1 } });
        if (!hh) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy hộ');
        const items = await persons
            .find({ householdId: _id, tenantId: req.user.tenantId })
            .sort({ isHead: -1, nameRaw: 1 })
            .toArray();
        return { items: items.map(personDto), total: items.length };
    });

    const personBody = {
        type: 'object',
        required: ['nameRaw'],
        additionalProperties: false,
        properties: {
            nameRaw: { type: 'string', minLength: 1, maxLength: 200 },
            role: { type: 'string', maxLength: 100 },
            isHead: { type: 'boolean' },
            printable: { type: 'boolean' },
            name: {
                type: 'object',
                additionalProperties: false,
                properties: { qn: { type: 'string', maxLength: 200 }, nom: { type: 'string', maxLength: 200 } },
            },
        },
    };

    app.post('/v1/households/:id/persons', { preHandler: authenticate, schema: { body: personBody } }, async (req, reply) => {
        const _id = asOid(req.params.id);
        if (!_id) return fail(reply, 400, 'BAD_ID', 'id không hợp lệ');
        const hh = await households.findOne({ _id, tenantId: req.user.tenantId }, { projection: { _id: 1 } });
        if (!hh) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy hộ');
        const now = new Date();
        const doc = {
            _id: new ObjectId(),
            tenantId: req.user.tenantId,
            householdId: _id,
            nameRaw: req.body.nameRaw.trim(),
            name: { qn: (req.body.name && req.body.name.qn) || req.body.nameRaw.trim(), nom: (req.body.name && req.body.name.nom) || '' },
            role: req.body.role || '',
            isHead: !!req.body.isHead,
            printable: req.body.printable !== false,
            active: true,
            createdAt: now,
            updatedAt: now,
        };
        await persons.insertOne(doc);
        await households.updateOne({ _id }, { $inc: { personCount: 1 }, $set: { updatedAt: now } });
        return reply.code(201).send(personDto(doc));
    });

    // ---------------- templates ----------------
    app.get('/v1/templates', { preHandler: authenticate }, async (req) => {
        const limit = Math.min(Number(req.query.limit) || LIMIT_DEFAULT, LIMIT_MAX);
        const offset = Math.max(Number(req.query.offset) || 0, 0);
        const filter = { tenantId: req.user.tenantId };
        if (req.query.lang) filter.lang = String(req.query.lang);
        if (req.query.kind) filter.kind = String(req.query.kind);
        if (req.query.q) filter.name = { $regex: String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
        const [items, total] = await Promise.all([
            templates.find(filter).sort({ _id: 1 }).skip(offset).limit(limit).toArray(),
            templates.countDocuments(filter),
        ]);
        return { items: items.map(templateDto), total, limit, offset };
    });

    app.get('/v1/templates/:id', { preHandler: authenticate }, async (req, reply) => {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return fail(reply, 400, 'BAD_ID', 'id phải là số nguyên');
        const doc = await templates.findOne({ _id: id, tenantId: req.user.tenantId });
        if (!doc) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy mẫu sớ');
        return templateDto(doc);
    });

    // Liêm luật in của một mẫu (nhóm + tuỳ chọn). Trả đúng config gốc; mã hoá ổn định
    // cho form sửa sớ là việc của P2.3.
    app.get('/v1/templates/:id/rules', { preHandler: authenticate }, async (req, reply) => {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return fail(reply, 400, 'BAD_ID', 'id phải là số nguyên');
        const tpl = await templates.findOne({ _id: id, tenantId: req.user.tenantId }, { projection: { _id: 1 } });
        if (!tpl) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy mẫu sớ');
        const rule = await templateRules.findOne({ tenantId: req.user.tenantId, longSoId: id });
        if (!rule) return fail(reply, 404, 'NOT_FOUND', 'Mẫu sớ chưa có liêm luật');
        return templateRuleDto(rule);
    });

    // Payload template (bố cục ô chữ, ≈1,5 MB/doc) đọc từ render store. Chỉ trả sau khi
    // đã xác nhận template thuộc tenant -> không lộ mẫu của thầy khác.
    app.get('/v1/templates/:id/payload', { preHandler: authenticate }, async (req, reply) => {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return fail(reply, 400, 'BAD_ID', 'id phải là số nguyên');
        const tpl = await templates.findOne({ _id: id, tenantId: req.user.tenantId });
        if (!tpl) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy mẫu sớ');
        const payload = await templatePayloads.findOne(
            { _id: tpl._id },
            { projection: { template: 1, name: 1, lang: 1, kind: 1, shortUID: 1 } }
        );
        if (!payload) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy dữ liệu mẫu sớ');
        return {
            templateId: String(tpl._id),
            name: String(payload.name || ''),
            lang: String(payload.lang || ''),
            kind: String(payload.kind || ''),
            shortUID: String(payload.shortUID || ''),
            template: payload.template || null,
        };
    });

    // ---------------- bộ sớ ----------------
    app.get('/v1/template-sets', { preHandler: authenticate }, async (req) => {
        const limit = Math.min(Number(req.query.limit) || LIMIT_DEFAULT, LIMIT_MAX);
        const offset = Math.max(Number(req.query.offset) || 0, 0);
        const filter = { tenantId: req.user.tenantId };
        if (req.query.q) filter.name = { $regex: String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
        const [items, total] = await Promise.all([
            templateSets.find(filter).sort({ name: 1 }).skip(offset).limit(limit).toArray(),
            templateSets.countDocuments(filter),
        ]);
        return { items: items.map(templateSetDto), total, limit, offset };
    });

    app.get('/v1/template-sets/:id', { preHandler: authenticate }, async (req, reply) => {
        const oid = asOid(req.params.id);
        if (!oid) return fail(reply, 400, 'BAD_ID', 'id không hợp lệ');
        const set = await templateSets.findOne({ _id: oid, tenantId: req.user.tenantId });
        if (!set) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy bộ sớ');
        const members = await templates
            .find({ tenantId: req.user.tenantId, _id: { $in: set.templateIds || [] } })
            .sort({ _id: 1 })
            .toArray();
        return { ...templateSetDto(set), templates: members.map(templateDto) };
    });

    // ---------------- render ----------------
    app.post('/v1/render/preview', {
        preHandler: authenticate,
        schema: {
            body: {
                type: 'object',
                required: ['templateId', 'householdId'],
                additionalProperties: false,
                properties: {
                    templateId: { type: 'integer' },
                    householdId: { type: 'string', minLength: 1 },
                    lang: { type: 'string', enum: ['qn', 'nom', 'songngu'] },
                },
            },
        },
    }, async (req, reply) => {
        if (!engine) return fail(reply, 503, 'ENGINE_UNAVAILABLE', 'Engine chưa sẵn sàng');
        const tpl = await templates.findOne({ _id: req.body.templateId, tenantId: req.user.tenantId }, { projection: { _id: 1 } });
        if (!tpl) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy mẫu sớ');
        const _hh = asOid(req.body.householdId);
        if (!_hh) return fail(reply, 400, 'BAD_ID', 'householdId không hợp lệ');
        const hh = await households.findOne({ _id: _hh, tenantId: req.user.tenantId }, { projection: { _id: 1 } });
        if (!hh) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy hộ');

        // Engine bản cũ ném TypeError khi hộ chưa có tín chủ (đã đo: "Cannot set
        // properties of undefined (setting 'hoh')") -> chặn trước, trả lỗi có mã nghĩa.
        const personCount = await persons.countDocuments({ householdId: _hh, tenantId: req.user.tenantId, active: { $ne: false } });
        if (personCount === 0) return fail(reply, 422, 'HOUSEHOLD_EMPTY', 'Hộ chưa có tín chủ nào để in sớ');

        try {
            // Luồng mới: repository đọc DB -> snapshot dữ liệu thuần -> render core trên plain data.
            // Engine không còn nhận Document/Query của mongoose trong luồng này.
            const { output } = await engine.buildSnapshot({
                longsoId: req.body.templateId,
                familyId: req.body.householdId,
                lang: req.body.lang || undefined,
            });
            const out = output;
            const first = out.worships[0];
            const raw = first ? first.lshtml : null;
            const info = engine.describe(raw);
            return {
                templateId: req.body.templateId,
                householdId: req.body.householdId,
                lsname: out.lsname,
                lslang: out.lslang,
                kind: info.kind,
                htmlLength: info.htmlLength,
                html: engine.html ? engine.html(raw) : (typeof raw === 'string' ? raw : null),
            };
        } catch (err) {
            req.log.error(err);
            return fail(reply, 422, 'RENDER_FAILED', `Không render được: ${err.message}`);
        }
    });

    // Sinh PDF cho (tenant, template, hộ). Dùng chung cho /render/pdf và /print/jobs/:id/pdf.
    // Trả {pdf, pages, paper, widthMm, heightMm} hoặc ném lỗi có `.status/.code`.
    const buildPdf = async ({ tenantId, templateId, householdId, lang, paper = 'A3s' }) => {
        const err = (status, code, message) => Object.assign(new Error(message), { status, code });
        if (!engine) throw err(503, 'ENGINE_UNAVAILABLE', 'Engine chưa sẵn sàng');
        if (!makePdf) throw err(503, 'PDF_UNAVAILABLE', 'PDF renderer chưa sẵn sàng');
        const tpl = await templates.findOne({ _id: templateId, tenantId }, { projection: { _id: 1 } });
        if (!tpl) throw err(404, 'NOT_FOUND', 'Không tìm thấy mẫu sớ');
        const _hh = asOid(householdId);
        if (!_hh) throw err(400, 'BAD_ID', 'householdId không hợp lệ');
        const hh = await households.findOne({ _id: _hh, tenantId }, { projection: { _id: 1 } });
        if (!hh) throw err(404, 'NOT_FOUND', 'Không tìm thấy hộ');
        const personCount = await persons.countDocuments({ householdId: _hh, tenantId, active: { $ne: false } });
        if (personCount === 0) throw err(422, 'HOUSEHOLD_EMPTY', 'Hộ chưa có tín chủ nào để in sớ');

        const { output } = await engine.buildSnapshot({ longsoId: templateId, familyId: householdId, lang: lang || undefined });
        const parts = (output.worships || []).map(w => engine.html(w.lshtml)).filter(Boolean);
        if (!parts.length) throw err(422, 'RENDER_FAILED', 'Không có trang nào để in');
        const html = parts.join('<div style="page-break-before:always"></div>');
        const r = await makePdf(html, { paper });
        return { ...r, pages: parts.length };
    };

    // ---------------- PDF ----------------
    // Sinh PDF đúng khổ giấy in thật (A3s 470x300mm mặc định). Font Hán Nôm nhúng từ
    // thư mục font của bản cài (máy chủ không cài font).
    app.post('/v1/render/pdf', {
        preHandler: authenticate,
        schema: {
            body: {
                type: 'object',
                required: ['templateId', 'householdId'],
                additionalProperties: false,
                properties: {
                    templateId: { type: 'integer' },
                    householdId: { type: 'string', minLength: 1 },
                    lang: { type: 'string', enum: ['qn', 'nom', 'songngu'] },
                    paper: { type: 'string', enum: ['A4', 'A3', 'A3s', 'long', 'super_long', 'A2'] },
                },
            },
        },
    }, async (req, reply) => {
        try {
            const { pdf, widthMm, heightMm, paper, pages } = await buildPdf({
                tenantId: req.user.tenantId,
                templateId: req.body.templateId,
                householdId: req.body.householdId,
                lang: req.body.lang,
                paper: req.body.paper || 'A3s',
            });
            reply.header('content-type', 'application/pdf');
            reply.header('x-vls-paper', `${paper} ${widthMm}x${heightMm}mm`);
            reply.header('x-vls-pages', String(pages));
            reply.header('content-disposition', `inline; filename="so-${req.body.templateId}-${req.body.householdId}.pdf"`);
            return reply.send(pdf);
        } catch (e) {
            req.log.error(e);
            return fail(reply, e.status || 422, e.code || 'RENDER_FAILED', e.message);
        }
    });

    // ---------------- print jobs ----------------
    // Agent xác thực bằng token riêng (header x-agent-token), KHÔNG dùng JWT người dùng.
    const requireAgent = async (req, reply) => {
        const given = String(req.headers['x-agent-token'] || '');
        if (!agentToken || given.length !== agentToken.length) return fail(reply, 401, 'UNAUTHENTICATED', 'Sai agent token');
        const a = Buffer.from(given);
        const b = Buffer.from(agentToken);
        if (!crypto.timingSafeEqual(a, b)) return fail(reply, 401, 'UNAUTHENTICATED', 'Sai agent token');
    };

    app.post('/v1/print/jobs', {
        preHandler: authenticate,
        schema: {
            body: {
                type: 'object',
                required: ['templateId', 'householdId'],
                additionalProperties: false,
                properties: {
                    templateId: { type: 'integer' },
                    householdId: { type: 'string', minLength: 1 },
                    lang: { type: 'string', enum: ['qn', 'nom', 'songngu'] },
                    paper: { type: 'string', enum: ['A4', 'A3', 'A3s', 'long', 'super_long', 'A2'] },
                    printer: { type: 'string', maxLength: 200 },
                },
            },
        },
    }, async (req, reply) => {
        const tenantId = req.user.tenantId;
        const tpl = await templates.findOne({ _id: req.body.templateId, tenantId }, { projection: { _id: 1 } });
        if (!tpl) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy mẫu sớ');
        const _hh = asOid(req.body.householdId);
        if (!_hh) return fail(reply, 400, 'BAD_ID', 'householdId không hợp lệ');
        const hh = await households.findOne({ _id: _hh, tenantId }, { projection: { _id: 1 } });
        if (!hh) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy hộ');
        const personCount = await persons.countDocuments({ householdId: _hh, tenantId, active: { $ne: false } });
        if (personCount === 0) return fail(reply, 422, 'HOUSEHOLD_EMPTY', 'Hộ chưa có tín chủ nào để in sớ');

        const doc = {
            tenantId,
            templateId: req.body.templateId,
            householdId: _hh,
            lang: req.body.lang || null,
            paper: req.body.paper || 'A3s',
            printer: req.body.printer || '',
            status: 'queued',
            createdAt: new Date(),
        };
        const { insertedId } = await printJobs.insertOne(doc);
        return reply.code(201).send(printJobDto({ ...doc, _id: insertedId }));
    });

    app.get('/v1/print/jobs', { preHandler: authenticate }, async (req) => {
        const limit = Math.min(Number(req.query.limit) || LIMIT_DEFAULT, LIMIT_MAX);
        const offset = Math.max(Number(req.query.offset) || 0, 0);
        const filter = { tenantId: req.user.tenantId };
        if (req.query.status) filter.status = String(req.query.status);
        const [items, total] = await Promise.all([
            printJobs.find(filter).sort({ createdAt: -1 }).skip(offset).limit(limit).toArray(),
            printJobs.countDocuments(filter),
        ]);
        return { items: items.map(printJobDto), total, limit, offset };
    });

    app.get('/v1/print/jobs/:id', { preHandler: authenticate }, async (req, reply) => {
        const oid = asOid(req.params.id);
        if (!oid) return fail(reply, 400, 'BAD_ID', 'id không hợp lệ');
        const job = await printJobs.findOne({ _id: oid, tenantId: req.user.tenantId });
        if (!job) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy job in');
        return printJobDto(job);
    });

    // Claim nguyên tử: chỉ 1 agent lấy được 1 job (findOneAndUpdate có sort theo thời gian).
    app.post('/v1/print/agent/claim', { preHandler: requireAgent }, async (req, reply) => {
        const res = await printJobs.findOneAndUpdate(
            { status: 'queued' },
            { $set: { status: 'claimed', claimedBy: String(req.headers['x-agent-id'] || 'agent'), claimedAt: new Date() } },
            { sort: { createdAt: 1 }, returnOriginal: false }
        );
        const job = res && (res.value || res);
        if (!job || !job._id) return reply.code(204).send();
        return printJobDto(job);
    });

    app.get('/v1/print/jobs/:id/pdf', { preHandler: requireAgent }, async (req, reply) => {
        const oid = asOid(req.params.id);
        if (!oid) return fail(reply, 400, 'BAD_ID', 'id không hợp lệ');
        const job = await printJobs.findOne({ _id: oid });
        if (!job) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy job in');
        try {
            const { pdf, widthMm, heightMm, paper, pages } = await buildPdf({
                tenantId: job.tenantId,
                templateId: job.templateId,
                householdId: String(job.householdId),
                lang: job.lang || undefined,
                paper: job.paper,
            });
            if (job.status === 'claimed') {
                await printJobs.updateOne({ _id: oid }, { $set: { pages } });
            }
            reply.header('content-type', 'application/pdf');
            reply.header('x-vls-paper', `${paper} ${widthMm}x${heightMm}mm`);
            return reply.send(pdf);
        } catch (e) {
            req.log.error(e);
            return fail(reply, e.status || 422, e.code || 'RENDER_FAILED', e.message);
        }
    });

    app.post('/v1/print/jobs/:id/result', {
        preHandler: requireAgent,
        schema: {
            body: {
                type: 'object',
                required: ['ok'],
                additionalProperties: false,
                properties: {
                    ok: { type: 'boolean' },
                    pages: { type: ['integer', 'null'] },
                    error: { type: 'string', maxLength: 2000 },
                    dryRun: { type: 'boolean' },
                },
            },
        },
    }, async (req, reply) => {
        const oid = asOid(req.params.id);
        if (!oid) return fail(reply, 400, 'BAD_ID', 'id không hợp lệ');
        const ok = req.body.ok;
        const res = await printJobs.findOneAndUpdate(
            { _id: oid },
            {
                $set: {
                    status: ok ? 'printed' : 'failed',
                    pages: req.body.pages === undefined ? null : req.body.pages,
                    error: ok ? null : String(req.body.error || 'in thất bại'),
                    dryRun: !!req.body.dryRun,
                    finishedAt: new Date(),
                },
            },
            { returnOriginal: false }
        );
        const job = res && (res.value || res);
        if (!job || !job._id) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy job in');
        return printJobDto(job);
    });

    return app;
}
