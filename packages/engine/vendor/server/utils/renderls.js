/*
 * Render lòng sớ
 */
import flatten from 'lodash/flatten';
import isEmpty from 'lodash/isEmpty';
import maxBy from 'lodash/maxBy';
import fill from 'lodash/fill';
import compact from 'lodash/compact';
import map from 'lodash/map';
import includes from 'lodash/includes';
import each from 'lodash/each';
import words from 'lodash/words';
import zip from 'lodash/zip';
import flattenDeep from 'lodash/flattenDeep';
import isNil from 'lodash/isNil';
import filter from 'lodash/filter';
import trim from 'lodash/trim';
import zipWith from 'lodash/zipWith';
import sumBy from 'lodash/sumBy';
import values from 'lodash/values';
import mapValues from 'lodash/mapValues';
import util from 'util';
import Engine from '../vlstpl_engine/engine';
// Dữ liệu lấy qua seam `data/loaders` (mặc định đọc legacy models, có thể thay bằng snapshot).
import { loaders as Loaders } from '../data/loaders';
import * as DataChinhTien from '../data/methods/ChinhTien';
import * as DataDiaChiCung from '../data/methods/DiaChiCung';
import * as DataGiaTien from '../data/methods/GiaTien';
import * as DataThongTinCung from '../data/methods/ThongTinCung';
import * as DataTinChu from '../data/methods/TinChu';

import * as Tags from '../vlstpl_engine/constant';
import common, { convertTen, convertModernAddress, convertAddress, convertDiaChi } from './common';
import Translator from '../translator/general';
import Logger from './Logger';
import {
    RENDER_CONFIG_CHINH_TIEN,
    RENDER_CONFIG_GIA_TIEN,
    RENDER_CONFIG_CUNG,
    RENDER_CONFIG_LONG_SO,
    RENDER_CONFIG_DIA_CHI,
    RENDER_CONFIG_TIN_CHU,
    RENDER_CONFIG_LONG_SO_PROPERTY_CHU_HO,
    RENDER_CONFIG_LONG_SO_PROPERTY_TEN_SO,
    RENDER_CONFIG_TIN_CHU_PROPERTY_ALL_IN_ONE,
    RENDER_CONFIG_TIN_CHU_PROPERTY_CUNG_MENH,
    RENDER_CONFIG_TIN_CHU_PROPERTY_DONG_BANG_LAM,
    RENDER_CONFIG_TIN_CHU_PROPERTY_HO_TEN,
    RENDER_CONFIG_TIN_CHU_PROPERTY_NAM_SINH,
    RENDER_CONFIG_TIN_CHU_PROPERTY_NGAT_DONG,
    RENDER_CONFIG_TIN_CHU_PROPERTY_RUT_GON,
    RENDER_CONFIG_TIN_CHU_PROPERTY_SAO,
    RENDER_CONFIG_TIN_CHU_PROPERTY_SO_TUOI,
    RENDER_CONFIG_TIN_CHU_PROPERTY_XUNG_HO,
    RENDER_CONFIG_CUNG_PROPERTY_NAM_CUNG,
    RENDER_CONFIG_CUNG_PROPERTY_NGAY_CUNG,
    RENDER_CONFIG_CUNG_PROPERTY_THANG_CUNG,
    RENDER_CONFIG_DIA_CHI_PROPERTY_NGAT_DONG,
    RENDER_CONFIG_DIA_CHI_PROPERTY_QUOC_GIA,
    RENDER_CONFIG_DIA_CHI_PROPERTY_RUT_GON,
    RENDER_CONFIG_CHINH_TIEN_PROPERTY_ALL_IN_ONE,
    RENDER_CONFIG_CHINH_TIEN_PROPERTY_HO_TEN,
    RENDER_CONFIG_CHINH_TIEN_PROPERTY_NGAT_DONG,
    RENDER_CONFIG_CHINH_TIEN_PROPERTY_RUT_GON,
    RENDER_CONFIG_GIA_TIEN_PROPERTY_ALL_IN_ONE,
    RENDER_CONFIG_GIA_TIEN_PROPERTY_AN_TANG,
    RENDER_CONFIG_GIA_TIEN_PROPERTY_HO_TEN,
    RENDER_CONFIG_GIA_TIEN_PROPERTY_NAM_MAT,
    RENDER_CONFIG_GIA_TIEN_PROPERTY_NGAT_DONG,
    RENDER_CONFIG_GIA_TIEN_PROPERTY_NGAY_MAT,
    RENDER_CONFIG_GIA_TIEN_PROPERTY_RUT_GON,
    RENDER_CONFIG_GIA_TIEN_PROPERTY_THANG_MAT,
    RENDER_CONFIG_GIA_TIEN_PROPERTY_XUNG_HO,
} from '../constants/render';
import ModelConsts from '../constants/models';
import { DVHC_NON_FLIP } from '../constants/common';

/**
 * Tách văn bản Nôm thành mảng các kí tự liên tiếp, hàm xử lý được vấn đề surrogate pair,
 * Trường hợp text = null hoặc undefined thì hàm trả về mảng rỗng []
 *
 * @param {string} text
 */
const splitNomText = (text) => {
    // nếu text là null/undefined thì trả về mảng rỗng
    if (!text) return [];
    // một số trường hợp đặc biệt như số nhà, ngõ ngách có tên chẳng hạn như '745a' thì cần giữ nguyên
    if (/^[A-Za-z0-9]+$/.test(text)) return [text];
    // trường hợp text Nôm nhưng có lẫn số ví dụ 垃12 thì sẽ được tách thành '垃' và 12
    const result = common.breakWords(text).map(item => {
        if (/^\d+$/.test(item)) {
            return item;
        } else if (common.isCJKV(item)) {
            return common.splitNomText(item);
        }
        return item;
    });
    return flatten(result);
};

/**
 * Tách văn bản Quốc ngữ thành các từ phân biệt nhau bởi kí tự trắng
 * Nếu text = null hoặc undefined thì trả về mảng rỗng []
 *
 * Hàm này nên dùng thay thế hàm lodash.words, ví dụ 'tổ K34' nên được tách thành 2 từ
 * 'tổ' và 'K34', trong khi lodash.words tách thành 3 từ 'tổ', 'K' và '34'
 *
 * @param {string} text
 */
const splitQnText = text => {
    // một số trường hợp dù text là empty string nhưng éo hiểu sao vẫn pass text !== ''
    // lúc đấy text là một object do vậy typeof text === 'string' giúp giải quyết bug
    // text.trim is not a funtion! Holyshit JS buggy!
    if (text !== '' && typeof text === 'string') {
        // Logger.debug('text', `"${text}"`, typeof text);
        const textStripped = text.trim();
        if (textStripped) return textStripped.split(/\s+/g);
    }
    return [];
};

/**
 * Load cấu hình cell và layout lòng sớ từ mongo, hàm trả về cấu trúc
 * ```
 {
    printingConfig: {
      paper: 'A3',
      width: 800,
      height: 600,
      top: 1,
      left: 2,
      bottom: 3,
      right: 4,
      cpc: 50,
    },
    contentLayout: {
      isHienBanMenhSinh: true, // chi tiết tham khảo Model SettingsSo
      isHienHanhCanh: false,
      ...
    }
  }
  ```
 */
export const loadConfigDefault = async () => {
    const settings = await Loaders.settings();
    const { cauHinhIn } = settings;
    if (!cauHinhIn || isEmpty(cauHinhIn)) {
        throw new Error('SettingsSo chưa thiết lập cấu hình in mặc định!');
    }
    // delete settings.cauHinhIn;
    return {
        printingConfig: cauHinhIn,
        contentLayout: settings,
    };
};

/**
 * Padding các cell rỗng vào cuối mỗi cột để đảm bảo số phần tử của mỗi cột là bằng nhau
 * do vậy render lòng sớ với flexbox sẽ trông đẹp hơn.
 *
 * @param {array} columns mỗi phần tử là một mảng chứa các kí tự thuộc cột
 * @param {number} maxWords
 */
const paddingEmptyCellsToTail = (columns, maxWords) => {
    let maxCells = maxBy(columns, column => (column || []).length); // cột chứa nhiều cells nhất
    maxCells = Math.max((maxCells || []).length, maxWords);
    for (let i = 0; i < columns.length; i++) {
        const column = columns[i];
        if (column) {
            column.push(...fill(Array(maxCells - column.length), '!@'));
        }
    }
};

/**
 * Engine's instance để render lòng sớ
 */
const engine = Engine.instance;

const fetchGiaQuyen = async giaQuyen => {
    const promises = map(giaQuyen, async tinchuId => {
        const tinchu = await Loaders.tinchu(tinchuId);
        let tinchuMetadata;
        if (tinchu) {
            try {
                const translationPromises = [
                    DataTinChu.translateXungHo(tinchu).catch(() => null),
                    DataTinChu.translateProperName(tinchu),
                    DataTinChu.translateGender(tinchu).catch(() => null),
                    DataTinChu.translatePhapDanh(tinchu).catch(() => null), // không có pháp danh
                    DataTinChu.translateSao(tinchu).catch(() => null), // tín chủ tuổi < 10 hoặc > 90
                    DataTinChu.translateVanHan(tinchu).catch(() => null), // tín chủ tuổi < 10 hoặc > 88
                    DataTinChu.translateCungMenh(tinchu).catch(() => null),
                    DataTinChu.translateBangDong(tinchu), // có thể là undefined nếu tuổi tín chủ < 10 hoặc > 121
                    DataTinChu.translateYoB(tinchu).catch(() => null), // không có năm sinh của tín chủ
                    DataTinChu.translateTuoiChuoc(tinchu), // có thể undefined
                    DataTinChu.familyRole(tinchu), // có thể null
                    DataTinChu.translateMoB(tinchu).catch(() => null),
                    DataTinChu.translateDoB(tinchu).catch(() => null),
                    tinchu.dob, // Date object,
                    DataTinChu.translateNgachSo(tinchu).catch(() => null), // ngạch sớ riêng
                ];
                const [
                    xungho, properName, gender, phapdanh, sao, han, cungmenh, bangdong,
                    canchiYoB, tuoichuoc, familyRole, mob, dob, tcBirthday, ngachsoRieng
                ] = await Promise.all(translationPromises);
                const ageAL = tcBirthday ? DataTinChu.age(tinchu, true) : null;
                const ageDL = tcBirthday ? DataTinChu.age(tinchu, false) : null;
                tinchuMetadata = {
                    xungho,
                    properName,
                    gender,
                    phapdanh,
                    sao,
                    han,
                    cungmenh,
                    ageAL,
                    ageDL,
                    bangdong,
                    canchiYoB,
                    tuoichuoc,
                    familyRole,
                    mob, // tháng sinh
                    dob, // ngày sinh
                    tcBirthday, // sinh nhật tín chủ - Date object
                    hoh: tinchu.hoh,
                    nsRieng: ngachsoRieng,
                };
            } catch (error) {
                Logger.error(`[method fetchGiaQuyen] bỏ qua tín chủ ${tinchu.properName.fullname} ${tinchuId}`, error);
                // console.error(error);
            }
        }
        return tinchuMetadata;
    });
    // mảng này có thể có các phẩn tử null/undefined do tín chủ bị deactive (active = false)
    let dsTinChu = await Promise.all(promises);
    // lọc bỏ các item có thể bị null/undefined
    dsTinChu = dsTinChu.filter(item => !!item); // .sort((a, b) => (b.hoh - a.hoh));
    // giữ nguyên danh sách tín chủ như hiển thị lúc nhập liệu nhưng chủ hộ được đưa lên đầu danh sách
    const hohPos = dsTinChu.findIndex(user => user.hoh);
    if (hohPos < 0) {
        // không có chủ hộ trong danh sách, thiết lập người đầu tiên trong danh sách làm chủ hộ    
        dsTinChu[0].hoh = true;
    } else {
        const hohUser = dsTinChu.splice(hohPos, 1);
        dsTinChu.splice(0, 0, ...hohUser);
    }
    return dsTinChu;
};

const fetchCacDiaChiCung = async (cacDiaChiCung, lsLang) => {
    const { isTranslateNumber = false } = await Loaders.settings();
    const promises = map(cacDiaChiCung, async dccId => {
        const thongTinDiaChi = await Loaders.diaChiCung(dccId);
        let dccMetadata;
        if (thongTinDiaChi) {
            try {
                const [diaChi, yNgheTrans] = await Promise.all([
                    DataDiaChiCung.translateAddress(thongTinDiaChi, 'nom', lsLang === 'songngu' ? false : isTranslateNumber).catch(ex => ({ error: ex.message })),
                    DataDiaChiCung.translateYNghe(thongTinDiaChi).catch(ex => ({ error: ex.message })),
                ]);
                const dc = convertDiaChi(diaChi);

                // const [address, ynghe] = await Promise.all([
                //     dcc.translateAddress(),
                //     dcc.translateYNghe()
                // ]);
                // const { flipFlags } = dcc;
                // address.forEach((item, idx) => {
                //     item.flip = !!flipFlags[idx];
                // });
                dccMetadata = {
                    address: dc,
                    ynghe: yNgheTrans[0] || {}
                };
            } catch (error) {
                Logger.error(`[method fetchCacDiaChiCung] bỏ qua địa chỉ cúng ${dccId} do`, error);
                // console.error(error);
            }
        }
        return dccMetadata;
    });
    // có những phần tử null/undefined do địa chỉ bị set active=false
    const dsDcc = await Promise.all(promises);
    // lọc bỏ các item bị null/undefined
    return dsDcc.filter(item => !!item);
};

const fetchCacThongtinCung = async (cacThongtinCung) => {
    const promises = map(cacThongtinCung, async ttcId => {
        const ttc = await Loaders.thongTinCung(ttcId);
        let ttcMetadata;
        if (ttc) {
            try {
                const [noicung, tuancung, giocung, ngaycung, cacngachso] = await Promise.all([
                    DataThongTinCung.translateNoiCung(ttc).catch(() => null),
                    DataThongTinCung.translateTuanCung(ttc).catch(() => null),
                    DataThongTinCung.translateGioCung(ttc).catch(() => null),
                    DataThongTinCung.translateNgayCungAL(ttc).catch(() => null),
                    DataThongTinCung.translateCacNgachSo(ttc).catch(() => null),
                ]);
                ttcMetadata = {
                    noicung,
                    tuancung,
                    giocung,
                    ngaycung,
                    cacngachso,
                    nsChinh: cacngachso[0],
                };
            } catch (error) {
                Logger.error(`[method fetchCacThongtinCung] bỏ qua thông tin cúng ${ttcId} do`, error);
                // console.error(error);
            }
        }
        return ttcMetadata;
    });
    // có lẫn những phần tử null/undefined do active=false
    const dsTtc = await Promise.all(promises);
    // lọc bỏ các item bị null/undefined
    return dsTtc.filter(item => !!item);
};

const fetchCacChinhTien = async (cacChinhtien) => {
    const promises = map(cacChinhtien, async chinhtienId => {
        const chinhtien = await Loaders.chinhTien(chinhtienId);
        let chinhtienMetadata;
        if (chinhtien) {
            try {
                const [
                    nguoidungcung, xungho, properName, gender, yob, yod, mod, dod, hod,
                    tuancung, cactienma, cackinh, antang, huongtho, xungHoTho
                ] = await Promise.all([
                    DataChinhTien.translateNDC(chinhtien).catch(() => null),
                    DataChinhTien.translateXungho(chinhtien),
                    DataChinhTien.translateProperName(chinhtien),
                    DataChinhTien.translateGender(chinhtien).catch(() => null), // giới tính chính tiến
                    DataChinhTien.translateYoB(chinhtien).catch(() => null), // năm sinh
                    DataChinhTien.translateYoD(chinhtien).catch(() => null), // năm mất
                    DataChinhTien.translateMoD(chinhtien).catch(() => null), // tháng mất
                    DataChinhTien.translateDoD(chinhtien).catch(() => null), // ngày mất
                    DataChinhTien.translateHoD(chinhtien).catch(() => null), // giờ mất
                    DataChinhTien.translateTuanCung(chinhtien).catch(() => null),
                    DataChinhTien.translateCacTienMa(chinhtien).catch(() => null),
                    DataChinhTien.translateCacKinhTriTung(chinhtien).catch(() => null),
                    DataChinhTien.translateAnTang(chinhtien).catch(() => null),
                    DataChinhTien.huongtho(chinhtien),
                    DataChinhTien.translateHuongTho(chinhtien).catch(() => null),
                ]);
                chinhtienMetadata = {
                    nguoidungcung,
                    xungho,
                    properName,
                    gender,
                    yob,
                    yod,
                    mod,
                    dod,
                    hod,
                    tuancung,
                    cactienma,
                    cackinh,
                    antang: antang ? convertDiaChi(antang) : [],
                    huongtho,
                    xungHoTho
                };
            } catch (error) {
                Logger.error(`[method fetchCacChinhTien] bỏ qua chính tiến ${chinhtien.properName.fullname} ${chinhtienId} do`, error);
                // console.error(error);
            }
        }
        return chinhtienMetadata;
    });
    // có lẫn những phần tử null/undefined do active = false
    const dsChinhtien = await Promise.all(promises);
    // lọc bỏ các item null/undefined
    return dsChinhtien.filter(item => !!item);
};

const fetchCacGiaTien = async (cacGiatien) => {
    const promises = map(cacGiatien, async giatienId => {
        const giatien = await Loaders.giaTien(giatienId);
        let giatienMetadata;
        if (giatien) {
            try {
                const [xungho, properName, dod, cactienma, cackinh, antang] = await Promise.all([
                    DataGiaTien.translateXungho(giatien).catch(() => null),
                    DataGiaTien.translateProperName(giatien),
                    DataGiaTien.translateDoD(giatien).catch(() => null),
                    DataGiaTien.translateCacTienMa(giatien).catch(() => null),
                    DataGiaTien.translateCacKinhTriTung(giatien).catch(() => null),
                    DataGiaTien.translateAnTang(giatien).catch(() => null),
                ]);
                giatienMetadata = {
                    xungho,
                    properName,
                    dod,
                    cactienma,
                    cackinh,
                    antang: antang ? convertDiaChi(antang) : [],
                };
            } catch (error) {
                Logger.error(`[method fetchCacGiaTien] bỏ qua gia tiên ${giatien.properName.fullname} ${giatienId} do`, error);
                // console.error(error);
            }
        }
        return giatienMetadata;
    });
    // mảng có thể chứa các item undefined/null do gia tiên bị deactive (active = false)
    const dsGiatien = await Promise.all(promises);
    // lọc các item null/undefined
    return dsGiatien.filter(item => !!item);
};

