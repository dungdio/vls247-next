import flattenDeep from 'lodash/flattenDeep';
import compact from 'lodash/compact';
import flatten from 'lodash/flatten';
import isNil from 'lodash/isNil';
import { remove, shortcutUpdate, readWithXHGT, upsertTinChu } from '../../models/TinChu';
import { getTenQuocNgu, convertTranlatedText } from '../../utils/common';
import { read as readCustomerById } from '../../models/KhachHang';


const translatePhapDanhTinChu = async (populatedTinChu, phapDanh) => {
    if (!phapDanh) return undefined;
    try {
        const phapDanh = await populatedTinChu.translatePhapDanh();
        // return convertTranlatedText(phapDanh);
        return flatten(compact(phapDanh));
    } catch (error) {
        return { error: error.message };
    }
};

const translateTuoiChuocTinChu = async (populatedTinChu, tuoiChuoc) => {
    if (!tuoiChuoc) return undefined;
    try {
        const { nom, hanviet } = await populatedTinChu.translateTuoiChuoc();
        return { qn: hanviet, nom };
    } catch (error) {
        return { error: error.message };
    }
};

export const getDataById = async (tinChuId) => {
    const populatedTinChu = await readWithXHGT(tinChuId).exec();
    const {
        _id, hoh, dob, printable, vaiTro, tuoiChuoc, phapDanh
    } = populatedTinChu;
    const [xungHoNom, gioiTinhNom, phapDanhNom, sao, han, batQuai, tenNom, namAm, tuoiAm, ngachSo, tuoiChuocNom] = await Promise.all([
        populatedTinChu.translateXungHo().catch(ex => ({ error: ex.message })),
        populatedTinChu.translateGender().catch(ex => ({ error: ex.message })),
        translatePhapDanhTinChu(populatedTinChu, phapDanh),
        populatedTinChu.translateSao().catch(ex => ({ error: ex.message })),
        populatedTinChu.translateVanHan().catch(ex => ({ error: ex.message })),
        populatedTinChu.translateCungMenh().catch(ex => ({ error: ex.message })),
        populatedTinChu.translateProperName().catch(ex => ({ error: ex.message })),
        populatedTinChu.canChiYearOfBirth(),
        populatedTinChu.age(true),
        populatedTinChu.translateNgachSo().catch(ex => ({ error: ex.message })),
        translateTuoiChuocTinChu(populatedTinChu, tuoiChuoc),
    ]);
    const properName = tenNom.error ? undefined : getTenQuocNgu(tenNom);
    const xungHoId = (xungHoNom && !xungHoNom.error) ? xungHoNom._id : undefined;
    const genderId = (gioiTinhNom && !gioiTinhNom.error) ? gioiTinhNom._id : undefined;
    return {
        id: _id,
        properName,
        xungHoId,
        genderId,
        xungHoNom,
        gioiTinhNom,
        phapDanhNom,
        sao: sao || undefined,
        han: han || undefined,
        batQuai: batQuai || undefined,
        tenNom: tenNom.error ? tenNom : compact(flattenDeep(tenNom)),
        namAm: namAm || undefined,
        tuoiAm: tuoiAm || undefined,
        hoh,
        dob: dob || undefined,
        vaiTro: vaiTro || undefined,
        tuoiChuoc: tuoiChuoc || undefined,
        tuoiChuocNom: tuoiChuocNom || undefined,
        ngachSoRieng: ngachSo || undefined,
        printable
    };
};
const getGiaQuyenByFamilyId = async (familyId) => {
    const khachHang = await readCustomerById(familyId)
        .select({
            giaQuyen: 1,
        })
        .populate({
            path: 'giaQuyen',
            match: { active: true },
            select: {
                _id: 1, latestModified: 1
            },
            // options: {
            //     sort: {
            //         hoh: -1,
            //         printable: -1,
            //         latestModified: 1,
            //     }
            // }
        })
        .lean()
        .exec();
    const { giaQuyen } = khachHang;
    return giaQuyen;
};

const handleTinChu = async (tinChu) => {
    const {
        id,
        printable,
        hoh,
        properName,
        xungHoId = null,
        genderId = null,
        dob = null,
        phapDanh = null,
        vaiTro = null,
        tuoiChuoc = 0,
        familyId,
        ngachSoRieng = null,
        active,
    } = tinChu;
    // let dbdob;
    // if (dob) {
    //     const [yyyy, mm, dd] = dob.split('-');
    //     dbdob = `${dd}-${mm}-${yyyy}`;
    // }
    if (hoh === true) {
        const giaQuyen = await getGiaQuyenByFamilyId(familyId);
        await Promise.all(giaQuyen.map(tinChu => {
            if (tinChu._id !== id) {
                return upsertTinChu(tinChu._id, { hoh: false });
            }
            return Promise.resolve();
        }));
    }
    const payload = {
        printable,
        hoh,
        properName,
        gender: genderId,
        dob,
        phapDanh,
        hoGiaDinh: familyId,
        xungHo: xungHoId,
        active,
        vaiTro: vaiTro !== undefined ? vaiTro : undefined,
        tuoiChuoc: isNil(tuoiChuoc) ? undefined : tuoiChuoc,
        ngachSoRieng: ngachSoRieng === '' ? undefined : ngachSoRieng,
    };
    const newTinChuId = await upsertTinChu(id, payload);
    return getDataById(newTinChuId);
};

export const saveTinChu = async (data = []) => {
    const listTinChu = [];
    for (let index = 0; index < data.length; index++) {
        listTinChu.push(await handleTinChu(data[index])); //eslint-disable-line
    }
    return listTinChu;
};

export const deleteTinChu = async (body) => {
    try {
        const { ids, force } = body;
        if (force === true) {
            const deletionPromises = ids.map(id => remove(id).exec());
            await Promise.all(deletionPromises);
        } else {
            const deletionPromises = ids.map(id => shortcutUpdate(id, { active: false }));
            await Promise.all(deletionPromises);
        }
        return true;
    } catch (error) {
        console.error(error);
        return false;
    }
};

export const getListTinChuByFamilyId = async (familyId) => {
    // const khachHang = await readCustomerHasPopulation(familyId).exec();
    const giaQuyen = await getGiaQuyenByFamilyId(familyId);
    return Promise.all(giaQuyen.map(tinChu => getDataById(tinChu._id)));
};
