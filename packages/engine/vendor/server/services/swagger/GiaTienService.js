import compact from 'lodash/compact';
import flattenDeep from 'lodash/flattenDeep';
import { remove, shortcutUpdate, upsertGiaTien, readGtHasPopulation } from '../../models/GiaTien';
import { getTenQuocNgu, convertDiaChi } from '../../utils/common';
import { read as readCustomerById } from '../../models/KhachHang';

export const getDataById = async (newGiaTienId) => {
    const populatedGiaTien = await readGtHasPopulation(newGiaTienId);
    const { _id, printable, dateOfDeath } = populatedGiaTien;
    const [xungHoNom, tenNom, ngayMatNom, anTang] = await Promise.all([
        populatedGiaTien.translateXungho().catch(ex => ({ error: ex.message })),
        populatedGiaTien.translateProperName().catch(ex => ({ error: ex.message })),
        populatedGiaTien.translateDoD().catch(ex => ({ error: ex.message })),
        // populatedGiaTien.translateCacTienMa().catch(ex => ({ error: ex.message })),
        // populatedGiaTien.translateCacKinhTriTung().catch(ex => ({ error: ex.message })),
        populatedGiaTien.translateAnTang().catch(ex => ({ error: ex.message })),
    ]);
    const xungHoId = (!xungHoNom || xungHoNom.error) ? undefined : xungHoNom._id;
    const tenGiaTien = tenNom.error ? undefined : getTenQuocNgu(tenNom);
    // const cacTienMa = tienMaNom.error ? undefined : tienMaNom.map(getTienMa);
    // const cacKinhTriTung = tungKinhNom.error ? undefined : tungKinhNom.map(getKinhTung);
    return {
        id: _id,
        printable,
        xungHoId,
        tenGiaTien,
        ngayMat: dateOfDeath,
        // cacTienMa,
        // cacKinhTriTung,
        xungHoNom: xungHoNom || undefined,
        tenNom: tenNom.error ? tenNom : compact(flattenDeep(tenNom)),
        ngayMatNom: ngayMatNom || undefined,
        // tienMaNom,
        // tungKinhNom,
        anTang: (!anTang || anTang.error) ? (anTang || undefined) : convertDiaChi(anTang),
    };
};

const handleGiaTien = async (giaTien) => {
    const {
        id,
        printable,
        xungHoId = null,
        tenGiaTien,
        ngayMat = null,
        // cacTienMa,
        // cacKinhTriTung,
        anTang = null,
        anTangText,
        familyId,
    } = giaTien;

    const newGiaTienId = await upsertGiaTien(
        id,
        {
            hoGiaDinh: familyId,
            xungHo: xungHoId,
            properName: tenGiaTien,
            dateOfDeath: ngayMat,
            // cacTienMa,
            // cacKinhTriTung,
            anTang,
            anTangText,
            printable,
        }
    );
    return getDataById(newGiaTienId);
};

export const saveGiaTien = async (data) => {
    const listTinChu = [];
    for (let index = 0; index < data.length; index++) {
        listTinChu.push(await handleGiaTien(data[index])); //eslint-disable-line
    }
    return listTinChu;
};

export const deleteGiaTien = async (body) => {
    let delTasks;
    try {
        const { ids, force } = body;
        if (force === true) {
            delTasks = compact(ids.map(_id => (_id ? remove(_id).exec() : null)));
            // await remove(id).exec();
        } else {
            delTasks = compact(ids.map(_id => (_id ? shortcutUpdate(_id, { active: false }) : null)));
            // await shortcutUpdate(id, { active: false });
        }
        await Promise.all(delTasks);
        return true;
    } catch (error) {
        console.error(error);
        return false;
    }
};

export const getListGiaTienByFamilyId = async (familyId) => {
    // const khachHang = await readCustomerHasPopulation(familyId).exec();
    const khachHang = await readCustomerById(familyId)
        .select({
            cacGiaTien: 1,
        })
        .populate({
            path: 'cacGiaTien',
            match: { active: true },
            select: {
                _id: 1, latestModified: 1
            },
            // options: {
            //     sort: {
            //         printable: -1,
            //         latestModified: -1,
            //     }
            // }
        })
        .lean()
        .exec();
    const { cacGiaTien } = khachHang;
    return Promise.all(cacGiaTien.map(giaTien => getDataById(giaTien._id)));
};
