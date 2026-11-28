/**
 * Lớp gọi API + phiên đăng nhập.
 * Token để trong localStorage (một origin, không cookie cross-site); mọi lỗi mạng
 * và lỗi HTTP đều đi qua một kiểu ApiError để view chỉ phải xử lý một hình dạng.
 */

const TOKEN_KEY = 'vls.token';
const USER_KEY = 'vls.user';
const PREFIX = 'vls.tenant:';

export class ApiError extends Error {
    constructor(status, code, message, payload) {
        super(message || code || `HTTP ${status}`);
        this.name = 'ApiError';
        this.status = status;
        this.code = code || (status === 401 ? 'UNAUTHORIZED' : 'HTTP_ERROR');
        this.payload = payload;
    }
}

/**
 * Máy chủ có phản hồi được không. Khác navigator.onLine: mạng LAN vẫn "online"
 * khi tiến trình server đã tắt, nên phải dựa vào kết quả request thật.
 */
let serverDown = false;
const setServerDown = (down) => {
    if (serverDown === down) return;
    serverDown = down;
    window.dispatchEvent(new CustomEvent('vls:net', { detail: { serverDown: down } }));
};
export const serverUnreachable = () => serverDown;

export const session = {
    get token() {
        return localStorage.getItem(TOKEN_KEY) || '';
    },
    get user() {
        try {
            return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
        } catch {
            return null;
        }
    },
    save(token, user) {
        localStorage.setItem(TOKEN_KEY, token);
        localStorage.setItem(USER_KEY, JSON.stringify(user));
    },
    /** Xoá cả cache theo tenant: token thuộc về một thầy, dữ liệu thầy khác không được ở lại. */
    clear() {
        const user = this.user;
        if (user && user.tenantId) {
            for (const k of Object.keys(localStorage)) {
                if (k.startsWith(PREFIX + user.tenantId)) localStorage.removeItem(k);
            }
        }
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
    },
};

export const cache = {
    get(key, maxAgeMs) {
        const user = session.user;
        if (!user || !user.tenantId) return null;
        const raw = localStorage.getItem(PREFIX + user.tenantId + key);
        if (!raw) return null;
        try {
            const { at, value } = JSON.parse(raw);
            if (maxAgeMs && Date.now() - at > maxAgeMs) return null;
            return value;
        } catch {
            return null;
        }
    },
    set(key, value) {
        const user = session.user;
        if (!user || !user.tenantId) return;
        try {
            localStorage.setItem(PREFIX + user.tenantId + key, JSON.stringify({ at: Date.now(), value }));
        } catch {
            /* quota: bỏ cache, không làm hỏng thao tác */
        }
    },
};

const headers = (extra) => {
    const h = { accept: 'application/json', ...extra };
    if (session.token) h.authorization = `Bearer ${session.token}`;
    return h;
};

async function toError(res, fallback) {
    let payload = null;
    try {
        payload = await res.json();
    } catch {
        /* body không phải JSON */
    }
    const code = payload?.error?.code || payload?.code;
    const message = payload?.error?.message || payload?.message || fallback;
    return new ApiError(res.status, code, message, payload);
}

/** Gọi JSON. Ném ApiError; mất mạng → status 0, code OFFLINE. */
export async function api(path, { method = 'GET', body, signal } = {}) {
    const init = { method, headers: headers(), signal };
    if (body !== undefined) {
        init.headers['content-type'] = 'application/json';
        init.body = JSON.stringify(body);
    }
    let res;
    try {
        res = await fetch(path, init);
        setServerDown(false);
    } catch (err) {
        if (err.name === 'AbortError') throw err;
        setServerDown(true);
        throw new ApiError(0, 'OFFLINE', 'Không kết nối được máy chủ');
    }
    if (res.status === 401) {
        session.clear();
        window.dispatchEvent(new CustomEvent('vls:expired'));
        throw new ApiError(401, 'UNAUTHORIZED', 'Phiên đăng nhập đã hết, vui lòng đăng nhập lại');
    }
    if (!res.ok) throw await toError(res, `Lỗi máy chủ (${res.status})`);
    if (res.status === 204) return null;
    const type = res.headers.get('content-type') || '';
    if (!type.includes('json')) return res;
    const text = await res.text();
    return text ? JSON.parse(text) : null;
}

/** Tải PDF/binary. Vẫn dùng token, không dựng URL công khai. */
export async function apiBlob(path, { method = 'GET', body, signal } = {}) {
    const init = { method, headers: headers(), signal };
    if (body !== undefined) {
        init.headers['content-type'] = 'application/json';
        init.body = JSON.stringify(body);
    }
    let res;
    try {
        res = await fetch(path, init);
        setServerDown(false);
    } catch (err) {
        if (err.name === 'AbortError') throw err;
        setServerDown(true);
        throw new ApiError(0, 'OFFLINE', 'Không kết nối được máy chủ');
    }
    if (res.status === 401) {
        session.clear();
        window.dispatchEvent(new CustomEvent('vls:expired'));
        throw new ApiError(401, 'UNAUTHORIZED', 'Phiên đăng nhập đã hết, vui lòng đăng nhập lại');
    }
    if (!res.ok) throw await toError(res, `Lỗi tải tệp (${res.status})`);
    return res.blob();
}

