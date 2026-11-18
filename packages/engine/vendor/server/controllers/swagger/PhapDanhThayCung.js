/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as PhapDanhThayCungService from '../../services/swagger/PhapDanhThayCungService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getPhapDanhThayCung = async (req, res) => {
    const pageSize = parseInt(req.query.pageSize);
    const pageNum = parseInt(req.query.pageNum);
    try {
        const result = await PhapDanhThayCungService.getPhapDanhThayCung(pageSize, pageNum);
        if (!result) {
            res.json({ success: false, message: CONSTANT.PHAPDANHTHAYCUNG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const savePhapDanhThayCung = async (req, res) => {
    const savePhapDanhThayCungBody = req.body;
    try {
        const result = await PhapDanhThayCungService.savePhapDanhThayCung(savePhapDanhThayCungBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.PHAPDANHTHAYCUNG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deletePhapDanhThayCung = async (req, res) => {
    const deletePhapDanhThayCungBody = req.body;
    try {
        const result = await PhapDanhThayCungService.deletePhapDanhThayCung(deletePhapDanhThayCungBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.PHAPDANHTHAYCUNG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
