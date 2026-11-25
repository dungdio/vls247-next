// Kiểm thử Remote UAT qua URL công khai (HTTPS tunnel) — chỉ đọc/ghi dữ liệu tenant UAT.
// node scripts/dev/uat-remote.mjs https://xxx.trycloudflare.com [accountsFile]
import { readFileSync } from 'node:fs';

const base = (process.argv[2] || 'http://127.0.0.1:3110').replace(/\/$/, '');
const accountsFile = process.argv[3] || 'C:\\Users\\THHTP\\vls247-uat\\accounts.txt';

const accounts = readFileSync(accountsFile, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('|') && !l.startsWith('#'))
    .map((l) => {
        const [email, password] = l.split('|').map((s) => s.trim());
        return { email, password };
    });

const results = [];
const check = (name, ok, detail) => {
    results.push({ name, ok, detail });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
};

async function req(path, { token, method = 'GET', body } = {}) {
    const res = await fetch(base + path, {
        method,
        headers: {
            ...(body ? { 'content-type': 'application/json' } : {}),
            ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    return { res, status: res.status };
}

const json = async (r) => { try { return await r.json(); } catch { return null; } };

// 1. hạ tầng
{
    const { res, status } = await req('/health');
    const body = await json(res);
    check('GET /health', status === 200 && body?.ok === true, `status=${status} db=${body?.db}`);
}
{
    const { status, res } = await req('/');
    const html = await res.text();
    check('GET / (app shell)', status === 200 && /VLS|vlso247/i.test(html), `status=${status} bytes=${html.length}`);
}
{
    const { status } = await req('/w/index.html');
    check('GET /w/index.html', status === 200);
}

// 2. allowlist: email ngoài danh sách phải bị chặn
{
    const { status, res } = await req('/v1/auth/login', {
        method: 'POST',
        body: { email: 'stranger@example.com', password: 'Zz!Nope12345' },
    });
    const body = await json(res);
    check('login email ngoài allowlist bị chặn', status === 403, `status=${status} code=${body?.error?.code}`);
}

// 3. đăng nhập song song 3 tài khoản
const sessions = await Promise.all(
    accounts.map(async (a) => {
        const { res, status } = await req('/v1/auth/login', { method: 'POST', body: a });
        const body = await json(res);
        return { email: a.email, password: a.password, status, token: body?.token, user: body?.user };
    }),
);
for (const s of sessions) {
    check(`login ${s.email}`, s.status === 200 && !!s.token, `status=${s.status} tenant=${s.user?.tenantId}`);
}
const ok = sessions.filter((s) => s.token);
if (ok.length < 1) {
    console.log(JSON.stringify({ base, results }, null, 2));
    process.exit(1);
}

// 4. dữ liệu riêng: mỗi tài khoản tạo 1 hộ, không thấy hộ của nhau
const stamp = new Date().toISOString().slice(11, 19);
const created = [];
for (const s of ok) {
    const name = `UAT Remote ${s.email.split('@')[0]} ${stamp}`;
    const { res, status } = await req('/v1/households', { token: s.token, method: 'POST', body: { name } });
    const body = await json(res);
    check(`tạo hộ ${s.email}`, status === 201, `status=${status} name="${name}"`);
    if (status === 201) created.push({ session: s, householdId: body._id ?? body.id, name });
}
// Tenant isolation kiểm bằng dữ liệu của chính lần chạy này: hộ mình vừa tạo phải thấy,
// hộ do tester khác vừa tạo không được thấy. Không dựa vào tiền tố tên, vì tenant UAT có
// thể đã có hộ do người dùng tạo thật (đã gặp: "Fhhccc" của duongtandung288).
const namesByEmail = new Map();
for (const c of created) {
    const { res } = await req('/v1/households?limit=100', { token: c.session.token });
    const body = await json(res);
    const names = (body?.items || []).map((i) => i.name);
    namesByEmail.set(c.session.email, names);
}
for (const c of created) {
    const mine = namesByEmail.get(c.session.email) || [];
    const others = created.filter((o) => o.session.email !== c.session.email).map((o) => o.name);
    const seesOwn = mine.includes(c.name);
    const leaked = others.filter((n) => mine.includes(n));
    check(
        `tenant isolation ${c.session.email}`,
        seesOwn && leaked.length === 0,
        `thấy ${mine.length} hộ, thấy hộ mình=${seesOwn}, thấy hộ tester khác=${leaked.length}`,
    );
}

// 5. tín chủ + preview + PDF trên tài khoản đầu tiên
const first = created[0];
if (first) {
    const t = first.session.token;
    const person = {
        properName: { lastname: 'Nguyễn', middlename: 'Văn', firstname: 'Nghiệm' },
        nameRaw: 'Nguyễn Văn Nghiệm',
        gender: 'male',
        dob: { day: 12, month: 3, year: 1960 },
        vaiTro: 'chuHo',
    };
    const pr = await req(`/v1/households/${first.householdId}/persons`, { token: t, method: 'POST', body: person });
    const prBody = await json(pr.res);
    check('tạo tín chủ', pr.status === 201, `status=${pr.status} ${prBody?.error?.message || ''}`);

    const tl = await req('/v1/templates?limit=5', { token: t });
    const tlBody = await json(tl.res);
    const tpl = (tlBody?.items || [])[0];
    check('đọc thư viện mẫu sớ', !!tpl, `${tlBody?.items?.length || 0} mẫu, chọn id=${tpl?.id}`);

    if (tpl) {
        const t0 = Date.now();
        const pv = await req('/v1/render/preview', {
            token: t,
            method: 'POST',
            body: { templateId: Number(tpl.id), householdId: first.householdId, lang: 'songngu' },
        });
        const pvBody = await json(pv.res);
        check('render preview', pv.status === 200, `status=${pv.status} ${Date.now() - t0}ms htmlLength=${(pvBody?.html || '').length}`);

        const pdfRes = await fetch(`${base}/v1/render/pdf`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${t}` },
            body: JSON.stringify({ householdId: first.householdId, templateId: Number(tpl.id), lang: 'songngu' }),
        });
        const buf = Buffer.from(await pdfRes.arrayBuffer());
        check('xuất PDF', pdfRes.status === 200 && buf.subarray(0, 5).toString() === '%PDF-' && buf.length > 1000,
            `status=${pdfRes.status} bytes=${buf.length} content-type=${pdfRes.headers.get('content-type')} paper=${pdfRes.headers.get('x-vls-paper')}`);
    }
}

// 6. route bảo vệ: không token phải 401
{
    const { status } = await req('/v1/households');
    check('không token bị 401', status === 401, `status=${status}`);
}

// 7. print agent không được lộ: claim không có token agent phải 400/401
{
    const { status } = await req('/v1/print/agent/claim', { method: 'POST', body: {} });
    check('print agent claim bị chặn khi không có token', status === 400 || status === 401, `status=${status}`);
}

const fail = results.filter((r) => !r.ok);
console.log(`\n${results.length - fail.length}/${results.length} PASS · base=${base}`);
if (fail.length) console.log('FAILED: ' + fail.map((f) => f.name).join('; '));
process.exit(fail.length ? 1 : 0);
