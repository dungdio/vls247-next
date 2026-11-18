/**
 * Common utilites
 */
import slice from 'lodash/slice';
import split from 'lodash/split';
import each from 'lodash/each';
import replace from 'lodash/replace';
import words from 'lodash/words';
import concat from 'lodash/concat';
import sum from 'lodash/sum';
import join from 'lodash/join';
import zip from 'lodash/zip';
import filter from 'lodash/filter';
import isPlainObject from 'lodash/isPlainObject';
import isArray from 'lodash/isArray';
import forOwn from 'lodash/forOwn';
import compact from 'lodash/compact';
import capitalize from 'lodash/capitalize';
import flattenDeep from 'lodash/flattenDeep';
import padStart from 'lodash/padStart';
import every from 'lodash/every';
// import padStart from 'lodash/padStart';
import isString from 'lodash/isString';
import * as cc from '../constants/common';
import Translator from '../translator/general';
import HashIds from 'hashids';

const moment = require('moment-timezone');
const spliddit = require('spliddit');

const amlichUtils = require('./amlich-aa98');

const licham = require('licham/dist/lib/lunar');

// const HashIds = require('hashids');

const { convertLunar2Solar, convertSolar2Lunar } = amlichUtils;

/**
 * Parse họ tên thành họ / tên đệm / tên riêng
 * 
 * @param {string} fullname tên riêng
 */
const parseProperNoun = (fullname) => {
    const parts = split(fullname.trim(), ' ');
    const len = parts.length;
    switch (len) {
        case 1:
            return [null, null, parts[0]];
        case 2:
            return [parts[0], null, parts[1]];
        case 3:
            return [parts[0], parts[1], parts[2]];
        case 4:
            // ví dụ 'Nguyễn Trần Khánh Vân' => ['Nguyễn Trần', 'Khánh', 'Vân']
            return [join(slice(parts, 0, 2), ' '), parts[2], parts[3]];
        default:
            // ví dụ 'Nguyễn Trần Thị Ái Nữ Khánh Vân' => ['Nguyễn Trần', 'Thị Ái Nữ Khánh', 'Vân']
            return [join(slice(parts, 0, 2), ' '), join(slice(parts, 2, len - 1), ' '), parts[len - 1]];
    }
};

/**
 * Build fullname từ cấu trúc `properName`
 * 
 * @param {*} properName object chứa { surname, midname, lastname}
 */
const properName2Fullname = properName => join(filter([properName.surname, properName.midname, properName.lastname]), ' ');

/**
 * Trả về năm hiện tại
 * 
 * @returns {number} năm hiện tại
 */
const currentYear = () => {
    const now = new Date();
    return now.getFullYear();
};


/**
 * Parse datetime sang object
 * 
 * @param {string} datetime 
 */
const parseDateTime = (datetime) => {
    const dateFmtSupported = [
        'D/M/YYYY', 'D-M-YYYY', 'D.M.YYYY', 'M/YYYY', 'M-YYYY', 'M.YYYY', 'M/YY', 'M-YY', 'M.YY'
    ];
    let result;
    each(dateFmtSupported, dateFmt => {
        const dateParsed = moment(datetime, dateFmt, true);
        if (dateParsed.isValid()) {
            result = dateParsed;
            return false;
        }
    });
    if (!result) {
        throw new Error(`"${datetime}" không đúng định dạng ngày tháng năm, thử lại theo một trong số các quy cách sau: ${join(dateFmtSupported, ', ')}`);
    }
    return result;
};


const parseVlsDate = dateStr => {
    if (dateStr) {
        const [year, month, day] = dateStr.split('-');
        if (year) {
            try {
                Number.parseInt(year, 10);
            } catch (error) {
                throw new Error('Năm phải là một số');
            }
        }
        if (month) {
            try {
                Number.parseInt(month, 10);
            } catch (error) {
                if (['cát', 'lương'].indexOf(month) < 0) throw new Error(`Giá trị của tháng không hợp lệ: ${month}`);
            }
        }
        if (day) {
            try {
                Number.parseInt(day, 10);
            } catch (error) {
                if (['kim', 'lương'].indexOf(day) < 0) throw new Error(`Giá trị của ngày không hợp lệ: ${day}`);
            }
        }
        return { day: day || null, month: month || null, year };
    }
};


