/**
 * Bootstrap + router (hash). Không framework: mỗi route là một hàm mount() tự dựng
 * DOM trong #main và trả về hàm cleanup nếu cần.
 */

import { session, auth, ApiError } from './api.js';
import { renderNav, setLeaveGuard, armUnloadGuard, checkLeave } from './nav.js';
import { esc, toast, dialog } from './ui.js';
import { mountAuth } from './views/auth.js';
import { mountWorkspace } from './views/workspace.js';
import { mountHouseholds, mountHousehold } from './views/households.js';
import { mountTemplates } from './views/templates.js';
import { mountJobs } from './views/jobs.js';
import { mountAccount } from './views/account.js';
import { mountEditor } from './views/editor.js';

const $ = (s) => document.querySelector(s);

const ROUTES = [
    // D0: bàn làm việc là cửa vào chính — một ngữ cảnh cho tìm hộ → xem sớ → PDF.
    { re: /^#\/w(?:\/([0-9a-f]{24}))?$/, nav: 'bench', title: 'Bàn làm việc', mount: mountWorkspace, ws: true, depth: 1 },
    { re: /^#\/households$/, nav: 'households', title: 'Hộ gia đình', mount: mountHouseholds },
    { re: /^#\/households\/([0-9a-f]{24})$/, nav: 'households', title: 'Hộ', mount: mountHousehold, depth: 2 },
    { re: /^#\/templates$/, nav: 'templates', title: 'Lòng sớ', mount: mountTemplates },
    { re: /^#\/jobs$/, nav: 'jobs', title: 'Việc in', mount: mountJobs },
    { re: /^#\/account$/, nav: 'account', title: 'Tài khoản', mount: mountAccount },
    {
        re: /^#\/so\/([0-9a-f]{24})(?:\/(\d+))?$/,
        nav: 'households',
        title: 'Soạn sớ',
        mount: mountEditor,
        depth: 3,
    },
];

let cleanup = null;
let currentKey = '';

const setTitle = (t) => {
    document.title = t ? `${t} · VLS247` : 'VLS247';
    const el = $('#page-title');
    if (el) el.textContent = t || '';
};

const setActions = (html = '') => {
    const box = $('#topbar-actions');
    if (box) box.innerHTML = html;
};

const setBack = (depth) => {
    const b = $('#btn-back');
    if (!b) return;
    b.hidden = depth < 2;
};

const showShell = (on) => {
    $('#shell').hidden = !on;
    $('#boot').hidden = true;
};

export const ctxBase = { setTitle, setActions };

async function showLogin(message = '') {
    showShell(false);
    setLeaveGuard(null);
    armUnloadGuard(false);
    document.title = 'Đăng nhập · VLS247';
    await mountAuth({ message });
}

async function route() {
    const hash = location.hash || '#/w';
    if (!session.token) return showLogin();

    const match = ROUTES.find((r) => r.re.test(hash));
    if (!match) {
        location.replace('#/w');
        return;
    }

    const key = hash;
    if (key !== currentKey && checkLeave()) {
        const leave = await dialog({
            title: 'Còn thay đổi chưa lưu',
            body: '<p class="small">Nếu rời trang bây giờ, các thay đổi vừa nhập sẽ mất.</p>',
            confirmText: 'Rời trang',
            cancelText: 'Ở lại',
            danger: true,
        });
        if (!leave) {
            // Trả URL về route đang mở mà không chạy lại mount.
            history.replaceState(null, '', currentKey || '#/households');
            return;
        }
    }

    const prev = currentKey;
    currentKey = key;
    if (typeof cleanup === 'function') cleanup();
    cleanup = null;
    setLeaveGuard(null);
    armUnloadGuard(false);

    showShell(true);
    const loginView = $('#view-login');
    if (loginView) loginView.hidden = true;
    // Bàn làm việc cần toàn bộ chiều cao khung; các màn khác giữ layout trang.
    const shellEl = $('#shell');
    if (shellEl) shellEl.classList.toggle('is-ws', !!match.ws);
    const mainEl = $('#main');
    if (mainEl) mainEl.classList.toggle('main-ws', !!match.ws);
    const who = $('#who');
    if (who) who.textContent = (session.user && (session.user.email || session.user.role)) || '';
    renderNav(match.nav);
    setTitle(match.title);
    setActions('');
    setBack(match.depth || 1);

    const params = hash.match(match.re).slice(1);
    const main = $('#main');
    main.innerHTML = '';
    main.scrollTop = 0;
    window.scrollTo(0, 0);

    try {
        const replaceRoute = (next) => {
            currentKey = next;
            history.replaceState(null, '', next);
        };
        const result = await match.mount({ params, main, prev, setTitle, setActions, setBack, replaceRoute });
        cleanup = result || null;
    } catch (err) {
        if (err?.code === 'UNAUTHORIZED') return;
        main.innerHTML = `<div class="errorbox" role="alert"><h3>Không mở được màn hình</h3>
            <p class="small">${esc(err?.message || 'Lỗi không xác định')}</p></div>`;
        if (!(err instanceof ApiError)) console.error(err);
    }
}

const wireShell = () => {
    $('#btn-back')?.addEventListener('click', () => history.back());
    document.addEventListener('click', (e) => {
        const a = e.target.closest('a[data-nav]');
        if (!a) return;
        const href = a.getAttribute('href');
        if (!href || href.startsWith('http')) return;
        // Để router xử lý rời trang (có thể đang có thay đổi chưa lưu).
        if (checkLeave()) {
            e.preventDefault();
            location.hash = href.slice(1);
        }
    });
};

/**
 * Ba trạng thái mất kết nối phải phân biệt:
 *  - mất mạng máy (navigator.onLine = false);
 *  - mất máy chủ (LAN vẫn "online" nhưng tiến trình API tắt) — api.js báo qua `vls:net`;
 *  - có lại: thăm dò /health mỗi 5 s để tự ẩn thanh cảnh báo, không bắt người dùng F5.
 */
const wireNetwork = () => {
    const bar = $('#offline-bar');
    let serverDown = false;
    let poller = 0;

    const paint = () => {
        if (!bar) return;
        const serverOnly = serverDown && navigator.onLine;
        bar.hidden = !(serverDown || !navigator.onLine);
        bar.textContent = serverOnly
            ? 'Không kết nối được máy chủ — dữ liệu đang xem vẫn hiển thị, thao tác mới sẽ không lưu được.'
            : 'Mất mạng — thao tác cần máy chủ sẽ không lưu được.';
    };

    const stopPoll = () => {
        if (poller) clearInterval(poller);
        poller = 0;
    };

    const probe = async () => {
        try {
            const res = await fetch('/health', { cache: 'no-store' });
            if (!res.ok) return;
            const wasDown = serverDown;
            serverDown = false;
            stopPoll();
            paint();
            if (wasDown) toast('Đã kết nối lại máy chủ');
        } catch {
            /* còn mất kết nối: giữ thanh cảnh báo */
        }
    };

    window.addEventListener('vls:net', (e) => {
        serverDown = !!e.detail?.serverDown;
        if (serverDown && navigator.onLine && !poller) poller = setInterval(probe, 5000);
        if (!serverDown) stopPoll();
        paint();
    });
    window.addEventListener('online', () => {
        paint();
        probe();
    });
    window.addEventListener('offline', () => {
        paint();
        toast('Mất mạng — dữ liệu mới sẽ không lưu được', 'err');
    });
    // Mở app từ cache của service worker khi server đã tắt: thăm dò ngay lần đầu.
    probe();
    paint();
};

// Nút "Cài ứng dụng" ở trang Tài khoản cần đúng sự kiện beforeinstallprompt,
// mà sự kiện này chỉ bắn một lần rất sớm — bắt ở đây rồi để view lấy ra dùng.
const install = { prompt: null };
window.__vlsInstall = {
    available: () => !!install.prompt,
    take: () => {
        const p = install.prompt;
        install.prompt = null;
        return p;
    },
};
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    install.prompt = e;
    window.dispatchEvent(new Event('vls:installable'));
});

const registerSW = () => {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
            /* SW là tiện ích; lỗi đăng ký không được chặn ứng dụng */
        });
    });
};

const boot = async () => {
    wireShell();
    wireNetwork();
    registerSW();

    window.addEventListener('hashchange', route);
    window.addEventListener('vls:expired', () => {
        toast('Phiên đăng nhập đã hết hạn', 'err');
        currentKey = '';
        showLogin('Phiên đăng nhập đã hết. Đăng nhập lại để tiếp tục.');
    });

    if (!session.token) return showLogin();

    // Xác thực token còn hiệu lực trước khi vẽ shell (tránh màn hình trống rồi văng ra).
    try {
        const me = await auth.me();
        session.save(session.token, me);
    } catch (err) {
        if (err?.status === 401) return showLogin('Phiên đăng nhập đã hết. Đăng nhập lại để tiếp tục.');
        // Lỗi mạng: vẫn cho vào, view sẽ hiện lỗi và nút thử lại.
    }
    await route();
};

boot();
