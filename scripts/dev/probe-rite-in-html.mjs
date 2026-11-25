// Probe: chính tiến/gia tiên vừa tạo có thực sự đi vào HTML của mẫu có placeholder tương ứng không.
// Dùng tên không dấu, không bị dịch sang Hán/Nôm ở mặt qn -> grep được trong HTML.
// Chạy: node scripts/dev/probe-rite-in-html.mjs [baseUrl]
const BASE = process.argv[2] || 'http://127.0.0.1:3110';
const EMAIL = 'uat@vlso247.test';
const PASS = 'UatTest2026!';
const MARK = 'Kiemchung';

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
    let json = null; try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, text };
}

token = (await api('POST', '/v1/auth/login', { email: EMAIL, password: PASS })).json?.token;
const gioiTinh = (await api('GET', '/v1/dict/GioiTinh')).json?.items || [];
const xungHo = (await api('GET', '/v1/dict/XungHo')).json?.items || [];
const male = gioiTinh[0];
const xh = xungHo[0];

const hh = await api('POST', '/v1/households', { name: 'Hộ Probe HTML', address: 'Xã Probe' });
const hhId = hh.json?.id;
await api('POST', `/v1/households/${hhId}/persons`, {
    properName: { surname: 'Tran', midname: 'Van', lastname: 'Probe' },
    dob: { d: 1, m: 1, year: 1968 }, gioiTinhId: male?.id, printable: true, isHead: true,
});

const TPLS = [22, 119, 1, 8, 512];
const before = {};
for (const t of TPLS) {
    const r = await api('POST', '/v1/render/preview', { templateId: t, householdId: hhId, lang: 'songngu' });
    before[t] = { status: r.status, len: r.json?.htmlLength || 0, html: r.json?.html || '' };
}

await api('POST', `/v1/households/${hhId}/chinh-tien`, {
    properName: { surname: 'Tran', midname: 'Van', lastname: MARK },
    xungHoId: xh?.id, yearOfBirth: 1940, yearOfDeath: 2010, monthOfDeath: 8, dayOfDeath: 20, hourOfDeath: 'mão',
});
await api('POST', `/v1/households/${hhId}/gia-tien`, {
    properName: { surname: 'Tran', midname: 'Thi', lastname: MARK + 'GT' }, xungHoId: xh?.id, dateOfDeath: '20-08-2012',
});

const after = {};
for (const t of TPLS) {
    const r = await api('POST', '/v1/render/preview', { templateId: t, householdId: hhId, lang: 'songngu' });
    const html = r.json?.html || '';
    after[t] = {
        status: r.status,
        len: r.json?.htmlLength || 0,
        grepChinhTien: (html.match(new RegExp(MARK + '(?!GT)', 'gi')) || []).length,
        grepGiaTien: (html.match(new RegExp(MARK + 'GT', 'gi')) || []).length,
        lenDelta: (r.json?.htmlLength || 0) - (before[t]?.len || 0),
    };
}

await api('DELETE', `/v1/households/${hhId}`);
console.log(JSON.stringify({ beforeLen: Object.fromEntries(TPLS.map((t) => [t, before[t].len])), after }, null, 2));
