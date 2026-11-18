/**
 * Service cập nhật từ điển địa chỉ
 */
import { loadDiadiemByPage, addNewDiadiem, deleteDiadiem, updateDiadiem, countDiadiem } from '../../utils/vlsresources';
import { loadDiadiemByPage as getDiadiemAtPage } from '../../models/DiaChi';
import commonUtils from '../../utils/common';

const handleDiaDiem = (diaDiem) => {
    const {
        _id, qn, nom, origin, active, dcType, latestModified
    } = diaDiem;
    return {
        id: _id, qn, nom, origin, active, dcType, latestModified
    };
};

export const getDiaDiem = async (pageSize, pageNum, conditions) => {
    // const [cacDiaDiem, count] = await Promise.all([
    //     loadDiadiemByPage(pageNum, pageSize).exec(),
    //     countDiadiem()
    // ]);
    // const results = cacDiaDiem.map(handleDiaDiem);
    // return { results, count };
    const { docs, total: count } = await getDiadiemAtPage(pageNum, pageSize, conditions);
    return {
        results: docs.map(handleDiaDiem),
        count
    };
};

export const saveDiaDiem = async (body) => {
    const {
        id,
        qn,
        nom,
        dvhcId
    } = body;
    let newDiaDiem = null;
    const qnLowercase = qn ? qn.toLowerCase() : qn;
    if (id) {
        newDiaDiem = await updateDiadiem(id, qnLowercase, nom, dvhcId);
    } else {
        newDiaDiem = await addNewDiadiem(qnLowercase, nom, dvhcId);
    }
    if (newDiaDiem) {
        commonUtils.notifyDicsChanged({ diachi: true });
    }
    return handleDiaDiem(newDiaDiem);
};

export const deleteDiaDiem = async (body) => {
    try {
        const { id, force } = body;
        if (force === true) {
            await deleteDiadiem(id).exec();
        } else {
            await updateDiadiem(id, undefined, undefined, undefined, false);
        }
        commonUtils.notifyDicsChanged({ diachi: true });
        return true;
    } catch (error) {
        console.error(error);
        return false;
    }
};
