/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as TuDienService from '../../services/swagger/TuDienService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getTuDien = async (req, res) => {
    const pageSize = parseInt(req.query.pageSize);
    const pageNum = parseInt(req.query.pageNum);
    try {
        const result = await TuDienService.getTuDien(pageSize, pageNum);
        if (!result) {
            res.json({ success: false, message: CONSTANT.TUDIEN_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveTuDien = async (req, res) => {
    const saveTuDienBody = req.body;
    try {
        const result = await TuDienService.saveTuDien(saveTuDienBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.TUDIEN_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteTuDien = async (req, res) => {
    const deleteTuDienBody = req.body;
    try {
        const result = await TuDienService.deleteTuDien(deleteTuDienBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.TUDIEN_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