/**
 * Chuyển đổi datetime từ object sang dạng người dùng đọc hiểu
 * 
 * @param {object} datetime 
 */
const dateTimeReadable = (datetime, dtFmt = 'DD/MM/YYYY') => moment(datetime).tz('Asia/Ho_Chi_Minh').format(dtFmt);


/**
 * Parse ngày cúng AL thành object {d,m,y}, xem mô tả ở class ThongTinCung
 * Các delimiter sử dụng trong chuỗi nhập phải đồng nhất và phải là một trong số các
 * kí tự sau `/`, `.`, `-`
 * 
 * Hàm trả về object như sau, các item có thể `null` do parse bị lỗi
 * ```
 * {
 *   d: 12, m: 3, y: 2017
 * }
 * ```
 * 
 * @param {string} ngayCung nhập theo quy cách ngày/tháng/năm, ví dụ _1/4/2018_
 */
const parseNgayCungAL = (ngayCung) => {
    const dmy = split(ngayCung, /[/\-.]/g, 3);
    const results = [null, null, null];
    each(dmy, (item, idx) => {
        let value = null;
        try {
            value = Number.parseInt(item.trim(), 10);
        } catch (error) {
            console.log('parse ngày cúng AL', error);
        }
        results[idx] = value;
    });
    const [dd, mm, yyyy] = results;
    // tuning kết quả
    if (dd && mm && yyyy) {
        return { d: dd, m: mm, y: yyyy };
    } else if (!dd && !mm && !yyyy) {
        throw new Error(`${ngayCung} => không parse được ngày tháng AL này`);
    } else if (!mm && !yyyy) {
        // có vẻ là người dùng muốn nhập năm
        if (dd < 1900) throw new Error('năm chỉ được tính từ 1900');
        return { y: dd };
    } else if (mm <= 12) {
        // có vẻ là người dùng muốn nhập ngày/tháng
        return { d: dd, m: mm };
    } else {
        // có vẻ là người dùng muốn nhập tháng/năm
        return { m: dd, y: mm };
    }
};


const canOfYear = (year) => {
    switch (year % 10) {
        case 0:
            return cc.CAN_CANH;
        case 1:
            return cc.CAN_TAN;
        case 2:
            return cc.CAN_NHAM;
        case 3:
            return cc.CAN_QUY;
        case 4:
            return cc.CAN_GIAP;
        case 5:
            return cc.CAN_AT;
        case 6:
            return cc.CAN_BINH;
        case 7:
            return cc.CAN_DINH;
        case 8:
            return cc.CAN_MAU;
        case 9:
        default:
            return cc.CAN_KY;
    }
};


const chiOfYear = (year) => {
    switch (year % 12) {
        case 0:
            return cc.CHI_THAN;
        case 1:
            return cc.CHI_DAU;
        case 2:
            return cc.CHI_TUAT;
        case 3:
            return cc.CHI_HOI;
        case 4:
            return cc.CHI_TI;
        case 5:
            return cc.CHI_SUU;
        case 6:
            return cc.CHI_DAN;
        case 7:
            return cc.CHI_MAO;
        case 8:
            return cc.CHI_THIN;
        case 9:
            return cc.CHI_TY;
        case 10:
            return cc.CHI_NGO;
        case 11:
        default:
            return cc.CHI_MUI;
    }
};


/**
 * Tính can-chi của năm
 * @param {number} year năm cần tính can-chi
 */
const canChiOfYear = (year) => `${canOfYear(year)} ${chiOfYear(year)}`;


/**
 * Tính sao cho tín chủ
 * Tham khảo http://www.phongthuy.tv/bang-tinh-sao-han-hang-nam-va-huong-dan-cac-tinh-cach-cung-giai-sao-han-tam-tai.html
 * 
 * @param {number} tuoiAL tuổi âm lịch
 * @param {boolean} isMale nam hay nữ
 */