/**
 * Shaping địa chỉ thành format mà có thể điền vào lòng sớ
 *
 * @param {array} address
 * @param {boolean} ignoreAreaUnit
 */
// const shapeAddress = (address, ignoreAreaUnit = false) => {
//     const addressQn = [];
//     const addressNom = [];
//     // địa chỉ hiện tại đang theo chiều viết thuận nhưng sớ yêu cầu viết ngược địa chỉ
//     each(reverse(address), triple => {
//         const { areaUnit, location, flip } = triple;
//         const nomLocChars = [];
//         const qnLocChars = [];
//         const nomAUChars = [];
//         const qnAUChars = [];
//         each(location, item => {
//             const { qn, nom } = item;
//             nomLocChars.push(splitNomText(nom));
//             // qnLocChars.push(words(qn)); // trường hợp '745a' bị dịch dịch thành '745' và 'a'
//             qnLocChars.push(splitQnText(qn));
//         });
//         if (!ignoreAreaUnit) {
//             each(areaUnit || [], item => {
//                 const { qn, nom } = item;
//                 nomAUChars.push(splitNomText(nom));
//                 qnAUChars.push(words(qn));
//             });
//         }
//         if (flip) {
//             // đơn vị hành chính rồi đến địa điểm
//             addressNom.push(...nomAUChars);
//             addressNom.push(...nomLocChars);
//             addressQn.push(...qnAUChars);
//             addressQn.push(...qnLocChars);
//         } else {
//             // địa điểm rồi đến đơn vị hành chính
//             addressNom.push(...nomLocChars);
//             addressNom.push(...nomAUChars);
//             addressQn.push(...qnLocChars);
//             addressQn.push(...qnAUChars);
//         }
//     });
//     return { nom: flattenDeep(addressNom), qn: flattenDeep(addressQn) };
// };

const shapeAddress = (address, ignoreAreaUnit = false) => {
    const qnDc = [];
    const nomDc = [];
    const keywords = process.env.DVHC_NON_FLIP ? process.env.DVHC_NON_FLIP.split(',').map(s => s.trim().toLowerCase()) : DVHC_NON_FLIP;
    keywords.push(''); // fix lỗi không có dvhc thì không flip
    (address || []).reverse().forEach(({
        diaChi, diaChiNom, dvhc, dvhcNom
    }) => {
        // gói trong từng tuple để hỗ trợ break column ở phase sau
        const qn = [];
        const nom = [];
        const flip = !includes(keywords, (dvhc || '').toLowerCase());
        if (!ignoreAreaUnit) {
            qn.push(...(((flip ? dvhc : diaChi) || '').split(/\s+/g)));
            nom.push(...splitNomText(flip ? dvhcNom : diaChiNom));
            if (dvhc) qn.push(...(((flip ? diaChi : dvhc) || '').split(/\s+/g)));
            if (dvhcNom) nom.push(...splitNomText(flip ? diaChiNom : dvhcNom));
        } else {
            qn.push(...((diaChi || '').split(/\s+/g)));
            nom.push(...splitNomText(diaChiNom));
        }
        qnDc.push(qn);
        nomDc.push(nom);
    });
    return { qn: qnDc, nom: nomDc };
};

const cpcByLang = (printingConfiguration, lang) => {
    if (lang === 'songngu') {
        return printingConfiguration.cpcsn || 30;
    } else if (lang === 'qn') {
        return printingConfiguration.cpcqn || 30;
    }
    return printingConfiguration.cpc || 30;
};

/**
 * Build cấu trúc dữ liệu để điền vào `<địa chỉ>` placeholder
 *
 * @param {array} cacDCC mảng các địa chỉ cúng đọc từ mongo
 * @param {*} layoutCfg cấu hình lòng sớ mặc định
 * @param {*} llsRules cấu hình liêm luật sớ
 * @param {string} lsName tên lòng sớ
 * @param {string} lsLang ngôn ngữ của lòng sớ `qn` | `nom` | `songngu`
 */
const buildDiaChi = (cacDCC, layoutCfg, llsRules, lsName, lsLang, printingConfig) => {
    const ruleDiaChi = llsRules[RENDER_CONFIG_DIA_CHI];
    const diachiRutGon = ruleDiaChi[RENDER_CONFIG_DIA_CHI_PROPERTY_RUT_GON];
    const addressOwnEachColumn = ruleDiaChi[RENDER_CONFIG_DIA_CHI_PROPERTY_NGAT_DONG];
    const supportCountryName = ruleDiaChi[RENDER_CONFIG_DIA_CHI_PROPERTY_QUOC_GIA];
    // let addressOwnEachColumn = layoutCfg.isNgatDongDiaChi;
    // let diachiRutGon = layoutCfg.isRutGonDiaChi;
    let addressQn = [];
    let addressNom = [];
    // if (isBoolean(layoutCfgRT.isNgatDongDiaChi)) addressOwnEachColumn = layoutCfgRT.isNgatDongDiaChi;
    // if (isBoolean(layoutCfgRT.isRutGonDiaChi)) diachiRutGon = layoutCfgRT.isRutGonDiaChi;

    const maxWordsEachCol = cpcByLang(printingConfig, lsLang);
    const maxWords = addressOwnEachColumn ? Number.MAX_SAFE_INTEGER : (maxWordsEachCol || 30);
    let pos = 0;
    let aggCounter = 0;
    let prevPos = 0;

    const TOO_CLOSE_DISTANCE = 4; // Math.round(0.1 * maxWords);

    const markColumnBreakIfNecessary = (qn, nom, maxWords, nullCounter) => {
        pos = aggCounter + (qn.length - nullCounter);

        const countWords = pos - prevPos;
        const offset = Math.abs(countWords - maxWords);

        if (countWords > maxWords || offset < TOO_CLOSE_DISTANCE) {
            // đánh dấu để ngắt dòng
            qn.push(null);
            nom.push(null);
            prevPos = pos;
            return 1;
        }
        return 0;
    };

    let yNghe;

    each(cacDCC || [], (dcc, idx) => {
        if (dcc) {
            const { address, ynghe } = dcc;
            // const { qn: yNgheQn, nom: yNgheNom } = ynghe || {};
            const { qn: dcQn, nom: dcNom } = shapeAddress(address, diachiRutGon); // trả về { qn: [['tổ', 'kiên', 'thành'], ['gia', 'số', '84'], ...], nom: [...]}

            const diachicungQn = [];
            const diachicungNom = [];

            let nullCounter = 0;

            if (idx === 0 && supportCountryName) {
                diachicungQn.push(...words(diachiRutGon ? 'Việt Nam' : 'Việt Nam Quốc'));
                diachicungNom.push(...splitNomText(diachiRutGon ? '越南' : '越南國'));
            }

            if (!yNghe) yNghe = ynghe;

            zip(dcQn, dcNom).forEach(([unitQn, unitNom]) => {
                diachicungQn.push(...unitQn);
                diachicungNom.push(...unitNom);
                nullCounter += markColumnBreakIfNecessary(diachicungQn, diachicungNom, maxWords, nullCounter);
            });

            // const dccNomYNghe = [...(supportCountryName ? splitNomText('越南囯') : []), ...dcNom, ...splitNomText(yNgheNom)];
            // const dccQnYNghe = [...(supportCountryName ? words('Việt Nam Quốc') : []), ...dcQn, ...words(yNgheQn)];

            if (idx === cacDCC.length - 1 && yNghe) {
                diachicungQn.push(...words(yNghe.qn));
                diachicungNom.push(...splitNomText(yNghe.nom));
            }

            aggCounter += (diachicungQn.length - nullCounter);

            addressNom.push(common.capitalizeText(flatten(diachicungNom)));
            addressQn.push(common.capitalizeText(flatten(diachicungQn)));

            if (addressOwnEachColumn) {
                addressQn.push(null);
                addressNom.push(null);
            }
        }
    });

    // if (!addressOwnEachColumn) {
    //     addressNom = [flattenDeep(addressNom)];
    //     addressQn = [flattenDeep(addressQn)];
    // }

    const breakItemsToColumns = items => {
        const result = [];
        let col = [];
        items.push(null);
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (!item && col.length) {
                result.push(col);
                col = [];
            } else if (item) {
                col.push(item);
            }
        }
        return result;
    };

    addressQn = breakItemsToColumns(flattenDeep(addressQn));
    addressNom = breakItemsToColumns(flattenDeep(addressNom));

    if (!addressOwnEachColumn) {
        paddingEmptyCellsToTail(addressQn, maxWords);
        paddingEmptyCellsToTail(addressNom, maxWords);
    }

    if (lsLang === 'nom') return { nom: addressNom };
    if (lsLang === 'qn') return { qn: addressQn };

    return { nom: addressNom, qn: addressQn };
};

/**
 * Cấu trúc dữ liệu điền vào `<danh sách chính tiến>`
 *
 * @param {array} cacChinhTien mảng các chính tiến đọc từ mongodb
 * @param {*} layoutCfg cấu hình lòng sớ mặc định
 * @param {*} llsRules cấu hình liêm luật sớ
 * @param {*} lsName tên lòng sớ
 * @param {*} lsLang ngôn ngữ dùng trong lòng sớ
 */
const buildDanhSachChinhTien = (cacChinhTien, layoutCfg, llsRules, lsName, lsLang) => {
    // const chinhtienRules = llsRules[RENDER_CONFIG_CHINH_TIEN];

    let cacChinhTienQn = [];
    let cacChinhTienNom = [];

    each(cacChinhTien || [], chinhtien => {
        if (chinhtien) {
            const {
                // nguoidungcung,
                // xungho,
                properName, // [[{ qn, nom }, ...], ...]
                // yob,
                // yod,
                // hod,
                // tuancung,
                // cactienma,
                // cackinh,
                // antang,
                // huongtho
            } = chinhtien;
            const chinhtienQn = [];
            const chinhtienNom = [];
            // proper name
            const properNameFlat = flattenDeep(properName);
            for (let i = 0; i < properNameFlat.length; i++) {
                const tenrieng = properNameFlat[i];
                // trường hợp tên chỉ có họ và tên riêng thì tên đệm là null
                if (tenrieng) {
                    chinhtienQn.push(tenrieng.qn);
                    chinhtienNom.push(tenrieng.nom);
                }
            }

            cacChinhTienQn.push(common.capitalizeText(flattenDeep(chinhtienQn)));
            cacChinhTienNom.push(common.capitalizeText(flattenDeep(chinhtienNom)));
        }
    });
    // các chính tiến nối tiếp nhau
    cacChinhTienNom = [flattenDeep(cacChinhTienNom)];
    cacChinhTienQn = [flattenDeep(cacChinhTienQn)];
    if (lsLang === 'nom') return { nom: cacChinhTienNom };
    if (lsLang === 'qn') return { qn: cacChinhTienQn };
    return { nom: cacChinhTienNom, qn: cacChinhTienQn };
};

/**
 * Cấu trúc dữ liệu điền vào `<danh sách gia tiên>`
 *
 * @param {array} cacGiaTien mảng các gia tiên đọc từ mongodb
 * @param {*} layoutCfg cấu hình lòng sớ mặc định
 * @param {*} llsRules cấu hình liêm luật sớ
 * @param {*} lsName tên lòng sớ
 * @param {*} lsLang ngôn ngữ dùng trong lòng sớ
 */
const buildDanhSachGiaTien = (cacGiaTien, layoutCfg, llsRules, lsName, lsLang, printingConfig) => {
    const giatienRules = llsRules[RENDER_CONFIG_GIA_TIEN];

    const giatienOwnEachColumn = giatienRules[RENDER_CONFIG_GIA_TIEN_PROPERTY_NGAT_DONG];
    const hienNgayMat = giatienRules[RENDER_CONFIG_GIA_TIEN_PROPERTY_NGAY_MAT];
    const hienThangMat = giatienRules[RENDER_CONFIG_GIA_TIEN_PROPERTY_THANG_MAT];
    const hienNamMat = giatienRules[RENDER_CONFIG_GIA_TIEN_PROPERTY_NAM_MAT];
    const hienAnTang = giatienRules[RENDER_CONFIG_GIA_TIEN_PROPERTY_AN_TANG];
    const hienXungHo = giatienRules[RENDER_CONFIG_GIA_TIEN_PROPERTY_XUNG_HO];

    let cacGiaTienQn = [];
    let cacGiaTienNom = [];

    const maxWordsEachCol = cpcByLang(printingConfig, lsLang);
    const maxWords = giatienOwnEachColumn ? Number.MAX_SAFE_INTEGER : (maxWordsEachCol || 30);
    let pos = 0;
    let aggCounter = 0;
    let prevPos = 0;

    const TOO_CLOSE_DISTANCE = 4; // Math.round(0.1 * maxWords);

    const markColumnBreakIfNecessary = (qn, nom, maxWords, nullCounter) => {
        pos = aggCounter + (qn.length - nullCounter);

        const countWords = pos - prevPos;
        const offset = Math.abs(countWords - maxWords);

        if (countWords > maxWords || offset < TOO_CLOSE_DISTANCE) {
            // đánh dấu để ngắt dòng
            qn.push(null);
            nom.push(null);
            prevPos = pos;
            return 1;
        }
        return 0;
    };

    // const markToBreak = [];
    // let counter = 0;

    each(cacGiaTien || [], (giatien, idx) => {
        if (giatien) {
            const {
                xungho, // { qn, nom } có thể null
                properName, // [[{ qn, nom }, ...], ...]
                dod, // có thể null, xem mô tả chi tiết của hàm translateDoD ở file models/GiaTien.js
                // cactienma, // có thể null
                // cackinh, // có thể null
                antang // có thể null
            } = giatien;
            const giatienQn = [];
            const giatienNom = [];

            let nullCounter = 0;

            // xưng hô
            if (hienXungHo && xungho) {
                giatienQn.push(...words(xungho.qn));
                giatienNom.push(...splitNomText(xungho.nom));
            }
            nullCounter += markColumnBreakIfNecessary(giatienQn, giatienNom, maxWords, nullCounter);

            // tên riêng
            const properNameFlat = flattenDeep(properName);
            for (let i = 0; i < properNameFlat.length; i++) {
                const tenrieng = properNameFlat[i];
                // trường hợp tên chỉ có họ và tên riêng thì tên đệm là null
                if (tenrieng) {
                    giatienQn.push(tenrieng.qn);
                    giatienNom.push(tenrieng.nom);
                }
            }

            nullCounter += markColumnBreakIfNecessary(giatienQn, giatienNom, maxWords, nullCounter);

            // ngày tháng năm mất
            if ((hienNgayMat || hienThangMat || hienNamMat) && dod) {
                giatienQn.push('Kỵ');
                giatienNom.push('忌');
                const { y, m, d } = dod || {};
                if (hienNgayMat && d) {
                    const { hanviet, nom, name } = d;
                    giatienQn.push(...words(hanviet));
                    giatienNom.push(...splitNomText(nom));
                    giatienQn.push('Nhật');
                    giatienNom.push('㝵');
                }
                if (hienThangMat && m) {
                    const { hanviet, nom, name } = m;
                    giatienQn.push(...words(hanviet));
                    giatienNom.push(...splitNomText(nom));
                    giatienQn.push('Nguyệt');
                    giatienNom.push('𣎃');
                }
                if (hienNamMat && y) {
                    const { hanviet, nom, name } = y;
                    giatienQn.push(...words(hanviet));
                    giatienNom.push(...splitNomText(nom));
                    giatienQn.push('Niên');
                    giatienNom.push('年');
                }
                nullCounter += markColumnBreakIfNecessary(giatienQn, giatienNom, maxWords, nullCounter);
            }
            // an táng
            if (hienAnTang && antang) {
                const { nom: antangNom, qn: antangQn } = shapeAddress(antang || [], false);
                zip(antangQn, antangNom).forEach(([unitQn, unitNom]) => {
                    giatienQn.push(...unitQn);
                    giatienNom.push(...unitNom);
                    nullCounter += markColumnBreakIfNecessary(giatienQn, giatienNom, maxWords, nullCounter);
                });
            }

            aggCounter += (giatienQn.length - nullCounter);

            cacGiaTienQn.push(common.capitalizeText(flatten(giatienQn)));
            cacGiaTienNom.push(common.capitalizeText(flatten(giatienNom)));

            if (giatienOwnEachColumn) {
                cacGiaTienQn.push(null);
                cacGiaTienNom.push(null);
            }

            // // TODO: tạm fix danh sách gia tiên để hiển thị đúng
            // counter++;
            // if (xungho && dod && antang) {
            //     // đầy đủ các trường thì 2 gia tiên 1 cột
            //     const isBreak = (counter % 2 === 0);
            //     markToBreak.push(isBreak);
            //     if (isBreak) counter = 0;
            // } else if (xungho || dod) {
            //     // thiếu an táng thì 3 gia tiên 1 cột
            //     const isBreak = (counter % 3 === 0);
            //     markToBreak.push(isBreak);
            //     if (isBreak) counter = 0;
            // } else {
            //     // chỉ mỗi tên thì 4 gia tiên 1 cột
            //     const isBreak = (counter % 4 === 0);
            //     markToBreak.push(isBreak);
            //     if (isBreak) counter = 0;
            // }
        }
    });
    // các gia tiên nối tiếp nhau
    // if (!giatienOwnEachColumn) {
    //     // cacGiaTienNom = [flattenDeep(cacGiaTienNom)];
    //     // cacGiaTienQn = [flattenDeep(cacGiaTienQn)];
    //     // TODO: fix ngắt dòng theo yêu cầu
    //     const gtNom = [];
    //     const gtQn = [];
    //     let buffNom = [];
    //     let buffQn = [];
    //     zip(cacGiaTienNom, cacGiaTienQn, markToBreak).forEach(([nom, qn, mark]) => {
    //         buffNom.push(nom);
    //         buffQn.push(qn);
    //         if (mark) {
    //             gtNom.push(flattenDeep(buffNom));
    //             gtQn.push(flattenDeep(buffQn));
    //             buffNom = [];
    //             buffQn = [];
    //         }
    //     });
    //     if (!isEmpty(buffNom)) gtNom.push(flattenDeep(buffNom));
    //     if (!isEmpty(buffQn)) gtQn.push(flattenDeep(buffQn));
    //     cacGiaTienNom = gtNom;
    //     cacGiaTienQn = gtQn;
    // }

    const breakItemsToColumns = items => {
        const result = [];
        let col = [];
        items.push(null);
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (!item && col.length) {
                result.push(col);
                col = [];
            } else if (item) {
                col.push(item);
            }
        }
        return result;
    };

    cacGiaTienQn = breakItemsToColumns(flattenDeep(cacGiaTienQn));
    cacGiaTienNom = breakItemsToColumns(flattenDeep(cacGiaTienNom));

    if (!giatienOwnEachColumn) {
        paddingEmptyCellsToTail(cacGiaTienQn, maxWords);
        paddingEmptyCellsToTail(cacGiaTienNom, maxWords);
    }

    if (lsLang === 'nom') return { nom: cacGiaTienNom };
    if (lsLang === 'qn') return { qn: cacGiaTienQn };

    return { nom: cacGiaTienNom, qn: cacGiaTienQn };
};

