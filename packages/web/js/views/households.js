/** Danh sách hộ + chi tiết hộ (tín chủ, địa chỉ, cung). */

import * as API from '../api.js';
import { esc, toast, dialog, confirmDanger, busy, skeleton, emptyState, errorBox, retryBtn, relTime, debounce, nameOf } from '../ui.js';
import { go, setLeaveGuard } from '../nav.js';

const LIMIT = 40;

const rowHtml = (h) => `
    <a class="item" data-household-item data-id="${esc(h.id)}" href="#/households/${esc(h.id)}">
      <div class="item-main">
        <span class="item-title">${esc(h.name || '(chưa đặt tên)')}</span>
        <span class="item-sub">${esc(h.address || 'Chưa có địa chỉ')} · ${h.personCount} tín chủ · ${esc(relTime(h.updatedAt))}</span>
      </div>
      <span class="item-go" aria-hidden="true">›</span>
    </a>`;

export async function mountHouseholds({ main }) {
    main.innerHTML = `
      <div class="stack">
        <div class="search"><input id="hh-search" type="search" placeholder="Tìm hộ theo tên hoặc địa chỉ"
             autocomplete="off" aria-label="Tìm hộ" /></div>
        <div class="spread">
          <span class="small muted" id="hh-count">Đang tải…</span>
          <button class="btn btn-primary btn-sm" data-new-household>+ Hộ mới</button>
        </div>
        <div id="hh-list">${skeleton(5)}</div>
        <div class="row" style="justify-content:center"><button class="btn btn-sm" id="hh-more" hidden>Tải thêm</button></div>
      </div>`;

    const listEl = main.querySelector('#hh-list');
    const countEl = main.querySelector('#hh-count');
    const moreBtn = main.querySelector('#hh-more');
    let offset = 0;
    let query = '';
    let total = 0;
    let loading = false;

    const load = async (append = false) => {
        if (loading) return;
        loading = true;
        if (!append) listEl.innerHTML = skeleton(5);
        try {
            const out = await API.households.list({ limit: LIMIT, offset: append ? offset : 0, q: query });
            const items = out.items || [];
            total = out.total ?? items.length;
            offset = (append ? offset : 0) + items.length;
            const html = items.map(rowHtml).join('');
            if (append) listEl.insertAdjacentHTML('beforeend', html);
            else {
                listEl.innerHTML = items.length
                    ? `<div class="list">${html}</div>`
                    : emptyState(
                          query ? 'Không tìm thấy hộ' : 'Chưa có hộ nào',
                          query ? 'Thử từ khoá khác, hoặc xoá ô tìm kiếm.' : 'Tạo hộ đầu tiên để bắt đầu soạn sớ.',
                          query ? '' : '<button class="btn btn-primary btn-sm" data-new-household>+ Hộ mới</button>',
                      );
            }
            countEl.textContent = query ? `${total} hộ khớp "${query}"` : `${total} hộ`;
            moreBtn.hidden = offset >= total || items.length < LIMIT;
        } catch (err) {
            listEl.innerHTML = errorBox(err, retryBtn);
            countEl.textContent = '';
        } finally {
            loading = false;
        }
    };

    const bindNew = () => {
        main.querySelectorAll('[data-new-household]').forEach((b) => b.addEventListener('click', newHousehold));
    };

    const newHousehold = () => {
        if (document.querySelector('dialog[open] #nh-name')) return; // tránh mở chồng
        const el = document.createElement('dialog');
        el.innerHTML = `
          <form method="dialog" class="dialog-body" id="new-hh-form">
            <h2>Hộ mới</h2>
            <div class="field">
              <label for="nh-name">Tên hộ / gia đình</label>
              <input id="nh-name" name="name" maxlength="200" required placeholder="VD: Gia đình ông Nguyễn Văn A" />
              <span class="hint">Tên này chỉ để phân biệt các hộ trong danh sách.</span>
            </div>
            <div class="field">
              <label for="nh-address">Địa chỉ</label>
              <input id="nh-address" name="address" maxlength="500" placeholder="Thôn/xóm, xã, huyện" />
            </div>
            <p class="err" id="nh-err" role="alert" hidden></p>
          </form>
          <div class="dialog-actions">
            <button class="btn btn-ghost" value="cancel">Huỷ</button>
            <button class="btn btn-primary" value="ok" id="nh-submit">Tạo hộ</button>
          </div>`;
        document.body.appendChild(el);
        el.showModal();
        el.querySelector('button[value="cancel"]').addEventListener('click', () => el.close());
        el.querySelector('button[value="ok"]').addEventListener('click', async (e) => {
            e.preventDefault();
            const name = el.querySelector('#nh-name').value.trim();
            if (!name) {
                el.querySelector('#nh-err').textContent = 'Nhập tên hộ.';
                el.querySelector('#nh-err').hidden = false;
                return;
            }
            await busy(el.querySelector('#nh-submit'), async () => {
                try {
                    const hh = await API.households.create({ name, address: el.querySelector('#nh-address').value.trim() });
                    el.close();
                    toast('Đã tạo hộ');
                    go(`#/households/${hh.id}`);
                } catch (err) {
                    el.querySelector('#nh-err').textContent = err.message || 'Không tạo được hộ';
                    el.querySelector('#nh-err').hidden = false;
                }
            });
        });
        el.addEventListener('close', () => el.remove());
        setTimeout(() => el.querySelector('#nh-name').focus(), 30);
    };

    main.querySelector('#hh-search').addEventListener(
        'input',
        debounce((e) => {
            query = e.target.value.trim();
            load(false);
        }, 300),
    );
    moreBtn.addEventListener('click', () => load(true));
    listEl.addEventListener('click', (e) => {
        if (e.target.closest('[data-retry]')) load(false);
    });
    // #main là phần tử sống lâu hơn view: nếu không gỡ, mỗi lần vào lại trang sẽ
    // chồng thêm listener và một cú bấm mở hai hộp thoại.
    const onNewHousehold = (e) => {
        if (e.target.closest('[data-new-household]')) newHousehold();
    };
    main.addEventListener('click', onNewHousehold);

    await load(false);
    setLeaveGuard(null);
    return () => main.removeEventListener('click', onNewHousehold);
}

/* ------------------------------------------------------------------ chi tiết hộ */

