import groupBy from 'lodash/groupBy';
import isEmpty from 'lodash/isEmpty';
import values from 'lodash/values';
import flatten from 'lodash/flatten';
import PrinterMonitor from '../../utils/printer';
import Printing, {
    printDanhSachCungLeDauNam,
    printDanhSachDangSaoGiaiHan
} from '../../utils/printing';
import Logger from '../../utils/Logger';
import { loadSettings } from '../../models/SettingsSo';
import Engine from '../../vlstpl_engine/engine';

let currentPrinterName;

export const loadPrintingConfig = async () => {
    const settings = await loadSettings();
    const { cauHinhIn } = settings;
    if (!cauHinhIn || isEmpty(cauHinhIn)) {
        throw new Error('SettingsSo chưa thiết lập cấu hình in mặc định!');
    }
    // delete settings.cauHinhIn;
    return cauHinhIn;
};

const handleMultipleTemplateData = (oneRender, printerName, nCopy) => {
    const {
        longSoId, familyId, cellsConfigRuntime, contentLayoutRuntime
    } = oneRender;
    return Printing.printWorshipPaper(longSoId, familyId, cellsConfigRuntime, contentLayoutRuntime, printerName, nCopy);
};

export const printMultipleTemplates = async (body) => {
    const { dataRender, printerName, nCopy } = body;
    PrinterMonitor.instance.resetCounters(printerName);
    currentPrinterName = printerName;
    const { printingPriority } = await loadPrintingConfig();
    let data;
    if (printingPriority === 'worship') {
        data = groupBy(dataRender, 'longSoId');
    } else if (printingPriority === 'customer') {
        data = groupBy(dataRender, 'familyId');
    } else {
        throw new Error(`Không hỗ trợ cấu hình in "${printingPriority}"`);
    }
    const dataRenderOrder = flatten(values(data));
    for (let i = 0; i < dataRenderOrder.length; i++) {
        const datumRender = dataRenderOrder[i];
        await handleMultipleTemplateData(datumRender, printerName, nCopy); // eslint-disable-line
    }
    // cứ mỗi lần in ấn xong thì cần giải phóng RAM đề phòng engine giữ quá nhiều RAM
    Engine.instance.freeMemory();
    return { url: 'printing-status' };
};

export const printDangSaoGiaiHan = async (body) => {
    const { familiesId, printerName, nCopy } = body;
    PrinterMonitor.instance.resetCounters(printerName);
    currentPrinterName = printerName;
    return printDanhSachDangSaoGiaiHan(familiesId, printerName, nCopy);
};

export const printCungLeDauNam = async (body) => {
    const { familiesId, printerName, nCopy } = body;
    PrinterMonitor.instance.resetCounters(printerName);
    currentPrinterName = printerName;
    return printDanhSachCungLeDauNam(familiesId, printerName, nCopy);
};

export const printingStatus = (printerName) => {
    let printer;
    let total = 0;
    let success = 0;
    let failure = 0;
    let progress = 0;
    let finished = false;
    const whichPrinter = printerName || currentPrinterName;
    try {
        const progressInfo = PrinterMonitor.instance.getPrintingProgress(whichPrinter);
        progress = progressInfo.percentCompleted;
        printer = PrinterMonitor.instance.getPrinter(whichPrinter);
    } finally {
        if (printer) {
            total = printer.totalTasks;
            failure = printer.failureTasks.length;
            const pending = printer.pendingTasks.length;
            success = total - failure - pending;
            finished = (total !== pending && pending === 0);
            Logger.debug(
                'printing progress, total, failure, pending, success, finished :',
                progress, total, failure, pending, success, finished
            );
        }
    }
    return {
        total, success, failure, progress, finished
    };
};
