// Probe: render preview của hộ có chính tiến / gia tiên phải trả lỗi có kiểm soát
// hoặc 200, KHÔNG được làm chết tiến trình API (đây là ca đã crash 25/11 23:34).
// Chạy: node scripts/dev/probe-rite-render.mjs [baseUrl]
const BASE = process.argv[2] || 'http://127.0.0.1:3110';
const EMAIL = 'uat@vlso247.test';
const PASS = 'UatTest2026!';

const out = {};
let token = null;

async function api(method, path, body) {
    const res = await fetch(BASE + path, {
        method,
        headers: {
            ...(token ? { authorization: `Bearer ${token}` } : {}),
            ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* html/text */ }
    return { status: res.status, json, text };
}

async function health() {
    try {
        const r = await fetch(BASE + '/health');
        return r.status === 200 ? (await r.json()).ok === true : false;
    } catch {
        return false;
    }
}

const login = await api('POST', '/v1/auth/login', { email: EMAIL, password: PASS });
token = login.json?.token || login.json?.accessToken;
if (!token) {
    console.log(JSON.stringify({ error: 'login failed', login }, null, 2));
    process.exit(1);
}

const gioiTinh = (await api('GET', '/v1/dict/GioiTinh')).json?.items || [];
const xungHo = (await api('GET', '/v1/dict/XungHo')).json?.items || [];
const male = gioiTinh.find((d) => /nam/i.test(d.name || '')) || gioiTinh[0];
const xh = xungHo.find((d) => /ông|ong/i.test(d.name || '')) || xungHo[0];

const hh = await api('POST', '/v1/households', { name: 'Hộ Probe Rite', address: 'Xã Probe' });
out.household = hh.status;
const hhId = hh.json?.id;

const pn = await api('POST', `/v1/households/${hhId}/persons`, {
    properName: { surname: 'Trần', midname: 'Văn', lastname: 'Probe' },
    dob: { d: 1, m: 1, y: 1968 },
    gioiTinhId: male?.id,
    printable: true,
    isHead: true,
});
out.person = pn.status;

out.before = await api('POST', '/v1/render/preview', { templateId: 1, householdId: hhId, lang: 'songngu' })
    .then((r) => ({ status: r.status, htmlLength: r.json?.htmlLength || 0, code: r.json?.error?.code }));

// chính tiến CÓ xưng hô + năm sinh/mất: ca bình thường, phải render được
const ct = await api('POST', `/v1/households/${hhId}/chinh-tien`, {
    properName: { surname: 'Trần', midname: 'Văn', lastname: 'Mất' },
    xungHoId: xh?.id,
    yearOfBirth: 1940,
    yearOfDeath: 2010,
    monthOfDeath: 8,
    dayOfDeath: 20,
    hourOfDeath: 'mão',
});
out.chinhTienWithXungHo = { status: ct.status, code: ct.json?.error?.code, id: ct.json?.id };

out.withXungHo = await api('POST', '/v1/render/preview', { templateId: 1, householdId: hhId, lang: 'songngu' })
    .then((r) => ({ status: r.status, htmlLength: r.json?.htmlLength || 0, code: r.json?.error?.code }));

// chính tiến THIẾU xưng hô: engine bỏ qua bản ghi đó (log "bỏ qua chính tiến"),
// nhưng API phải còn sống — đây chính là ca đã giết tiến trình trước khi sửa TDZ.
const ct2 = await api('POST', `/v1/households/${hhId}/chinh-tien`, {
    properName: { surname: 'Trần', midname: 'Văn', lastname: 'KhôngXưngHô' },
    yearOfBirth: 1945,
    yearOfDeath: 2015,
    monthOfDeath: 3,
    dayOfDeath: 2,
});
out.chinhTienNoXungHo = { status: ct2.status, code: ct2.json?.error?.code };

out.noXungHo = await api('POST', '/v1/render/preview', { templateId: 1, householdId: hhId, lang: 'songngu' })
    .then((r) => ({ status: r.status, htmlLength: r.json?.htmlLength || 0, code: r.json?.error?.code }));

// gia tiên (dateOfDeath DD-MM-YYYY)
const gt = await api('POST', `/v1/households/${hhId}/gia-tien`, {
    properName: { surname: 'Trần', midname: 'Thị', lastname: 'GiaTiên' },
    xungHoId: xh?.id,
    dateOfDeath: '20-08-2012',
});
out.giaTien = { status: gt.status, code: gt.json?.error?.code };
out.withGiaTien = await api('POST', '/v1/render/preview', { templateId: 1, householdId: hhId, lang: 'songngu' })
    .then((r) => ({ status: r.status, htmlLength: r.json?.htmlLength || 0, code: r.json?.error?.code }));

out.serverAlive = await health();
out.cleanup = (await api('DELETE', `/v1/households/${hhId}`)).status;

console.log(JSON.stringify(out, null, 2));
process.exit(out.serverAlive ? 0 : 2);
