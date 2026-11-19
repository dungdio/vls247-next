/**
 * Giải pháp translate từ Quốc ngữ sang ngôn ngữ khác (Nôm, ...)
 * 
 * Singleton pattern tham khảo từ https://medium.com/@dmnsgn/singleton-pattern-in-es6-d2d021d150ae
 * và http://stackoverflow.com/a/26227662/1527470
 */
import pickBy from 'lodash/pickBy';
import map from 'lodash/map';
import isBoolean from 'lodash/isBoolean';
import isArray from 'lodash/isArray';
import each from 'lodash/each';
import get from 'lodash/get';
import mapValues from 'lodash/mapValues';
import every from 'lodash/every';
import values from 'lodash/values';
import size from 'lodash/size';
import keys from 'lodash/keys';

import { loadDictDVHC } from '../models/DonViHanhChinh';
import { loadDictDiaChi } from '../models/DiaChi';
import { loadDictNomSingleWord } from '../models/NomDict'; // từ điển quốc ngữ - nôm (từ 1 âm tiết)
import { loadDictDonViMa } from '../models/DonViMa';
import { loadDictGioiTinh } from '../models/GioiTinh';
import { loadDictVanHan } from '../models/Han';
import { loadDictHoTen } from '../models/HoTen';
import { loadDictKinhTriTung } from '../models/KinhTriTung';
import { loadDictNgachSo } from '../models/NgachSo';
import { loadDictNguoiDungCung } from '../models/NguoiDungCung';
import { loadDictNoiCung } from '../models/NoiCung';
import { loadDictSao } from '../models/Sao';
import { loadDictTenMa } from '../models/TenMa';
import { loadDictTuanCung } from '../models/TuanCung';
import { loadDictXungHo } from '../models/XungHo';
import { loadDictYNghe } from '../models/YNghe';
import { loadDictCungMenh } from '../models/CungMenh';
import { loadDictBacDau } from '../models/BacDau';
import { loadDictNamTao } from '../models/NamTao';
import { loadDictHanhBinh } from '../models/HanhBinh';
import { loadDictHanhKhien } from '../models/HanhKhien';
import { loadDictTaoPhanQuan } from '../models/TaoPhanQuan';
import { loadDictKimDongNgocNu } from '../models/KimDongNgocNu';
import { loadDictPhatTru } from '../models/PhatTru';
import { loadDictSuGiaCongTao } from '../models/SuGiaCongTao';
import { loadDictTaoQuanBacDauChuMenhTinhQuan } from '../models/TaoQuanBacDauChuMenhTinhQuan';
import { loadDictTaoQuanBanMenh } from '../models/TaoQuanBanMenh';
import { loadDictTaoQuanChau } from '../models/TaoQuanChau';
import { loadDictTaoQuanQuoc } from '../models/TaoQuanQuoc';
import { loadDictTaoQuanNguyenThanNam } from '../models/TaoQuanNguyenThanNam';
import { loadDictTaoQuanNguyenThanNu } from '../models/TaoQuanNguyenThanNu';
import { loadDictTaoQuanQuanCaiBanMenh } from '../models/TaoQuanQuanCaiBanMenh';
import { loadDictTaoQuanOthers } from '../models/TaoQuanOthers';
import { loadDictTaoQuanKho } from '../models/TaoQuanKho';
import { loadDictTaoQuanKinh } from '../models/TaoQuanKinh';
import { loadDictTaoQuanTien } from '../models/TaoQuanTien';
import { loadDictTaoQuanTrungThienTinhChua } from '../models/TaoQuanTrungThienTinhChua';
import { loadDictTaoQuanQuanTrongCoi } from '../models/TaoQuanQuanTrongCoi';
import { loadDictNamThuongThanh } from '../models/NamThuongThanh';
import { loadDictNuThienTao } from '../models/NuThienTao';
import { loadDictPhapDanhThayCung } from '../models/PhapDanhThayCung';

import properNameQN2Nom from './translate_propername';
import translateQnText from './translate_text';
import addressQN2Nom from './translate_address';
import Dictionary from './dict';

import { translateCanChi } from './translate_canchi';
import {
    translateLunarHour,
    translateDay,
    translateMonth,
    translateYear,
    translateSeason
} from './translate_dmys';
import translateNumeric from './translate_numeric';
import translateBD from './translate_bangdong';
import translateHT from './translate_huongtho';


import constModel from '../constants/models';
// import {
//     NGAY_KIM,
//     NGAY_CAT,
//     NGAY_MUOI,
//     NGAY_DUONG,
//     THANG_KIM,
//     THANG_CAT,
//     THANG_MUOI,
//     THANG_DUONG,
//     THANG_BAN
// } from '../constants/common';
import Logger from '../utils/Logger';


const singleton = Symbol('singleton');
const singletonEnforcer = Symbol('singletonEnforcer');


/**
 * Trả về các từ điển nhúng sẵn trong mã nguồn, dùng từ điển này để suggest cho client những giá trị
 * có thể nhận của các trường như mô tả dưới đây.
 * 
 * Danh sách các từ điển nhúng:
 * - Can
 * - Chi
 * - Giờ (AL)
 * - Ngày
 * - Tháng
 * - Mùa
 * - Thầy cúng
 * - Numeric => từ điển này không trả về trong hàm này
 */
export function getEmbededDict() {
    return {
        can: constModel.LOOKUP_TABLE_CAN,
        chi: constModel.LOOKUP_TABLE_CHI,
        gio: constModel.LOOKUP_TABLE_LUNAR_HOURS,
        ngay: constModel.LOOKUP_TABLE_DAY,
        thang: constModel.LOOKUP_TABLE_MONTH,
        mua: constModel.LOOKUP_TABLE_SEASON,
        // thaycung: constModel.LOOKUP_TABLE_THAY_CUNG,
    };
}


/**
 * Load dữ liệu từ điển từ database lên RAM, hàm yêu cầu đầu vào là một _object_ có các field chỉ định
 * loại từ điển nào sẽ được load, field nào là __true__ thì từ điển tương ứng sẽ được load, ngược lại field
 * nào là __falsy__ thì từ điển tương ứng bị bỏ qua.
 * 
 * Ví dụ nếu gọi hàm _provisionVlsDictionary({qnnomDic: true, hoten: true})_ thì chỉ có 2 từ điển tương ứng là 
 * Quốc ngữ - Nôm đơn âm tiết và từ điển Họ tên là được load từ database lên RAM.
 * 
 * Hàm trả về một `Promise`
 * 
 * @param {*} loadFlags object mô tả các từ điển con cần load
 */
