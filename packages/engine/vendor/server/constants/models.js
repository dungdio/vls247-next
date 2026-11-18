/**
 * Các giá trị constant dùng trong models
 */
// import _ from 'lodash';
import zipObject from 'lodash/zipObject';
import pickBy from 'lodash/pickBy';
import values from 'lodash/values';
import * as common from './common';
import * as PlaceholderTags from '../vlstpl_engine/constant';


/**
 * 10 can, không đổi thứ tự các item để build chính xác danh sách thập lục hoa giáp
 */
const ALL_CAN = [
    common.CAN_GIAP,
    common.CAN_AT,
    common.CAN_BINH,
    common.CAN_DINH,
    common.CAN_MAU,
    common.CAN_KY,
    common.CAN_CANH,
    common.CAN_TAN,
    common.CAN_NHAM,
    common.CAN_QUY,
];


/**
 * 12 chi, không đổi thứ tự các item để build chính xác danh sách thập lục hoa giáp
 */
const ALL_CHI = [
    common.CHI_TI,
    common.CHI_SUU,
    common.CHI_DAN,
    common.CHI_MAO,
    common.CHI_THIN,
    common.CHI_TY,
    common.CHI_NGO,
    common.CHI_MUI,
    common.CHI_THAN,
    common.CHI_DAU,
    common.CHI_TUAT,
    common.CHI_HOI,
];


/**
 * Mảng quy định tên giờ theo hành canh, ví dụ: tí, sửu, dần, mão, ...
 */
const LUNAR_HOURS = [
    common.CHI_TI,
    common.CHI_SUU,
    common.CHI_DAN,
    common.CHI_MAO,
    common.CHI_THIN,
    common.CHI_TY,
    common.CHI_NGO,
    common.CHI_MUI,
    common.CHI_THAN,
    common.CHI_DAU,
    common.CHI_TUAT,
    common.CHI_HOI,
    'cát',
    'lương'
];


const LUNAR_HOURS_NOM = [
    common.CHI_TI_NOM,
    common.CHI_SUU_NOM,
    common.CHI_DAN_NOM,
    common.CHI_MAO_NOM,
    common.CHI_THIN_NOM,
    common.CHI_TY_NOM,
    common.CHI_NGO_NOM,
    common.CHI_MUI_NOM,
    common.CHI_THAN_NOM,
    common.CHI_DAU_NOM,
    common.CHI_TUAT_NOM,
    common.CHI_HOI_NOM,
    '吉',
    '良'
];


/** tra cứu chữ Nôm của giờ âm lịch */
const LOOKUP_TABLE_LUNAR_HOURS = zipObject(LUNAR_HOURS, LUNAR_HOURS_NOM);

/** tra cứu chữ Nôm của Can */
const LOOKUP_TABLE_CAN = zipObject(
    [
        common.CAN_CANH,
        common.CAN_TAN,
        common.CAN_NHAM,
        common.CAN_QUY,
        common.CAN_GIAP,
        common.CAN_AT,
        common.CAN_BINH,
        common.CAN_DINH,
        common.CAN_MAU,
        common.CAN_KY
    ],
    [
        common.CAN_CANH_NOM,
        common.CAN_TAN_NOM,
        common.CAN_NHAM_NOM,
        common.CAN_QUY_NOM,
        common.CAN_GIAP_NOM,
        common.CAN_AT_NOM,
        common.CAN_BINH_NOM,
        common.CAN_DINH_NOM,
        common.CAN_MAU_NOM,
        common.CAN_KY_NOM
    ]
);

