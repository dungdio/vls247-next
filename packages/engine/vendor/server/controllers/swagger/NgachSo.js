/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as NgachSoService from '../../services/swagger/NgachSoService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getNgachSo = async (req, res) => {
    const pageSize = parseInt(req.query.pageSize);
    const pageNum = parseInt(req.query.pageNum);
    try {
        const result = await NgachSoService.getNgachSo(pageSize, pageNum);
        if (!result) {
            res.json({ success: false, message: CONSTANT.NGACHSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveNgachSo = async (req, res) => {
    const saveNgachSoBody = req.body;
    try {
        const result = await NgachSoService.saveNgachSo(saveNgachSoBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.NGACHSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteNgachSo = async (req, res) => {
    const deleteNgachSoBody = req.body;
    try {
        const result = await NgachSoService.deleteNgachSo(deleteNgachSoBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.NGACHSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
