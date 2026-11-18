import {
    loadLongsoByPage, addLongso, removeLongso, countTotalLongso,
    addLongsoToCacBoSo,
    removeLongsoFromCacBoSo,
    readLongsoHasPopulation
} from '../../utils/vlsresources';
import {
    shortcutUpdate as shortcutUpdateLongSo,
    loadLongsoByPage as getLongsoAtPage
} from '../../models/LongSo';
import Logger from '../../utils/Logger';

const handleLongSo = (longSo) => {
    const {
        _id, name, description, template, placeholders, lang, verified, kind,
    } = longSo;
    return {
        id: _id, name, description, template, placeholders, lang, verified, kind,
    };
};

export const handleGetPageLongSo = (longSo) => {
    const {
        _id, name, lang, verified, latestModified, kind, shortUID,
    } = longSo;
    return {
        id: _id, name, lang, verified, latestModified, kind, shortUID
    };
};

export const getLongSo = async (pageSize, pageNum, active, conditions) => {
    // const [cacLongSo, count] = await Promise.all([
    //     loadLongsoByPage(pageNum, pageSize).exec(),
    //     countTotalLongso()
    // ]);
    // const results = cacLongSo.map(handleGetPageLongSo);
    // return { results, count };
    const { docs: results, total: count } = await getLongsoAtPage(pageNum, pageSize, active, conditions);
    return { results, count };
};

export const saveLongSo = async (body) => {
    const {
        id,
        name, description, template, placeholders, lang, verified, kind, active = true,
    } = body;
    // console.log(body);
    let newLongSo = null;
    const jsonTemplate = template ? JSON.parse(template) : undefined;
    const placeholdersList = placeholders ? placeholders.split(',') : undefined;
    if (id) {
        newLongSo = await shortcutUpdateLongSo(id, {
            name,
            description,
            template: jsonTemplate,
            placeholders: placeholdersList,
            lang,
            verified,
            kind,
            active
        }).exec();
    } else {
        newLongSo = await addLongso(name, description, jsonTemplate, placeholdersList, lang, kind);
    }
    return handleLongSo(newLongSo);
};

export const updateLongSo = async (body) => {
    const { data } = body;
    const tasks = data.map((longSoData) => saveLongSo(longSoData));
    return Promise.all(tasks);
};

export const deleteLongSo = async (body) => {
    try {
        const { id, force } = body;
        if (force === true) {
            await removeLongso(id).exec();
        } else {
            await shortcutUpdateLongSo(id, { active: false }).exec();
        }
        return true;
    } catch (error) {
        // console.error(error);
        return false;
    }
};

export const themLongSoVaoCacBoSo = async (body) => {
    try {
        const { longSoId, boSoIds } = body;
        return addLongsoToCacBoSo(longSoId, ...boSoIds);
    } catch (error) {
        // console.error(error);
        Logger.error(error);
        return false;
    }
};

export const xoaLongSoTuCacBoSo = async (body) => {
    try {
        const { longSoId, boSoIds } = body;
        return removeLongsoFromCacBoSo(longSoId, ...boSoIds);
    } catch (error) {
        // console.error(error);
        Logger.error(error);
        return false;
    }
};

export const getLongSoById = async (longSoId) => handleLongSo(await readLongsoHasPopulation(longSoId).exec());