export const auth = {
    async login(email, password) {
        const out = await api('/v1/auth/login', { method: 'POST', body: { email, password } });
        session.save(out.token, out.user);
        return out.user;
    },
    async register(email, password) {
        const out = await api('/v1/auth/register', { method: 'POST', body: { email, password } });
        session.save(out.token, out.user);
        return out.user;
    },
    me: () => api('/v1/me'),
};

export const households = {
    list: ({ limit = 50, offset = 0, q = '', sort = '', dir = '', hasPersons = '' } = {}, opts = {}) => {
        const p = new URLSearchParams({ limit: String(limit), offset: String(offset) });
        if (q) p.set('q', q);
        if (sort) p.set('sort', sort);
        if (dir) p.set('dir', dir);
        if (hasPersons !== '') p.set('hasPersons', hasPersons);
        return api(`/v1/households?${p}`, opts);
    },
    // Lấy thông tin một tập hộ cụ thể (tối đa 500 id/lần ở server).
    byIds: (ids, opts = {}) =>
        api(`/v1/households?ids=${ids.join(',')}&limit=${Math.min(ids.length || 1, 500)}`, opts),
    ids: ({ q = '', sort = '', dir = '', hasPersons = '' } = {}, opts = {}) => {
        const p = new URLSearchParams({ idsOnly: '1' });
        if (q) p.set('q', q);
        if (sort) p.set('sort', sort);
        if (dir) p.set('dir', dir);
        if (hasPersons !== '') p.set('hasPersons', hasPersons);
        return api(`/v1/households?${p}`, opts);
    },
    get: (id, opts = {}) => api(`/v1/households/${id}`, opts),
    create: (body) => api('/v1/households', { method: 'POST', body }),
    remove: (id) => api(`/v1/households/${id}`, { method: 'DELETE' }),
    create: (body) => api('/v1/households', { method: 'POST', body }),
    update: (id, body) => api(`/v1/households/${id}`, { method: 'PATCH', body }),
    remove: (id) => api(`/v1/households/${id}`, { method: 'DELETE' }),
    persons: (id, { astro = false, signal } = {}) =>
        api(`/v1/households/${id}/persons${astro ? '?astro=1' : ''}`, { signal }),
    addPerson: (id, body) => api(`/v1/households/${id}/persons`, { method: 'POST', body }),
    addresses: (id, { signal } = {}) => api(`/v1/households/${id}/addresses`, { signal }),
    addAddress: (id, body) => api(`/v1/households/${id}/addresses`, { method: 'POST', body }),
    ceremony: (id, { signal } = {}) => api(`/v1/households/${id}/ceremony`, { signal }),
    saveCeremony: (id, body) => api(`/v1/households/${id}/ceremony`, { method: 'PUT', body }),
    common: (id) => api(`/v1/households/${id}/common`),
    saveCommon: (id, body) => api(`/v1/households/${id}/common`, { method: 'PUT', body }),
    chinhTien: (id) => api(`/v1/households/${id}/chinh-tien`),
    addChinhTien: (id, body) => api(`/v1/households/${id}/chinh-tien`, { method: 'POST', body }),
    giaTien: (id) => api(`/v1/households/${id}/gia-tien`),
    addGiaTien: (id, body) => api(`/v1/households/${id}/gia-tien`, { method: 'POST', body }),
    cells: (id, templateId, { lang = '', q = '' } = {}) => {
        const p = new URLSearchParams();
        if (lang) p.set('lang', lang);
        if (q) p.set('q', q);
        const qs = p.toString();
        return api(`/v1/households/${id}/templates/${templateId}/cells${qs ? `?${qs}` : ''}`);
    },
    override: (id, templateId) => api(`/v1/households/${id}/overrides/${templateId}`),
    saveOverride: (id, templateId, body) =>
        api(`/v1/households/${id}/overrides/${templateId}`, { method: 'PUT', body }),
    dropOverride: (id, templateId) =>
        api(`/v1/households/${id}/overrides/${templateId}`, { method: 'DELETE' }),
};

export const persons = {
    update: (id, body) => api(`/v1/persons/${id}`, { method: 'PATCH', body }),
    remove: (id, { rev = 0, force = false } = {}) =>
        api(`/v1/persons/${id}?rev=${rev}${force ? '&force=true' : ''}`, { method: 'DELETE' }),
};

