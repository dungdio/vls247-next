/** Điều hướng + trạng thái "chưa lưu" dùng chung giữa router và view. */

let leaveGuard = null; // () => string|null : trả lời "có gì chưa lưu?"

export const go = (hash) => {
    if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
    else location.hash = hash;
};

export const setLeaveGuard = (fn) => {
    leaveGuard = fn;
};

export const checkLeave = () => (leaveGuard ? leaveGuard() : null);

export const clearLeaveGuard = () => {
    leaveGuard = null;
};

/** Rời trang thật (tải lại/đóng tab) khi còn thay đổi chưa lưu. */
export const armUnloadGuard = (on) => {
    window.onbeforeunload = on ? (e) => {
        e.preventDefault();
        e.returnValue = '';
        return '';
    } : null;
};

const ICONS = {
    bench: '<path d="M3 20h18"/><path d="M5 20V9l7-5 7 5v11"/><path d="M9 20v-6h6v6"/>',
    households: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/>',
    templates: '<path d="M5 3h9l5 5v13H5z"/><path d="M14 3v5h5"/><path d="M8 13h8M8 17h5"/>',
    jobs: '<path d="M7 8V3h10v5"/><path d="M5 8h14v8H5z"/><path d="M7 16h10v5H7z"/>',
    account: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 21c0-4 3.4-6 7.5-6s7.5 2 7.5 6"/>',
};

export const NAV_ITEMS = [
    ['bench', '#/w', 'Bàn làm việc'],
    ['households', '#/households', 'Hộ'],
    ['templates', '#/templates', 'Lòng sớ'],
    ['jobs', '#/jobs', 'Việc in'],
    ['account', '#/account', 'Tài khoản'],
];

export const navIcon = (key) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"
        stroke-linejoin="round" aria-hidden="true">${ICONS[key] || ''}</svg>`;

export const renderNav = (active) => {
    const link = ([key, href, label]) =>
        `<a href="${href}" data-nav="${key}"${key === active ? ' aria-current="page"' : ''}>${navIcon(key)}<span>${label}</span></a>`;
    const d = document.getElementById('nav-desktop');
    const m = document.getElementById('nav-mobile');
    if (d) d.innerHTML = NAV_ITEMS.map(link).join('');
    if (m) m.innerHTML = NAV_ITEMS.map(link).join('');
};
