/**
 * Smoke P2.1 trên DỮ LIỆU THẬT (vls2, tenant `legacy`): bộ sớ / liêm luật / payload.
 * Chạy: node scripts/dev/smoke-p21.mjs
 */
import { connect } from '../../packages/api/src/db.mjs';
import { buildApp } from '../../packages/api/src/app.mjs';

const URI = process.env.VLS_TEST_URI || 'mongodb://127.0.0.1:7102/vls2';
const db = await connect(URI);
const app = buildApp({ db, engine: null, jwtSecret: 'smoke-secret' });
await app.ready();

const token = app.jwt.sign({ sub: 'smoke', email: 'smoke@local', tenantId: 'legacy', role: 'owner' });
const get = (url) => app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${token}` } });

const sets = await get('/v1/template-sets?limit=3');
const setBody = sets.json();
const firstSet = setBody.items[0];
const detail = await get(`/v1/template-sets/${firstSet.id}`);
const rules = await get('/v1/templates/1/rules');
const payload = await get('/v1/templates/1/payload');
const missing = await get('/v1/templates/999999/payload');

const payloadBody = payload.json();
const tpl = payloadBody.template || {};
const papers = Object.keys(tpl);

console.log(JSON.stringify({
    sets: { status: sets.statusCode, total: setBody.total, first: firstSet.name, templateCount: firstSet.templateCount },
    setDetail: { status: detail.statusCode, templates: detail.json().templates.length, firstTemplate: detail.json().templates[0] && detail.json().templates[0].name },
    rules: { status: rules.statusCode, shortUID: rules.json().shortUID, groups: Object.keys(rules.json().config || {}) },
    payload: {
        status: payload.statusCode,
        name: payloadBody.name,
        papers,
        cellsA3s: (tpl.A3s && tpl.A3s.cells || []).length,
        bytes: payload.body.length,
    },
    missing: { status: missing.statusCode, code: missing.json().error.code },
}, null, 2));

await app.close();
await db.close();