const provisionVlsDictionary = (loadFlags = {
    dvhc: true, // đánh dấu từ điển đơn vị hành chính cần load, nếu là true nghĩa là từ điển này cần được load
    diachi: true, // muốn load từ điển địa chỉ
    qnnomDic: true, // muốn load từ điển Quốc ngữ - Nôm đơn âm tiết
    donvima: true,
    gioitinh: true,
    vanhan: true,
    hoten: true,
    kinhtritung: true,
    ngachso: true,
    nguoidungcung: true,
    noicung: true,
    sao: true,
    tenma: true,
    tuancung: true,
    xungho: true,
    ynghe: true,
    cungmenh: true,
    namtao: true, // Nam Tào
    bacdau: true, // Bắc Đẩu
    hanhbinh: true, // Hành Binh
    hanhkhien: true, // Hành Khiển
    taophanquan: true, // Tào Phán Quan
    kimdongngocnu: true, // Kim Đồng Ngọc Nữ
    sugiacongtao: true, // Sứ giả công tào
    phattru: true, // Phật trụ
    taoquanBDCMTQ: true, // Tào quan Bắc đẩu chư mệnh tinh quân
    taoquanBanMenh: true, // Tào quan Bản Mệnh
    taoquanChau: true, // Tào quan Châu
    taoquanQuoc: true, // Tào quan Quốc
    taoquanNTNam: true, // Tào quan nguyên thần Nam
    taoquanNTNu: true, // Tào quan nguyên thần Nữ
    taoquanQCBM: true, // Tào quan Quan cai bản mệnh
    taoquanKho: true, // Tào quan Kho
    taoquanKinh: true, // Tào quan Kinh
    taoquanTien: true, // Tào quan Tiền
    taoquanTTTC: true, // Tào quan Trung thiên tinh chúa
    taoquanQTC: true, // Tào quan Quan Trông Coi
    namthuongthanh: true, // Nam Thượng Thanh
    nuthientao: true, // Nữ Thiên Tào
    pdtc: true, // Pháp Danh Thầy Cúng
    taoquanOthers: false, // phần còn lại của tào quan, không load do hiện tại không có dữ liệu chữ Nôm tương ứng
}) => {
    const {
        dvhc, diachi, qnnomDic, donvima, gioitinh, vanhan, hoten, kinhtritung, ngachso,
        nguoidungcung, noicung, sao, tenma, tuancung, xungho, ynghe, cungmenh,
        namtao, bacdau, hanhbinh, hanhkhien, taophanquan, kimdongngocnu, sugiacongtao, phattru,
        taoquanBDCMTQ, taoquanBanMenh, taoquanChau, taoquanQuoc, taoquanNTNam, taoquanNTNu,
        taoquanQCBM, taoquanKho, taoquanKinh, taoquanTien, taoquanTTTC, taoquanQTC,
        namthuongthanh, nuthientao, pdtc, taoquanOthers
    } = loadFlags;
    const dvhcPromise = !dvhc || loadDictDVHC().lean().exec();
    const dcPromise = !diachi || loadDictDiaChi().exec();
    const qnNomDictPromise = !qnnomDic || loadDictNomSingleWord().lean().exec();
    const dvmPromise = !donvima || loadDictDonViMa().lean().exec();
    const gtPromise = !gioitinh || loadDictGioiTinh().lean().exec();
    const vhPromise = !vanhan || loadDictVanHan().lean().exec();
    const htPromise = !hoten || loadDictHoTen().exec();
    const kttPromise = !kinhtritung || loadDictKinhTriTung().lean().exec();
    const nsPromise = !ngachso || loadDictNgachSo().exec();
    const ndcPromise = !nguoidungcung || loadDictNguoiDungCung().lean().exec();
    const ncPromise = !noicung || loadDictNoiCung().lean().exec();
    const saoPromise = !sao || loadDictSao().lean().exec();
    const tmPromise = !tenma || loadDictTenMa().lean().exec();
    const tcPromise = !tuancung || loadDictTuanCung().lean().exec();
    const xhPromise = !xungho || loadDictXungHo().exec();
    const ynPromise = !ynghe || loadDictYNghe().lean().exec();
    const cmPromise = !cungmenh || loadDictCungMenh().lean().exec();
    const namtaoPromise = !namtao || loadDictNamTao().lean().exec();
    const bacdauPromise = !bacdau || loadDictBacDau().lean().exec();
    const hanhbinhPromise = !hanhbinh || loadDictHanhBinh().lean().exec();
    const hanhkhienPromise = !hanhkhien || loadDictHanhKhien().lean().exec();
    const taophanquanPromise = !taophanquan || loadDictTaoPhanQuan().lean().exec();
    const kimdongngocnuPromise = !kimdongngocnu || loadDictKimDongNgocNu().lean().exec();
    const sugiacongtaoPromise = !sugiacongtao || loadDictSuGiaCongTao().lean().exec();
    const phattruPromise = !phattru || loadDictPhatTru().lean().exec();
    const taoquanBDCMTQPromise = !taoquanBDCMTQ || loadDictTaoQuanBacDauChuMenhTinhQuan().lean().exec();
    const taoquanBanMenhPromise = !taoquanBanMenh || loadDictTaoQuanBanMenh().lean().exec();
    const taoquanChauPromise = !taoquanChau || loadDictTaoQuanChau().lean().exec();
    const taoquanQuocPromise = !taoquanQuoc || loadDictTaoQuanQuoc().lean().exec();
    const taoquanNTNamPromise = !taoquanNTNam || loadDictTaoQuanNguyenThanNam().lean().exec();
    const taoquanNTNuPromise = !taoquanNTNu || loadDictTaoQuanNguyenThanNu().lean().exec();
    const taoquanQCBMPromise = !taoquanQCBM || loadDictTaoQuanQuanCaiBanMenh().lean().exec();
    const taoquanKhoPromise = !taoquanKho || loadDictTaoQuanKho().lean().exec();
    const taoquanKinhPromise = !taoquanKinh || loadDictTaoQuanKinh().lean().exec();
    const taoquanTienPromise = !taoquanTien || loadDictTaoQuanTien().lean().exec();
    const taoquanTTTCPromise = !taoquanTTTC || loadDictTaoQuanTrungThienTinhChua().lean().exec();
    const taoquanQTCPromise = !taoquanQTC || loadDictTaoQuanQuanTrongCoi().lean().exec();
    const namthuongthanhPromise = !namthuongthanh || loadDictNamThuongThanh().lean().exec();
    const nuthientaoPromise = !nuthientao || loadDictNuThienTao().lean().exec();
    const pdtcPromise = !pdtc || loadDictPhapDanhThayCung().lean().exec();
    const taoquanOthersPromise = !taoquanOthers || loadDictTaoQuanOthers().lean().exec();

    const dictPromises = [
        dvhcPromise, dcPromise, qnNomDictPromise, dvmPromise, gtPromise, vhPromise, htPromise, kttPromise,
        nsPromise, ndcPromise, ncPromise, saoPromise, tmPromise, tcPromise, xhPromise, ynPromise, cmPromise,
        namtaoPromise, bacdauPromise, hanhbinhPromise, hanhkhienPromise, taophanquanPromise, kimdongngocnuPromise,
        sugiacongtaoPromise, phattruPromise, taoquanBDCMTQPromise, taoquanBanMenhPromise, taoquanChauPromise,
        taoquanQuocPromise, taoquanNTNamPromise, taoquanNTNuPromise, taoquanQCBMPromise, taoquanKhoPromise,
        taoquanKinhPromise, taoquanTienPromise, taoquanTTTCPromise, taoquanQTCPromise, namthuongthanhPromise,
        nuthientaoPromise, pdtcPromise, taoquanOthersPromise
    ];
    Logger.info('bắt đầu thực hiện load từ điển từ MongoDB (yên tâm về perf vì chỉ những từ điển thay đổi mới được load lại)...');
    // nếu mảng empty truyền vào thì sao? => thì kết quả của hàm then là một mảng rỗng
    const promises = map(dictPromises, promise => (isBoolean(promise) ? undefined : promise));
    return Promise.all(promises);
};


/**
 * Data là dữ liệu của quá trình aggregate trên Mongo, ví dụ
 * ```
 * [
 *      {
 *          _id: 'group_name'
 *          dictionary: [items] // dictionary là mảng các item có cấu trúc phụ thuộc vào từng Model
 *      }
 * ]
 * ```
 * @param {array} data luôn là một mảng
 * @param {boolean} includeReversed build kèm luôn cấu trúc từ điển phụ $reversed$, 
 *                                  mặc định là không build từ điển phụ $reversed$
 */
