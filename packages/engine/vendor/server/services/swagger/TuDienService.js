import { loadDicByPage, addNewDicEntry, deleteDicEntry, updateDicEntry, countDic } from '../../utils/vlsresources';
import { loadNomDictByPage as getNomDictAtPage } from '../../models/NomDict';
import commonUtils from '../../utils/common';

const handleTuDien = (tuDien) => {
    const {
        _id, qn, nom, meaning, latestModified
    } = tuDien;
    return {
        id: _id, qn, nom, meaning, latestModified
    };
};

export const getTuDien = async (pageSize, pageNum, conditions) => {
    // const [cacTuDien, count] = await Promise.all([
    //     loadDicByPage(pageNum, pageSize).exec(),
    //     countDic()
    // ]);
    // const results = cacTuDien.map(handleTuDien);
    // return { results, count };
    const { docs, total: count } = await getNomDictAtPage(pageNum, pageSize, conditions);
    return {
        results: docs.map(handleTuDien),
        count
    };
};

export const saveTuDien = async (body) => {
    const {
        id,
        meaning,
        qn,
        nom,
    } = body;
    let dic;
    const qnLowercase = qn ? qn.toLowerCase() : qn;
    if (id) {
        dic = await updateDicEntry(id, true, qnLowercase, nom, meaning);
    } else {
        dic = await addNewDicEntry(qnLowercase, nom, meaning);
    }
    if (dic) {
        commonUtils.notifyDicsChanged({ qnnomDic: true });
    }
    return handleTuDien(dic);
};

export const deleteTuDien = async (body) => {
    const { id, force } = body;
    let dic;
    if (force === true) {
        dic = await deleteDicEntry(id).exec();
    } else {
        dic = await updateDicEntry(id, false);
    }
    if (dic) {
        commonUtils.notifyDicsChanged({ qnnomDic: true });
    }
    return dic;
};
