import { loadXungHoByPage, addNew, update, remove as removeXungHo } from '../../models/XungHo';
import commonUtils from '../../utils/common';

const handleXungHo = (xungho) => {
    const {
        _id, qn, nom, xhType, latestModified
    } = xungho;
    return {
        id: _id, qn, nom, xhType, latestModified
    };
};

export const getXungHo = async (size, page, conditions) => {
    const { docs, total: count } = await loadXungHoByPage(page, size, conditions);
    return {
        results: docs.map(handleXungHo),
        count
    };
};


export const saveXungHo = async reqParams => {
    const {
        id,
        qn,
        nom,
        xhType
    } = reqParams;
    let xungho;
    if (id) {
        xungho = await update(id, qn, nom, xhType).exec();
    } else {
        xungho = await addNew(qn, nom, xhType);
    }
    if (xungho) {
        commonUtils.notifyDicsChanged({ xungho: true });
    }
    return handleXungHo(xungho);
};


export const deleteXungHo = async reqParams => {
    const { id, force } = reqParams;
    let xungho;
    if (force === true) {
        xungho = await removeXungHo(id).exec();
    } else {
        xungho = await update(id, undefined, undefined, undefined, undefined, false).exec();
    }
    if (xungho) {
        commonUtils.notifyDicsChanged({ xungho: true });
    }
    return xungho;
};
