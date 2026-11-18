/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as RenderTemplateService from '../../services/swagger/RenderTemplateService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const renderMauSo = async (req, res) => {
    const renderMauSoBody = req.body;
    try {
        const result = await RenderTemplateService.renderMauSo(renderMauSoBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.RENDERTEMPLATE_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const getTemplate = async (req, res) => {
    const key = req.query.key;
    try {
        const result = await RenderTemplateService.getTemplate(key);
        if (!result) {
            res.json({ success: false, message: CONSTANT.RENDERTEMPLATE_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const renderTemplate = async (req, res) => {
    const renderTemplateBody = req.body;
    try {
        const result = await RenderTemplateService.renderTemplate(renderTemplateBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.RENDERTEMPLATE_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const measureTemplateNum = async (req, res) => {
    const measureTemplateNumBody = req.body;
    try {
        const result = await RenderTemplateService.measureTemplateNum(measureTemplateNumBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.RENDERTEMPLATE_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const renderCungLeDauNam = async (req, res) => {
    const renderCungLeDauNamBody = req.body;
    try {
        const result = await RenderTemplateService.renderCungLeDauNam(renderCungLeDauNamBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.RENDERTEMPLATE_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const renderDangSaoGiaiHan = async (req, res) => {
    const renderDangSaoGiaiHanBody = req.body;
    try {
        const result = await RenderTemplateService.renderDangSaoGiaiHan(renderDangSaoGiaiHanBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.RENDERTEMPLATE_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
