/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as SuggestionDataService from '../../services/swagger/SuggestionDataService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const getSuggestionData = async (req, res) => {
    const getSuggestionDataBody = req.body;
    try {
        const result = await SuggestionDataService.getSuggestionData(getSuggestionDataBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.SUGGESTIONDATA_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const getSuggestionType = async (req, res) => {

    try {
        const result = await SuggestionDataService.getSuggestionType();
        if (!result) {
            res.json({ success: false, message: CONSTANT.SUGGESTIONDATA_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const getSupportedFontStyle = async (req, res) => {

    try {
        const result = await SuggestionDataService.getSupportedFontStyle();
        if (!result) {
            res.json({ success: false, message: CONSTANT.SUGGESTIONDATA_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const getSupportedFontSize = async (req, res) => {

    try {
        const result = await SuggestionDataService.getSupportedFontSize();
        if (!result) {
            res.json({ success: false, message: CONSTANT.SUGGESTIONDATA_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
