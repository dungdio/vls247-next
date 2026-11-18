/**
 * Chuyển đổi từ HTML sang PDF (sử dụng tính năng headless của Chrome 59+)
 */
import uuid from 'uuid/v4';
import RenderPDF from 'chrome-headless-render-pdf';
import puppeteer from 'puppeteer';
import common from './common';
import Logger from './Logger';

const fs = require('fs');
const os = require('os');
const path = require('path');
const mkdirp = require('mkdirp');

const COMMON_SCREEN_RESOLUTION = [1366, 768];

// các đường dẫn có thể có Chrome.exe
const GG_CHROME_BIN_LIST = [
    path.join(os.homedir(), 'AppData\\Local\\Chromium\\Application\\chrome.exe'),
    // 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    // 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    // path.join(os.homedir(), 'AppData\\Local\\Google\\Chrome\\Application\\chrome.exe')
];

// cache đường dẫn đến chrome.exe tìm được trên hệ thống
let chromeBin;

const detectChromePath = () => {
    if (chromeBin === undefined) {
        if (process.platform === 'win32') {
            for (let i = 0; i < GG_CHROME_BIN_LIST.length; i++) {
                const chromeBinCandidate = GG_CHROME_BIN_LIST[i];
                if (fs.existsSync(chromeBinCandidate) && fs.statSync(chromeBinCandidate).isFile()) {
                    chromeBin = chromeBinCandidate;
                    break;
                }
            }
        }
    }
    // macOs or *nix thì để cho thư viện chrome-headless-render-pdf tự xác định
    return chromeBin;
};

class Html2Pdf {
    /**
     * HTML 2 PDF
     * 
     * @param {string} pdfOutdir đường dẫn tuyệt đối đến thư mục sẽ chứa các file PDF được sinh ra
     * @param {string} chromeExecutablePath đường dẫn tuyệt đối đến chrome.exe
     */
    constructor(chromeExecutablePath = undefined, pdfOutdir = undefined) {
        if (chromeExecutablePath &&
            (!fs.existsSync(chromeExecutablePath) || !fs.statSync(chromeExecutablePath).isFile())) {
            throw new Error(`${chromeExecutablePath} không phải là file hoặc không tồn tại`);
        }
        this._chromeBinary = chromeExecutablePath || detectChromePath();
        this._pdfOutdir = pdfOutdir;
        if (pdfOutdir === undefined) {
            this._pdfOutdir = path.join(os.tmpdir(), 'VLS', 'pdfout'); // thư mục tạm chứa các kết quả PDF
        }
        if (!fs.existsSync(this._pdfOutdir)) {
            mkdirp.sync(this._pdfOutdir);
        }
        this._htmlOutdir = path.join(os.tmpdir(), 'VLS', 'htmlout'); // thư mục tạm chứa các file HTML
        if (!fs.existsSync(this._htmlOutdir)) {
            mkdirp.sync(this._htmlOutdir);
        }
    }

    /**
     * Chuyển đổi HTML sang PDF, hàm trả về `Promise`, thành công resolve(pdfFilepath), ngược lại
     * resolve(err)
     * 
     * @param {string} html nội dung HTML cần chuyển sang PDF
     * @param {string} personName tên chủ hộ
     * @param {string} tenSo tên lòng sớ
     * @param {number} width chiều rộng lòng sớ tính theo milimet
     * @param {number} height chiều cao lòng sớ tính theo milimet
     * @param {array} pageRanges số trang cần in, trang được đánh số từ 1, nếu `null` 
     *                          hoặc `[]` thì in tất cả, ví dụ [1, 4] thì in các trang từ 1 đến 4
     */
    convert(html, personName, tenSo, width, height, pageRanges = [1]) {
        return new Promise((resolve, reject) => {
            const htmlTempfile = path.join(this._htmlOutdir, `${uuid()}.html`);
            fs.writeFile(htmlTempfile, html, err => {
                if (err) {
                    Logger.error(`Lỗi trong quá trình ghi lòng sớ ra file tạm ${htmlTempfile}`);
                    reject(err);
                    return;
                }
                const htmlFileUri = `file:///${htmlTempfile.replace(/\\/g, '/')}`;
                const currentDatetime = common.dateTimeReadable(new Date(), 'DD_MM_YYYY_HH_mm_ss');
                const pdfFilepath = path.join(
                    this._pdfOutdir,
                    `${personName.replace(/\s+/g, '')}.${tenSo.replace(/\s+/g, '')}.${currentDatetime}.${width.toFixed(1)}x${height.toFixed(1)}.pdf`
                );
                let pages2Print; // in tất cả các page
                if (pageRanges) {
                    if (pageRanges.length === 1) {
                        pages2Print = `${pageRanges[0]}`;
                    } else if (pageRanges.length === 2) {
                        pages2Print = `${pageRanges[0]}-${pageRanges[1]}`;
                    }
                }
                RenderPDF.generateSinglePdf(htmlFileUri, pdfFilepath, {
                    chromeBinary: this._chromeBinary || null,
                    noMargins: true,
                    landscape: false,
                    includeBackground: false,
                    pageRanges: pages2Print, // chỉ convert thành PDF 1 page
                    windowSize: COMMON_SCREEN_RESOLUTION, // đơn vị đo theo pixel
                    paperWidth: common.mm2inches(width), // đo theo inches
                    paperHeight: common.mm2inches(height), // đo theo inches
                    printErrors: true,
                    printLogs: false,
                }).then(
                    () => resolve(pdfFilepath),
                    (err) => reject(err)
                );
            });
        });
    }
}

