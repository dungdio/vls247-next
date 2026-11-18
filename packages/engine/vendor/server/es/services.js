import groupBy from 'lodash/groupBy';
import keys from 'lodash/keys';
import flatten from 'lodash/flatten';
import chunk from 'lodash/chunk';
import head from 'lodash/head';
import compact from 'lodash/compact';
import esClient from './client';
import Logger from '../utils/Logger';
import { getListKhachHangById } from '../services/swagger/KhachHangService';

/**
 * Xóa 1 index
 * 
 * @param {string} indexName tên index
 */
export const deleteIndex = async (indexName) => {
    try {
        const response = await esClient.indices.delete({
            index: indexName
        });
        return { success: true, data: response };
    } catch (error) {
        return { success: false, error };
    }
};


const convertDictData = (dictDocuments) => dictDocuments.map((dict) => {
    const dictItem = {
        id: dict._id,
        qn: dict._source.qn || '',
        nom: dict._source.nom || '',
        latestModified: dict._source.latestModified || '',
    };
    if (dict._type === 'noicung' || dict._type === 'nguoidungcung') {
        dictItem.name = dict._source.name || '';
    } else if (dict._type === 'xungho') {
        dictItem.xhType = dict._source.xhType || null;
    } else if (dict._type === 'hoten') {
        dictItem.htType = dict._source.htType || null;
    } else if (dict._type === 'ngachso') {
        return {
            ...dictItem,
            nsName: dict._source.nsName || '',
            nsType: dict._source.nsType || ''
        };
    } else if (dict._type === 'longso') {
        return {
            id: dict._id,
            name: dict._source.name || '',
            shortUID: dict._source.shortUID || null,
            lang: dict._source.lang || '',
            latestModified: dict._source.latestModified || '',
            verified: dict._source.verified || false,
        };
    } else if (dict._type === 'boso') {
        return {
            id: dict._id,
            name: dict._source.name || '',
            cacLongSo: dict._source.cacLongSo || 0,
            latestModified: dict._source.latestModified || '',
        };
    } else if (dict._type === 'nhomkhachhang') {
        return {
            id: dict._id,
            name: dict._source.name || '',
            description: dict._source.description || '',
            latestModified: dict._source.latestModified || '',
        };
    }
    Logger.info(dict);
    return dictItem;
});

/**
 * Tìm kiếm các document
 * 
 * @param {string} indexName tên index
 * @param {string} docType kiểu document
 * @param {object || JSON object} payload nội dung câu query. Ví dụ 
 * `{
 *      "indexName": "tinchus, chinhtiens, giatiens",
 *      "docType": "tinChu, chinhTien, giaTien",
 *      "payload": {
 *          "query_string": {
 *              "fields": ["*"],
 *              "query": "nguyễn trọng"
 *          }
 *      }
 * }`
 * @param {Array} sort sort options. Ví dụ 
 * `[
 *   {
 *     "latestModified" : {
 *       "order" : "desc"
 *     } 
 *   }
 * ]`
 * @param {number} pageSize số lượng document cần lấy trong 1 trang
 * @param {number} pageNum trang cần lấy document
 */
export const searchDocument = async (indexName, docType, payload, pageSize = 100, pageNum = 0, sort = null) => {
    const from = pageSize * pageNum;
    const query = {
        from,
        size: pageSize,
        query: payload,
    };
    if (sort) query.sort = sort;
    try {
        const searchData = await esClient.search({
            index: indexName,
            type: docType,
            body: query
        });
        Logger.debug('searchData', searchData);
        const searchDataObj = groupBy(searchData.hits.hits, (value) => value._type);
        const nameDocuments = [
            ...searchDataObj.tinchu || [],
            ...searchDataObj.chinhtien || [],
            ...searchDataObj.giatien || [],
            ...searchDataObj.khachhang || []
        ];
        const dictDocuments = [
            ...searchDataObj.boso || [],
            ...searchDataObj.diachi || [],
            ...searchDataObj.dvhc || [],
            ...searchDataObj.hoten || [],
            ...searchDataObj.kinhtritung || [],
            ...searchDataObj.longso || [],
            ...searchDataObj.ngachso || [],
            ...searchDataObj.donvima || [],
            ...searchDataObj.nhomkhachhang || [],
            ...searchDataObj.noicung || [],
            ...searchDataObj.nomdict || [],
            ...searchDataObj.tenMa || [],
            ...searchDataObj.xungho || [],
            ...searchDataObj.nguoidungcung || [],
            ...searchDataObj.tuancung || [],
        ];
        const check = {};
        for (const nameItem of nameDocuments) { //eslint-disable-line
            if (nameItem._source && nameItem._source.hoGiaDinh) {
                check[nameItem._source.hoGiaDinh] = {
                    score: check[nameItem._source.hoGiaDinh] ? check[nameItem._source.hoGiaDinh].score : 0 + nameItem._score,
                    data: [
                        ...check[nameItem._source.hoGiaDinh] ? check[nameItem._source.hoGiaDinh].data : [],
                        {
                            name: nameItem._source.properName,
                            type: nameItem._type
                        },
                    ]
                };
            } else if (nameItem._index === 'vlskhachhang') {
                check[nameItem._id] = {
                    score: check[nameItem._id] ? check[nameItem._id].score : 0 + nameItem._score,
                    data: [
                        ...check[nameItem._id] ? check[nameItem._id].data : [],
                        {
                            cellphone: nameItem._source.cellphone || null,
                            address: nameItem._source.address || null,
                            type: nameItem._type
                        },
                    ]
                };
            }
        }
        const familyData = keys(check).map((familyId) => ({
            familyId,
            data: check[familyId].data
        }));

        const dictData = convertDictData(dictDocuments);

        return { data: [...familyData, ...dictData], count: searchData.hits.total };
    } catch (error) {
        Logger.error(error);
        throw new Error(error);
    }
};

