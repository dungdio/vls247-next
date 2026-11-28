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
import { userDto, householdDto, templateDto, templateSetDto, templateRuleDto, printJobDto } from './dto.mjs';
import { createLegacyRepo } from './legacy.mjs';
import { createBatchQueue } from './batches.mjs';

const { ObjectId } = mongoose.mongo;

const DEFAULT_TENANT = process.env.VLS_DEFAULT_TENANT || 'legacy';
// Mặc định: mỗi tài khoản tự đăng ký = 1 tenant riêng ("mỗi thầy 1 dữ liệu riêng").
// VLS_SINGLE_TENANT=true thì mọi tài khoản dùng chung DEFAULT_TENANT (chế độ 1 thầy / dữ liệu migrate sẵn).
const SINGLE_TENANT = process.env.VLS_SINGLE_TENANT === 'true';
// UAT mở ra Internet: chỉ email trong danh sách mới đăng ký/đăng nhập được.
// Rỗng = không giới hạn (dùng cho dev/LAN). Đặt qua VLS_ALLOWED_EMAILS="a@x,b@y".
const ALLOWED_EMAILS = new Set(
    String(process.env.VLS_ALLOWED_EMAILS || '')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
);
const emailAllowed = (email) => ALLOWED_EMAILS.size === 0 || ALLOWED_EMAILS.has(email);
const LIMIT_DEFAULT = 20;
const LIMIT_MAX = 100;
const LIMIT_IDS = 5000;

const fail = (reply, status, code, message) => reply.code(status).send({ error: { code, message } });

const asOid = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : null);

// Thư viện lòng sớ / liêm luật / bộ sớ được migrate 1 lần từ bản gốc và là dữ liệu tham chiếu
// dùng chung: mọi tenant đọc được thư viện của tenant gốc, nhưng vẫn có thể có bản riêng của mình.
const libraryScope = (tenantId) =>
    tenantId === DEFAULT_TENANT ? { tenantId } : { $or: [{ tenantId }, { tenantId: DEFAULT_TENANT }] };

