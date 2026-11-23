/** Thành phần UI nhỏ, không framework: thoát HTML, toast, dialog, trạng thái. */

export const esc = (v) =>
    String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function toast(message, kind = '') {
    const box = document.getElementById('toasts');
    if (!box) return;
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = message;
    box.appendChild(el);
    setTimeout(() => el.remove(), kind === 'err' ? 6000 : 3500);
}

/** Dialog gốc của trình duyệt: có ESC, có focus trap, không cần code riêng. */
export function dialog({ title, body = '', confirmText = 'Đồng ý', cancelText = 'Huỷ', danger = false }) {
    return new Promise((resolve) => {
        const el = document.createElement('dialog');
        el.innerHTML = `
            <form method="dialog" class="dialog-body">
                <h2>${esc(title)}</h2>
                <div class="dialog-content">${body}</div>
            </form>
            <div class="dialog-actions">
                <button class="btn btn-ghost" value="cancel">${esc(cancelText)}</button>
                <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" value="ok">${esc(confirmText)}</button>
            </div>`;
        document.body.appendChild(el);
        el.showModal();
        const done = (value) => {
            el.close();
            el.remove();
            resolve(value);
        };
        el.addEventListener('close', () => resolve(el.returnValue === 'ok'));
        el.querySelectorAll('.dialog-actions button').forEach((b) =>
            b.addEventListener('click', (e) => {
                e.preventDefault();
                done(b.value === 'ok');
            }),
        );
    });
}

/** Hộp thoại chỉ có nội dung (form tự viết bên trong), resolve khi đóng. */
export function openSheet(html, { onMount } = {}) {
    const el = document.createElement('dialog');
    el.innerHTML = `<div class="dialog-body">${html}</div>`;
    document.body.appendChild(el);
    el.showModal();
    el.addEventListener('close', () => el.remove());
    if (onMount) onMount(el);
    return el;
}

export function confirmDanger(title, body, confirmText = 'Xoá') {
    return dialog({ title, body, confirmText, danger: true });
}

export const relTime = (iso) => {
    if (!iso) return '—';
    const t = new Date(iso).getTime();
    if (!Number.isFinite(t)) return '—';
    const diff = Date.now() - t;
    if (diff < 60_000) return 'vừa xong';
    if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} phút trước`;
    if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} giờ trước`;
    if (diff < 30 * 86_400_000) return `${Math.floor(diff / 86_400_000)} ngày trước`;
    return new Date(iso).toLocaleDateString('vi-VN');
};

export const JOB_LABEL = {
    queued: 'Chờ in',
    claimed: 'Máy in đã nhận',
    printed: 'Đã gửi máy in',
    simulated: 'Giả lập (không ra giấy)',
    failed: 'Lỗi',
};

export const jobChip = (job) => {
    const status = job?.status || 'queued';
    const cls = ['queued', 'claimed', 'printed', 'simulated', 'failed'].includes(status) ? status : 'queued';
    return `<span class="chip chip-${cls}">${esc(JOB_LABEL[cls] || status)}</span>`;
};

export const skeleton = (rows = 4) =>
    `<div class="skel" aria-busy="true" aria-label="Đang tải">${'<div class="skel-row"></div>'.repeat(rows)}</div>`;

export const emptyState = (title, text, actionHtml = '') =>
    `<div class="empty"><h3>${esc(title)}</h3><p>${esc(text)}</p>${actionHtml}</div>`;

export const errorBox = (err, retryHtml = '') => `
    <div class="errorbox" role="alert">
        <h3>Không tải được</h3>
        <p class="small">${esc(err?.message || 'Lỗi không xác định')}</p>
        ${err?.code ? `<code>${esc(err.code)}</code>` : ''}
        ${retryHtml}
    </div>`;

/** Nút "Thử lại" gắn data-retry; view tự bắt sự kiện ở container. */
export const retryBtn = '<button class="btn btn-sm" data-retry="1">Thử lại</button>';

/** Thu gọn khoảng trắng + bỏ thẻ để so nội dung preview. */
export const plain = (html) =>
    String(html || '')
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

export const nameOf = (p) => p?.nameRaw || [p?.name?.qn, p?.name?.nom].filter(Boolean).join(' / ') || '(chưa đặt tên)';

export const downloadBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
};

/** Gắn submit handler an toàn: khoá nút khi đang gửi, hiện lỗi tại chỗ. */
export async function busy(btn, fn) {
    if (!btn) return fn();
    const old = btn.getAttribute('aria-busy');
    btn.setAttribute('aria-busy', 'true');
    btn.disabled = true;
    try {
        return await fn();
    } finally {
        btn.disabled = false;
        if (old === null) btn.removeAttribute('aria-busy');
        else btn.setAttribute('aria-busy', old);
    }
}

export const formValues = (form) => Object.fromEntries(new FormData(form).entries());

export const debounce = (fn, ms = 250) => {
    let t;
    return (...args) => {
        clearTimeout(t);
        t = setTimeout(() => fn(...args), ms);
    };
};
