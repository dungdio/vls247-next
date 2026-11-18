import compact from 'lodash/compact';
import { loadHotenByPage, addNewHoten, deleteHoten as xoaHoTen, updateHoten, countHoten } from '../../utils/vlsresources';
import { loadHotenByPage as getHotenAtPage } from '../../models/HoTen';
import commonUtils from '../../utils/common';

const handleHoTen = (hoTen) => {
    const {
        _id, qn, nom, htType, latestModified
    } = hoTen;
    return {
        id: _id, qn, nom, htType, latestModified
    };
};

export const getHoTen = async (pageSize, pageNum, conditions) => {
    // const [cacHoTen, count] = await Promise.all([
    //     loadHotenByPage(pageNum, pageSize).exec(),
    //     countHoten()
    // ]);
    // const results = cacHoTen.map(handleHoTen);
    // return { results, count };
    const { docs, total: count } = await getHotenAtPage(pageNum, pageSize, conditions);
    return {
        results: docs.map(handleHoTen),
        count
    };
};

export const saveHoTen = async (body) => {
    const {
        id,
        qn,
        nom,
        htType
    } = body;
    let hoten;
    if (id) {
        hoten = await updateHoten(id, qn, nom, htType);
    } else {
        hoten = await addNewHoten(qn, nom, htType);
    }
    if (hoten) {
        commonUtils.notifyDicsChanged({ hoten: true });
    }
    return handleHoTen(hoten);
};

export const saveMutipleHoTen = async (body) => {
    const { words } = body;
    const tasks = words.map(({ qn, nom, htType }) => addNewHoten(qn ? qn.toLowerCase() : qn, nom, htType).catch((error) => null));
    const result = compact(await Promise.all(tasks));
    if (result.length) commonUtils.notifyDicsChanged({ hoten: true });
    return result;
};

export const deleteHoTen = async (body) => {
    const { id, force } = body;
    let hoten;
    if (force === true) {
        hoten = await xoaHoTen(id).exec();
    } else {
        hoten = await updateHoten(id, undefined, undefined, undefined, false);
    }
    if (hoten) {
        commonUtils.notifyDicsChanged({ hoten: true });
    }
    return hoten;
};
