import { PAPER_NAMES } from './pdf.mjs';

const fields = {
    name: { type: 'string', minLength: 1, maxLength: 120 },
    printer: { type: 'string', minLength: 1, maxLength: 200, pattern: '^[^"\\r\\n]+$' },
    paper: { type: 'string', enum: PAPER_NAMES },
    mode: { type: 'string', enum: ['preprinted', 'blank'] },
    offsetXMm: { type: 'number' },
    offsetYMm: { type: 'number' },
    scale: { type: 'number', exclusiveMinimum: 0 },
};
const profileDto = ({ _id, tenantId, ...value }) => ({ ...value, id: String(_id) });
export const frozenPaperProfile = (profile) => ({
    id: String(profile._id),
    rev: profile.rev,
    printer: profile.printer,
    paper: profile.paper,
    mode: profile.mode,
    offsetXMm: profile.offsetXMm,
    offsetYMm: profile.offsetYMm,
    scale: profile.scale,
});

export function registerPaperProfiles(app, { profiles, printJobs, requireUser, fail, asOid }) {
    const scope = (req) => ({ tenantId: req.user.tenantId });
    const profilePath = '/v1/print/paper-profiles';
    app.get(profilePath, { preHandler: requireUser }, async (req) => {
        const items = await profiles.find(scope(req)).sort({ name: 1, _id: 1 }).toArray();
        return { items: items.map(profileDto) };
    });
    app.post(profilePath, {
        preHandler: requireUser,
        schema: { body: { type: 'object', required: ['name', 'printer', 'paper', 'mode'], additionalProperties: false, properties: fields } },
    }, async (req, reply) => {
        const name = req.body.name.trim();
        const printer = req.body.printer.trim();
        if (!name || !printer) return fail(reply, 400, 'VALIDATION', 'Cần tên hồ sơ và tên máy in');
        const doc = { ...scope(req), offsetXMm: 0, offsetYMm: 0, scale: 1, ...req.body, name, printer, rev: 0, verifiedAt: null };
        const { insertedId } = await profiles.insertOne(doc);
        return reply.code(201).send(profileDto({ ...doc, _id: insertedId }));
    });
    app.patch(profilePath + '/:id', {
        preHandler: requireUser,
        schema: {
            body: { type: 'object', required: ['rev'], minProperties: 2, additionalProperties: false,
                properties: { ...fields, rev: { type: 'integer', minimum: 0 } } },
        },
    }, async (req, reply) => {
        const _id = asOid(req.params.id);
        if (!_id) return fail(reply, 400, 'BAD_ID', 'id hồ sơ giấy không hợp lệ');
        const { rev, ...changes } = req.body;
        for (const field of ['name', 'printer']) {
            if (changes[field] !== undefined) {
                changes[field] = changes[field].trim();
                if (!changes[field]) return fail(reply, 400, 'VALIDATION', 'Tên hồ sơ và máy in không được để trống');
            }
        }
        const filter = { ...scope(req), _id, rev };
        const { value } = await profiles.findOneAndUpdate(filter, {
            $set: { ...changes, verifiedAt: null }, $inc: { rev: 1 }, $unset: { verifiedBy: '', verifiedJobId: '' },
        }, { returnOriginal: false });
        return value ? profileDto(value) : fail(reply, 409, 'PAPER_PROFILE_CHANGED', 'Hồ sơ giấy không còn ở phiên bản này');
    });
    app.post(profilePath + '/:id/verify', {
        preHandler: requireUser,
        schema: {
            body: { type: 'object', required: ['testJobId'], additionalProperties: false,
                properties: { testJobId: { type: 'string', minLength: 1 } } },
        },
    }, async (req, reply) => {
        const _id = asOid(req.params.id);
        const testId = asOid(req.body.testJobId);
        if (!_id || !testId) return fail(reply, 400, 'BAD_ID', 'id hồ sơ hoặc bản in thử không hợp lệ');
        const job = await printJobs.findOne({
            ...scope(req), _id: testId, calibrationPrint: true, status: 'printed', 'paperProfile.id': String(_id),
        }, { projection: { 'paperProfile.rev': 1 } });
        if (!job) return fail(reply, 409, 'TEST_PRINT_REQUIRED', 'Cần xác nhận tờ in thử đã ra giấy');
        const { value } = await profiles.findOneAndUpdate({ ...scope(req), _id, rev: job.paperProfile.rev }, {
            $set: { verifiedAt: new Date(), verifiedBy: req.user.sub, verifiedJobId: String(testId) },
        }, { returnOriginal: false });
        return value ? profileDto(value) : fail(reply, 409, 'PAPER_PROFILE_CHANGED', 'Cần in thử lại với cấu hình hiện tại');
    });
}
