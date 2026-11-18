import {
    addNew as createNewLLS,
    update as updateLLS,
    remove as deleteLLS,
    readByLongsoID,
    loadLiemluatSoByPage
} from '../../models/LiemLuatSo';

import Logger from '../../utils/Logger';


export const upsert = async (id, config, longsoId, shortUID) => {
    // Logger.debug('shortUID, longsoId, config, id', shortUID, longsoId, config, id);
    let doc;
    if (id !== undefined) {
        doc = await updateLLS(id, config);
        // Logger.debug('doc updated', doc);
    } else {
        if (!longsoId || !shortUID) {
            throw new Error('Không thể tạo record liêm luật sớ vì thiếu giá trị "longsoId" và "shortUID"');
        }
        doc = await createNewLLS(longsoId, shortUID, config);
        // Logger.debug('doc created', doc);
    }
    return doc;
};


export const del = async (id) => {
    const doc = await deleteLLS(id);
    return doc;
};


export const loadPage = async (pageNum, pageSize) => {
    const { docs: results, total: count } = await loadLiemluatSoByPage(pageNum, pageSize);
    return { results, count };
};


export const loadLLSByLongsoId = async (longsoId) => {
    const dataLLS = await readByLongsoID(longsoId);
    if (!dataLLS) {
        throw new Error(`Liêm luật tương ứng với lòng sớ ${longsoId} không tồn tại`);
    }
    dataLLS.id = dataLLS._id;
    return dataLLS;
};

export const loadLLSByLongsoIds = async ({ longSoIds }) => {
    try {
        const tasks = longSoIds.map((longsoId) => loadLLSByLongsoId(longsoId));
        const result = await Promise.all(tasks);
        return result;
    } catch (error) {
        Logger.log(error);
        return error;
    }
};

/* 
 * CÁC HÀM SAU ĐƯỢC SINH ĐỂ TƯƠNG THÍCH VỚI CÁC ENDPOINT KHI BUILD TRÊN NỀN TẢNG ELECTRON 
 */

export const getLiemLuatSo = (pageSize, pageNum) => loadPage(pageNum, pageSize);


export const saveMutipleLiemLuatSo = async (requirements) => {
    const { templateData, config } = requirements;
    let ok = true;
    const saveLlsPromise = templateData.map(async (lls) => {
        const {
            shortUID, longso, id
        } = lls;
        const longsoId = longso ? longso.id : undefined;
        let docConfig;
        try {
            docConfig = await upsert(id, config, longsoId, shortUID);
        } catch (error) {
            ok = false;
            docConfig = {
                error: true,
                message: error.message
            };
        }
        return docConfig;
    });
    const result = await Promise.all(saveLlsPromise);
    if (ok) {
        return result;
    }
    const total = result.length;
    const totalErrors = result.filter(item => item.error).length;
    throw new Error(`Lưu được ${total - totalErrors}/${total} cấu hình, ${totalErrors} cấu hình có lỗi khi lưu`);
};


export const deleteLiemLuatSo = (llsData) => {
    const { id } = llsData;
    return del(id);
};


export const selectLiemLuatSo = (longsoId) => loadLLSByLongsoId(longsoId);
export const selectMutipleLiemLuatSo = (chonLiemLuatSoBody) => loadLLSByLongsoIds(chonLiemLuatSoBody);
