/**
 * Service Địa chỉ Cúng
 */
import zip from 'lodash/zip';
import compact from 'lodash/compact';
import { remove, update, upsertDiaChi, readDccHasPopulation } from '../../models/DiaChiCung';
import Translator from '../../translator/general';
import { convertDiaChi } from '../../utils/common';
import SuggestDiaChi from '../../utils/address_suggestion';
import { read as readCustomerById } from '../../models/KhachHang';
import Logger from '../../utils/Logger';
import { loadSettings } from '../../models/SettingsSo';

const getDiaChiById = async (id) => {
    const thongTinDiaChi = await readDccHasPopulation(id).exec().catch(ex => ({ error: ex.message }));
    if (thongTinDiaChi) {
        const { isTranslateNumber = false } = await loadSettings();
        const [diaChi, yNgheTrans] = await Promise.all([
            thongTinDiaChi.translateAddress('nom', isTranslateNumber).catch(ex => ({ error: ex.message })),
            thongTinDiaChi.translateYNghe().catch(ex => ({ error: ex.message })),
        ]);
        const { qn: yNghe, nom: yNgheNom } = (yNgheTrans[0] || {});
        const dc = convertDiaChi(diaChi);
        return {
            id,
            diaChi: dc,
            yNghe,
            yNgheNom,
        };
    }
    return null;
};

const handleDiaChi = async (diaChiObj) => {
    // common.string2null(diaChi);
    const {
        id,
        diaChi,
        familyId,
        yNgheId,
        active
    } = diaChiObj;
    // Logger.error('here =>', diaChi);
    const diaChiId = await upsertDiaChi(
        id,
        diaChi,
        yNgheId,
        familyId,
        active
    );
    return getDiaChiById(diaChiId);
};

export const saveDiaChi = async (data) => {
    const { addressData = [], familyId } = data;
    const listDiaChi = [];
    const rowIndices = [];
    for (let index = 0; index < addressData.length; index++) {
        rowIndices[index] = [];
        const diaChi = addressData[index];
        diaChi.diaChi = (diaChi.diaChi || []).filter((dc) => dc.diaChi);
        diaChi.diaChi.forEach(({ rowIndex }) => {
            rowIndices[index].push(rowIndex);
        });
        diaChi.familyId = familyId;
        const savedDiaChi = await handleDiaChi(diaChi); //eslint-disable-line
        listDiaChi.push(savedDiaChi);
        SuggestDiaChi.addNewAddress(savedDiaChi);
    }
    // Logger.debug('các địa chỉ đã được lưu vào db', inspect(listDiaChi, false, null));
    // map lại rowIndcies
    zip(rowIndices, listDiaChi).map(([indices, items]) => {
        const itemDC = items.diaChi;
        for (let i = 0; i < itemDC.length; i++) {
            const element = itemDC[i];
            element.rowIndex = indices[i];
        }
        return items;
    });
    return listDiaChi;
};

export const deleteDiaChi = async (body) => {
    try {
        const { id, force } = body;
        if (force === true) {
            await remove(id).exec();
        } else {
            await update(id, undefined, undefined, undefined, false);
        }
        return true;
    } catch (error) {
        console.error(error);
        return false;
    }
};


export const getListDiaChiByFamilyId = async (familyId) => {
    // const khachHang = await readCustomerHasPopulation(familyId).exec();
    const khachHang = await readCustomerById(familyId)
        .select({
            cacDiaChiCung: 1,
        })
        .populate({
            path: 'cacDiaChiCung',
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
    const { cacDiaChiCung } = khachHang;
    // console.log(inspect(cacDiaChiCung, false, null));
    const allAddresses = await Promise.all(cacDiaChiCung.map(diaChi => getDiaChiById(diaChi._id)));
    return compact(allAddresses);
};

export const getSuggestDiaChi = async (diaChis) => {
    const diachi = await SuggestDiaChi.suggest(diaChis.filter((dc) => dc.diaChi));
    // Logger.error('diachi', diachi);
    // Logger.error(' convertDiaChi(diachi)', convertDiaChi(diachi));
    if (diachi) return convertDiaChi(diachi);
    return null;
};


export const translateAddress = async (diaChis) => {
    // Logger.error('translate address', diaChis);
    if (diaChis && diaChis.length > 0) {
        diaChis = diaChis.filter((dc) => dc.diaChi);
        const rowIndices = diaChis.map(({ rowIndex }) => rowIndex);
        const addressPairs = diaChis.map((item) => {
            const { dvhc, diaChi } = item;
            return [dvhc, diaChi];
        });
        const res = await Translator.instance.translateAddress(addressPairs);
        // Logger.error('translate address suggestion', res);
        if (res) {
            return convertDiaChi(res).map((item, idx) => {
                item.rowIndex = rowIndices[idx];
                return item;
            });
        }
    }
    return null;
};
