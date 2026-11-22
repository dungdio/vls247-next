/**
 * VLS247 — editor sửa sớ, mobile-first, không framework.
 *
 * Ba loại thay đổi được tách rõ trong UI:
 *   - Tín chủ / Địa chỉ / Cung  -> dữ liệu nguồn của hộ, dùng chung cho mọi sớ.
 *   - Chữ trên sớ               -> override riêng của (mẫu + hộ), lưu ở /overrides.
 *   - Mẫu sớ                    -> không sửa ở đây (ngoài phạm vi P2.3).
 */
const $ = sel => document.querySelector(sel);
const els = {
    ctx: $('#ctx'), dirty: $('#dirty'),
    views: { login: $('#view-login'), picker: $('#view-picker'), editor: $('#view-editor') },
    loginForm: $('#login-form'), email: $('#email'), password: $('#password'),
    loginMsg: $('#login-msg'), btnRegister: $('#btn-register'),
    qTemplate: $('#q-template'), selTemplate: $('#sel-template'),
    qHousehold: $('#q-household'), selHousehold: $('#sel-household'),
    pickerMsg: $('#picker-msg'), btnOpen: $('#btn-open'),
    tabs: [...document.querySelectorAll('.tabs button')],
    panels: {
        persons: $('#tab-persons'), addresses: $('#tab-addresses'),
        ceremony: $('#tab-ceremony'), cells: $('#tab-cells'),
    },
    listPersons: $('#list-persons'), btnAddPerson: $('#btn-add-person'),
    listAddresses: $('#list-addresses'), btnAddAddress: $('#btn-add-address'),
    formCeremony: $('#form-ceremony'), cNgay: $('#c-ngay'), cGio: $('#c-gio'),
    cNoi: $('#c-noi'), cTuan: $('#c-tuan'), cRev: $('#c-rev'),
    qCell: $('#q-cell'), cellsInfo: $('#cells-info'), listCells: $('#list-cells'),
    btnSaveCells: $('#btn-save-cells'), btnResetCells: $('#btn-reset-cells'),
    btnPreview: $('#btn-preview'), btnPdf: $('#btn-pdf'), btnPrint: $('#btn-print'), btnBack: $('#btn-back'),
    editorMsg: $('#editor-msg'), printJobs: $('#print-jobs'), preview: $('#preview'),
};

const state = {
    token: localStorage.getItem('vls_token') || '',
    user: null,
    templates: [], households: [],
    template: null, household: null,
    lang: 'songngu',
    persons: [], addresses: [], ceremony: null,
    dict: { NoiCung: [], TuanCung: [], NgachSo: [], XungHo: [] },
    cells: [], overrideRev: 0, draftCells: new Map(),
    dirty: false,
    lastPreviewSha: null,
};

// ---------------------------------------------------------------- transport

class ApiError extends Error {
    constructor(status, code, message, current) {
        super(message);
        this.status = status; this.code = code; this.current = current;
    }
}

async function api(path, { method = 'GET', body, raw = false } = {}) {
    const headers = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (state.token) headers.authorization = `Bearer ${state.token}`;
    const res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    if (raw && res.ok) return res;
    const text = await res.text();
    let payload = null;
    try { payload = text ? JSON.parse(text) : null; } catch { /* pdf hoặc rỗng */ }
    if (!res.ok) {
        const err = payload && payload.error ? payload.error : { code: 'HTTP_' + res.status, message: text.slice(0, 200) };
        throw new ApiError(res.status, err.code, err.message, payload && payload.current);
    }
    return payload;
}

// -------------------------------------------------------------------- utils

const esc = s => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function setMsg(el, text, kind) {
    el.textContent = text || '';
    el.className = 'msg' + (kind ? ' ' + kind : '');
}

function markDirty(on = true) {
    state.dirty = on;
    els.dirty.hidden = !on;
}

function show(view) {
    for (const [name, el] of Object.entries(els.views)) el.hidden = name !== view;
}