const personRow = (p) => `
    <div class="item" data-person-item data-id="${esc(p.id)}" data-rev="${p.rev}">
      <div class="item-main">
        <span class="item-title">${esc(nameOf(p))}
          ${p.isHead ? '<span class="chip chip-seal">chủ hộ</span>' : ''}
          ${p.printable ? '' : '<span class="chip">không in</span>'}
        </span>
        <span class="item-sub">${esc(p.vaiTro || 'thành viên')}${
            p.dob && (p.dob.year || p.dob.day) ? ` · sinh ${esc([p.dob.day, p.dob.month, p.dob.year].filter(Boolean).join('/'))}` : ''
        }</span>
        ${p.astro && (p.astro.sao || p.astro.han || p.astro.batQuai) ? `<span class="item-sub">${
            p.astro.tuoiMu ? `tuổi ${p.astro.tuoiMu} · ` : ''
        }${[
            p.astro.sao ? `sao ${p.astro.sao}` : '',
            p.astro.han ? `hạn ${p.astro.han}` : '',
            p.astro.batQuai ? `bát quái ${p.astro.batQuai}` : '',
        ].filter(Boolean).map(esc).join(' · ')}</span>` : ''}
      </div>
      <button class="btn btn-sm" data-edit-person>${p.id ? 'Sửa' : ''}</button>
      <button class="btn btn-sm btn-danger" data-del-person aria-label="Xoá ${esc(nameOf(p))}">Xoá</button>
    </div>`;

const addressRow = (a) => `
    <div class="item" data-address-item data-id="${esc(a.id)}" data-rev="${a.rev}">
      <div class="item-main">
        <span class="item-title">${esc((a.rows || []).map((r) => r.diaChi).filter(Boolean).join(', ') || '(chưa có địa chỉ)')}</span>
        <span class="item-sub">${esc((a.rows || []).map((r) => r.dvhc).filter(Boolean).join(' / ') || '—')}${
            a.yNghe ? ` · ${esc(a.yNghe)}` : ''
        }</span>
      </div>
      <button class="btn btn-sm" data-edit-address>Sửa</button>
      <button class="btn btn-sm btn-danger" data-del-address>Xoá</button>
    </div>`;

/**
 * Bảng dòng động (tiền mã / kinh / an táng). Một chỗ dựng, ba tab dùng lại —
 * dữ liệu trả về đã đúng shape API (`{amount, tenMaId…}`), không map thêm ở nơi gọi.
 */
function makeRows({ cols, rows = [], max = 6, addLabel = '+ Thêm dòng' }) {
    const blank = () => Object.fromEntries(cols.map((c) => [c.key, c.kind === 'number' ? 1 : '']));
    const state = rows.length ? rows.map((r) => ({ ...blank(), ...r })) : [blank()];
    const el = document.createElement('div');
    el.className = 'stack tight';
    const draw = () => {
        el.innerHTML = `<div class="spread">
            <span class="small muted">${esc(cols.map((c) => c.label).join(' · '))}</span>
            <button type="button" class="btn btn-sm" data-add>${esc(addLabel)}</button></div>` +
            state.map((r, i) => `<div class="row" data-row="${i}">
                ${cols.map((c) => (c.kind === 'number'
                    ? `<div class="field" style="width:30%"><label class="tiny">${esc(c.label)}</label>
                         <input data-f="${esc(c.key)}" data-i="${i}" value="${esc(r[c.key])}" inputmode="numeric" /></div>`
                    : c.kind === 'text'
                        ? `<div class="field grow"><label class="tiny">${esc(c.label)}</label>
                             <input data-f="${esc(c.key)}" data-i="${i}" value="${esc(r[c.key] || '')}" maxlength="200" /></div>`
                        : `<div class="field grow"><label class="tiny">${esc(c.label)}</label>
                             <select data-f="${esc(c.key)}" data-i="${i}"><option value="">—</option>${
                                 (c.options || []).map((o) => `<option value="${esc(o.id)}" ${o.id === r[c.key] ? 'selected' : ''}>${esc(o.nom || o.qn)}</option>`).join('')
                             }</select></div>`)).join('')}
                ${state.length > 1 ? `<button type="button" class="btn btn-sm btn-ghost" data-rm="${i}" aria-label="Bỏ dòng">✕</button>` : ''}
            </div>`).join('');
        el.querySelectorAll('[data-f]').forEach((inp) => {
            const apply = () => {
                const i = Number(inp.dataset.i);
                const col = cols.find((c) => c.key === inp.dataset.f);
                state[i][col.key] = col.kind === 'number' ? Math.max(0, Math.min(999, Number(inp.value) || 0)) : inp.value;
            };
            inp.addEventListener('input', apply);
            inp.addEventListener('change', apply);
        });
        el.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => { state.splice(Number(b.dataset.rm), 1); draw(); }));
        el.querySelector('[data-add]').addEventListener('click', () => {
            if (state.length >= max) return toast(`Tối đa ${max} dòng`, 'err');
            state.push(blank());
            draw();
        });
    };
    draw();
    // Dòng thiếu lựa chọn danh mục bị bỏ — API không nhận dòng rỗng.
    const selectKeys = cols.filter((c) => c.kind === 'select').map((c) => c.key);
    const value = () => state
        .filter((r) => selectKeys.every((k) => r[k]) || cols.every((c) => c.kind !== 'select'))
        .map((r) => ({ ...r }));
    return { el, value };
}

const TABS = [
    { key: 'persons', label: 'Tín chủ' },
    { key: 'addresses', label: 'Địa chỉ' },
    { key: 'ceremony', label: 'Cung' },
    { key: 'chung', label: 'Thông tin chung' },
    { key: 'chinh-tien', label: 'Chính tiến' },
    { key: 'gia-tien', label: 'Gia tiên' },
    { key: 'sos', label: 'Bản sớ' },
];

