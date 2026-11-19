/**
 * Entry chạy API: node packages/api/src/server.mjs
 *
 * Env: VLS_MONGO_URI (mặc định mongodb://127.0.0.1:7102/vls2), VLS_PORT (3100),
 *      VLS_JWT_SECRET (bắt buộc khi production), VLS_FONTS_DIR (cho engine),
 *      VLS_ADMIN_EMAIL/VLS_ADMIN_PASSWORD (seed owner lần đầu).
 */
import { createRequire } from 'node:module';
import { connect } from './db.mjs';
import { buildApp } from './app.mjs';
import { hashPassword } from './password.mjs';

const require = createRequire(import.meta.url);
const engineBundle = require('../../engine/dist/engine.cjs');

const URI = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls2';
const PORT = Number(process.env.VLS_PORT || 3100);
const DEV_SECRET = 'dev-only-secret-change-me';

async function main() {
    const db = await connect(URI);
    console.log(`db: ${URI}`);

    let engine = null;
    let access = null;
    try {
        access = await engineBundle.createModelsAccess({ uri: URI });
        await engineBundle.init({ access });
        engine = engineBundle;
        console.log('engine: ready');
    } catch (err) {
        console.error(`engine: KHÔNG sẵn sàng (render sẽ trả 503) — ${err.message}`);
        if (access) await access.close();
        access = null;
    }

    const jwtSecret = process.env.VLS_JWT_SECRET || DEV_SECRET;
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
            console.log(`seed: tạo owner ${email}`);
        }
    }

    const app = buildApp({ db, engine, jwtSecret });
    await app.listen({ port: PORT, host: '127.0.0.1' });
    console.log(`api: http://127.0.0.1:${PORT}`);

    const shutdown = async () => {
        await app.close();
        if (access) await access.close();
        await db.close();
        process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
}

main().catch(err => {
    console.error('API FAILED:', err && (err.stack || err));
    process.exit(1);
});
