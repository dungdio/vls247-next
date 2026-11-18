/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as LongSoService from '../../services/swagger/LongSoService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getLongSo = async (req, res) => {
    const pageSize = parseInt(req.query.pageSize);
    const pageNum = parseInt(req.query.pageNum);
    const active = req.query.active;
    try {
        const result = await LongSoService.getLongSo(pageSize, pageNum, active);
        if (!result) {
            res.json({ success: false, message: CONSTANT.LONGSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveLongSo = async (req, res) => {
    const saveLongSoBody = req.body;
    try {
        const result = await LongSoService.saveLongSo(saveLongSoBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.LONGSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteLongSo = async (req, res) => {
    const deleteLongSoBody = req.body;
    try {
        const result = await LongSoService.deleteLongSo(deleteLongSoBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.LONGSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const updateLongSo = async (req, res) => {
    const updateLongSoBody = req.body;
    try {
        const result = await LongSoService.updateLongSo(updateLongSoBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.LONGSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const themLongSoVaoCacBoSo = async (req, res) => {
    const themLongSoVaoCacBoSoBody = req.body;
    try {
        const result = await LongSoService.themLongSoVaoCacBoSo(themLongSoVaoCacBoSoBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.LONGSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const xoaLongSoTuCacBoSo = async (req, res) => {
    const xoaLongSoTuCacBoSoBody = req.body;
    try {
        const result = await LongSoService.xoaLongSoTuCacBoSo(xoaLongSoTuCacBoSoBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.LONGSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const getLongSoById = async (req, res) => {
    const lsId = req.params.lsId;
    try {
        const result = await LongSoService.getLongSoById(lsId);
        if (!result) {
            res.json({ success: false, message: CONSTANT.LONGSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
