/*
 * In sớ từ file PDF
 */
import forOwn from 'lodash/forOwn';
import each from 'lodash/each';
import pickBy from 'lodash/pickBy';
import keys from 'lodash/keys';

import Logger from './Logger';

const singleton = Symbol('singletonPrinters');
const singletonEnforcer = Symbol('singletonEnforcerPrinters');

// const printer = require('printer');
const PubSub = require('pubsub-js');
// const pdfium = require('pdfium');
const fs = require('fs');
const path = require('path');
// const os = require('os');
// const gs = require('ghostscript4js');
// const childProcess = require('child_process');
let edge;
if (process.versions.electron) {
    edge = require('electron-edge-js'); // eslint-disable-line
} else {
    edge = require('edge-js'); // eslint-disable-line
}

// const SUMATRA_PDF = path.resolve(path.join(__dirname, '..', 'bin', 'SumatraPDF.exe'));

if (process.env.NODE_ENV === 'development') {
    PubSub.immediateExceptions = true;
}

// /**
//  * Tạo tên và đường dẫn đến file tạm (gọi là filepath), filepath này sẽ được dùng
//  * để lưu kết quả convert từ file PDF, tên của file tạm sẽ trùng với tên file PDF
//  * được dùng để convert.
//  * 
//  * @param {string} filepath đường dẫn tuyệt đối đến file input
//  * @param {string} extName đuôi mở rộng của file tạm (không có kí tự . phía trước), ví dụ EMF, BMP, PNG
//  * @param {string} printerName tên của máy in
//  */
// const makeTempFile = (filepath, extName = 'PS', printerName) => {
//     const filename = path.basename(filepath);
//     const fname = filename.split('.', 1);
//     const tempDir = path.join(os.tmpdir(), 'VLS');
//     if (!fs.existsSync(tempDir)) {
//         fs.mkdirSync(tempDir);
//     }
//     return path.join(tempDir, `[${printerName.replace(/\s+/g, '_')}]${fname}.${extName.toLowerCase()}`);
// };

// /**
//  * Convert file PDF sang định dạng mới để có thể gửi sang máy in trước khi in
//  * 
//  * @param {string} inPDFfile đường dẫn tuyệt đối đến file PDF
//  * @param {*} outPSfile đường dẫn tuyệt đối đến file PS
//  * @param {number} copies số lượng bản copies sẽ được in ra
//  * @param {*} width chiều ngang của file PS tính theo pixcel
//  * @param {*} height chiều cao ucar file PS tính theo pixel
//  * @param {*} dpi pixels/inch
//  */
// const convertPDFtoPrintableFormat = (inPDFfile, outPSfile, copies = 1, width = undefined, height = undefined, dpi = undefined) => {
//     try {
//         const version = gs.version(); // version của thư viện GhostScript cài trong hệ thống
//         // console.log(version);
//         const { revision } = version;
//         if (revision > gs.MAX_SUPPORTED_REVISION || revision < gs.MIN_SUPPORTED_REVISION) {
//             throw new Error(`Phiên bản GhostScript ${revision} không được hỗ trợ, chỉ hỗ trợ GhostScript phiên bản từ ${gs.MIN_SUPPORTED_REVISION} đến ${gs.MAX_SUPPORTED_REVISION}`);
//         }
//         let cmd = '-dSAFER -dBATCH -dNOPAUSE -dFirstPage=1 -dLastPage=1 -sDEVICE=ps2write -dQUIET';
//         if (copies > 1) {
//             // https://stackoverflow.com/questions/38085943/ghostscript-pdf-file-with-multiple-trays-and-with-a-lot-of-problems
//             cmd = `${cmd} -dNumCopies=${copies}`;
//         }
//         if (width && height) {
//             cmd = `${cmd} -g${width}x${height}`;
//         }
//         if (dpi !== undefined) {
//             cmd = `${cmd} -r${dpi}`;
//         }
//         cmd = `${cmd} -sOutputFile=${outPSfile} -f ${inPDFfile}`;
//         // console.log('gs', cmd);
//         gs.executeSync(cmd);
//     } catch (error) {
//         throw error;
//     }
// };

