/**
 * File được sinh bởi D:\VLS_Desktop_App\script\createControllers.js, 
 * không nên tự ý chỉnh sửa nội dung file để tránh bất đồng bộ khi tự động sinh lại file
 * Thời điểm sinh file: Sat Jan 19 2019 09:59:04 GMT+0700 (SE Asia Standard Time)
 */
import * as ElasticSearchService from '../../services/swagger/ElasticSearchService';
import * as CONSTANT from '../../utils/contants';
import Logger from '../../utils/Logger';

export const search = async (req, res) => {
    const searchBody = req.body;
    try {
        const result = await ElasticSearchService.search(searchBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.ELASTICSEARCH_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};

export const searchCustomers = async (req, res) => {
    const searchBody = req.body;
    try {
        const result = await ElasticSearchService.searchCustomers(searchBody);
        if (!result) {
            res.json({ success: false, message: CONSTANT.ELASTICSEARCH_NOT_FOUND_ERROR });
            return true;
        }
        res.json({ success: true, message: CONSTANT.SUCCESS, result });
    } catch (error) {
        Logger.error(error);
        res.json({ success: false, message: error.message });
    }
};
