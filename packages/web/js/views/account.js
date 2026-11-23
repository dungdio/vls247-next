/**
 * Tài khoản: danh tính, tenant, cài PWA, đăng xuất.
 * Không có refresh token ở backend ⇒ phiên hết hạn thì api.js tự đăng xuất và báo.
 */

import { session, auth } from '../api.js';
import { esc, toast, dialog } from '../ui.js';
import { go } from '../nav.js';

export async function mountAccount({ main, setTitle, setBack, setActions }) {
    setTitle('Tài khoản');
    setBack(1);
    setActions('');

    let me = session.user || {};
    try {
        me = await auth.me();
        session.save(session.token, me);
    } catch (err) {
        if (err?.status === 401) return null;
    }

    const standalone =
        window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

    main.innerHTML = `
      <div class="stack">
        <div class="card">
          <div class="card-head"><h2>${esc(me.email || 'Tài khoản')}</h2></div>
          <dl class="kv">
            <dt>Vai trò</dt><dd>${esc(me.role || 'user')}</dd>
            <dt>Mã thầy (tenant)</dt><dd class="mono small">${esc(me.tenantId || '—')}</dd>
            <dt>Dữ liệu</dt><dd>Chỉ thấy sớ và hộ của mã thầy này</dd>
          </dl>
        </div>

        <div class="card stack tight" id="ac-install">
          <h2>Cài lên điện thoại / máy tính</h2>
          <p class="small muted">Cài để mở như ứng dụng riêng, có biểu tượng ngoài màn hình chính. Vẫn cần mạng để xem và lưu sớ.</p>
          ${standalone ? '<p class="small ok">Đang chạy dạng ứng dụng đã cài.</p>' : '<button class="btn" id="ac-install-btn" hidden>Cài ứng dụng</button><p class="small muted" id="ac-install-hint">Trên Android Chrome: menu ⋮ → “Thêm vào màn hình chính”. Trên iPhone Safari: nút Chia sẻ → “Thêm vào MH chính”.</p>'}
        </div>

        <div class="card stack tight">
          <h2>Phiên đăng nhập</h2>
          <p class="small muted">Đăng xuất sẽ xoá dữ liệu tạm của mã thầy khỏi thiết bị này.</p>
          <button class="btn btn-danger" id="ac-logout">Đăng xuất</button>
        </div>
      </div>`;

    const btn = main.querySelector('#ac-install-btn');
    const hint = main.querySelector('#ac-install-hint');
    const showInstall = () => {
        if (!btn) return;
        btn.hidden = !window.__vlsInstall?.available();
        if (hint) hint.hidden = !btn.hidden;
    };
    showInstall();
    window.addEventListener('vls:installable', showInstall);
    btn?.addEventListener('click', async () => {
        const p = window.__vlsInstall?.take();
        if (!p) return;
        try {
            await p.prompt();
            const choice = await p.userChoice;
            toast(choice?.outcome === 'accepted' ? 'Đã bắt đầu cài' : 'Chưa cài', choice?.outcome === 'accepted' ? 'ok' : '');
        } catch {
            toast('Trình duyệt không cho cài từ đây', 'err');
        }
        showInstall();
    });

    main.querySelector('#ac-logout').addEventListener('click', async () => {
        const ok = await dialog({
            title: 'Đăng xuất?',
            body: '<p class="small">Dữ liệu tạm trên máy sẽ bị xoá. Sớ đã lưu trên server vẫn còn.</p>',
            confirmText: 'Đăng xuất',
            cancelText: 'Ở lại',
            danger: true,
        });
        if (!ok) return;
        session.clear();
        location.hash = '';
        location.reload();
    });

    return () => window.removeEventListener('vls:installable', showInstall);
}