function setCtx(text) { els.ctx.textContent = text || ''; }

function cellKey(id) { return String(id); }

// --------------------------------------------------------------------- auth

async function login(register) {
    setMsg(els.loginMsg, '');
    const email = els.email.value.trim();
    const password = els.password.value;
    if (!email || password.length < 8) { setMsg(els.loginMsg, 'Email và mật khẩu (≥ 8 ký tự) là bắt buộc.', 'error'); return; }
    try {
        const out = await api(register ? '/v1/auth/register' : '/v1/auth/login', { method: 'POST', body: { email, password } });
        state.token = out.token; state.user = out.user;
        localStorage.setItem('vls_token', state.token);
        await enterPicker();
    } catch (err) {
        setMsg(els.loginMsg, err.message, 'error');
    }
}

async function boot() {
    if (!state.token) { show('login'); return; }
    try {
        state.user = await api('/v1/me');
        await enterPicker();
    } catch {
        state.token = ''; localStorage.removeItem('vls_token'); show('login');
    }
}

// ------------------------------------------------------------------- picker

async function enterPicker() {
    if (!state.templates.length) {
        const [tpl, hh] = await Promise.all([
            api('/v1/templates?limit=200'),
            api('/v1/households?limit=200'),
        ]);
        state.templates = tpl.items; state.households = hh.items;
    }
    renderPicker();
    show('picker');
}

function renderPicker() {
    const tq = els.qTemplate.value.trim().toLowerCase();
    const hq = els.qHousehold.value.trim().toLowerCase();
    const tpl = state.templates.filter(t => !tq || t.name.toLowerCase().includes(tq));
    els.selTemplate.innerHTML = tpl.map(t => `<option value="${t.id}">${esc(t.name)} — ${esc(t.lang)}/${esc(t.kind)}</option>`).join('');
    els.selHousehold.innerHTML = state.households
        .filter(h => !hq || (h.name || '').toLowerCase().includes(hq))
        .map(h => `<option value="${h.id}">${esc(h.name || '(không tên)')} — ${h.personCount || 0} tín chủ</option>`).join('');
}

async function openEditor() {
    const templateId = els.selTemplate.value;
    const householdId = els.selHousehold.value;
    if (!templateId || !householdId) { setMsg(els.pickerMsg, 'Chọn mẫu sớ và hộ trước.', 'error'); return; }
    state.template = state.templates.find(t => String(t.id) === String(templateId));
    state.household = state.households.find(h => String(h.id) === String(householdId));
    setCtx(`${state.template.name} · ${state.household.name}`);
    show('editor');
    setMsg(els.editorMsg, '');
    markDirty(false);
    await Promise.all([loadPersons(), loadAddresses(), loadCeremony(), loadDicts()]);
}

// ------------------------------------------------------------------ persons

async function loadPersons() {
    const out = await api(`/v1/households/${state.household.id}/persons`);
    state.persons = out.items || [];
    renderPersons();
}

function personCard(p) {
    const pn = p.properName || {};
    return `<div class="card" data-id="${esc(p.id)}">
        <div class="grid">
            <label>Họ <input data-f="surname" value="${esc(pn.surname)}" maxlength="40"></label>
            <label>Tên đệm <input data-f="midname" value="${esc(pn.midname)}" maxlength="40"></label>
            <label>Tên <input data-f="lastname" value="${esc(pn.lastname)}" maxlength="40"></label>
            <label>Vai vế <input data-f="vaiTro" value="${esc(p.vaiTro)}" maxlength="40" placeholder="cha, mẹ, con…"></label>
            <label>Năm sinh <input data-f="dob.year" value="${esc((p.dob || {}).year)}" maxlength="4" inputmode="numeric"></label>
            <label class="head-flag"><input type="checkbox" data-f="isHead" ${p.isHead ? 'checked' : ''}> chủ hộ</label>
            <label class="head-flag"><input type="checkbox" data-f="printable" ${p.printable ? 'checked' : ''}> in trong sớ</label>
        </div>
        <div class="card-actions">
            <button data-act="save">Lưu</button>
            <button data-act="delete" class="danger">Xoá</button>
            <span class="rev">rev ${p.rev || 0}${p.active === false ? ' · đã xoá' : ''}</span>
        </div>
    </div>`;
}

