import { loadDonvimaByPage, addNewDonvima, deleteDonvima, updateDonvima, countDonvima } from '../../utils/vlsresources';
import { loadDonvimaByPage as getDVMAtPage } from '../../models/DonViMa';
import commonUtils from '../../utils/common';

const handleDonViMa = (donViMa) => {
    const {
        _id, qn, nom, latestModified
    } = donViMa;
    return {
        id: _id, qn, nom, latestModified
    };
};

export const getDonViMa = async (pageSize, pageNum, conditions) => {
    // const [cacDonViMa, count] = await Promise.all([
    //     loadDonvimaByPage(pageNum, pageSize).exec(),
    //     countDonvima()
    // ]);
    // const results = cacDonViMa.map(handleDonViMa);
    // return { results, count };
    const { docs, total: count } = await getDVMAtPage(pageNum, pageSize, conditions);
    return {
        results: docs.map(handleDonViMa),
        count
    };
};

export const saveDonViMa = async (body) => {
    const {
        id,
        qn,
        nom
    } = body;
    let newDonViMa = null;
    if (id) {
        newDonViMa = await updateDonvima(id, qn, nom);
    } else {
        newDonViMa = await addNewDonvima(qn, nom);
    }
    if (newDonViMa) {
        commonUtils.notifyDicsChanged({ donvima: true });
    }
    return handleDonViMa(newDonViMa);
};

export const deleteDonViMa = async (body) => {
    const { id, force } = body;
    let dvma;
    if (force === true) {
        dvma = await deleteDonvima(id).exec();
    } else {
        dvma = await updateDonvima(id, undefined, undefined, false);
    }
    if (dvma) {
        commonUtils.notifyDicsChanged({ donvima: true });
    }
    return dvma;
};
