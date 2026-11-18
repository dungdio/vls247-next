/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as SettingsSoService from '../../services/swagger/SettingsSoService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getSettingsSo = async (req, res) => {

    try {
        const result = await SettingsSoService.getSettingsSo();
        if (!result) {
            res.json({ success: false, message: CONSTANT.SETTINGSSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveSettingsSo = async (req, res) => {
    const saveSettingsSoBody = req.body;
    try {
        const result = await SettingsSoService.saveSettingsSo(saveSettingsSoBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.SETTINGSSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const getListSao = async (req, res) => {

    try {
        const result = await SettingsSoService.getListSao();
        if (!result) {
            res.json({ success: false, message: CONSTANT.SETTINGSSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const saveSaoXau = async (req, res) => {
    const saveSettingsSoBody = req.body;
    try {
        const result = await SettingsSoService.saveSaoXau(saveSettingsSoBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.SETTINGSSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const getListOnlinePrinters = async (req, res) => {
    const refresh = req.query.refresh;
    try {
        const result = await SettingsSoService.getListOnlinePrinters(refresh);
        if (!result) {
            res.json({ success: false, message: CONSTANT.SETTINGSSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const getAllPrinters = async (req, res) => {
    const refresh = req.query.refresh;
    try {
        const result = await SettingsSoService.getAllPrinters(refresh);
        if (!result) {
            res.json({ success: false, message: CONSTANT.SETTINGSSO_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