const buildDict = (data, includeReversed = false) => {
    if (!isArray(data)) {
        throw new Error('không thể build từ điển với dữ liệu đầu vào không phải là một array!');
    }
    const dicResult = {};
    each(data, item => {
        const { _id, dictionary } = item; // _id chính là group_name
        dicResult[_id] = new Dictionary(dictionary);
    });
    /*
     * build từ điển phụ $reversed$ nếu có yêu cầu,
     * từ điển reverse dùng để ánh xạ ngược giữa value và key, ví dụ từ điển này sẽ dùng khi cần
     * truy vấn tên địa danh được liên kết với những đơn vị hành chính nào.
     */
    if (includeReversed) {
        const $reversed$ = {};
        each(data, item => {
            const { _id, dictionary } = item; // _id chính là group_name
            each(dictionary, entry => {
                const { qn } = entry; // qn là tên địa danh
                let associateTo = $reversed$[qn];
                if (associateTo === undefined) {
                    associateTo = [];
                    $reversed$[qn] = associateTo;
                }
                associateTo.push(_id);
            });
        });
        dicResult.$reversed$ = $reversed$;
    }
    return dicResult;
};


/**
 * Dịch vụ dịch từ chữ Quốc ngữ sang chữ Nôm, ví dụ mẫu code sau để tạo instance
 * của translator.
 * 
 * `const translator = Translator.instance;`
 * 
 * sau đó gọi các hàm dịch, bắt đầu bằng tiền tố `translate` để dịch dữ liệu mong muốn,
 * ví dụ muốn dịch tên riêng thì dùng hàm _translateProperName_, cụ thể
 * 
 * _const propernamePromise = translator.`translateProperName`('Nguyễn Văn A');_
 * 
 * Các hàm translate đều trả về một `Promise`.
 * 
 * Các từ điển con được dùng bởi Translator
 * - dvhc - Đơn vị hành chính
 * - diachi - Địa chỉ
 * - qnnomDic - Quốc ngữ-Nôm đơn âm tiết
 * - donvima - Đơn vị mã
 * - gioitinh - Giới tính
 * - vanhan - Vận hạn
 * - hoten - Họ tên
 * - kinhtritung - Kinh trì tụng
 * - ngachso - Ngạch sớ
 * - nguoidungcung - Người đứng cúng
 * - noicung - Nơi cúng
 * - sao - Sao
 * - tenma - Tên mã
 * - tuancung - Tuần cúng
 * - xungho - Xưng Hô
 * - ynghe - Y Nghệ
 * - cungmenh - Cung Mệnh
 * - namtao - Nam Tào
 * - bacdau - Bắc Đẩu
 * - hanhbinh - Hành binh
 * - hanhkhien - Hành khiển
 * - taophanquan - Tào phán quan
 * - kimdongngocnu - Kim Đồng Ngọc Nữ
 * - sugiacongtao - Sứ giả công tào
 * - phattru - Phật Trụ
 * - taoquanBDCMTQ - Tào quan Bắc Đẩu Chư Mệnh Tinh Quân
 * - taoquanBanMenh - Tào quan Bản Mệnh
 * - taoquanChau - Tào quan Châu
 * - taoquanQuoc - Tào quan Quốc
 * - taoquanNTNam - Tào quan Nguyên thần Nam
 * - taoquanNTNu - Tào quan Nguyên thần Nữ
 * - taoquanQCBM - Tào quan Quan cai Bản Mệnh
 * - taoquanKho - Tào quan Kho
 * - taoquanKinh - Tào quan Kinh
 * - taoquanTien - Tào quan Tiền
 * - taoquanTTTC - Tào quan Trung Thiên Tinh Chúa
 * - taoquanQTC - Tào quan Quan Trong Coi
 * - namthuongthanh - Nam Thượng Thanh
 * - nuthientao - Nữ Thiên Tào
 * - pdtc - Pháp Danh Thầy Cúng
 * - taoquanOthers - Tào quan Others
 */
class Translator {
    constructor(enforcer) {
        Logger.debug('Khởi tạo translator instance!');
        if (enforcer !== singletonEnforcer) {
            throw new Error('Constructor không được phép gọi trực tiếp, hãy dùng "const translator = Translator.instance;"');
        }
        this._dict = null; // từ điển lớn gồm nhiều từ điển con, hàm hàm loadDict() để hiểu cấu trúc dữ liệu từ điển
        this._subDictLoaded = { // đánh dấu các từ điển con đã được load thành công
            dvhc: false, // đánh dấu từ điển con (sub-dictionary) đơn vị hành chính CHƯA ĐƯỢC LOADED lên RAM
            diachi: false,
            qnnomDic: false,
            donvima: false,
            gioitinh: false,
            vanhan: false,
            hoten: false,
            kinhtritung: false,
            ngachso: false,
            nguoidungcung: false,
            noicung: false,
            sao: false,
            tenma: false,
            tuancung: false,
            xungho: false,
            ynghe: false,
            cungmenh: false,
            namtao: false,
            bacdau: false,
            hanhbinh: false,
            hanhkhien: false,
            taophanquan: false,
            kimdongngocnu: false,
            sugiacongtao: false,
            phattru: false,
            taoquanBDCMTQ: false,
            taoquanBanMenh: false,
            taoquanChau: false,
            taoquanQuoc: false,
            taoquanNTNam: false,
            taoquanNTNu: false,
            taoquanQCBM: false,
            taoquanKho: false,
            taoquanKinh: false,
            taoquanTien: false,
            taoquanTTTC: false,
            taoquanQTC: false,
            namthuongthanh: false,
            nuthientao: false,
            pdtc: false,
            taoquanOthers: true // không load từ điển này do chưa có chữ Nôm
        };
        this._isLoadingInprogress = false; // không cho gọi liên tục hàm loadDict() nếu quá trình load đang diễn ra
        this._dictSource = provisionVlsDictionary; // seam DI: thay bằng nguồn dữ liệu từ điển khác
        // this.loadDict();
    }

    /**
     * Thay nguồn dữ liệu từ điển (mặc định: legacy models).
     * `fn(loadFlags) -> Promise<Array>` trả về đúng thứ tự 41 từ điển con như `provisionVlsDictionary`.
     */
    setDictSource(fn) {
        if (typeof fn !== 'function') throw new Error('setDictSource cần một hàm');
        this._dictSource = fn;
        return this;
    }


