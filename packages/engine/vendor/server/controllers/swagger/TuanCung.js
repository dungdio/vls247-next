/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as TuanCungService from '../../services/swagger/TuanCungService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getTuanCung = async (req, res) => {
    const pageSize = parseInt(req.query.pageSize);
    const pageNum = parseInt(req.query.pageNum);
    try {
        const result = await TuanCungService.getTuanCung(pageSize, pageNum);
        if (!result) {
            res.json({ success: false, message: CONSTANT.TUANCUNG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveTuanCung = async (req, res) => {
    const saveTuanCungBody = req.body;
    try {
        const result = await TuanCungService.saveTuanCung(saveTuanCungBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.TUANCUNG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteTuanCung = async (req, res) => {
    const deleteTuanCungBody = req.body;
    try {
        const result = await TuanCungService.deleteTuanCung(deleteTuanCungBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.TUANCUNG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
