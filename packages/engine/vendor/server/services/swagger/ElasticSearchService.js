import uniq from 'lodash/uniq';
import values from 'lodash/values';

import { searchDocument, searchCustomers as searchKhachHang } from '../../es';
import Logger from '../../utils/Logger';
import { getHoTen } from './HoTenService';
import { getDiaDiem } from './DiaDiemService';
import { getDonViHanhChinh } from './DonViHanhChinhService';
import { getTenMa } from './TenMaService';
import { getDonViMa } from './DonViMaService';
import { getTenKinh } from './TenKinhService';
import { getTuDien } from './TuDienService';
import { getNoiCung } from './NoiCungService';
import { getTuanCung } from './TuanCungService';
import { getXungHo } from './XungHoService';
import { getNguoiDungCung } from './NguoiDungCungService';
import { getPhapDanhThayCung } from './PhapDanhThayCungService';
import { getLongSo } from './LongSoService';
import { getBoSo } from './BoSoService';
import { getNgachSo } from './NgachSoService';
import { getListKhachHang, getListKhachHangById } from './KhachHangService';
import { loadTinChuByPage } from '../../models/TinChu';

export const search = async (searchParams) => {
    const {
        indexName, docType, payload, pageSize, pageNum, sort, conditions
    } = searchParams;
    try {
        let result = {};
        if (process.env.SEARCH_WITH_ES === 'true') {
            result = await searchDocument(indexName, docType, payload, pageSize, pageNum, sort);
        } else {
            Object.keys(conditions).forEach((key) => { conditions[key] = { $regex: new RegExp(`.*${conditions[key]}.*`, 'i') }; });
            let response = {};
            if (indexName === 'vlshoten') { //eslint-disable-line
                response = await getHoTen(pageSize, pageNum, conditions);
            } else if (indexName === 'vlsdiachi') {
                response = await getDiaDiem(pageSize, pageNum, conditions);
            } else if (indexName === 'vlsdvhc') {
                response = await getDonViHanhChinh(pageSize, pageNum, conditions);
            } else if (indexName === 'vlstenma') {
                response = await getTenMa(pageSize, pageNum, conditions);
            } else if (indexName === 'vlsdonvima') {
                response = await getDonViMa(pageSize, pageNum, conditions);
            } else if (indexName === 'vlskinhtritung') {
                response = await getTenKinh(pageSize, pageNum, conditions);
            } else if (indexName === 'vlsnomdict') {
                response = await getTuDien(pageSize, pageNum, conditions);
            } else if (indexName === 'vlsnoicung') {
                response = await getNoiCung(pageSize, pageNum, conditions);
            } else if (indexName === 'vlstuancung') {
                response = await getTuanCung(pageSize, pageNum, conditions);
            } else if (indexName === 'vlsxungho') {
                response = await getXungHo(pageSize, pageNum, conditions);
            } else if (indexName === 'vlsnguoidungcung') {
                response = await getNguoiDungCung(pageSize, pageNum, conditions);
            } else if (indexName === 'vlsthaycung') {
                response = await getPhapDanhThayCung(pageSize, pageNum, conditions);
            } else if (indexName === 'vlslongso') {
                response = await getLongSo(pageSize, pageNum, true, conditions);
            } else if (indexName === 'vlsboso') {
                response = await getBoSo(pageSize, pageNum, conditions);
            } else if (indexName === 'vlsngachso') {
                response = await getNgachSo(pageSize, pageNum, conditions);
            }
            result.count = response.count || 0;
            result.data = response.results || [];
        }
        return result;
    } catch (error) {
        Logger.error('Lỗi khi tìm kiếm với ES:', error);
        throw error;
    }
};

export const searchCustomers = async ({ searchOptions }) => {
    try {
        if (process.env.SEARCH_WITH_ES === 'true') {
            const result = await searchKhachHang(searchOptions);
            return result;
        }
        Object.keys(searchOptions).forEach((key) => {
            if (key === 'phone') {
                searchOptions.cellphone = { $regex: new RegExp(`.*${searchOptions[key]}.*`, 'i') };
                delete searchOptions.phone;
            } else if (key === 'ngayCung') {
                searchOptions.ngayDangKiCung = { $regex: new RegExp(`.*${searchOptions[key]}.*`, 'i') };
                delete searchOptions.ngayCung;
            } else if (key !== 'active') {
                searchOptions[key] = { $regex: new RegExp(`.*${searchOptions[key]}.*`, 'i') };
            }
        });
        let customers = [];
        let searchName = false;
        let familyIds = [];
        if (searchOptions.name) {
            searchName = true;
            const tinChu = await loadTinChuByPage(0, 20, { nameRaw: searchOptions.name });
            familyIds = (tinChu.docs || []).map((tc) => tc.hoGiaDinh.toString());
            customers = await getListKhachHangById(uniq(familyIds));
            delete searchOptions.name;
        }
        if (values(searchOptions).length > 1) { // Có trường active
            if (searchName) { // Nếu đã tìm theo tên thì các điều kiện khác như phone, address... sẽ chỉ tìm tiếp trên các kết quả của phần tìm theo tên bên trên
                searchOptions._id = { $in: familyIds };
            }
            const { results } = await getListKhachHang(10, 0, true, null, searchOptions);
            return results;
        }
        return customers;
    } catch (error) {
        Logger.error('Lỗi khi tìm kiếm với ES:', error);
        throw error;
    }
};