/* ----------------------------------------------------------------*
 * Cài đặt chức năng chuyển đổi HTML sang PDF nhưng dùng puppeteer *
 * ----------------------------------------------------------------*/

const singleton = Symbol('singletonHtml2Pdf');
const singletonEnforcer = Symbol('singletonEnforcerHtml2Pdf');
class AnotherHtml2Pdf {
    constructor(enforcer) {
        if (enforcer !== singletonEnforcer) {
            throw new Error('Không gọi constructor trực tiếp, hãy dùng "const instance = AnotherHtml2Pdf.instance;"');
        }
        // this._chromeBinary = detectChromePath(); // không tìm thấy chrome.exe nhận giá trị undefined
        this._pdfOutdir = path.join(os.tmpdir(), 'VLS', 'pdfout'); // thư mục tạm chứa các kết quả PDF
        if (!fs.existsSync(this._pdfOutdir)) {
            mkdirp.sync(this._pdfOutdir);
        }
        this._browserWSEndpoint = null; // browser websocket endpoint
    }

    /**
     * Hàm này phải được gọi đầu tiên để khởi tạo browser websocket
     */
    async initBrowserWSEndpoint() {
        // Logger.debug(this._chromeBinary ?
        //     `Tìm thấy chrome.exe tại ${this._chromeBinary}` :
        //     'Không tìm thấy chrome.exe trong các đường dẫn mặc định');
        const browser = await puppeteer.launch({
            headless: true,
            // executablePath: this._chromeBinary,
        });
        this._browserWSEndpoint = await browser.wsEndpoint();
    }

    static get instance() {
        if (!this[singleton]) {
            this[singleton] = new AnotherHtml2Pdf(singletonEnforcer);
        }

        return this[singleton];
    }

    validate() {
        if (!this._browserWSEndpoint) throw new Error('Browser websocket chưa được khởi tạo, hãy gọi hàm initBrowserWSEndpoint() để khởi tạo');
    }

    genPdfFilepath(personName, tenSo, width, height) {
        const currentDatetime = common.dateTimeReadable(new Date(), 'DD-MM-YYYY-HH-mm');
        const pdfFilepath = path.join(
            this._pdfOutdir,
            `${personName.replace(/\s+/g, '')}.${tenSo.replace(/\s+/g, '')}.${currentDatetime}.${width}x${height}.pdf`
        );
        return pdfFilepath;
    }

    genPages2Print(pageRanges) { // eslint-disable-line
        let pages2Print; // in tất cả các page
        if (pageRanges) {
            if (pageRanges.length === 1) {
                pages2Print = `${pageRanges[0]}`;
            } else if (pageRanges.length === 2) {
                pages2Print = `${pageRanges[0]}-${pageRanges[1]}`;
            }
        }
        return pages2Print || '';
    }

    /**
     * Chuyển đổi HTML sang PDF, hàm trả về `Promise`, thành công resolve(pdfFilepath), ngược lại
     * resolve(err)
     * 
     * @param {string} html nội dung HTML cần chuyển sang PDF
     * @param {string} personName tên chủ hộ
     * @param {string} tenSo tên lòng sớ
     * @param {number} width chiều rộng lòng sớ tính theo milimet
     * @param {number} height chiều cao lòng sớ tính theo milimet
     * @param {array} pageRanges số trang cần in, trang được đánh số từ 1, nếu `null` 
     *                          hoặc `[]` thì in tất cả, ví dụ [1, 4] thì in các trang từ 1 đến 4
     */
    async convert(html, personName, tenSo, width, height, pageRanges = [1]) {
        this.validate();
        const startTs = process.hrtime();
        const browser = await puppeteer.connect({
            browserWSEndpoint: this._browserWSEndpoint,
        });
        const page = await browser.newPage();
        await page.setViewport({
            width: COMMON_SCREEN_RESOLUTION[0],
            height: COMMON_SCREEN_RESOLUTION[1],
            isLandscape: true,
        });
        // Logger.debug('nội dung html', html);
        await page.setContent(html);
        const pdfFilepath = this.genPdfFilepath(personName, tenSo, width, height);
        await page.pdf({
            path: pdfFilepath,
            displayHeaderFooter: false,
            landscape: false,
            width: `${width}mm`,
            height: `${height}mm`,
            pageRanges: this.genPages2Print(pageRanges),
        });
        await page.close();
        const diff = process.hrtime(startTs); // trả về độ lệch [seconds, nanosecond] so với startTs
        Logger.debug(`Quá trình chuyển đổi HTML-PDF mất ${((diff[0] * 1e9) + diff[1]) / 1e6}ms`);
        return pdfFilepath;
    }
}

export default AnotherHtml2Pdf;
