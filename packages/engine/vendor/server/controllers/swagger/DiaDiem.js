/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as DiaDiemService from '../../services/swagger/DiaDiemService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getDiaDiem = async (req, res) => {
    const pageSize = parseInt(req.query.pageSize);
    const pageNum = parseInt(req.query.pageNum);
    try {
        const result = await DiaDiemService.getDiaDiem(pageSize, pageNum);
        if (!result) {
            res.json({ success: false, message: CONSTANT.DIADIEM_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveDiaDiem = async (req, res) => {
    const saveDiaDiemBody = req.body;
    try {
        const result = await DiaDiemService.saveDiaDiem(saveDiaDiemBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.DIADIEM_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteDiaDiem = async (req, res) => {
    const deleteDiaDiemBody = req.body;
    try {
        const result = await DiaDiemService.deleteDiaDiem(deleteDiaDiemBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.DIADIEM_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
