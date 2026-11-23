/**
 * Hàng đợi việc in — hiển thị trạng thái TRUNG THỰC:
 * queued (mới xếp hàng) → claimed (agent đã nhận) → printed (agent báo đã gửi driver)
 * / simulated (agent chạy dry-run, KHÔNG có giấy ra) / failed (agent báo lỗi).
 * Không có bằng chứng giấy đã ra máy ⇒ UI không được nói "đã in xong".
 */

import * as API from '../api.js';
import { esc, toast, skeleton, errorBox, retryBtn, emptyState, relTime, jobChip, dialog, busy, downloadBlob } from '../ui.js';
import { go } from '../nav.js';

const FILTERS = [
    ['', 'Tất cả'],
    ['queued', 'Đang chờ'],
    ['claimed', 'Agent đã nhận'],
    ['printed', 'Đã gửi máy in'],
    ['simulated', 'Chạy thử'],
    ['failed', 'Lỗi'],
];

const NOTE = {
    queued: 'Đã tạo lệnh. Chờ Windows Print Agent trong mạng nội bộ nhận.',
    claimed: 'Agent đã nhận lệnh và đang xử lý.',
    printed: 'Agent báo đã gửi lệnh sang driver máy in. Hệ thống chưa xác minh được giấy đã ra.',
    simulated: 'Agent chạy chế độ thử (dry-run): KHÔNG có giấy nào ra. Dùng để kiểm tra luồng.',
    failed: 'Agent báo lỗi. Xem chi tiết bên dưới.',
};

export async function mountJobs({ main, setTitle, setBack, setActions }) {
    setTitle('Việc in');
    setBack(1);
    setActions('');
    let status = '';
    let timer = null;
    let list = [];

    main.innerHTML = `
      <div class="stack">
        <div class="chips" id="jb-filters">
          ${FILTERS.map(([v, l]) => `<button class="chip-btn" data-status="${v}" aria-pressed="${v === ''}">${esc(l)}</button>`).join('')}
        </div>
        <div class="notice small"><span>Muốn in sớ mới? Mở <a href="#/templates">Lòng sớ</a> → chọn hộ → <strong>In / PDF</strong>.</span></div>
        <div id="jb-list">${skeleton(4)}</div>
      </div>`;

    const listEl = main.querySelector('#jb-list');

    const draw = () => {
        if (!list.length) {
            listEl.innerHTML = emptyState(
                status ? 'Không có việc ở trạng thái này' : 'Chưa có việc in nào',
                'Tạo lệnh in từ màn hình soạn sớ.',
            );
            return;
        }
        listEl.innerHTML = `<div class="list">${list
            .map(
                (j) => `<button class="item" data-job="${j.id}">
                  <div class="item-main">
                    <span class="item-title">Lòng sớ #${j.templateId} <span class="muted small">· hộ ${j.householdId.slice(-6)}</span></span>
                    <span class="item-sub">${esc(j.paper)} · ${esc(relTime(j.createdAt))}${j.dryRun ? ' · chạy thử' : ''}</span>
                  </div>
                  ${jobChip(j)}
                </button>`,
            )
            .join('')}</div>`;
        listEl.querySelectorAll('[data-job]').forEach((b) =>
            b.addEventListener('click', () => showJob(list.find((x) => x.id === b.dataset.job))),
        );
    };

    const load = async ({ quiet = false } = {}) => {
        if (!quiet) listEl.innerHTML = skeleton(4);
        try {
            const out = await API.print.jobs(status ? { status } : {});
            list = out.items || [];
            draw();
            schedule();
        } catch (err) {
            // Lỗi tạm (mất mạng, 5xx): vẫn thử lại để trạng thái job không bị "đóng băng".
            if (quiet) {
                schedule();
                return;
            }
            listEl.innerHTML = errorBox(err, retryBtn);
            listEl.querySelector('[data-retry]')?.addEventListener('click', () => load());
        }
    };

    const schedule = () => {
        if (timer) clearTimeout(timer);
        const busyJobs = list.some((j) => j.status === 'queued' || j.status === 'claimed');
        if (!busyJobs) return;
        timer = setTimeout(() => load({ quiet: true }), 5000);
    };

    main.querySelectorAll('[data-status]').forEach((b) =>
        b.addEventListener('click', () => {
            status = b.dataset.status;
            main.querySelectorAll('[data-status]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
            load();
        }),
    );

    function showJob(job) {
        if (!job) return;
        const el = document.createElement('dialog');
        el.innerHTML = `
          <div class="dialog-body">
            <h2>Lệnh in</h2>
            <dl class="kv">
              <dt>Trạng thái</dt><dd>${jobChip(job)}</dd>
              <dt>Lòng sớ</dt><dd>#${job.templateId}</dd>
              <dt>Hộ</dt><dd class="mono">${esc(job.householdId)}</dd>
              <dt>Khổ giấy</dt><dd>${esc(job.paper)}</dd>
              <dt>Tạo lúc</dt><dd>${esc(relTime(job.createdAt))}</dd>
              ${job.claimedBy ? `<dt>Agent</dt><dd class="mono">${esc(job.claimedBy)}</dd>` : ''}
              ${job.finishedAt ? `<dt>Kết thúc</dt><dd>${esc(relTime(job.finishedAt))}</dd>` : ''}
            </dl>
            <p class="small">${esc(NOTE[job.status] || '')}</p>
            ${job.error ? `<pre class="mono small err">${esc(job.error)}</pre>` : ''}
          </div>
          <div class="dialog-actions">
            <button class="btn btn-ghost" value="close">Đóng</button>
            <button class="btn" id="jb-pdf">Tải PDF</button>
          </div>`;
        document.body.appendChild(el);
        el.showModal();
        el.addEventListener('close', () => el.remove());
        el.querySelector('button[value="close"]').addEventListener('click', () => el.close());
        el.querySelector('#jb-pdf').addEventListener('click', async (e) => {
            await busy(e.currentTarget, async () => {
                try {
                    const blob = await API.print.pdf(job.id);
                    downloadBlob(blob, `so-job-${job.id.slice(-6)}.pdf`);
                } catch (err) {
                    toast(err.message || 'Không tải được PDF', 'err');
                }
            });
        });
    }

    await load();
    return () => {
        if (timer) clearTimeout(timer);
    };
}

export { go };
