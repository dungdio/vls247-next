/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as KhachHangService from '../../services/swagger/KhachHangService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getKhachHangById = async (req, res) => {
    const cId = req.params.cId;
    try {
        const result = await KhachHangService.getKhachHangById(cId);
        if (!result) {
            res.json({ success: false, message: CONSTANT.KHACHHANG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const getListKhachHang = async (req, res) => {
    const pageSize = parseInt(req.query.pageSize);
    const pageNum = parseInt(req.query.pageNum);
    const active = req.query.active;
    const groupId = req.query.groupId;
    try {
        const result = await KhachHangService.getListKhachHang(pageSize, pageNum, active, groupId);
        if (!result) {
            res.json({ success: false, message: CONSTANT.KHACHHANG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const addOrUpdateCustomer = async (req, res) => {
    const addOrUpdateCustomerBody = req.body;
    try {
        const result = await KhachHangService.addOrUpdateCustomer(addOrUpdateCustomerBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.KHACHHANG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteCustomer = async (req, res) => {
    const deletekhachHangBody = req.body;
    try {
        const result = await KhachHangService.deleteCustomer(deletekhachHangBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.KHACHHANG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteManyCustomer = async (req, res) => {
    const deletekhachHangBody = req.body;
    try {
        const result = await KhachHangService.deleteManyCustomer(deletekhachHangBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.KHACHHANG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const updateCustomers = async (req, res) => {
    const updateCustomersBody = req.body;
    try {
        const result = await KhachHangService.updateCustomers(updateCustomersBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.KHACHHANG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const addCustomerIntoGroup = async (req, res) => {
    const addCustomerIntoGroupBody = req.body;
    try {
        const result = await KhachHangService.addCustomerIntoGroup(addCustomerIntoGroupBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.KHACHHANG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const deleteCustomerFromGroup = async (req, res) => {
    const deleteCustomerFromGroupBody = req.body;
    try {
        const result = await KhachHangService.deleteCustomerFromGroup(deleteCustomerFromGroupBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.KHACHHANG_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
