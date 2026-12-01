import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import mongodb from 'mongodb';
import { connect } from '../../packages/api/src/db.mjs';
import { createBatchQueue, MAX_ATTEMPT } from '../../packages/api/src/batches.mjs';

const { ObjectId } = mongodb;
const URI = process.env.VLS_TEST_URI || 'mongodb://127.0.0.1:7102/vls2';

test('D3: phục hồi lượt xuất gián đoạn lúc tạo snapshot hoặc render', async (t) => {
    const conn = await connect(URI);
    const db = conn.client.db('vls_batch_test_' + new ObjectId());
    const dataDir = await mkdtemp(path.join(tmpdir(), 'vls-batch-test-'));
    const tenantId = 'test-tenant';
    const pdf = Buffer.from('%PDF-1.4\n%%EOF\n');
    const frozen = [];
    const rendered = [];
    const queue = createBatchQueue({
        db,
        dataDir,
        freeze: async ({ householdId }) => {
            frozen.push(householdId);
            return { snapshotJson: JSON.stringify({ householdId }) };
        },
        renderPdf: async ({ snapshotJson }) => {
            rendered.push(JSON.parse(snapshotJson).householdId);
            return { pdf, pages: 1 };
        },
    });
    t.after(async () => {
        queue.stop();
        await db.dropDatabase();
        await conn.close();
        await rm(dataDir, { recursive: true, force: true });
    });

    const ids = Array.from({ length: 3 }, () => String(new ObjectId()));
    const { id } = await queue.create({ tenantId, templateId: 504, householdIds: ids });
    queue.stop();
    const items = db.collection('batchItems');
    const update = (idx, fields) => items.updateOne({ batchId: new ObjectId(id), idx }, { $set: fields });
    await update(0, { status: 'frozen' });
    await update(1, { status: 'rendering', snapshotJson: JSON.stringify({ householdId: ids[1] }), attempt: 1 });
    await update(2, { status: 'rendering', snapshotJson: JSON.stringify({ householdId: ids[2] }), attempt: MAX_ATTEMPT });

    await queue.recover();
    const resumed = await queue.get({ tenantId, id });
    assert.deepEqual(resumed.items.map((item) => item.status), ['pending', 'frozen', 'failed']);

    await queue.setStatus({ tenantId, id, action: 'pause' });
    await queue.tick();
    assert.deepEqual(frozen, []);
    await queue.setStatus({ tenantId, id, action: 'resume' });
    queue.stop();
    await queue.tick(); // snapshot bị gián đoạn được tạo lại
    await queue.tick(); // PDF của mục 0
    await queue.tick(); // PDF của mục 1 dùng snapshot đã có
    const done = await queue.get({ tenantId, id });
    assert.equal(done.status, 'done_with_errors');
    assert.deepEqual(frozen, [ids[0]]);
    assert.deepEqual(rendered, ids.slice(0, 2));
    assert.deepEqual((await queue.itemFile({ tenantId, id, idx: 1 })).buf, pdf);

    assert.equal((await queue.retryFailed({ tenantId, id })).retried, 1);
    queue.stop();
    await queue.tick();
    await queue.tick();
    assert.equal((await queue.get({ tenantId, id })).status, 'done');

    const many = Array.from({ length: 601 }, () => String(new ObjectId()));
    const large = await queue.create({ tenantId, templateId: 504, householdIds: many, copies: 2 });
    queue.stop();
    const page = await queue.get({ tenantId, id: large.id, offset: 590, limit: 20 });
    assert.equal(page.itemTotal, 601);
    assert.equal(page.items.length, 11);
    assert.equal(page.items[0].idx, 590);
    assert.equal(page.copies, 2);
});
