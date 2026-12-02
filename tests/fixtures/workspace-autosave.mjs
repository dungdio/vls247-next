export function installFixture() {
    const originalFetch = window.fetch.bind(window);
    const households = new Map();
    const batches = new Map();
    const templates = [
        { id: '504', name: 'Phúc Thọ · Quốc ngữ', kind: 'tradition', lang: 'qn' },
        { id: '15', name: 'Phúc Thọ · Song ngữ', kind: 'tradition', lang: 'songngu' },
    ];
    const dict = {
        GioiTinh: [{ id: 'nam', qn: 'Nam' }, { id: 'nu', qn: 'Nữ' }],
        XungHo: [{ id: 'con', qn: 'Con' }, { id: 'chau', qn: 'Cháu' }],
        NoiCung: [{ id: 'nha', qn: 'Tại nhà' }, { id: 'chua', qn: 'Tại chùa' }],
        NgachSo: [{ id: 'cau-an', qn: 'Cầu an' }, { id: 'ta-le', qn: 'Tạ lễ' }],
    };
    const fixture = { failHousehold: false, conflictCeremony: false, failBatch: true };
    const cell = { id: '1', qn: 'Phúc Thọ', nom: '福壽' };
    const reply = (value, status = 200) => Response.json(value, { status });
    const fail = (status, code, message) => reply({ error: { code, message } }, status);
    const escape = (value) => String(value ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    let sequence = 0;
    const nextId = () => (++sequence).toString(16).padStart(24, '0');
    const makePerson = (nameRaw) => ({ id: nextId(), nameRaw, rev: 0, printable: true, dob: { year: '1970' } });
    const makeHousehold = (id, name, people = []) => {
        const record = { info: { id, name }, people, ceremony: { rev: 0 }, overrides: {} };
        households.set(id, record);
        return record;
    };
    makeHousehold('a', 'Hộ A', [makePerson('Nguyễn Minh An')]);
    makeHousehold('b', 'Hộ B', [makePerson('Trần Thanh Bình')]);
    makeHousehold('c', 'Hộ C', [makePerson('Lê Thị Chi')]);
    const batchDetail = (b) => ({
        ...b,
        counts: b.items.reduce((counts, item) => ({ ...counts, [item.status]: (counts[item.status] || 0) + 1 }), {}),
    });
    const runBatch = (b) => {
        const run = ++b.run;
        setTimeout(() => {
            if (b.status !== 'running' || run !== b.run) return;
            b.items.filter((item) => item.status === 'pending').forEach((item) => { item.status = 'rendered'; });
            if (fixture.failBatch) {
                fixture.failBatch = false;
                b.items[0].status = 'failed';
            }
            b.status = b.items.some((item) => item.status === 'failed') ? 'done_with_errors' : 'done';
        }, 1500);
    };
    const pdf = () => originalFetch(new URL('so-mau.pdf', location.href));
    window.fetch = async (input, init) => {
        const url = new URL(input, location.href);
        if (!url.pathname.startsWith('/v1/')) return originalFetch(input, init);
        const method = init?.method || 'GET';
        const body = init?.body ? JSON.parse(init.body) : {};
        const [, , group, id, section, target] = url.pathname.split('/');
        if (group === 'templates') return reply({ items: templates });
        if (group === 'dict') return reply({ items: dict[id] || [] });

        if (group === 'households' && (!id || id === 'ids')) {
            if (method === 'POST') return reply(makeHousehold(nextId(), body.name).info, 201);
            const q = (url.searchParams.get('q') || '').toLocaleLowerCase('vi');
            const items = [...households.values()]
                .filter((h) => h.info.name.toLocaleLowerCase('vi').includes(q) && (!url.searchParams.get('hasPersons') || h.people.length))
                .map((h) => ({ ...h.info, personCount: h.people.length }));
            if (url.searchParams.get('sort') === 'name') {
                const direction = url.searchParams.get('dir') === 'desc' ? -1 : 1;
                items.sort((a, b) => direction * a.name.localeCompare(b.name, 'vi'));
            }
            return reply(url.searchParams.has('idsOnly') ? { ids: items.map((h) => h.id), total: items.length } : { items, total: items.length });
        }
        if (group === 'households') {
            const h = households.get(id);
            if (!h) return fail(404, 'NOT_FOUND', 'Không tìm thấy hộ');
            if (section === 'addresses') return reply({ items: [] });
            if (section === 'persons') {
                if (method === 'POST') {
                    const person = makePerson(body.fullName);
                    h.people.push(person);
                    return reply(person, 201);
                }
                return reply({ items: h.people });
            }
            if (section === 'ceremony') {
                if (method === 'PUT') {
                    if (fixture.conflictCeremony) {
                        fixture.conflictCeremony = false;
                        h.ceremony.rev++;
                    }
                    if (body.rev !== h.ceremony.rev) return fail(409, 'CONFLICT', 'Ngày cúng đã thay đổi');
                    h.ceremony = { ...h.ceremony, ...body, rev: body.rev + 1 };
                }
                return reply(h.ceremony);
            }
            if (section === 'templates') return reply({ worships: [{ editable: true, total: 1, cells: [cell] }] });
            if (section === 'overrides') {
                if (method === 'DELETE') delete h.overrides[target];
                if (method === 'PUT') h.overrides[target] = { cells: body.cells, rev: body.rev + 1 };
                return reply(h.overrides[target] || { cells: {}, rev: 0 });
            }
            if (method === 'DELETE') households.delete(id);
            if (method === 'PATCH') {
                if (fixture.failHousehold) {
                    fixture.failHousehold = false;
                    return fail(503, 'UNAVAILABLE', 'Lỗi lưu giả lập');
                }
                await delay(100);
                Object.assign(h.info, body);
            }
            return reply(h.info);
        }
        if (group === 'persons') {
            for (const h of households.values()) {
                const person = h.people.find((p) => p.id === id);
                if (!person) continue;
                if (method === 'DELETE') h.people = h.people.filter((p) => p !== person);
                if (method === 'PATCH') {
                    if (body.rev !== person.rev) return fail(409, 'CONFLICT', 'Tín chủ đã đổi');
                    Object.assign(person, body, { rev: body.rev + 1 });
                    if (body.fullName !== undefined) person.nameRaw = body.fullName;
                }
                return reply(person);
            }
            return fail(404, 'NOT_FOUND', 'Không tìm thấy tín chủ');
        }
        if (group === 'render' && id === 'pdf') return pdf();
        if (group === 'render' && id === 'preview') {
            const h = households.get(body.householdId);
            const after = h.overrides[body.templateId]?.cells?.[cell.id]?.content?.update?.after || {};
            const names = h.people.filter((p) => p.printable).map((p) =>
                [dict.XungHo.find((entry) => entry.id === p.xungHoId)?.qn, p.nameRaw, p.tuoiChuoc].filter(Boolean).join(' '),
            );
            const context = [h.ceremony.ngayCung, h.ceremony.gioCung, ...[...dict.NoiCung, ...dict.NgachSo]
                .filter((entry) => entry.id === h.ceremony.noiCungId || h.ceremony.ngachSoIds?.includes(entry.id)).map((entry) => entry.qn)];
            const html = `<article id="vlscontent" style="box-sizing:border-box;width:1000px;height:640px;padding:64px;background:#fff3ce;color:#78251d;border:12px double #a15a38;text-align:center">
                <p>Minh hoạ giao diện</p>
                <h1 style="font-size:64px">${escape(after.nom ?? cell.nom)}</h1>
                <h2>${escape(after.qn ?? cell.qn)}</h2>
                <p>${escape(h.info.name)}</p><p>${escape(names.join(' · '))}</p><p>${escape(context.filter(Boolean).join(' · '))}</p>
            </article>`;
            return reply({ html, htmlLength: html.length });
        }
        if (group === 'print' && id === 'batches') {
            if (!section && method === 'GET') return reply({ items: [...batches.values()].map(batchDetail) });
            if (!section && method === 'POST') {
                const items = body.householdIds.map((id, idx) => ({ idx, label: households.get(id)?.info.name, status: 'pending' }));
                const batch = { id: nextId(), status: 'running', ...body, items, total: items.length, createdAt: new Date().toISOString(), run: 0 };
                batches.set(batch.id, batch);
                runBatch(batch);
                return reply({ id: batch.id, total: batch.total }, 201);
            }
            const batch = batches.get(section);
            if (!batch) return fail(404, 'NOT_FOUND', 'Không tìm thấy lượt xuất');
            if (method === 'DELETE') {
                batches.delete(section);
                return reply({ ok: true });
            }
            if (target === 'items') return pdf();
            if (target === 'pause') batch.status = 'paused';
            if (target === 'resume' || target === 'retry') {
                batch.status = 'running';
                batch.items.filter((item) => item.status === 'failed').forEach((item) => { item.status = 'pending'; });
                runBatch(batch);
            }
            if (target === 'cancel') {
                batch.status = 'cancelled';
                batch.items.filter((item) => item.status === 'pending').forEach((item) => { item.status = 'cancelled'; });
            }
            return reply(target === 'retry' ? { retried: 1, batch: batchDetail(batch) } : batchDetail(batch));
        }
        return fail(404, 'NOT_FOUND', 'Tính năng ngoài phạm vi bản thử');
    };
    return fixture;
}