export const searchCustomers = async (searchOptions) => {
    const {
        name, ngayCung, phone, address, notes
    } = searchOptions;
    const nameQuery = name ? [
        { index: 'vlstinchu', type: 'tinchu' },
        {
            query: {
                query_string: {
                    default_field: 'properName', query: `"${name.trim()}"`
                }
            },
            from: 0,
            size: 100
        },
        { index: 'vlschinhtien', type: 'chinhtien' },
        {
            query: {
                query_string: {
                    default_field: 'properName', query: `"${name.trim()}"`
                }
            },
            from: 0,
            size: 100
        },
        { index: 'vlsgiatien', type: 'giatien' },
        {
            query: {
                query_string: { default_field: 'properName', query: `"${name.trim()}"` }
            },
            from: 0,
            size: 100
        },
    ] : [];
    const phoneQuery = phone ? [
        {
            query: {
                regexp: {
                    cellphone: {
                        value: `.*?${phone}.*?`,
                    },
                },
            },
            from: 0,
            size: 100
        },
    ] : [];
    const ngayCungQuery = ngayCung ? [
        {
            query: {
                // regexp: {
                //     ngayDangKiCung: {
                //         value: `.*?${ngayCung}.*?`,
                //     },
                // },
                query_string: {
                    default_field: 'ngayDangKiCung',
                    query: `${ngayCung}`
                }
            },
            from: 0,
            size: 100
        },
    ] : [];
    const addressQuery = address ? [
        {
            query: {
                query_string: {
                    default_field: 'address',
                    query: `${address}`
                }
            },
            from: 0,
            size: 100
        },
    ] : [];
    const noteQuery = notes ? [
        {
            query: {
                query_string: {
                    default_field: 'notes',
                    query: `${notes}`
                }
            },
            from: 0,
            size: 100
        }
    ] : [];
    const query = [
        ...nameQuery,
        { index: 'vlskhachhang', type: 'khachhang' },
        ...phoneQuery,
        ...ngayCungQuery,
        ...addressQuery,
        ...noteQuery,
    ];
    try {
        const searchResult = await esClient.msearch({
            body: query
        });
        const result = compact(flatten(searchResult.responses.map((response) => {
            const { hits } = response;
            return hits ? hits.hits : undefined;
        })));
        const familyIds = result.map((searchItem) => {
            const { _index, _id, _source } = searchItem;
            const isHohAndContain = (_source.properName || '').toLowerCase().includes((name || '').toLowerCase()) && _source.hoh;
            if (_index === 'vlskhachhang') return { familyId: _id, score: 1 };
            else if (_index === 'vlstinchu' && isHohAndContain) return { familyId: _source.hoGiaDinh, score: 10 };
            return { familyId: _source.hoGiaDinh, score: 1 };
        });
        if (familyIds.length === 0) return [];

        const check = {};
        for (const { familyId, score } of familyIds) { //eslint-disable-line
            check[familyId] = check[familyId] ? check[familyId] + score : score;
        }
        Logger.log(check);
        Logger.log(keys(check).sort((a, b) => check[b] - check[a]));
        const response = await getListKhachHangById(keys(check).sort((a, b) => check[b] - check[a]));
        return head(chunk(response, 10)); // Chỉ lấy 10 kết quả đầu, do es multisearch chưa pagination đc
    } catch (error) {
        Logger.log(error);
        return error;
    }
};

/**
 * Xóa 1 document
 * 
 * @param {string} indexName tên index
 * @param {string} docType kiểu document
 * @param {string} _id id của document cần xóa
 */
export const deleteDocument = async (indexName, docType, _id) => {
    try {
        const response = await esClient.delete({
            index: indexName,
            type: docType,
            id: _id,
        });
        return { success: true, data: response };
    } catch (error) {
        return { success: false, error };
    }
};

export const deleteIndexes = async (indexes) => {
    try {
        const response = await esClient.indices.delete({
            index: indexes
        });
        return { success: true, data: response };
    } catch (error) {
        return { success: false, error };
    }
};

export default { deleteIndex, searchDocument, searchCustomers, deleteDocument, deleteIndexes };
