import { loadTuanCungByPage, addNew, update, remove as removeTuanCung } from '../../models/TuanCung';
import commonUtils from '../../utils/common';

const handleTuanCung = (ndc) => {
    const {
        _id, qn, nom, latestModified
    } = ndc;
    return {
        id: _id, qn, nom, latestModified
    };
};

export const getTuanCung = async (size, page, conditions) => {
    const { docs, total: count } = await loadTuanCungByPage(page, size, conditions);
    return {
        results: docs.map(handleTuanCung),
        count
    };
};


export const saveTuanCung = async reqParams => {
    const {
        id,
        qn,
        nom,
    } = reqParams;
    let tuancung;
    if (id) {
        tuancung = await update(id, qn, nom).exec();
    } else {
        tuancung = await addNew(qn, nom);
    }
    if (tuancung) {
        commonUtils.notifyDicsChanged({ tuancung: true });
    }
    return handleTuanCung(tuancung);
};


export const deleteTuanCung = async reqParams => {
    const { id, force } = reqParams;
    let tuancung;
    if (force === true) {
        tuancung = await removeTuanCung(id).exec();
    } else {
        tuancung = await update(id, undefined, undefined, undefined, false).exec();
    }
    if (tuancung) {
        commonUtils.notifyDicsChanged({ tuancung: true });
    }
    return tuancung;
};