/** hai loại "người đã mất" — route đều nằm dưới hộ để tenant lấy từ token */
export const rites = {
    updateChinhTien: (hhId, id, body) => api(`/v1/households/${hhId}/chinh-tien/${id}`, { method: 'PATCH', body }),
    removeChinhTien: (hhId, id, { rev = 0, force = false } = {}) =>
        api(`/v1/households/${hhId}/chinh-tien/${id}?rev=${rev}${force ? '&force=true' : ''}`, { method: 'DELETE' }),
    updateGiaTien: (hhId, id, body) => api(`/v1/households/${hhId}/gia-tien/${id}`, { method: 'PATCH', body }),
    removeGiaTien: (hhId, id, { rev = 0, force = false } = {}) =>
        api(`/v1/households/${hhId}/gia-tien/${id}?rev=${rev}${force ? '&force=true' : ''}`, { method: 'DELETE' }),
};

export const addresses = {
    update: (id, body) => api(`/v1/addresses/${id}`, { method: 'PATCH', body }),
    remove: (id, { rev = 0, force = false } = {}) =>
        api(`/v1/addresses/${id}?rev=${rev}${force ? '&force=true' : ''}`, { method: 'DELETE' }),
};

export const templates = {
    list: ({ limit = 60, offset = 0, q = '', lang = '' } = {}) =>
        api(
            `/v1/templates?limit=${limit}&offset=${offset}${q ? `&q=${encodeURIComponent(q)}` : ''}${
                lang ? `&lang=${encodeURIComponent(lang)}` : ''
            }`,
        ),
    get: (id) => api(`/v1/templates/${id}`),
    rules: (id) => api(`/v1/templates/${id}/rules`),
    payload: (id) => api(`/v1/templates/${id}/payload`),
    sets: ({ limit = 40, offset = 0 } = {}) => api(`/v1/template-sets?limit=${limit}&offset=${offset}`),
    getSet: (id) => api(`/v1/template-sets/${id}`),
};

/** Đúng các `__t` mà server chấp nhận (DICT_KINDS trong app.mjs). */
export const dict = {
    kinds: [
        ['GioiTinh', 'Giới tính'],
        ['XungHo', 'Xưng hô'],
        ['NgachSo', 'Ngạch sớ'],
        ['PhapDanhThayCung', 'Pháp danh thầy cúng'],
        ['NoiCung', 'Nơi cúng'],
        ['TuanCung', 'Tuần cúng'],
        ['YNghe', 'Nghề'],
        ['DonViHanhChinh', 'Đơn vị hành chính'],
        ['TenMa', 'Tên mã'],
        ['KinhTriTung', 'Kinh trì tụng'],
    ],
    list: (kind) => api(`/v1/dict/${kind}`),
    /** Map id → nhãn để hiển thị tên thay vì ObjectId. */
    async labels(kind) {
        if (labelsCache[kind]) return labelsCache[kind];
        const out = await api(`/v1/dict/${kind}`);
        const map = new Map((out.items || []).map((it) => [it.id, it.nom || it.qn || it.id]));
        labelsCache[kind] = map;
        return map;
    },
};

const labelsCache = {};

export const render = {
    preview: (body, opts) => api('/v1/render/preview', { method: 'POST', body, ...opts }),
    pdf: (body) => apiBlob('/v1/render/pdf', { method: 'POST', body }),
};

export const print = {
    jobs: ({ limit = 50, offset = 0, status = '' } = {}) =>
        api(`/v1/print/jobs?limit=${limit}&offset=${offset}${status ? `&status=${status}` : ''}`),
    job: (id) => api(`/v1/print/jobs/${id}`),
    create: (body) => api('/v1/print/jobs', { method: 'POST', body }),
    pdf: (id) => apiBlob(`/v1/print/jobs/${id}/pdf`),
};

/** Lượt xuất PDF hàng loạt (chỉ tốn CPU, không gửi máy in). */
export const batches = {
    create: (body) => api('/v1/print/batches', { method: 'POST', body }),
    list: ({ limit = 20 } = {}) => api(`/v1/print/batches?limit=${limit}`),
    get: (id) => api(`/v1/print/batches/${id}`),
    action: (id, action) => api(`/v1/print/batches/${id}/${action}`, { method: 'POST', body: {} }),
    remove: (id) => api(`/v1/print/batches/${id}`, { method: 'DELETE' }),
    itemPdf: (id, idx) => apiBlob(`/v1/print/batches/${id}/items/${idx}/pdf`),
};

export const PAPERS = [
    ['A3s', 'A3s — 470×300 mm (khổ thường dùng)'],
    ['A2', 'A2 — 600×420 mm'],
    ['A3', 'A3 — 420×297 mm'],
    ['long', 'Khổ dài — 550×300 mm'],
    ['super_long', 'Khổ rất dài — 790×300 mm'],
];
