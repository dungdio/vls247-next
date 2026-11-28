/**
 * D3 — xuất PDF hàng loạt: tạo lượt, theo dõi, tạm dừng/tiếp tục, tải 1 lá, huỷ.
 *
 * Bằng chứng đo thật: trạng thái từng lá (pending→frozen→rendering→rendered),
 * file PDF có thật trên đĩa (tải qua API, đếm byte), pause giữa chừng rồi resume,
 * huỷ phần còn lại. Không kiểm "in giấy" vì chưa được duyệt.
 */
const BASE = process.env.VLS_BASE || 'http://127.0.0.1:3110';
const EMAIL = process.env.VLS_EMAIL || 'uat@vlso247.test';
const PASS = process.env.VLS_PASS || 'UatTest2026!';
const TPL = Number(process.env.VLS_TPL || 504);
const N = Number(process.env.VLS_N || 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const j = async (r) => {
    const t = await r.text();
    try {
        return JSON.parse(t);
    } catch {
        throw new Error(`${r.status}: ${t.slice(0, 300)}`);
    }
};

async function main() {
    const login = await j(await fetch(`${BASE}/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: EMAIL, password: PASS }) }));
    const H = { authorization: `Bearer ${login.token}`, 'content-type': 'application/json' };
    const out = {};

    const list = await j(await fetch(`${BASE}/v1/households?hasPersons=1&limit=200`, { headers: H }));
    const ids = (list.items || []).slice(0, N).map((h) => h.id);
    if (ids.length < 3) throw new Error('cần ít nhất 3 hộ có tín chủ để test');
    out.picked = ids.length;

    // 1) tạo lượt
    const created = await j(await fetch(`${BASE}/v1/print/batches`, { method: 'POST', headers: H, body: JSON.stringify({ templateId: TPL, householdIds: ids, paper: 'A3s' }) }));
    out.batch = created;
    const bid = created.id;

    // 2) tạm dừng ngay rồi tiếp tục (chứng minh pause/resume có thật)
    await sleep(600);
    const paused = await j(await fetch(`${BASE}/v1/print/batches/${bid}/pause`, { method: 'POST', headers: H, body: '{}' }));
    out.afterPause = { status: paused.status, counts: paused.counts };

    // 3) tiếp tục và chờ xong
    await j(await fetch(`${BASE}/v1/print/batches/${bid}/resume`, { method: 'POST', headers: H, body: '{}' }));
    const t0 = Date.now();
    let cur = null;
    for (let i = 0; i < 240; i++) {
        cur = await j(await fetch(`${BASE}/v1/print/batches/${bid}`, { headers: H }));
        if (['done', 'done_with_errors', 'cancelled'].includes(cur.status)) break;
        await sleep(500);
    }
    out.final = { status: cur.status, counts: cur.counts, ms: Date.now() - t0 };
    out.itemsSample = cur.items.slice(0, 3).map((it) => ({ idx: it.idx, status: it.status, bytes: it.bytes, ms: it.ms, label: it.label }));

    // 4) tải 1 lá PDF đã render
    const doneItem = cur.items.find((it) => it.status === 'rendered');
    if (doneItem) {
        const r = await fetch(`${BASE}/v1/print/batches/${bid}/items/${doneItem.idx}/pdf`, { headers: H });
        const buf = Buffer.from(await r.arrayBuffer());
        out.pdf = { status: r.status, bytes: buf.length, isPdf: buf.slice(0, 4).toString() === '%PDF' };
    }

    // 5) lượt thứ hai rồi huỷ giữa chừng
    const created2 = await j(await fetch(`${BASE}/v1/print/batches`, { method: 'POST', headers: H, body: JSON.stringify({ templateId: TPL, householdIds: ids, paper: 'A3s' }) }));
    await sleep(400);
    const cancelled = await j(await fetch(`${BASE}/v1/print/batches/${created2.id}/cancel`, { method: 'POST', headers: H, body: '{}' }));
    out.cancel = { status: cancelled.status, counts: cancelled.counts };
    await sleep(1200);
    // lá đang render dở lúc huỷ vẫn có thể hoàn tất sau đó → chờ trạng thái ổn định
    let afterCancel = await j(await fetch(`${BASE}/v1/print/batches/${created2.id}`, { headers: H }));
    for (let i = 0; i < 10; i++) {
        await sleep(400);
        const again = await j(await fetch(`${BASE}/v1/print/batches/${created2.id}`, { headers: H }));
        if (JSON.stringify(again.counts) === JSON.stringify(afterCancel.counts)) break;
        afterCancel = again;
    }
    const ac = afterCancel.counts;
    out.cancelStable = { status: afterCancel.status, rendered: ac.rendered, cancelled: ac.cancelled || 0, inFlight: ac.rendering };

    // 6) danh sách lượt
    const ls = await j(await fetch(`${BASE}/v1/print/batches`, { headers: H }));
    out.listCount = (ls.items || []).length;

    // dọn 2 lượt test
    await fetch(`${BASE}/v1/print/batches/${bid}`, { method: 'DELETE', headers: H });
    await fetch(`${BASE}/v1/print/batches/${created2.id}`, { method: 'DELETE', headers: H });

    console.log(JSON.stringify(out, null, 2));
    const ok =
        out.final.counts.rendered === ids.length &&
        out.final.counts.failed === 0 &&
        out.pdf?.isPdf === true &&
        out.pdf.bytes > 10000 &&
        out.cancel.status === 'cancelled' &&
        out.afterPause.status === 'paused' &&
        out.afterPause.counts.rendered < ids.length &&
        out.cancelStable.cancelled + out.cancelStable.rendered + (out.cancelStable.inFlight || 0) === ids.length;
    console.log(ok ? 'OK d3-batch' : 'FAIL d3-batch');
    process.exit(ok ? 0 : 1);
}

main().catch((e) => {
    console.error('FAIL', e.message);
    process.exit(1);
});