function renderPersons() {
    els.listPersons.innerHTML = state.persons.length
        ? state.persons.map(personCard).join('')
        : '<p class="hint">Chưa có tín chủ. Bấm “+ Thêm”.</p>';
}

function readPersonCard(card) {
    const val = f => card.querySelector(`[data-f="${f}"]`);
    const chk = f => card.querySelector(`[data-f="${f}"]`);
    const body = {
        properName: {
            surname: val('surname').value.trim(),
            midname: val('midname').value.trim(),
            lastname: val('lastname').value.trim(),
        },
        vaiTro: val('vaiTro').value.trim(),
        dob: { day: '00', month: '00', year: val('dob.year').value.trim() || '0000' },
        isHead: chk('isHead').checked,
        printable: chk('printable').checked,
    };
    return body;
}

async function savePerson(card) {
    const id = card.dataset.id;
    const person = state.persons.find(p => String(p.id) === String(id));
    const body = readPersonCard(card);
    try {
        if (id === 'new') {
            const created = await api(`/v1/households/${state.household.id}/persons`, { method: 'POST', body });
            state.persons.push(created);
            setMsg(els.editorMsg, 'Đã thêm tín chủ.', 'ok');
        } else {
            body.rev = person.rev || 0;
            const updated = await api(`/v1/persons/${id}`, { method: 'PATCH', body });
            Object.assign(person, updated);
            setMsg(els.editorMsg, 'Đã lưu tín chủ.', 'ok');
        }
        markDirty(false);
        await loadPersons();
    } catch (err) {
        if (err.code === 'CONFLICT') {
            setMsg(els.editorMsg, 'Dữ liệu đã đổi ở phiên khác — đã tải lại bản mới nhất. Sửa lại nếu cần.', 'error');
            await loadPersons();
        } else {
            setMsg(els.editorMsg, err.message, 'error');
        }
    }
}

async function deletePerson(card) {
    const id = card.dataset.id;
    if (id === 'new') { card.remove(); return; }
    const person = state.persons.find(p => String(p.id) === String(id));
    if (!confirm('Xoá tín chủ này khỏi sớ của hộ? (xoá mềm, có thể khôi phục sau)')) return;
    try {
        await api(`/v1/persons/${id}?rev=${person.rev || 0}`, { method: 'DELETE' });
        setMsg(els.editorMsg, 'Đã xoá tín chủ (mềm).', 'ok');
        await loadPersons();
    } catch (err) {
        if (err.code === 'CONFLICT') { setMsg(els.editorMsg, 'Bản ghi đã đổi ở phiên khác — tải lại.', 'error'); await loadPersons(); }
        else setMsg(els.editorMsg, err.message, 'error');
    }
}

function addPersonCard() {
    const holder = document.createElement('div');
    holder.innerHTML = personCard({ id: 'new', properName: {}, dob: {}, rev: 0, printable: true, isHead: state.persons.length === 0 });
    els.listPersons.prepend(holder.firstElementChild);
}

// ---------------------------------------------------------------- addresses

async function loadAddresses() {
    const out = await api(`/v1/households/${state.household.id}/addresses`);
    state.addresses = out.items || [];
    renderAddresses();
}

