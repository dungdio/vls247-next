/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as DiaChiService from '../../services/swagger/DiaChiService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getSuggestDiaChi = async (req, res) => {
    const diaChis = req.body;
    try {
        const result = await DiaChiService.getSuggestDiaChi(diaChis);
        if (!result) {
            res.json({ success: false, message: CONSTANT.DIACHI_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const getListDiaChiByFamilyId = async (req, res) => {
    const familyId = req.query.familyId;
    try {
        const result = await DiaChiService.getListDiaChiByFamilyId(familyId);
        if (!result) {
            res.json({ success: false, message: CONSTANT.DIACHI_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveDiaChi = async (req, res) => {
    const saveDiaChiBody = req.body;
    try {
        const result = await DiaChiService.saveDiaChi(saveDiaChiBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.DIACHI_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteDiaChi = async (req, res) => {
    const deleteDiaChiBody = req.body;
    try {
        const result = await DiaChiService.deleteDiaChi(deleteDiaChiBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.DIACHI_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const translateAddress = async (req, res) => {
    const diaChis = req.body;
    try {
        const result = await DiaChiService.translateAddress(diaChis);
        if (!result) {
            res.json({ success: false, message: CONSTANT.DIACHI_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