    /**
     * Load từ điển vào RAM, hàm này gọi nhiểu lần thoải mái, những từ điển đã được load thì sẽ không bị load lại
     * trừ khi dữ liệu của từ điển bị thay đổi (sự thay đổi này phải được thông báo qua hàm `noticeSubDictsChanged`)
     * 
     * @returns `Promise` để bắt đầu mới tác vụ load từ điển hoặc throw Error nếu hiện tại có một tác vụ load từ điển chưa chạy xong
     */
    loadDict() { // eslint-disable-line
        if (this._isLoadingInprogress) {
            throw new Error('từ điển hiện tại vẫn đang trong quá trình load, gọi liên tiếp hàm loadDict lúc này không có tác dụng!');
        }
        this._isLoadingInprogress = true;
        return new Promise((resolve, reject) => {
            this._dictSource(mapValues(this._subDictLoaded, v => !v))
                .then((dictItems) => {
                    // dữ liệu của các từ điển con sau khi load thành công
                    const [
                        dvhc, diachi, qnnomDic, donvima, gioitinh, vanhan, hoten, kinhtritung, ngachso,
                        nguoidungcung, noicung, sao, tenma, tuancung, xungho, ynghe, cungmenh,
                        namtao, bacdau, hanhbinh, hanhkhien, taophanquan, kimdongngocnu, sugiacongtao, phattru,
                        taoquanBDCMTQ, taoquanBanMenh, taoquanChau, taoquanQuoc, taoquanNTNam, taoquanNTNu,
                        taoquanQCBM, taoquanKho, taoquanKinh, taoquanTien, taoquanTTTC, taoquanQTC,
                        namthuongthanh, nuthientao, pdtc, taoquanOthers
                    ] = dictItems;

                    const _dict_ = {
                        dvhc: !dvhc || new Dictionary(dvhc),
                        diachi: !diachi || buildDict(diachi, true), // từ điển địa chỉ cấu trúc như các từ điển con khác, tuy nhiên nó còn có thêm một từ điển phụ `$reversed$`
                        qnnomDic: !qnnomDic || new Dictionary(qnnomDic),
                        donvima: !donvima || new Dictionary(donvima),
                        gioitinh: !gioitinh || new Dictionary(gioitinh),
                        vanhan: !vanhan || new Dictionary(vanhan),
                        hoten: !hoten || buildDict(hoten),
                        kinhtritung: !kinhtritung || new Dictionary(kinhtritung),
                        ngachso: !ngachso || buildDict(ngachso),
                        nguoidungcung: !nguoidungcung || new Dictionary(nguoidungcung),
                        noicung: !noicung || new Dictionary(noicung),
                        sao: !sao || new Dictionary(sao),
                        tenma: !tenma || new Dictionary(tenma),
                        tuancung: !tuancung || new Dictionary(tuancung),
                        xungho: !xungho || buildDict(xungho),
                        ynghe: !ynghe || new Dictionary(ynghe),
                        cungmenh: !cungmenh || new Dictionary(cungmenh),
                        namtao: !namtao || new Dictionary(namtao, 'chi'),
                        bacdau: !bacdau || new Dictionary(bacdau, 'chi'),
                        hanhbinh: !hanhbinh || new Dictionary(hanhbinh, 'chi'),
                        hanhkhien: !hanhkhien || new Dictionary(hanhkhien, 'chi'),
                        taophanquan: !taophanquan || new Dictionary(taophanquan, 'chi'),
                        kimdongngocnu: !kimdongngocnu || new Dictionary(kimdongngocnu, 'canchi'),
                        sugiacongtao: !sugiacongtao || new Dictionary(sugiacongtao, 'chi'),
                        phattru: !phattru || new Dictionary(phattru, 'thang'),
                        taoquanBDCMTQ: !taoquanBDCMTQ || new Dictionary(taoquanBDCMTQ, 'canchi'),
                        taoquanBanMenh: !taoquanBanMenh || new Dictionary(taoquanBanMenh, 'canchi'),
                        taoquanChau: !taoquanChau || new Dictionary(taoquanChau, 'canchi'),
                        taoquanQuoc: !taoquanQuoc || new Dictionary(taoquanQuoc, 'canchi'),
                        taoquanNTNam: !taoquanNTNam || new Dictionary(taoquanNTNam, 'canchi'),
                        taoquanNTNu: !taoquanNTNu || new Dictionary(taoquanNTNu, 'canchi'),
                        taoquanQCBM: !taoquanQCBM || new Dictionary(taoquanQCBM, 'canchi'),
                        taoquanKho: !taoquanKho || new Dictionary(taoquanKho, 'canchi'),
                        taoquanKinh: !taoquanKinh || new Dictionary(taoquanKinh, 'canchi'),
                        taoquanTien: !taoquanTien || new Dictionary(taoquanTien, 'canchi'),
                        taoquanTTTC: !taoquanTTTC || new Dictionary(taoquanTTTC, 'canchi'),
                        taoquanQTC: !taoquanQTC || new Dictionary(taoquanQTC, 'canchi'),
                        namthuongthanh: !namthuongthanh || new Dictionary(namthuongthanh, 'chi'),
                        nuthientao: !nuthientao || new Dictionary(nuthientao, 'chi'),
                        pdtc: !pdtc || new Dictionary(pdtc),
                        taoquanOthers: !taoquanOthers || new Dictionary(taoquanOthers, 'canchi'),
                    };

                    // merge kết quả load vào từ điển của translator
                    const dictChanged = pickBy(_dict_, item => !isBoolean(item));
                    this._dict = { ...this._dict, ...dictChanged };
                    // đánh dấu là các từ điển con đã được load thành công
                    this._subDictLoaded = mapValues(this._subDictLoaded, () => true);
                    this._isLoadingInprogress = false;
                    // show các từ điển thay đổi và được load
                    Object.keys(dictChanged).sort().forEach((key, idx) => {
                        const value = dictChanged[key];
                        if (value instanceof Dictionary) {
                            Logger.debug(`>>> ${idx + 1}.từ điển [ ${key} ]: [ ${value.totalEntries} ] entries`);
                        } else {
                            Object.keys(value).sort().forEach((k, _id) => {
                                const v = value[k];
                                Logger.debug(`>>> ${idx + 1}.${_id + 1}.từ điển [ ${key}.${k} ]: [ ${v.totalEntries || size(v)} ] entries`);
                            });
                            // forOwn(value, (v, k) => {
                            //     Logger.debug(`>>> từ điển ${key}."${k}": ${v.totalEntries || size(v)} entries`);
                            // });
                        }
                    });
                    // forOwn(dictChanged, (value, key) => {
                    //     if (value instanceof Dictionary) {
                    //         Logger.debug(`>>> từ điển ${key}: ${value.totalEntries} entries`);
                    //     } else {
                    //         forOwn(value, (v, k) => {
                    //             Logger.debug(`>>> từ điển ${key}."${k}": ${v.totalEntries || size(v)} entries`);
                    //         });
                    //     }
                    // });
                    // resolve
                    resolve();
                })
                .catch((err) => {
                    this._isLoadingInprogress = false;
                    Logger.debug('lỗi trong quá trình provisioning các từ điển', err);
                    reject(err);
                });
        });
    }


    /**
     * Alias của hàm `loadDict`, hàm trả về một `Promise` hoặc throw Error
     */
    reloadDict() {
        return this.loadDict();
    }

    /**
     * Get instance của `Translator`, translator hỗ trợ các phương thức sau:
     * - `loadDict` _có thể gọi thoải mái nhiều lần_
     * - `reloadDict` _tương tự hàm `loadDict`_
     * - `translateProperName` _dịch tên riêng sang chữ Nôm_
     * - `translateText` _dịch một đoạn văn bản sang chữ Nôm_
     * - `translateWord` _tra từ 1 âm tiết_
     * - `lookupWord` _tra từ theo id của từ_
     * - `translateAddress` _dịch địa chỉ sang chữ Nôm_
     * - `noticeSubDictChanged` _gọi hàm này khi cập nhật dữ liệu từ điển vào database_
     * - `lookupNamTaoBacDau` _truy thông tin nam tào bắc đẩu từ chi (can chi)_
     * - `lookupHanhBinhHanhKhienTaoPhanQuan` _yêu cầu thông tin chi (can chi)_
     * - `lookupKimDongNgocNu` _yêu cầu thông tin can chi_
     * - `lookupSuGiaCongTao` _yêu cầu thông tin chi (can chi)_
     * - `lookupPhatTru` _yêu cầu thông tin tháng [1 - 12]_
     * - `lookupTaoQuan` _yêu cầu thông tin can chi_
     * - `lookupNamThuongThanh` _yêu cầu thông tin chi (can chi)_
     * - `lookupNuThienTao` _yêu cầu thông tin chi (can chi)_
     */
    static get instance() {
        if (!this[singleton]) {
            this[singleton] = new Translator(singletonEnforcer);
        }

        return this[singleton];
    }