function addressCard(a) {
    const rows = [...(a.rows || [])];
    while (rows.length < 3) rows.push({ dvhc: '', diaChi: '' });
    return `<div class="card" data-id="${esc(a.id)}">
        <div class="grid">
            ${rows.map((r, i) => `<div class="wide">
                <label>Đơn vị ${i + 1} <input data-row="${i}" data-f="dvhc" value="${esc(r.dvhc)}" maxlength="60" placeholder="thôn, xã, huyện…"></label>
                <label>Số/tên ${i + 1} <input data-row="${i}" data-f="diaChi" value="${esc(r.diaChi)}" maxlength="200" placeholder="số nhà…"></label>
            </div>`).join('')}
            <label class="wide">Nghề <input data-f="yNghe" value="${esc(a.yNghe)}" maxlength="100"></label>
            <label class="head-flag"><input type="checkbox" data-f="printable" ${a.printable ? 'checked' : ''}> in trong sớ</label>
        </div>
        <div class="card-actions">
            <button data-act="save">Lưu</button>
            <button data-act="delete" class="danger">Xoá</button>
            <span class="rev">rev ${a.rev || 0}${a.active === false ? ' · đã xoá' : ''}</span>
        </div>
    </div>`;
}

function renderAddresses() {
    els.listAddresses.innerHTML = state.addresses.length
        ? state.addresses.map(addressCard).join('')
        : '<p class="hint">Chưa có địa chỉ. Bấm “+ Thêm”.</p>';
}

function readAddressCard(card) {
    const rows = [];
    for (let i = 0; i < 3; i++) {
        const dvhc = card.querySelector(`[data-row="${i}"][data-f="dvhc"]`).value.trim();
        const diaChi = card.querySelector(`[data-row="${i}"][data-f="diaChi"]`).value.trim();
        if (dvhc || diaChi) rows.push({ dvhc, diaChi });
    }
    return {
        rows,
        yNghe: card.querySelector('[data-f="yNghe"]').value.trim(),
        printable: card.querySelector('[data-f="printable"]').checked,
    };
}

async function saveAddress(card) {
    const id = card.dataset.id;
    const body = readAddressCard(card);
    try {
        if (id === 'new') {
            const created = await api(`/v1/households/${state.household.id}/addresses`, { method: 'POST', body });
            state.addresses.push(created);
        } else {
            const addr = state.addresses.find(a => String(a.id) === String(id));
            body.rev = addr.rev || 0;
            Object.assign(addr, await api(`/v1/addresses/${id}`, { method: 'PATCH', body }));
        }
        markDirty(false);
        setMsg(els.editorMsg, 'Đã lưu địa chỉ.', 'ok');
        await loadAddresses();
    } catch (err) {
        if (err.code === 'CONFLICT') { setMsg(els.editorMsg, 'Địa chỉ đã đổi ở phiên khác — tải lại.', 'error'); await loadAddresses(); }
        else setMsg(els.editorMsg, err.message, 'error');
    }
}

async function deleteAddress(card) {
    const id = card.dataset.id;
    if (id === 'new') { card.remove(); return; }
    if (!confirm('Xoá địa chỉ này khỏi sớ của hộ?')) return;
    const addr = state.addresses.find(a => String(a.id) === String(id));
    try {
        await api(`/v1/addresses/${id}?rev=${addr.rev || 0}`, { method: 'DELETE' });
        setMsg(els.editorMsg, 'Đã xoá địa chỉ (mềm).', 'ok');
        await loadAddresses();
    } catch (err) {
        if (err.code === 'CONFLICT') { setMsg(els.editorMsg, 'Địa chỉ đã đổi ở phiên khác — tải lại.', 'error'); await loadAddresses(); }
        else setMsg(els.editorMsg, err.message, 'error');
    }
}

function addAddressCard() {
    const holder = document.createElement('div');
    holder.innerHTML = addressCard({ id: 'new', rows: [], rev: 0, printable: true });
    els.listAddresses.prepend(holder.firstElementChild);
}

// ----------------------------------------------------------------- ceremony

