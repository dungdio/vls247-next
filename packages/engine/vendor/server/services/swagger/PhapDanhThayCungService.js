import {
    update as updatePhapDanh,
    addNew as addNewPhapDanh,
    remove as deletePhapDanh,
    loadPhapDanhThayCungByPage as getPhapDanhThayCungAtPage
} from '../../models/PhapDanhThayCung';
import commonUtils from '../../utils/common';

const handlePhapDanhThayCung = (phapdanh) => {
    const {
        _id, qn, nom, latestModified
    } = phapdanh;
    return {
        id: _id, qn, nom, latestModified
    };
};

export const getPhapDanhThayCung = async (pageSize, pageNum, conditions) => {
    const { docs, total: count } = await getPhapDanhThayCungAtPage(pageNum, pageSize, conditions);
    return {
        results: docs.map(handlePhapDanhThayCung),
        count
    };
};

export const savePhapDanhThayCung = async (body) => {
    const {
        id,
        qn,
        nom,
    } = body;
    let phapdanh;
    if (id) {
        phapdanh = await updatePhapDanh(id, qn, nom).exec();
    } else {
        phapdanh = await addNewPhapDanh(qn, nom, 'customize');
    }
    if (phapdanh) {
        commonUtils.notifyDicsChanged({ pdtc: true });
    }
    return handlePhapDanhThayCung(phapdanh);
};

export const deletePhapDanhThayCung = async (body) => {
    const { id, force } = body;
    let phapdanh;
    if (force === true) {
        phapdanh = await deletePhapDanh(id).exec();
    } else {
        phapdanh = await updatePhapDanh(id, undefined, undefined, undefined, false);
    }
    if (phapdanh) {
        commonUtils.notifyDicsChanged({ pdtc: true });
    }
    return phapdanh;
};
