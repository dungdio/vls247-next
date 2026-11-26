/*
 * Một số constant dùng trong VLS Template
 */
import mapValues from 'lodash/mapValues';

export const ADJUSTMENT_SYMBOL = '🚩';

/**
 * thiết lập true để sinh toàn bộ trang HTML (dùng trong quá trình dev), ngược lại thiết lập false
 * để sinh HMTL (bao bởi thẻ div, dùng trong chế độ product)
 */
export const GEN_WHOLE_HTML = false;

export const VLSTPL_JQUERY_SCRIPT = 'https://dl.dropboxusercontent.com/s/u48dhh2r2m0962n/jquery-3.3.1.js?dl=0';
export const VLSTPL_JQUERY_UI_SCRIPT = 'https://dl.dropboxusercontent.com/s/9uki2ayge307xey/jquery-ui.min.js?dl=0';
export const VLSTPL_EDITOR_SCRIPT = 'https://dl.dropboxusercontent.com/s/qe94nscbjg5nn7j/editor.min.js?dl=0';
export const VLSTPL_JQUERY_CONTEXT_MENU_SCRIPT = 'https://dl.dropboxusercontent.com/s/goud1uqgeodz3o0/jquery.contextMenu.min.js?dl=0';
export const VLSTPL_SPECTRUM_SCRIPT = 'https://dl.dropboxusercontent.com/s/jatunm8xjpsrq7g/spectrum.min.js?dl=0';

// export const VLSTPL_JQUERY_SCRIPT = 'file://F:/VSCode_Workspace/VLS_Mongo_Schema/vlstpl_engine/editor/lib/jquery-3.3.1.js';
// export const VLSTPL_JQUERY_UI_SCRIPT = 'file://F:/VSCode_Workspace/VLS_Mongo_Schema/vlstpl_engine/editor/lib/jquery-ui.js';
// export const VLSTPL_JQUERY_CONTEXT_MENU_SCRIPT = 'file://F:/VSCode_Workspace/VLS_Mongo_Schema/vlstpl_engine/editor/lib/jquery.contextMenu.js';
// export const VLSTPL_SPECTRUM_SCRIPT = 'file://F:/VSCode_Workspace/VLS_Mongo_Schema/vlstpl_engine/editor/lib/spectrum.js';
// export const VLSTPL_EDITOR_SCRIPT = 'file://F:/VSCode_Workspace/VLS_Mongo_Schema/vlstpl_engine/editor/editor.js';
// export const VLSTPL_JQUERY_UI_CSS = 'https://code.jquery.com/ui/1.12.1/themes/base/jquery-ui.css';
// export const VLSTPL_JQUERY_CONTEXT_MENU_CSS = 'file://F:/VSCode_Workspace/VLS_Mongo_Schema/tools/gen/jquery.contextMenu.min.css';
// export const VLSTPL_SPECTRUM_CSS = 'http://bgrins.github.com/spectrum/spectrum.css';
// export const VLSTPL_EDITOR_CSS = 'file://F:/VSCode_Workspace/VLS_Mongo_Schema/tools/gen/editor.css';

export const VLSTPL_EDITOR_CSS = 'https://dl.dropboxusercontent.com/s/ktr1tacii0qvn71/vlseditor.min.css?dl=0';
// export const VLSTPL_EDITOR_CSS = 'file://F:/VSCode_Workspace/VLS_Mongo_Schema/tools/gen/vlseditor.min.css';

/**
 * Hàm của container cung cấp sẵn để và giao tiếp của VLS editor với server-side đều
 * thông qua hàm này.
 */
export const VLSTPL_REFRESH_TEMPLATE_FUNC = 'reRenderTemplate';

/**
 * Cấu hình tất cả các font được ứng dụng hỗ trợ
 */