async function loadDicts() {
    const kinds = Object.keys(state.dict);
    const results = await Promise.all(kinds.map(k => api(`/v1/dict/${k}?limit=200`).catch(() => ({ items: [] }))));
    kinds.forEach((k, i) => { state.dict[k] = results[i].items || []; });
    const opts = items => '<option value="">—</option>' + items.map(i => `<option value="${esc(i.id)}">${esc(i.qn || i.nom || i.id)}</option>`).join('');
    els.cNoi.innerHTML = opts(state.dict.NoiCung);
    els.cTuan.innerHTML = opts(state.dict.TuanCung);
}

async function loadCeremony() {
    state.ceremony = await api(`/v1/households/${state.household.id}/ceremony`);
    const c = state.ceremony || {};
    els.cNgay.value = c.ngayCung || '';
    els.cGio.value = c.gioCung || '';
    els.cNoi.value = c.noiCungId || '';
    els.cTuan.value = c.tuanCungId || '';
    els.cRev.textContent = `rev ${c.rev || 0}`;
}

async function saveCeremony(ev) {
    ev.preventDefault();
    const body = {
        ngayCung: els.cNgay.value,
        gioCung: els.cGio.value.trim(),
        noiCungId: els.cNoi.value || null,
        tuanCungId: els.cTuan.value || null,
        rev: (state.ceremony || {}).rev || 0,
    };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.ngayCung)) { setMsg(els.editorMsg, 'Ngày cúng phải có dạng yyyy-mm-dd.', 'error'); return; }
    try {
        state.ceremony = await api(`/v1/households/${state.household.id}/ceremony`, { method: 'PUT', body });
        els.cRev.textContent = `rev ${state.ceremony.rev || 0}`;
        markDirty(false);
        setMsg(els.editorMsg, 'Đã lưu cung.', 'ok');
    } catch (err) {
        if (err.code === 'CONFLICT') { setMsg(els.editorMsg, 'Cung đã đổi ở phiên khác — tải lại.', 'error'); await loadCeremony(); }
        else setMsg(els.editorMsg, err.message, 'error');
    }
}

// -------------------------------------------------------------------- cells

async function loadCells() {
    setMsg(els.cellsInfo, 'Đang dựng sớ để lấy danh sách chữ…');
    els.listCells.innerHTML = '';
    try {
        const q = els.qCell.value.trim();
        const url = `/v1/households/${state.household.id}/templates/${state.template.id}/cells?lang=${encodeURIComponent(state.lang)}${q ? '&q=' + encodeURIComponent(q) : ''}`;
        const out = await api(url);
        const ov = await api(`/v1/households/${state.household.id}/overrides/${state.template.id}`).catch(() => null);
        state.overrideRev = ov ? ov.rev || 0 : 0;
        state.cells = [];
        out.worships.forEach(w => w.cells.forEach(c => state.cells.push({ ...c, worship: w.name, editable: w.editable })));
        state.draftCells.clear();
        setMsg(els.cellsInfo, `${out.worships.length} bản sớ · ${state.cells.length} ô chữ (tối đa 300 ô/bản).` +
            (out.worships.some(w => !w.editable) ? ' Sớ chữ Quốc ngữ (modern) không sửa ô chữ được — chỉ sửa dữ liệu nguồn.' : ''));
        renderCells();
    } catch (err) {
        setMsg(els.cellsInfo, err.message, 'error');
    }
}

function renderCells() {
    els.listCells.innerHTML = state.cells.map(c => {
        const draft = state.draftCells.get(cellKey(c.id)) || {};
        const qn = draft.qn !== undefined ? draft.qn : (c.qn || '');
        const nom = draft.nom !== undefined ? draft.nom : (c.nom || '');
        return `<div class="card" data-cell="${esc(cellKey(c.id))}">
            <div class="cell-row">
                <span class="rev">ô ${esc(c.id)}</span>
                <label>Quốc ngữ <input data-f="qn" value="${esc(qn)}" ${c.editable ? '' : 'disabled'}></label>
                <label>Hán Nôm <input data-f="nom" value="${esc(nom)}" ${c.editable ? '' : 'disabled'}></label>
            </div>
            <span class="rev">${esc(c.worship)}${c.static ? ' · ô tĩnh' : ''}</span>
        </div>`;
    }).join('') || '<p class="hint">Không có ô chữ nào khớp.</p>';
}

