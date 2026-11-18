/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as HoTenService from '../../services/swagger/HoTenService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getHoTen = async (req, res) => {
    const pageSize = parseInt(req.query.pageSize);
    const pageNum = parseInt(req.query.pageNum);
    try {
        const result = await HoTenService.getHoTen(pageSize, pageNum);
        if (!result) {
            res.json({ success: false, message: CONSTANT.HOTEN_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveHoTen = async (req, res) => {
    const saveHoTenBody = req.body;
    try {
        const result = await HoTenService.saveHoTen(saveHoTenBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.HOTEN_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteHoTen = async (req, res) => {
    const deleteHoTenBody = req.body;
    try {
        const result = await HoTenService.deleteHoTen(deleteHoTenBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.HOTEN_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveMutipleHoTen = async (req, res) => {
    const saveHoTenBody = req.body;
    try {
        const result = await HoTenService.saveMutipleHoTen(saveHoTenBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.HOTEN_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
