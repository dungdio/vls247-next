/**
 * Print agent (Windows): nhận job in từ API, tải PDF, đẩy sang máy in LAN.
 *
 * Thiết kế: polling + claim nguyên tử (`status: queued -> claimed`), không WebSocket —
 * ít trạng thái hơn, agent chết vẫn không mất job (job nằm ở Mongo, có `claimedAt` để
 * phát hiện job treo khi cần).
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

const agentHeaders = (token, tenant) => ({ 'x-agent-token': token, 'x-agent-tenant': tenant });

/** Đẩy file sang máy in qua driver Windows (PrintTo). Không dùng printer.dll (chưa dịch ngược). */
export async function printTo(file, printer) {
    if (!printer) throw new Error('chưa cấu hình --printer (tên máy in Windows)');
    await execFileAsync('powershell.exe', [
        '-NoProfile', '-NonInteractive', '-Command',
        `Start-Process -FilePath "${file}" -Verb PrintTo -ArgumentList '"${printer}"' -Wait`,
    ], { timeout: 120000 });
}

/**
 * Xử lý tối đa 1 job. Trả về job đã xử lý, hoặc null nếu hàng đợi rỗng.
 * @returns {Promise<{id:string,paper:string,printer:string,bytes:number,dryRun:boolean,file:string}|null>}
 */
export async function processOne({ api, token, tenant, out, dryRun, printer }, fetchImpl = fetch) {
    const claimRes = await fetchImpl(`${api}/v1/print/agent/claim`, { method: 'POST', headers: agentHeaders(token, tenant) });
    if (claimRes.status === 204) return null;
    if (!claimRes.ok) throw new Error(`claim thất bại: HTTP ${claimRes.status} ${await claimRes.text()}`);
    const job = await claimRes.json();

    try {
        const pdfRes = await fetchImpl(`${api}/v1/print/jobs/${job.id}/pdf`, { headers: agentHeaders(token, tenant) });
        if (!pdfRes.ok) throw new Error(`tải PDF thất bại: HTTP ${pdfRes.status}`);
        const pdf = Buffer.from(await pdfRes.arrayBuffer());

        const name = `job-${job.id}`;
        const file = path.join(out, `${name}.pdf`);
        await fs.writeFile(file, pdf);

        if (dryRun) {
            // dry-run = job giả lập: chứng minh đã lấy đúng PDF + đúng khổ, không đụng máy in.
            await fs.writeFile(path.join(out, `${name}.json`), JSON.stringify({
                jobId: job.id,
                templateId: job.templateId,
                householdId: job.householdId,
                paper: job.paper,
                printer: printer || job.printer || null,
                bytes: pdf.length,
                magic: pdf.subarray(0, 4).toString('latin1'),
                dryRun: true,
                at: new Date().toISOString(),
            }, null, 2), 'utf8');
        } else {
            await printTo(file, printer || job.printer);
        }

        const pages = job.pages || null;
        await fetchImpl(`${api}/v1/print/jobs/${job.id}/result`, {
            method: 'POST',
            headers: { ...agentHeaders(token, tenant), 'content-type': 'application/json' },
            body: JSON.stringify(dryRun ? { ok: true, pages, dryRun: true } : { ok: true, pages }),
        });
        return { id: job.id, paper: job.paper, printer: printer || job.printer || null, bytes: pdf.length, dryRun, file };
    } catch (err) {
        await fetchImpl(`${api}/v1/print/jobs/${job.id}/result`, {
            method: 'POST',
            headers: { ...agentHeaders(token, tenant), 'content-type': 'application/json' },
            body: JSON.stringify({ ok: false, error: String(err.message || err) }),
        }).catch(() => {});
        throw err;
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
        const done = await processOne(opts);
        if (done) console.log(`job ${done.id}: ${done.dryRun ? 'simulated (dry-run, KHÔNG in giấy)' : 'printed'} ${done.bytes} byte -> ${done.file}`);
        else if (opts.once) {
            console.log('hàng đợi rỗng');
            return 0;
        }
        if (opts.once) return 0;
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