export const ALL_FONTS_SUPPORTED = {
    // 'CN-Khai 3.0': ['nom'], // opentype.js gây exception với font chữ này
    'Han-Nom Kai': ['nom', true], // font mặc định cho chữ Nôm
    'CN-Hanh Khai': ['nom'],
    'Chu Han Le': ['nom'],
    'Nom Na Tong': ['nom'],
    'Chu Han Nguy': ['nom'],
    'CN-Hanh': ['nom'],
    'HAN NOM B': ['nom'],
    'Han-Nom Gothic': ['nom'],
    'HAN NOM A': ['nom'],
    'Chu Nom Khai': ['nom'],
    'Han-Nom Minh': ['nom'],
    // HanaMinA: ['nom'],
    // HanaMinB: ['nom'],
    // HanaMinPlus: ['nom'],
    // 'FZKaiT-Extended(SIP)': ['nom'],
    // 'FZKaiT-Extended': ['nom'],
    // MingLiU: ['nom'],
    // 'MingLiU-ExtB': ['nom'],
    // STXihei: ['nom'],
    'Times New Roman': ['qn'],
    Arial: ['qn'],
    TaHoMa: ['qn'],
    'UVN Bay Buom': ['qn'],
    'UVN Ben Xuan': ['qn'],
    'UVN Bui Doi': ['qn'],
    'UVN Con Thuy': ['qn'],
    'UVN Nguyen Du': ['qn'],
    // 'UVN But Long 2': ['qn'], // font không nhận với Chorimium
    'UVN Hai Long': ['qn'],
    'UVN Da Lat': ['qn'],
    'UVN Banh Mi': ['qn'],
    'UVN Ban Tay': ['qn'],
    'UVN Han Viet': ['qn'],
    'UVN Bo Quen': ['qn', true], // font mặc định cho chữ QN
};

/**
 * Các font được hỗ trợ, dữ liệu này dùng để sinh ra danh sách font support dùng trong editor
 */
export const FONTNAMES_SUPPORTED = mapValues(ALL_FONTS_SUPPORTED, fontConfig => (fontConfig[1] || false));

export const FONTSIZES_SUPPORTED = {
    0: false,
    1: false,
    9: false,
    10: false,
    11: false,
    12: false,
    13: false,
    14: false,
    15: false,
    16: false,
    17: false,
    18: false,
    19: false,
    20: false,
    21: false,
    22: false,
    23: true,
    24: false,
    25: false,
    26: false,
    27: false,
    28: false,
    29: false,
    30: false,
    31: false,
    32: false,
    33: false,
    34: false,
    35: false,
    36: false,
    37: false,
    38: false,
    39: false,
    40: false,
    41: false,
    42: false,
    43: false,
    44: false,
    45: false,
    46: false,
    47: false,
    48: false,
    49: false,
    50: false,
    51: false,
    52: false,
    53: false,
    54: false,
    55: false,
    56: false,
    57: false,
    58: false,
    59: false,
    60: false,
    61: false,
    62: false,
    63: false,
};

/** kích thước font mặc định để có thể hiển thị được toàn bộ lòng sớ (nôm, quốc ngữ, song ngữ) */
export const VLSTPL_DEFAULT_FONT_SIZE = 9;

/**
 * font mặc định để hiển thị mọi loại lòng sớ (khuyên dùng các font chữ Nôm,
 * vì khi gặp chữ quốc ngữ mà font chữ Nôm không hiển thị được thì hệ thống tự động
 * switch sang font Quốc ngữ của hệ thống)
 */
export const VLSTPL_DEFAULT_FONT_NAME = 'Chu Nom Khai';

export const VLSTPL_DEFAULT_COLOR = '#000';

export const VLSTPL_DEFAULT_DPI = 96;

/**
 * Mặc định màu nền sẽ do browser quyết định, việc này thuận tiện cho viết các hàm JS
 * khi user tương tác với các cell như selection, hover, ...
 */
export const VLSTPL_DEFAULT_BG_COLOR = undefined; // 'transparent';

export const VLSTPL_DEFAULT_MARGIN = 5;

export const TEMPLATE_DEFAULT_PADDING_TOP = 20;

export const TEMPLATE_DEFAULT_PADDING_BOTTOM = 7;

export const TEMPLATE_DEFAULT_PADDING_LEFT = 20;

export const TEMPLATE_DEFAULT_PADDING_RIGHT = 20;

