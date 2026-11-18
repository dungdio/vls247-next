/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as TenKinhService from '../../services/swagger/TenKinhService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getTenKinh = async (req, res) => {
    const pageSize = parseInt(req.query.pageSize);
    const pageNum = parseInt(req.query.pageNum);
    try {
        const result = await TenKinhService.getTenKinh(pageSize, pageNum);
        if (!result) {
            res.json({ success: false, message: CONSTANT.TENKINH_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveTenKinh = async (req, res) => {
    const saveTenKinhBody = req.body;
    try {
        const result = await TenKinhService.saveTenKinh(saveTenKinhBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.TENKINH_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteTenKinh = async (req, res) => {
    const deleteTenKinhBody = req.body;
    try {
        const result = await TenKinhService.deleteTenKinh(deleteTenKinhBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.TENKINH_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