/**
 * Cấu trúc dữ liệu điền vào `<danh sách tín chủ>`
 *
 * @param {array} cacTinChu mảng các tín chủ đọc từ mongodb
 * @param {*} layoutCfg cấu hình lòng sớ mặc định
 * @param {*} llsRules cấu hình liêm luật sớ
 * @param {*} lsName tên lòng sớ
 * @param {*} lsLang ngôn ngữ dùng trong lòng sớ
 */
const buildDanhSachTinChu = (cacTinChu, layoutCfg, llsRules, lsName, lsLang, printingConfig) => {
    const tinchuRules = llsRules[RENDER_CONFIG_TIN_CHU];

    const tinchuOwnEachColumn = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_NGAT_DONG];
    const shortForm = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_RUT_GON];
    const hienCungMenh = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_CUNG_MENH];
    const hienDongBangLam = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_DONG_BANG_LAM];
    // const hienHoTen = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_HO_TEN];
    const hienNamSinh = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_NAM_SINH];
    const hienSao = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_SAO];
    const hienXungHo = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_XUNG_HO];
    const hienSoTuoi = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_SO_TUOI];
    const allInOne = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_ALL_IN_ONE];

    const tinchuSignatures = [];

    const buildTinChu = (dsTinChu, maxWords, offsetThreshold) => {
        let cacTinchuQn = [];
        let cacTinchuNom = [];

        let pos = 0;
        let aggCounter = 0;
        let prevPos = 0;

        const markColumnBreakIfNecessary = (qn, nom, maxWords, nullCounter) => {
            pos = aggCounter + (qn.length - nullCounter);

            const countWords = pos - prevPos;
            const offset = Math.abs(countWords - maxWords);

            if (offset < offsetThreshold || countWords > maxWords) {
                // đánh dấu để ngắt dòng
                qn.push(null);
                nom.push(null);
                prevPos = pos;
                return 1;
            }
            return 0;
        };

        each(dsTinChu, (tinchu) => {
            if (tinchu) {
                const {
                    ageAL, // số hoặc null
                    bangdong, // { qn, nom } có thể undefined
                    cungmenh, // { qn, nom } có thể null
                    // gender, // { qn, nom } có thể null
                    // han, // { qn, nom } có thể null
                    // phapdanh, // [(qn, nom, active, id), ...] mảng các tuple, có thể null
                    properName, // [[{ qn, nom }, ...], ...]
                    sao, // { qn, nom }, có thể null
                    xungho, // { qn, nom } hoặc null
                    canchiYoB, // { qn, nom }, có thể null
                } = tinchu;
                const tinchuQn = [];
                const tinchuNom = [];

                let nullCounter = 0;

                // xưng hô
                if (hienXungHo && xungho) {
                    tinchuQn.push(...words(xungho.qn));
                    tinchuNom.push(...splitNomText(xungho.nom));
                }
                nullCounter += markColumnBreakIfNecessary(tinchuQn, tinchuNom, maxWords, nullCounter);

                // proper name
                const personName = [];
                const properNameFlat = flattenDeep(properName);
                for (let i = 0; i < properNameFlat.length; i++) {
                    const tenrieng = properNameFlat[i];
                    // trường hợp tên chỉ có họ và tên riêng thì tên đệm là null
                    if (tenrieng) {
                        tinchuQn.push(tenrieng.qn);
                        tinchuNom.push(tenrieng.nom);
                        allInOne || personName.push(tenrieng.qn);
                    }
                }
                allInOne || tinchuSignatures.push(personName.join(' '));

                nullCounter += markColumnBreakIfNecessary(tinchuQn, tinchuNom, maxWords, nullCounter);

                // năm sinh
                if (hienNamSinh && canchiYoB) {
                    if (!shortForm) {
                        tinchuQn.push(...words('Bản Mệnh'));
                        tinchuNom.push(...splitNomText('本命'));
                    }
                    tinchuQn.push('Sinh');
                    tinchuNom.push('生');
                    tinchuQn.push(...words(canchiYoB.qn));
                    tinchuNom.push(...splitNomText(canchiYoB.nom));
                    tinchuQn.push('Niên');
                    tinchuNom.push('年');
                    if (!shortForm) {
                        tinchuQn.push(...words('Hành Canh'));
                        tinchuNom.push(...splitNomText('行庚'));
                    }
                    nullCounter += markColumnBreakIfNecessary(tinchuQn, tinchuNom, maxWords, nullCounter);
                }

                // tuổi
                if (hienSoTuoi && ageAL) {
                    const { hanviet: ageQn, nom: ageNom } = Translator.instance.translateDecimal(ageAL);
                    tinchuQn.push(...words(ageAL <= 10 ? `sơ ${ageQn}` : ageQn));
                    tinchuNom.push(...splitNomText(ageAL <= 10 ? `初${ageNom}` : ageNom));
                    tinchuQn.push('Tuế');
                    tinchuNom.push('歲');
                    nullCounter += markColumnBreakIfNecessary(tinchuQn, tinchuNom, maxWords, nullCounter);
                }

                // sao
                if (hienSao && sao) {
                    if (shortForm) {
                        tinchuQn.push(...words('Kim Niên Chính Trực'));
                        tinchuNom.push(...splitNomText('今年正直'));
                    }
                    tinchuQn.push(...words(sao.qn));
                    tinchuNom.push(...splitNomText(sao.nom));
                    tinchuQn.push(...words('Tinh Quân'));
                    tinchuNom.push(...splitNomText('星君'));
                    nullCounter += markColumnBreakIfNecessary(tinchuQn, tinchuNom, maxWords, nullCounter);
                }

                // động bàng lâm
                if (!shortForm && hienDongBangLam && bangdong) {
                    tinchuQn.push(...words(bangdong.qn));
                    tinchuNom.push(...splitNomText(bangdong.nom));
                    tinchuQn.push(...words('Lâm Bát Quái'));
                    tinchuNom.push(...splitNomText('臨八卦'));
                    nullCounter += markColumnBreakIfNecessary(tinchuQn, tinchuNom, maxWords, nullCounter);
                }

                // cung mệnh
                if (!shortForm && hienCungMenh && cungmenh) {
                    tinchuQn.push(...words(cungmenh.qn));
                    tinchuNom.push(...splitNomText(cungmenh.nom));
                    tinchuQn.push(...words('Cung Thần Quân'));
                    tinchuNom.push(...splitNomText('宫神君'));
                    nullCounter += markColumnBreakIfNecessary(tinchuQn, tinchuNom, maxWords, nullCounter);
                }

                aggCounter += (tinchuQn.length - nullCounter);

                cacTinchuQn.push(common.capitalizeText(flatten(tinchuQn)));
                cacTinchuNom.push(common.capitalizeText(flatten(tinchuNom)));

                if (tinchuOwnEachColumn) {
                    cacTinchuQn.push(null);
                    cacTinchuNom.push(null);
                }
            }
        });

        const breakItemsToColumns = items => {
            const result = [];
            let col = [];
            items.push(null);
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                if (!item && col.length) {
                    result.push(col);
                    col = [];
                } else if (item) {
                    col.push(item);
                }
            }
            return result;
        };

        // if (!tinchuOwnEachColumn) {
        //     cacTinchuNom = [flattenDeep(cacTinchuNom)];
        //     cacTinchuQn = [flattenDeep(cacTinchuQn)];
        // }

        // ngắt dòng theo dấu hiệu null cells
        cacTinchuQn = breakItemsToColumns(flattenDeep(cacTinchuQn));
        cacTinchuNom = breakItemsToColumns(flattenDeep(cacTinchuNom));

        if (!tinchuOwnEachColumn) {
            paddingEmptyCellsToTail(cacTinchuQn, maxWords);
            paddingEmptyCellsToTail(cacTinchuNom, maxWords);
        }

        if (lsLang === 'nom') return { nom: cacTinchuNom };
        if (lsLang === 'qn') return { qn: cacTinchuQn };

        return { nom: cacTinchuNom, qn: cacTinchuQn };
    };

    const maxWordsEachCol = cpcByLang(printingConfig, lsLang);
    const maxWords = tinchuOwnEachColumn ? Number.MAX_SAFE_INTEGER : (maxWordsEachCol || 30);
    const TOO_CLOSE_DISTANCE = 4; // Math.round(0.1 * maxWords);

    const results = [];
    // Logger.debug('tín chủ allInOne', allInOne);
    if (allInOne) {
        results.push(buildTinChu(cacTinChu || [], maxWords, TOO_CLOSE_DISTANCE));
    } else {
        (cacTinChu || [null]).forEach(tc => {
            results.push(buildTinChu(tc ? [tc] : [], maxWords, TOO_CLOSE_DISTANCE));
        });
    }
    return [results, tinchuSignatures];
};

const buildDanhSachTinChuQuocNgu = (cacTinChu, layoutCfg, llsRules, lsName, lsLang) => {
    const tinchuRules = llsRules[RENDER_CONFIG_TIN_CHU];

    const tinchuOwnEachColumn = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_NGAT_DONG];
    const shortForm = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_RUT_GON];
    const hienCungMenh = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_CUNG_MENH];
    const hienDongBangLam = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_DONG_BANG_LAM];
    // const hienHoTen = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_HO_TEN];
    const hienNamSinh = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_NAM_SINH];
    const hienSao = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_SAO];
    const hienXungHo = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_XUNG_HO];
    const hienSoTuoi = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_SO_TUOI];
    const allInOne = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_ALL_IN_ONE];

    const tinchuSignatures = [];

    const buildTinChu = (dsTinChu) => {
        let cacTinchu = [];
        each(dsTinChu, tinchu => {
            if (tinchu) {
                const {
                    ageAL, // số hoặc null
                    bangdong, // { qn, nom } có thể undefined
                    cungmenh, // { qn, nom } có thể null
                    // gender, // { qn, nom } có thể null
                    // han, // { qn, nom } có thể null
                    // phapdanh, // [(qn, nom, active, id), ...] mảng các tuple, có thể null
                    properName, // [[{ qn, nom }, ...], ...]
                    sao, // { qn, nom }, có thể null
                    xungho, // { qn, nom } hoặc null
                    canchiYoB, // { qn, nom }, có thể null
                } = tinchu;
                const oneTinChu = [];
                // proper name
                const personName = [];
                const properNameFlat = flattenDeep(properName);
                for (let i = 0; i < properNameFlat.length; i++) {
                    const tenrieng = properNameFlat[i];
                    // trường hợp tên chỉ có họ và tên riêng thì tên đệm là null
                    if (tenrieng) {
                        oneTinChu.push(tenrieng.qn);
                        allInOne || personName.push(tenrieng.qn);
                    }
                }
                allInOne || tinchuSignatures.push(personName.join(' '));
                // năm sinh
                if (hienNamSinh && canchiYoB) {
                    if (!shortForm) {
                        oneTinChu.push(splitNomText('本命'));
                    }
                    oneTinChu.push('生');
                    oneTinChu.push(words(canchiYoB.qn));
                    oneTinChu.push('年');
                    if (!shortForm) {
                        oneTinChu.push(splitNomText('行庚'));
                    }
                }
                // tuổi
                if (hienSoTuoi && ageAL) {
                    const { hanviet: ageQn, nom: ageNom } = Translator.instance.translateDecimal(ageAL);
                    oneTinChu.push(words(ageAL <= 10 ? `sơ ${ageQn}` : ageQn));
                    oneTinChu.push('歲');
                }
                // sao
                if (hienSao && sao) {
                    if (shortForm) {
                        oneTinChu.push(splitNomText('今年正直'));
                    }
                    oneTinChu.push(words(sao.qn));
                    oneTinChu.push(splitNomText('星君'));
                }
                // động bàng lâm
                if (!shortForm && hienDongBangLam && bangdong) {
                    oneTinChu.push(words(bangdong.qn));
                    oneTinChu.push(splitNomText('臨八卦'));
                }
                // cung mệnh
                if (!shortForm && hienCungMenh && cungmenh) {
                    oneTinChu.push(cungmenh.qn);
                    oneTinChu.push(splitNomText('宫神君'));
                }
                cacTinchu.push(common.capitalizeText(flattenDeep(oneTinChu)));
            }
        });
        if (!tinchuOwnEachColumn) {
            cacTinchu = [flattenDeep(cacTinchu)];
        }
        return { nom: cacTinchu, qn: cacTinchu };
    };
    const results = [];
    // Logger.debug('tín chủ allInOne', allInOne);
    if (allInOne) {
        results.push(buildTinChu(cacTinChu || []));
    } else {
        (cacTinChu || []).forEach(tc => {
            results.push(buildTinChu(tc ? [tc] : []));
        });
    }
    const reduceArrayResult = (prev, current) => {
        const { nom, qn } = current;
        return { nom: [prev.nom, nom], qn: [prev.qn, qn] };
    };
    return results.reduce(reduceArrayResult);
};

/**
 * Cấu trúc dữ liệu điền vào `<nơi cúng>` placeholder
 *
 * @param {array} cacTTC
 * @param {string} lsName
 * @param {string} lsLang
 */
const buildNoiCung = (cacTTC, lsName, lsLang) => {
    let noicungQn = [];
    let noicungNom = [];
    // thông tin cúng mới nhất trong số các thông tin cúng của khách hàng
    const latestTTC = cacTTC ? cacTTC[0] : null;
    if (latestTTC) {
        const { noicung } = latestTTC;
        const { nom, qn } = noicung || {};
        noicungNom = common.capitalizeText(splitNomText(nom));
        noicungQn = common.capitalizeText(words(qn));
    }
    if (lsLang === 'nom') return { nom: noicungNom };
    if (lsLang === 'qn') return { qn: noicungQn };
    return { nom: noicungNom, qn: noicungQn };
};

/**
 * Cấu trúc dữ liệu điền vào `<mùa cúng>` placeholder
 *
 * @param {array} cacTTC
 * @param {strng} lsName
 * @param {string} lsLang
 */
const buildMuaCung = (cacTTC, lsName, lsLang) => {
    let muacungQn = [];
    let muacungNom = [];
    // thông tin cúng mới nhất trong số các thông tin cúng của khách hàng
    const latestTTC = cacTTC ? cacTTC[0] : null;
    if (latestTTC) {
        const { ngaycung } = latestTTC; // ngày cúng lấy theo âm lịch
        const { season } = ngaycung; // gồm có year, month, day, mỗi item lại là hanviet, name, nom
        const { qn, nom } = season || {};
        muacungNom = common.capitalizeText(splitNomText(nom));
        muacungQn = common.capitalizeText(words(qn));
    }
    if (lsLang === 'nom') return { nom: muacungNom };
    if (lsLang === 'qn') return { qn: muacungQn };
    return { nom: muacungNom, qn: muacungQn };
};

/**
 * Cấu trúc dữ liệu điền vào `<tháng cúng>` placeholder
 *
 * @param {array} cacTTC
 * @param {string} lsName
 * @param {string} lsLang
 */
const buildThangCung = (cacTTC, lsName, lsLang) => {
    let thangcungQn = [];
    let thangcungNom = [];
    // thông tin cúng mới nhất trong số các thông tin cúng của khách hàng
    const latestTTC = cacTTC ? cacTTC[0] : null;
    if (latestTTC) {
        const { ngaycung } = latestTTC;
        const { month } = ngaycung || {};
        if (month) {
            const { hanviet, nom, name } = month;
            if (parseInt(name, 10) <= 10) {
                thangcungNom = common.capitalizeText(splitNomText(`初${nom}`));
                thangcungQn = common.capitalizeText(words(`sơ ${hanviet.toString()}`));
            } else {
                thangcungNom = common.capitalizeText(splitNomText(nom));
                thangcungQn = common.capitalizeText(words(hanviet.toString()));
            }
        }
    }
    if (lsLang === 'nom') return { nom: thangcungNom };
    if (lsLang === 'qn') return { qn: thangcungQn };
    return { nom: thangcungNom, qn: thangcungQn };
};

/**
 * Cấu trúc dữ liệu điền vào `<ngày cúng>` placeholder
 *
 * @param {array} cacTTC
 * @param {string} lsName
 * @param {string} lsLang
 */
const buildNgayCung = (cacTTC, lsName, lsLang) => {
    let ngaycungQn = [];
    let ngaycungNom = [];
    // thông tin cúng mới nhất trong số các thông tin cúng của khách hàng
    const latestTTC = cacTTC ? cacTTC[0] : null;
    if (latestTTC) {
        const { ngaycung } = latestTTC;
        const { day } = ngaycung || {};
        if (day) {
            const { hanviet, nom, name } = day;
            if (parseInt(name, 10) <= 10) {
                ngaycungNom = common.capitalizeText(splitNomText(`初${nom}`));
                ngaycungQn = common.capitalizeText(words(`sơ ${hanviet.toString()}`));
            } else {
                ngaycungNom = common.capitalizeText(splitNomText(nom));
                ngaycungQn = common.capitalizeText(words(hanviet.toString()));
            }
        }
    }
    if (lsLang === 'nom') return { nom: ngaycungNom };
    if (lsLang === 'qn') return { qn: ngaycungQn };
    return { nom: ngaycungNom, qn: ngaycungQn };
};