export const TEMPLATE_DEFAULT_MAX_WORDS_PER_COLUMN = 100;

export const TEMPLATE_DEFAULT_WIDTH = 999;

export const TEMPLATE_DEFAULT_HEIGHT = 666;

export const TEMPLATE_FORWARD_OVER_BACKWARD_MINIMUM = 0.3;

// mặc định line-height trong [1.0 - 1.2] (normal) https://developer.mozilla.org/en-US/docs/Web/CSS/line-height
export const VLSTPL_LINE_HEIGHT_RATIO = 1.19726563;

/** vertical */
export const CELL_DIRECTION_VERTICAL = 'vertical';

/** horizontal */
export const CELL_DIRECTION_HORIZONTAL = 'horizontal';


export const CELL_TYPE_STATIC = 'static';


export const CELL_TYPE_FAKED = 'faked';


export const CELL_ALIGNMENT_AUTO = 'auto';


export const CELL_ALIGNMENT_TOP = 'top';


export const CELL_ALIGNMENT_BOTTOM = 'bottom';


export const CELL_ALIGNMENT_LEFT = 'left';


export const CELL_ALIGNMENT_RIGHT = 'right';


export const CELL_ALIGNMENT_CENTER = 'center';

/** cell phải ở vị trí bắt đầu của một cột */
export const CELL_ANCHOR_BEGIN_COLUMN = 1;

/** cell phải ở vị trí cuối cùng của một cột */
export const CELL_ANCHOR_END_COLUMN = 2;

/** các cell phải đi cùng nhau và phải thuộc cùng một cột */
export const CELL_ANCHOR_SAME_COLUMN = 4;

/* Các loại giấy hỗ trợ */
export const PAPER_A3 = 'A3';
export const PAPER_A3S = 'A3s';
export const PAPER_LONG = 'long';
export const PAPER_SUPPER_LONG = 'super_long';
export const PAPER_A2 = 'A2';
export const PAPER_A4 = 'A4';
export const PAPER_CUSTOMIZE = 'option';

// ===================== PLACEHOLDER below ====================

export const CELL_PLACEHOLDER_DIACHI = '<địa chỉ>';

export const CELL_PLACEHOLDER_NOICUNG = '<nơi cúng>';

/** mùa cúng */
export const CELL_PLACEHOLDER_MUACUNG = '<mùa cúng>';

export const CELL_PLACEHOLDER_THANGCUNG = '<tháng cúng>';

export const CELL_PLACEHOLDER_TUANCUNG = '<tuần cúng>';

export const CELL_PLACEHOLDER_NGAYCUNG = '<ngày cúng>';

export const CELL_PLACEHOLDER_CAN_NAMCUNG = '<can năm cúng>';

export const CELL_PLACEHOLDER_CHI_NAMCUNG = '<chi năm cúng>';

export const CELL_PLACEHOLDER_CAN_NAM_TRUOC = '<can năm trước>';

export const CELL_PLACEHOLDER_CHI_NAM_TRUOC = '<chi năm trước>';

/** tên sớ */
export const CELL_PLACEHOLDER_TEN_SO = '<tên sớ>';

// phụ thuộc các lòng sớ khác nhau mà danh sách tín chủ sẽ được build khác nhau
export const CELL_PLACEHOLDER_DANH_SACH_TIN_CHU = '<danh sách tín chủ>';

/** trong danh sách này thông tin tín chủ được trộn lẫn cả chữ Nôm và chữ Quốc Ngữ */
export const CELL_PLACEHOLDER_DANH_SACH_TIN_CHU_QUOC_NGU = '<danh sách tín chủ quốc ngữ>';

export const CELL_PLACEHOLDER_TEN_CHU_HO = '<tên chủ hộ>';

/** họ tên chủ hộ điền vào lòng sớ, mục đích dùng khác với <tên chủ hộ> */
export const CELL_PLACEHOLDER_HO_TEN_GIA_CHU = '<họ tên gia chủ>';

/** sao của tín chủ */
export const CELL_PLACEHOLDER_SAO = '<sao tín chủ>';