/** tra cứu chữ Nôm của Chi */
const LOOKUP_TABLE_CHI = zipObject(
    [
        common.CHI_TI,
        common.CHI_SUU,
        common.CHI_DAN,
        common.CHI_MAO,
        common.CHI_THIN,
        common.CHI_TY,
        common.CHI_NGO,
        common.CHI_MUI,
        common.CHI_THAN,
        common.CHI_DAU,
        common.CHI_TUAT,
        common.CHI_HOI
    ],
    [
        common.CHI_TI_NOM,
        common.CHI_SUU_NOM,
        common.CHI_DAN_NOM,
        common.CHI_MAO_NOM,
        common.CHI_THIN_NOM,
        common.CHI_TY_NOM,
        common.CHI_NGO_NOM,
        common.CHI_MUI_NOM,
        common.CHI_THAN_NOM,
        common.CHI_DAU_NOM,
        common.CHI_TUAT_NOM,
        common.CHI_HOI_NOM
    ]
);

/** tra cứu chữ Nôm của Tháng */
const LOOKUP_TABLE_MONTH = zipObject(
    [
        common.THANG_1,
        common.THANG_2,
        common.THANG_3,
        common.THANG_4,
        common.THANG_5,
        common.THANG_6,
        common.THANG_7,
        common.THANG_8,
        common.THANG_9,
        common.THANG_10,
        common.THANG_11,
        common.THANG_12,
        common.THANG_BAN,
        common.THANG_KIM,
        common.THANG_CAT,
        common.THANG_MUOI,
        common.THANG_DUONG,
    ],
    [
        common.THANG_1_NOM,
        common.THANG_2_NOM,
        common.THANG_3_NOM,
        common.THANG_4_NOM,
        common.THANG_5_NOM,
        common.THANG_6_NOM,
        common.THANG_7_NOM,
        common.THANG_8_NOM,
        common.THANG_9_NOM,
        common.THANG_10_NOM,
        common.THANG_11_NOM,
        common.THANG_12_NOM,
        common.THANG_BAN_NOM,
        common.THANG_KIM_NOM,
        common.THANG_CAT_NOM,
        common.THANG_MUOI_NOM,
        common.THANG_DUONG_NOM,
    ]
);

/** tra cứu chữ Nôm của Ngày */
const LOOKUP_TABLE_DAY = zipObject(
    [
        common.NGAY_1,
        common.NGAY_2,
        common.NGAY_3,
        common.NGAY_4,
        common.NGAY_5,
        common.NGAY_6,
        common.NGAY_7,
        common.NGAY_8,
        common.NGAY_9,
        common.NGAY_10,
        common.NGAY_11,
        common.NGAY_12,
        common.NGAY_13,
        common.NGAY_14,
        common.NGAY_15,
        common.NGAY_16,
        common.NGAY_17,
        common.NGAY_18,
        common.NGAY_19,
        common.NGAY_20,
        common.NGAY_21,
        common.NGAY_22,
        common.NGAY_23,
        common.NGAY_24,
        common.NGAY_25,
        common.NGAY_26,
        common.NGAY_27,
        common.NGAY_28,
        common.NGAY_29,
        common.NGAY_30,
        common.NGAY_KIM,
        common.NGAY_CAT,
        common.NGAY_MUOI,
        common.NGAY_DUONG,
    ],
    [
        common.NGAY_1_NOM,
        common.NGAY_2_NOM,
        common.NGAY_3_NOM,
        common.NGAY_4_NOM,
        common.NGAY_5_NOM,
        common.NGAY_6_NOM,
        common.NGAY_7_NOM,
        common.NGAY_8_NOM,
        common.NGAY_9_NOM,
        common.NGAY_10_NOM,
        common.NGAY_11_NOM,
        common.NGAY_12_NOM,
        common.NGAY_13_NOM,
        common.NGAY_14_NOM,
        common.NGAY_15_NOM,
        common.NGAY_16_NOM,
        common.NGAY_17_NOM,
        common.NGAY_18_NOM,
        common.NGAY_19_NOM,
        common.NGAY_20_NOM,
        common.NGAY_21_NOM,
        common.NGAY_22_NOM,
        common.NGAY_23_NOM,
        common.NGAY_24_NOM,
        common.NGAY_25_NOM,
        common.NGAY_26_NOM,
        common.NGAY_27_NOM,
        common.NGAY_28_NOM,
        common.NGAY_29_NOM,
        common.NGAY_30_NOM,
        common.NGAY_KIM_NOM,
        common.NGAY_CAT_NOM,
        common.NGAY_MUOI_NOM,
        common.NGAY_DUONG_NOM,
    ]
);