// const buildCupsOptions = (width, height, copies) => {
//     if (process.platform !== 'win32') {
//         return {
//             // các cấu hình in theo CUPS options https://www.cups.org/doc/options.html
//             media: `Custom.${width}x${height}`,
//             'orientation-requested': 4, // 4=landscape, 3=portrait
//             sides: 'one-sided', // in một mặt
//             'fit-to-page': true,
//             copies,
//         };
//     }
//     return {};
// };

// /**
//  * KHÔNG HOẠT ĐỘNG TRÊN WINDOWS, *NIX CHƯA TEST
//  * 
//  * Thực thi in file PDF
//  * 
//  * @param {string} printerName tên của máy in
//  * @param {*} printersMonitor instance của `Printers`
//  */
// const doPrint = (printerName, printersMonitor) => {
//     // loại file sẽ nhận được sau khi convert PDF, file này phải được hỗ trợ bởi máy in
//     const printingTask = printersMonitor.provisionPrintingTask(printerName);
//     if (isNil(printingTask)) {
//         console.log('Không còn tác vụ nào trong queue để thực hiện');
//         return;
//     }
//     const {
//         pdf, // đường dẫn tuyệt đối đến file PDF
//         width, // chiều rộng của khổ giấy cần in (tính theo pixel)
//         height, // chiều ngang của khổ giấy cần in (tính theo pixel)
//         copies, // số bản sao mỗi lần in
//     } = printingTask;
//     const tempIntermediateFile = makeTempFile(pdf, 'PS', printerName);
//     try {
//         console.log(`Input converting: ${pdf}`);
//         console.log(`Output converting: ${tempIntermediateFile}`);
//         convertPDFtoPrintableFormat(pdf, tempIntermediateFile, copies, width, height);
//         printingTask.intermediateFile = tempIntermediateFile;
//         console.log('Đã convert từ PDF sang PS xong!');
//     } catch (error) {
//         throw error;
//     }
//     console.log(`Thực hiện in file ${tempIntermediateFile}`);
//     const data = fs.readFileSync(tempIntermediateFile);
//     // thực hiện in
//     printer.printDirect({
//         data,
//         docname: path.basename(pdf).split('.', 1)[0],
//         type: 'RAW',
//         printer: printerName,
//         options: {}, // buildCupsOptions(width, height, copies),
//         success: (jobId) => {
//             console.log(`Tác vụ in JobID=${jobId} đã thực hiện thành công!`);
//             // xóa các file để tiết kiệm bộ nhớ
//             // fs.unlink(pdf, err => !err || console.log('Đừng lo lắng, lỗi xóa file này không gây ảnh hưởng gì', err));
//             // fs.unlink(tempIntermediateFile, err => !err || console.log('Đừng lo lắng, lỗi xóa file này không gây ảnh hưởng gì', err));
//         },
//         error: (err) => {
//             printingTask.reason = err;
//             printersMonitor.addAFailurePrintingTask(printerName, printingTask);
//         }
//     });
// };

// /**
//  * Sinh một process Sumatra để thực thi tác vụ in mô tả ở `printingTask` tại máy in `printerName`
//  * Cấu trúc một `printingTask`
//  * ```
//  * {
//  *   offline: true,
//  *   portName: 'USB001',
//  *   driverName: 'Canon BLP 3500',
//  *   status: [],
//  *   statusNumber: 0,
//  *   totalTasks: 5,
//  *   pendingTasks: [],
//  *   failureTasks: [],
//  *   printingTask: {...},
//  *   supportedFormats: [],
//  *   driverOpts: ... // không hỗ trợ trên môi trường Windows
//  *   paperSize: ... // không hỗ trợ trên môi trường Windows
//  *   token: ... // dùng khi muốn unsubscibe dịch vụ in của một máy in nào đó đã được kết nối
//  *   unsubscribe: function(token) dùng để hủy dịch vụ in của máy in tương ứng với token
//  * }
//  * ```
//  * @param {string} printerName 
//  * @param {*} printingTask 
//  */
// const printBySumatraPDF = (printerName, printingTask) => {
//     if (isNil(printingTask)) {
//         Logger.debug('Không còn tác vụ nào trong queue để thực hiện');
//         return;
//     }

