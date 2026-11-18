/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as TenMaService from '../../services/swagger/TenMaService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getTenMa = async (req, res) => {
    const pageSize = parseInt(req.query.pageSize);
    const pageNum = parseInt(req.query.pageNum);
    try {
        const result = await TenMaService.getTenMa(pageSize, pageNum);
        if (!result) {
            res.json({ success: false, message: CONSTANT.TENMA_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveTenMa = async (req, res) => {
    const saveTenMaBody = req.body;
    try {
        const result = await TenMaService.saveTenMa(saveTenMaBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.TENMA_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteTenMa = async (req, res) => {
    const deleteTenMaBody = req.body;
    try {
        const result = await TenMaService.deleteTenMa(deleteTenMaBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.TENMA_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