/**
 * Cấu trúc dữ liệu điền vào `<tuần cúng>` placeholder
 *
 * @param {array} cacTTC
 * @param {string} lsName
 * @param {string} lsLang
 */
const buildTuanCung = (cacTTC, lsName, lsLang) => {
    let tuancungQn = [];
    let tuancungNom = [];
    // thông tin cúng mới nhất trong số các thông tin cúng của khách hàng
    const latestTTC = cacTTC ? cacTTC[0] : null;
    if (latestTTC) {
        const { tuancung } = latestTTC;
        const { nom, qn } = tuancung || {};
        tuancungNom = common.capitalizeText(splitNomText(nom));
        tuancungQn = common.capitalizeText(words(qn));
    }
    if (lsLang === 'nom') return { nom: tuancungNom };
    if (lsLang === 'qn') return { qn: tuancungQn };
    return { nom: tuancungNom, qn: tuancungQn };
};

/**
 * Cấu trúc dữ liệu điền vào `<giờ cúng>` placeholder
 *
 * @param {array} cacTTC
 * @param {string} lsName
 * @param {string} lsLang
 */
const buildGioCung = (cacTTC, lsName, lsLang) => {
    let giocungQn = [];
    let giocungNom = [];
    // thông tin cúng mới nhất trong số các thông tin cúng của khách hàng
    const latestTTC = cacTTC ? cacTTC[0] : null;
    if (latestTTC) {
        const { giocung } = latestTTC;
        const { nom, qn } = giocung || {};
        giocungNom = common.capitalizeText(splitNomText(nom));
        giocungQn = common.capitalizeText(words(qn));
    }
    if (lsLang === 'nom') return { nom: giocungNom };
    if (lsLang === 'qn') return { qn: giocungQn };
    return { nom: giocungNom, qn: giocungQn };
};

/**
 * Cấu trúc dữ liệu ngạch sớ điền vào placeholder
 * Hàm này dùng cho ngạch sớ chính
 *
 * @param {array} cacTTC
 * @param {string} nsType loại ngạch sớ cần chọn từ danh sách ngạch sớ trong `cacTTC`
 * @param {string} lsName
 * @param {string} lsLang
 */
// const buildNgachSo = (cacTTC, nsType, lsName, lsLang) => {
//     let nsQn = [];
//     let nsNom = [];
//     // thông tin cúng mới nhất trong số các thông tin cúng của khách hàng
//     const latestTTC = cacTTC ? cacTTC[0] : null;
//     if (latestTTC) {
//         const cacngachso = latestTTC.cacngachso || [];
//         // phần tử thứ 1 luôn là ngạch sớ chính, phần tử thứ 2 luôn là ngạch sớ phụ
//         let ns;
//         if (nsType === Tags.CELL_PLACEHOLDER_NGACH_SO_TU_DONG) {
//             ns = cacngachso[0]; // eslint-disable-line
//         } else if (nsType === Tags.CELL_PLACEHOLDER_NGACH_SO_RIENG) {
//             ns = cacngachso[1]; // eslint-disable-line
//         }
//         const { nom, qn } = ns || {};
//         nsNom = splitNomText(nom);
//         nsQn = common.capitalizeText(words(qn));
//     }
//     // TODO: tạm thời fix ngạch sớ để hiển thị đúng
//     const fixedNsQn = [];
//     const fixedNsNom = [];
//     let buffNsQn = [];
//     let buffNsNom = [];
//     zip(nsQn, nsNom).forEach(([qn, nom], idx) => {
//         buffNsQn.push(qn);
//         buffNsNom.push(nom);
//         if ((idx + 1) % 29 === 0) {
//             fixedNsQn.push(buffNsQn);
//             fixedNsNom.push(buffNsNom);
//             buffNsNom = [];
//             buffNsQn = [];
//         }
//     });
//     if (!isEmpty(buffNsQn)) fixedNsQn.push(buffNsQn);
//     if (!isEmpty(buffNsNom)) fixedNsNom.push(buffNsNom);

//     if (lsLang === 'nom') return { nom: fixedNsNom };
//     if (lsLang === 'qn') return { qn: fixedNsQn };
//     return { nom: fixedNsNom, qn: fixedNsQn };
// };


const splitNsNom = nsNom => {
    const words = [];
    let buff = [];
    const bow = trim(nsNom, '-').replace(/-+/g, '-');
    for (let i = 0; i < bow.length; i++) {
        const word = bow[i];
        const wordNext = bow[i + 1];
        if (word !== '-' && (wordNext !== '-' || !wordNext)) {
            if (buff.length) {
                buff.push(word);
                words.push(buff.join(''));
                buff = [];
            } else {
                words.push(word);
            }
        } else {
            buff.push(word);
        }
    }
    return words;
};


// bundle gốc (Se // main.prod.js @1467796) thay `<mùa cúng>` / `<tuần cúng>` trong ngạch sớ
// trước khi chia dòng: nom thì nối liền, qn thì nối bằng dấu cách có đệm hai đầu.
const applyNgachSoMacros = (text, isNom, cacTTC, lsName, lsLang) => {
    if (!text || !cacTTC || (!text.includes('<mùa cúng>') && !text.includes('<tuần cúng>'))) return text;
    let out = text;
    if (out.includes('<mùa cúng>')) {
        const mua = buildMuaCung(cacTTC, lsName, lsLang) || {};
        const rep = isNom ? (mua.nom || []).join('') : ` ${(mua.qn || []).join(' ')} `;
        out = out.replace(/<mùa cúng>/g, rep);
    }
    if (out.includes('<tuần cúng>')) {
        const tuan = buildTuanCung(cacTTC, lsName, lsLang) || {};
        const rep = isNom ? (tuan.nom || []).join('') : ` ${(tuan.qn || []).join(' ')} `;
        out = out.replace(/<tuần cúng>/g, rep);
    }
    return out;
};

const buildNgachSo = (ngachSo, lsName, lsLang, printingConfig, cacTTC) => {
    let nsQn = [];
    let nsNom = [];
    if (ngachSo) {
        const nom = applyNgachSoMacros(ngachSo.nom, true, cacTTC, lsName, lsLang);
        const qn = applyNgachSoMacros(ngachSo.qn, false, cacTTC, lsName, lsLang);
        nsNom = splitNsNom(nom); // '-建筑--建筑筑-筑---筑' => [建 , 筑-建 , 筑 , 筑-筑-筑]
        nsQn = (qn || '').split(/\s+/g);
    }

    const fixedNsQn = [];
    const fixedNsNom = [];
    let buffNsQn = [];
    let buffNsNom = [];

    const hasPT = ((nsQn[0] || '').toLowerCase() === 'phật' && (nsQn[1] || '').toLowerCase() === 'thánh') || nsQn[0] === 'phật-thánh';
    const maxWordsEachCol = cpcByLang(printingConfig, lsLang);
    let maxWords = maxWordsEachCol || 30;

    zip(nsQn, nsNom).forEach(([qn, nom], idx) => {
        // bundle gốc cũng guard `(e||"").split(...)` vì zip hai mảng khác độ dài trả undefined
        const qnTerms = (qn || '').split(/-+/g);
        const nomTerms = (nom || '').split(/-+/g);
        buffNsQn.push(...qnTerms);
        buffNsNom.push(...nomTerms);
        if (buffNsQn.length >= maxWords) {
            fixedNsQn.push(common.capitalizeText(buffNsQn));
            fixedNsNom.push(common.capitalizeText(buffNsNom));
            buffNsNom = [];
            buffNsQn = [];
            maxWords = (maxWordsEachCol || 30) - (hasPT ? 2 : 0);
        }
    });

    if (!isEmpty(buffNsQn)) fixedNsQn.push(common.capitalizeText(buffNsQn));
    if (!isEmpty(buffNsNom)) fixedNsNom.push(common.capitalizeText(buffNsNom));

    if (hasPT) {
        for (let i = 1; i < fixedNsQn.length; i++) {
            fixedNsQn[i].splice(0, 0, ' ', ' ');
            fixedNsNom[i].splice(0, 0, ' ', ' ');
        }
    }

    paddingEmptyCellsToTail(fixedNsQn, maxWords);
    paddingEmptyCellsToTail(fixedNsNom, maxWords);

    if (lsLang === 'nom') return { nom: fixedNsNom };
    if (lsLang === 'qn') return { qn: fixedNsQn };

    return { nom: fixedNsNom, qn: fixedNsQn };
};

const buildNgachSoChinh = (cacTTC, lsName, lsLang, printingConfig) => {
    // thông tin cúng mới nhất trong số các thông tin cúng của khách hàng
    const latestTTC = cacTTC ? cacTTC[0] : {};
    return buildNgachSo(latestTTC.nsChinh, lsName, lsLang, printingConfig);
};

/**
 * Ngạch sớ cố định (`<ngạch sớ cố định>`) — port từ bundle gốc `main.prod.js` @1497001:
 * `Ne(e,t,r,n,o,i) => { const s = t&&t[0]||{}; const a = e===undefined ? undefined : (e.isShow ? e : undefined); return Se(a,r,n,o,s,i); }`
 * Trong đó `e` = `longso.ngachCoDinh` ({qn, nom, isShow}), `t` = cacTTC (dùng cho `<mùa cúng>`/`<tuần cúng>`).
 * Bản gốc trả mảng rỗng cho mọi lang khi `isShow` falsy hoặc thiếu dữ liệu.
 */
const buildNgachSoCoDinh = (ngachCoDinh, cacTTC, lsName, lsLang, printingConfig) => {
    const ns = ngachCoDinh === undefined || ngachCoDinh === null
        ? undefined
        : (ngachCoDinh.isShow ? ngachCoDinh : undefined);
    return buildNgachSo(ns, lsName, lsLang, printingConfig, cacTTC);
};

const buildNgachSoRieng = (cacTC, lsName, lsLang, printingConfig) => {
    const [latestTC = {}] = cacTC;
    return buildNgachSo(latestTC.nsRieng, lsName, lsLang, printingConfig);
};

const buildNamCungTruoc = (cacTTC, lsName, lsLang) => {
    let namcungQn = [];
    let namcungNom = [];
    // thông tin cúng mới nhất trong số các thông tin cúng của khách hàng
    const latestTTC = cacTTC ? cacTTC[0] : null;
    if (latestTTC) {
        const { ngaycung } = latestTTC;
        const { year } = ngaycung || {};
        if (year) {
            const { name } = year; // eslint-disable-line
            // { hanviet: [ 'đinh', 'dậu' ], nom: [ '丁', '酉' ] }
            const { hanviet, nom } = Translator.instance.translateNam(name - 1);
            namcungNom = common.capitalizeText(nom);
            namcungQn = common.capitalizeText(hanviet);
        }
    }
    if (lsLang === 'nom') return { nom: namcungNom }; // [ '戊', '戌' ]
    if (lsLang === 'qn') return { qn: namcungQn }; // [ 'Mậu', 'Tuất' ]
    return { nom: namcungNom, qn: namcungQn };
};

const buildNamCung = (cacTTC, lsName, lsLang) => {
    let namcungQn = [];
    let namcungNom = [];
    // thông tin cúng mới nhất trong số các thông tin cúng của khách hàng
    const latestTTC = cacTTC ? cacTTC[0] : null;
    if (latestTTC) {
        const { ngaycung } = latestTTC;
        const { year } = ngaycung || {};
        if (year) {
            const { hanviet, nom, name } = year; // eslint-disable-line
            namcungNom = common.capitalizeText(splitNomText(nom));
            namcungQn = common.capitalizeText(words(hanviet));
        }
    }
    if (lsLang === 'nom') return { nom: namcungNom }; // [ '戊', '戌' ]
    if (lsLang === 'qn') return { qn: namcungQn }; // [ 'Mậu', 'Tuất' ]
    return { nom: namcungNom, qn: namcungQn };
};

/**
 * Cấu trúc điền vào `<can năm cúng>` placeholder hoặc `<can năm trước>` placeholder
 *
 * @param {array} cacTTC
 * @param {string} lsName
 * @param {string} lsLang
 */
const buildCanNamCung = (cacTTC, lsName, lsLang, isCurrentYear = true) => {
    const namcung = isCurrentYear ? buildNamCung(cacTTC, lsName, lsLang) : buildNamCungTruoc(cacTTC, lsName, lsLang);
    if (lsLang === 'nom') {
        const { nom } = namcung;
        const can = nom[0];
        return { nom: can ? [can] : [] };
    }
    if (lsLang === 'qn') {
        const { qn } = namcung;
        const can = qn[0];
        return { qn: can ? [can] : [] };
    }
    const { nom, qn } = namcung;
    return {
        nom: nom[0] ? [nom[0]] : [],
        qn: qn[0] ? [qn[0]] : [],
    };
};

/**
 * Cấu trúc điền vào `<chi năm cúng>` placeholder hoặc `<chi năm trước>` placeholder
 *
 * @param {array} cacTTC
 * @param {string} lsName
 * @param {string} lsLang
 */
const buildChiNamCung = (cacTTC, lsName, lsLang, isCurrentYear = true) => {
    const namcung = isCurrentYear ? buildNamCung(cacTTC, lsName, lsLang) : buildNamCungTruoc(cacTTC, lsName, lsLang);
    if (lsLang === 'nom') {
        const { nom } = namcung;
        return { nom: nom[1] ? [nom[1]] : [] };
    }
    if (lsLang === 'qn') {
        const { qn } = namcung;
        return { qn: qn[1] ? [qn[1]] : [] };
    }
    const { nom, qn } = namcung;
    return {
        nom: nom[1] ? [nom[1]] : [],
        qn: qn[1] ? [qn[1]] : [],
    };
};

/**
 * Cấu trúc điền vào `<tên sớ>` placeholder
 *
 * @param {string} lsName
 * @param {*} llsRules
 * @param {string} lsLang
 */
const buildTenSo = (lsName, llsRules, lsLang) => {
    const longsoRules = llsRules[RENDER_CONFIG_LONG_SO];
    const hienthiTenSo = longsoRules[RENDER_CONFIG_LONG_SO_PROPERTY_TEN_SO];
    if (!hienthiTenSo) {
        return { nom: [], qn: [] };
    }
    const longsoName = common.capitalizeText(lsName) || 'Sớ Không Tên';
    if (lsLang === 'nom') return { nom: [longsoName] };
    if (lsLang === 'qn') return { qn: [longsoName] };
    return { nom: [longsoName], qn: [longsoName] };
};

/**
 * Cấu trúc điền vào `<tên chủ hộ>` placeholder
 *
 * @param {*} headOfHouse
 * @param {*} llsRules
 * @param {string} lsLang
 */
const buildTenChuHo = (headOfHouse, llsRules, lsLang) => {
    const longsoRules = llsRules[RENDER_CONFIG_LONG_SO];
    const hienthiTenChuHo = longsoRules[RENDER_CONFIG_LONG_SO_PROPERTY_CHU_HO];
    if (!hienthiTenChuHo) {
        return { nom: [], qn: [] };
    }
    const hohFullname = common.capitalizeText(headOfHouse.properName.fullname) || 'Chủ hộ Vô Danh';
    if (lsLang === 'nom') return { nom: [hohFullname] };
    if (lsLang === 'qn') return { qn: [hohFullname] };
    return { nom: [hohFullname], qn: [hohFullname] };
};

const buildHanhBinhHanhKhienPhanQuanCanChi = async (cacTTC, isCurrentYear) => {
    const latestTTC = cacTTC ? cacTTC[0] : null;
    const canchi = {};
    if (latestTTC) {
        const { ngaycung } = latestTTC;
        const { year } = ngaycung || {};
        if (year) {
            const { hanviet, nom, name } = year; // eslint-disable-line
            // { hanviet: 'mậu tuất', nom: '戊戌' }
            if (!isCurrentYear) {
                const { hanviet, nom } = Translator.instance.translateNam(name - 1);
                // { hanviet: [ 'đinh', 'dậu' ], nom: [ '丁', '酉' ] }
                canchi.qn = hanviet;
                canchi.nom = nom;
            } else {
                canchi.qn = words(hanviet);
                canchi.nom = splitNomText(nom);
            }
        }
    }
    if (!isEmpty(canchi)) {
        const {
            hanhbinh, hanhkhien, taophanquan
        } = await Translator.instance.lookupHanhBinhHanhKhienTaoPhanQuan(canchi.qn[1]);
        return {
            hanhbinh: hanhbinh || {}, // object có 2 thuộc tính qn và nom
            hanhkhien: hanhkhien || {},
            taophanquan: taophanquan || {},
            canchi, // object có 2 thuộc tính qn và nom, mỗi qn/nom là một mảng 2 phần tử can và chi
        };
    }
    return {
        hanhbinh: {},
        hanhkhien: {},
        taophanquan: {},
        canchi,
    };
};

/**
 * Cấu trúc dữ liệu điền vào `<hành binh năm nay>`
 *
 * @param {array} cacTTC
 * @param {string} lsName
 * @param {string} lsLang
 */
const buildHanhBinhNamNay = async (cacTTC, lsName, lsLang) => {
    const { hanhbinh } = await buildHanhBinhHanhKhienPhanQuanCanChi(cacTTC, true);
    const { qn, nom } = hanhbinh;
    const hanhbinhQn = common.capitalizeText(words(qn));
    const hanhbinhNom = common.capitalizeText(splitNomText(nom));
    if (lsLang === 'nom') return { nom: hanhbinhNom };
    if (lsLang === 'qn') return { qn: hanhbinhQn };
    return { nom: hanhbinhNom, qn: hanhbinhQn };
};

/**
 * Cấu trúc dữ liệu điền vào `<hành binh năm trước>`
 * @param {array} cacTTC
 * @param {string} lsName
 * @param {string} lsLang
 */