/** tra cứu chữ Nôm của Mùa */
const LOOKUP_TABLE_SEASON = zipObject(
    [
        common.MUA_XUAN,
        common.MUA_HA,
        common.MUA_THU,
        common.MUA_DONG,
        common.MUA_DUONG,
    ],
    [
        common.MUA_XUAN_NOM,
        common.MUA_HA_NOM,
        common.MUA_THU_NOM,
        common.MUA_DONG_NOM,
        common.MUA_DUONG_NOM,
    ]
);

/** tra cứu bảng chữ Nôm bàng động */
const LOOKUP_TABLE_BANG_DONG = zipObject(
    [
        common.TINCHU_BANG,
        common.TINCHU_DONG,
    ],
    [
        common.TINCHU_BANG_NOM,
        common.TINCHU_DONG_NOM
    ]
);

/** tra cứu chữ Nôm của số đếm (từ 1 - 10 và bách) */
const LOOKUP_TABLE_NUMERIC = zipObject(
    [
        common.NUMBER_1,
        common.NUMBER_2,
        common.NUMBER_3,
        common.NUMBER_4,
        common.NUMBER_5,
        common.NUMBER_6,
        common.NUMBER_7,
        common.NUMBER_8,
        common.NUMBER_9,
        common.NUMBER_10,
        common.NUMBER_BACH,
        common.NUMBER_VAN,
        `${common.NUMBER_10} ${common.NUMBER_BACH}`,
    ],
    [
        common.NUMBER_1_NOM,
        common.NUMBER_2_NOM,
        common.NUMBER_3_NOM,
        common.NUMBER_4_NOM,
        common.NUMBER_5_NOM,
        common.NUMBER_6_NOM,
        common.NUMBER_7_NOM,
        common.NUMBER_8_NOM,
        common.NUMBER_9_NOM,
        common.NUMBER_10_NOM,
        common.NUMBER_BACH_NOM,
        common.NUMBER_VAN_NOM,
        `${common.NUMBER_10_NOM}${common.NUMBER_BACH_NOM}`,
    ]
);


/**
 * Ngôn ngữ của lòng sớ: qn, nom, songngu
 */
const LONG_SO_LANGUAGE = ['qn', 'nom', 'songngu'];


/**
 * Danh sách các placeholder dùng trong lòng sớ
 * các placeholder tham chiếu từ vlstpl_engine/constants.js
 */