    /**
     * Kiểm tra trạng thái từ điển đã sẵn sàng để dịch chưa, nếu chưa thì từ điển đang
     * trong quá trình load hoặc reload do trước đấy có sự thay đổi dữ liệu trong từ điển
     * 
     * Nếu từ điển chưa sẵn sàng thì sẽ tự động load lại từ điển
     * 
     * @param {number} count bộ đếm số lần validateDict liên tục
     * @param {number} backoff hệ số backoff, nên thiết lập trong khoảng [1, 1.5]
     * @param {number} interval thời gian delay khỏi tạo ban đầu, tính theo miliseconds
     */
    validateDict(count = 0, backoff = 1.2, interval = 1000) {
        return new Promise((resolve, reject) => {
            if (!this.dictReady) {
                try {
                    this.reloadDict().then(
                        () => resolve(),
                        err => reject(err) // lỗi phát sinh trong quá trình load dict
                    );
                } catch (error) {
                    // lỗi reload dict quá liên tục
                    if (count > 5) {
                        // với thiết lập mặc định như trên thì tổng thời gian chờ đợi tối đa là ~28s
                        Logger.warn(`validate liên tục ${count} lần nhưng không thành công, bạn cần setTimeout lâu hơn`);
                        reject(error);
                    } else {
                        const retryInterval = interval * (backoff ** count);
                        setTimeout(() => {
                            this.validateDict(count + 1, backoff, retryInterval).then(
                                () => resolve(),
                                err => reject(err)
                            );
                        }, retryInterval);
                    }
                }
            } else {
                // console.log(`validate thành công ở lần thứ ${count + 1}`);
                resolve();
            }
        });
    }

    /**
     * Dịch họ tên từ quốc ngữ sang `lang`, hàm trả về một `Promise`
     * 
     * Dịch tên người từ Quốc ngữ sang Nôm, hàm trả về mảng 3 phần tử _[ surname, midname, lastname ]_
     * ```
     * [
     *   [ // surname
     *     {
     *       qn: 'trần',
     *       nom: '陳',
     *       found: true,
     *       dic: 'master'
     *     },
     *     ...
     *   ],
     *   [ // midname
     *     {
     *       qn: 'văn',
     *       nom: '文',
     *       found: true,
     *       dic: 'master'
     *     },
     *     ...
     *   ],
     *   [ // lastname
     *     {
     *       qn: 'đại',
     *       nom: '大',
     *       found: true,
     *       dic: 'master'
     *     },
     *     ...
     *   ]
     * ]
     * ```
     * Trường hợp hàm trả về
     * ```
     * [
     *   null, // surname
     *   null, // midname
     *   [ // lastname
     *     {
     *       qn: 'đại',
     *       nom: '大',
     *       found: true,
     *       dic: 'master'
     *     },
     *     ...
     *   ]
     * ]
     * ```
     * vẫn có thể xẩy ra do dữ liệu đầu vào không cung cấp thông tin về surname và midname
     *
     * Hàm luôn luôn trả về mảng có 3 phần tử __[ surname , midname, lastname ]__
     * 
     * @param {*} properName họ tên, hoặc là kiểu string hoặc là kiểu array [surname, midname, lastname]
     * @param {string} lang ngôn ngữ cần dịch, mặc định là Nôm
     */
    translateProperName(properName, lang = 'nom') { // eslint-disable-line
        return this.validateDict().then(
            () => properNameQN2Nom(properName, this._dict.hoten),
            (err) => {
                throw err;
            }
        );
    }

    /**
     * Dịch văn bản sang ngôn ngữ `lang` theo kiểu word-by-word, hàm trả về một `Promise`
     * Từ điển dùng để dịch là từ điển Quốc ngữ - Nôm một âm tiết
     * 
     * Kết quả trả về mảng có cấu trúc như ví dụ sau
     *
     * ```
     * [
     *  {
     *    qn: 'Quốc ngữ',
     *    nom: '語语',
     *    found: true,
     *    dic: 'master' // kết quả tìm thấy ở từ điển chính
     *  },
     *  {
     *    qn: 'Quốc ngữ 1',
     *    nom: '語语一',
     *    found: true,
     *    dic: 'secondary' // kết quả tìm thấy ở từ điển phụ
     *  },
     *  {
     *    qn: 'Quc ng',
     *    nom: 'Quc ng',
     *    found: false // không tìm thấy ở từ điển nào
     *  },
     *  ...
     * ]
     * ```
     * Nếu không dịch được hàm trả về mảng rỗng __[ ]__
     * 
     * @param {string} text nội dung cần dịch
     * @param {number} ngram mặc định là 3
     * @param {string} lang ngôn ngữ cần dịch, mặc định là Nôm
     */
    translateText(text, ngram = 3, lang = 'nom') { // eslint-disable-line
        return this.validateDict().then(
            () => translateQnText(text, this._dict.qnnomDic, ngram),
            (err) => {
                throw err;
            }
        );
    }

    /**
     * Tra từ quốc ngữ - nôm, từ điển được dùng là từ điển single word - đơn âm tiết
     * 
     * Các cate của `word`:
     * - dvhc - Đơn vị hành chính
     * - diachi - Địa chỉ
     * - qnnomDic - Quốc ngữ-Nôm đơn âm tiết
     * - donvima - Đơn vị mã
     * - gioitinh - Giới tính
     * - vanhan - Vận hạn
     * - hoten - Họ tên
     * - kinhtritung - Kinh trì tụng
     * - ngachso - Ngạch sớ
     * - nguoidungcung - Người đứng cúng
     * - noicung - Nơi cúng
     * - sao - Sao
     * - tenma - Tên mã
     * - tuancung - Tuần cúng
     * - xungho - Xưng Hô
     * - ynghe - Y Nghệ
     * - cungmenh - Cung Mệnh
     * - pdtc - Pháp Danh Thầy Cúng
     * 
     * Đối với những từ điển điển có các sub-category như `xungho`, `hoten`, ...
     * thì _cate_ cần phải bao gồm tên của cả sub-category đấy.
     * 
     * Ví dụ muốn tra chữ Nôm của họ _Nguyễn_ thì dùng _translateWord('Trần', '**hoten.họ**')_
     * 
     * Hàm trả về một `Promise`
     * 
     * Ví dụ khi tra cứu chữ _Trần_ kết quả trả về sẽ là một __array__, không tìm thấy trả về __empty array__
     * ```
     * [
     *   {
     *     _id: 5acdb680ada49602d48b405e,
     *     qn: 'trần',
     *     nom: '陳',
     *     latestModified: 2018-04-11T07:17:20.719Z
     *   },
     *   ...
     * ]
     * ```
     * 
     * Ví dụ khi tra cứu oid _5acdb680ada49602d48b405e_ kết quả trả về là một __object__, không tìm thấy
     * trả về __null__
     * ```
     * {
     *   _id: 5acdb680ada49602d48b405e,
     *   qn: 'trần',
     *   nom: '陳',
     *   latestModified: 2018-04-11T07:17:20.719Z
     * }
     * ```
     * 
     * @param {string} word từ cần dịch 1 âm tiết hoặc là một ObjectId (string hoặc object), chấp nhận `null`/`undefined`
     * @param {string} cate cate của từ cần tra (gồm cả sub-category nếu có)
     * @param {boolean} isOid nếu _true_ thì `word` được hiểu là một ObjectId
     * @param {*} lang ngôn ngữ cần dịch, mặc định là Nôm
     */
    translateWord(word, cate = 'qnnomDic', isOid = false, lang = 'nom') { // eslint-disable-line
        return this.validateDict().then(
            () => {
                const dic = get(this._dict, `${cate}`); // kiểu từ điển Dictionary
                if (!(dic instanceof Dictionary)) {
                    throw new Error(`Từ điển ${cate} không phải là kiểu Dictionary! Có vẻ là bạn đã bỏ quên từ điển con!`);
                }
                // hàm này trả về mảng các kết quả nếu từ đấy có trong từ điển, nếu không trả về []
                if (isOid) return dic.lookupByOid(word);
                return dic.lookupByQn(word);
            },
            (err) => {
                throw err;
            }
        );
    }

