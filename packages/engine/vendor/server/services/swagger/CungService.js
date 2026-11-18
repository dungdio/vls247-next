import { remove, shortcutUpdate, readTtcHasPopulation, upsertThongtinCung } from '../../models/ThongTinCung';
// import { readCustomerHasPopulation } from '../../utils/vlsresources';
import { getDataNgay } from '../../utils/common';
import { read as readCustomerById } from '../../models/KhachHang';

const getDataById = async (newCungId) => {
    const cungPopulated = await readTtcHasPopulation(newCungId).exec();
    const { _id } = cungPopulated;
    const [ngayCungNom, cacNgachSoNom, noiCungNom, gioCungNom] = await Promise.all([
        cungPopulated.translateNgayCungAL().catch(ex => ({ error: ex.message })),
        cungPopulated.translateCacNgachSo().catch(ex => ({ error: ex.message })),
        cungPopulated.translateNoiCung().catch(ex => ({ error: ex.message })),
        // cungPopulated.translateTuanCung().catch(ex => ({ error: ex.message })),
        cungPopulated.translateGioCung().catch(ex => ({ error: ex.message })),
    ]);
    let ngayCung = '';
    const { day, month, year } = ngayCungNom;
    if (day && month && year) {
        ngayCung = getDataNgay(ngayCungNom);
    }
    const cacNgachSo = cacNgachSoNom.error ? [] : cacNgachSoNom.map(nghachSo => nghachSo._id);
    const ngachSoChinhId = cacNgachSo[0];
    const ngachSoPhuId = cacNgachSo[1];
    // const tuanCungId = tuanCungNom._id || undefined;
    const noiCungId = noiCungNom._id || undefined;
    const gioCung = (gioCungNom && !gioCungNom.error) ? gioCungNom.qn : undefined;
    return {
        id: _id,
        ngayCung,
        ngachSoChinhId,
        ngachSoPhuId,
        // tuanCungId,
        noiCungId,
        gioCung,
        ngayCungNom: ngayCungNom || undefined,
        cacNgachSoNom,
        noiCungNom: noiCungNom || undefined,
        // tuanCungNom,
        gioCungNom: gioCungNom || undefined
    };
};

const handleCung = async (cung) => {
    const {
        id,
        noiCungId,
        // tuanCungId,
        gioCung = null,
        ngayCung,
        familyId,
        ngachSoChinhId = null,
        ngachSoPhuId = null,
    } = cung;
    const [yyyy, mm, dd] = ngayCung.split('-');
    const ngayCungDB = {
        d: dd, m: mm, y: yyyy
    };
    const newCungId = await upsertThongtinCung(id, {
        noiCung: noiCungId,
        // tuanCung: tuanCungId,
        hoGiaDinh: familyId,
        ngayCungAL: ngayCungDB,
        cacNgachSo: [ngachSoChinhId, ngachSoPhuId],
        gioCung,
    });
    return getDataById(newCungId);
};

export const saveCung = async (data) => {
    const listTinChu = [];
    for (let index = 0; index < data.length; index++) {
        listTinChu.push(await handleCung(data[index])); //eslint-disable-line
    }
    return listTinChu;
};

export const deleteCung = async (body) => {
    try {
        const { id, force } = body;
        if (force === true) {
            await remove(id).exec();
        } else {
            await shortcutUpdate(id, { active: false });
        }
        return true;
    } catch (error) {
        console.error(error);
        return false;
    }
};

export const getListCungByFamilyId = async (familyId) => {
    // const khachHang = await readCustomerHasPopulation(familyId).exec();
    const khachHang = await readCustomerById(familyId)
        .select({
            cacThongtinCung: 1,
        })
        .populate({
            path: 'cacThongtinCung',
            match: { active: true },
            select: {
                _id: 1, latestModified: 1
            },
            // options: {
            //     sort: {
            //         latestModified: -1,
            //     }
            // }
        })
        .lean()
        .exec();
    const { cacThongtinCung } = khachHang;
    const results = await Promise.all(cacThongtinCung.map(diaChi => getDataById(diaChi._id)));
    return results[0] ? [results[0]] : [];
};
