import { loadNoicungByPage, addNewNoicung, deleteNoicung, updateNoicung, countNoicung } from '../../utils/vlsresources';
import { loadNoicungByPage as getNoicungAtPage } from '../../models/NoiCung';
import commonUtils from '../../utils/common';

const handleNoiCung = (noiCung) => {
    const {
        _id, qn, nom, name, latestModified
    } = noiCung;
    return {
        id: _id, qn, nom, name, latestModified
    };
};

export const getNoiCung = async (pageSize, pageNum, conditions) => {
    // const [cacNoiCung, count] = await Promise.all([
    //     loadNoicungByPage(pageNum, pageSize).exec(),
    //     countNoicung()
    // ]);
    // const results = cacNoiCung.map(handleNoiCung);
    // return { results, count };
    const { docs, total: count } = await getNoicungAtPage(pageNum, pageSize, conditions);
    return {
        results: docs.map(handleNoiCung),
        count
    };
};

export const saveNoiCung = async (body) => {
    const {
        id,
        qn,
        nom,
        name
    } = body;
    let noicung;
    if (id) {
        noicung = await updateNoicung(id, qn, nom, name);
    } else {
        noicung = await addNewNoicung(qn, nom, name);
    }
    if (noicung) {
        commonUtils.notifyDicsChanged({ noicung: true });
    }
    return handleNoiCung(noicung);
};

export const deleteNoiCung = async (body) => {
    const { id, force } = body;
    let noicung;
    if (force === true) {
        noicung = await deleteNoicung(id).exec();
    } else {
        noicung = await updateNoicung(id, undefined, undefined, undefined, false);
    }
    if (noicung) {
        commonUtils.notifyDicsChanged({ noicung: true });
    }
    return noicung;
};