const tinhSao = (tuoiAL, isMale = true) => {
    let sao;
    switch (tuoiAL % 9) {
        case 0:
            sao = isMale ? cc.SAO_MOC_DUC : cc.SAO_THUY_DIEU;
            break;
        case 1:
            sao = isMale ? cc.SAO_LA_HAU : cc.SAO_KE_DO;
            break;
        case 2:
            sao = isMale ? cc.SAO_THO_TU : cc.SAO_VAN_HON;
            break;
        case 3:
            sao = isMale ? cc.SAO_THUY_DIEU : cc.SAO_MOC_DUC;
            break;
        case 4:
            sao = isMale ? cc.SAO_THAI_BACH : cc.SAO_THAI_AM;
            break;
        case 5:
            sao = isMale ? cc.SAO_THAI_DUONG : cc.SAO_THO_TU;
            break;
        case 6:
            sao = isMale ? cc.SAO_VAN_HON : cc.SAO_LA_HAU;
            break;
        case 7:
            sao = isMale ? cc.SAO_KE_DO : cc.SAO_THAI_DUONG;
            break;
        case 8:
        default:
            sao = isMale ? cc.SAO_THAI_AM : cc.SAO_THAI_BACH;
            break;
    }
    if (tuoiAL > 0 && tuoiAL < 91) return sao;
    return null;
};


/**
 * Tính vận hạn cho tín chủ
 * Tham khảo http://www.phongthuy.tv/bang-tinh-sao-han-hang-nam-va-huong-dan-cac-tinh-cach-cung-giai-sao-han-tam-tai.html
 * 
 * @param {number} tuoiAL tuổi âm lịch
 * @param {boolean} isMale nam hay nữ
 */
const tinhVanHan = (tuoiAL, isMale = true) => {
    const remainder = tuoiAL % 8; // phần dư xác định vị sao
    const quotient = Math.floor(tuoiAL / 10); // phần nguyên xác định quy tắc chuyển sau chu kì 10 năm
    const whichOne = remainder + (9 - (quotient % 10)); // đảm bảo chọn được sao cứ sau mỗi chu kì 10 năm
    let han;
    switch (whichOne % 8) {
        case 0:
            han = isMale ? cc.HAN_DIA_VONG : cc.HAN_DIA_VONG;
            break;
        case 1:
            han = isMale ? cc.HAN_DIEM_VUONG : cc.HAN_THIEN_LA;
            break;
        case 2:
            han = isMale ? cc.HAN_HUYNH_TIEN : cc.HAN_TAN_TAN;
            break;
        case 3:
            han = isMale ? cc.HAN_TAM_KHEO : cc.HAN_THIEN_TINH;
            break;
        case 4:
            han = isMale ? cc.HAN_NGU_MO : cc.HAN_NGU_MO;
            break;
        case 5:
            han = isMale ? cc.HAN_THIEN_TINH : cc.HAN_TAM_KHEO;
            break;
        case 6:
            han = isMale ? cc.HAN_TAN_TAN : cc.HAN_HUYNH_TIEN;
            break;
        case 7:
        default:
            han = isMale ? cc.HAN_THIEN_LA : cc.HAN_DIEM_VUONG;
            break;
    }
    if (tuoiAL >= 10 && tuoiAL <= 88) return han;
    return null;
};


/**
 * Tính cung mệnh cho tín chủ
 * 
 * @param {number} yearBirth full year 4 chữ số
 * @param {boolean} isMale 
 */
const tinhCungMenh = (yearBirth, isMale = true) => {
    const a = Math.floor(yearBirth / 1000);
    const b = Math.floor((yearBirth - (1000 * a)) / 100);
    const c = Math.floor((yearBirth - ((1000 * a) + (100 * b))) / 10);
    const d = yearBirth - ((1000 * a) + (100 * b) + (10 * c));
    switch (sum([a, b, c, d]) % 9) {
        case 0:
            return isMale ? cc.CUNGMENH_KHON : cc.CUNGMENH_TON;
        case 1:
            return isMale ? cc.CUNGMENH_KHAM : cc.CUNGMENH_CANS;
        case 2:
            return isMale ? cc.CUNGMENH_LY : cc.CUNGMENH_CANF;
        case 3:
            return isMale ? cc.CUNGMENH_CANS : cc.CUNGMENH_DOAI;
        case 4:
            return isMale ? cc.CUNGMENH_DOAI : cc.CUNGMENH_CANS;
        case 5:
            return isMale ? cc.CUNGMENH_CANF : cc.CUNGMENH_LY;
        case 6:
            return isMale ? cc.CUNGMENH_KHON : cc.CUNGMENH_KHAM;
        case 7:
            return isMale ? cc.CUNGMENH_TON : cc.CUNGMENH_KHON;
        case 8:
        default:
            return isMale ? cc.CUNGMENH_CHAN : cc.CUNGMENH_CHAN;
    }
};