//     const {
//         pdf, // đường dẫn tuyệt đối đến file PDF
//         width, // chiều rộng của khổ giấy cần in (tính theo pixel)
//         height, // chiều ngang của khổ giấy cần in (tính theo pixel)
//         copies, // số bản sao mỗi lần in
//     } = printingTask;

//     /*
//      * - fit: phóng to hoặc thu nhỏ để vừa giấy in
//      * - shrink: nếu lòng sớ in to hơn giấy in thì thu nhỏ cho fit với giấy in, 
//      *           ngược lại thì giữ nguyên kích thước lòng sớ (điểm này khác với fit)
//      */
//     const printPDF = childProcess.spawn(
//         SUMATRA_PDF, 
//         [
//             '-print-to', printerName,
//             '-print-settings', `1,${copies}x,shrink`, // in trang đầu tiên noscale, shrink, fit, none
//             '-exit-when-done',
//             pdf,
//         ]
//         // , { detached: true }
//     );

//     printPDF.on('exit', (code, signal) => {
//         if (code === 0 || !signal) {
//             // exit normally
//             Logger.debug('Đã gửi lệnh in thành công đến máy in');
//         } else {
//             const reason = `Có lỗi trong quá trình in, code=${code}, signal=${signal}`;
//             Logger.error(reason);
//             // printingTask.reason = reason;
//             // printersMonitor.addAFailurePrintingTask(printerName, printingTask);
//         }
//     });
//     printPDF.stderr.on('data', data => {
//         Logger.debug('[Sumatra - STDERR]', data);
//     });
//     printPDF.stdout.on('data', data => {
//         Logger.debug('[Sumatra - STDOUT]', data);
//     });
//     // printPDF.unref();
// };

class Printers {
    constructor(enforcer) {
        if (enforcer !== singletonEnforcer) {
            throw new Error('Constructor không được phép gọi trực tiếp, hãy dùng "const printers = Printers.instance;"');
        }
        this._initialize();
        // if (process.versions.electron !== undefined) {
        //     // môi trường electron
        //     SUMATRA_PDF = process.env.SUMATRA_PDF_BIN;
        // }
        // if (!fs.existsSync(SUMATRA_PDF) || !fs.statSync(SUMATRA_PDF).isFile()) {
        //     Logger.error(`"${SUMATRA_PDF}" không tồn tại hoặc không phải là file chạy`);
        //     throw new Error(`"${SUMATRA_PDF}" không tồn tại hoặc không phải là file chạy`);
        // }
    }

    _createEdgeFunc(typeName) { // eslint-disable-line
        return edge.func({
            assemblyFile: path.join(process.env.PRINTER_DLL_DIR || path.join(__dirname, '..', 'lib'), 'printer.dll'),
            typeName,
        });
    }

    _loadPrinterDll() {
        this._printFunc = this._createEdgeFunc('Vls.Printer.Printing');
        this._supportedPrintersFunc = this._createEdgeFunc('Vls.Printer.GetPrinterStatus');
    }

    printPDFFile(filePath, printerName, paperSize = 'A3', copies = 1) {
        this.validate();
        return new Promise((resolve, reject) => {
            this._printFunc({
                pathName: filePath,
                printerName,
                paperSize,
                copies,
            }, (error, status) => {
                if (error) {
                    reject(error);
                } else {
                    // status là một object có cấu trúc { success: boolean, message: string }
                    resolve(status);
                }
            });
        });
    }

    printPDFFileSync(filePath, printerName, paperSize = 'A3', copies = 1) {
        this.validate();
        // trả về cấu trúc { success: boolean, message: string }
        return this._printFunc({
            pathName: filePath,
            printerName,
            paperSize,
            copies,
        }, true);
    }

