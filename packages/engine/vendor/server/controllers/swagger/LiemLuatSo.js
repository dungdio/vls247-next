/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as LiemLuatSoService from '../../services/swagger/LiemLuatSoService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getLiemLuatSo = async (req, res) => {
    const pageSize = parseInt(req.query.pageSize);
    const pageNum = parseInt(req.query.pageNum);
    try {
        const result = await LiemLuatSoService.getLiemLuatSo(pageSize, pageNum);
        if (!result) {
            res.json({ success: false, message: CONSTANT.LIEMLUATSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveMutipleLiemLuatSo = async (req, res) => {
    const saveLiemLuatSoBody = req.body;
    try {
        const result = await LiemLuatSoService.saveMutipleLiemLuatSo(saveLiemLuatSoBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.LIEMLUATSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteLiemLuatSo = async (req, res) => {
    const llsData = req.body;
    try {
        const result = await LiemLuatSoService.deleteLiemLuatSo(llsData);
        if (!result) {
            res.json({ success: false, message: CONSTANT.LIEMLUATSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const selectLiemLuatSo = async (req, res) => {
    const longsoId = req.query.longsoId;
    try {
        const result = await LiemLuatSoService.selectLiemLuatSo(longsoId);
        if (!result) {
            res.json({ success: false, message: CONSTANT.LIEMLUATSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const selectMutipleLiemLuatSo = async (req, res) => {
    const chonLiemLuatSoBody = req.body;
    try {
        const result = await LiemLuatSoService.selectMutipleLiemLuatSo(chonLiemLuatSoBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.LIEMLUATSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