const buildHanhBinhNamTruoc = async (cacTTC, lsName, lsLang) => {
    const { hanhbinh } = await buildHanhBinhHanhKhienPhanQuanCanChi(cacTTC, false);
    const { qn, nom } = hanhbinh;
    const hanhbinhQn = common.capitalizeText(words(qn));
    const hanhbinhNom = common.capitalizeText(splitNomText(nom));
    if (lsLang === 'nom') return { nom: hanhbinhNom };
    if (lsLang === 'qn') return { qn: hanhbinhQn };
    return { nom: hanhbinhNom, qn: hanhbinhQn };
};

/**
 * Cấu trúc dữ liệu điền vào `<hành khiển năm nay>`
 *
 * @param {array} cacTTC
 * @param {string} lsName
 * @param {string} lsLang
 */
const buildHanhKhienNamNay = async (cacTTC, lsName, lsLang) => {
    const { hanhkhien } = await buildHanhBinhHanhKhienPhanQuanCanChi(cacTTC, true);
    const { qn, nom } = hanhkhien;
    const hanhkhienQn = common.capitalizeText(words(qn));
    const hanhkhienNom = common.capitalizeText(splitNomText(nom));
    if (lsLang === 'nom') return { nom: hanhkhienNom };
    if (lsLang === 'qn') return { qn: hanhkhienQn };
    return { nom: hanhkhienNom, qn: hanhkhienQn };
};

/**
 * Cấu trúc dữ liệu điền vào `<hành khiển năm trước>`
 *
 * @param {array} cacTTC
 * @param {string} lsName
 * @param {string} lsLang
 */
const buildHanhKhienNamTruoc = async (cacTTC, lsName, lsLang) => {
    const { hanhkhien } = await buildHanhBinhHanhKhienPhanQuanCanChi(cacTTC, false);
    const { qn, nom } = hanhkhien;
    const hanhkhienQn = common.capitalizeText(words(qn));
    const hanhkhienNom = common.capitalizeText(splitNomText(nom));
    if (lsLang === 'nom') return { nom: hanhkhienNom };
    if (lsLang === 'qn') return { qn: hanhkhienQn };
    return { nom: hanhkhienNom, qn: hanhkhienQn };
};

/**
 * Cấu trúc dữ liệu điền vào `<phán quan năm nay>`
 *
 * @param {array} cacTTC
 * @param {string} lsName
 * @param {string} lsLang
 */
const buildPhanQuanNamNay = async (cacTTC, lsName, lsLang) => {
    const { taophanquan } = await buildHanhBinhHanhKhienPhanQuanCanChi(cacTTC, true);
    const { qn, nom } = taophanquan;
    const phanquanNom = common.capitalizeText(splitNomText(nom));
    const phanquanQn = common.capitalizeText(words(qn));
    if (lsLang === 'nom') return { nom: phanquanNom };
    if (lsLang === 'qn') return { qn: phanquanQn };
    return { nom: phanquanNom, qn: phanquanQn };
};

/**
 * Cấu trúc dữ liệu điền vào `<phán quan năm trước>`
 *
 * @param {array} cacTTC
 * @param {string} lsName
 * @param {string} lsLang
 */
const buildPhanQuanNamTruoc = async (cacTTC, lsName, lsLang) => {
    const { taophanquan } = await buildHanhBinhHanhKhienPhanQuanCanChi(cacTTC, false);
    const { qn, nom } = taophanquan;
    const phanquanNom = common.capitalizeText(splitNomText(nom));
    const phanquanQn = common.capitalizeText(words(qn));
    if (lsLang === 'nom') return { nom: phanquanNom };
    if (lsLang === 'qn') return { qn: phanquanQn };
    return { nom: phanquanNom, qn: phanquanQn };
};

/**
 * Cấu trúc dữ liệu điền vào `<can chi năm nay>`
 *
 * @param {array} cacTTC
 * @param {string} lsName
 * @param {string} lsLang
 */
const buildCanChiNamNay = async (cacTTC, lsName, lsLang) => {
    const { canchi } = await buildHanhBinhHanhKhienPhanQuanCanChi(cacTTC, true);
    const { qn, nom } = canchi;
    const ccQn = common.capitalizeText(qn);
    const ccNom = common.capitalizeText(nom);
    if (lsLang === 'nom') return { nom: ccNom };
    if (lsLang === 'qn') return { qn: ccQn };
    return { nom: ccNom, qn: ccQn };
};

/**
 * Cấu trúc dữ liệu điền vào `<can chi năm trước>`
 *
 * @param {array} cacTTC
 * @param {string} lsName
 * @param {string} lsLang
 */
const buildCanChiNamTruoc = async (cacTTC, lsName, lsLang) => {
    const { canchi } = await buildHanhBinhHanhKhienPhanQuanCanChi(cacTTC, false);
    const { qn, nom } = canchi;
    const ccQn = common.capitalizeText(qn);
    const ccNom = common.capitalizeText(nom);
    if (lsLang === 'nom') return { nom: ccNom };
    if (lsLang === 'qn') return { qn: ccQn };
    return { nom: ccNom, qn: ccQn };
};

/**
 * Cấu trúc dữ liệu điền vào <PlaceHolder>
 */

const getPlaceHolderData = (dataObject, lsLang) => {
    const { nom = '', qn = '' } = dataObject || {};
    const ret = { nom: [...nom], qn: common.capitalizeText(splitQnText(qn)) };
    if (lsLang === 'nom') return { nom: ret.nom };
    if (lsLang === 'qn') return { qn: ret.qn };
    return ret;
};