// const LONG_SO_PLACEHOLDERS = [
//     PlaceholderTags.CELL_PLACEHOLDER_AN_TANG_CHINH_TIEN,
//     PlaceholderTags.CELL_PLACEHOLDER_CAN_NAMCUNG,
//     PlaceholderTags.CELL_PLACEHOLDER_CHI_NAMCUNG,
//     PlaceholderTags.CELL_PLACEHOLDER_CUNG,
//     PlaceholderTags.CELL_PLACEHOLDER_DANH_SACH_CHINH_TIEN,
//     PlaceholderTags.CELL_PLACEHOLDER_DANH_SACH_GIA_TIEN,
//     PlaceholderTags.CELL_PLACEHOLDER_DANH_SACH_TIN_CHU,
//     PlaceholderTags.CELL_PLACEHOLDER_DIACHI,
//     PlaceholderTags.CELL_PLACEHOLDER_DONG_BANG_LAM,
//     PlaceholderTags.CELL_PLACEHOLDER_GIO_MAT_CHINH_TIEN,
//     PlaceholderTags.CELL_PLACEHOLDER_HAN,
//     PlaceholderTags.CELL_PLACEHOLDER_HO_CUNG,
//     PlaceholderTags.CELL_PLACEHOLDER_HUONG_THO,
//     PlaceholderTags.CELL_PLACEHOLDER_KINH_TRI_TUNG,
//     PlaceholderTags.CELL_PLACEHOLDER_LOAI_THAY_CUNG,
//     PlaceholderTags.CELL_PLACEHOLDER_LOI_CAU,
//     PlaceholderTags.CELL_PLACEHOLDER_MUACUNG,
//     PlaceholderTags.CELL_PLACEHOLDER_NAM_MAT_CHINH_TIEN,
//     PlaceholderTags.CELL_PLACEHOLDER_NAM_SINH_CHINH_TIEN,
//     PlaceholderTags.CELL_PLACEHOLDER_NGAY_MAT_CHINH_TIEN,
//     PlaceholderTags.CELL_PLACEHOLDER_NGAYCUNG,
//     PlaceholderTags.CELL_PLACEHOLDER_NOICUNG,
//     PlaceholderTags.CELL_PLACEHOLDER_PHAP_DANH,
//     PlaceholderTags.CELL_PLACEHOLDER_SAO,
//     PlaceholderTags.CELL_PLACEHOLDER_TEN_CHU_HO,
//     PlaceholderTags.CELL_PLACEHOLDER_TEN_SO,
//     PlaceholderTags.CELL_PLACEHOLDER_THANG_MAT_CHINH_TIEN,
//     PlaceholderTags.CELL_PLACEHOLDER_THANGCUNG,
//     PlaceholderTags.CELL_PLACEHOLDER_TUANCUNG,
//     PlaceholderTags.CELL_PLACEHOLDER_TUOI_CHINH_TIEN,
//     PlaceholderTags.CELL_PLACEHOLDER_HANH_KHIEN_NAM_NAY,
//     PlaceholderTags.CELL_PLACEHOLDER_HANH_BINH_NAM_NAY,
//     PlaceholderTags.CELL_PLACEHOLDER_PHAN_QUAN_NAM_NAY,
//     PlaceholderTags.CELL_PLACEHOLDER_HANH_KHIEN_NAM_TRUOC,
//     PlaceholderTags.CELL_PLACEHOLDER_HANH_BINH_NAM_TRUOC,
//     PlaceholderTags.CELL_PLACEHOLDER_PHAN_QUAN_NAM_TRUOC,
//     PlaceholderTags.CELL_PLACEHOLDER_CAN_CHI_NAM_NAY,
//     PlaceholderTags.CELL_PLACEHOLDER_CAN_CHI_NAM_TRUOC,
//     PlaceholderTags.CELL_PLACEHOLDER_HO_GIA_CHU,
//     PlaceholderTags.CELL_PLACEHOLDER_HO_TEN_CHA,
//     PlaceholderTags.CELL_PLACEHOLDER_HO_TEN_ME,
//     PlaceholderTags.CELL_PLACEHOLDER_HO_TEN_CON,
//     PlaceholderTags.CELL_PLACEHOLDER_TIEN_MA,
//     PlaceholderTags.CELL_PLACEHOLDER_XUNG_HO_CHINH_TIEN,
//     PlaceholderTags.CELL_PLACEHOLDER_NGUOI_DUNG_CUNG,
//     PlaceholderTags.CELL_PLACEHOLDER_XUNG_HO_THO,
//     PlaceholderTags.CELL_PLACEHOLDER_XUNG_HO_CHINH_TIEN_QUOC_NGU, 
//     PlaceholderTags.CELL_PLACEHOLDER_TEN_CHINH_TIEN_QUOC_NGU,
//     PlaceholderTags.CELL_PLACEHOLDER_PHAP_DANH_NGUOI_CUNG,
//     PlaceholderTags.CELL_PLACEHOLDER_TEN_THAY_CUNG,
//     PlaceholderTags.CELL_PLACEHOLDER_NAM_SINH_CON,
//     PlaceholderTags.CELL_PLACEHOLDER_THANG_SINH_CON,
//     PlaceholderTags.CELL_PLACEHOLDER_NGAY_SINH_CON,
//     PlaceholderTags.CELL_PLACEHOLDER_TUOI_AM_CON,
//     PlaceholderTags.CELL_PLACEHOLDER_GIOI_TINH_CON,
//     PlaceholderTags.CELL_PLACEHOLDER_TEN_CON_QUOC_NGU,
//     PlaceholderTags.CELL_PLACEHOLDER_HO_TEN_CHA_ME,
//     PlaceholderTags.CELL_PLACEHOLDER_PHAP_DANH_CON,
//     PlaceholderTags.CELL_PLACEHOLDER_TUOI_CHUOC_CON,
//     PlaceholderTags.CELL_PLACEHOLDER_NAM_SINH_TIN_CHU,
//     PlaceholderTags.CELL_PLACEHOLDER_NAM_SINH_CHU_HO,
//     PlaceholderTags.CELL_PLACEHOLDER_TAO_QUAN_KINH,
//     PlaceholderTags.CELL_PLACEHOLDER_TAO_QUAN_TIEN,
//     PlaceholderTags.CELL_PLACEHOLDER_TAO_QUAN_QUAN_CAI_BAN_MENH,
//     PlaceholderTags.CELL_PLACEHOLDER_TAO_QUAN_KHO,
//     PlaceholderTags.CELL_PLACEHOLDER_QUAN_COI_KHO,
//     PlaceholderTags.CELL_PLACEHOLDER_NAM_CUNG,
//     PlaceholderTags.CELL_PLACEHOLDER_TAO_QUAN_QUOC,
//     PlaceholderTags.CELL_PLACEHOLDER_TAO_QUAN_CHAU,
//     PlaceholderTags.CELL_PLACEHOLDER_BAT_QUAI_TIN_CHU,
//     PlaceholderTags.CELL_PLACEHOLDER_TAO_QUAN_TRUNG_THIEN_TINH_CHUA,
//     PlaceholderTags.CELL_PLACEHOLDER_TUOI_AM_TIN_CHU,
//     PlaceholderTags.CELL_PLACEHOLDER_NGACH_SO_TU_DONG,
//     PlaceholderTags.CELL_PLACEHOLDER_NGACH_SO_MAC_DINH,
//     PlaceholderTags.CELL_PLACEHOLDER_NGACH_SO_RIENG,
//     PlaceholderTags.CELL_PLACEHOLDER_PHAT_TRUJ,
//     PlaceholderTags.CELL_PLACEHOLDER_PHAT_TRUS,
//     PlaceholderTags.CELL_PLACEHOLDER_SU_GIA_CONG_TAO,
//     PlaceholderTags.CELL_PLACEHOLDER_DANH_SACH_DUONG_SO_DUONG,
//     PlaceholderTags.CELL_PLACEHOLDER_DANH_SACH_DUONG_SO_AM,
//     PlaceholderTags.CELL_PLACEHOLDER_KIM_DONG_NGOC_NU,
// ];
const LONG_SO_PLACEHOLDERS = values(pickBy(PlaceholderTags, (value, key) => key.startsWith('CELL_PLACEHOLDER_')));

