import { loadKinhtritungByPage, addKinhtritung, deleteKinhtritung, updateKinhtritung, countKinhtritung } from '../../utils/vlsresources';
import { loadKinhtritungByPage as getKTTAtPage } from '../../models/KinhTriTung';
import commonUtils from '../../utils/common';

const handleTenKinh = (tenKinh) => {
    const {
        _id, qn, nom, latestModified
    } = tenKinh;
    return {
        id: _id, qn, nom, latestModified
    };
};

export const getTenKinh = async (pageSize, pageNum, conditions) => {
    // const [cacTenKinh, count] = await Promise.all([
    //     loadKinhtritungByPage(pageNum, pageSize).exec(),
    //     countKinhtritung()
    // ]);
    // const results = cacTenKinh.map(handleTenKinh);
    // return { results, count };
    const { docs, total: count } = await getKTTAtPage(pageNum, pageSize, conditions);
    return {
        results: docs.map(handleTenKinh),
        count
    };
};

export const saveTenKinh = async (body) => {
    const {
        id,
        qn,
        nom
    } = body;
    let ktt;
    if (id) {
        ktt = await updateKinhtritung(id, qn, nom);
    } else {
        ktt = await addKinhtritung(qn, nom);
    }
    if (ktt) {
        commonUtils.notifyDicsChanged({ kinhtritung: true });
    }
    return handleTenKinh(ktt);
};

export const deleteTenKinh = async (body) => {
    const { id, force } = body;
    let ktt;
    if (force === true) {
        ktt = await deleteKinhtritung(id).exec();
    } else {
        ktt = await updateKinhtritung(id, undefined, undefined, false);
    }
    if (ktt) {
        commonUtils.notifyDicsChanged({ kinhtritung: true });
    }
    return ktt;
};