    /**
     * Alias của hàm `translateWord`, hàm trả về một `Promise`, kết quả của khi gọi hàm _then_ sẽ là 
     * một object chứa thông tin của từ nếu từ đấy có trong từ điển hoặc `null` nếu ngược lại
     * 
     * Các cate của `oid`:
     * - dvhc - Đơn vị hành chính
     * - diachi - Địa chỉ
     * - qnnomDic - Quốc ngữ-Nôm đơn âm tiết
     * - donvima - Đơn vị mã
     * - gioitinh - Giới tính
     * - vanhan - Vận hạn
     * - hoten - Họ tên
     * - kinhtritung - Kinh trì tụng
     * - ngachso - Ngạch sớ
     * - nguoidungcung - Người đứng cúng
     * - noicung - Nơi cúng
     * - sao - Sao
     * - tenma - Tên mã
     * - tuancung - Tuần cúng
     * - xungho - Xưng Hô
     * - ynghe - Y Nghệ
     * - cungmenh - Cung Mệnh
     * - pdtc - Pháp Danh Thầy Cúng
     * 
     * Ví dụ khi tra cứu oid _5acdb680ada49602d48b405e_ kết quả trả về là một __object__, không tìm thấy
     * trả về __null__
     * ```
     * {
     *   _id: 5acdb680ada49602d48b405e,
     *   qn: 'trần',
     *   nom: '陳',
     *   latestModified: 2018-04-11T07:17:20.719Z
     * }
     * ```
     * 
     * @param {*} oid string hoặc ObjectId của từ cần tra
     * @param {string} cate cate của từ cần tra
     * @param {*} lang ngôn ngữ cần dịch, mặc định là Nôm
     */
    lookupWord(oid, cate = 'qnnomDic', lang = 'nom') {
        return this.translateWord(oid, cate, true, lang);
    }

    /**
     * Tra bảng Nam tào - Bắc đẩu ứng với chi. Hàm trả về `Promise`
     * 
     * @param {string} chi 12 chi, ví dụ tí, sửu, dần, mão, ...
     * @param {*} lang 
     */
    lookupNamTaoBacDau(chi, lang = 'nom') {
        const namtaoPromise = this.translateWord(chi, 'namtao', false, lang);
        const bacdauPromise = this.translateWord(chi, 'bacdau', false, lang);
        return Promise.all([namtaoPromise, bacdauPromise]).then(values => {
            const [namtaoCandidates, bacdauCandidates] = values;
            return {
                namtao: namtaoCandidates[0],
                bacdau: bacdauCandidates[0]
            };
        });
    }

    /**
     * Tra bảng Hành binh - Hành khiển - Tào phán quan. Hàm trả về một `Promise`
     * 
     * @param {string} chi 12 chi, ví dụ tí, sửu, dần, mão, ...
     * @param {*} lang 
     */
    lookupHanhBinhHanhKhienTaoPhanQuan(chi, lang = 'nom') {
        const hanhbinhPromise = this.translateWord(chi, 'hanhbinh', false, lang);
        const hanhkhienPromise = this.translateWord(chi, 'hanhkhien', false, lang);
        const taophanquanPromise = this.translateWord(chi, 'taophanquan', false, lang);
        return Promise.all([
            hanhbinhPromise, hanhkhienPromise, taophanquanPromise
        ]).then(values => {
            const [hanhbinhCandidates, hanhkhienCandidates, taophanquanCandidates] = values;
            return {
                hanhbinh: hanhbinhCandidates[0],
                hanhkhien: hanhkhienCandidates[0],
                taophanquan: taophanquanCandidates[0],
            };
        });
    }

    /**
     * Tra bảng Nam Thượng Thanh, hàm trả về Promise
     * 
     * @param {string} chi 12 chi, ví dụ tí, sửu, dần, mão, ...
     * @param {string} lang 
     */
    lookupNamThuongThanh(chi, lang = 'nom') {
        return this.translateWord(chi, 'namthuongthanh', false, lang).then(nttCandidates => nttCandidates[0]);
    }

    /**
     * Tra bảng Nữ Thiên Tào, hàm trả về một Promise
     * 
     * @param {string} chi 12 chi, ví dụ tí, sửu, dần, mão, ...
     * @param {string} lang 
     */
    lookupNuThienTao(chi, lang = 'nom') {
        return this.translateWord(chi, 'nuthientao', false, lang).then(nttCandidates => nttCandidates[0]);
    }

    /**
     * Tra bảng Kim đồng ngọc nữ. Hàm trả về một `Promise`, nếu không tìm thấy trả về `undefined`
     * 
     * @param {string} canchi lục thập hoa giáp, ví dụ giáp tí, ất sửu, ... chấp nhận `null`/`undefined`
     * @param {*} lang 
     */
    lookupKimDongNgocNu(canchi, lang = 'nom') {
        return this.translateWord(canchi, 'kimdongngocnu', false, lang).then(kdnnCandidates => kdnnCandidates[0]);
    }

    /**
     * Tra bảng Sứ giả công tào, nếu không tìm thấy trả về `undefined`
     * 
     * @param {string} chi 12 chi, ví dụ tí, sửu, dần, mão, ... chấp nhận `null`/`undefined`
     * @param {*} lang 
     */
    lookupSuGiaCongTao(chi, lang = 'nom') {
        return this.translateWord(chi, 'sugiacongtao', false, lang).then(sgctCandidates => sgctCandidates[0]);
    }

    /**
     * Tìm Phật trụ tương ứng với tháng trong năm, nếu không tìm thấy trả về `undefined`
     * 
     * @param {number} thang từ 1 đến 12, chấp nhận `null`/`undefined`
     * @param {*} lang 
     */
    lookupPhatTru(thang, lang = 'nom') {
        return this.translateWord(thang, 'phattru', false, lang).then(phattruCandidates => phattruCandidates[0]);
    }

    /**
     * Tra bảng Tào quan, hàm trả về một `Promise`
     * 
     * @param {string} canchi lục thập hoa giáp, ví dụ giáp tí, ất sửu, ... chấp nhận `null`/`undefined`
     * @param {*} lang 
     */
    lookupTaoQuan(canchi, lang = 'nom') {
        const tqBDCMTQPromise = this.translateWord(canchi, 'taoquanBDCMTQ', false, lang);
        const tqBanMenhPromise = this.translateWord(canchi, 'taoquanBanMenh', false, lang);
        const tqChauPromise = this.translateWord(canchi, 'taoquanChau', false, lang);
        const tqQuocPromise = this.translateWord(canchi, 'taoquanQuoc', false, lang);
        const tqNTNamPromise = this.translateWord(canchi, 'taoquanNTNam', false, lang);
        const tqNTNuPromise = this.translateWord(canchi, 'taoquanNTNu', false, lang);
        const tqQCBMPromise = this.translateWord(canchi, 'taoquanQCBM', false, lang);
        const tqKhoPromise = this.translateWord(canchi, 'taoquanKho', false, lang);
        const tqKinhPromise = this.translateWord(canchi, 'taoquanKinh', false, lang);
        const tqTienPromise = this.translateWord(canchi, 'taoquanTien', false, lang);
        const tqTTTCPromise = this.translateWord(canchi, 'taoquanTTTC', false, lang);
        const tqQTCPromise = this.translateWord(canchi, 'taoquanQTC', false, lang);
        // const tqOthersPromise = this.translateWord(canchi, 'taoquanOthers', false, lang);
        return Promise.all([
            tqBDCMTQPromise, tqBanMenhPromise, tqChauPromise, tqQuocPromise, tqNTNamPromise, tqNTNuPromise,
            tqQCBMPromise, tqKhoPromise, tqKinhPromise, tqTienPromise, tqTTTCPromise, tqQTCPromise
        ]).then(values => {
            const [
                bdcmtqCandidates, banmenhCandidates, chauCandidates, quocCandidates, ntnamCandidates, ntnuCandidates,
                qcbmCandidates, khoCandidates, kinhCandidates, tienCandidates, tttcCandidates, qtcCandidates,
            ] = values;
            return {
                bdcmtq: bdcmtqCandidates[0], // bắc đẩu chư mệnh tinh quân hoặc undefined
                banmenh: banmenhCandidates[0], // bản mệnh hoặc undefined
                chau: chauCandidates[0], // châu hoặc undefined
                quoc: quocCandidates[0], // quốc hoặc undefined
                ntnam: ntnamCandidates[0], // nguyên thần nam hoặc undefined
                ntnu: ntnuCandidates[0], // nguyên thần nữ hoặc undefined
                qcbm: qcbmCandidates[0], // quan cai bản mệnh hoặc undefined
                kho: khoCandidates[0], // kho hoặc undefined
                kinh: kinhCandidates[0], // kinh hoặc undefined
                tien: tienCandidates[0], // tiền hoặc undefined
                tttc: tttcCandidates[0], // trung thiên tinh chúa hoặc undefined
                qtc: qtcCandidates[0], // quan trông coi hoặc undefined
            };
        });
    }