/** hạn của tín chủ */
export const CELL_PLACEHOLDER_HAN = '<hạn tín chủ>';

/** động bàng lâm của tín chủ */
export const CELL_PLACEHOLDER_DONG_BANG_LAM = '<động bàng lâm tín chủ>';

/** cung của tín chủ */
export const CELL_PLACEHOLDER_CUNG = '<cung tín chủ>';

export const CELL_PLACEHOLDER_PHAP_DANH = '<pháp danh tín chủ>';

export const CELL_PLACEHOLDER_LOI_CAU = '<lời cầu tín chủ>';

// phụ thuộc lòng sớ khác nhau mà danh sách chính tiến sẽ được build khác nhau
export const CELL_PLACEHOLDER_DANH_SACH_CHINH_TIEN = '<danh sách chính tiến>';

export const CELL_PLACEHOLDER_NAM_SINH_CHINH_TIEN = '<năm sinh chính tiến>';

export const CELL_PLACEHOLDER_HUONG_THO = '<hưởng thọ>';

export const CELL_PLACEHOLDER_TUOI_CHINH_TIEN = '<tuổi chính tiến>';

export const CELL_PLACEHOLDER_NAM_MAT_CHINH_TIEN = '<năm mất chính tiến>';

export const CELL_PLACEHOLDER_THANG_MAT_CHINH_TIEN = '<tháng mất chính tiến>';

export const CELL_PLACEHOLDER_NGAY_MAT_CHINH_TIEN = '<ngày mất chính tiến>';

export const CELL_PLACEHOLDER_GIO_MAT_CHINH_TIEN = '<giờ mất chính tiến>';

export const CELL_PLACEHOLDER_AN_TANG_CHINH_TIEN = '<an táng chính tiến>';

// phụ thuộc lòng sớ khác nhau mà danh sách gia tiên sẽ được build khác nhau
export const CELL_PLACEHOLDER_DANH_SACH_GIA_TIEN = '<danh sách gia tiên>';

export const CELL_PLACEHOLDER_LOAI_THAY_CUNG = '<loại thầy cúng>';

export const CELL_PLACEHOLDER_KINH_TRI_TUNG = '<kinh trì tụng>';

export const CELL_PLACEHOLDER_HO_CUNG = '<họ cúng>';

export const CELL_PLACEHOLDER_HANH_KHIEN_NAM_NAY = '<hành khiển năm nay>';

export const CELL_PLACEHOLDER_HANH_BINH_NAM_NAY = '<hành binh năm nay>';

export const CELL_PLACEHOLDER_PHAN_QUAN_NAM_NAY = '<phán quan năm nay>';

export const CELL_PLACEHOLDER_HANH_KHIEN_NAM_TRUOC = '<hành khiển năm trước>';

export const CELL_PLACEHOLDER_HANH_BINH_NAM_TRUOC = '<hành binh năm trước>';

export const CELL_PLACEHOLDER_PHAN_QUAN_NAM_TRUOC = '<phán quan năm trước>';

export const CELL_PLACEHOLDER_CAN_CHI_NAM_NAY = '<can chi năm nay>';

export const CELL_PLACEHOLDER_CAN_CHI_NAM_TRUOC = '<can chi năm trước>';

export const CELL_PLACEHOLDER_HO_GIA_CHU = '<họ gia chủ>';

export const CELL_PLACEHOLDER_HO_TEN_CHA = '<họ tên cha>';

export const CELL_PLACEHOLDER_HO_TEN_ME = '<họ tên mẹ>';

export const CELL_PLACEHOLDER_HO_TEN_CON = '<họ tên con>';

export const CELL_PLACEHOLDER_TIEN_MA = '<tiến mã>';

export const CELL_PLACEHOLDER_XUNG_HO_CHINH_TIEN = '<xưng hô chính tiến>';

export const CELL_PLACEHOLDER_NGUOI_DUNG_CUNG = '<người đứng cúng>';

export const CELL_PLACEHOLDER_XUNG_HO_THO = '<xưng hô thọ>';

export const CELL_PLACEHOLDER_XUNG_HO_CHINH_TIEN_QUOC_NGU = '<xưng hô chính tiến quốc ngữ>';

