/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as GiaTienService from '../../services/swagger/GiaTienService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getListGiaTienByFamilyId = async (req, res) => {
    const familyId = req.query.familyId;
    try {
        const result = await GiaTienService.getListGiaTienByFamilyId(familyId);
        if (!result) {
            res.json({ success: false, message: CONSTANT.GIATIEN_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveGiaTien = async (req, res) => {
    const saveGiaTienBody = req.body;
    try {
        const result = await GiaTienService.saveGiaTien(saveGiaTienBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.GIATIEN_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteGiaTien = async (req, res) => {
    const deleteGiaTienBody = req.body;
    try {
        const result = await GiaTienService.deleteGiaTien(deleteGiaTienBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.GIATIEN_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
