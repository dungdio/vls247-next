/**
 * Bootstrap API: node packages/api/src/server.mjs
 *
 * Env: VLS_MONGO_URI (mặc định mongodb://127.0.0.1:7102/vls2), VLS_PORT (3100),
 *      VLS_JWT_SECRET (bắt buộc khi production), VLS_FONTS_DIR (cho engine),
 *      VLS_AGENT_TOKEN (cho print agent), VLS_ADMIN_EMAIL/VLS_ADMIN_PASSWORD (seed owner).
 *
 * startServer() được export để test (tests/web) dùng đúng một đường khởi động với production,
 * tránh test dựng lại bootstrap và lệch hành vi.
 */
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, normalize, extname } from 'node:path';
import os from 'node:os';
import { connect } from './db.mjs';
import { buildApp } from './app.mjs';
import { hashPassword } from './password.mjs';
import { renderPdf, closePdfRenderer } from './pdf.mjs';

const require = createRequire(import.meta.url);
const WEB_DIR = fileURLToPath(new URL('../../web/', import.meta.url));
const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
};
const DEV_SECRET = 'dev-only-secret-change-me';

const sendWeb = async (reply, name) => {
    const file = normalize(join(WEB_DIR, name));
    if (!file.startsWith(normalize(WEB_DIR))) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Không tìm thấy' } });
    try {
        const buf = await readFile(file);
        // Shell không để HTTP cache giữ: SW quản phiên bản, tránh HTML cũ dính JS mới.
        if (extname(file) === '.html' || name === 'sw.js') reply.header('cache-control', 'no-cache');
        return reply.type(TYPES[extname(file)] || 'application/octet-stream').send(buf);
    } catch {
        return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Không tìm thấy' } });
    }
};

/**
 * Khởi động API + engine + editor tĩnh.
 * @returns {Promise<{app: import('fastify').FastifyInstance, url: string, db: any, close: () => Promise<void>}>}
 */
export async function startServer({ port = 3100, host = '127.0.0.1', uri = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls2', fontsDir = process.env.VLS_FONTS_DIR, jwtSecret = process.env.VLS_JWT_SECRET || DEV_SECRET, agentToken = process.env.VLS_AGENT_TOKEN || '', quiet = false } = {}) {
    const log = quiet ? () => {} : (...a) => console.log(...a);
    const engineBundle = require('../../engine/dist/engine.cjs');
    const db = await connect(uri);
    log(`db: ${uri}`);

    let engine = null;
    let access = null;
    try {
        access = await engineBundle.createModelsAccess({ uri });
        await engineBundle.init({ access });
        engine = engineBundle;
        log('engine: ready');
    } catch (err) {
        console.error(`engine: KHÔNG sẵn sàng (render sẽ trả 503) — ${err.message}`);
        if (access) await access.close();
        access = null;
    }

    if (jwtSecret === DEV_SECRET) console.warn('cảnh báo: dùng JWT secret mặc định của dev');

    if (process.env.VLS_ADMIN_EMAIL && process.env.VLS_ADMIN_PASSWORD) {
        const email = process.env.VLS_ADMIN_EMAIL.trim().toLowerCase();
        const existing = await db.collections.users.findOne({ email });
        if (!existing) {
            await db.collections.users.insertOne({
                email,
                passwordHash: await hashPassword(process.env.VLS_ADMIN_PASSWORD),
                tenantId: process.env.VLS_DEFAULT_TENANT || 'legacy',
                role: 'owner',
                createdAt: new Date(),
            });
            log(`seed: tạo owner ${email}`);
        }
    }

    if (!fontsDir) console.warn('cảnh báo: thiếu VLS_FONTS_DIR -> /v1/render/pdf trả 503 PDF_UNAVAILABLE');
    const makePdf = fontsDir ? (html, opts) => renderPdf(html, { ...opts, fontsDir }) : null;

    const app = buildApp({ db, engine, jwtSecret, makePdf, agentToken });

    // Web app tĩnh (packages/web). Không thêm dependency: 1 route wildcard + guard traversal.
    app.get('/', (req, reply) => sendWeb(reply, 'index.html'));
    app.get('/sw.js', (req, reply) => sendWeb(reply, 'sw.js'));
    app.get('/w/*', (req, reply) => {
        const name = String(req.params['*'] || '');
        if (!name) return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Không tìm thấy' } });
        return sendWeb(reply, name);
    });

    await app.listen({ port, host });
    const actual = app.server.address();
    const actualPort = typeof actual === 'object' && actual ? actual.port : port;
    const url = `http://${host}:${actualPort}`;
    log(`api: ${url}`);
    // Địa chỉ LAN để mở từ điện thoại/máy khác. 127.0.0.1 thì bỏ qua.
    if (host === '0.0.0.0' || host === '::') {
        for (const [name, list] of Object.entries(os.networkInterfaces())) {
            for (const it of list || []) {
                if (it.family === 'IPv4' && !it.internal) log(`api (LAN ${name}): http://${it.address}:${actualPort}`);
            }
        }
    }

    const close = async () => {
        await app.close();
        await closePdfRenderer();
        if (access) await access.close();
        await db.close();
    };
    return { app, url, db, close };
}

const isDirect = process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('api/src/server.mjs');
if (isDirect) {
    startServer({ port: Number(process.env.VLS_PORT || 3100), host: process.env.VLS_HOST || '127.0.0.1' }).then(({ close }) => {
        const shutdown = async () => { await close(); process.exit(0); };
        process.on('SIGINT', shutdown);
        process.on('SIGTERM', shutdown);
    }).catch(err => {
        console.error('API FAILED:', err && (err.stack || err));
        process.exit(1);
    });
}
