/**
 * Service worker: chỉ cache APP SHELL.
 *
 * Tuyệt đối KHÔNG cache /v1/* — response ở đó chứa dữ liệu hộ/tín chủ của một mã thầy;
 * cache chung sẽ rò dữ liệu giữa các tenant trên cùng một thiết bị.
 * Offline: mở được khung ứng dụng và báo "mất mạng", không giả vờ có dữ liệu.
 */

const VERSION = 'vls-shell-v12';
const SHELL = [
    '/',
    '/w/app.css',
    '/w/manifest.webmanifest',
    '/w/icons/icon-192.png',
    '/w/icons/icon-512.png',
    '/w/js/main.js',
    '/w/js/api.js',
    '/w/js/ui.js',
    '/w/js/nav.js',
    '/w/js/views/auth.js',
    '/w/js/views/workspace.js',
    '/w/js/views/households.js',
    '/w/js/views/templates.js',
    '/w/js/views/editor.js',
    '/w/js/views/jobs.js',
    '/w/js/views/account.js',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches
            .open(VERSION)
            .then((c) => c.addAll(SHELL))
            .then(() => self.skipWaiting()),
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
            .then(() => self.clients.claim()),
    );
});

const isApi = (url) => url.pathname.startsWith('/v1/') || url.pathname === '/health';

// Máy chủ gắn `Vary: Origin` (CORS) cho mọi response; mục precache lấy từ SW không có
// header Origin nên request thật của trang sẽ trượt cache nếu so Vary. Bỏ Vary khi match.
const fromCache = (req) => caches.match(req, { ignoreVary: true });
const unavailable = () => new Response('', { status: 504, statusText: 'Offline' });

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    // Dữ liệu nghiệp vụ: luôn đi mạng, không bao giờ đọc/ghi cache.
    if (isApi(url)) return;

    if (req.mode === 'navigate') {
        event.respondWith(
            fetch(req)
                .then((res) => {
                    const copy = res.clone();
                    caches.open(VERSION).then((c) => c.put('/', copy));
                    return res;
                })
                .catch(async () => (await fromCache('/')) || unavailable()),
        );
        return;
    }

    event.respondWith(
        fromCache(req).then((hit) => {
            const net = fetch(req)
                .then((res) => {
                    if (res.ok) caches.open(VERSION).then((c) => c.put(req, res.clone()));
                    return res;
                })
                .catch(() => hit || unavailable());
            return hit || net;
        }),
    );
});
