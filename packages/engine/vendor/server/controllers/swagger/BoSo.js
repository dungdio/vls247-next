/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as BoSoService from '../../services/swagger/BoSoService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getBoSo = async (req, res) => {
    const pageSize = parseInt(req.query.pageSize);
    const pageNum = parseInt(req.query.pageNum);
    try {
        const result = await BoSoService.getBoSo(pageSize, pageNum);
        if (!result) {
            res.json({ success: false, message: CONSTANT.BOSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveBoSo = async (req, res) => {
    const saveBoSoBody = req.body;
    try {
        const result = await BoSoService.saveBoSo(saveBoSoBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.BOSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteBoSo = async (req, res) => {
    const deleteBoSoBody = req.body;
    try {
        const result = await BoSoService.deleteBoSo(deleteBoSoBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.BOSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const getListBoSoByIds = async (req, res) => {
    const bsIds = req.query.bsIds;
    try {
        const result = await BoSoService.getListBoSoByIds(bsIds);
        if (!result) {
            res.json({ success: false, message: CONSTANT.BOSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