/**
 * Chuẩn hóa string về form NFC và thay thế tất cả các kí tự `white space` thành dấu cách (kí tự trắng)
 * 
 * @param {string} text đoạn text cần chuẩn hóa
 */
const nomalizeQuocNgu = (text) => replace(text.normalize(), /\s+/g, ' ');


/**
 * Chuẩn hóa chũ Nôm, văn bản Nôm gồm các chữ liền nhau không tách nhau bởi kí tự trắng nào
 * 
 * @param {string} text đoạn text cần chuẩn hóa
 */
const nomalizeNom = (text) => replace(text.normalize(), /\s+/g, '');


/**
 * RAM chiếm giữ bởi `obj`
 * 
 * @param {*} obj 
 */
function memorySizeOf(obj) {
    let bytes = 0;

    function sizeOf(obj) {
        if (obj !== null && obj !== undefined) {
            switch (typeof obj) {
                case 'number':
                    bytes += 8;
                    break;
                case 'string':
                    bytes += obj.length * 2;
                    break;
                case 'boolean':
                    bytes += 4;
                    break;
                default:
                case 'object': // eslint-disable-line
                    const objClass = Object.prototype.toString.call(obj).slice(8, -1); // eslint-disable-line
                    if (objClass === 'Object' || objClass === 'Array') {
                        for (const key in obj) { // eslint-disable-line
                            if (obj.hasOwnProperty(key)) sizeOf(obj[key]); // eslint-disable-line
                        }
                    } else bytes += obj.toString().length * 2;
                    break;
            }
        }
        return bytes;
    }

    function formatByteSize(bytes) {
        if (bytes < 1024) return `${bytes} bytes`;
        else if (bytes < 1048576) return `${(bytes / 1024).toFixed(3)} KiB`;
        else if (bytes < 1073741824) return `${(bytes / 1048576).toFixed(3)} MiB`;
        return `${(bytes / 1073741824).toFixed(3)} GiB`;
    }

    return formatByteSize(sizeOf(obj));
}


/**
 * Tách từ theo phương pháp ngram
 * 
 * @param {array} words mảng các từ đơn âm tiết
 * @param {number} ngram mặc định là 3
 */
const ngramByWord = (words, ngram = 3) => {
    const wordsPad = concat(words, '');
    const shiftArr = [];
    for (let i = 0; i < ngram; i++) {
        shiftArr.push(slice(wordsPad, i, (i - ngram)));
    }
    const bow = [];
    each(zip(...shiftArr), group => {
        bow.push(join(group, ' '));
    });
    return bow;
};


/**
 * Segment đoạn văn bản theo phương pháp ngram, kết quả trả về list các từ được sắp xếp
 * theo số lượng âm tiết giảm dần.
 * 
 * @param {*} text văn bản cần segmentation
 * @param {*} end cận trên, mặc định là 3
 * @param {*} start cận dưới, mặc định là 1, không thể truyền giá trị bé hơn 1
 */
const segmentText = (text, end = 3, start = 1) => {
    let bow = [];
    const _words = words(text);
    for (let i = end; i >= start; i--) {
        bow = concat(bow, ngramByWord(_words, i));
    }
    return bow;
};


/**
 * Segment văn bản theo phương pháp ngram.
 * 
 * @param {string} text văn bản cần segment
 * @param {number} n mặc định là 2
 */
const ngram = (text, n = 2) => {
    const _words = words(text);
    return ngramByWord(_words, n);
};


/**
 * Chuyền tất cả các property của `obj` từ `null` sang `'null'`, hàm dùng hỗ trợ cho Swagger 2.0
 * 
 * @param {*} obj 
 */
const null2string = (obj) => {
    let func = each;
    if (isPlainObject(obj)) func = forOwn;
    func(obj, (v, k) => {
        if (v === null) {
            obj[k] = 'null';
        } else if (isArray(v) || isPlainObject(v)) {
            null2string(v);
        }
    });
};


/**
 * Chuyển các property `'null'` (string) của `obj` sang `null`, hàm này hỗ trợ cho Swagger 2.0
 * 
 * @param {*} obj 
 */