    /**
     * Lấy tất cả các máy in mà DLL hỗ trợ
     */
    _getPrinters() {
        const supportedPrinters = [];
        try {
            const printers = this._supportedPrintersFunc(null, true);
            forOwn(printers, (online, printerName) => {
                supportedPrinters.push({
                    name: printerName,
                    online,
                });
            });
        } catch (error) {
            Logger.error('Không lấy được danh sách máy in do', error);
        }
        Logger.debug('supported printers', supportedPrinters);
        return supportedPrinters;
    }

    _initialize(prevConnectedPrinters = {}) {
        this._initializing = true;
        this._loadPrinterDll();
        // get all printer
        this._connectedPrinters = prevConnectedPrinters;
        const availablePrinters = this._getPrinters(); // printer.getPrinters();
        each(availablePrinters, availPrinter => {
            const {
                name, status, portName, driverName, statusNumber, attributes, // các giá trị node-printer trả về
                online // giá trị khi dùng printer.dll
            } = availPrinter;
            let offline = false;
            if (online === undefined) {
                // giữ tương thích với thư viện node-printer
                Logger.debug('>>> Máy in:', name, 'có thuộc tính', attributes);
                for (let i = attributes.length - 1; i >= 0; i--) {
                    offline = attributes[i].toLowerCase() === 'offline';
                    if (offline) break;
                }
            } else {
                offline = !online;
            }
            const prevPendingTasks = prevConnectedPrinters[name] ? (prevConnectedPrinters[name].pendingTasks || []) : [];
            const prevPrintingTask = prevConnectedPrinters[name] ? prevConnectedPrinters[name].printingTask : undefined;
            const prevFailureTasks = prevConnectedPrinters[name] ? (prevConnectedPrinters[name].failureTasks || []) : [];
            const prevToken = prevConnectedPrinters[name] ? prevConnectedPrinters[name].token : undefined;
            const totalTasks = prevConnectedPrinters[name] ? prevConnectedPrinters[name].totalTasks : 0;
            const isStarted = prevConnectedPrinters[name] ? prevConnectedPrinters[name].isStarted : false;
            this._connectedPrinters[name] = {
                offline,
                portName,
                driverName,
                status,
                statusNumber,
                totalTasks, // tổng số tác vụ đã nhận
                isStarted, // xác định lúc nào thì bắt đầu tính tỉ lệ progress
                pendingTasks: [...prevPendingTasks], // các tác vụ đang chờ
                printingTask: prevPrintingTask, // tác vụ đang chạy, có thể là undefined/null
                failureTasks: [...prevFailureTasks], // các tác vụ bị lỗi
                // supportedFormats: printer.getSupportedPrintFormats(),
                // driverOpts: printer.getPrinterDriverOptions(name), // không support trên mt Windows
                // paperSize: printer.getSelectedPaperSize(name), // không support trên mt Windows
                token: prevToken || PubSub.subscribe(name, (printerName, { pdf, paper, copies }) => {
                    Logger.debug(`Nhận yêu cầu in file PDF ${pdf}`);
                    const printingTask = this.provisionPrintingTask(printerName);
                    if (printingTask) {
                        try {
                            if (!fs.existsSync(pdf)) {
                                throw new Error(`${pdf} không tồn tại!`);
                            }
                            // doPrint(printerName, this);
                            // printBySumatraPDF(printerName, printingTask);
                            const status = this.printPDFFileSync(pdf, printerName, paper, copies);
                            if (!status.success) {
                                Logger.debug('Lỗi khi in:', status);
                                Logger.error('Lỗi khi in:', status.message);
                                printingTask.reason = status.message;
                                this.addAFailurePrintingTask(printerName, printingTask);
                            }
                        } catch (error) {
                            Logger.error(`Lỗi trong quá trình in file ${pdf}, máy in ${printerName}, vì`, error);
                            printingTask.reason = error.message;
                            this.addAFailurePrintingTask(printerName, printingTask);
                        }
                    }
                }),
                unsubscribe: token => {
                    PubSub.unsubscribe(token);
                    if (this.connectedPrinters[name]) delete this.connectedPrinters[name].token;
                },
            };
            // if (process.platform !== 'win32') {
            //     this._connectedPrinters[name].driverOpts = printer.getPrinterDriverOptions(name);
            //     this._connectedPrinters[name].paperSize = printer.getSelectedPaperSize(name);
            // }
        });
        this._initializing = false;
    }

