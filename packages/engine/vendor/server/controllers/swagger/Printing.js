/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as PrintingService from '../../services/swagger/PrintingService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const printingStatus = async (req, res) => {
    const printerName = req.query.printerName;
    try {
        const result = await PrintingService.printingStatus(printerName);
        if (!result) {
            res.json({ success: false, message: CONSTANT.PRINTING_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const printMultipleTemplates = async (req, res) => {
    const printMultipleTemplatesBody = req.body;
    try {
        const result = await PrintingService.printMultipleTemplates(printMultipleTemplatesBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.PRINTING_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const printCungLeDauNam = async (req, res) => {
    const printCungLeDauNamBody = req.body;
    try {
        const result = await PrintingService.printCungLeDauNam(printCungLeDauNamBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.PRINTING_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const printDangSaoGiaiHan = async (req, res) => {
    const printDangSaoGiaiHanBody = req.body;
    try {
        const result = await PrintingService.printDangSaoGiaiHan(printDangSaoGiaiHanBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.PRINTING_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
