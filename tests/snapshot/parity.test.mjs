/*
 * P2.0 — snapshot-driven rendering: chứng minh render core chạy trên dữ liệu JSON thuần.
 *
 * Với từng baseline trong tests/golden/expected.json:
 *   1. buildSnapshot()  — repository đọc DB, đóng gói snapshot, đồng thời render tham chiếu
 *   2. JSON round-trip  — snapshot phải sống sót qua JSON (contract serializable)
 *   3. renderSnapshot() — render lại từ snapshot, phải khớp sha256 của bản gốc
 *   4. sau khi đóng kết nối Mongo, renderSnapshot vẫn chạy và vẫn khớp  -> không truy vấn DB
 *
 * Cần: mongod ở 127.0.0.1:7102 (db vls) + VLS_FONTS_DIR trỏ thư mục fonts của bản cũ.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const engine = require('../../packages/engine/dist/engine.cjs');

const expected = JSON.parse(fs.readFileSync(new URL('../golden/expected.json', import.meta.url), 'utf8'));
const fontsDir = process.env.VLS_FONTS_DIR;
const mongoUri = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls';

const sha256 = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');

const skip = !fontsDir
    ? { skip: 'cần VLS_FONTS_DIR (fonts của bản cũ) để render' }
    : false;

test('snapshot: render thuần từ JSON khớp bản gốc, không cần DB', skip, async (t) => {
    const access = await engine.createModelsAccess({ uri: mongoUri });
    await engine.init({ access });

    const stats = { keys: 0, bytes: 0 };

    await t.test('1) buildSnapshot khớp golden (đường legacy)', async () => {
        for (const c of expected) {
            const { snapshot, output } = await engine.buildSnapshot({
                longsoId: c.longSoId,
                familyId: c.familyId,
                lang: c.lslang,
            });
            assert.equal(sha256(output.worships), c.outSha256, `legacy ${c.longSoId}`);
            assert.equal(output.lsname, c.lsname);
            snaps.push({ c, snapshot });
        }
    });

    await t.test('2) snapshot sống sót qua JSON round-trip', () => {
        for (const { c, snapshot } of snaps) {
            const text = JSON.stringify(snapshot);
            const back = JSON.parse(text);
            assert.deepEqual(back, snapshot, `JSON round-trip ${c.longSoId}`);
            stats.keys += Object.keys(back.records).length;
            stats.bytes += text.length;
        }
        assert.ok(stats.keys > 0 && stats.bytes > 0);
    });

    await t.test('3) renderSnapshot khớp golden khi DB còn mở', async () => {
        for (const { c, snapshot } of snaps) {
            const out = await engine.renderSnapshot(JSON.parse(JSON.stringify(snapshot)));
            assert.equal(sha256(out.worships), c.outSha256, `snapshot ${c.longSoId}`);
        }
    });

    await t.test('4) thiếu dữ liệu -> SnapshotMissingError (không render bản thiếu)', async () => {
        const { c, snapshot } = snaps[2];
        const broken = JSON.parse(JSON.stringify(snapshot));
        const key = Object.keys(broken.records).find(k => k.startsWith('customer:'));
        assert.ok(key, 'phải có bản ghi customer');
        delete broken.records[key];
        await assert.rejects(
            () => engine.renderSnapshot(broken),
            err => err.name === 'SnapshotMissingError' && err.key === key,
            `phải báo thiếu ${key} (${c.longSoId})`,
        );
    });

    await t.test('5) đóng Mongo rồi vẫn render được từ snapshot', async () => {
        await access.close();

        for (const { c, snapshot } of snaps) {
            const out = await engine.renderSnapshot(snapshot);
            assert.equal(sha256(out.worships), c.outSha256, `offline ${c.longSoId}`);
        }
    });

    t.diagnostic(`snapshots: ${snaps.length}, records: ${stats.keys}, JSON bytes: ${stats.bytes}`);
});

const snaps = [];