/**
 * Các loại ngạch sớ: chính, riêng, đầu sớ, cố định
 */
const NGACH_SO_KIND = ['chính', 'riêng', 'đầu sớ', 'cố định'];


/**
 * Phân loại sao: xấu, không xấu
 */
const SAO_KIND = ['xấu', 'không xấu'];


/**
 * Phân loại xưng hô: tín chủ, gia tiên
 */
const XUNG_HO_KIND = ['tín chủ', 'gia tiên'];


/**
 * Phân loại dữ liệu nguyên bản (`seal`) hay dữ liệu do người dùng tạo ra (`customize`), ngoài
 * ra có thêm loại `null` là loại dữ liệu không phải 2 loại trên, tuy nhiên thực tế hiếm có dữ liệu
 * nào là loại null
 */
const ORIGIN_KIND = ['seal', 'customize', null];


/**
 * Phân loại từ trong từ điển họ tên, từ sẽ thuộc 1 trong 2 nhóm: họ hoặc tên
 */
const HOTEN_KIND = ['họ', 'tên'];


const makeThapLucHoaGiap = () => {
    const tlhg = [];
    for (let i = 0; i < 60; i++) {
        const kan = ALL_CAN[i % 10];
        const zhi = ALL_CHI[i % 12];
        tlhg.push(`${kan} ${zhi}`);
    }
};


