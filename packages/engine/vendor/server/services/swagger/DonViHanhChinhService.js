import { loadDvhcByPage, addNewDvhc, deleteDvhc, updateDvhc, countDvhc } from '../../utils/vlsresources';
import { loadDVHCByPage as getDVHCAtPage } from '../../models/DonViHanhChinh';
import commonUtils from '../../utils/common';

const handleDonviHanhChinh = (donviHanhChinh) => {
    const {
        _id, qn, nom, latestModified
    } = donviHanhChinh;
    return {
        id: _id, qn, nom, latestModified
    };
};

export const getDonViHanhChinh = async (pageSize, pageNum, conditions) => {
    // const [cacDonviHanhChinh, count] = await Promise.all([
    //     loadDvhcByPage(pageNum, pageSize).exec(),
    //     countDvhc()
    // ]);
    // const results = cacDonviHanhChinh.map(handleDonviHanhChinh);
    // return { results, count };
    const { docs, total: count } = await getDVHCAtPage(pageNum, pageSize, conditions);
    return {
        results: docs.map(handleDonviHanhChinh),
        count
    };
};

export const saveDonViHanhChinh = async (body) => {
    const {
        id,
        qn,
        nom,
    } = body;
    let newDvhc = null;
    const qnLowercase = qn ? qn.toLowerCase() : qn;
    if (id) {
        newDvhc = await updateDvhc(id, qnLowercase, nom);
    } else {
        newDvhc = await addNewDvhc(qnLowercase, nom);
    }
    if (newDvhc) {
        commonUtils.notifyDicsChanged({ dvhc: true });
    }
    return handleDonviHanhChinh(newDvhc);
};

export const deleteDonViHanhChinh = async (body) => {
    const { id, force } = body;
    let dvhc;
    if (force === true) {
        dvhc = await deleteDvhc(id).exec();
    } else {
        dvhc = await updateDvhc(id, undefined, undefined, false);
    }
    if (dvhc) {
        commonUtils.notifyDicsChanged({ dvhc: true });
    }
    return dvhc;
};