function onCellInput(ev) {
    const input = ev.target.closest('input[data-f]');
    if (!input) return;
    const card = input.closest('[data-cell]');
    const key = card.dataset.cell;
    const draft = state.draftCells.get(key) || {};
    draft[input.dataset.f] = input.value;
    state.draftCells.set(key, draft);
    markDirty(true);
}

async function saveCells() {
    if (!state.draftCells.size) { setMsg(els.editorMsg, 'Chưa có ô chữ nào bị sửa.', 'error'); return; }
    // Lấy override hiện có rồi merge để không mất phần đã sửa trước đó.
    const current = await api(`/v1/households/${state.household.id}/overrides/${state.template.id}`).catch(() => null);
    const cells = (current && current.cells) ? JSON.parse(JSON.stringify(current.cells)) : {};
    for (const [id, draft] of state.draftCells) {
        const prev = cells[id] || {};
        const content = Object.assign({}, prev.content || {});
        const after = Object.assign({}, (content.update || {}).after || {});
        if (draft.qn !== undefined) after.qn = draft.qn;
        if (draft.nom !== undefined) after.nom = draft.nom;
        content.update = { after };
        cells[id] = Object.assign({}, prev, { content });
    }
    try {
        const saved = await api(`/v1/households/${state.household.id}/overrides/${state.template.id}`, {
            method: 'PUT',
            body: { cells, rev: current ? current.rev || 0 : 0 },
        });
        state.overrideRev = saved.rev || 0;
        state.draftCells.clear();
        markDirty(false);
        setMsg(els.editorMsg, 'Đã lưu chữ trên sớ (chỉ bản sớ này).', 'ok');
        await loadCells();
    } catch (err) {
        if (err.code === 'CONFLICT') setMsg(els.editorMsg, 'Chữ trên sớ đã đổi ở phiên khác — tải lại rồi sửa lại.', 'error');
        else setMsg(els.editorMsg, err.message, 'error');
    }
}

async function resetCells() {
    if (!confirm('Xoá mọi chỉnh chữ của bản sớ này (mẫu + hộ)?')) return;
    try {
        await api(`/v1/households/${state.household.id}/overrides/${state.template.id}`, { method: 'DELETE' });
        setMsg(els.editorMsg, 'Đã xoá chỉnh chữ của bản sớ này.', 'ok');
        await loadCells();
    } catch (err) {
        setMsg(els.editorMsg, err.message, 'error');
    }
}

// ----------------------------------------------------------------- pipeline

function previewDoc(html) {
    return `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#fff}</style></head><body>${html}</body></html>`;
}

async function preview() {
    setMsg(els.editorMsg, 'Đang dựng bản xem trước từ dữ liệu đã lưu…');
    try {
        const out = await api('/v1/render/preview', {
            method: 'POST',
            body: { templateId: state.template.id, householdId: state.household.id, lang: state.lang },
        });
        els.preview.hidden = false;
        els.preview.srcdoc = previewDoc(out.html);
        setMsg(els.editorMsg, `Xem trước từ dữ liệu ĐÃ LƯU · ${out.lsname || ''} · ${out.htmlLength} ký tự.`);
    } catch (err) {
        setMsg(els.editorMsg, err.message, 'error');
    }
}

async function exportPdf() {
    setMsg(els.editorMsg, 'Đang tạo PDF…');
    try {
        const res = await api('/v1/render/pdf', {
            method: 'POST',
            raw: true,
            body: { templateId: state.template.id, householdId: state.household.id, lang: state.lang, paper: 'A3s' },
        });
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `so-${state.template.id}-${state.household.id}.pdf`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        setMsg(els.editorMsg, `Đã xuất PDF (${blob.size} byte) từ dữ liệu mới nhất đã lưu.`, 'ok');
    } catch (err) {
        setMsg(els.editorMsg, err.message, 'error');
    }
}

