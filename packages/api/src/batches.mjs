/**
 * Hàng đợi xuất PDF hàng loạt (D3).
 *
 * Vì sao có: một thầy cúng thường cần in vài chục đến vài trăm lá sớ trong một buổi.
 * Xuất từng lá bằng tay vừa chậm vừa dễ sót. Ở đây chỉ XUẤT PDF — chưa gửi máy in,
 * vì máy in/cấu hình giấy thật chưa được duyệt (ghi rõ trong tài liệu và trên UI).
 *
 * Nguyên tắc:
 *  - Nội dung từng lá được ĐÓNG BĂNG (snapshot) trước khi render; sửa hộ sau đó
 *    không làm đổi lá đã vào hàng đợi.
 *  - Trạng thái chỉ nói điều đã chứng minh được: `rendered` = file PDF có thật trên đĩa.
 *    Không có trạng thái "đã in".
 *  - Tạm dừng/tiếp tục/huỷ được; item đang dở khi tiến trình chết sẽ được đưa lại
 *    hàng đợi lúc khởi động (attempt tăng, tối đa MAX_ATTEMPT).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import mongodbPkg from 'mongodb';

const { ObjectId } = mongodbPkg;

export const MAX_ATTEMPT = 3;
const TICK_MS = 350;

const oid = (v) => (v instanceof ObjectId ? v : ObjectId.isValid(String(v || '')) ? new ObjectId(String(v)) : null);

/** Tạo worker; trả object điều khiển + route handler dùng lại. */
export function createBatchQueue({ db, freeze, renderPdf, dataDir }) {
    const batches = db.collection('printBatches');
    const items = db.collection('batchItems');
    let timer = null;
    let running = false;
    const log = (...a) => console.log('[batch]', ...a);
    const debug = process.env.VLS_BATCH_DEBUG === '1';

    const ensureIndexes = async () => {
        await items.createIndex({ batchId: 1, idx: 1 }, { unique: true }).catch(() => {});
        await items.createIndex({ batchId: 1, status: 1 }).catch(() => {});
        await batches.createIndex({ tenantId: 1, createdAt: -1 }).catch(() => {});
    };

    const dirOf = (batchId) => path.join(dataDir, 'batches', String(batchId));

    const countByStatus = async (batchId) => {
        const rows = await items
            .aggregate([{ $match: { batchId } }, { $group: { _id: '$status', n: { $sum: 1 } } }])
            .toArray();
        const out = { pending: 0, frozen: 0, rendering: 0, rendered: 0, failed: 0 };
        for (const r of rows) out[r._id] = r.n;
        return out;
    };

    const refreshBatch = async (batchId) => {
        const counts = await countByStatus(batchId);
        const b = await batches.findOne({ _id: batchId });
        if (!b) return null;
        const active = counts.pending + counts.frozen + counts.rendering;
        const patch = { counts, updatedAt: new Date() };
        if (b.status === 'running' && active === 0 && Object.values(counts).reduce((n, count) => n + count, 0) === b.total) {
            await batches.updateOne(
                { _id: batchId, status: 'running' },
                { $set: { ...patch, status: counts.failed ? 'done_with_errors' : 'done' } },
            );
        } else {
            await batches.updateOne({ _id: batchId }, { $set: patch });
        }
    };

    const writePdf = async (batchId, idx, pdf) => {
        const dir = dirOf(batchId);
        await fs.mkdir(dir, { recursive: true });
        const file = path.join(dir, `${String(idx).padStart(4, '0')}.pdf`);
        await fs.writeFile(file, pdf);
        return file;
    };

    /** Một nhịp: lấy item kế tiếp của batch running sớm nhất. */
    const tick = async () => {
        if (running) return;
        running = true;
        try {
            const batch = await batches.findOne({ status: 'running' }, { sort: { createdAt: 1 } });
            if (!batch) {
                if (debug) log('không có batch running');
                return;
            }
            if (debug) log('batch', String(batch._id), batch.status, JSON.stringify(batch.counts || {}));

            // 1) đóng băng trước
            const toFreeze = await items.findOneAndUpdate(
                { batchId: batch._id, status: 'pending' },
                { $set: { status: 'frozen', frozenAt: new Date() } },
                { sort: { idx: 1 }, returnOriginal: false },
            );
            // driver 3.x: findOneAndUpdate trả { value, ok, lastErrorObject }
            const doc = toFreeze ? toFreeze.value : null;
            if (doc) {
                try {
                    const fz = await freeze({
                        tenantId: batch.tenantId,
                        templateId: batch.templateId,
                        householdId: String(doc.householdId),
                        lang: batch.lang || undefined,
                        paper: batch.paper,
                    });
                    await items.updateOne(
                        { _id: doc._id, status: 'frozen' },
                        {
                            $set: {
                                status: 'frozen',
                                label: fz.label || doc.label || '',
                                snapshotJson: fz.snapshotJson,
                                pages: fz.pages || 0,
                            },
                        },
                    );
                } catch (err) {
                    await items.updateOne(
                        { _id: doc._id, status: 'frozen' },
                        {
                            $set: {
                                status: 'failed',
                                error: `${err?.code || 'ERROR'}: ${err?.message || 'không đóng băng được'}`,
                                failedAt: new Date(),
                            },
                        },
                    );
                }
                await refreshBatch(batch._id);
                return;
            }

            // 2) render
            const toRender = await items.findOneAndUpdate(
                { batchId: batch._id, status: 'frozen', snapshotJson: { $exists: true } },
                { $inc: { attempt: 1 }, $set: { status: 'rendering', startedAt: new Date() } },
                { sort: { idx: 1 }, returnOriginal: false },
            );
            const item = toRender ? toRender.value : null;
            if (debug) log('render pick:', item ? `${item.idx}/${item.status}/attempt ${item.attempt}` : 'không match', JSON.stringify(toRender)?.slice(0, 120));
            if (!item) {
                await refreshBatch(batch._id);
                return;
            }
            const t0 = Date.now();
            try {
                const out = await renderPdf({ snapshotJson: item.snapshotJson, paper: batch.paper, pdfCopies: batch.copies || 1 });
                const file = await writePdf(batch._id, item.idx, out.pdf);
                await items.updateOne(
                    { _id: item._id },
                    {
                        $set: {
                            status: 'rendered',
                            file,
                            bytes: out.pdf.length,
                            pages: out.pages ?? item.pages,
                            ms: Date.now() - t0,
                            renderedAt: new Date(),
                        },
                        $unset: { snapshotJson: '' }, // giải phóng doc sau khi có PDF
                    },
                );
            } catch (err) {
                const final = (item.attempt || 1) >= MAX_ATTEMPT;
                log('render lỗi', item.idx, err?.code || '', err?.message || err);
                await items.updateOne(
                    { _id: item._id },
                    {
                        $set: {
                            status: final ? 'failed' : 'frozen',
                            error: `${err?.code || 'ERROR'}: ${err?.message || 'render lỗi'}`,
                        },
                    },
                );
            }
            await refreshBatch(batch._id);
        } catch (err) {
            log('tick lỗi:', err?.message || err);
        } finally {
            running = false;
        }
    };

    const start = () => {
        if (timer) return;
        timer = setInterval(() => {
            tick().catch(() => {});
        }, TICK_MS);
        timer.unref?.();
    };
    const stop = () => {
        if (timer) clearInterval(timer);
        timer = null;
    };

    /** Đưa item dở dang về hàng đợi sau khi tiến trình chết. */
    const recover = async () => {
        await items.updateMany(
            { status: 'rendering', attempt: { $gte: MAX_ATTEMPT } },
            { $set: { status: 'failed', error: 'Bị gián đoạn quá số lần cho phép' } },
        );
        const r = await items.updateMany(
            { status: 'rendering' },
            { $set: { status: 'frozen', recoveredAt: new Date() } },
        );
        const f = await items.updateMany(
            { status: 'frozen', snapshotJson: { $exists: false } },
            { $set: { status: 'pending', recoveredAt: new Date() } },
        );
        if (r.modifiedCount || f.modifiedCount) log(`khôi phục: ${r.modifiedCount} đang render, ${f.modifiedCount} chưa có snapshot`);
        for (const b of await batches.find({ status: 'running' }).toArray()) await refreshBatch(b._id);
    };

    ensureIndexes().catch(() => {});

    return {
        stop,
        start,
        recover,
        tick,
        async create({ tenantId, createdBy, templateId, lang, paper, copies = 1, householdIds }) {
            if (!Array.isArray(householdIds) || !householdIds.length) {
                throw Object.assign(new Error('Chưa chọn hộ nào'), { status: 400, code: 'NO_HOUSEHOLDS' });
            }
            const now = new Date();
            const res = await batches.insertOne({
                tenantId,
                createdBy: createdBy || null,
                templateId,
                lang: lang || null,
                paper: paper || 'A3s',
                copies: Math.max(1, Math.min(20, Number(copies) || 1)),
                status: 'running',
                counts: { pending: householdIds.length, frozen: 0, rendering: 0, rendered: 0, failed: 0 },
                total: householdIds.length,
                createdAt: now,
                updatedAt: now,
                // Ghi rõ phạm vi: chỉ xuất PDF, chưa gửi máy in.
                kind: 'pdf-export',
            });
            const batchId = res.insertedId;
            const docs = householdIds.map((householdId, idx) => ({
                batchId,
                idx,
                tenantId,
                householdId: oid(householdId),
                code: String(householdId),
                label: '',
                status: 'pending',
                attempt: 0,
                createdAt: now,
            }));
            try {
                for (let i = 0; i < docs.length; i += 100) await items.insertMany(docs.slice(i, i + 100));
            } catch (err) {
                await batches.deleteOne({ _id: batchId });
                await items.deleteMany({ batchId });
                throw err;
            }
            start();
            return { id: String(batchId), total: docs.length, status: 'running' };
        },

        async list({ tenantId, limit = 20 }) {
            const rows = await batches
                .find({ tenantId }, { projection: { items: 0 } })
                .sort({ createdAt: -1 })
                .limit(Math.min(100, Number(limit) || 20))
                .toArray();
            return rows.map((b) => ({ ...b, id: String(b._id) }));
        },

        async get({ tenantId, id, itemStatus = '', limit = 200, offset = 0 }) {
            const _id = oid(id);
            if (!_id) throw Object.assign(new Error('id không hợp lệ'), { status: 400, code: 'BAD_ID' });
            const b = await batches.findOne({ _id, tenantId });
            if (!b) throw Object.assign(new Error('Không tìm thấy lượt xuất'), { status: 404, code: 'NOT_FOUND' });
            const filter = { batchId: _id };
            if (itemStatus) filter.status = itemStatus;
            const [list, itemTotal, counts] = await Promise.all([
                items.find(filter, { projection: { snapshotJson: 0, file: 0 } })
                    .sort({ idx: 1 }).skip(offset).limit(limit).toArray(),
                items.countDocuments(filter),
                countByStatus(_id),
            ]);
            return {
                ...b,
                id: String(b._id),
                counts,
                itemTotal,
                limit,
                offset,
                items: list.map((it) => ({ ...it, id: String(it._id), code: it.code, householdId: String(it.householdId) })),
            };
        },

        async setStatus({ tenantId, id, action }) {
            const _id = oid(id);
            if (!_id) throw Object.assign(new Error('id không hợp lệ'), { status: 400, code: 'BAD_ID' });
            const b = await batches.findOne({ _id, tenantId });
            if (!b) throw Object.assign(new Error('Không tìm thấy lượt xuất'), { status: 404, code: 'NOT_FOUND' });
            if (action === 'pause') {
                if (b.status !== 'running') throw Object.assign(new Error('Lượt này không đang chạy'), { status: 409, code: 'NOT_RUNNING' });
                await batches.updateOne({ _id }, { $set: { status: 'paused', updatedAt: new Date() } });
            } else if (action === 'resume') {
                if (b.status !== 'paused') throw Object.assign(new Error('Lượt này không bị tạm dừng'), { status: 409, code: 'NOT_PAUSED' });
                await batches.updateOne({ _id }, { $set: { status: 'running', updatedAt: new Date() } });
                start();
            } else if (action === 'cancel') {
                if (['done', 'done_with_errors', 'cancelled'].includes(b.status)) {
                    throw Object.assign(new Error('Lượt này đã kết thúc'), { status: 409, code: 'FINISHED' });
                }
                await items.updateMany(
                    { batchId: _id, status: { $in: ['pending', 'frozen'] } },
                    { $set: { status: 'cancelled', cancelledAt: new Date() } },
                );
                await batches.updateOne({ _id }, { $set: { status: 'cancelled', updatedAt: new Date() } });
            } else {
                throw Object.assign(new Error('Hành động không hợp lệ'), { status: 400, code: 'BAD_ACTION' });
            }
            await refreshBatch(_id);
            return this.get({ tenantId, id });
        },

        async retryFailed({ tenantId, id }) {
            const _id = oid(id);
            const b = await batches.findOne({ _id, tenantId });
            if (!b) throw Object.assign(new Error('Không tìm thấy lượt xuất'), { status: 404, code: 'NOT_FOUND' });
            const r = await items.updateMany(
                { batchId: _id, status: 'failed' },
                { $set: { status: 'pending', attempt: 0 }, $unset: { error: '' } },
            );
            if (r.modifiedCount) {
                await batches.updateOne(
                    { _id },
                    { $set: { status: 'running', updatedAt: new Date() } },
                );
                start();
            }
            return { retried: r.modifiedCount, batch: await this.get({ tenantId, id }) };
        },

        /** Trả file PDF của một item (đã render). */
        async itemFile({ tenantId, id, idx }) {
            const _id = oid(id);
            if (!_id) throw Object.assign(new Error('id không hợp lệ'), { status: 400, code: 'BAD_ID' });
            const b = await batches.findOne({ _id, tenantId }, { projection: { paper: 1 } });
            if (!b) throw Object.assign(new Error('Không tìm thấy lượt xuất'), { status: 404, code: 'NOT_FOUND' });
            const it = await items.findOne({ batchId: _id, idx: Number(idx) }, { projection: { snapshotJson: 0 } });
            if (!it || it.status !== 'rendered' || !it.file) {
                throw Object.assign(new Error('Lá này chưa có PDF'), { status: 404, code: 'NOT_RENDERED' });
            }
            const buf = await fs.readFile(it.file);
            return { buf, item: it };
        },

        async remove({ tenantId, id }) {
            const _id = oid(id);
            const b = await batches.findOne({ _id, tenantId });
            if (!b) throw Object.assign(new Error('Không tìm thấy lượt xuất'), { status: 404, code: 'NOT_FOUND' });
            await items.deleteMany({ batchId: _id });
            await batches.deleteOne({ _id });
            await fs.rm(dirOf(_id), { recursive: true, force: true });
            return { ok: true };
        },
    };
}