const string2null = (obj) => {
    let func = each;
    if (isPlainObject(obj)) func = forOwn;
    func(obj, (v, k) => {
        if (v === 'null') {
            obj[k] = null;
        } else if (isArray(v) || isPlainObject(v)) {
            string2null(v);
        }
    });
};

/**
 * Biến chữ cái đầu của từ thành chữ viết Hoa. Hàm giữ nguyên kiểu dữ liêu truyền vào
 * nếu truyền vào là mảng các kí tự thì hàm trả về mảng các kí tự đã được viết Hoa chữ
 * cái đầu, nếu truyền vào là một string thì hàm trả về một string mà mỗi từ trong string
 * được viết Hoa chữ cái đầu.
 * 
 * @param {*} text string | array, mảng các từ
 */
const capitalizeText = (text) => {
    let result = text;
    if (result) {
        const isStr = isString(result);
        if (isStr) result = words(result);
        for (let i = 0; i < result.length; i++) {
            result[i] = capitalize(result[i]);
        }
        if (isStr) result = join(result, ' ');
    }
    return result;
};

/**
 * convert tên từ db sang string
 * @param {object} tenNom: mảng của mảng [[{nom, qn}]]
 */
export const convertTen = (tenNom = []) =>
    compact(flattenDeep(tenNom))
        .reduce(({ nom, qn }, chuCai) =>
            ({
                nom: `${nom}${chuCai.nom || ''}`,
                qn: `${qn ? `${qn} ` : ''}${capitalizeText(chuCai.qn || '')}`
            }), { nom: '', qn: '' });

export const getTenQuocNgu = (tenNom) => convertTen(tenNom).qn;
/**
 * Dùng cho lời cầu, pháp danh
 * @param {array} text mảng các tuple [qn,nom,]
 */
export const convertTranlatedText = (text = []) =>
    compact(text).reduce(({ nom, qn }, [txtQn, txtNom]) => ({
        nom: `${nom}${txtNom}`,
        qn: `${qn ? `${qn} ` : ''}${txtQn}`,
    }), { qn: '', nom: '' });

export const getDataNgay = (ngayNom) => {
    const [year, month, day] = Object.values(ngayNom);
    return ((year && month && day) ? `${year.name}-${padStart(month.name, 2, '0')}-${padStart(day.name, 2, '0')}` : null);
};

export const getTienMa = (tienMa) => {
    const { tenMa, donviMa, amount } = tienMa;
    return {
        tenMa: tenMa ? tenMa._id : undefined, // nếu lỗi tenMa=null thường do từ điển tên mã đã được update làm thay đổi ObjectId
        donviMa: donviMa ? donviMa._id : undefined,
        amount: amount ? amount.name : 0
    };
};

export const getKinhTung = (kinh) => {
    const { kinhTriTung, amount } = kinh;
    return {
        kinhTriTung: kinhTriTung ? kinhTriTung._id : undefined, // kinhTriTung=null là do từ điển được update làm thay đổi ObjectId
        amount: amount ? amount.name : 0
    };
};
/**
 * Lọc oid của địa chỉ
 * @param {object} diaChi 
 */
export const convertDiaChi = (diaChi) => {
    const convertToTerm = (item) => {
        const qnTerm = [];
        const nomTerm = [];
        (item || []).forEach(({ qn, nom }) => {
            qnTerm.push(qn || null);
            nomTerm.push(nom || null);
        });
        return {
            qn: compact(qnTerm).join(' '),
            nom: compact(nomTerm).join('')
        };
    };
    const result = [];
    (diaChi || []).forEach(({ areaUnit, location, dvhcFound }) => {
        const { qn: auQn, nom: auNom } = convertToTerm(areaUnit);
        const { qn: dcQn, nom: dcNom } = convertToTerm(location);
        result.push({
            dvhc: auQn,
            dvhcNom: auNom,
            diaChi: dcQn,
            diaChiNom: dcNom
        });
    });
    return result;
};

/**
 * Hàm chuyển 1 object data thành 1 chuỗi
 * @param {object} addressData : mảng [{ areaUnit, location }]
 *  areaUnit: mảng { qn, nom }
 *  location: mảng { qn, nom }
 */