export const CELL_PLACEHOLDER_TEN_CHINH_TIEN_QUOC_NGU = '<tên chính tiến quốc ngữ>';

export const CELL_PLACEHOLDER_PHAP_DANH_NGUOI_CUNG = '<pháp danh người cúng>';

export const CELL_PLACEHOLDER_TEN_THAY_CUNG = '<tên thầy cúng>';

export const CELL_PLACEHOLDER_NAM_SINH_CON = '<năm sinh con>';

export const CELL_PLACEHOLDER_THANG_SINH_CON = '<tháng sinh con>';

export const CELL_PLACEHOLDER_NGAY_SINH_CON = '<ngày sinh con>';

export const CELL_PLACEHOLDER_TUOI_AM_CON = '<tuổi âm con>';

export const CELL_PLACEHOLDER_GIOI_TINH_CON = '<giới tính con>';

export const CELL_PLACEHOLDER_TEN_CON_QUOC_NGU = '<tên con quốc ngữ>';

export const CELL_PLACEHOLDER_HO_TEN_CHA_ME = '<họ tên cha mẹ>';

export const CELL_PLACEHOLDER_PHAP_DANH_CON = '<pháp danh con>';

export const CELL_PLACEHOLDER_TUOI_CHUOC_CON = '<tuổi chuộc con>';

export const CELL_PLACEHOLDER_NAM_SINH_TIN_CHU = '<năm sinh tín chủ>';

export const CELL_PLACEHOLDER_NAM_SINH_CHU_HO = '<năm sinh chủ hộ>';

export const CELL_PLACEHOLDER_TAO_QUAN_KINH = '<tào quan kinh>';

export const CELL_PLACEHOLDER_TAO_QUAN_TIEN = '<tào quan tiền>';

export const CELL_PLACEHOLDER_TAO_QUAN_QUAN_CAI_BAN_MENH = '<tào quan quan cai bản mệnh>';

export const CELL_PLACEHOLDER_TAO_QUAN_KHO = '<tào quan kho>';

export const CELL_PLACEHOLDER_QUAN_COI_KHO = '<quan coi kho>';

export const CELL_PLACEHOLDER_NAM_CUNG = '<năm cúng>';

export const CELL_PLACEHOLDER_TAO_QUAN_QUOC = '<tào quan quốc>';

export const CELL_PLACEHOLDER_TAO_QUAN_CHAU = '<tào quan châu>';

export const CELL_PLACEHOLDER_BAT_QUAI_TIN_CHU = '<bát quái tín chủ>';

export const CELL_PLACEHOLDER_TAO_QUAN_TRUNG_THIEN_TINH_CHUA = '<tào quan trung thiên tinh chúa>';

export const CELL_PLACEHOLDER_TUOI_AM_TIN_CHU = '<tuổi âm tín chủ>';

export const CELL_PLACEHOLDER_NGACH_SO_TU_DONG = '<ngạch sớ tự động>';

export const CELL_PLACEHOLDER_NGACH_SO_MAC_DINH = '<ngạch sớ mặc định>';

export const CELL_PLACEHOLDER_NGACH_SO_RIENG = '<ngạch sớ riêng>';

// port thiếu từ bundle gốc (main.prod.js @2309497 `CELL_PLACEHOLDER_NGACH_SO_CO_DINH="<ngạch sớ cố định>"`);
// dữ liệu đã có sẵn: `longsos.ngachCoDinh = {qn, nom, isShow}` (683/744 mẫu, gồm cả Phúc Thọ 15/262/504)
export const CELL_PLACEHOLDER_NGACH_SO_CO_DINH = '<ngạch sớ cố định>';

export const CELL_PLACEHOLDER_PHAT_TRUS = '<phật trú>';

export const CELL_PLACEHOLDER_PHAT_TRUJ = '<phật trụ>';

export const CELL_PLACEHOLDER_PHAT_TRU = CELL_PLACEHOLDER_PHAT_TRUS;

export const CELL_PLACEHOLDER_SU_GIA_CONG_TAO = '<sứ giả công tào>';

