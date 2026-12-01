/**
 * Print agent (Windows): nhận job in từ API, tải PDF, đẩy sang máy in LAN.
 *
 * Claim theo lease, xin quyền gửi máy in trước khi gọi PrintTo. Trạng thái sau PrintTo
 * cần người vận hành đối soát vì Windows chưa xác nhận giấy đã ra.
 *
 * Chế độ:
 *   --dry-run   không in thật: ghi PDF + file job JSON vào --out (dùng để nghiệm thu)
 *   mặc định    `Start-Process -Verb PrintTo` tới --printer (driver Windows lo phần còn lại)
 *
 * Dùng:
 *   node packages/print-agent/src/agent.mjs --api http://127.0.0.1:3100 --token <VLS_AGENT_TOKEN> \
 *        --dry-run --out C:\vls-spool --once
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { hostname } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export function parseArgs(argv) {
    const out = { api: 'http://127.0.0.1:3100', token: '', tenant: process.env.VLS_AGENT_TENANT || '', out: path.join(process.cwd(), 'spool'), dryRun: false, once: false, intervalMs: 2000, printer: '' };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === '--dry-run') out.dryRun = true;
        else if (a === '--once') out.once = true;
        else if (a === '--api') out.api = argv[++i];
        else if (a === '--token') out.token = argv[++i];
        else if (a === '--tenant') out.tenant = argv[++i];
        else if (a === '--out') out.out = argv[++i];
        else if (a === '--interval') out.intervalMs = Number(argv[++i]) || out.intervalMs;
        else if (a === '--printer') out.printer = argv[++i];
        else if (a === '-h' || a === '--help') out.help = true;
    }
    return out;
}

const processId = `${hostname().slice(0, 64)}:${randomUUID()}`;

/** Đẩy file sang máy in qua driver Windows (PrintTo). */
export async function printTo(file, printer) {
    if (!printer || /["\r\n]/.test(printer)) throw new Error('Tên máy in Windows không hợp lệ');
    await execFileAsync('powershell.exe', [
        '-NoProfile', '-NonInteractive', '-Command',
        `$ErrorActionPreference = "Stop"; Start-Process -FilePath $env:VLS_PRINT_FILE -Verb PrintTo -ArgumentList ('"' + $env:VLS_PRINT_DEVICE + '"') -Wait`,
    ], {
        timeout: 120000,
        env: { ...process.env, VLS_PRINT_FILE: file, VLS_PRINT_DEVICE: printer },
    });
}

export async function processOne({ api, token, tenant, out, dryRun, printer }, fetchImpl = fetch) {
    const headers = {
        'x-agent-token': token,
        'x-agent-tenant': tenant,
        'x-agent-id': processId,
        'x-agent-protocol': '2',
        ...(printer ? { 'x-agent-printer': encodeURIComponent(printer) } : {}),
    };
    const claimRes = await fetchImpl(`${api}/v1/print/agent/claim`, {
        method: 'POST', headers, signal: AbortSignal.timeout(15_000),
    });
    if (claimRes.status === 204) return null;
    if (!claimRes.ok) throw new Error(`claim thất bại: HTTP ${claimRes.status} ${await claimRes.text()}`);
    const job = await claimRes.json();
    if (!job.claimToken) throw new Error('API chưa hỗ trợ lease cho print agent');
    const url = `${api}/v1/print/jobs/${job.id}`;
    const claimHeaders = { ...headers, 'x-claim-token': job.claimToken };
    const call = async (operation, { method = 'POST', body, timeout = 15_000 } = {}) => {
        const response = await fetchImpl(`${url}/${operation}`, {
            method,
            headers: body ? { ...claimHeaders, 'content-type': 'application/json' } : claimHeaders,
            body: body ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(timeout),
        });
        if (!response.ok) throw new Error(`${operation} thất bại: HTTP ${response.status}`);
        return response;
    };
    const heartbeat = setInterval(() => call('heartbeat').catch(() => {}), 25_000);
    heartbeat.unref();
    const device = job.printer || printer || '';
    const name = `job-${job.id}`;
    const file = path.join(out, `${name}.pdf`);
    const copies = job.copies || 1;
    let pdf;
    try {
        try {
            const response = await call('pdf', { method: 'GET', timeout: 95_000 });
            pdf = Buffer.from(await response.arrayBuffer());
            await fs.writeFile(file, pdf);
            if (dryRun) {
                await fs.writeFile(path.join(out, `${name}.json`), JSON.stringify({
                    jobId: job.id,
                    templateId: job.templateId,
                    householdId: job.householdId,
                    paper: job.paper,
                    printer: device || null,
                    copies,
                    bytes: pdf.length,
                    magic: pdf.subarray(0, 4).toString('latin1'),
                    dryRun: true,
                    at: new Date().toISOString(),
                }, null, 2), 'utf8');
            } else {
                if (!device || /["\r\n]/.test(device)) throw new Error('Tên máy in Windows không hợp lệ');
                await call('spool');
                for (let i = 0; i < copies; i++) {
                    if (i > 0) await call('heartbeat');
                    await printTo(file, device);
                }
            }
        } catch (err) {
            await call('result', { body: { ok: false, dryRun, error: String(err.message || err).slice(0, 2000) } }).catch(() => {});
            throw err;
        }
        await call('result', { body: { ok: true, dryRun } });
        return { id: job.id, paper: job.paper, printer: device || null, bytes: pdf.length, dryRun, file };
    } finally {
        clearInterval(heartbeat);
    }
}

export async function main(argv = process.argv.slice(2)) {
    const opts = parseArgs(argv);
    if (opts.help) {
        console.log('node packages/print-agent/src/agent.mjs --api <url> --token <agent-token> --tenant <tenantId> [--dry-run --out <dir>] [--once] [--interval ms] [--printer <name>]');
        return 0;
    }
    if (!opts.token) throw new Error('thiếu --token (VLS_AGENT_TOKEN của API)');
    if (!opts.tenant) throw new Error('thiếu --tenant (mã thầy mà máy in này phục vụ, hoặc VLS_AGENT_TENANT)');
    await fs.mkdir(opts.out, { recursive: true });

    for (;;) {
        try {
            const done = await processOne(opts);
            if (done) console.log(`job ${done.id}: ${done.dryRun ? 'simulated' : 'spooled-unknown'} ${done.bytes} byte -> ${done.file}`);
            else if (opts.once) console.log('hàng đợi rỗng');
            if (opts.once) return 0;
        } catch (err) {
            if (opts.once) throw err;
            console.error('PRINT JOB FAILED:', err.message);
        }
        await sleep(opts.intervalMs);
    }
}

const isDirect = process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('print-agent/src/agent.mjs');
if (isDirect) {
    main().then(code => process.exit(code)).catch(err => {
        console.error('PRINT AGENT FAILED:', err && (err.stack || err));
        process.exit(1);
    });
}
