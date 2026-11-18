/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as NhomKhachHangService from '../../services/swagger/NhomKhachHangService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getNhomKhachHang = async (req, res) => {
    const pageSize = parseInt(req.query.pageSize);
    const pageNum = parseInt(req.query.pageNum);
    try {
        const result = await NhomKhachHangService.getNhomKhachHang(pageSize, pageNum);
        if (!result) {
            res.json({ success: false, message: CONSTANT.NHOMKHACHHANG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveNhomKhachHang = async (req, res) => {
    const saveNhomKhachHangBody = req.body;
    try {
        const result = await NhomKhachHangService.saveNhomKhachHang(saveNhomKhachHangBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.NHOMKHACHHANG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteNhomKhachHang = async (req, res) => {
    const deleteNhomKhachHangBody = req.body;
    try {
        const result = await NhomKhachHangService.deleteNhomKhachHang(deleteNhomKhachHangBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.NHOMKHACHHANG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