export const convertAddress = (addressData) =>
    addressData.reduce((result, address, idx) => {
        const { areaUnit, location } = address;
        if (areaUnit) {
            areaUnit.forEach((t) => {
                const { qn, nom } = t;
                result.qn = `${result.qn ? `${result.qn} ` : ''}${qn}`;
                result.nom = `${result.nom}${nom}`;
            });
        }
        if (location) {
            location.forEach((t) => {
                const { qn, nom } = t;
                result.qn = `${result.qn ? `${result.qn} ` : ''}${qn}`;
                result.nom = `${result.nom}${nom}`;
            });
            if (idx < addressData.length - 1) {
                result.qn = `${result.qn}, `;
            }
        }
        return result;
    }, { qn: '', nom: '', });

export const convertModernAddress = (addressData = []) =>
    addressData.reverse().reduce((result, address, idx) => {
        const { areaUnit, location } = address;
        if (location) {
            location.forEach((t) => {
                const { qn } = t;
                result = ` ${result} ${qn}`;
            });
            if (idx < addressData.length - 1) {
                result = `${result}, `;
            }
        }
        if (areaUnit) {
            areaUnit.forEach((t) => {
                const { qn } = t;
                result = ` ${result} ${qn}`;
            });
        }
        return result;
    }, '');

/**
 * Split chữ Hán và Nôm thành các kí tự (xử lý luôn vấn đề surrogate pairs)
 * @param {string} text 
 */
const splitNomText = (text) => spliddit(text);


/**
 * Trả về true nếu text hoàn toàn chứa các kí tự thuộc các block CJKV
 * 
 * @param {string} text
 */
const isCJKV = text => {
    if (text) {
        const chars = [...text];
        return every(chars.map(c => c.charCodeAt()).map(code => (code >= 0x2e80 && code <= 0x9fff) || (code >= 0x20000 && code <= 0x2ffff)));
    }
    return false;
};

/**
 * Hàm words('樂隆quân') => '樂隆quân' => không mong muốn
 * 
 * Mong muốn '樂隆quân' => ['樂', '隆', 'quân'] => lý do có hàm này
 * 
 * @param {string} text
 */
const breakWords = text => {
    if (text) {
        const bow = [];
        const chars = [...text];
        let buff = [];
        for (let i = 0; i < chars.length; i++) {
            const c = chars[i];
            const code = c.charCodeAt();
            if (code === 0x20 || (code >= 0x2e80 && code <= 0x9fff) || (code >= 0x20000 && code <= 0x2ffff)) {
                if (buff.length) {
                    bow.push(buff.join(''));
                    buff = [];
                }
                if (code !== 0x20) bow.push(c);
            } else {
                buff.push(c);
            }
        }
        if (buff.length) {
            bow.push(buff.join(''));
        }
        return bow;
    }
    return [text];
};

/**
 * Chuyển đổi ngày tháng âm lịch sang dương lịch
 * 
 * @param {number} nam 
 * @param {number} thang 
 * @param {number} ngay 
 * @param {boolean} nhuan 
 */
const convertAmLich2DuongLich = (nam, thang, ngay, nhuan = false) => {
    const [day, month, year] = convertLunar2Solar(ngay, thang, nam, nhuan, 7.0);
    return { day, month, year };
};

const convertDuongLich2AmLich = (ngay, thang, nam) => {
    const [day, month, year, leap] = convertSolar2Lunar(ngay, thang, nam, 7.0);
    return {
        day, month, year, leap
    };
};

/**
 * Chuyển đổi ngày tháng năm dương lịch sang âm lịch tương ứng
 * 
 * @param {Date} date 
 */
const convertDL2AL = date => {
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate();
    return convertDuongLich2AmLich(day, month, year);
};

/**
 * Dự đoán mùa tương ứng với ngày/tháng/năm âm lịch
 * 
 * @param {number} nam 
 * @param {number} thang 
 * @param {number} ngay 
 * @param {boolean} nhuan 
 */
