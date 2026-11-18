/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as TinChuService from '../../services/swagger/TinChuService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getListTinChuByFamilyId = async (req, res) => {
    const familyId = req.query.familyId;
    try {
        const result = await TinChuService.getListTinChuByFamilyId(familyId);
        if (!result) {
            res.json({ success: false, message: CONSTANT.TINCHU_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveTinChu = async (req, res) => {
    const saveTinChuBody = req.body;
    try {
        const result = await TinChuService.saveTinChu(saveTinChuBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.TINCHU_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteTinChu = async (req, res) => {
    const deleteTinChuBody = req.body;
    try {
        const result = await TinChuService.deleteTinChu(deleteTinChuBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.TINCHU_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