    static get instance() {
        if (!this[singleton]) {
            this[singleton] = new Printers(singletonEnforcer);
        }
        return this[singleton];
    }

    /**
     * Cập nhật lại danh sách các printer ready
     */
    refresh() {
        if (!this.isInitializing) this._initialize(this.connectedPrinters);
        return this;
    }

    validate() {
        if (this.isInitializing) {
            Logger.error('printing monitor vẫn đang trong quá trình khởi tạo hoặc refresh, cứ bình tĩnh chờ thêm chút');
            throw new Error('printing monitor vẫn đang trong quá trình khởi tạo hoặc refresh, cứ bình tĩnh chờ thêm chút');
        }
    }

    /**
     * Thông tin của máy in ứng với tên `printerName`
     * Cấu trúc trả về là object
     * ```
     * {
     *   offline: true,
     *   portName: 'USB001',
     *   driverName: 'Canon BLP 3500',
     *   status: [],
     *   statusNumber: 0,
     *   totalTasks: 5,
     *   pendingTasks: [],
     *   failureTasks: [],
     *   printingTask: {...},
     *   supportedFormats: [],
     *   driverOpts: ... // không hỗ trợ trên môi trường Windows
     *   paperSize: ... // không hỗ trợ trên môi trường Windows
     *   token: ... // dùng khi muốn unsubscibe dịch vụ in của một máy in nào đó đã được kết nối
     *   unsubscribe: function(token) dùng để hủy dịch vụ in của máy in tương ứng với token
     * }
     * ```
     * Nếu máy in `printerName` chưa kết nối (chưa cài driver) thì hàm bắn ra exception
     * 
     * @param {string} printerName 
     */
    getPrinter(printerName) {
        this.validate();
        const thePrinter = this.connectedPrinters[printerName];
        if (!thePrinter) {
            Logger.error(`Máy in ${printerName} hiện tại chưa được kết nối (chưa cài đúng driver)`);
            throw new Error(`Máy in ${printerName} hiện tại chưa được kết nối (chưa cài đúng driver)`);
        }
        return thePrinter;
    }

    /**
     * Đưa file PDF cần in vào queue
     * 
     * @param {string} printerName tên máy in
     * @param {string} filepath đường dẫn đến file PDF để in
     * @param {number} width kích thước theo chiều rộng của khổ giấy, tính theo pixel
     * @param {number} height kích thước theo chiều ngang của khổ giấy, tính theo pixel
     * @param {string} paperAlias tên khổ giấy muốn in
     * @param {number} numberOfCopies số lượng bản in
     */
    addPDF2Printer(printerName, filepath, width, height, paperAlias, numberOfCopies = 1) {
        this.validate();
        const thePrinter = this.getPrinter(printerName);
        thePrinter.pendingTasks.push({
            pdf: filepath,
            width,
            height,
            paper: paperAlias,
            copies: numberOfCopies,
        });
        thePrinter.totalTasks++;
        Logger.debug('Total printing tasks:', thePrinter.totalTasks);
        Logger.debug('Total pending tasks:', thePrinter.pendingTasks.length);
        return PubSub.publish(printerName, { pdf: filepath, paper: paperAlias, copies: numberOfCopies });
    }

    /**
     * Trả về tác vụ printing hiện tại của máy in `printerName`, nếu không có tác vụ nào 
     * đang chạy thì hàm trả về null/undefined
     * 
     * @param {string} printerName 
     */
    getCurrentPrintingTask(printerName) {
        this.validate();
        const thePrinter = this.getPrinter(printerName);
        return thePrinter.printingTask;
    }