export const CELL_PLACEHOLDER_DANH_SACH_DUONG_SO_DUONG = '<danh sánh dương sớ dương>';

export const CELL_PLACEHOLDER_DANH_SACH_DUONG_SO_AM = '<danh sánh dương sớ âm>';

export const CELL_PLACEHOLDER_KIM_DONG_NGOC_NU = '<kim đồng ngọc nữ>';

export const CELL_PLACEHOLDER_GIOI_TINH_CHINH_TIEN = '<giới tính chính tiến>';

export const CELL_PLACEHOLDER_NAM_THUONG_THANH = '<nam thượng thanh>';
export const CELL_PLACEHOLDER_NU_THIEN_TAO = '<nữ thiên tào>';
export const CELL_PLACEHOLDER_BAN_MENH = '<bản mệnh>';
export const CELL_PLACEHOLDER_NGUYEN_THAN = '<nguyên thần>';

export const CELL_PLACEHOLDER_NAM_TAO_CHU_MENH_TINH_QUAN = '<nam tào chủ mệnh tinh quân>';
export const CELL_PLACEHOLDER_BAC_DAU_CHU_MENH_TINH_QUAN = '<bắc đẩu chủ mệnh tinh quân>';

export const CELL_PLACEHOLDER_THIEN_NAM_TIN_NU = '<thiện nam tín nữ>';

/** dành riêng cho dấu triện in sẵn trên giấy sớ */
export const CELL_PLACEHOLDER_DAU_TRIEN = '<dấu triện>';

/** dành riêng cho mục đích đặc biệt, không sử dụng placeholder này khi tạo template sớ */
export const CELL_PLACEHOLDER_PRIVATE_TC_SIGNATURES = '<private_signatures>';

// PLACE HOLDER sớ ngang
export const CELL_PLACEHOLDER_MODERN_DANH_SACH_TIN_CHU = '[danh sách tín chủ]';
export const CELL_PLACEHOLDER_MODERN_DIA_CHI = '[địa chỉ]';
export const CELL_PLACEHOLDER_MODERN_NGAY_THANG_NAM_CUNG = '[ngày tháng năm cúng]';
export const CELL_PLACEHOLDER_MODERN_CAN_CHI_NAM_CUNG = '[can chi năm cúng]';
export const CELL_PLACEHOLDER_MODERN_DANH_SACH_GIA_TIEN = '[danh sách gia tiên]';
export const CELL_PLACEHOLDER_MODERN_DANH_SACH_DANG_SAO = '[danh sách dâng sao]';
export const CELL_PLACEHOLDER_MODERN_DANH_SACH_NAM_SINH = '[danh sách năm sinh]';
export const CELL_PLACEHOLDER_MODERN_DANH_SACH_TUOI = '[danh sách tuổi]';
export const CELL_PLACEHOLDER_MODERN_DANH_SACH_SAO = '[danh sách sao]';
export const CELL_PLACEHOLDER_MODERN_TUAN_CUNG = '[tuần cúng]';
export const CELL_PLACEHOLDER_MODERN_NOI_CUNG = '[nơi cúng]';
export const CELL_PLACEHOLDER_MODERN_KINH_TUNG = '[kinh tụng]';
export const CELL_PLACEHOLDER_MODERN_KINH_TUNG_VA_SO_BO = '[kinh tụng và số bộ]';
export const CELL_PLACEHOLDER_MODERN_NGHACH_SO_RIENG = '[ngạch sớ riêng]';

export const CELL_PLACEHOLDER_MODERN_CAN_NAM_CUNG_NOM = '[can năm cúng]';
export const CELL_PLACEHOLDER_MODERN_CHI_NAM_CUNG_NOM = '[chi năm cúng]';
export const CELL_PLACEHOLDER_MODERN_THANG_CUNG_NOM = '[tháng cúng]';
export const CELL_PLACEHOLDER_MODERN_NGAY_CUNG_NOM = '[ngày cúng]';
export const CELL_PLACEHOLDER_MODERN_DIA_CHI_NOM = '[địa chỉ nôm]';
