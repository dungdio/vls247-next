/*
 * Sinh tự động từ models/DiaChiCung.js bằng scripts/dev/extract-methods.mjs.
 * Bản thuần (plain-data) của các schema method: tham số đầu là `doc` — object thường,
 * có thể là kết quả JSON round-trip, KHÔNG cần Mongoose Document.
 * Không sửa tay: sửa model rồi chạy lại script.
 */
import { isObjectRef, toPlain } from '../helpers';
import pickBy from 'lodash/pickBy';
import compact from 'lodash/compact';
import isNaN from 'lodash/isNaN';
import isNil from 'lodash/isNil';
import isUndefined from 'lodash/isUndefined';
import unionWith from 'lodash/unionWith';
import filter from 'lodash/filter';
import {
    read as readHoGiaDinh,
    shortcutUpdate as updateHoGiaDinh
} from '../../models/KhachHang';
import {
    // addNew as addToDiachiDic,
    // update as updateDiachiDic,
    autoHandlingDiaChiChanged,
    getReadableDiaChi,
} from '../../models/DiaChi';
import {
    ensureObjectId,
    ensureArrObjectIds,
    // understandItemsModified 
} from '../../utils/model';
import Translator from '../../translator/general';
import useES from '../../plugins/es/vlses';
import Logger from '../../utils/Logger';
import DCItem from '../../models/DCItem';

export function buildDC(doc) {

    return compact(doc.diaChi).map((_diaChi) => _diaChi.dc).join(' ');

}

export function getFlip(doc) {

    return compact(doc.diaChi).map((_diaChi) => _diaChi.flipFlags);

}

export async function translateAddress(doc, lang = 'nom', isTranslateNumber = true) {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const dcc = doc;
    const address = compact(dcc.diachi);

    // if (some(address, item => isObjectRef(item))) {
    //     return Promise.reject(new Error('bạn quên chưa gọi hàm populate() để lấy các thông tin địa chỉ cúng'));
    // }

    // chuyển sang mảng [[areaUnit, location], ...]
    // const translateDirectFromDB = []; // debug

    // const addressPairs = map(address, item => {
    //     const { qn, nom, dcType } = item; // tên địa danh
    //     const dvhcQn = dcType ? (dcType.qn || null) : null;
    //     const dvhcNom = dcType ? (dcType.nom || null) : null;
    //     translateDirectFromDB.push([dvhcNom, nom]);
    //     return [dvhcQn, qn];
    // });

    const addressPairs = address.map((item) => {
        const { dvhc, diaChi } = item;
        return [dvhc, diaChi];
    });

    // console.log('kết quả địa chỉ dịch trực tiếp từ DB', translateDirectFromDB);
    // console.log('addressPairs', addressPairs);

    // nếu hoạt động chính xác thì kết quả dịch bằng translator và dịch trực tiếp từ db phải giống nhau
    // tuy nhiên chúng ta sử dụng translator để đảm bảo cấu trúc dữ liệu trả về có chung format.
    const addressTranslate = await Translator.instance.translateAddress(addressPairs, lang);
    const result = addressTranslate.map((addressItem) => { //eslint-disable-line
        return {
            ...addressItem,
            location: addressItem.location.map((location) => {
                if (
                    isTranslateNumber && location && location.qn === location.nom &&
                    !isNaN(parseInt(location.qn, 10)) && // số nguyên
                    (location.qn || '').search(/[/\\.-]/) < 0 // không chứa các kí tự punctuation
                ) {
                    const locationTranslate = Translator.instance.translateDecimal(parseInt(location.qn, 10));
                    return {
                        qn: location.qn,
                        nom: locationTranslate.nom,
                        found: true,
                        dic: 'master',
                    };
                }
                return location;
            }),
        };
    });
    return result;

}

export function translateYNghe(doc, lang = 'nom') {

    if (lang !== 'nom') {
        throw new Error(`Xin lỗi, hiện tại chúng tôi chưa hỗ trợ dịch ngôn ngữ '${lang}'`);
    }
    const dcc = doc;
    const obj = dcc.yNghe && dcc.yNghe.toLowerCase();
    // if (isObjectRef(obj)) {
    //     return Promise.reject(new Error('bạn quên chưa gọi hàm populate() để lấy thông tin y nghệ'));
    // } else if (obj) {
    //     return Promise.resolve(obj);
    // }
    // return Promise.reject(new Error(`không tìm thấy thông tin y nghệ của địa chỉ cúng ${dcc._id}`));
    return Translator.instance.translateWord(obj, 'ynghe', false);

}