const detectSeason = (nam, thang, ngay, nhuan = false) => {
    const { day, month, year } = convertAmLich2DuongLich(nam, thang, ngay, nhuan);
    const tk = licham.getTietKhi(licham.jdn(day, month, year)).toLowerCase();
    switch (tk) {
        case 'lập xuân':
        case 'vũ thủy':
        case 'kinh trập':
        case 'xuân phân':
        case 'thanh minh':
        case 'cốc vũ':
            return cc.MUA_XUAN;
        case 'lập hạ':
        case 'tiểu mãn':
        case 'mang chủng':
        case 'hạ chí':
        case 'tiểu thử':
        case 'đại thử':
            return cc.MUA_HA;
        case 'lập thu':
        case 'xử thử':
        case 'bạch lộ':
        case 'thu phân':
        case 'hàn lộ':
        case 'sương giáng':
            return cc.MUA_THU;
        case 'lập đông':
        case 'tiểu tuyết':
        case 'đại tuyết':
        case 'đông chí':
        case 'tiểu hàn':
        case 'đại hàn':
            return cc.MUA_DONG;
        default:
            return cc.MUA_DUONG;
    }
};

/**
 * Quy đổi milimeters sang inches
 * 
 * @param {*} amount string hoặc number
 */
const mm2inches = (amount) => 0.0393700787 * Number.parseFloat(amount);

/**
 * Chuyển đổi từ inches sang milimeters
 * 
 * @param {*} amount string hoặc number
 */
const inches2mm = (amount) => Number.parseFloat(amount) * 25.4;

/**
 * Quy đổi milimeters sang pixels
 * 
 * @param {*} amount string hoặc number
 * @param {number} dpi dot per inches của browser
 */
const mm2pixels = (amount, dpi) => mm2inches(amount) * dpi;

/**
 * Quy đổi từ pixel sang milimeters
 * 
 * @param {number} pixcel số pixel muốn chuyển đổi
 * @param {number} dpi dot per inch, phải là số dương khác 0
 */
const pixel2mm = (pixcel, dpi) => inches2mm(pixcel / dpi);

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
 * - _taoquanOthers_ - Tào quan Others
 * 
 * @param {*} whichOnes object chứa 0 hoặc nhiều flag đánh dấu _sub-dictionary_ bị thay đổi dữ liệu
 */
const notifyDicsChanged = whichOnes => {
    Translator.instance.noticeSubDictChanged(whichOnes);
};

function escapeRegExp(text) {
    return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
}

/**
 * Sinh mã UId cho mỗi lòng sớ dựa theo nội dung của lòng sớ
 * Ví dụ kết quả của lòng sớ `ABC` sẽ có UId là `0MWuQS1`
 * 
 * @param {string} name tên lòng sớ
 * @param {string} lang ngôn ngữ lòng sớ qn | nôm | songngu
 * @param {string} text nội dung của lòng sớ
 * @param {number} blockSize kích thước block, giá trị càng cao thì mã UId sinh ra càng ngắn
 */
export const worshipShortUId = (name, lang, text, blockSize = 2048) => {
    // data phải là một mảng các số nguyên
    const simpleHash = (data, nBucket = 97) => {
        // nBucket phải là một số nguyên tố để giảm thiểu xung đột
        let hashCode = data.length % nBucket;
        for (let k = 0; k < data.length; k++) {
            hashCode = (hashCode + data[k]) % nBucket;
        }
        return hashCode;
    };
    const hashid = new HashIds(`${name}${lang}`, 5);
    const charCodes = [...(text.replace(/\s+/g, ''))].map(c => c.charCodeAt(0));
    const blocksCount = Math.round((charCodes.length / blockSize) + 0.5);
    const blocksHash = [];
    for (let i = 0; i < blocksCount; i++) {
        blocksHash.push(simpleHash(charCodes.slice(i * blockSize, (i + 1) * blockSize)));
    }
    return hashid.encode(blocksHash);
};

export default {
    segmentText,
    ngram,
    ngramByWord,
    nomalizeQuocNgu,
    nomalizeNom,
    parseProperNoun,
    properName2Fullname,
    currentYear,
    parseDateTime,
    dateTimeReadable,
    parseNgayCungAL,
    canChiOfYear,
    tinhSao,
    tinhVanHan,
    tinhCungMenh,
    memorySizeOf,
    string2null,
    null2string,
    splitNomText,
    convertAmLich2DuongLich,
    convertDuongLich2AmLich,
    convertDL2AL,
    detectSeason,
    capitalizeText,
    mm2inches,
    mm2pixels,
    pixel2mm,
    notifyDicsChanged,
    escapeRegExp,
    parseVlsDate,
    isCJKV,
    breakWords
};