const THAP_LUC_HOA_GIAP = makeThapLucHoaGiap();


/** tra cứu bảng chữ Nôm hưởng thọ */
const LOOKUP_TABLE_HUONG_THO = zipObject(
    [
        common.HUONGTHO_DAO_HOA,
        common.HUONGTHO_DUONG_QUANG,
        common.HUONGTHO_HA_LINH,
        common.HUONGTHO_KY_DI,
        common.HUONGTHO_LINH_QUANG,
        common.HUONGTHO_MAO_DIET,
        common.HUONGTHO_THANH_XUAN,
        common.HUONGTHO_THO_KY,
        common.HUONGTHO_THU_SUONG,
        common.HUONGTHO_XUAN_QUANG,
    ],
    [
        common.HUONGTHO_DAO_HOA_NOM,
        common.HUONGTHO_DUONG_QUANG_NOM,
        common.HUONGTHO_HA_LINH_NOM,
        common.HUONGTHO_KY_DI_NOM,
        common.HUONGTHO_LINH_QUANG_NOM,
        common.HUONGTHO_MAO_DIET_NOM,
        common.HUONGTHO_THANH_XUAN_NOM,
        common.HUONGTHO_THO_KY_NOM,
        common.HUONGTHO_THU_SUONG_NOM,
        common.HUONGTHO_XUAN_QUANG_NOM,
    ]
);

/** tra cứu bảng chữ Nôm thầy cúng */
const LOOKUP_TABLE_THAY_CUNG = zipObject(
    [
        common.THAYCUNG_DAO_LUU,
        common.THAYCUNG_THIEN_LUU,
        common.THAYCUNG_PHAP_SU,
    ],
    [
        common.THAYCUNG_DAO_LUU_NOM,
        common.THAYCUNG_THIEN_LUU_NOM,
        common.THAYCUNG_PHAP_SU_NOM,
    ]
);

/** các loại thầy cúng */
const LOAI_THAY_CUNG = [
    common.THAYCUNG_DAO_LUU,
    common.THAYCUNG_THIEN_LUU,
    common.THAYCUNG_PHAP_SU,
];

/* Các loại lòng sớ */
const WORSHIP_KIND = [
    'tradition', // sớ Nôm truyền thống
    'modern' // sớ ngang
];

const PRINTING_ORDER = [
    'worship',
    'customer'
];

const WORSHIP_WORD_CAPITALIZE = [
    'capitalizeAll',
    'capitalizeFirst'
];

export default {
    LUNAR_HOURS,
    LOOKUP_TABLE_LUNAR_HOURS,
    LOOKUP_TABLE_CAN,
    LOOKUP_TABLE_CHI,
    LOOKUP_TABLE_MONTH,
    LOOKUP_TABLE_DAY,
    LOOKUP_TABLE_SEASON,
    LOOKUP_TABLE_NUMERIC,
    LONG_SO_LANGUAGE,
    LONG_SO_PLACEHOLDERS,
    NGACH_SO_KIND,
    SAO_KIND,
    XUNG_HO_KIND,
    ORIGIN_KIND,
    HOTEN_KIND,
    ALL_CAN,
    ALL_CHI,
    THAP_LUC_HOA_GIAP,
    LOOKUP_TABLE_BANG_DONG,
    LOOKUP_TABLE_HUONG_THO,
    LOOKUP_TABLE_THAY_CUNG,
    LOAI_THAY_CUNG,
    WORSHIP_KIND,
    PRINTING_ORDER,
    WORSHIP_WORD_CAPITALIZE
};
