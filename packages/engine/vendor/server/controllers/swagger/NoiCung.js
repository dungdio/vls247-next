/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as NoiCungService from '../../services/swagger/NoiCungService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getNoiCung = async (req, res) => {
    const pageSize = parseInt(req.query.pageSize);
    const pageNum = parseInt(req.query.pageNum);
    try {
        const result = await NoiCungService.getNoiCung(pageSize, pageNum);
        if (!result) {
            res.json({ success: false, message: CONSTANT.NOICUNG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveNoiCung = async (req, res) => {
    const saveNoiCungBody = req.body;
    try {
        const result = await NoiCungService.saveNoiCung(saveNoiCungBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.NOICUNG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteNoiCung = async (req, res) => {
    const deleteNoiCungBody = req.body;
    try {
        const result = await NoiCungService.deleteNoiCung(deleteNoiCungBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.NOICUNG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