    /**
     * Dịch địa chỉ, hàm trả về một `Promise`
     * 
     * Dịch địa chỉ từ chữ Quốc ngữ sang chữ Nôm, hàm trả về cấu trúc địa chỉ như sau
     * ```
     * [
     *   {
     *     areaUnit: [
     *       {
     *         qn: 'ngách',
     *         nom: '𬤴',
     *         found: true,
     *         dic: 'secondary'
     *       },
     *       ...
     *     ],
     *     location: [
     *       {
     *         qn: '13',
     *         nom: '13',
     *         found: false
     *       },
     *       ...
     *     ],
     *   },
     *   {
     *     areaUnit: [
     *       {
     *         qn: 'xóm',
     *         nom: '𥯎',
     *         found: true,
     *         dic: 'secondary'
     *       },
     *       ...
     *     ],
     *     location: [
     *       {
     *         qn: '3',
     *         nom: '3',
     *         found: false
     *       },
     *       ...
     *     ]
     *   },
     *   {
     *     dvhcFound: true, // giá trị của thuộc tính "areaUnit" trong item này được tự động phát hiện
     *     areaUnit: [
     *       {
     *         qn: 'phường',
     *         nom: '坊',
     *         found: true,
     *         dic: 'master'
     *       },
     *       ...
     *     ],
     *     location: [
     *       {
     *         qn: 'trâu quỳ',
     *         nom: '𤠋跪',
     *         found: true,
     *         dic: 'master'
     *       },
     *       ...
     *     ]
     *   },
     *   {
     *     dvhcFound: true,
     *     areaUnit: [
     *       { qn: 'xã', nom: '社', found: true, dic: 'master' },
     *       ...
     *     ],
     *     location: [
     *       { qn: 'gia lâm', nom: '嘉林', found: true, dic: 'master' },
     *       ...
     *     ]
     *   },
     *   {
     *     dvhcFound: true,
     *     areaUnit: [
     *       { qn: 'thành phố', nom: '城鋪', found: true, dic: 'master' },
     *       ...
     *     ],
     *     location: [
     *       { qn: 'hà nội', nom: '河内', found: true, dic: 'master' },
     *       ...
     *     ]
     *   }
     * ]
     * ```
     *
     * Lưu ý là phụ thuộc vào cụm từ đơn vị hành chính (`areaUnit`) gắn với tên địa danh mà hàm sẽ dò cụm từ tên địa
     * danh (`location`) trong từ điển địa chỉ tương ứng với đơn vị hành chính, ví dụ nếu nhập là "_xã trâu quỳ_"
     * thì hàm sẽ bắt được từ _"xã"_ là đơn vị hành chính và từ đó dò cụm từ Nôm "_trâu quỳ_" trong từ điển
     * `diachi["xã"]`, nếu không có hàm sẽ dò "_trâu quỳ_" trong từ điển Quốc ngữ - Nôm 1 âm tiết.
     *
     * _Do vậy nếu không nhập đơn vị hành chính để hàm tự động đoán đơn vị hành chính thông qua tên địa danh thì xác
     * suất dịch được chính xác tên địa danh cao hơn là để người dùng nhập cả đơn vị hành chính và tên địa danh._
     *
     * Nếu không dịch được địa chỉ hàm trả về mảng rỗng __[ ]__
     * 
     * @param {*} address string hoặc array [string] trong đó mỗi phần tử là một item địa chỉ
     * @param {string} lang ngôn ngữ cần dịch, mặc định là Nôm
     */
    translateAddress(address, lang = 'nom') { // eslint-disable-line
        return this.validateDict().then(
            () => addressQN2Nom(address, this._dict.diachi, this._dict.dvhc, this._dict.qnnomDic),
            (err) => {
                throw err;
            }
        );
    }

    /**
     * Dịch can chi sang chữ Nôm, hàm trả về String
     * 
     * @param {string} canchi 
     */
    translateCanChi(canchi) { // eslint-disable-line
        return translateCanChi(canchi);
    }

    /**
     * Dịch số thập phân sang chữ Nôm và Hán việt, ví dụ số _51_ được dịch sẽ trả về kết quả
     * ```
     * // 51
     * { 
     *   hanviet: 'ngũ thập nhất', 
     *   nom: '五十一' 
     * }
     * ```
     * 
     * @param {integer} number số lớn hơn 0 trở lên
     */
    translateDecimal(number) { // eslint-disable-line
        try {
            return translateNumeric(number, 'both');
        } catch (error) {
            Logger.debug(error);
            return null;
        }
    }

    /**
     * Dịch giờ âm lịch sang chữ Nôm, hàm trả về String
     * 
     * @param {string} gioAL ví dụ tí, sửu, dần, mão, ...
     */
    translateGioAL(gioAL) { // eslint-disable-line
        return translateLunarHour(gioAL);
    }

    /**
     * Dịch mùa sang chữ Nôm, hàm trả về String
     * 
     * @param {string} mua ví dụ xuân, hạ, thu, ...
     */
    translateMua(mua) { // eslint-disable-line
        return translateSeason(mua);
    }

    /**
     * Dịch ngày sang chữ Nôm, ví dụ nhập vào ngày 12 hoặc "cát" hàm sẽ trả về
     * ```
     * // 12
     * { 
     *   hanviet: 'tam thập', 
     *   nom: '三十' 
     * }
     * 
     * // cát
     * { 
     *   hanviet: 'cát', 
     *   nom: '吉' 
     * }
     * 
     * // "không biết" => trả nguyên giá trị nếu không dịch được
     * {
     *   hanviet: 'không biết',
     *   nom: 'không biết'
     * }
     * ```
     * 
     * @param {*} ngay string | number
     */
    translateNgay(ngay) { // eslint-disable-line
        try {
            return translateDay(ngay, 'both');
        } catch (error) {
            Logger.debug(error);
            return null;
        }
    }

    /**
     * Dịch tháng từ sang chữ Nôm, ví dụ nhập vào tháng 1 hoặc tháng "cát" hàm sẽ trả về
     * ```
     * // 1
     * { 
     *   hanviet: 'chính', 
     *   nom: '正' 
     * }
     * 
     * // "cát"
     * { 
     *   hanviet: 'cát', 
     *   nom: '吉' 
     * }
     * 
     * // "không biết" => trả nguyên giá trị nếu không dịch được
     * { 
     *   hanviet: 'không biết', 
     *   nom: 'không biết' 
     * }
     * ```
     * @param {*} thang string | number
     */
    translateThang(thang) { // eslint-disable-line
        try {
            return translateMonth(thang, 'both');
        } catch (error) {
            Logger.debug(error);
            return null;
        }
    }

