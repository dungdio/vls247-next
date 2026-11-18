import { loadNgachsoByPage, addNewNgachso, deleteNgachso, updateNgachso, countNgachso } from '../../utils/vlsresources';
import { loadNgachsoByPage as getNgachsoAtPage } from '../../models/NgachSo';
import commonUtils from '../../utils/common';

const handleNgachSo = (ngachSo) => {
    const {
        _id, qn, nom, nsName, nsType, nsDesc, latestModified
    } = ngachSo;
    return {
        id: _id, qn, nom, nsName, nsType, nsDesc, latestModified
    };
};

export const getNgachSo = async (pageSize, pageNum, conditions) => {
    // const [cacNgachSo, count] = await Promise.all([
    //     loadNgachsoByPage(pageNum, pageSize).exec(),
    //     countNgachso()
    // ]);
    // const results = cacNgachSo.map(handleNgachSo);
    // return { results, count };
    const { docs, total: count } = await getNgachsoAtPage(pageNum, pageSize, conditions);
    return {
        results: docs.map(handleNgachSo),
        count
    };
};

export const saveNgachSo = async (body) => {
    const {
        id,
        qn,
        nom,
        nsName,
        nsType,
        nsDesc
    } = body;
    let ngachso;
    let nsQn = qn;
    let nsNom = nom;
    // chuẩn hóa ngạch sớ
    if (nsQn) {
        nsQn = nsQn.replace(/\s+/g, ' ').trim();
    }
    if (nsNom) {
        nsNom = nsNom.replace(/\s+/g, ' ').trim();
    }
    if (id) {
        ngachso = await updateNgachso(id, nsQn, nsNom, true, nsType, nsName);
    } else {
        ngachso = await addNewNgachso(nsQn, nsNom, nsName, nsType, nsDesc);
    }
    if (ngachso) {
        commonUtils.notifyDicsChanged({ ngachso: true });
    }
    return handleNgachSo(ngachso);
};

export const deleteNgachSo = async (body) => {
    const { id, force } = body;
    let ngachso;
    if (force === true) {
        ngachso = await deleteNgachso(id).exec();
    } else {
        ngachso = await updateNgachso(id, undefined, undefined, false);
    }
    if (ngachso) {
        commonUtils.notifyDicsChanged({ ngachso: true });
    }
    return ngachso;
};
