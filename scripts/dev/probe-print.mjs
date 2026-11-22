// Chẩn đoán POST /v1/print/jobs trả 500: in log thật của Fastify.
import mongoose from 'mongoose';
process.env.VLS_DEFAULT_TENANT = 'test';
process.env.VLS_SINGLE_TENANT = 'false';
const { connect } = await import('../../packages/api/src/db.mjs');
const { buildApp } = await import('../../packages/api/src/app.mjs');
const { ObjectId } = mongoose.mongo;

const db = await connect('mongodb://127.0.0.1:7102/vls2');
const app = buildApp({ db, engine: null, jwtSecret: 'x', logger: true, agentToken: 'a' });
await app.ready();

const email = 'probe-print@print.local';
await db.collections.users.deleteMany({ email });
const r = await app.inject({ method: 'POST', url: '/v1/auth/register', payload: { email, password: 'matkhau123' } });
const { token, user } = r.json();
await db.collections.templates.insertOne({ _id: 999301, tenantId: user.tenantId, name: 'T', lang: 'qn', kind: 'modern' });
const hh = await db.collections.households.insertOne({ tenantId: user.tenantId, name: 'H', active: true, createdAt: new Date() });
await db.collections.persons.insertOne({ tenantId: user.tenantId, householdId: hh.insertedId, nameRaw: 'A', active: true });

const res = await app.inject({
    method: 'POST', url: '/v1/print/jobs', headers: { authorization: `Bearer ${token}` },
    payload: { templateId: 999301, householdId: String(hh.insertedId) },
});
console.log('STATUS', res.statusCode, res.body);

await db.collections.users.deleteMany({ email });
await db.collections.templates.deleteMany({ _id: 999301 });
await db.collections.households.deleteMany({ tenantId: user.tenantId });
await db.collections.persons.deleteMany({ tenantId: user.tenantId });
await db.collections.printJobs.deleteMany({ tenantId: user.tenantId });
await app.close();
await db.close();