    /**
     * Chuẩn bị tác vụ in trên máy in `printerName`, thao tác chuẩn bị sẽ lấy một
     * file PDF từ queue PENDING và đẩy vào PRINTING_TASK
     * 
     * @param {string} printerName tên của máy in
     */
    provisionPrintingTask(printerName) {
        this.validate();
        const thePrinter = this.getPrinter(printerName);
        const task = thePrinter.pendingTasks.shift();
        thePrinter.printingTask = task;
        thePrinter.isStarted = task !== undefined;
        Logger.debug(
            'Lấy printing task để xử lý, hiện tại pending tasks:', thePrinter.pendingTasks.length,
            ', total tasks:', thePrinter.totalTasks,
            ', failure tasks:', thePrinter.failureTasks.length,
            ', inprogress task:', thePrinter.printingTask,
        );
        return task;
    }

    /**
     * Trả về danh sách các tác vụ print bị lỗi trên máy in `printerName`, 
     * nếu không có tác vụ printing nào lỗi trả về mảng rỗng
     * 
     * @param {string} printerName 
     */
    getFailurePrintingTasks(printerName) {
        this.validate();
        const thePrinter = this.getPrinter(printerName);
        return thePrinter.failureTasks;
    }

    /**
     * Đẩy tác vụ đang in hiện tại trên máy in `printerName` vào queue FAILURE_TASKS khi tác vụ in
     * này bị lỗi, tác vụ printingTask đồng thời được add thêm thuộc tính `reason` mô tả lỗi xẩy ra
     * 
     * Hàm trả về *thePrinter* tương ứng với kết quả trả về của hàm `getPrinter`.
     * 
     * @param {string} printerName tên máy in
     * @param {*} printingTask 
     */
    addAFailurePrintingTask(printerName, printingTask) {
        this.validate();
        const thePrinter = this.getPrinter(printerName);
        thePrinter.failureTasks.push(printingTask);
        return thePrinter;
    }

    /**
     * Trạng thái hiện tại của máy in `printerName`, hàm trả về cấu trúc
     * ```
     * {
     *   percentCompleted: 98.24,
     *   printingTask: {
     *     pdf: '...', // đường dẫn đến file PDF
     *     intermediateFile: '...', // đường dẫn đến file EMF (chỉ có khi có setting lưu kết quả trung gian)
     *     width: 12.4,
     *     height: 13.56,
     *     copies: 2,
     *     reason: {...}, // chỉ tồn tại khi tác vụ in failure
     *   }
     * }
     * ```
     * 
     * @param {string} printerName 
     */
    getPrintingProgress(printerName) {
        this.validate();
        const thePrinter = this.getPrinter(printerName);
        if (thePrinter.isStarted) {
            const totalPending = thePrinter.pendingTasks.length;
            const total = thePrinter.totalTasks;
            const inprogress = thePrinter.printingTask ? 1 : 0;
            const percentCompleted = 1 - (totalPending / total);
            const { printingTask } = thePrinter;
            return {
                percentCompleted, // số thực nằm trong khoảng [0, 1]
                printingTask, // thông tin của tác vụ hiện tại đang chạy
            };
        }
        return {
            percentCompleted: 0,
        };
    }

    /**
     * Trả về `true` nếu trong trong quá trình khởi tạo hoặc refresh, ngược lại trả về `false`
     */
    get isInitializing() {
        return this._initializing;
    }

    /**
     * Từ điển chứa tất cả các thông tin máy in hiện đang kết nối với máy tính
     */
    get connectedPrinters() {
        return this._connectedPrinters;
    }

    /**
     * Trả về các máy in không bị offline, cấu trúc dữ liệu trả về giống `connectedPrinters`
     */
    get onlinePrinters() {
        return pickBy(this.connectedPrinters, printer => !printer.offline);
    }

    /**
     * Danh sách tên các máy in online
     */
    get onlinePrinterNames() {
        return keys(this.onlinePrinters);
    }

    /**
     * Danh sách tên các máy in được kết nối (gồm cả đang online và offline)
     */
    get connectedPrinterNames() {
        return keys(this.connectedPrinters);
    }

    resetCounters(printerName) {
        const thePrinter = this.getPrinter(printerName);
        if (thePrinter) {
            thePrinter.totalTasks = 0;
            thePrinter.pendingTasks = [];
            thePrinter.printingTask = null;
            thePrinter.failureTasks = [];
            thePrinter.isStarted = false;
        }
    }
}


export default Printers;
