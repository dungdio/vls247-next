/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as DonViHanhChinhService from '../../services/swagger/DonViHanhChinhService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getDonViHanhChinh = async (req, res) => {
    const pageSize = parseInt(req.query.pageSize);
    const pageNum = parseInt(req.query.pageNum);
    try {
        const result = await DonViHanhChinhService.getDonViHanhChinh(pageSize, pageNum);
        if (!result) {
            res.json({ success: false, message: CONSTANT.DONVIHANHCHINH_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveDonViHanhChinh = async (req, res) => {
    const saveDonViHanhChinhBody = req.body;
    try {
        const result = await DonViHanhChinhService.saveDonViHanhChinh(saveDonViHanhChinhBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.DONVIHANHCHINH_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteDonViHanhChinh = async (req, res) => {
    const deleteDonViHanhChinhBody = req.body;
    try {
        const result = await DonViHanhChinhService.deleteDonViHanhChinh(deleteDonViHanhChinhBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.DONVIHANHCHINH_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
