import { loadTenmaByPage, addNewTenma, deleteTenma, updateTenma, countTenma } from '../../utils/vlsresources';
import { loadTenmaByPage as getTenmaAtPage } from '../../models/TenMa';
import commonUtils from '../../utils/common';

const handleTenMa = (tenMa) => {
    const {
        _id, qn, nom, latestModified
    } = tenMa;
    return {
        id: _id, qn, nom, latestModified
    };
};

export const getTenMa = async (pageSize, pageNum, conditions) => {
    // const [cacTenMa, count] = await Promise.all([
    //     loadTenmaByPage(pageNum, pageSize).exec(),
    //     countTenma()
    // ]);
    // const results = cacTenMa.map(handleTenMa);
    // return { results, count };
    const { docs, total: count } = await getTenmaAtPage(pageNum, pageSize, conditions);
    return {
        results: docs.map(handleTenMa),
        count
    };
};

export const saveTenMa = async (body) => {
    const {
        id,
        qn,
        nom
    } = body;
    let tenma;
    if (id) {
        tenma = await updateTenma(id, qn, nom);
    } else {
        tenma = await addNewTenma(qn, nom);
    }
    if (tenma) {
        commonUtils.notifyDicsChanged({ tenma: true });
    }
    return handleTenMa(tenma);
};

export const deleteTenMa = async (body) => {
    const { id, force } = body;
    let tenma;
    if (force === true) {
        tenma = await deleteTenma(id).exec();
    } else {
        tenma = await updateTenma(id, undefined, undefined, false);
    }
    if (tenma) {
        commonUtils.notifyDicsChanged({ tenma: true });
    }
    return tenma;
};
