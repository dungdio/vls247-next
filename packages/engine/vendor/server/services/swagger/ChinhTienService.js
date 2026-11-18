import compact from 'lodash/compact';
import flattenDeep from 'lodash/flattenDeep';
import { remove, shortcutUpdate, upsertChinhTien, readCtHasPopulation } from '../../models/ChinhTien';
import { getTenQuocNgu, convertDiaChi } from '../../utils/common';
import { read as readCustomerById } from '../../models/KhachHang';

const getDataById = async (newChinhTienId) => {
    const populatedChinhTien = await readCtHasPopulation(newChinhTienId);
    const { _id } = populatedChinhTien;
    const [
        nguoiDungCungNom, xungHoNom, tenNom, tuanCungNom, anTang, namSinhNom,
        namMatNom, gioMatNom, gioiTinhNom, thangMatNom, ngayMatNom
    ] = await Promise.all([
        populatedChinhTien.translateNDC().catch(ex => ({ error: ex.message })),
        populatedChinhTien.translateXungho().catch(ex => ({ error: ex.message })),
        populatedChinhTien.translateProperName().catch(ex => ({ error: ex.message })),
        populatedChinhTien.translateTuanCung().catch(ex => ({ error: ex.message })),
        // populatedChinhTien.translateCacTienMa().catch(ex => ({ error: ex.message })),
        // populatedChinhTien.translateCacKinhTriTung().catch(ex => ({ error: ex.message })),
        populatedChinhTien.translateAnTang().catch(ex => ({ error: ex.message })),
        populatedChinhTien.translateYoB().catch(ex => ({ error: ex.message })),
        populatedChinhTien.translateYoD().catch(ex => ({ error: ex.message })),
        populatedChinhTien.translateHoD().catch(ex => ({ error: ex.message })),
        populatedChinhTien.translateGender().catch(ex => ({ error: ex.message })),
        populatedChinhTien.translateMoD().catch(ex => ({ error: ex.message })),
        populatedChinhTien.translateDoD().catch(ex => ({ error: ex.message })),
    ]);
    const nguoiDungCungId = (!nguoiDungCungNom || nguoiDungCungNom.error) ? undefined : nguoiDungCungNom._id;
    const xungHoId = xungHoNom._id || undefined;
    const tenChinhTien = tenNom.error ? undefined : getTenQuocNgu(tenNom);
    const yearOfBirth = namSinhNom.error ? undefined : namSinhNom.name;
    const yearOfDeath = namMatNom.error ? undefined : namMatNom.name;
    const hourOfDeath = (!gioMatNom || gioMatNom.error) ? undefined : gioMatNom.qn;
    const tuanCungId = tuanCungNom._id || undefined;
    // const cacTienMa = tienMaNom.error ? undefined : tienMaNom.map(getTienMa);
    // const cacKinhTriTung = tungKinhNom.error ? undefined : tungKinhNom.map(getKinhTung);
    const genderId = gioiTinhNom._id || undefined;
    const monthOfDeath = (!thangMatNom || thangMatNom.error) ? undefined : thangMatNom.name;
    const dayOfDeath = (!ngayMatNom || ngayMatNom.error) ? undefined : ngayMatNom.name;
    return {
        id: _id,
        xungHoId,
        tenChinhTien,
        nguoiDungCungId,
        yearOfBirth,
        genderId,
        yearOfDeath,
        monthOfDeath,
        dayOfDeath,
        hourOfDeath,
        tuanCungId,
        // cacTienMa,
        // cacKinhTriTung,
        nguoiDungCungNom: nguoiDungCungNom || undefined,
        xungHoNom: xungHoNom || undefined,
        tenNom: tenNom.error ? tenNom : compact(flattenDeep(tenNom)),
        tuanCungNom: tuanCungNom || undefined,
        // tienMaNom,
        // tungKinhNom,
        anTang: anTang.error ? anTang : convertDiaChi(anTang),
        namSinhNom: namSinhNom || undefined,
        gioiTinhNom: gioiTinhNom || undefined,
        namMatNom: namMatNom || undefined,
        gioMatNom: gioMatNom || undefined,
        ngayMatNom: ngayMatNom || undefined,
        thangMatNom: thangMatNom || undefined,
    };
};

const handleChinhTien = async (chinhTien) => {
    const {
        id,
        nguoiDungCungId = null,
        xungHoId,
        tenChinhTien,
        yearOfBirth,
        genderId,
        yearOfDeath,
        monthOfDeath = null,
        dayOfDeath = null,
        hourOfDeath = null,
        tuanCungId,
        // cacTienMa,
        // cacKinhTriTung,
        anTang,
        anTangText,
        familyId,
    } = chinhTien;
    const newChinhTienId = await upsertChinhTien(
        id,
        {
            hoGiaDinh: familyId,
            nguoiDungCung: nguoiDungCungId,
            xungHo: xungHoId,
            properName: tenChinhTien,
            tuanCung: tuanCungId,
            yearOfBirth,
            gender: genderId,
            yearOfDeath,
            monthOfDeath,
            dayOfDeath,
            hourOfDeath,
            // cacTienMa,
            // cacKinhTriTung,
            anTang,
            anTangText,
        }
    );
    return getDataById(newChinhTienId);
};

export const saveChinhTien = async (data) => {
    const listTinChu = [];
    for (let index = 0; index < data.length; index++) {
        listTinChu.push(await handleChinhTien(data[index])); //eslint-disable-line
    }
    return listTinChu;
};

export const deleteChinhTien = async (body) => {
    try {
        const { id, force } = body;
        if (force === true) {
            await remove(id).exec();
        } else {
            await shortcutUpdate(id, { active: false });
        }
        return true;
    } catch (error) {
        return false;
    }
};

export const getListChinhTienByFamilyId = async (familyId) => {
    // const khachHang = await readCustomerHasPopulation(familyId).exec();
    const khachHang = await readCustomerById(familyId)
        .select({
            cacChinhTien: 1,
        })
        .populate({
            path: 'cacChinhTien',
            match: { active: true },
            select: {
                _id: 1, latestModified: 1
            },
            options: {
                sort: {
                    latestModified: -1,
                }
            }
        })
        .lean()
        .exec();
    const { cacChinhTien } = khachHang;
    const results = await Promise.all(cacChinhTien.map(chinhTien => getDataById(chinhTien._id)));
    return results[0] ? [results[0]] : [];
};