    /**
     * Dịch năm sang chữ Nôm, ví dụ nhập vào năm 2018 sẽ dịch thành
     * ```
     * { 
     *   hanviet: [ 'mậu', 'tuất' ], // theo thứ tự lần lượt là "can" rồi đến "chi"
     *   nom: [ '戊', '戌' ] 
     * }
     * ```
     * 
     * @param {*} nam string | number ví dụ 2018 hoặc "2018"
     */
    translateNam(nam) { // eslint-disable-line
        try {
            return translateYear(Number.parseInt(nam, 10), 'both');
        } catch (error) {
            Logger.debug(error);
            return null;
        }
    }

    /**
     * Dịch bàng động sang chữ Nôm, hàm trả về cấu trúc như sau
     * ```
     * {
     *   qn: 'động',
     *   nom: '洞'
     * }
     * ```
     * @param {string} bd hoặc `bàng` hoặc `động`
     */
    translateBangDong(bd) { // eslint-disable-line
        return {
            qn: bd,
            nom: translateBD(bd),
        };
    }

    /**
     * Dịch hưởng thọ sang chữ Nôm, hàm trả về cấu trúc
     * ```
     * {
     *   qn: 'hường kì di',
     *   nom: '享耆頤'
     * }
     * ```
     * @param {string} huongtho 
     */
    translateHuongTho(huongtho) { // eslint-disable-line
        return {
            qn: huongtho,
            nom: translateHT(huongtho),
        };
    }

    /**
     * Từ điển suggestion cung cấp cho client. Khi gọi hàm này, từ điển sẽ được validate để cập nhật các thay đổi
     * mới nhất để đảm bảo trả về từ điển __up to date__ cho client. Hàm trả về một `Promise`.
     */
    dict4Client() {
        const excluse$Reversed$ = (data) => mapValues(data, (value, key) => {
            if (key === '$reversed$') {
                return null;
            }
            return value.dictByQn;
        });
        return this.validateDict().then(
            () => {
                const {
                    dvhc, diachi, donvima, gioitinh, vanhan, hoten, kinhtritung, ngachso,
                    nguoidungcung, noicung, sao, tenma, tuancung, xungho, ynghe, cungmenh,
                    pdtc
                } = this._dict;
                const embededDict = getEmbededDict();
                const suggestionDics = {
                    dvhc: dvhc.dictByQn,
                    donvima: donvima.dictByQn,
                    gioitinh: gioitinh.dictByQn,
                    vanhan: vanhan.dictByQn,
                    kinhtritung: kinhtritung.dictByQn,
                    nguoidungcung: nguoidungcung.dictByQn,
                    noicung: noicung.dictByQn,
                    sao: sao.dictByQn,
                    tenma: tenma.dictByQn,
                    tuancung: tuancung.dictByQn,
                    ynghe: ynghe.dictByQn,
                    cungmenh: cungmenh.dictByQn,
                    diachi: excluse$Reversed$(diachi),
                    hoten: excluse$Reversed$(hoten),
                    ngachso: excluse$Reversed$(ngachso),
                    xungho: excluse$Reversed$(xungho),
                    pdtc: pdtc.dictByQn,
                };
                return { ...embededDict, ...suggestionDics };
            },
            err => {
                throw err;
            }
        );
    }

    /**
     * Trả về từ điển, dùng với mục đích DEBUG, KHÔNG Edit dữ liệu từ điển
     * TODO: xem xét dùng deep copy để trả về snapshot của từ điển hiện tại và tránh dữ liệu từ điển bị sửa ngoài ý muốn
     */
    get dict() {
        return this._dict;
    }

    /**
     * Từ điển đã load hoặc đã reload thành công, có thể thực hiện các tác vụ dịch từ bây giờ
     * 
     * @returns true/false
     */
    get dictReady() {
        // từ điển chỉ ready khi các từ điển con đều ready
        return every(values(this._subDictLoaded));
    }

    /**
     * Cập nhật trạng thái `changed` của các _sub-dictionary_
     * Trạng thái `changed` nghĩa là _sub-dictionary_ có sự thay đổi về dữ liệu
     * 
     * Ví dụ `whichDictsChanged` truyền vào _{qnnomDic: true, diachi: false}_ sẽ thông báo từ điển 
     * Quốc ngữ - Nôm bị thay đổi dữ liệu
     * 
     * Các field có thể có trong `whichDictsChanged`, các field của chỉ nhận giá trị __true__ hoặc __false__
     * - _dvhc_ - Đơn vị hành chính
     * - _diachi_ - Địa Chỉ
     * - _qnnomDic_ - Quốc ngữ - Nôm từ điển đơn âm tiết
     * - _donvima_ - Đơn vị mã
     * - _gioitinh_ - Giới tính
     * - _vanhan_ - Vận Hạn (ngắn gọn là Hạn)
     * - _hoten_ - Họ tên
     * - _kinhtritung_ - Kinh Trì Tụng
     * - _ngachso_ - Ngạch sớ
     * - _nguoidungcung_ - Người đứng cúng
     * - _noicung_ - Nơi cúng
     * - _sao_ - Sao
     * - _tenma_ - Tên mã
     * - _tuancung_ - Tuần cúng
     * - _xungho_ - Xưng hô
     * - _ynghe_ - Y nghệ
     * - _cungmenh_ - Cung Mệnh
     * - _namtao_ - Nam Tào
     * - _bacdau_ - Bắc Đẩu
     * - _hanhbinh_ - Hành binh
     * - _hanhkhien_ - Hành khiển
     * - _taophanquan_ - Tào phán quan
     * - _kimdongngocnu_ - Kim Đồng Ngọc Nữ
     * - _sugiacongtao_ - Sứ giả công tào
     * - _phattru_ - Phật Trụ
     * - _taoquanBDCMTQ_ - Tào quan Bắc Đẩu Chư Mệnh Tinh Quân
     * - _taoquanBanMenh_ - Tào quan Bản Mệnh
     * - _taoquanChau_ - Tào quan Châu
     * - _taoquanQuoc_ - Tào quan Quốc
     * - _taoquanNTNam_ - Tào quan Nguyên thần Nam
     * - _taoquanNTNu_ - Tào quan Nguyên thần Nữ
     * - _taoquanQCBM_ - Tào quan Quan cai Bản Mệnh
     * - _taoquanKho_ - Tào quan Kho
     * - _taoquanKinh_ - Tào quan Kinh
     * - _taoquanTien_ - Tào quan Tiền
     * - _taoquanTTTC_ - Tào quan Trung Thiên Tinh Chúa
     * - _taoquanQTC_ - Tào quan Quan Trông Coi
     * - _namthuongthanh_ - Nam Thượng Thanh
     * - _nuthientao_ - Nữ Thiên Tào
     * - _pdtc_ - Pháp Danh Thầy Cúng
     * - _taoquanOthers_ - Tào quan Others
     * 
     * @param {*} whichDictsChanged object chứa 0 hoặc nhiều flag đánh dấu _sub-dictionary_ bị thay đổi dữ liệu
     */
    noticeSubDictChanged(whichDictsChanged = {}) {
        // những từ điển được thông báo là changed sẽ bị đánh dấu chưa loaded để các tác vụ dịch chạy sau
        // sẽ tự động thực thi load lại những từ điển này.
        const realDictsChanged = mapValues(pickBy(whichDictsChanged), () => false);
        this._subDictLoaded = { ...this._subDictLoaded, ...realDictsChanged };
        each(keys(realDictsChanged), dictName => {
            Logger.debug(`>>> từ điển ${dictName} được trigged thay đổi`);
        });
    }
}


export default Translator;