export function buildApp({ db, engine, jwtSecret, logger = false, makePdf = null, agentToken = process.env.VLS_AGENT_TOKEN || '', dataDir = process.env.VLS_DATA_DIR || 'data' } = {}) {
    if (!db) throw new Error('buildApp: thiếu db');
    if (!jwtSecret) throw new Error('buildApp: thiếu jwtSecret');

    const app = Fastify({ logger });
    const { users, households, templates, templateRules, templateSets, templatePayloads, printJobs } = db.collections;
    // Dữ liệu nguồn (tín chủ/địa chỉ/cung) nằm trong render store — engine đọc chính các
    // collection này, nên ghi ở đây thì preview/PDF thấy ngay (không có bản sao thứ hai).
    const repo = createLegacyRepo(db.db);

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
        if (!emailAllowed(email)) return fail(reply, 403, 'EMAIL_NOT_ALLOWED', 'Email này không nằm trong danh sách được phép truy cập');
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
        if (!emailAllowed(email)) return fail(reply, 403, 'EMAIL_NOT_ALLOWED', 'Email này không nằm trong danh sách được phép truy cập');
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
    // D1: sort/filter phía server để danh sách hộ dùng được với dữ liệu lớn.
    // `idsOnly=1` trả về danh sách id của TOÀN BỘ kết quả lọc (không chỉ trang hiện tại)
    // — cần cho "chọn tất cả kết quả" ở UI.
    const HOUSEHOLD_SORTS = {
        name: { key: { name: 1 }, collation: { locale: 'vi', strength: 1 } },
        updated: { key: { updatedAt: -1 } },
        created: { key: { createdAt: -1 } },
        persons: { key: { personCount: -1, name: 1 } },
    };

    app.get('/v1/households', { preHandler: authenticate }, async (req) => {
        const limit = Math.min(Number(req.query.limit) || LIMIT_DEFAULT, LIMIT_MAX);
        const offset = Math.max(Number(req.query.offset) || 0, 0);
        const q = String(req.query.q || '').trim();
        const filter = { tenantId: req.user.tenantId, active: { $ne: false } };
        if (q) {
            const rx = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            filter.$or = [
                { name: { $regex: rx, $options: 'i' } },
                { address: { $regex: rx, $options: 'i' } },
            ];
        }
        if (req.query.hasPersons === '1') filter.personCount = { $gt: 0 };
        if (req.query.hasPersons === '0') filter.$and = [{ $or: [{ personCount: { $exists: false } }, { personCount: 0 }] }];
        if (req.query.minPersons) filter.personCount = { $gte: Number(req.query.minPersons) || 0 };
        // Xem/xử lý một tập hộ cụ thể (chọn nhiều ở UI), giữ nguyên thứ tự không quan trọng.
        if (req.query.ids) {
            const ids = String(req.query.ids)
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
                .slice(0, 500)
                .map((s) => asOid(s))
                .filter(Boolean);
            filter._id = { $in: ids };
        }

        const sortName = String(req.query.sort || 'updated');
        const dir = req.query.dir === 'asc' ? 1 : req.query.dir === 'desc' ? -1 : null;
        const spec = HOUSEHOLD_SORTS[sortName] || HOUSEHOLD_SORTS.updated;
        const sortKey = { ...spec.key };
        if (dir) for (const k of Object.keys(sortKey)) sortKey[k] = dir;
        const findOpts = spec.collation ? { collation: spec.collation } : {};

        if (req.query.idsOnly === '1') {
            const docs = await households
                .find(filter, { projection: { _id: 1 }, ...findOpts })
                .sort(sortKey)
                .limit(LIMIT_IDS)
                .toArray();
            const total = await households.countDocuments(filter);
            return { ids: docs.map((d) => String(d._id)), total, truncated: total > docs.length };
        }

        const [items, total] = await Promise.all([
            households.find(filter, findOpts).sort(sortKey).skip(offset).limit(limit).toArray(),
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
        // Hộ phải có doc khách hàng trong render store, nếu không engine không có `giaQuyen`
        // để dựng sớ (đã đo: destructure null -> render lỗi).
        const legacyId = await repo.ensureLegacyHousehold(doc);
        await households.updateOne({ _id: doc._id }, { $set: { legacyId } });
        doc.legacyId = legacyId;
        return reply.code(201).send(householdDto(doc));
    });

    app.get('/v1/households/:id', { preHandler: authenticate }, async (req, reply) => {
        const _id = asOid(req.params.id);
        if (!_id) return fail(reply, 400, 'BAD_ID', 'id không hợp lệ');
        const doc = await households.findOne({ _id, tenantId: req.user.tenantId });
        if (!doc) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy hộ');
        // `common` là tiền mã / kinh chung của hộ — nằm trong doc khách hàng của render store.
        return { ...householdDto(doc), common: await repo.commonOf(doc) };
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
        // Tên hộ (§ hoCung) và địa chỉ hiển thị nằm trong doc khách hàng của render store;
        // không đồng bộ thì sớ vẫn in tên cũ dù người dùng đã sửa hộ.
        if ((set.name !== undefined || set.address !== undefined) && r.value.legacyId) {
            const legacySet = {};
            if (set.name !== undefined) legacySet.hoCung = set.name;
            if (set.address !== undefined) legacySet.address = set.address;
            await repo.patchLegacyHousehold(r.value.legacyId, legacySet);
        }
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

    // ---------------- dùng chung cho route con của hộ ----------------
    // Hộ phải được xác định TRƯỚC mọi thao tác; tenant lấy từ token, không bao giờ từ client.
    const loadHousehold = async (req, reply, id) => {
        const _id = asOid(id);
        if (!_id) { fail(reply, 400, 'BAD_ID', 'id không hợp lệ'); return null; }
        const hh = await households.findOne({ _id, tenantId: req.user.tenantId });
        if (!hh) { fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy hộ'); return null; }
        return hh;
    };

    // Kết quả repo -> HTTP. 409 trả kèm `current` để editor hiện bản mới nhất thay vì ghi đè.
    const sendRepo = (reply, r, ok) => {
        if (r.status >= 400) {
            const body = { error: { code: r.code, message: r.message } };
            if (r.current !== undefined) body.current = r.current;
            return reply.code(r.status).send(body);
        }
        return reply.code(r.status === 201 ? 201 : 200).send(ok(r));
    };

    // ---------------- persons (tín chủ — ghi vào render store) ----------------
    const refId = { type: ['string', 'null'], maxLength: 40 };
    const dobSchema = {
        type: 'object',
        additionalProperties: false,
        properties: {
            day: { type: 'string', maxLength: 2 },
            month: { type: 'string', maxLength: 2 },
            year: { type: 'string', maxLength: 4 },
        },
    };
    /**
     * Form gốc chỉ có MỘT ô "Họ tên" (cột HOTEN, `NewTabTinChu/config.js:37-42`).
     * Client gửi `fullName`; tách họ/đệm/tên do engine làm, cùng luật với bản gốc.
     */
    const normalizePersonName = (body) => {
        if (!body || !Object.prototype.hasOwnProperty.call(body, 'fullName')) return body;
        const fullNameText = String(body.fullName || '').trim();
        const out = { ...body };
        delete out.fullName;
        if (fullNameText) {
            out.properName = engine.parseFullName(fullNameText);
            out.nameRaw = fullNameText;
        }
        return out;
    };

    const personBody = {
        type: 'object',
        additionalProperties: false,
        properties: {
            // form gốc: MỘT ô "Họ tên" — tách họ/đệm/tên do engine quyết định
            fullName: { type: 'string', maxLength: 200 },
            properName: {
                type: 'object',
                additionalProperties: false,
                properties: {
                    surname: { type: 'string', maxLength: 60 },
                    midname: { type: 'string', maxLength: 120 },
                    lastname: { type: 'string', maxLength: 60 },
                },
            },
            nameRaw: { type: 'string', maxLength: 200 },
            dob: dobSchema,
            vaiTro: { type: 'string', maxLength: 40 },
            tuoiChuoc: { type: 'integer', minimum: 0, maximum: 200 },
            printable: { type: 'boolean' },
            isHead: { type: 'boolean' },
            gioiTinhId: refId,
            xungHoId: refId,
            phapDanhId: refId,
            ngachSoRiengId: refId,
        },
    };

    app.get('/v1/households/:id/persons', { preHandler: authenticate }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        const items = await repo.listPersons(hh);
        // ?astro=1: thêm sao/hạn/bát quái. Tính bằng chính ba hàm engine dùng khi render sớ,
        // nên con số trên tab Tín chủ không thể lệch với tờ sớ in ra.
        const wantAstro = req.query && (req.query.astro === '1' || req.query.astro === 'true');
        if (wantAstro && engine && engine.astro) {
            const astros = await Promise.all(items.map((p) => engine.astro(p.id).catch(() => null)));
            items.forEach((p, i) => { p.astro = astros[i] || null; });
        }
        return { items, total: items.length };
    });

    app.post('/v1/households/:id/persons', { preHandler: authenticate, schema: { body: personBody } }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        const body = normalizePersonName(req.body);
        const pn = body.properName || {};
        if (!String(pn.lastname || '').trim() && !String(body.nameRaw || '').trim()) {
            return fail(reply, 400, 'VALIDATION', 'Cần tên (fullName, properName.lastname hoặc nameRaw)');
        }
        const person = await repo.createPerson(hh, body);
        // Đếm lại từ render store: personCount là số tín chủ engine thực sự đưa vào sớ
        // (printable+active), nên phải lấy cùng nguồn, không tự $inc.
        const personCount = await repo.countPersons(hh);
        await households.updateOne({ _id: hh._id }, { $set: { personCount, updatedAt: new Date() } });
        return reply.code(201).send(person);
    });

    app.patch('/v1/persons/:id', {
        preHandler: authenticate,
        schema: {
            body: {
                ...personBody,
                required: ['rev'],
                properties: { ...personBody.properties, rev: { type: 'integer', minimum: 0 } },
            },
        },
    }, async (req, reply) => {
        const hid = await repo.ownerOfPerson(req.params.id);
        if (!hid) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy tín chủ');
        // Quyền: hộ sở hữu tín chủ phải thuộc tenant trong token (không tin id client gửi).
        const hh = await households.findOne({ legacyId: hid, tenantId: req.user.tenantId });
        if (!hh) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy tín chủ');
        const r = await repo.patchPerson(hh, req.params.id, normalizePersonName(req.body));
        await households.updateOne({ _id: hh._id }, { $set: { updatedAt: new Date() } });
        return sendRepo(reply, r, ({ person }) => person);
    });

    app.delete('/v1/persons/:id', {
        preHandler: authenticate,
        schema: {
            querystring: {
                type: 'object',
                additionalProperties: false,
                properties: {
                    rev: { type: 'integer', minimum: 0 },
                    force: { type: 'boolean' },
                },
            },
        },
    }, async (req, reply) => {
        const hid = await repo.ownerOfPerson(req.params.id);
        if (!hid) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy tín chủ');
        const hh = await households.findOne({ legacyId: hid, tenantId: req.user.tenantId });
        if (!hh) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy tín chủ');
        const r = await repo.deletePerson(hh, req.params.id, req.query.rev || 0, req.query.force === true);
        if (r.status === 200) {
            const personCount = await repo.countPersons(hh);
            await households.updateOne({ _id: hh._id }, { $set: { personCount, updatedAt: new Date() } });
        }
        return sendRepo(reply, r, (x) => x);
    });

    // ---------------- addresses (địa chỉ cúng) ----------------
    const addressBody = {
        type: 'object',
        additionalProperties: false,
        properties: {
            rows: {
                type: 'array',
                maxItems: 5,
                items: {
                    type: 'object',
                    additionalProperties: false,
                    properties: {
                        dvhc: { type: 'string', maxLength: 60 },
                        diaChi: { type: 'string', maxLength: 200 },
                    },
                },
            },
            yNghe: { type: 'string', maxLength: 100 },
            printable: { type: 'boolean' },
        },
    };

    app.get('/v1/households/:id/addresses', { preHandler: authenticate }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        const items = await repo.listAddresses(hh);
        return { items, total: items.length };
    });

    app.post('/v1/households/:id/addresses', { preHandler: authenticate, schema: { body: addressBody } }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        const hasRow = (req.body.rows || []).some((r) => String(r.diaChi || '').trim());
        if (!hasRow) return fail(reply, 400, 'VALIDATION', 'Địa chỉ phải có ít nhất một dòng có giá trị');
        const address = await repo.createAddress(hh, req.body);
        return reply.code(201).send(address);
    });

    app.patch('/v1/addresses/:id', {
        preHandler: authenticate,
        schema: {
            body: {
                ...addressBody,
                required: ['rev'],
                properties: { ...addressBody.properties, rev: { type: 'integer', minimum: 0 } },
            },
        },
    }, async (req, reply) => {
        const hid = await repo.ownerOfAddress(req.params.id);
        if (!hid) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy địa chỉ');
        const hh = await households.findOne({ legacyId: hid, tenantId: req.user.tenantId });
        if (!hh) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy địa chỉ');
        const r = await repo.patchAddress(hh, req.params.id, req.body);
        return sendRepo(reply, r, ({ address }) => address);
    });

    app.delete('/v1/addresses/:id', {
        preHandler: authenticate,
        schema: {
            querystring: {
                type: 'object',
                additionalProperties: false,
                properties: { rev: { type: 'integer', minimum: 0 }, force: { type: 'boolean' } },
            },
        },
    }, async (req, reply) => {
        const hid = await repo.ownerOfAddress(req.params.id);
        if (!hid) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy địa chỉ');
        const hh = await households.findOne({ legacyId: hid, tenantId: req.user.tenantId });
        if (!hh) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy địa chỉ');
        const r = await repo.deleteAddress(hh, req.params.id, req.query.rev || 0, req.query.force === true);
        return sendRepo(reply, r, (x) => x);
    });

    // ---------------- ceremony (cung: ngày/giờ/nơi cúng) ----------------
    app.get('/v1/households/:id/ceremony', { preHandler: authenticate }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        return repo.getCeremony(hh);
    });

    app.put('/v1/households/:id/ceremony', {
        preHandler: authenticate,
        schema: {
            body: {
                type: 'object',
                additionalProperties: false,
                properties: {
                    ngayCung: { type: 'string', maxLength: 10 },
                    gioCung: { type: 'string', maxLength: 40 },
                    noiCungId: refId,
                    tuanCungId: refId,
                    ngachSoIds: { type: 'array', maxItems: 2, items: { type: ['string', 'null'], maxLength: 40 } },
                    rev: { type: 'integer', minimum: 0 },
                },
            },
        },
    }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        const r = await repo.putCeremony(hh, req.body);
        return sendRepo(reply, r, ({ ceremony }) => ceremony);
    });

    // ---------------- thông tin chung + chính tiến + gia tiên ----------------
    // Cùng nguồn với sớ: ghi thẳng vào render store, hộ sở hữu qua `hoGiaDinh`.
    const amountField = { type: 'integer', minimum: 0, maximum: 999 };
    const tienMaSchema = { type: 'object', additionalProperties: false, properties: { amount: amountField, tenMaId: refId, donviMaId: refId } };
    const kinhSchema = { type: 'object', additionalProperties: false, properties: { amount: amountField, kinhTriTungId: refId } };
    const anTangSchema = {
        type: 'object',
        additionalProperties: false,
        properties: { dvhc: { type: 'string', maxLength: 200 }, diaChi: { type: 'string', maxLength: 300 }, flipFlags: { type: 'boolean' } },
    };
    const properNameBody = {
        type: 'object',
        additionalProperties: false,
        properties: {
            surname: { type: 'string', maxLength: 60 },
            midname: { type: 'string', maxLength: 120 },
            lastname: { type: 'string', maxLength: 60 },
        },
    };
    const riteCommon = {
        properName: properNameBody,
        xungHoId: refId,
        anTang: { type: 'array', maxItems: 20, items: anTangSchema },
        tienMa: { type: 'array', maxItems: 20, items: tienMaSchema },
        kinh: { type: 'array', maxItems: 20, items: kinhSchema },
        printable: { type: 'boolean' },
        rev: { type: 'integer', minimum: 0 },
    };

    app.get('/v1/households/:id/common', { preHandler: authenticate }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        return repo.commonOf(hh);
    });

    app.put('/v1/households/:id/common', {
        preHandler: authenticate,
        schema: {
            body: {
                type: 'object',
                additionalProperties: false,
                properties: {
                    tienMaChung: { type: 'array', maxItems: 20, items: tienMaSchema },
                    kinhChung: { type: 'array', maxItems: 20, items: kinhSchema },
                },
            },
        },
    }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        return repo.putCommon(hh, req.body);
    });

    app.get('/v1/households/:id/chinh-tien', { preHandler: authenticate }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        const items = await repo.listChinhTien(hh);
        return { items, total: items.length };
    });

    app.post('/v1/households/:id/chinh-tien', {
        preHandler: authenticate,
        schema: {
            body: {
                type: 'object',
                additionalProperties: false,
                properties: {
                    ...riteCommon,
                    nguoiDungCungId: refId,
                    tuanCungId: refId,
                    yearOfBirth: { type: 'integer', minimum: 0, maximum: 2200 },
                    yearOfDeath: { type: 'integer', minimum: 0, maximum: 2200 },
                    monthOfDeath: { type: 'integer', minimum: 0, maximum: 12 },
                    dayOfDeath: { type: 'integer', minimum: 0, maximum: 31 },
                    hourOfDeath: { type: 'string', maxLength: 20 },
                },
            },
        },
    }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        const r = await repo.addChinhTien(hh, req.body);
        return sendRepo(reply, r, ({ item }) => item);
    });

    app.patch('/v1/households/:id/chinh-tien/:rid', {
        preHandler: authenticate,
        schema: {
            body: {
                type: 'object',
                additionalProperties: false,
                properties: {
                    ...riteCommon,
                    nguoiDungCungId: refId,
                    tuanCungId: refId,
                    yearOfBirth: { type: 'integer', minimum: 0, maximum: 2200 },
                    yearOfDeath: { type: 'integer', minimum: 0, maximum: 2200 },
                    monthOfDeath: { type: 'integer', minimum: 0, maximum: 12 },
                    dayOfDeath: { type: 'integer', minimum: 0, maximum: 31 },
                    hourOfDeath: { type: 'string', maxLength: 20 },
                },
            },
        },
    }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        const r = await repo.editChinhTien(hh, req.params.rid, req.body);
        return sendRepo(reply, r, ({ item }) => item);
    });

    app.delete('/v1/households/:id/chinh-tien/:rid', {
        preHandler: authenticate,
        schema: { querystring: { type: 'object', properties: { rev: { type: 'integer', minimum: 0 }, force: { type: 'boolean' } } } },
    }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        const r = await repo.removeChinhTien(hh, req.params.rid, { rev: req.query.rev || 0, force: req.query.force === true });
        return sendRepo(reply, r, (x) => x);
    });

    app.get('/v1/households/:id/gia-tien', { preHandler: authenticate }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        const items = await repo.listGiaTien(hh);
        return { items, total: items.length };
    });

    app.post('/v1/households/:id/gia-tien', {
        preHandler: authenticate,
        schema: {
            body: {
                type: 'object',
                additionalProperties: false,
                properties: { ...riteCommon, dateOfDeath: { type: 'string', maxLength: 10 } },
            },
        },
    }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        const r = await repo.addGiaTien(hh, req.body);
        return sendRepo(reply, r, ({ item }) => item);
    });

    app.patch('/v1/households/:id/gia-tien/:rid', {
        preHandler: authenticate,
        schema: {
            body: {
                type: 'object',
                additionalProperties: false,
                properties: { ...riteCommon, dateOfDeath: { type: 'string', maxLength: 10 } },
            },
        },
    }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        const r = await repo.editGiaTien(hh, req.params.rid, req.body);
        return sendRepo(reply, r, ({ item }) => item);
    });

    app.delete('/v1/households/:id/gia-tien/:rid', {
        preHandler: authenticate,
        schema: { querystring: { type: 'object', properties: { rev: { type: 'integer', minimum: 0 }, force: { type: 'boolean' } } } },
    }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        const r = await repo.removeGiaTien(hh, req.params.rid, { rev: req.query.rev || 0, force: req.query.force === true });
        return sendRepo(reply, r, (x) => x);
    });

    // ---------------- từ điển (chỉ đọc, cho select của editor) ----------------
    const DICT_KINDS = new Set(['GioiTinh', 'XungHo', 'NgachSo', 'PhapDanhThayCung', 'NoiCung', 'TuanCung', 'YNghe', 'DonViHanhChinh', 'DonViMa', 'NguoiDungCung', 'TenMa', 'KinhTriTung']);
    app.get('/v1/dict/:kind', { preHandler: authenticate }, async (req, reply) => {
        if (!DICT_KINDS.has(req.params.kind)) return fail(reply, 400, 'BAD_ID', 'Loại từ điển không hỗ trợ');
        const items = await repo.listDict(req.params.kind);
        return { kind: req.params.kind, items, total: items.length };
    });

    // ---------------- override: sửa chữ trên MỘT bản sớ ----------------
    // Lưu theo (tenant, template, hộ). Ý nghĩa: chỉ bản sớ của hộ này đổi chữ; template dùng
    // chung và dữ liệu nguồn không bị sửa. Engine áp override lúc render (cellsConfigRuntime).
    const overrideQuery = (id) => {
        const templateId = Number(id);
        return Number.isInteger(templateId) ? templateId : null;
    };

    app.get('/v1/households/:id/overrides/:templateId', { preHandler: authenticate }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        const templateId = overrideQuery(req.params.templateId);
        if (templateId === null) return fail(reply, 400, 'BAD_ID', 'templateId phải là số nguyên');
        return repo.getOverride({ tenantId: req.user.tenantId, templateId, householdId: hh._id });
    });

    app.put('/v1/households/:id/overrides/:templateId', {
        preHandler: authenticate,
        schema: {
            body: {
                type: 'object',
                required: ['cells'],
                additionalProperties: false,
                properties: {
                    cells: { type: 'object' },
                    rev: { type: 'integer', minimum: 0 },
                },
            },
        },
    }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        const templateId = overrideQuery(req.params.templateId);
        if (templateId === null) return fail(reply, 400, 'BAD_ID', 'templateId phải là số nguyên');
        const tpl = await templates.findOne({ _id: templateId, ...libraryScope(req.user.tenantId) }, { projection: { _id: 1 } });
        if (!tpl) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy mẫu sớ');
        const r = await repo.putOverride({
            tenantId: req.user.tenantId,
            templateId,
            householdId: hh._id,
            cells: req.body.cells,
            rev: req.body.rev || 0,
        });
        return sendRepo(reply, r, ({ override }) => override);
    });

    app.delete('/v1/households/:id/overrides/:templateId', { preHandler: authenticate }, async (req, reply) => {
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        const templateId = overrideQuery(req.params.templateId);
        if (templateId === null) return fail(reply, 400, 'BAD_ID', 'templateId phải là số nguyên');
        return repo.deleteOverride({ tenantId: req.user.tenantId, templateId, householdId: hh._id });
    });

    // Liệt kê ô chữ của bản sớ đã render (để sửa chữ trực tiếp trên sớ).
    // `id` của mỗi ô chính là khoá mà PUT /overrides/:templateId dùng (`cells[id].content.update.after`).
    app.get('/v1/households/:id/templates/:templateId/cells', { preHandler: authenticate }, async (req, reply) => {
        if (!engine || !engine.inspectCells) return fail(reply, 503, 'ENGINE_UNAVAILABLE', 'Engine chưa sẵn sàng');
        const hh = await loadHousehold(req, reply, req.params.id);
        if (!hh) return;
        const templateId = overrideQuery(req.params.templateId);
        if (templateId === null) return fail(reply, 400, 'BAD_ID', 'templateId phải là số nguyên');
        const tpl = await templates.findOne({ _id: templateId, ...libraryScope(req.user.tenantId) }, { projection: { _id: 1 } });
        if (!tpl) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy mẫu sớ');
        if (!hh.legacyId) return fail(reply, 422, 'HOUSEHOLD_EMPTY', 'Hộ này chưa có dữ liệu để dựng sớ');
        if ((await repo.countPersons(hh)) === 0) return fail(reply, 422, 'HOUSEHOLD_EMPTY', 'Hộ chưa có tín chủ nào để dựng sớ');

        const lang = req.query.lang ? String(req.query.lang) : 'songngu';
        const q = req.query.q ? String(req.query.q).toLowerCase().trim() : '';
        const ov = await repo.getOverride({ tenantId: req.user.tenantId, templateId, householdId: hh._id });
        let inspected;
        try {
            inspected = await engine.inspectCells({ longsoId: templateId, familyId: hh.legacyId, lang, cells: ov.cells });
        } catch (err) {
            req.log.error(err);
            return fail(reply, 422, 'RENDER_FAILED', `Không dựng được sớ: ${err.message}`);
        }
        const worships = (inspected.worships || []).map((w) => {
            const cells = (w.cells || []).filter(c => c.qn || c.nom);
            const matched = q
                ? cells.filter(c => (c.qn || '').toLowerCase().includes(q) || (c.nom || '').toLowerCase().includes(q))
                : cells;
            return {
                name: w.name,
                lang: w.lang,
                kind: w.kind,
                editable: !!w.editable,
                total: cells.length,
                cells: matched.slice(0, 300),
            };
        });
        return { templateId, householdId: String(hh._id), lang, worships };
    });

    // ---------------- templates ----------------
    app.get('/v1/templates', { preHandler: authenticate }, async (req) => {
        const limit = Math.min(Number(req.query.limit) || LIMIT_DEFAULT, LIMIT_MAX);
        const offset = Math.max(Number(req.query.offset) || 0, 0);
        const filter = libraryScope(req.user.tenantId);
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
        const doc = await templates.findOne({ _id: id, ...libraryScope(req.user.tenantId) });
        if (!doc) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy mẫu sớ');
        return templateDto(doc);
    });

    // Liêm luật in của một mẫu (nhóm + tuỳ chọn). Trả đúng config gốc; mã hoá ổn định
    // cho form sửa sớ là việc của P2.3.
    app.get('/v1/templates/:id/rules', { preHandler: authenticate }, async (req, reply) => {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return fail(reply, 400, 'BAD_ID', 'id phải là số nguyên');
        const tpl = await templates.findOne({ _id: id, ...libraryScope(req.user.tenantId) }, { projection: { _id: 1 } });
        if (!tpl) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy mẫu sớ');
        const rule = await templateRules.findOne({ ...libraryScope(req.user.tenantId), longSoId: id });
        if (!rule) return fail(reply, 404, 'NOT_FOUND', 'Mẫu sớ chưa có liêm luật');
        return templateRuleDto(rule);
    });

    // Payload template (bố cục ô chữ, ≈1,5 MB/doc) đọc từ render store. Chỉ trả sau khi
    // đã xác nhận template thuộc tenant -> không lộ mẫu của thầy khác.
    app.get('/v1/templates/:id/payload', { preHandler: authenticate }, async (req, reply) => {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return fail(reply, 400, 'BAD_ID', 'id phải là số nguyên');
        const tpl = await templates.findOne({ _id: id, ...libraryScope(req.user.tenantId) });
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
        const filter = libraryScope(req.user.tenantId);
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
        const set = await templateSets.findOne({ _id: oid, ...libraryScope(req.user.tenantId) });
        if (!set) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy bộ sớ');
        const members = await templates
            .find({ ...libraryScope(req.user.tenantId), _id: { $in: set.templateIds || [] } })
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
        const tpl = await templates.findOne({ _id: req.body.templateId, ...libraryScope(req.user.tenantId) }, { projection: { _id: 1 } });
        if (!tpl) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy mẫu sớ');
        const _hh = asOid(req.body.householdId);
        if (!_hh) return fail(reply, 400, 'BAD_ID', 'householdId không hợp lệ');
        const hh = await households.findOne({ _id: _hh, tenantId: req.user.tenantId });
        if (!hh) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy hộ');

        // Engine bản cũ ném TypeError khi hộ chưa có tín chủ (đã đo: "Cannot set
        // properties of undefined (setting 'hoh')") -> chặn trước, trả lỗi có mã nghĩa.
        // Đếm trên render store (tinchus), không phải collection domain `persons`.
        const personCount = await repo.countPersons(hh);
        if (personCount === 0) return fail(reply, 422, 'HOUSEHOLD_EMPTY', 'Hộ chưa có tín chủ nào để in sớ');

        try {
            // Luồng mới: repository đọc DB -> snapshot dữ liệu thuần -> render core trên plain data.
            // Engine không còn nhận Document/Query của mongoose trong luồng này.
            // `cells` = override chữ của riêng hộ này (nếu có), áp lúc render.
            const ov = await repo.getOverride({ tenantId: req.user.tenantId, templateId: req.body.templateId, householdId: _hh });
            // familyId = id trong render store (khachhangs), KHÔNG phải _id domain của households.
            const { output } = await engine.buildSnapshot({
                longsoId: req.body.templateId,
                familyId: hh.legacyId,
                lang: req.body.lang || undefined,
                cells: ov.cells,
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
        const tpl = await templates.findOne({ _id: templateId, ...libraryScope(tenantId) }, { projection: { _id: 1 } });
        if (!tpl) throw err(404, 'NOT_FOUND', 'Không tìm thấy mẫu sớ');
        const _hh = asOid(householdId);
        if (!_hh) throw err(400, 'BAD_ID', 'householdId không hợp lệ');
        const hh = await households.findOne({ _id: _hh, tenantId });
        if (!hh) throw err(404, 'NOT_FOUND', 'Không tìm thấy hộ');
        const personCount = await repo.countPersons(hh);
        if (personCount === 0) throw err(422, 'HOUSEHOLD_EMPTY', 'Hộ chưa có tín chủ nào để in sớ');

        const ov = await repo.getOverride({ tenantId, templateId, householdId: _hh });
        // familyId = id trong render store (khachhangs), không phải _id domain.
        if (!hh.legacyId) throw err(422, 'HOUSEHOLD_EMPTY', 'Hộ chưa có dữ liệu sớ để in');
        const { output } = await engine.buildSnapshot({
            longsoId: templateId,
            familyId: hh.legacyId,
            lang: lang || undefined,
            cells: ov.cells,
        });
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
    // Agent phải khai tenant của mình: một máy in chỉ phục vụ một thầy. Thiếu header này thì
    // agent sẽ nhặt job của tenant khác (in nhầm sớ sang máy khác) — chặn ngay.
    const requireAgent = async (req, reply) => {
        const given = String(req.headers['x-agent-token'] || '');
        if (!agentToken || given.length !== agentToken.length) return fail(reply, 401, 'UNAUTHENTICATED', 'Sai agent token');
        const a = Buffer.from(given);
        const b = Buffer.from(agentToken);
        if (!crypto.timingSafeEqual(a, b)) return fail(reply, 401, 'UNAUTHENTICATED', 'Sai agent token');
        const tenant = String(req.headers['x-agent-tenant'] || '');
        if (!tenant) return fail(reply, 400, 'AGENT_TENANT_REQUIRED', 'Thiếu header x-agent-tenant');
        req.agentTenant = tenant;
    };

    // Tải PDF của một job: agent (in) hoặc chính người dùng tenant đó (xem lại bản đã in).
    const requireAgentOrUser = async (req, reply) => {
        if (req.headers['x-agent-token']) return requireAgent(req, reply);
        return authenticate(req, reply);
    };
    const tenantOf = (req) => req.agentTenant || (req.user && req.user.tenantId) || '';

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
        const tpl = await templates.findOne({ _id: req.body.templateId, ...libraryScope(tenantId) }, { projection: { _id: 1 } });
        if (!tpl) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy mẫu sớ');
        const _hh = asOid(req.body.householdId);
        if (!_hh) return fail(reply, 400, 'BAD_ID', 'householdId không hợp lệ');
        const hh = await households.findOne({ _id: _hh, tenantId });
        if (!hh) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy hộ');
        const personCount = await repo.countPersons(hh);
        if (personCount === 0) return fail(reply, 422, 'HOUSEHOLD_EMPTY', 'Hộ chưa có tín chủ nào để in sớ');

        // Đóng băng nội dung ngay lúc tạo job: dữ liệu nguồn/override đổi sau đó
        // KHÔNG được làm thay đổi thứ đã xác nhận in. PDF lúc in sinh từ snapshot này.
        if (!engine) return fail(reply, 503, 'ENGINE_UNAVAILABLE', 'Engine chưa sẵn sàng');
        const ov = await repo.getOverride({ tenantId, templateId: req.body.templateId, householdId: _hh });
        let built;
        try {
            built = await engine.buildSnapshot({
                longsoId: req.body.templateId,
                familyId: hh.legacyId,
                lang: req.body.lang || undefined,
                cells: ov.cells,
            });
        } catch (e) {
            req.log.error(e);
            return fail(reply, 422, 'RENDER_FAILED', `Không render được: ${e.message}`);
        }
        const parts = (built.output.worships || []).map((w) => engine.html(w.lshtml)).filter(Boolean);
        const contentSha256 = crypto.createHash('sha256').update(parts.join('\u0000'), 'utf8').digest('hex');

        const doc = {
            tenantId,
            templateId: req.body.templateId,
            householdId: _hh,
            lang: req.body.lang || null,
            paper: req.body.paper || 'A3s',
            printer: req.body.printer || '',
            status: 'queued',
            // Snapshot đóng băng nội dung tại thời điểm tạo job. Lưu dạng JSON string vì codec
            // sinh khoá bắt đầu bằng '$' ({$date}, {$special}) và MongoDB 3.4/driver 3.x từ chối
            // field name như vậy (đỗ 500 trước đây).
            snapshotJson: JSON.stringify(built.snapshot),
            contentSha256,
            pages: parts.length,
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

    // Claim nguyên tử trong phạm vi tenant của agent: chỉ 1 agent lấy được 1 job.
    app.post('/v1/print/agent/claim', { preHandler: requireAgent }, async (req, reply) => {
        const res = await printJobs.findOneAndUpdate(
            { status: 'queued', tenantId: req.agentTenant },
            { $set: { status: 'claimed', claimedBy: String(req.headers['x-agent-id'] || 'agent'), claimedAt: new Date() } },
            { sort: { createdAt: 1 }, returnOriginal: false }
        );
        const job = res && (res.value || res);
        if (!job || !job._id) return reply.code(204).send();
        return printJobDto(job);
    });

    app.get('/v1/print/jobs/:id/pdf', { preHandler: requireAgentOrUser }, async (req, reply) => {
        const oid = asOid(req.params.id);
        if (!oid) return fail(reply, 400, 'BAD_ID', 'id không hợp lệ');
        const tenantId = tenantOf(req);
        if (!tenantId) return fail(reply, 401, 'UNAUTHENTICATED', 'Thiếu thông tin tenant');
        const job = await printJobs.findOne({ _id: oid, tenantId });
        if (!job) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy job in');
        try {
            // In từ snapshot đã đóng băng lúc tạo job — không đọc lại dữ liệu nguồn.
            if (!job.snapshotJson && !job.snapshot) throw Object.assign(new Error('Job thiếu snapshot nội dung'), { status: 409, code: 'NO_SNAPSHOT' });
            if (!engine) throw Object.assign(new Error('Engine chưa sẵn sàng'), { status: 503, code: 'ENGINE_UNAVAILABLE' });
            if (!makePdf) throw Object.assign(new Error('PDF renderer chưa sẵn sàng'), { status: 503, code: 'PDF_UNAVAILABLE' });
            const frozen = job.snapshotJson ? JSON.parse(job.snapshotJson) : job.snapshot;
            const output = await engine.renderSnapshot(frozen);
            const parts = (output.worships || []).map((w) => engine.html(w.lshtml)).filter(Boolean);
            if (!parts.length) throw Object.assign(new Error('Không có trang nào để in'), { status: 422, code: 'RENDER_FAILED' });
            const html = parts.join('<div style="page-break-before:always"></div>');
            const pdfOut = await makePdf(html, { paper: job.paper || 'A3s' });
            await printJobs.updateOne({ _id: oid }, { $set: { pages: parts.length, pdfWidthMm: pdfOut.widthMm, pdfHeightMm: pdfOut.heightMm } });
            reply.header('content-type', 'application/pdf');
            reply.header('x-vls-paper', `${pdfOut.paper} ${pdfOut.widthMm}x${pdfOut.heightMm}mm`);
            reply.header('x-vls-content-sha256', job.contentSha256 || '');
            return reply.send(pdfOut.pdf);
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
        const dryRun = !!req.body.dryRun;
        // dry-run chỉ chứng minh pipeline (claim -> PDF -> file), KHÔNG phải giấy đã in.
        // "printed" chỉ dành cho lệnh in thật đã gửi tới máy in.
        const status = !ok ? 'failed' : (dryRun ? 'simulated' : 'printed');
        const res = await printJobs.findOneAndUpdate(
            { _id: oid, tenantId: req.agentTenant },
            {
                $set: {
                    status,
                    pages: req.body.pages === undefined ? null : req.body.pages,
                    error: ok ? null : String(req.body.error || 'in thất bại'),
                    dryRun,
                    finishedAt: new Date(),
                },
            },
            { returnOriginal: false }
        );
        const job = res && (res.value || res);
        if (!job || !job._id) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy job in');
        return printJobDto(job);
    });

    // ---------------- xuất PDF hàng loạt (D3) ----------------
    // Chỉ xuất PDF; KHÔNG gửi máy in — in vật lý cần cấu hình giấy/máy in đã được duyệt.
    const batchQueue = createBatchQueue({
        db: db.db,
        dataDir: dataDir || 'data',
        async freeze({ tenantId, templateId, householdId, lang }) {
            const err = (status, code, message) => Object.assign(new Error(message), { status, code });
            if (!engine) throw err(503, 'ENGINE_UNAVAILABLE', 'Engine chưa sẵn sàng');
            const _hh = asOid(householdId);
            if (!_hh) throw err(400, 'BAD_ID', 'householdId không hợp lệ');
            const hh = await households.findOne({ _id: _hh, tenantId });
            if (!hh) throw err(404, 'NOT_FOUND', 'Không tìm thấy hộ');
            const personCount = await repo.countPersons(hh);
            if (personCount === 0) throw err(422, 'HOUSEHOLD_EMPTY', 'Hộ chưa có tín chủ nào để in sớ');
            if (!hh.legacyId) throw err(422, 'HOUSEHOLD_EMPTY', 'Hộ chưa có dữ liệu sớ để in');
            const ov = await repo.getOverride({ tenantId, templateId, householdId: _hh });
            const { output, snapshot } = await engine.buildSnapshot({
                longsoId: templateId,
                familyId: hh.legacyId,
                lang: lang || undefined,
                cells: ov.cells,
            });
            const pages = (output.worships || []).filter((w) => engine.html(w.lshtml)).length;
            if (!pages) throw err(422, 'RENDER_FAILED', 'Không có trang nào để in');
            return { label: hh.name || '', snapshotJson: JSON.stringify(snapshot), pages };
        },
        async renderPdf({ snapshotJson, paper }) {
            if (!makePdf) throw Object.assign(new Error('PDF renderer chưa sẵn sàng'), { status: 503, code: 'PDF_UNAVAILABLE' });
            const frozen = JSON.parse(snapshotJson);
            const output = await engine.renderSnapshot(frozen);
            const parts = (output.worships || []).map((w) => engine.html(w.lshtml)).filter(Boolean);
            if (!parts.length) throw Object.assign(new Error('Không có trang nào để in'), { status: 422, code: 'RENDER_FAILED' });
            const html = parts.join('<div style="page-break-before:always"></div>');
            const r = await makePdf(html, { paper: paper || 'A3s' });
            return { pdf: r.pdf || r.buf || r, pages: parts.length };
        },
    });
    batchQueue.recover().then(() => batchQueue.start()).catch((e) => app.log.error(e));

    const batchSchema = {
        type: 'object',
        required: ['templateId', 'householdIds'],
        additionalProperties: false,
        properties: {
            templateId: { type: 'integer' },
            householdIds: { type: 'array', items: { type: 'string', minLength: 1 }, minItems: 1, maxItems: 500 },
            lang: { type: 'string', enum: ['qn', 'nom', 'songngu'] },
            paper: { type: 'string', enum: ['A4', 'A3', 'A3s', 'long', 'super_long', 'A2'] },
            copies: { type: 'integer', minimum: 1, maximum: 20 },
        },
    };

    app.post('/v1/print/batches', { preHandler: authenticate, schema: { body: batchSchema } }, async (req, reply) => {
        const tenantId = req.user.tenantId;
        const tpl = await templates.findOne({ _id: req.body.templateId, ...libraryScope(tenantId) }, { projection: { _id: 1 } });
        if (!tpl) return fail(reply, 404, 'NOT_FOUND', 'Không tìm thấy mẫu sớ');
        // Mỗi hộ phải thuộc tenant này — không cho lấy hộ của người khác vào hàng đợi.
        const ids = [...new Set(req.body.householdIds)];
        const oids = ids.map(asOid);
        if (oids.some((o) => !o)) return fail(reply, 400, 'BAD_ID', 'Có id hộ không hợp lệ');
        const found = await households.countDocuments({ _id: { $in: oids }, tenantId, active: { $ne: false } });
        if (found !== oids.length) return fail(reply, 403, 'FORBIDDEN', 'Có hộ không thuộc tài khoản này');
        try {
            const out = await batchQueue.create({
                tenantId,
                createdBy: req.user.uid || null,
                templateId: req.body.templateId,
                lang: req.body.lang || null,
                paper: req.body.paper || 'A3s',
                copies: req.body.copies || 1,
                householdIds: oids.map(String),
            });
            return reply.code(201).send(out);
        } catch (err) {
            return fail(reply, err.status || 500, err.code || 'INTERNAL', err.message);
        }
    });

    app.get('/v1/print/batches', { preHandler: authenticate }, async (req, reply) => {
        try {
            return { items: await batchQueue.list({ tenantId: req.user.tenantId, limit: req.query?.limit }) };
        } catch (err) {
            return fail(reply, err.status || 500, err.code || 'INTERNAL', err.message);
        }
    });

    app.get('/v1/print/batches/:id', { preHandler: authenticate }, async (req, reply) => {
        try {
            return await batchQueue.get({
                tenantId: req.user.tenantId,
                id: req.params.id,
                itemStatus: req.query?.status || '',
            });
        } catch (err) {
            return fail(reply, err.status || 500, err.code || 'INTERNAL', err.message);
        }
    });

    app.post('/v1/print/batches/:id/:action', { preHandler: authenticate }, async (req, reply) => {
        const action = req.params.action;
        try {
            if (action === 'retry') return await batchQueue.retryFailed({ tenantId: req.user.tenantId, id: req.params.id });
            if (!['pause', 'resume', 'cancel'].includes(action)) return fail(reply, 400, 'BAD_ACTION', 'Hành động không hợp lệ');
            return await batchQueue.setStatus({ tenantId: req.user.tenantId, id: req.params.id, action });
        } catch (err) {
            app.log.error({ err, action: req.params.action }, 'batch action lỗi');
            return fail(reply, err.status || 500, err.code || 'INTERNAL', err.message);
        }
    });

    app.get('/v1/print/batches/:id/items/:idx/pdf', { preHandler: authenticate }, async (req, reply) => {
        try {
            const { buf, item } = await batchQueue.itemFile({
                tenantId: req.user.tenantId,
                id: req.params.id,
                idx: req.params.idx,
            });
            const name = `${item.label || 'so'}-${String(item.idx).padStart(4, '0')}.pdf`.replace(/[\\/:*?"<>|]/g, '_');
            return reply
                .header('content-type', 'application/pdf')
                .header('content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`)
                .send(buf);
        } catch (err) {
            return fail(reply, err.status || 500, err.code || 'INTERNAL', err.message);
        }
    });

    app.delete('/v1/print/batches/:id', { preHandler: authenticate }, async (req, reply) => {
        try {
            return await batchQueue.remove({ tenantId: req.user.tenantId, id: req.params.id });
        } catch (err) {
            return fail(reply, err.status || 500, err.code || 'INTERNAL', err.message);
        }
    });

    app.addHook('onClose', async () => batchQueue.stop());

    return app;
}
