/**
 * VLS Elastic Search
 */
import union from 'lodash/union';
import mexp from 'mongoose-elasticsearch-xp';
import { generate as generatingMapping } from 'mongoose-elasticsearch-xp/lib/mapping';
import esClient from '../../es/client';
import common from '../../utils/common';
import boDau from '../../utils/vi_no_diacritic_mark';
import Logger from '../../utils/Logger';

const handonGenNoDiacriticalFields = (fieldNames) => {
    const properties = {};
    const keys = union((fieldNames || []).map(fn => `${fn}KoDau`), ['qn', 'nom']);
    keys.forEach(fieldName => {
        properties[fieldName] = {
            type: 'string',
            /*
             * hàm này được quy ước gồm 2 tham số (value, context) như mô tả ở https://github.com/jbdemonte/mongoose-elasticsearch-xp#change-fields-value
             * context sẽ gồm 3 thuộc tính:
             * - document: the mongoose document
             * - container: the container of the original value(which is equal to the document when it is not a nested object)
             * - field: the key name
             */
            value: (_, context) => {
                // Logger.debug('>>> context <<<', context);
                // Logger.debug('>>> document <<<', context.document);

                const { field } = context; // fieldName
                if (field.endsWith('KoDau')) {
                    let fieldValue = context.document[field.slice(0, -5)];

                    // Logger.debug(`>>> ${field} <<<`, fieldValue);

                    // trường hợp mongo document đầy đủ (không lean)
                    if (fieldValue && fieldValue.esIndexingValue) fieldValue = fieldValue.esIndexingValue;
                    // trường hợp mongo document compact (đã lean) thì check trường hợp tên riêng
                    if (field === 'properNameKoDau' && typeof fieldValue === 'object') {
                        fieldValue = common.properName2Fullname(fieldValue);
                    }
                    return boDau(fieldValue);
                }
                return context.document[field];
            }
        };
    });
    return properties;
};

const handonTimestampFields = () => {
    const properties = {};
    ['latestModified'].forEach(field => {
        properties[field] = {
            type: 'date',
            format: 'strict_date_optional_time',
        };
    });
    return properties;
};

const customizeMapping = (schema, noDiacriticFields) => {
    const mappingProperties = generatingMapping(schema);
    const noDiacriticalProperties = handonGenNoDiacriticalFields(noDiacriticFields);
    const timestamps = handonTimestampFields();
    const properties = { ...mappingProperties, ...noDiacriticalProperties, ...timestamps };
    // Logger.error('elastic mapping', properties);
    return Object.freeze({ properties });
};

function useElasticService(schema, options = {
    indexName: undefined,
    typeName: undefined,
    noDiacriticFields: undefined, // nếu có giá trị phải là một mảng [string]
}) {
    if (process.env.VLS_SKIP_ES === 'true' || process.env.VLS_SKIP_ES === '1') {
        Logger.warn(`VLS_SKIP_ES=${process.env.VLS_SKIP_ES}, các chức năng của Elastic Search sẽ không hoạt động!`);
        return;
    }
    const { indexName, typeName } = options || {};
    schema.plugin(mexp, {
        client: esClient,
        index: indexName ? indexName.toLowerCase() : undefined, // FIXED: nếu có kí tự Hoa thì bị lỗi index_not_found_exception] no such index
        type: typeName ? typeName.toLowerCase() : undefined,
        mapping: customizeMapping(schema, options.noDiacriticFields),
    });
    // xóa index nếu record trong db tương ứng bị xóa
    if (indexName && typeName) {
        ['findOneAndUpdate', 'findOneAndRemove'].forEach(methodName => {
            schema.post(methodName, function (result, next) {
                Logger.debug('document của pos hook hàm', methodName, result);
                const { active, _id } = result || {};
                // active phải thực sự là false thì mới tiến hành xóa trong index của ES
                if (active === false && _id) {
                    // không cần biết việc xóa index thành công hay không vì sẽ gây ảnh hưởng perf
                    esClient.delete({
                        index: indexName.toLowerCase(),
                        type: typeName.toLowerCase(),
                        id: `${_id}`
                    });
                }
                next();
            });
        });
    }
}

export default useElasticService;