async function createPrintJob() {
    setMsg(els.editorMsg, 'Đang tạo việc in (nội dung được đóng băng tại thời điểm này)…');
    try {
        const job = await api('/v1/print/jobs', {
            method: 'POST',
            body: { templateId: state.template.id, householdId: state.household.id, lang: state.lang, paper: 'A3s' },
        });
        setMsg(els.editorMsg, `Đã tạo việc in ${job.id} · trạng thái ${job.status} · nội dung sha ${String(job.contentSha256).slice(0, 12)}…`, 'ok');
        await refreshJobs(job.id);
    } catch (err) {
        setMsg(els.editorMsg, err.message, 'error');
    }
}

async function refreshJobs(highlightId) {
    const out = await api('/v1/print/jobs?limit=10').catch(() => ({ items: [] }));
    els.printJobs.innerHTML = (out.items || []).map(j => `<div class="card">
        <div><b>${esc(j.id)}</b> · ${esc(j.templateId)} · ${esc(j.paper)}</div>
        <div class="rev">${esc(j.status)}${j.dryRun ? ' (giả lập)' : ''}${j.id === highlightId ? ' · vừa tạo' : ''}</div>
    </div>`).join('');
}

// --------------------------------------------------------------------- wire

els.loginForm.addEventListener('submit', ev => { ev.preventDefault(); login(false); });
els.btnRegister.addEventListener('click', () => login(true));
els.qTemplate.addEventListener('input', renderPicker);
els.qHousehold.addEventListener('input', renderPicker);
els.btnOpen.addEventListener('click', openEditor);
els.btnBack.addEventListener('click', () => { show('picker'); setCtx(''); markDirty(false); });

for (const btn of els.tabs) {
    btn.addEventListener('click', async () => {
        els.tabs.forEach(b => b.setAttribute('aria-selected', String(b === btn)));
        for (const [name, panel] of Object.entries(els.panels)) panel.hidden = name !== btn.dataset.tab;
        if (btn.dataset.tab === 'cells' && !state.cells.length) await loadCells();
    });
}

els.btnAddPerson.addEventListener('click', addPersonCard);
els.btnAddAddress.addEventListener('click', addAddressCard);

els.listPersons.addEventListener('click', ev => {
    const act = ev.target.dataset.act;
    const card = ev.target.closest('[data-id]');
    if (!act || !card) return;
    if (act === 'save') savePerson(card);
    if (act === 'delete') deletePerson(card);
});
els.listAddresses.addEventListener('click', ev => {
    const act = ev.target.dataset.act;
    const card = ev.target.closest('[data-id]');
    if (!act || !card) return;
    if (act === 'save') saveAddress(card);
    if (act === 'delete') deleteAddress(card);
});

document.addEventListener('input', ev => {
    if (ev.target.closest('#list-cells')) onCellInput(ev);
    else if (ev.target.closest('#list-persons, #list-addresses, #form-ceremony, #tab-ceremony')) markDirty(true);
});

els.formCeremony.addEventListener('submit', saveCeremony);
els.qCell.addEventListener('input', () => { clearTimeout(els.qCell._t); els.qCell._t = setTimeout(loadCells, 350); });
els.btnSaveCells.addEventListener('click', saveCells);
els.btnResetCells.addEventListener('click', resetCells);
els.btnPreview.addEventListener('click', preview);
els.btnPdf.addEventListener('click', exportPdf);
els.btnPrint.addEventListener('click', createPrintJob);

window.addEventListener('beforeunload', ev => {
    if (state.dirty) { ev.preventDefault(); ev.returnValue = ''; }
});

boot().catch(err => setMsg(els.loginMsg, err.message, 'error'));
