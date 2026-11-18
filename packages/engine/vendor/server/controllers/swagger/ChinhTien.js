/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as ChinhTienService from '../../services/swagger/ChinhTienService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getListChinhTienByFamilyId = async (req, res) => {
    const familyId = req.query.familyId;
    try {
        const result = await ChinhTienService.getListChinhTienByFamilyId(familyId);
        if (!result) {
            res.json({ success: false, message: CONSTANT.CHINHTIEN_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveChinhTien = async (req, res) => {
    const saveChinhTienBody = req.body;
    try {
        const result = await ChinhTienService.saveChinhTien(saveChinhTienBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.CHINHTIEN_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteChinhTien = async (req, res) => {
    const deleteChinhTienBody = req.body;
    try {
        const result = await ChinhTienService.deleteChinhTien(deleteChinhTienBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.CHINHTIEN_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