export async function mountHousehold({ main, params, setTitle, setActions, setBack }) {
    const id = params[0];
    setBack(2);

    main.innerHTML = skeleton(2);
    let hh;
    try {
        hh = await API.households.get(id);
    } catch (err) {
        main.innerHTML = errorBox(err, retryBtn);
        main.querySelector('[data-retry]')?.addEventListener('click', () => go(`#/households/${id}`));
        return null;
    }
    setTitle(hh.name || 'Hộ');
    setActions(`<a class="btn btn-primary btn-sm" href="#/so/${id}" data-pick-template>Soạn sớ</a>`);

    main.innerHTML = `
      <div class="stack">
        <section class="card">
          <form class="stack tight" id="hh-form">
            <div class="field">
              <label for="hh-name">Tên hộ</label>
              <input id="hh-name" name="name" value="${esc(hh.name)}" maxlength="200" required />
            </div>
            <div class="field">
              <label for="hh-address">Địa chỉ</label>
              <input id="hh-address" name="address" value="${esc(hh.address)}" maxlength="500" />
            </div>
            <div class="spread">
              <span class="tiny muted">${hh.personCount} tín chủ · cập nhật ${esc(relTime(hh.updatedAt))}</span>
              <div class="row">
                <button class="btn btn-danger btn-sm" type="button" data-del-household>Xoá hộ</button>
                <button class="btn btn-primary btn-sm" type="submit" data-save-household>Cập nhật</button>
              </div>
            </div>
          </form>
        </section>

        <div class="tabs" role="tablist">
          ${TABS.map((t, i) => `<button class="tab" role="tab" data-tab="${t.key}" aria-selected="${i === 0}">${esc(t.label)}</button>`).join('')}
        </div>
        <div id="tab-body"></div>
      </div>`;

    const tabBody = main.querySelector('#tab-body');
    let dirty = false;
    const markDirty = (v) => {
        dirty = v;
        armDirty(dirty);
    };
    const armDirty = (on) => {
        setLeaveGuard(on ? () => 'Thay đổi chưa lưu' : null);
        window.onbeforeunload = on ? (e) => (e.preventDefault(), (e.returnValue = ''), '') : null;
    };
    markDirty(false);

    /* --- form hộ --- */
    main.querySelector('#hh-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = main.querySelector('#hh-name').value.trim();
        if (!name) return toast('Tên hộ không được để trống', 'err');
        await busy(e.submitter, async () => {
            try {
                hh = await API.households.update(id, { name, address: main.querySelector('#hh-address').value.trim() });
                setTitle(hh.name);
                markDirty(false);
                toast('Đã lưu hộ');
            } catch (err) {
                toast(err.message || 'Không lưu được', 'err');
            }
        });
    });
    ['#hh-name', '#hh-address'].forEach((sel) => main.querySelector(sel).addEventListener('input', () => markDirty(true)));

    main.querySelector('[data-del-household]').addEventListener('click', async () => {
        const ok = await confirmDanger(
            'Xoá hộ này?',
            `<p class="small">Hộ <strong>${esc(hh.name)}</strong> sẽ bị ẩn khỏi danh sách. Dữ liệu sớ đã in vẫn còn trong lịch sử.</p>`,
            'Xoá hộ',
        );
        if (!ok) return;
        try {
            await API.households.remove(id);
            markDirty(false);
            toast('Đã xoá hộ');
            go('#/households');
        } catch (err) {
            toast(err.message || 'Không xoá được', 'err');
        }
    });

    /* --- tabs --- */
    const tabs = main.querySelectorAll('.tab');
    tabs.forEach((t) =>
        t.addEventListener('click', () => {
            tabs.forEach((x) => x.setAttribute('aria-selected', String(x === t)));
            renderTab(t.dataset.tab);
        }),
    );

    let currentTab = 'persons';
    const renderTab = (name) => {
        currentTab = name;
        if (name === 'persons') return renderPersons();
        if (name === 'addresses') return renderAddresses();
        if (name === 'ceremony') return renderCeremony();
        if (name === 'chung') return renderCommon();
        if (name === 'chinh-tien') return renderRites('chinh-tien');
        if (name === 'gia-tien') return renderRites('gia-tien');
        return renderSos();
    };

    /* --- tín chủ --- */
    async function renderPersons() {
        tabBody.innerHTML = `<div class="spread" style="margin:var(--sp-2) 0">
            <span class="small muted">Tín chủ được đưa vào sớ theo thứ tự chủ hộ trước.</span>
            <button class="btn btn-primary btn-sm" data-add-person>+ Tín chủ</button></div>${skeleton(3)}`;
        try {
            const out = await API.households.persons(id, { astro: true });
            const items = out.items || [];
            tabBody.querySelector('.skel')?.remove();
            const list = items.length
                ? `<div class="list">${items.map(personRow).join('')}</div>`
                : emptyState('Hộ chưa có tín chủ', 'Thêm người để engine đưa tên vào sớ.', '<button class="btn btn-primary btn-sm" data-add-person>+ Tín chủ</button>');
            tabBody.insertAdjacentHTML('beforeend', list);
            tabBody.querySelectorAll('[data-add-person]').forEach((b) => b.addEventListener('click', () => personForm(null)));
            tabBody.querySelectorAll('[data-edit-person]').forEach((b) =>
                b.addEventListener('click', () => {
                    const row = b.closest('[data-person-item]');
                    personForm(items.find((p) => p.id === row.dataset.id));
                }),
            );
            tabBody.querySelectorAll('[data-del-person]').forEach((b) =>
                b.addEventListener('click', () => delPerson(items.find((p) => p.id === b.closest('[data-person-item]').dataset.id))),
            );
        } catch (err) {
            tabBody.innerHTML = errorBox(err, retryBtn);
            tabBody.querySelector('[data-retry]')?.addEventListener('click', renderPersons);
        }
    }

    async function personForm(person) {
        if (document.querySelector('dialog[open] #pf')) return; // tránh mở chồng
        const isNew = !person;
        const p = person || { properName: {}, dob: {}, vaiTro: '', tuoiChuoc: 0, printable: true, isHead: false, rev: 0 };
        // Bản gốc lấy danh sách giới tính từ từ điển `GioiTinh` (4 bản ghi dùng trường qn/nom)
        // và xưng hô từ `XungHo`. Xưng hô KHÔNG phải field trang trí: mẫu Phúc Thọ bật
        // "Xưng hô: true" nên chuỗi này vào thẳng `<danh sách tín chủ>` của tờ sớ.
        let genders = [];
        let xungHos = [];
        try { genders = (await API.dict.list('GioiTinh')).items || []; } catch { genders = []; }
        try { xungHos = (await API.dict.list('XungHo')).items || []; } catch { xungHos = []; }
        const nameValue = p.nameRaw
            || [p.properName?.surname, p.properName?.midname, p.properName?.lastname].filter(Boolean).join(' ');
        const dictOptions = (items, selectedId, extraBlank) => [extraBlank]
            .concat(items.map((it) => `<option value="${esc(it.id)}" ${it.id === selectedId ? 'selected' : ''}>${esc(it.qn || it.nom || it.id)}${it.nom ? ` (${esc(it.nom)})` : ''}</option>`))
            .join('');
        const genderOpts = dictOptions(genders, p.gioiTinhId, '<option value="">Không chọn</option>');
        const xungHoOpts = dictOptions(xungHos, p.xungHoId, '<option value="">Không dùng</option>');
        const el = document.createElement('dialog');
        el.innerHTML = `
          <form class="dialog-body" id="pf" novalidate>
            <h2>${isNew ? 'Thêm tín chủ' : 'Sửa tín chủ'}</h2>
            <div class="field">
              <label for="pf-name">Họ tên</label>
              <input id="pf-name" name="fullName" value="${esc(nameValue)}" maxlength="200" required />
              <span class="err" data-err="fullName" hidden></span>
            </div>
            <div class="field">
              <label for="pf-gender">Giới tính</label>
              <select id="pf-gender" name="gioiTinhId">${genderOpts}</select>
            </div>
            <div class="field">
              <label for="pf-xungho">Xưng hô</label>
              <select id="pf-xungho" name="xungHoId">${xungHoOpts}</select>
            </div>
            <div class="row">
              <div class="field grow"><label for="pf-year">Năm sinh (Tuổi âm)</label>
                <input id="pf-year" name="year" value="${esc(p.dob?.year || '')}" maxlength="4" inputmode="numeric" /></div>
              <div class="field grow"><label for="pf-day">Ngày sinh</label>
                <input id="pf-day" name="day" value="${esc(p.dob?.day || '')}" maxlength="2" inputmode="numeric" /></div>
              <div class="field grow"><label for="pf-month">Tháng sinh</label>
                <input id="pf-month" name="month" value="${esc(p.dob?.month || '')}" maxlength="2" inputmode="numeric" /></div>
            </div>
            <div class="row">
              <div class="field grow"><label for="pf-role">Vai trò</label>
                <input id="pf-role" name="vaiTro" value="${esc(p.vaiTro || '')}" maxlength="40" placeholder="VD: cha, mẹ, con" /></div>
              <div class="field grow"><label for="pf-tuoi">Tuổi cước</label>
                <input id="pf-tuoi" name="tuoiChuoc" value="${p.tuoiChuoc || 0}" inputmode="numeric" /></div>
            </div>
            <label class="row small" style="min-height:var(--touch)">
              <input type="checkbox" name="isHead" style="width:auto;min-height:0" ${p.isHead ? 'checked' : ''} />
              Là chủ hộ (chỉ một người)
            </label>
            <label class="row small" style="min-height:var(--touch)">
              <input type="checkbox" name="printable" style="width:auto;min-height:0" ${p.printable !== false ? 'checked' : ''} />
              Đưa vào sớ
            </label>
            <div class="notice"><span>Thay đổi ở đây là <strong>dữ liệu dùng chung</strong>: mọi bản sớ của hộ này đều đổi theo.</span></div>
            <p class="err" data-err="form" role="alert" hidden></p>
          </form>
          <div class="dialog-actions">
            <button class="btn btn-ghost" value="cancel">Huỷ</button>
            <button class="btn btn-primary" id="pf-save">Lưu</button>
          </div>`;
        document.body.appendChild(el);
        el.showModal();
        el.addEventListener('close', () => el.remove());
        el.querySelector('button[value="cancel"]').addEventListener('click', () => el.close());
        el.querySelector('#pf-save').addEventListener('click', async (e) => {
            e.preventDefault();
            const f = el.querySelector('#pf');
            const body = {
                fullName: f.fullName.value.trim(),
                gioiTinhId: f.gioiTinhId.value || null,
                xungHoId: f.xungHoId.value || null,
                dob: { day: f.day.value.trim(), month: f.month.value.trim(), year: f.year.value.trim() },
                vaiTro: f.vaiTro.value.trim(),
                tuoiChuoc: Math.max(0, Math.min(200, Number(f.tuoiChuoc.value) || 0)),
                isHead: f.isHead.checked,
                printable: f.printable.checked,
            };
            if (!body.fullName) {
                const err = el.querySelector('[data-err="fullName"]');
                err.textContent = 'Nhập họ tên.';
                err.hidden = false;
                el.querySelector('#pf-name').setAttribute('aria-invalid', 'true');
                return;
            }
            await busy(el.querySelector('#pf-save'), async () => {
                try {
                    if (isNew) await API.households.addPerson(id, body);
                    else await API.persons.update(person.id, { ...body, rev: person.rev });
                    el.close();
                    toast(isNew ? 'Đã thêm tín chủ' : 'Đã lưu tín chủ');
                    renderPersons();
                } catch (err) {
                    const box = el.querySelector('[data-err="form"]');
                    box.textContent =
                        err.code === 'CONFLICT'
                            ? 'Dữ liệu đã bị sửa ở nơi khác. Đóng hộp thoại, tải lại rồi sửa lại.'
                            : err.message || 'Không lưu được';
                    box.hidden = false;
                }
            });
        });
        setTimeout(() => el.querySelector('#pf-name')?.focus(), 30);
    }

    async function delPerson(person) {
        const ok = await confirmDanger(
            'Xoá tín chủ?',
            `<p class="small"><strong>${esc(nameOf(person))}</strong> sẽ bị ẩn khỏi sớ của hộ này.</p>`,
            'Xoá',
        );
        if (!ok) return;
        try {
            await API.persons.remove(person.id, { rev: person.rev });
            toast('Đã xoá tín chủ');
            renderPersons();
        } catch (err) {
            if (err.code === 'CONFLICT') {
                const again = await confirmDanger(
                    'Dữ liệu đã đổi',
                    '<p class="small">Tín chủ vừa bị sửa ở nơi khác. Vẫn xoá phiên bản mới nhất?</p>',
                    'Xoá bản mới nhất',
                );
                if (again) {
                    try {
                        await API.persons.remove(person.id, { force: true });
                        toast('Đã xoá tín chủ');
                        renderPersons();
                    } catch (e2) {
                        toast(e2.message || 'Không xoá được', 'err');
                    }
                }
                return;
            }
            toast(err.message || 'Không xoá được', 'err');
        }
    }

    /* --- địa chỉ --- */
    async function renderAddresses() {
        tabBody.innerHTML = `<div class="spread" style="margin:var(--sp-2) 0">
            <span class="small muted">Địa chỉ dùng cho phần "nơi cư trú" trong sớ.</span>
            <button class="btn btn-primary btn-sm" data-add-address>+ Địa chỉ</button></div>${skeleton(2)}`;
        tabBody.querySelector('[data-add-address]').addEventListener('click', () => addressForm(null));
        try {
            const out = await API.households.addresses(id);
            const items = out.items || [];
            tabBody.querySelector('.skel')?.remove();
            tabBody.insertAdjacentHTML(
                'beforeend',
                items.length
                    ? `<div class="list">${items.map(addressRow).join('')}</div>`
                    : emptyState('Chưa có địa chỉ', 'Thêm địa chỉ để sớ ghi đúng nơi cư trú.', '<button class="btn btn-primary btn-sm" data-add-address>+ Địa chỉ</button>'),
            );
            tabBody.querySelectorAll('[data-add-address]').forEach((b) => b.addEventListener('click', () => addressForm(null)));
            tabBody.querySelectorAll('[data-edit-address]').forEach((b) =>
                b.addEventListener('click', () => addressForm(items.find((a) => a.id === b.closest('[data-address-item]').dataset.id))),
            );
            tabBody.querySelectorAll('[data-del-address]').forEach((b) =>
                b.addEventListener('click', async () => {
                    const a = items.find((x) => x.id === b.closest('[data-address-item]').dataset.id);
                    const ok = await confirmDanger('Xoá địa chỉ?', '<p class="small">Địa chỉ này sẽ bị ẩn khỏi hộ.</p>', 'Xoá');
                    if (!ok) return;
                    try {
                        await API.addresses.remove(a.id, { rev: a.rev });
                        toast('Đã xoá địa chỉ');
                        renderAddresses();
                    } catch (err) {
                        toast(err.message || 'Không xoá được', 'err');
                    }
                }),
            );
        } catch (err) {
            tabBody.innerHTML = errorBox(err, retryBtn);
            tabBody.querySelector('[data-retry]')?.addEventListener('click', renderAddresses);
        }
    }

    function addressForm(address) {
        const isNew = !address;
        const a = address || { rows: [], yNghe: '', rev: 0 };
        const rows = [...(a.rows || [])];
        while (rows.length < 1) rows.push({ dvhc: '', diaChi: '' });
        const el = document.createElement('dialog');
        el.innerHTML = `
          <form class="dialog-body" id="af">
            <h2>${isNew ? 'Thêm địa chỉ' : 'Sửa địa chỉ'}</h2>
            <div id="af-rows" class="stack tight"></div>
            <button type="button" class="btn btn-sm" id="af-more">+ Thêm dòng</button>
            <div class="field"><label for="af-nghe">Nghề</label>
              <input id="af-nghe" name="yNghe" value="${esc(a.yNghe || '')}" maxlength="80" /></div>
            <p class="err" id="af-err" role="alert" hidden></p>
          </form>
          <div class="dialog-actions">
            <button class="btn btn-ghost" value="cancel">Huỷ</button>
            <button class="btn btn-primary" id="af-save">Lưu</button>
          </div>`;
        document.body.appendChild(el);
        el.showModal();
        el.addEventListener('close', () => el.remove());

        const drawRows = () => {
            el.querySelector('#af-rows').innerHTML = rows
                .map(
                    (r, i) => `
                <div class="row" data-row="${i}">
                  <div class="field" style="width:38%"><label>Đơn vị HC</label>
                    <input data-f="dvhc" data-i="${i}" value="${esc(r.dvhc || '')}" maxlength="60" placeholder="Xã/phường" /></div>
                  <div class="field grow"><label>Địa chỉ</label>
                    <input data-f="diaChi" data-i="${i}" value="${esc(r.diaChi || '')}" maxlength="200" placeholder="Thôn/số nhà" /></div>
                  ${rows.length > 1 ? `<button type="button" class="btn btn-sm btn-ghost" data-rm="${i}" aria-label="Bỏ dòng">✕</button>` : ''}
                </div>`,
                )
                .join('');
            el.querySelectorAll('[data-f]').forEach((inp) =>
                inp.addEventListener('input', () => {
                    rows[Number(inp.dataset.i)][inp.dataset.f] = inp.value;
                }),
            );
            el.querySelectorAll('[data-rm]').forEach((b) =>
                b.addEventListener('click', () => {
                    rows.splice(Number(b.dataset.rm), 1);
                    drawRows();
                }),
            );
        };
        drawRows();
        el.querySelector('#af-more').addEventListener('click', () => {
            if (rows.length >= 5) return toast('Tối đa 5 dòng', 'err');
            rows.push({ dvhc: '', diaChi: '' });
            drawRows();
        });
        el.querySelector('button[value="cancel"]').addEventListener('click', () => el.close());
        el.querySelector('#af-save').addEventListener('click', async (e) => {
            e.preventDefault();
            const clean = rows.map((r) => ({ dvhc: (r.dvhc || '').trim(), diaChi: (r.diaChi || '').trim() })).filter((r) => r.diaChi);
            if (!clean.length) {
                const box = el.querySelector('#af-err');
                box.textContent = 'Nhập ít nhất một địa chỉ.';
                box.hidden = false;
                return;
            }
            await busy(el.querySelector('#af-save'), async () => {
                try {
                    const body = { rows: clean, yNghe: el.querySelector('#af-nghe').value.trim() };
                    if (isNew) await API.households.addAddress(id, body);
                    else await API.addresses.update(a.id, { ...body, rev: a.rev });
                    el.close();
                    toast('Đã lưu địa chỉ');
                    renderAddresses();
                } catch (err) {
                    const box = el.querySelector('#af-err');
                    box.textContent = err.code === 'CONFLICT' ? 'Địa chỉ vừa bị sửa ở nơi khác. Tải lại rồi sửa.' : err.message || 'Không lưu được';
                    box.hidden = false;
                }
            });
        });
    }

    /* --- cung --- */
    async function renderCeremony() {
        tabBody.innerHTML = skeleton(2);
        let cer;
        let dicts = {};
        try {
            cer = await API.households.ceremony(id);
            const [noi, tuan, ngach] = await Promise.all([
                API.dict.list('NoiCung'),
                API.dict.list('TuanCung'),
                API.dict.list('NgachSo'),
            ]);
            dicts = { noi: noi.items || [], tuan: tuan.items || [], ngach: ngach.items || [] };
        } catch (err) {
            tabBody.innerHTML = errorBox(err, retryBtn);
            tabBody.querySelector('[data-retry]')?.addEventListener('click', renderCeremony);
            return;
        }
        const opt = (items, sel, empty = '—') =>
            `<option value="">${empty}</option>` +
            items.map((d) => `<option value="${esc(d.id)}" ${d.id === sel ? 'selected' : ''}>${esc(d.nom || d.qn)}</option>`).join('');
        tabBody.innerHTML = `
          <form class="card stack" id="cf" style="margin-top:var(--sp-2)">
            <div class="field"><label for="cf-ngay">Ngày cúng (dương lịch)</label>
              <input id="cf-ngay" name="ngayCung" type="date" value="${esc(cer.ngayCung || '')}" /></div>
            <div class="field"><label for="cf-gio">Giờ cúng</label>
              <input id="cf-gio" name="gioCung" value="${esc(cer.gioCung || '')}" maxlength="40" placeholder="VD: 9 giờ sáng" /></div>
            <div class="field"><label for="cf-noi">Nơi cúng</label>
              <select id="cf-noi" name="noiCungId">${opt(dicts.noi, cer.noiCungId, 'Không chọn')}</select></div>
            <div class="field"><label for="cf-tuan">Tuần cúng</label>
              <select id="cf-tuan" name="tuanCungId">${opt(dicts.tuan, cer.tuanCungId, 'Không chọn')}</select></div>
            <div class="field"><label for="cf-ngach1">Ngạch sớ 1</label>
              <select id="cf-ngach1" name="ngach1">${opt(dicts.ngach, cer.ngachSoIds?.[0], 'Không chọn')}</select></div>
            <div class="field"><label for="cf-ngach2">Ngạch sớ 2</label>
              <select id="cf-ngach2" name="ngach2">${opt(dicts.ngach, cer.ngachSoIds?.[1], 'Không chọn')}</select></div>
            <div class="notice">Cung dùng chung cho mọi bản sớ của hộ.</div>
            <div class="row" style="justify-content:flex-end"><button class="btn btn-primary" type="submit" data-save-ceremony>Lưu cung</button></div>
          </form>`;
        tabBody.querySelector('#cf').addEventListener('submit', async (e) => {
            e.preventDefault();
            const f = e.target;
            const body = {
                ngayCung: f.ngayCung.value || '',
                gioCung: f.gioCung.value.trim(),
                noiCungId: f.noiCungId.value || null,
                tuanCungId: f.tuanCungId.value || null,
                ngachSoIds: [f.ngach1.value || null, f.ngach2.value || null],
                rev: cer.rev || 0,
            };
            await busy(tabBody.querySelector('[data-save-ceremony]'), async () => {
                try {
                    cer = await API.households.saveCeremony(id, body);
                    toast('Đã lưu cung');
                } catch (err) {
                    if (err.code === 'CONFLICT') {
                        toast('Cung vừa bị sửa ở nơi khác — tải lại trang để xem bản mới', 'err');
                    } else toast(err.message || 'Không lưu được', 'err');
                }
            });
        });
    }

    /* --- thông tin chung: tiền mã + kinh cúng chung của hộ --- */
    async function renderCommon() {
        tabBody.innerHTML = skeleton(2);
        let common;
        let dicts;
        try {
            const [c, tenMa, donViMa, kinh] = await Promise.all([
                API.households.common(id),
                API.dict.list('TenMa'),
                API.dict.list('DonViMa'),
                API.dict.list('KinhTriTung'),
            ]);
            common = c;
            dicts = { tenMa: tenMa.items || [], donViMa: donViMa.items || [], kinh: kinh.items || [] };
        } catch (err) {
            tabBody.innerHTML = errorBox(err, retryBtn);
            tabBody.querySelector('[data-retry]')?.addEventListener('click', renderCommon);
            return;
        }
        const tienMa = makeRows({
            cols: [
                { key: 'amount', label: 'Số lượng', kind: 'number' },
                { key: 'tenMaId', label: 'Tiền mã', kind: 'select', options: dicts.tenMa },
                { key: 'donviMaId', label: 'Đơn vị mã', kind: 'select', options: dicts.donViMa },
            ],
            rows: common.tienMaChung || [],
        });
        const kinh = makeRows({
            cols: [
                { key: 'amount', label: 'Số lượng', kind: 'number' },
                { key: 'kinhTriTungId', label: 'Kinh trì tụng', kind: 'select', options: dicts.kinh },
            ],
            rows: common.kinhChung || [],
        });
        tabBody.innerHTML = `
          <form class="card stack" id="cmf" style="margin-top:var(--sp-2)">
            <div class="notice">Phần này dùng chung cho mọi bản sớ của hộ: tiền mã và kinh cúng chung.</div>
            <div id="cm-tienma"></div>
            <div id="cm-kinh"></div>
            <p class="err" id="cm-err" role="alert" hidden></p>
            <div class="row" style="justify-content:flex-end"><button class="btn btn-primary" type="submit" data-save-common>Lưu thông tin chung</button></div>
          </form>`;
        tabBody.querySelector('#cm-tienma').appendChild(tienMa.el);
        tabBody.querySelector('#cm-kinh').appendChild(kinh.el);
        tabBody.querySelector('#cmf').addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = tabBody.querySelector('[data-save-common]');
            await busy(btn, async () => {
                try {
                    await API.households.saveCommon(id, { tienMaChung: tienMa.value(), kinhChung: kinh.value() });
                    toast('Đã lưu thông tin chung');
                } catch (err) {
                    const box = tabBody.querySelector('#cm-err');
                    box.textContent = err.message || 'Không lưu được';
                    box.hidden = false;
                }
            });
        });
    }

    /* --- chính tiến (người mất cúng riêng) và gia tiên (người mất trong dòng họ) --- */
    const isChinhTien = (kind) => kind === 'chinh-tien';

    async function renderRites(kind) {
        const list = isChinhTien(kind) ? API.households.chinhTien : API.households.giaTien;
        const title = isChinhTien(kind) ? 'Chính tiến' : 'Gia tiên';
        tabBody.innerHTML = `<div class="spread" style="margin:var(--sp-2) 0">
            <span class="small muted">${isChinhTien(kind)
                ? 'Người đã mất được cúng riêng (có tuần cung, người dùng cúng).'
                : 'Người đã mất trong dòng họ, cúng chung theo ngày giỗ.'}</span>
            <button class="btn btn-primary btn-sm" data-add-rite>+ ${esc(title)}</button></div>${skeleton(3)}`;
        let items;
        try {
            const out = await list(id);
            items = out.items || [];
            tabBody.querySelector('.skel')?.remove();
            tabBody.insertAdjacentHTML('beforeend', items.length
                ? `<div class="list">${items.map((r) => riteRow(r, kind)).join('')}</div>`
                : emptyState(`Chưa có ${title.toLowerCase()}`, isChinhTien(kind)
                    ? 'Thêm người đã mất để sớ có phần chính tiến.'
                    : 'Thêm người đã mất trong dòng họ để sớ có phần gia tiên.',
                `<button class="btn btn-primary btn-sm" data-add-rite>+ ${esc(title)}</button>`));
        } catch (err) {
            tabBody.innerHTML = errorBox(err, retryBtn);
            tabBody.querySelector('[data-retry]')?.addEventListener('click', () => renderRites(kind));
            return;
        }
        tabBody.querySelectorAll('[data-add-rite]').forEach((b) => b.addEventListener('click', () => riteForm(kind, null)));
        tabBody.querySelectorAll('[data-edit-rite]').forEach((b) => b.addEventListener('click', () => {
            const rid = b.closest('[data-rite-item]').dataset.id;
            riteForm(kind, items.find((r) => r.id === rid));
        }));
        tabBody.querySelectorAll('[data-del-rite]').forEach((b) => b.addEventListener('click', () => delRite(kind, items.find((r) => r.id === b.closest('[data-rite-item]').dataset.id))));
    }

    const riteRow = (r, kind) => `
        <div class="item" data-rite-item data-id="${esc(r.id)}" data-rev="${r.rev}">
          <div class="item-main">
            <span class="item-title">${esc([r.properName?.surname, r.properName?.midname, r.properName?.lastname].filter(Boolean).join(' ') || '(chưa có tên)')}</span>
            <span class="item-sub">${isChinhTien(kind)
                ? [r.yearOfBirth ? `sinh ${r.yearOfBirth}` : '', r.yearOfDeath ? `mất ${r.yearOfDeath}` : '',
                    r.dayOfDeath && r.monthOfDeath ? `${r.dayOfDeath}/${r.monthOfDeath}${r.hourOfDeath ? ` giờ ${r.hourOfDeath}` : ''}` : '']
                    .filter(Boolean).join(' · ') || 'chưa có năm sinh/mất'
                : (r.dateOfDeath ? `mất ${esc(r.dateOfDeath)}` : 'chưa có ngày mất')}
              ${r.tienMa?.length ? ` · ${r.tienMa.length} tiền mã` : ''}${r.kinh?.length ? ` · ${r.kinh.length} kinh` : ''}</span>
          </div>
          <button class="btn btn-sm" data-edit-rite>Sửa</button>
          <button class="btn btn-sm btn-danger" data-del-rite>Xoá</button>
        </div>`;

    async function riteForm(kind, rite) {
        if (document.querySelector('dialog[open] #rf')) return;
        const isNew = !rite;
        const chinh = isChinhTien(kind);
        const r = rite || {
            properName: {}, xungHoId: null, tuanCungId: null, nguoiDungCungId: null,
            yearOfBirth: 0, yearOfDeath: 0, monthOfDeath: null, dayOfDeath: null, hourOfDeath: '',
            dateOfDeath: '', anTang: [], tienMa: [], kinh: [], printable: true, rev: 0,
        };
        let dicts;
        try {
            const [xungHo, tuan, nguoi, tenMa, donViMa, kinh, dvhc] = await Promise.all([
                API.dict.list('XungHo'),
                chinh ? API.dict.list('TuanCung') : Promise.resolve({ items: [] }),
                chinh ? API.dict.list('NguoiDungCung') : Promise.resolve({ items: [] }),
                API.dict.list('TenMa'),
                API.dict.list('DonViMa'),
                API.dict.list('KinhTriTung'),
                API.dict.list('DonViHanhChinh'),
            ]);
            dicts = {
                xungHo: xungHo.items || [], tuan: tuan.items || [], nguoi: nguoi.items || [],
                tenMa: tenMa.items || [], donViMa: donViMa.items || [], kinh: kinh.items || [], dvhc: dvhc.items || [],
            };
        } catch (err) {
            return toast(err.message || 'Không tải được danh mục', 'err');
        }
        const select = (name, items, sel, empty = '—') => `<select id="rf-${name}" name="${name}"><option value="">${empty}</option>${
            items.map((d) => `<option value="${esc(d.id)}" ${d.id === sel ? 'selected' : ''}>${esc(d.nom || d.qn)}</option>`).join('')}</select>`;
        const tienMa = makeRows({
            cols: [
                { key: 'amount', label: 'Số lượng', kind: 'number' },
                { key: 'tenMaId', label: 'Tiền mã', kind: 'select', options: dicts.tenMa },
                { key: 'donviMaId', label: 'Đơn vị mã', kind: 'select', options: dicts.donViMa },
            ],
            rows: r.tienMa || [],
        });
        const kinh = makeRows({
            cols: [
                { key: 'amount', label: 'Số lượng', kind: 'number' },
                { key: 'kinhTriTungId', label: 'Kinh trì tụng', kind: 'select', options: dicts.kinh },
            ],
            rows: r.kinh || [],
        });
        const anTang = makeRows({
            cols: [
                { key: 'dvhc', label: 'Đơn vị HC', kind: 'text' },
                { key: 'diaChi', label: 'Nơi an táng', kind: 'text' },
            ],
            rows: r.anTang || [],
        });
        const el = document.createElement('dialog');
        el.innerHTML = `
          <form class="dialog-body" id="rf" novalidate>
            <h2>${isNew ? 'Thêm' : 'Sửa'} ${chinh ? 'chính tiến' : 'gia tiên'}</h2>
            <div class="row">
              <div class="field grow"><label for="rf-sur">Họ</label><input id="rf-sur" value="${esc(r.properName?.surname || '')}" maxlength="60" /></div>
              <div class="field grow"><label for="rf-mid">Đệm</label><input id="rf-mid" value="${esc(r.properName?.midname || '')}" maxlength="120" /></div>
              <div class="field grow"><label for="rf-last">Tên</label><input id="rf-last" value="${esc(r.properName?.lastname || '')}" maxlength="60" required /></div>
            </div>
            <div class="field"><label for="rf-xungHo">Xưng hô</label>${select('xungHo', dicts.xungHo, r.xungHoId)}</div>
            ${chinh ? `
              <div class="row">
                <div class="field grow"><label for="rf-yearBirth">Năm sinh</label><input id="rf-yearBirth" value="${r.yearOfBirth || ''}" inputmode="numeric" maxlength="4" /></div>
                <div class="field grow"><label for="rf-yearDeath">Năm mất</label><input id="rf-yearDeath" value="${r.yearOfDeath || ''}" inputmode="numeric" maxlength="4" /></div>
              </div>
              <div class="row">
                <div class="field grow"><label for="rf-dayDeath">Ngày mất</label><input id="rf-dayDeath" value="${r.dayOfDeath ?? ''}" inputmode="numeric" maxlength="2" /></div>
                <div class="field grow"><label for="rf-monthDeath">Tháng mất</label><input id="rf-monthDeath" value="${r.monthOfDeath ?? ''}" inputmode="numeric" maxlength="2" /></div>
                <div class="field grow"><label for="rf-hourDeath">Giờ mất</label><input id="rf-hourDeath" value="${esc(r.hourOfDeath || '')}" maxlength="20" placeholder="VD: mão" /></div>
              </div>
              <div class="field"><label for="rf-tuan">Tuần cung</label>${select('tuan', dicts.tuan, r.tuanCungId)}</div>
              <div class="field"><label for="rf-nguoi">Người dùng cúng</label>${select('nguoi', dicts.nguoi, r.nguoiDungCungId)}</div>`
            : `<div class="field"><label for="rf-date">Ngày mất (DD-MM-YYYY)</label>
                 <input id="rf-date" value="${esc(r.dateOfDeath || '')}" maxlength="10" placeholder="20-08-2012" /></div>`}
            <div id="rf-tienma"></div>
            <div id="rf-kinh"></div>
            <div id="rf-antang"></div>
            <label class="row small" style="min-height:var(--touch)">
              <input type="checkbox" id="rf-printable" style="width:auto;min-height:0" ${r.printable !== false ? 'checked' : ''} />
              Đưa vào sớ
            </label>
            <div class="notice"><span>Dữ liệu dùng chung: mọi bản sớ của hộ đều đổi theo.</span></div>
            <p class="err" data-err="form" role="alert" hidden></p>
          </form>
          <div class="dialog-actions">
            <button class="btn btn-ghost" value="cancel">Huỷ</button>
            <button class="btn btn-primary" id="rf-save">Lưu</button>
          </div>`;
        document.body.appendChild(el);
        el.showModal();
        el.addEventListener('close', () => el.remove());
        el.querySelector('#rf-tienma').appendChild(tienMa.el);
        el.querySelector('#rf-kinh').appendChild(kinh.el);
        el.querySelector('#rf-antang').appendChild(anTang.el);
        el.querySelector('button[value="cancel"]').addEventListener('click', () => el.close());
        el.querySelector('#rf-save').addEventListener('click', async (e) => {
            e.preventDefault();
            const q = (s) => el.querySelector(s);
            const body = {
                properName: { surname: q('#rf-sur').value.trim(), midname: q('#rf-mid').value.trim(), lastname: q('#rf-last').value.trim() },
                xungHoId: q('#rf-xungHo').value || null,
                anTang: anTang.value(),
                tienMa: tienMa.value(),
                kinh: kinh.value(),
                printable: q('#rf-printable').checked,
            };
            if (chinh) {
                Object.assign(body, {
                    yearOfBirth: Number(q('#rf-yearBirth').value) || 0,
                    yearOfDeath: Number(q('#rf-yearDeath').value) || 0,
                    dayOfDeath: q('#rf-dayDeath').value === '' ? null : Number(q('#rf-dayDeath').value),
                    monthOfDeath: q('#rf-monthDeath').value === '' ? null : Number(q('#rf-monthDeath').value),
                    hourOfDeath: q('#rf-hourDeath').value.trim(),
                    tuanCungId: q('#rf-tuan').value || null,
                    nguoiDungCungId: q('#rf-nguoi').value || null,
                });
            } else {
                body.dateOfDeath = q('#rf-date').value.trim();
            }
            if (!body.properName.lastname) {
                const box = el.querySelector('[data-err="form"]');
                box.textContent = 'Nhập tên.';
                box.hidden = false;
                return;
            }
            await busy(el.querySelector('#rf-save'), async () => {
                try {
                    if (isNew) {
                        if (chinh) await API.households.addChinhTien(id, body);
                        else await API.households.addGiaTien(id, body);
                    } else if (chinh) await API.rites.updateChinhTien(id, rite.id, { ...body, rev: rite.rev });
                    else await API.rites.updateGiaTien(id, rite.id, { ...body, rev: rite.rev });
                    el.close();
                    toast('Đã lưu');
                    renderRites(kind);
                } catch (err) {
                    const box = el.querySelector('[data-err="form"]');
                    box.textContent = err.code === 'CONFLICT'
                        ? 'Dữ liệu vừa bị sửa ở nơi khác. Đóng hộp thoại, tải lại rồi sửa lại.'
                        : err.message || 'Không lưu được';
                    box.hidden = false;
                }
            });
        });
        setTimeout(() => el.querySelector('#rf-last').focus(), 30);
    }

    async function delRite(kind, rite) {
        const chinh = isChinhTien(kind);
        const label = [rite.properName?.surname, rite.properName?.midname, rite.properName?.lastname].filter(Boolean).join(' ');
        const ok = await confirmDanger('Xoá bản ghi?', `<p class="small"><strong>${esc(label || 'Bản ghi')}</strong> sẽ bị ẩn khỏi sớ của hộ.</p>`, 'Xoá');
        if (!ok) return;
        try {
            if (chinh) await API.rites.removeChinhTien(id, rite.id, { rev: rite.rev });
            else await API.rites.removeGiaTien(id, rite.id, { rev: rite.rev });
            toast('Đã xoá');
            renderRites(kind);
        } catch (err) {
            if (err.code === 'CONFLICT') {
                const again = await confirmDanger('Dữ liệu đã đổi', '<p class="small">Bản ghi vừa bị sửa ở nơi khác. Vẫn xoá bản mới nhất?</p>', 'Xoá bản mới nhất');
                if (again) {
                    try {
                        if (chinh) await API.rites.removeChinhTien(id, rite.id, { force: true });
                        else await API.rites.removeGiaTien(id, rite.id, { force: true });
                        toast('Đã xoá');
                        renderRites(kind);
                    } catch (e2) {
                        toast(e2.message || 'Không xoá được', 'err');
                    }
                }
                return;
            }
            toast(err.message || 'Không xoá được', 'err');
        }
    }

    /* --- bản sớ đã lưu cho hộ --- */
    async function renderSos() {
        tabBody.innerHTML = `<div class="stack" style="margin-top:var(--sp-2)">${skeleton(2)}</div>`;
        try {
            const out = await API.templates.list({ limit: 8, q: '' });
            const items = out.items || [];
            tabBody.innerHTML = `
              <div class="stack" style="margin-top:var(--sp-2)">
                <div class="notice">Mỗi bản sớ là một mẫu sớ đã chọn cho hộ này. Chữ đã sửa riêng được giữ theo mẫu.</div>
                <div class="spread">
                  <span class="small muted">Mẫu sớ đang dùng</span>
                  <a class="btn btn-primary btn-sm" href="#/so/${id}">+ Soạn sớ</a>
                </div>
                <div class="list">${items
                    .slice(0, 4)
                    .map(
                        (t) => `<a class="item" href="#/so/${id}/${t.id}">
                        <div class="item-main"><span class="item-title">${esc(t.name)}</span>
                        <span class="item-sub">${esc(t.kind || 'mẫu sớ')} · ${t.placeholdersCount} chỗ trống</span></div>
                        <span class="item-go">›</span></a>`,
                    )
                    .join('')}</div>
                <p class="tiny muted">Chọn đúng mẫu theo nhu cầu (tân gia, giỗ, cầu an…) ở màn hình Lòng sớ.</p>
              </div>`;
        } catch (err) {
            tabBody.innerHTML = errorBox(err, retryBtn);
            tabBody.querySelector('[data-retry]')?.addEventListener('click', renderSos);
        }
    }

    await renderTab('persons');
    return () => {
        setLeaveGuard(null);
        window.onbeforeunload = null;
    };
}
