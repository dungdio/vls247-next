import { loadNguoiDungCungByPage, addNew, update, remove as removeNDC } from '../../models/NguoiDungCung';
import commonUtils from '../../utils/common';

const handleNDC = (ndc) => {
    const {
        _id, qn, nom, name, latestModified
    } = ndc;
    return {
        id: _id, qn, nom, name, latestModified
    };
};

export const getNguoiDungCung = async (size, page, conditions) => {
    const { docs, total: count } = await loadNguoiDungCungByPage(page, size, conditions);
    return {
        results: docs.map(handleNDC),
        count
    };
};


export const saveNguoiDungCung = async reqParams => {
    const {
        id,
        qn,
        nom,
        name
    } = reqParams;
    let nguoidungcung;
    if (id) {
        nguoidungcung = await update(id, qn, nom, name).exec();
    } else {
        nguoidungcung = await addNew(qn, nom, name);
    }
    if (nguoidungcung) {
        commonUtils.notifyDicsChanged({ nguoidungcung: true });
    }
    return handleNDC(nguoidungcung);
};


export const deleteNguoiDungCung = async reqParams => {
    const { id, force } = reqParams;
    let ndc;
    if (force === true) {
        ndc = await removeNDC(id).exec();
    } else {
        ndc = await update(id, undefined, undefined, undefined, undefined, false).exec();
    }
    if (ndc) {
        commonUtils.notifyDicsChanged({ nguoidungcung: true });
    }
    return ndc;
};
