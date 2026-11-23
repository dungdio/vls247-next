/** Duyệt lòng sớ (mẫu sớ) + bộ sớ, rồi chọn hộ để soạn. */

import * as API from '../api.js';
import { esc, toast, skeleton, emptyState, errorBox, retryBtn, debounce, dialog } from '../ui.js';
import { go } from '../nav.js';

const LIMIT = 40;

export async function mountTemplates({ main, setActions }) {
    setActions('');
    main.innerHTML = `
      <div class="stack">
        <div class="search"><input id="tpl-search" type="search" placeholder="Tìm lòng sớ theo tên" autocomplete="off" aria-label="Tìm lòng sớ" /></div>
        <div class="row wrap">
          <select id="tpl-set" aria-label="Bộ sớ" style="max-width:280px">
            <option value="">Tất cả lòng sớ</option>
          </select>
          <span class="small muted grow" id="tpl-count"></span>
        </div>
        <div id="tpl-set-note"></div>
        <div id="tpl-list">${skeleton(5)}</div>
        <div class="row" style="justify-content:center"><button class="btn btn-sm" id="tpl-more" hidden>Tải thêm</button></div>
      </div>`;

    const listEl = main.querySelector('#tpl-list');
    const countEl = main.querySelector('#tpl-count');
    const setSel = main.querySelector('#tpl-set');
    const setNote = main.querySelector('#tpl-set-note');
    const moreBtn = main.querySelector('#tpl-more');

    let query = '';
    let setId = '';
    let offset = 0;
    let total = 0;
    let loading = false;

    // Bộ sớ nạp một lần; lỗi không chặn danh sách mẫu.
    API.templates
        .sets({ limit: 60 })
        .then((out) => {
            const items = out.items || [];
            if (!items.length) return;
            setSel.insertAdjacentHTML(
                'beforeend',
                items.map((s) => `<option value="${esc(s.id)}">${esc(s.name)} (${s.templateCount})</option>`).join(''),
            );
        })
        .catch(() => {});

    const templateRow = (t) => `
      <button class="item" data-template-item data-id="${esc(t.id)}">
        <div class="item-main">
          <span class="item-title">${esc(t.name)}</span>
          <span class="item-sub">${esc(t.kind || 'mẫu')} · ${t.placeholdersCount} chỗ trống${t.shortUID ? ` · ${esc(t.shortUID)}` : ''}</span>
        </div>
        <span class="item-go" aria-hidden="true">›</span>
      </button>`;

    const load = async (append = false) => {
        if (loading) return;
        loading = true;
        if (!append) listEl.innerHTML = skeleton(5);
        try {
            let items;
            let tot;
            if (setId) {
                const set = await API.templates.getSet(setId);
                items = (set.templates || []).filter(
                    (t) => !query || t.name.toLowerCase().includes(query.toLowerCase()),
                );
                tot = items.length;
            } else {
                const out = await API.templates.list({ limit: LIMIT, offset: append ? offset : 0, q: query });
                items = out.items || [];
                tot = out.total ?? items.length;
            }
            total = tot;
            offset = (append ? offset : 0) + items.length;
            const html = items.map(templateRow).join('');
            if (append) listEl.insertAdjacentHTML('beforeend', html);
            else {
                listEl.innerHTML = items.length
                    ? `<div class="list">${html}</div>`
                    : emptyState(
                          query ? 'Không tìm thấy lòng sớ' : 'Chưa có lòng sớ',
                          query ? 'Thử từ khoá khác.' : 'Dữ liệu mẫu sớ chưa được nạp (migration P1).',
                      );
            }
            countEl.textContent = `${total} lòng sớ`;
            moreBtn.hidden = !!setId || offset >= total || items.length < LIMIT;
        } catch (err) {
            listEl.innerHTML = errorBox(err, retryBtn);
            countEl.textContent = '';
        } finally {
            loading = false;
        }
    };

    main.querySelector('#tpl-search').addEventListener(
        'input',
        debounce((e) => {
            query = e.target.value.trim();
            offset = 0;
            load(false);
        }, 300),
    );
    setSel.addEventListener('change', async () => {
        setId = setSel.value;
        offset = 0;
        if (!setId) {
            setNote.innerHTML = '';
            return load(false);
        }
        setNote.innerHTML = `<div class="notice small">Đang xem theo bộ sớ — bỏ chọn để duyệt toàn bộ.</div>`;
        await load(false);
    });
    moreBtn.addEventListener('click', () => load(true));
    listEl.addEventListener('click', async (e) => {
        if (e.target.closest('[data-retry]')) return load(false);
        const btn = e.target.closest('[data-template-item]');
        if (!btn) return;
        pickHousehold(btn.dataset.id);
    });

    async function pickHousehold(templateId) {
        const el = document.createElement('dialog');
        el.innerHTML = `
          <div class="dialog-body">
            <h2>Chọn hộ để soạn sớ</h2>
            <div class="search"><input id="pk-q" type="search" placeholder="Tìm hộ" aria-label="Tìm hộ" /></div>
            <div id="pk-list" style="max-height:50vh;overflow:auto">${skeleton(3)}</div>
            <div id="pk-new"></div>
          </div>
          <div class="dialog-actions"><button class="btn btn-ghost" id="pk-cancel">Đóng</button></div>`;
        document.body.appendChild(el);
        el.showModal();
        el.addEventListener('close', () => el.remove());
        el.querySelector('#pk-cancel').addEventListener('click', () => el.close());

        let q = '';
        const list = el.querySelector('#pk-list');
        const draw = async () => {
            list.innerHTML = skeleton(3);
            try {
                const out = await API.households.list({ limit: 20, q });
                const items = out.items || [];
                list.innerHTML = items.length
                    ? items
                          .map(
                              (h) => `<button class="item" data-pick="${esc(h.id)}">
                                <div class="item-main"><span class="item-title">${esc(h.name)}</span>
                                <span class="item-sub">${esc(h.address || '—')} · ${h.personCount} tín chủ</span></div>
                                <span class="item-go">›</span></button>`,
                          )
                          .join('')
                    : `<div class="empty"><p class="small">Không có hộ khớp. Tạo hộ mới ở màn hình Hộ gia đình.</p></div>`;
                list.querySelectorAll('[data-pick]').forEach((b) =>
                    b.addEventListener('click', () => {
                        el.close();
                        go(`#/so/${b.dataset.pick}/${templateId}`);
                    }),
                );
            } catch (err) {
                list.innerHTML = errorBox(err, retryBtn);
                list.querySelector('[data-retry]')?.addEventListener('click', draw);
            }
        };
        el.querySelector('#pk-q').addEventListener(
            'input',
            debounce((e) => {
                q = e.target.value.trim();
                draw();
            }, 250),
        );
        el.querySelector('#pk-new').innerHTML = `<a class="btn btn-ghost btn-sm btn-block" href="#/households">Đi tới danh sách hộ</a>`;
        draw();
    }

    await load(false);
    return null;
}