const buildGioitinhChinhTien = (cacChinhtien, longsoName, longsoLang) => {
    try {
        // lấy giới tính của chính tiến đầu tiên, vì các sớ này cũng chỉ dành cho một chính tiến
        const [{ gender } = {}] = cacChinhtien;
        return getPlaceHolderData(gender, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildLoiCau = async (loiCau = [], lsName, lsLang) => {
    try {
        let nom = '';
        let qn = '';
        compact(loiCau).forEach(lct => {
            const [lcQn, lcNom] = lct;
            nom = `${nom}${lcNom}`;
            qn = `${qn} ${lcQn}`;
        });
        return getPlaceHolderData({ nom, qn }, lsLang);
    } catch (error) {
        return getPlaceHolderData(null, lsLang);
    }
};

const buildLoaiThayCung = async (lsName, lsLang) => {
    try {
        const { loaiThayCung } = await Loaders.thayCung();
        return getPlaceHolderData(loaiThayCung, lsLang);
    } catch (error) {
        return getPlaceHolderData(null, lsLang);
    }
};

const buildTenThayCung = async (lsName, lsLang) => {
    try {
        const { tenThayCung } = await Loaders.thayCung();
        return getPlaceHolderData(convertTen(tenThayCung), lsLang);
    } catch (error) {
        return getPlaceHolderData(null, lsLang);
    }
};

const buildHoCung = (hoCung, longsoName, longsoLang) => {
    try {
        const nom = hoCung.map(hc => hc.nom).join('');
        const qn = hoCung.map(hc => hc.qn).join(' ');
        return getPlaceHolderData({ nom, qn }, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildHuongTho = (cacCT, longsoName, longsoLang) => {
    try {
        const [{ huongtho } = {}] = cacCT;
        const { age } = huongtho;
        const { hanviet, nom } = Translator.instance.translateDecimal(age);
        let ageQn = hanviet;
        let ageNom = nom;
        if (age <= 10) {
            ageQn = `sơ ${hanviet}`;
            ageNom = `初${nom}`;
        }
        return getPlaceHolderData({ nom: ageNom, qn: ageQn }, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const getPersonByRole = (cacTC, type) => filter(cacTC, tinchu => tinchu.familyRole === type)[0];
const getTenTinChu = (tinChu) => {
    try {
        const { properName } = tinChu;
        return convertTen(properName);
    } catch (error) {
        return null;
    }
};

const buildHoTenCha = (cacTC, longsoName, longsoLang) => getPlaceHolderData(getTenTinChu(getPersonByRole(cacTC, 'cha')), longsoLang);
const buildHoTenMe = (cacTC, longsoName, longsoLang) => getPlaceHolderData(getTenTinChu(getPersonByRole(cacTC, 'mẹ')), longsoLang);
const buildHoTenCon = (cacTC, longsoName, longsoLang) => getPlaceHolderData(getTenTinChu(getPersonByRole(cacTC, 'con')), longsoLang);

const buildHoTenChaMe = (cacTC, longsoName, longsoLang) => {
    const [cha, me] = [getTenTinChu(getPersonByRole(cacTC, 'cha')) || {}, getTenTinChu(getPersonByRole(cacTC, 'mẹ')) || {}];
    const chaMe = { nom: `${cha.nom || ''}${me.nom || ''}`, qn: `${cha.qn || ''} ${me.qn || ''}` };
    return getPlaceHolderData(chaMe, longsoLang);
};

const buildXungHoHuongTho = (cacCT, longsoName, longsoLang) => {
    try {
        const [{ xungHoTho } = {}] = cacCT;
        return getPlaceHolderData(xungHoTho, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildNguoiDungCung = (cacCT, longsoName, longsoLang) => {
    try {
        const [{ nguoidungcung } = {}] = cacCT;
        return getPlaceHolderData(nguoidungcung, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildNamSinhCon = (cacTC, longsoName, longsoLang) => {
    try {
        const { canchiYoB } = getPersonByRole(cacTC, 'con');
        return getPlaceHolderData(canchiYoB, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildThangSinhCon = (cacTC, longsoName, longsoLang) => {
    try {
        const { mob, ageAL } = getPersonByRole(cacTC, 'con');
        const { hanviet, nom } = mob;
        let mobQn = hanviet;
        let mobNom = nom;
        if (ageAL <= 10) {
            mobQn = `sơ ${hanviet}`;
            mobNom = `初${nom}`;
        }
        return getPlaceHolderData({ nom: mobNom, qn: mobQn }, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildNgaySinhCon = (cacTC, longsoName, longsoLang) => {
    try {
        const { dob, ageAL } = getPersonByRole(cacTC, 'con');
        const { hanviet, nom } = dob;
        let dobQn = hanviet;
        let dobNom = nom;
        if (ageAL <= 10) {
            dobQn = `sơ ${hanviet}`;
            dobNom = `初${nom}`;
        }
        return getPlaceHolderData({ nom: dobNom, qn: dobQn }, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildTuoiAmCon = async (cacTC, longsoName, longsoLang) => {
    try {
        const { ageAL } = getPersonByRole(cacTC, 'con');
        const { hanviet, nom } = await Translator.instance.translateDecimal(ageAL);
        let ageQn = hanviet;
        let ageNom = nom;
        if (ageAL <= 10) {
            ageQn = `sơ ${hanviet}`;
            ageNom = `初${nom}`;
        }
        return getPlaceHolderData({ nom: ageNom, qn: ageQn }, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildGioiTinhCon = (cacTC, longsoName, longsoLang) => {
    try {
        const { gender } = getPersonByRole(cacTC, 'con');
        return getPlaceHolderData(gender, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildTuoiChuocCon = (cacTC, longsoName, longsoLang) => {
    try {
        const { tuoichuoc } = getPersonByRole(cacTC, 'con');
        const { nom, hanviet, name } = tuoichuoc;
        let tuoichuocQn = hanviet;
        let tuoichuocNom = nom;
        if (Number.parseInt(name, 10) <= 10) {
            tuoichuocQn = `sơ ${hanviet}`;
            tuoichuocNom = `初${nom}`;
        }
        return getPlaceHolderData({ nom: tuoichuocNom, qn: tuoichuocQn }, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildPhapDanhCon = (cacTC, longsoName, longsoLang) => {
    try {
        const { phapdanh } = getPersonByRole(cacTC, 'con');
        // Logger.info(getPersonByRole(cacTC, 'con'));
        const getPhapDanhReducer = (prev, curr) => {
            const [pdQn = '', pdNom = ''] = curr;
            const { nom = '', qn = '' } = prev;
            return { nom: `${nom}${pdNom}`, qn: `${qn} ${pdQn}` };
        };
        const phapDanhData = phapdanh.reduce(getPhapDanhReducer, { nom: '', qn: '' });
        return getPlaceHolderData(phapDanhData, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

/**
 * Tào quan lấy theo tín chủ đầu tiên
 */
const buildTaoQuan = async (cacTC) => {
    const [latestTC] = cacTC;
    const { canchiYoB } = latestTC || {};
    const {
        bdcmtq, banmenh, chau, quoc, ntnam, ntnu, qcbm, kho, kinh, tien, tttc, qtc,
    } = await Translator.instance.lookupTaoQuan(canchiYoB.qn);
    // nếu thành phần nào không tìm thấy trả về undefined
    return {
        bdcmtq, banmenh, chau, quoc, ntnam, ntnu, qcbm, kho, kinh, tien, tttc, qtc,
    };
};

const buildTaoQuanTien = async (cacTC, longsoName, longsoLang) => {
    try {
        const { tien } = await buildTaoQuan(cacTC);
        return getPlaceHolderData(tien, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildTaoQuanChau = async (cacTC, longsoName, longsoLang) => {
    try {
        const { chau } = await buildTaoQuan(cacTC);
        return getPlaceHolderData(chau, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildTaoQuanKinh = async (cacTC, longsoName, longsoLang) => {
    try {
        const { kinh } = await buildTaoQuan(cacTC);
        return getPlaceHolderData(kinh, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildTaoQuanCaiBanMenh = async (cacTC, longsoName, longsoLang) => {
    try {
        const { qcbm } = await buildTaoQuan(cacTC);
        return getPlaceHolderData(qcbm, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildTaoQuanThienTinhChua = async (cacTC, longsoName, longsoLang) => {
    try {
        const { tttc } = await buildTaoQuan(cacTC);
        return getPlaceHolderData(tttc, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildTaoQuanQuoc = async (cacTC, longsoName, longsoLang) => {
    try {
        const { quoc } = await buildTaoQuan(cacTC);
        return getPlaceHolderData(quoc, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildTaoQuanKho = async (cacTC, longsoName, longsoLang) => {
    try {
        const { kho } = await buildTaoQuan(cacTC);
        return getPlaceHolderData(kho, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildTaoQuanQuanCoiKho = async (cacTC, longsoName, longsoLang) => {
    try {
        const { qtc } = await buildTaoQuan(cacTC);
        return getPlaceHolderData(qtc, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildTaoQuanNguyenThan = async (cacTC, longsoName, longsoLang) => {
    try {
        const [latestTC] = cacTC;
        const { gender = {} } = latestTC;
        if (gender.qn === 'nam' || gender.qn === 'tăng') {
            const { ntnam } = await buildTaoQuan(cacTC);
            return getPlaceHolderData(ntnam, longsoLang);
        } else if (gender.qn === 'ni' || gender.qn === 'nữ') {
            const { ntnu } = await buildTaoQuan(cacTC);
            return getPlaceHolderData(ntnu, longsoLang);
        }
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

/**
 * Build nam tao bac dau
 */
const buildNamTaoChuMenhTinhQuan = async (cacTC, longsoName, longsoLang) => {
    try {
        const [{ canchiYoB }] = cacTC;
        const {
            namtao
        } = await Translator.instance.lookupNamTaoBacDau(words(canchiYoB.qn)[1], longsoLang);
        return getPlaceHolderData(namtao, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

const buildBacDauChuMenhTinhQuan = async (cacTC, longsoName, longsoLang) => {
    try {
        const [{ canchiYoB }] = cacTC;
        const {
            bacdau
        } = await Translator.instance.lookupNamTaoBacDau(words(canchiYoB.qn)[1], longsoLang);
        return getPlaceHolderData(bacdau, longsoLang);
    } catch (error) {
        return getPlaceHolderData(null, longsoLang);
    }
};

/**
 * Phật tru lấy theo tín chủ đầu tiên
 * @param {array} cacTC
 * @param {string} longsoName
 * @param {string} longsoLang nôm, qn
 */
const buildPhatTru = async (cacTC, longsoName, longsoLang) => {
    const [{ tcBirthday, properName }] = cacTC;
    if (tcBirthday) {
        try {
            // const dob = new Date(tcBirthday);
            const dob = tcBirthday;
            const thangSinh = dob.getMonth() + 1;
            const phatTru = await Translator.instance.lookupPhatTru(thangSinh);
            return getPlaceHolderData(phatTru, longsoLang);
        } catch (error) {
            const tinchuName = compact(flatten(properName)).map(item => item.qn).join(' ');
            Logger.error(`Không sinh được thông tin phật trú cho tín chủ ${tinchuName}`, error);
        }
    }
    return getPlaceHolderData(null, longsoLang);
};

/**
 * Sứ giả công tào lấy theo tín chủ đầu tiên
 */
const buildSuGiaCongTao = async (cacTC, longsoName, longsoLang) => {
    const [{ canchiYoB, properName }] = cacTC;
    if (canchiYoB) {
        try {
            const chi = words(canchiYoB.qn)[1];
            const suGia = await Translator.instance.lookupSuGiaCongTao(chi);
            return getPlaceHolderData(suGia, longsoLang);
        } catch (error) {
            const tinchuName = compact(flatten(properName)).map(item => item.qn).join(' ');
            Logger.error(`Không sinh được thông tin sứ giả công tào cho tín chủ ${tinchuName}`, error);
        }
    }
    return getPlaceHolderData(null, longsoLang);
};

/**
 * Kim đồng ngọc nữ lấy theo tín chủ đầu tiên
 * @param {array} cacTC
 * @param {string} longsoName
 * @param {string} longsoLang nôm, qn
 */
const buildKimDongNgocNu = async (cacTC, longsoName, longsoLang) => {
    const [{ canchiYoB, properName }] = cacTC;
    if (canchiYoB) {
        try {
            const kimNgoc = await Translator.instance.lookupKimDongNgocNu(canchiYoB.qn);
            return getPlaceHolderData(kimNgoc, longsoLang);
        } catch (error) {
            const tinchuName = compact(flatten(properName)).map(item => item.qn).join(' ');
            Logger.error(`Không sinh được thông tin kim đồng ngọc nữ cho tín chủ ${tinchuName}`, error);
        }
    }
    return getPlaceHolderData(null, longsoLang);
};
/**
 * Thiện nam tín nữ lấy theo tín chủ đầu tiên
 * @param {array} cacTC
 * @param {string} longsoName
 * @param {string} longsoLang nôm, qn
 */
const buildThienNamTinNu = (cacTC, longsoName, longsoLang) => {
    const [{ gender = {} }] = cacTC;
    if (!gender) return getPlaceHolderData(null, longsoLang);
    if (gender.qn === 'nam' || gender.qn === 'tăng') {
        return getPlaceHolderData({ qn: 'thiện nam', nom: '善男' }, longsoLang);
    } else if (gender.qn === 'ni' || gender.qn === 'nữ') {
        return getPlaceHolderData({ qn: 'tín nữ', nom: '信女' }, longsoLang);
    }
};
/**
 * Nam thượng thanh lấy theo tín chủ đầu tiên
 * @param {array} cacTC
 * @param {string} longsoName
 * @param {string} longsoLang nôm, qn
 */
const buildNamThuongThanh = async (cacTC, longsoName, longsoLang) => {
    const [{ canchiYoB = {}, properName }] = cacTC;
    if (canchiYoB) {
        try {
            const namThuongThanh = await Translator.instance.lookupNamThuongThanh(words(canchiYoB.qn)[1]);
            return getPlaceHolderData(namThuongThanh, longsoLang);
        } catch (error) {
            const tinchuName = compact(flatten(properName)).map(item => item.qn).join(' ');
            Logger.error(`Không sinh được thông tin nam thượng thanh cho tín chủ ${tinchuName}`, error);
        }
    }
    return getPlaceHolderData(null, longsoLang);
};
/**
 * Nữ thiên tào lấy theo tín chủ đầu tiên
 * @param {array} cacTC
 * @param {string} longsoName
 * @param {string} longsoLang nôm, qn
 */
const buildNuThienTao = async (cacTC, longsoName, longsoLang) => {
    const [{ canchiYoB = {}, properName }] = cacTC;
    if (canchiYoB) {
        try {
            const nuThienTao = await Translator.instance.lookupNuThienTao(words(canchiYoB.qn)[1]);
            return getPlaceHolderData(nuThienTao, longsoLang);
        } catch (error) {
            const tinchuName = compact(flatten(properName)).map(item => item.qn).join(' ');
            Logger.error(`Không sinh được thông tin nữ thiên tào cho tín chủ ${tinchuName}`, error);
        }
    }
    return getPlaceHolderData(null, longsoLang);
};

/**
 * sao lấy theo tín chủ đầu tiên
 * @param {array} cacTC
 * @param {string} longsoName
 * @param {string} longsoLang nôm, qn
 */
const buildSaoTinChu = (cacTC, longsoName, longsoLang) => {
    const [{ sao = {} }] = cacTC;
    if (!sao) return getPlaceHolderData(null, longsoLang);
    return getPlaceHolderData(sao, longsoLang);
};

/**
 * han lấy theo tín chủ đầu tiên
 * @param {array} cacTC
 * @param {string} longsoName
 * @param {string} longsoLang nôm, qn
 */
const buildHanTinChu = (cacTC, longsoName, longsoLang) => {
    const [{ han = {} }] = cacTC;
    if (!han) return getPlaceHolderData(null, longsoLang);
    return getPlaceHolderData(han, longsoLang);
};

/**
 * bangdong lấy theo tín chủ đầu tiên
 * @param {array} cacTC
 * @param {string} longsoName
 * @param {string} longsoLang nôm, qn
 */
const buildBangDongTinChu = (cacTC, longsoName, longsoLang) => {
    const [{ bangdong = {} }] = cacTC;
    if (!bangdong) return getPlaceHolderData(null, longsoLang);
    return getPlaceHolderData(bangdong, longsoLang);
};

/**
 * batquai lấy theo tín chủ đầu tiên
 * @param {array} cacTC
 * @param {string} longsoName
 * @param {string} longsoLang nôm, qn
 */
const buildBatQuaiTinChu = (cacTC, longsoName, longsoLang) => {
    const [{ cungmenh = {} }] = cacTC;
    if (!cungmenh) return getPlaceHolderData(null, longsoLang);
    return getPlaceHolderData(cungmenh, longsoLang);
};

/**
 * Tiến mã lấy theo tiến mã chung
 */
const buildTienMa = (tienMaChung, longsoName, longsoLang) => {
    try {
        const cacTienMa = (tienMaChung || []).map(({ amount, tenMa, donviMa }) => ({
            nom: `${amount.nom || ''}${donviMa.nom || ''}${tenMa.nom || ''}`,
            qn: `${amount.hanviet || ''} ${donviMa.qn || ''} ${tenMa.qn || ''}`
        }));
        const nom = cacTienMa.map((tienMa) => tienMa.nom).join('');
        const qn = cacTienMa.map((tienMa) => tienMa.qn).join(' ');
        return getPlaceHolderData({ nom: [...nom], qn: splitQnText(qn) }, longsoLang);
    } catch (error) {
        // Logger.debug('tienMaChung', tienMaChung);
        Logger.error('Lỗi xẩy ra trong quá trình đóng gói cấu trúc tiến mã', error);
    }
    return getPlaceHolderData(null, longsoLang);
};

/**
 * Kinh tụng lấy theo kinh chung
 */
const buildKinhTung = (kinhChung, longsoName, longsoLang) => {
    try {
        const cacKinhTung = (kinhChung || []).map(({ amount, kinhTriTung }) => ({
            nom: `${amount.nom || ''}${kinhTriTung.nom || ''}`,
            qn: `${amount.hanviet || ''} ${kinhTriTung.qn || ''}`
        }));
        const nomKTT = cacKinhTung.map((kinh) => kinh.nom).join('');
        const qnKTT = cacKinhTung.map((kinh) => kinh.qn).join(' ');
        // Logger.debug('=== qn ===', qnKTT, typeof qnKTT);
        return getPlaceHolderData({ nom: [...nomKTT], qn: splitQnText(qnKTT) }, longsoLang);
    } catch (error) {
        // Logger.debug('kinhChung', kinhChung);
        Logger.error('Lỗi xẩy ra trong quá trình đóng gói cấu trúc kinh trì tụng', error);
    }
    return getPlaceHolderData(null, longsoLang);
};

/**
 * Build array place holder
 */
const buildArrayPlaceHolder = (listHolder, lsLang) => {
    const nom = listHolder.map(tc => [...tc.nom]);
    const qn = listHolder.map(tc => splitQnText(tc.qn));
    if (lsLang === 'nom') return { nom };
    if (lsLang === 'qn') return { qn };
    return { nom, qn };
};

const buildDanhSachDuongSoDuong = (cacTC, longsoName, longsoLang) => {
    try {
        const handledTinChu = cacTC.map(tinChu => {
            const {
                ageAL, // số
                properName, // [[{ qn, nom }, ...], ...]
                xungho, // { qn, nom }
                canchiYoB, // { qn, nom }, có thể null
            } = tinChu;
            const tenTinChu = convertTen(properName);
            const { qn: xhQn, nom: xhNom } = xungho || {};
            const { qn: aalQn, nom: aalNom } = ageAL || {};
            const { qn: ccybQn, nom: ccybNom } = canchiYoB || {};
            return {
                qn: `${xhQn || ''} ${tenTinChu.qn || ''} ${ccybQn || ''} ${aalQn || ''}`,
                nom: `${xhNom || ''}${tenTinChu.nom || ''}${ccybNom || ''}${aalNom || ''}`,
            };
        });
        return buildArrayPlaceHolder(handledTinChu, longsoLang);
    } catch (error) {
        Logger.error('Lỗi xẩy ra khi build danh sách tín chủ sớ dương', error);
    }
    return getPlaceHolderData(null, longsoLang);
};

const buildDanhSachDuongSoAm = (cacTC, longsoName, longsoLang) => {
    try {
        const handledTinChu = cacTC.map(tinChu => {
            const {
                properName, // [[{ qn, nom }, ...], ...]
                xungho, // { qn, nom }
            } = tinChu;
            const tenTinChu = convertTen(properName);
            const { qn: xhQn, nom: xhNom } = xungho || {};
            return {
                qn: `${xhQn || ''} ${tenTinChu.qn || ''}`,
                nom: `${xhNom || ''}${tenTinChu.nom || ''}`,
            };
        });
        return buildArrayPlaceHolder(handledTinChu, longsoLang);
    } catch (error) {
        Logger.error('Lỗi xẩy ra khi build danh sách tín chủ sớ âm', error);
    }
    return getPlaceHolderData(null, longsoLang);
};

const buildTenChuHoNom = async (headOfHouse, llsRules, lsLang) => {
    const tenNom = await Translator.instance.translateProperName(headOfHouse.properName.fullname);
    // Logger.log(tenNom);
    return getPlaceHolderData(convertTen(tenNom), lsLang);
};

const buildNamSinhChuHo = async (headOfHouse, lsName, lsLang) => {
    try {
        const yobCanChi = await DataTinChu.translateYoB(headOfHouse); // nếu không có dữ liệu năm sinh thì tả về null
        // Logger.debug('Năm sinh chủ hộ', yobCanChi);
        return getPlaceHolderData(yobCanChi, lsLang);
    } catch (error) {
        return getPlaceHolderData(null, lsLang);
    }
};

const buildAnTangChinhTien = (cacChinhTien, lsName, lsLang) => {
    // danh sách chính tiến chỉ có một và luôn có địa chỉ an táng
    const [{ antang } = {}] = cacChinhTien;
    const { nom: antangNom, qn: antangQn } = shapeAddress(antang || [], false);
    const nom = common.capitalizeText(flattenDeep(antangNom));
    const qn = common.capitalizeText(flattenDeep(antangQn));
    if (lsLang === 'nom') return { nom };
    if (lsLang === 'qn') return { qn };
    return { nom, qn };
};


const buildNamSinhChinhTien = (cacChinhTien, lsName, lsLang) => {
    const [{ yob } = {}] = cacChinhTien;
    try {
        const { hanviet, nom } = yob;
        return getPlaceHolderData({ qn: hanviet, nom }, lsLang);
    } catch (error) {
        return getPlaceHolderData(null, lsLang);
    }
};

const buildNamMatChinhTien = (cacChinhTien, lsName, lsLang) => {
    const [{ yod } = {}] = cacChinhTien;
    try {
        const { hanviet, nom } = yod;
        return getPlaceHolderData({ qn: hanviet, nom }, lsLang);
    } catch (error) {
        return getPlaceHolderData(null, lsLang);
    }
};

const buildThangMatChinhTien = (cacChinhTien, lsName, lsLang) => {
    const [{ mod } = {}] = cacChinhTien;
    try {
        const { hanviet, nom } = mod;
        return getPlaceHolderData({ qn: hanviet, nom }, lsLang);
    } catch (error) {
        return getPlaceHolderData(null, lsLang);
    }
};

const buildNgayMatChinhTien = (cacChinhTien, lsName, lsLang) => {
    const [{ dod } = {}] = cacChinhTien;
    try {
        const { hanviet, nom } = dod;
        return getPlaceHolderData({ qn: hanviet, nom }, lsLang);
    } catch (error) {
        return getPlaceHolderData(null, lsLang);
    }
};

const buildGioMatChinhTien = (cacChinhTien, lsName, lsLang) => {
    const [{ hod } = {}] = cacChinhTien;
    try {
        return getPlaceHolderData(hod, lsLang);
    } catch (error) {
        return getPlaceHolderData(null, lsLang);
    }
};

const buildTuoiAmTinChu = (cacTinChu, lsName, lsLang) => {
    // chỉ tính cho tín chủ đầu tiên
    const [{ ageAL }] = cacTinChu; // có thể null
    const tcAge = Translator.instance.translateDecimal(ageAL);
    Logger.debug('Tuổi âm tín chủ', ageAL, tcAge);
    if (!isNil(tcAge)) {
        return getPlaceHolderData({ qn: tcAge.hanviet, nom: tcAge.nom }, lsLang);
    }
    return getPlaceHolderData(null, lsLang);
};

const buildNamSinhTinChu = (cacTinChu, lsName, lsLang) => {
    // chỉ tính cho tín chủ đầu tiên
    const [{ canchiYoB }] = cacTinChu; // có thể null
    Logger.debug('Năm sinh tín chủ', canchiYoB);
    return getPlaceHolderData(canchiYoB, lsLang);
};

/**
 * Build data for modern template
 */
const buildDanhSachTinChuModern = (cacTC, longsoName, longsoLang) => {
    const handledTinChu = cacTC.map(tinChu => {
        const {
            properName, // [[{ qn, nom }, ...], ...]
        } = tinChu;
        const tenTinChu = convertTen(properName);
        return `${tenTinChu.qn || ''}`;
    });
    return handledTinChu.join(', ');
};

const buildDiaChiModern = (cacDCC, layoutCfg, llsRules, lsName, lsLang) => {
    const addressQn = [];
    // Logger.info(cacDCC);
    each(cacDCC || [], dcc => {
        if (dcc) {
            const { address = [] } = dcc;
            const dcQn = convertModernAddress(address);
            addressQn.push(common.capitalizeText(dcQn));
        }
    });
    return addressQn.join(', ');
};

const buildDiaChiCungNomModern = (cacDCC, layoutCfg, llsRules, lsName, lsLang) => {
    let addressNom = [];
    // Logger.info(cacDCC);
    each(cacDCC || [], dcc => {
        if (dcc) {
            const { address = [] } = dcc;
            const { nom } = convertAddress(address);
            addressNom = [...addressNom, ...nom.split('')];
        }
    });
    return addressNom.join('<br/>');
};

const buildNgayThangNamCungSoModern = async (cacTTC, lsName, lsLang) => {
    const { qn = [] } = await buildCanChiNamNay(cacTTC, lsName, lsLang);
    const latestTTC = cacTTC ? cacTTC[0] : null;
    if (latestTTC) {
        const { ngaycung } = latestTTC;
        const { day = {}, month = {}, year = {} } = ngaycung;
        return `Ngày ${day.name || ''} Tháng ${month.name || ''} Năm ${qn.join(' ')} ${year.name || ''}`;
    }
    return ' ... ';
};

const buildThangCungNomModern = (cacTTC, lsName, lsLang) => {
    const latestTTC = cacTTC ? cacTTC[0] : null;
    if (latestTTC) {
        const { ngaycung } = latestTTC;
        const { month = {} } = ngaycung;
        return `${month.nom ? month.nom.split('').join('<br/>') : ' ... '}`;
    }
    return ' ... ';
};

const buildNgayCungNomModern = (cacTTC, lsName, lsLang) => {
    const latestTTC = cacTTC ? cacTTC[0] : null;
    if (latestTTC) {
        const { ngaycung } = latestTTC;
        const { day = {} } = ngaycung;
        return `${day.nom ? day.nom.split('').join('<br/>') : ' ... '}`;
    }
    return ' ... ';
};

const buildCanChiNamCungSoModern = async (cacTTC, lsName, lsLang) => {
    const { qn = [] } = await buildCanChiNamNay(cacTTC, lsName, lsLang);
    return ` ${qn.join(' ')}`;
};

const buildCanNamCungNomModern = async (cacTTC, lsName, lsLang) => {
    const { nom = [] } = await buildCanChiNamNay(cacTTC, lsName, lsLang);
    return nom[0];
};

const buildChiNamCungNomModern = async (cacTTC, lsName, lsLang) => {
    const { nom = [] } = await buildCanChiNamNay(cacTTC, lsName, lsLang);
    return nom[1];
};

const buildDanhSachGiaTienModern = (cacGT, longsoName, longsoLang) => {
    const handledGiaTien = cacGT.map(giaTien => {
        const {
            properName, // [[{ qn, nom }, ...], ...]
            xungho, // { qn, nom }
        } = giaTien;
        const tenGiaTien = convertTen(properName);
        return `${tenGiaTien.qn || ''}`;
    });
    return handledGiaTien.join(', ');
};

const buildDanhSachDangSaoModern = (cacTC, longsoName, longsoLang) => {
    const handledTinChu = cacTC.map(tinChu => {
        const {
            properName, // [[{ qn, nom }, ...], ...]
        } = tinChu;
        const tenTinChu = convertTen(properName);
        return `${tenTinChu.qn || ''}`;
    });
    return handledTinChu.join('<br/>');
};

const buildDanhSachNamSinhModern = (cacTC, longsoName, longsoLang) => {
    const handledTinChu = cacTC.map(tinChu => {
        const {
            tcBirthday,
        } = tinChu;
        // const dob = new Date(tcBirthday);
        const dob = tcBirthday;
        // Logger.info(tcBirthday);
        if (!(dob instanceof Date)) {
            return ' ... ';
        }
        const {
            day, month, year, leap
        } = common.convertDL2AL(dob);
        return `${year || ''}`;
    });
    return handledTinChu.join('<br/>');
};

const buildDanhSachTuoiModern = (cacTC, longsoName, longsoLang) => {
    const handledTinChu = cacTC.map(tinChu => {
        const {
            ageAL, // [[{ qn, nom }, ...], ...]
        } = tinChu;
        return `${ageAL || ''}`;
    });
    return handledTinChu.join('<br/>');
};

const buildDanhSachSaoModern = (cacTC, longsoName, longsoLang) => {
    const handledTinChu = cacTC.map(tinChu => {
        const {
            sao, // { qn, nom }
        } = tinChu;
        return `${sao ? common.capitalizeText(sao.qn) : ''}`;
    });
    return handledTinChu.join('<br/>');
};

const buildTuanCungModern = (cacTTC, longsoName, longsoLang) => {
    const latestTTC = cacTTC ? cacTTC[0] : null;
    if (latestTTC) {
        const { tuancung } = latestTTC;
        const { qn } = tuancung || {};
        return common.capitalizeText(qn) || '';
    }
    return ' ... ';
};

const buildNoiCungModern = (cacTTC, longsoName, longsoLang) => {
    const latestTTC = cacTTC ? cacTTC[0] : null;
    if (latestTTC) {
        const { noicung } = latestTTC;
        const { qn } = noicung || {};
        return ` ${common.capitalizeText(qn)} ` || '';
    }
    return ' ... ';
};

const buildKinhTungModern = (kinhChung, longsoName, longsoLang) => {
    try {
        const kinhCung = (kinhChung || []).map(({ amount, kinhTriTung }) => common.capitalizeText(kinhTriTung.qn || '')).join(' ').trim();
        return ` ${kinhCung} `;
    } catch (error) {
        return ' ... ';
    }
};

const buildKinhTungVaSoBoModern = (kinhChung, longsoName, longsoLang) => {
    try {
        const kinhCung = (kinhChung || []).map(({ amount, kinhTriTung }) => common.capitalizeText(`${amount.hanviet || ''} ${kinhTriTung.qn || ''}`)).join(' ').trim();
        return ` ${kinhCung} `;
    } catch (error) {
        return ' ... ';
    }
};

const buildNgachSoRiengModern = (cacTTC, nsType, lsName, lsLang) => {
    // thông tin cúng mới nhất trong số các thông tin cúng của khách hàng
    const latestTTC = cacTTC ? cacTTC[0] : null;
    if (latestTTC) {
        const { cacngachso } = latestTTC;
        // ngạch sớ đầu tiên là ngạch sớ chính
        const [ns] = cacngachso || [];
        const { qn } = ns || {};
        return qn || '';
    }
    return ' ... ';
};

const appliedTTCGlobalIfSet = async (cacTTC, groupPrintingConfig) => {
    const { thongTinCung } = groupPrintingConfig;
    if (!isEmpty(thongTinCung)) {
        const {
            ngayCungMacDinh, // '29-9-2018' hoặc 'cát-kim-2018'
            gioCungMacDinh, // 'tí'
            noiCungMacDinh // 5b4578ac41d0941de05f9504
        } = thongTinCung;
        Logger.debug('Cấu hình in theo nhóm', thongTinCung);
        const [dd, mm, yyyy] = ngayCungMacDinh.split('-');
        const ttc = cacTTC[0];
        const noicung = await Translator.instance.lookupWord(noiCungMacDinh, 'noicung');
        Logger.debug('Nơi cúng', noiCungMacDinh, noicung);
        const giocungNom = Translator.instance.translateGioAL(gioCungMacDinh);
        Logger.debug('Giờ cúng', gioCungMacDinh, giocungNom);
        ttc.noicung = noicung;
        ttc.giocung = { qn: gioCungMacDinh, nom: giocungNom };
        const ngay = Translator.instance.translateNgay(dd);
        const thang = Translator.instance.translateThang(mm);
        const nam = Translator.instance.translateNam(yyyy);
        Logger.debug('Ngày tháng năm:', dd, mm, yyyy, ngay, thang, nam);
        ngay.name = dd;
        thang.name = mm;
        nam.hanviet = nam.hanviet.join(' ');
        nam.nom = nam.nom.join('');
        nam.name = yyyy;
        ttc.ngaycung.day = ngay;
        ttc.ngaycung.month = thang;
        ttc.ngaycung.year = nam;
        ttc.ngaycung.season = undefined;
        try {
            const day = Number.parseInt(dd, 10);
            const month = Number.parseInt(mm, 10);
            const year = Number.parseInt(yyyy, 10);
            const qn = common.detectSeason(year, month, day, false);
            const nom = Translator.instance.translateMua(qn);
            ttc.ngaycung.season = { qn, nom };
        } catch (error) {
            Logger.debug('Bỏ qua xác định mùa do d/m/y:', dd, mm, yyyy);
        }
    }
};

const validateDataOfTag = (data, tabName, message) => {
    // if (!data.length) {
    //     throw new Error(message ? message : `Không đủ dữ liệu để sinh lòng sớ! Vui lòng xem lại thẻ ${(tabName || '').toUpperCase()} ở phần nhập liệu.`);
    // }
}

/**
 * Build all data for place holders
 */
export const buildDataOfPlaceholders = async (longsoName, longsoLang, hoGiaDinhId, placeholders, settings, llsRules, groupPrintingConfig, ngachCoDinh) => {
    const { contentLayout = {}, printingConfig = {} } = settings;
    // const hoGiaDinh = await readKhachhangById(hoGiaDinhId)
    //     .populate({
    //         path: 'tienMaChung.tenMa',
    //         select: {
    //             __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
    //         }
    //     })
    //     .populate({
    //         path: 'tienMaChung.donviMa',
    //         select: {
    //             __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
    //         }
    //     })
    //     .populate({
    //         path: 'kinhChung.kinhTriTung',
    //         select: {
    //             __t: 0, createdAt: 0, latestModified: 0, origin: 0, active: 0, __v: 0
    //         }
    //     })
    //     .exec();
    // const {
    //     giaQuyen, cacDiaChiCung, cacThongtinCung, cacChinhTien, cacGiaTien
    // } = hoGiaDinh;
    const {
        giaQuyen, cacDiaChiCung, cacThongtinCung, cacChinhTien, cacGiaTien, thongtinChung
    } = await Loaders.customer(hoGiaDinhId);
    const ttcNewest = [maxBy(cacThongtinCung, ttc => ttc.toString())];
    const ctNewest = [maxBy(cacChinhTien, ct => ct.toString())];
    const [cacTC, cacDCC, cacTTC, cacCT, cacGT] = await Promise.all([
        fetchGiaQuyen(giaQuyen),
        fetchCacDiaChiCung(cacDiaChiCung, longsoLang),
        fetchCacThongtinCung(ttcNewest),
        fetchCacChinhTien(ctNewest),
        fetchCacGiaTien(cacGiaTien),
    ]);
    await appliedTTCGlobalIfSet(cacTTC, groupPrintingConfig);
    // const [headOfHouse, hoCung, tienMaChung, kinhChung, loiCau] = await Promise.all([
    //     hoGiaDinh.headOfHouse(), // trả vè _id và properName
    //     hoGiaDinh.translateHoCung(),
    //     hoGiaDinh.translateTienMaChung().catch(() => null),
    //     hoGiaDinh.translateKinhChung().catch(() => null),
    //     hoGiaDinh.translateLoiCau().catch(() => null),
    // ]);
    // build dữ liệu điền vào lòng sớ
    const readyDatastructure = {};
    for (let i = 0; i < placeholders.length; i++) {
        const tag = placeholders[i];
        switch (tag) {
            case Tags.CELL_PLACEHOLDER_DIACHI:
                validateDataOfTag(cacDCC, 'địa chỉ cúng');
                readyDatastructure[tag] = buildDiaChi(cacDCC, contentLayout, llsRules, longsoName, longsoLang, printingConfig);
                break;
            case Tags.CELL_PLACEHOLDER_NOICUNG:
                validateDataOfTag(cacTTC, 'thông tin cúng');
                readyDatastructure[tag] = buildNoiCung(cacTTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_MUACUNG:
                validateDataOfTag(cacTTC, 'thông tin cúng');
                readyDatastructure[tag] = buildMuaCung(cacTTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_THANGCUNG:
                validateDataOfTag(cacTTC, 'thông tin cúng');
                readyDatastructure[tag] = buildThangCung(cacTTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_NGAYCUNG:
                validateDataOfTag(cacTTC, 'thông tin cúng');
                readyDatastructure[tag] = buildNgayCung(cacTTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_TUANCUNG:
                validateDataOfTag(cacTTC, 'thông tin cúng');
                readyDatastructure[tag] = buildTuanCung(cacTTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_CAN_NAMCUNG:
                validateDataOfTag(cacTTC, 'thông tin cúng');
                readyDatastructure[tag] = buildCanNamCung(cacTTC, longsoName, longsoLang, true);
                break;
            case Tags.CELL_PLACEHOLDER_CHI_NAMCUNG:
                validateDataOfTag(cacTTC, 'thông tin cúng');
                readyDatastructure[tag] = buildChiNamCung(cacTTC, longsoName, longsoLang, true);
                break;
            case Tags.CELL_PLACEHOLDER_CAN_NAM_TRUOC:
                validateDataOfTag(cacTTC, 'thông tin cúng');
                readyDatastructure[tag] = buildCanNamCung(cacTTC, longsoName, longsoLang, false);
                break;
            case Tags.CELL_PLACEHOLDER_CHI_NAM_TRUOC:
                validateDataOfTag(cacTTC, 'thông tin cúng');
                readyDatastructure[tag] = buildChiNamCung(cacTTC, longsoName, longsoLang, false);
                break;
            case Tags.CELL_PLACEHOLDER_TEN_SO:
                readyDatastructure[tag] = buildTenSo(longsoName, llsRules, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_TEN_CON_QUOC_NGU:
            case Tags.CELL_PLACEHOLDER_TEN_CHINH_TIEN_QUOC_NGU:
            case Tags.CELL_PLACEHOLDER_XUNG_HO_CHINH_TIEN_QUOC_NGU:
            case Tags.CELL_PLACEHOLDER_TEN_CHU_HO:
                readyDatastructure[tag] = buildTenChuHo(thongtinChung.headOfHouse, llsRules, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_HO_TEN_GIA_CHU:
                readyDatastructure[tag] = await buildTenChuHoNom(thongtinChung.headOfHouse, llsRules, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_DANH_SACH_TIN_CHU: // eslint-disable-line
                // mảng các tín chủ, có bao nhiêu phần tử thì có bấy nhiêu sớ được sinh ra
                validateDataOfTag(cacTC, 'tín chủ');
                const [dsTinChu, signatures] = buildDanhSachTinChu(cacTC, contentLayout, llsRules, longsoName, longsoLang, printingConfig);
                readyDatastructure[tag] = dsTinChu;
                readyDatastructure[Tags.CELL_PLACEHOLDER_PRIVATE_TC_SIGNATURES] = signatures;
                break;
            case Tags.CELL_PLACEHOLDER_DANH_SACH_TIN_CHU_QUOC_NGU:
                validateDataOfTag(cacTC, 'tín chủ');
                readyDatastructure[tag] = buildDanhSachTinChuQuocNgu(cacTC, contentLayout, llsRules, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_DANH_SACH_CHINH_TIEN:
                validateDataOfTag(cacCT, 'chính tiến');
                readyDatastructure[tag] = buildDanhSachChinhTien(cacCT, contentLayout, llsRules, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_DANH_SACH_GIA_TIEN:
                validateDataOfTag(cacGT, 'gia tiên');
                readyDatastructure[tag] = buildDanhSachGiaTien(cacGT, contentLayout, llsRules, longsoName, longsoLang, printingConfig);
                break;
            case Tags.CELL_PLACEHOLDER_SAO: // đã nhúng vào phần DANH SÁCH TÍN CHỦ
                validateDataOfTag(cacTC, 'tín chủ');
                readyDatastructure[tag] = buildSaoTinChu(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_HAN: // đã nhúng vào phần DANH SÁCH TÍN CHỦ
                validateDataOfTag(cacTC, 'tín chủ');
                readyDatastructure[tag] = buildHanTinChu(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_DONG_BANG_LAM: // đã nhúng vào phần DANH SÁCH TÍN CHỦ
                validateDataOfTag(cacTC, 'tín chủ');
                readyDatastructure[tag] = buildBangDongTinChu(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_CUNG:
            case Tags.CELL_PLACEHOLDER_BAT_QUAI_TIN_CHU: // đã nhúng vào phần DANH SÁCH TÍN CHỦ
                validateDataOfTag(cacTC, 'tín chủ');
                readyDatastructure[tag] = buildBatQuaiTinChu(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_PHAP_DANH:
            case Tags.CELL_PLACEHOLDER_PHAP_DANH_CON: // dùng trong sớ khoán, tương đương PHAP_DANH tín chủ
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check chỉ điền nếu familyRole = 'con' và mỗi con là một sớ
                readyDatastructure[tag] = buildPhapDanhCon(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_LOI_CAU:
                // FIX ME!: check
                readyDatastructure[tag] = await buildLoiCau(thongtinChung.loiCau, longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_NAM_SINH_CHINH_TIEN:
                validateDataOfTag(cacCT, 'chính tiến');
                readyDatastructure[tag] = buildNamSinhChinhTien(cacCT, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_HUONG_THO:
            case Tags.CELL_PLACEHOLDER_TUOI_CHINH_TIEN:
                validateDataOfTag(cacCT, 'chính tiến');
                // FIX ME!: cài đặt lấy chính tiến đầu tiên (tuổi)
                readyDatastructure[tag] = buildHuongTho(cacCT, longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_NAM_MAT_CHINH_TIEN:
                validateDataOfTag(cacCT, 'chính tiến');
                readyDatastructure[tag] = buildNamMatChinhTien(cacCT, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_THANG_MAT_CHINH_TIEN:
                validateDataOfTag(cacCT, 'chính tiến');
                readyDatastructure[tag] = buildThangMatChinhTien(cacCT, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_NGAY_MAT_CHINH_TIEN:
                validateDataOfTag(cacCT, 'chính tiến');
                readyDatastructure[tag] = buildNgayMatChinhTien(cacCT, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_GIO_MAT_CHINH_TIEN:
                validateDataOfTag(cacCT, 'chính tiến');
                readyDatastructure[tag] = buildGioMatChinhTien(cacCT, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_AN_TANG_CHINH_TIEN:
                validateDataOfTag(cacCT, 'chính tiến');
                readyDatastructure[tag] = buildAnTangChinhTien(cacCT, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_GIOI_TINH_CHINH_TIEN:
                validateDataOfTag(cacCT, 'chính tiến');
                readyDatastructure[tag] = buildGioitinhChinhTien(cacCT, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_LOAI_THAY_CUNG:
                // FIX ME!: check
                readyDatastructure[tag] = await buildLoaiThayCung(longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_KINH_TRI_TUNG:
                // FIX ME!: lấy kinh trì tụng chung
                readyDatastructure[tag] = buildKinhTung(thongtinChung.kinhChung, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_HO_GIA_CHU: // tương đương HO_CUNG
            case Tags.CELL_PLACEHOLDER_HO_CUNG:
                // FIX ME: check
                readyDatastructure[tag] = buildHoCung(thongtinChung.hoCung, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_HANH_BINH_NAM_NAY:
                validateDataOfTag(cacTTC, 'thông tin cúng');
                readyDatastructure[tag] = await buildHanhBinhNamNay(cacTTC, longsoName, longsoLang); // eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_HANH_KHIEN_NAM_NAY:
                validateDataOfTag(cacTTC, 'thông tin cúng');
                readyDatastructure[tag] = await buildHanhKhienNamNay(cacTTC, longsoName, longsoLang); // eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_PHAN_QUAN_NAM_NAY:
                validateDataOfTag(cacTTC, 'thông tin cúng');
                readyDatastructure[tag] = await buildPhanQuanNamNay(cacTTC, longsoName, longsoLang); // eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_HANH_BINH_NAM_TRUOC:
                validateDataOfTag(cacTTC, 'thông tin cúng');
                readyDatastructure[tag] = await buildHanhBinhNamTruoc(cacTTC, longsoName, longsoLang); // eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_HANH_KHIEN_NAM_TRUOC:
                validateDataOfTag(cacTTC, 'thông tin cúng');
                readyDatastructure[tag] = await buildHanhKhienNamTruoc(cacTTC, longsoName, longsoLang); // eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_PHAN_QUAN_NAM_TRUOC:
                validateDataOfTag(cacTTC, 'thông tin cúng');
                readyDatastructure[tag] = await buildPhanQuanNamTruoc(cacTTC, longsoName, longsoLang); // eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_CAN_CHI_NAM_NAY:
                validateDataOfTag(cacTTC, 'thông tin cúng');
                readyDatastructure[tag] = await buildCanChiNamNay(cacTTC, longsoName, longsoLang); // eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_CAN_CHI_NAM_TRUOC:
                validateDataOfTag(cacTTC, 'thông tin cúng');
                readyDatastructure[tag] = await buildCanChiNamTruoc(cacTTC, longsoName, longsoLang); // eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_HO_TEN_CHA:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = buildHoTenCha(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_HO_TEN_ME:
                validateDataOfTag(cacTC, 'tín chủ');
                readyDatastructure[tag] = buildHoTenMe(cacTC, longsoName, longsoLang);
                // FIX ME!: check
                break;
            case Tags.CELL_PLACEHOLDER_HO_TEN_CHA_ME:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = buildHoTenChaMe(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_HO_TEN_CON:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = buildHoTenCon(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_TIEN_MA:
                // FIX ME!: lấy tiến mã chung
                readyDatastructure[tag] = buildTienMa(thongtinChung.tienMaChung, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_XUNG_HO_CHINH_TIEN:
            case Tags.CELL_PLACEHOLDER_NGUOI_DUNG_CUNG:
                validateDataOfTag(cacCT, 'chính tiến');
                // FIX ME!: check
                readyDatastructure[tag] = buildNguoiDungCung(cacCT, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_XUNG_HO_THO:
                validateDataOfTag(cacCT, 'chính tiến');
                // FIX ME!: check
                readyDatastructure[tag] = await buildXungHoHuongTho(cacCT, longsoName, longsoLang); // eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_PHAP_DANH_NGUOI_CUNG:
            case Tags.CELL_PLACEHOLDER_TEN_THAY_CUNG:
                // FIX ME!: check
                readyDatastructure[tag] = await buildTenThayCung(longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_NAM_SINH_CON:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = buildNamSinhCon(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_THANG_SINH_CON:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = buildThangSinhCon(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_NGAY_SINH_CON:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = buildNgaySinhCon(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_TUOI_AM_CON:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = await buildTuoiAmCon(cacTC, longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_GIOI_TINH_CON:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = buildGioiTinhCon(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_TUOI_CHUOC_CON:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = buildTuoiChuocCon(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_NAM_SINH_TIN_CHU:
                validateDataOfTag(cacTC, 'tín chủ');
                readyDatastructure[tag] = buildNamSinhTinChu(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_NAM_SINH_CHU_HO:
                readyDatastructure[tag] = await buildNamSinhChuHo(thongtinChung.headOfHouse, longsoName, longsoLang); // eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_TAO_QUAN_TIEN:
                validateDataOfTag(cacTC, 'tín chủ');
                readyDatastructure[tag] = await buildTaoQuanTien(cacTC, longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_TAO_QUAN_CHAU:
                validateDataOfTag(cacTC, 'tín chủ');
                readyDatastructure[tag] = await buildTaoQuanChau(cacTC, longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_TAO_QUAN_KINH:
                validateDataOfTag(cacTC, 'tín chủ');
                readyDatastructure[tag] = await buildTaoQuanKinh(cacTC, longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_TAO_QUAN_QUAN_CAI_BAN_MENH:
            case Tags.CELL_PLACEHOLDER_BAN_MENH:
                validateDataOfTag(cacTC, 'tín chủ');
                readyDatastructure[tag] = await buildTaoQuanCaiBanMenh(cacTC, longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_TAO_QUAN_TRUNG_THIEN_TINH_CHUA:
                validateDataOfTag(cacTC, 'tín chủ');
                readyDatastructure[tag] = await buildTaoQuanThienTinhChua(cacTC, longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_TAO_QUAN_QUOC:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = await buildTaoQuanQuoc(cacTC, longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_TAO_QUAN_KHO:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = await buildTaoQuanKho(cacTC, longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_QUAN_COI_KHO:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = await buildTaoQuanQuanCoiKho(cacTC, longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_NAM_CUNG: // gồm can chi năm cúng
                validateDataOfTag(cacTTC, 'thông tin cúng');
                // FIX ME!: check
                readyDatastructure[tag] = buildNamCung(cacTTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_TUOI_AM_TIN_CHU:
                validateDataOfTag(cacTC, 'tín chủ');
                readyDatastructure[tag] = buildTuoiAmTinChu(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_NGACH_SO_TU_DONG:
            case Tags.CELL_PLACEHOLDER_NGACH_SO_MAC_DINH:
                validateDataOfTag(cacTTC, 'thông tin cúng');
                readyDatastructure[tag] = buildNgachSoChinh(cacTTC, tag, longsoLang, printingConfig);
                break;
            case Tags.CELL_PLACEHOLDER_NGACH_SO_RIENG:
                validateDataOfTag(cacTC, 'tín chủ');
                readyDatastructure[tag] = buildNgachSoRieng(cacTC, tag, longsoName, printingConfig);
                break;
            case Tags.CELL_PLACEHOLDER_NGACH_SO_CO_DINH:
                // `longso.ngachCoDinh` là dữ liệu của mẫu (không phụ thuộc hộ) — không cần validate tín chủ
                readyDatastructure[tag] = buildNgachSoCoDinh(ngachCoDinh, cacTTC, longsoName, longsoLang, printingConfig);
                break;
            case Tags.CELL_PLACEHOLDER_PHAT_TRU:
            case Tags.CELL_PLACEHOLDER_PHAT_TRUJ:
            case Tags.CELL_PLACEHOLDER_PHAT_TRUS:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check (lay tin chu dau tien)
                readyDatastructure[tag] = await buildPhatTru(cacTC, longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_SU_GIA_CONG_TAO:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check (lay tin chu dau tien)
                readyDatastructure[tag] = await buildSuGiaCongTao(cacTC, longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_KIM_DONG_NGOC_NU:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check (lay tin chu dau tien)
                readyDatastructure[tag] = await buildKimDongNgocNu(cacTC, longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_DANH_SACH_DUONG_SO_DUONG:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = buildDanhSachDuongSoDuong(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_DANH_SACH_DUONG_SO_AM:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = buildDanhSachDuongSoAm(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_NAM_THUONG_THANH:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = await buildNamThuongThanh(cacTC, longsoName, longsoLang);// eslint-disable-line no-await-in-loop
                break;
            case Tags.CELL_PLACEHOLDER_NU_THIEN_TAO:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = await buildNuThienTao(cacTC, longsoName, longsoLang);// eslint-disable-line no-await-in-loop
                break;
            case Tags.CELL_PLACEHOLDER_NGUYEN_THAN:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = await buildTaoQuanNguyenThan(cacTC, longsoName, longsoLang);// eslint-disable-line no-await-in-loop
                break;
            case Tags.CELL_PLACEHOLDER_NAM_TAO_CHU_MENH_TINH_QUAN:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = await buildNamTaoChuMenhTinhQuan(cacTC, longsoName, longsoLang);// eslint-disable-line no-await-in-loop
                break;
            case Tags.CELL_PLACEHOLDER_BAC_DAU_CHU_MENH_TINH_QUAN:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = await buildBacDauChuMenhTinhQuan(cacTC, longsoName, longsoLang);// eslint-disable-line no-await-in-loop
                break;
            case Tags.CELL_PLACEHOLDER_THIEN_NAM_TIN_NU:
                validateDataOfTag(cacTC, 'tín chủ');
                // FIX ME!: check
                readyDatastructure[tag] = buildThienNamTinNu(cacTC, longsoName, longsoLang);
                break;
            // Modern templates placeholders
            case Tags.CELL_PLACEHOLDER_MODERN_DANH_SACH_TIN_CHU:
                // FIX ME!: check
                readyDatastructure[tag] = buildDanhSachTinChuModern(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_MODERN_DIA_CHI:
                // FIX ME!: check
                readyDatastructure[tag] = buildDiaChiModern(cacDCC, contentLayout, llsRules, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_MODERN_NGAY_THANG_NAM_CUNG:
                // FIX ME!: check
                readyDatastructure[tag] = await buildNgayThangNamCungSoModern(cacTTC, longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_MODERN_CAN_CHI_NAM_CUNG:
                // FIX ME!: check
                readyDatastructure[tag] = await buildCanChiNamCungSoModern(cacTTC, longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_MODERN_DANH_SACH_GIA_TIEN:
                // FIX ME!: check
                readyDatastructure[tag] = buildDanhSachGiaTienModern(cacGT, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_MODERN_DANH_SACH_DANG_SAO:
                // FIX ME!: check
                readyDatastructure[tag] = buildDanhSachDangSaoModern(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_MODERN_DANH_SACH_NAM_SINH:
                // FIX ME!: check
                readyDatastructure[tag] = buildDanhSachNamSinhModern(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_MODERN_DANH_SACH_TUOI:
                // FIX ME!: check
                readyDatastructure[tag] = buildDanhSachTuoiModern(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_MODERN_DANH_SACH_SAO:
                // FIX ME!: check
                readyDatastructure[tag] = buildDanhSachSaoModern(cacTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_MODERN_TUAN_CUNG:
                // FIX ME!: check
                readyDatastructure[tag] = buildTuanCungModern(cacTTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_MODERN_NOI_CUNG:
                // FIX ME!: check
                readyDatastructure[tag] = buildNoiCungModern(cacTTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_MODERN_KINH_TUNG:
                // FIX ME!: check
                readyDatastructure[tag] = buildKinhTungModern(thongtinChung.kinhChung, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_MODERN_KINH_TUNG_VA_SO_BO:
                // FIX ME!: check
                readyDatastructure[tag] = buildKinhTungVaSoBoModern(thongtinChung.kinhChung, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_MODERN_NGHACH_SO_RIENG:
                // FIX ME!: check
                readyDatastructure[tag] = buildNgachSoRiengModern(cacTTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_MODERN_CAN_NAM_CUNG_NOM:
                // FIX ME!: check
                readyDatastructure[tag] = await buildCanNamCungNomModern(cacTTC, longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_MODERN_CHI_NAM_CUNG_NOM:
                // FIX ME!: check
                readyDatastructure[tag] = await buildChiNamCungNomModern(cacTTC, longsoName, longsoLang);// eslint-disable-line
                break;
            case Tags.CELL_PLACEHOLDER_MODERN_THANG_CUNG_NOM:
                // FIX ME!: check
                readyDatastructure[tag] = buildThangCungNomModern(cacTTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_MODERN_NGAY_CUNG_NOM:
                // FIX ME!: check
                readyDatastructure[tag] = buildNgayCungNomModern(cacTTC, longsoName, longsoLang);
                break;
            case Tags.CELL_PLACEHOLDER_MODERN_DIA_CHI_NOM:
                // FIX ME!: check
                readyDatastructure[tag] = buildDiaChiCungNomModern(cacDCC, contentLayout, llsRules, longsoName, longsoLang);
                break;
            default:
                break;
        }
    }
    return readyDatastructure;
};

/**
 * Ước lượng số lòng sớ sẽ được render ứng với số lượng sớ và số hộ gia đình được chọn
 *
 * @param {array} familyIds mảng [string] các khách hàng
 * @param {array} worshipShortUIDs mảng [string] các lòng sớ
 */
export const estimateNoWorshipsRendered = async (familyIds, worshipShortUIDs) => {
    const countNoPrintablePromises = familyIds.map(customerId => Loaders.countPrintable(customerId));
    const printableCounters = await Promise.all(countNoPrintablePromises);
    // không nên thực hiện union các shortUID bị trùng, vì có thể có dụng ý của phía client-side
    const llsConfigPromises = worshipShortUIDs.map(shortUID => Loaders.liemLuatConfig(shortUID));
    const llsConfigs = await Promise.all(llsConfigPromises);
    // Logger.debug('llsConfigs', llsConfigs);
    // Logger.debug('printableCounters', printableCounters);
    const results = {};
    zipWith(familyIds, printableCounters, (customerId, counter) => {
        let noWorshipOfCustomer = 0;
        llsConfigs.forEach(lls => {
            const tcRules = lls.config[RENDER_CONFIG_TIN_CHU];
            const allInOne = tcRules[RENDER_CONFIG_TIN_CHU_PROPERTY_ALL_IN_ONE];
            // Logger.debug('allInOne, counter', allInOne, counter, lls);
            noWorshipOfCustomer += (allInOne ? 1 : counter);
        });
        results[customerId] = {
            printable: counter, // số thành viên được phép in của hộ gia đình
            total: noWorshipOfCustomer // tổng số sớ phải in của hộ gia đình
        };
    });
    return {
        total: sumBy(values(results), item => item.total),
        details: results
    };
};

/**
 * format lại cấu hình cell config runtime
 */
export const formatCellsCRT = (cellsConfigRuntime, lang) => mapValues(cellsConfigRuntime, cellConfig => {
    const { style } = cellConfig;
    if (style) {
        if (lang === 'nom' && style[lang] === undefined) {
            style.nom = { ...style };
        } else if (lang === 'qn' && style[lang] === undefined) {
            style.qn = { ...style };
        } // trường hợp còn lại là lang='songngu' thì cấu trúc của cell config runtime đã phù hợp
    }
    return cellConfig;
});

/**
 * Sinh HTML tương ứng với cấu hình do user tùy chỉnh, hàm trả về `Promise`, thành công
 * *resolve*(`{ lshtml, lslang, lsname }`) tương ứng với lòng sớ được sinh, nếu lỗi sẽ
 * *reject*(`{ lslang, lsname, lsid }`)
 *
 * Chú ý `lshtml` là một mảng chứa các mã HTML của lòng sớ tương ứng với mỗi thành viên của hộ gia đình
 *
 * @param {*} longsoId string | ObjectId
 * @param {*} hoGiaDinhId stirng | ObjectId
 * @param {*} cellsConfigRuntime style của mỗi cell được enduser edit khi preview
 * @param {*} groupPrintingConfig cấu hình nhóm các user được in sớ giống nhau (cùng nơi cúng, cùng ngày cúng, ...)
 * @param {boolean} isPreview render lòng sớ để preview? nếu render để in trên máy in thì `isPreview = false`
 */
const renderLongso = async (longsoId, hoGiaDinhId, cellsConfigRuntime, groupPrintingConfig, isPreview) => {
    let lslang;
    let lsname;
    try {
        const [
            {
                template,
                placeholders,
                lang,
                name,
                kind,
                shortUID,
                ngachCoDinh,
            },
            {
                printingConfig: defaultPrintingConfig,
                contentLayout
            }
        ] = await Promise.all([
            Loaders.longso(longsoId),
            loadConfigDefault()
        ]);

        const printingConfig = groupPrintingConfig.printLayout
            ? { ...defaultPrintingConfig, ...groupPrintingConfig.printLayout }
            : defaultPrintingConfig;

        const { config: llsConfig } = await Loaders.liemLuatConfig(shortUID); // cấu hình liêm luật sớ
        if (!llsConfig) {
            throw new Error(`Không tìm thấy dữ liệu liêm luật của sớ ${name}-${lang} (${longsoId})`);
        }
        // Logger.debug('Load cấu hình liêm luật sớ', name, longsoId, shortUID, llsConfig);

        lslang = lang;
        lsname = name;
        // Logger.debug(`Build dữ liệu để render lòng sớ ${name} - ${lang} - ${longsoId} cho hộ gia đình ${hoGiaDinhId}`);
        const dataOfPlaceholders = await buildDataOfPlaceholders(
            name, lang, hoGiaDinhId, placeholders,
            { contentLayout, printingConfig },
            llsConfig, groupPrintingConfig, ngachCoDinh
        );
        // format lại cấu hình cell config runtime
        const cellsCfgRT = formatCellsCRT(cellsConfigRuntime, lang);
        const { dpi } = contentLayout;
        const printingConfigRT = {
            ...printingConfig,
            ...{
                width: common.mm2pixels(printingConfig.width, dpi),
                height: common.mm2pixels(printingConfig.height, dpi),
                top: common.mm2pixels(printingConfig.top, dpi),
                bottom: common.mm2pixels(printingConfig.bottom, dpi),
                left: common.mm2pixels(printingConfig.left, dpi),
                right: common.mm2pixels(printingConfig.right, dpi),
            }
        };
        // printingConfigRT.width = common.mm2pixels(printingConfigRT.width, dpi);
        // printingConfigRT.height = common.mm2pixels(printingConfigRT.height, dpi);
        // printingConfigRT.top = common.mm2pixels(printingConfigRT.top, dpi);
        // printingConfigRT.bottom = common.mm2pixels(printingConfigRT.bottom, dpi);
        // printingConfigRT.left = common.mm2pixels(printingConfigRT.left, dpi);
        // printingConfigRT.right = common.mm2pixels(printingConfigRT.right, dpi);

        Logger.debug(`lòng sớ ${lsname}-${lslang} ${longsoId} được render với cấu hình runtime`, printingConfigRT);

        // các thành viên của hộ gia đình
        const isTraditionWorship = ModelConsts.WORSHIP_KIND[0] === kind;
        const tagDSTC = isTraditionWorship ? Tags.CELL_PLACEHOLDER_DANH_SACH_TIN_CHU : Tags.CELL_PLACEHOLDER_MODERN_DANH_SACH_TIN_CHU;
        let membersOfFamily = dataOfPlaceholders[tagDSTC];
        const isSoKhoan = dataOfPlaceholders[Tags.CELL_PLACEHOLDER_HO_TEN_CON] !== undefined;
        if (isSoKhoan) {
            membersOfFamily = [dataOfPlaceholders[Tags.CELL_PLACEHOLDER_HO_TEN_CON]];
        } else if (!membersOfFamily && isTraditionWorship) {
            membersOfFamily = [dataOfPlaceholders[Tags.CELL_PLACEHOLDER_DANH_SACH_TIN_CHU_QUOC_NGU]];
        }
        if (!membersOfFamily || membersOfFamily.length === 0) {
            // Logger.debug('dataOfPlaceholders', dataOfPlaceholders);
            // Logger.debug('id, name, lang, kind, shortUID', longsoId, name, lang, kind, shortUID);
            throw new Error(`Không thể sinh lòng sớ ${lsname}-${lslang} (${longsoId}) do thiếu placeholder <danh sách tín chủ (quốc ngữ)> hoặc không phải sớ khoán`);
        }
        delete dataOfPlaceholders[tagDSTC];

        // tên riêng của mỗi thành viên dùng để kí tên vào lá sớ
        const tinChuSigns = []; // danh sách các tín chủ kí tên ở lá sớ
        if (isTraditionWorship) {
            if (membersOfFamily.length === 1) {
                const sign = dataOfPlaceholders[Tags.CELL_PLACEHOLDER_TEN_CHU_HO] || dataOfPlaceholders[Tags.CELL_PLACEHOLDER_TEN_CON_QUOC_NGU];
                tinChuSigns.push(sign);
            } else {
                const signatures = dataOfPlaceholders[Tags.CELL_PLACEHOLDER_PRIVATE_TC_SIGNATURES];
                signatures.forEach(sign => {
                    tinChuSigns.push(buildTenChuHo({ properName: { fullname: sign } }, llsConfig, lslang));
                });
            }
            delete dataOfPlaceholders[Tags.CELL_PLACEHOLDER_TEN_CHU_HO];
            delete dataOfPlaceholders[Tags.CELL_PLACEHOLDER_TEN_CON_QUOC_NGU];
        } else {
            // sinh mã HTML tương ứng cho mỗi thành viên hoặc cả hộ gia đình
            // sớ modern danh sách tín chủ là một string, mỗi người phân tách nhau bởi dấu (,)
            const people = membersOfFamily.split(',');
            membersOfFamily = [people];
        }
        // if (!isTraditionWorship) {
        // }
        const genCacLongso = membersOfFamily.map(async (tc, idx) => {
            const tinchu = tinChuSigns[idx];
            const placeholdersData = {
                ...dataOfPlaceholders,
                ...{
                    [tagDSTC]: isTraditionWorship ? tc : tc.join(','),
                    [Tags.CELL_PLACEHOLDER_TEN_CHU_HO]: tinchu,
                    [Tags.CELL_PLACEHOLDER_TEN_CON_QUOC_NGU]: tinchu,
                }
            };
            // hàm trả về một object { html, metaBundle } xem hàm constructHTML trong file template.js
            const lshtml = await engine.genLsHTML({
                template, longsoId, name, lang, kind, placeholders
            }, placeholdersData, cellsCfgRT, printingConfigRT, isPreview);
            return { lshtml, tinchu };
        });

        const cacLongsoGenerated = await Promise.all(genCacLongso);

        Logger.debug('==>', cacLongsoGenerated.length, 'lòng sớ được sinh ra');

        return {
            worships: cacLongsoGenerated, // CHÚ Ý:  mảng các HTML, điều này phụ thuộc tính chất và cấu hình mỗi loại lòng sớ và thông tin của mỗi hộ gia đình
            lsname,
            lslang
        };
    } catch (error) {
        error.lslang = lslang;
        error.lsname = lsname;
        error.lsid = longsoId;
        throw error;
    }
};

export default renderLongso;
