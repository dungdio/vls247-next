/**
 * Định nghĩa và parsing grammar của dữ liệu địa chỉ (dùng trong lòng sớ)
 */
import each from 'lodash/each';
import pickBy from 'lodash/pickBy';

const chevrotain = require('chevrotain');

const { createToken, Lexer, Parser } = chevrotain;

/*
 * === Lexer ===
 */

/** Identifier - tên riêng của địa chỉ */
const LocationName = createToken({
    name: 'LocationName',
    pattern: /[^,-/\s\r\n]+/,
});

// /** Identifier - tên địa danh cũng có thể là số */
// const LocationNumber = createToken({ // TODO: bỏ hỗ trợ LocationNumber
//     name: 'LocationNumber',
//     pattern: /[0-9]+/
// });

/** dấu , - dùng để phân biệt các cụm (area_unit, location) */
const Comma = createToken({
    name: 'Comma',
    pattern: /,/
});

/** dấu hiệu để phân tách giữa số và text có thể dùng trong tên địa chỉ */
const LocationSep = createToken({
    name: 'LocationSep',
    pattern: /[/-]/
});

/** new line - CRLF */
// const NewLine = createToken({
//     name: 'NewLine',
//     pattern: /\r?\n/,
//     line_breaks: true
// });

/** kí tự trắng bao gồm cả CRLF */
const WhiteSpace = createToken({
    name: 'WhiteSpace',
    pattern: /\s+/,
    group: Lexer.SKIPPED, // đánh đấu kí tự trắng cần bỏ qua
    line_breaks: true // kể cả dấu xuống dòng
});

/** thị xã */
const ThiXa = createToken({
    name: 'ThiXa',
    pattern: /thị xã/,
    // group: AREA_UNIT
});

/** xã */
const Xa = createToken({
    name: 'Xa',
    pattern: /xã/,
    // group: AREA_UNIT
});

/** thành phố */
const ThanhPho = createToken({
    name: 'ThanhPho',
    pattern: /thành phố/,
    // group: AREA_UNIT
});

/** quận */
const Quan = createToken({
    name: 'Quan',
    pattern: /quận/,
    // group: AREA_UNIT
});

/** tỉnh */
const Tinh = createToken({
    name: 'Tinh',
    pattern: /tỉnh/,
    // group: AREA_UNIT
});

/** huyện */
const Huyen = createToken({
    name: 'Huyen',
    pattern: /huyện/,
    // group: AREA_UNIT
});

/** huyện đảo */
const HuyenDao = createToken({
    name: 'HuyenDao',
    pattern: /huyện đảo/,
    // group: AREA_UNIT
});

/** thị trấn */
const ThiTran = createToken({
    name: 'ThiTran',
    pattern: /thị trấn/,
    // group: AREA_UNIT
});

/** phường */
const Phuong = createToken({
    name: 'Phuong',
    pattern: /phường/,
    // group: AREA_UNIT
});

/** thôn */
const Thon = createToken({
    name: 'Thon',
    pattern: /thôn/,
    // group: AREA_UNIT,
    longer_alt: LocationName
});

/** ấp */
const Ap = createToken({
    name: 'Ap',
    pattern: /ấp/,
    // group: AREA_UNIT,
    longer_alt: LocationName
});

/** buôn làng */
const BuonLang = createToken({
    name: 'BuonLang',
    pattern: /buôn làng/,
    // group: AREA_UNIT
});

/** ngách */
const Ngach = createToken({
    name: 'Ngach',
    pattern: /ngách/,
    // group: AREA_UNIT,
});

/** ngõ */
const Ngo = createToken({
    name: 'Ngo',
    pattern: /ngõ/,
    // group: AREA_UNIT,
});

/** số */
// const So = createToken({
//     name: 'So',
//     pattern: /số/,
//     // group: AREA_UNIT,
//     // longer_alt: LocationName
// });

/** nhà */
// const Nha = createToken({
//     name: 'Nha',
//     pattern: /nhà/,
//     // group: AREA_UNIT,
//     // longer_alt: LocationName
// }); 

/** số nhà */
const SoNha = createToken({
    name: 'SoNha',
    pattern: /số nhà/,
    // group: AREA_UNIT
});

/** nhà số */
const NhaSo = createToken({
    name: 'NhaSo',
    pattern: /nhà số/,
    // group: AREA_UNIT
});

/** phố */
const Pho = createToken({
    name: 'Pho',
    pattern: /phố/,
    // group: AREA_UNIT,
    // longer_alt: LocationName
});

/** đường */
const Duong = createToken({
    name: 'Duong',
    pattern: /đường/,
    // group: AREA_UNIT, 
    // longer_alt: LocationName
});

/** làng */
const Lang = createToken({
    name: 'Lang',
    pattern: /làng/,
    // group: AREA_UNIT,
    // longer_alt: LocationName
});

/** xóm */
const Xom = createToken({
    name: 'Xom',
    pattern: /xóm/,
    // group: AREA_UNIT,
    // longer_alt: LocationName
});

/** tập thể */
const TapThe = createToken({
    name: 'TapThe',
    pattern: /tập thể/,
    // group: AREA_UNIT
});

/** chung cư */
const ChungCu = createToken({
    name: 'ChungCu',
    pattern: /chung cư/,
    // group: AREA_UNIT
});

/** tổ */
const To = createToken({
    name: 'To',
    pattern: /tổ/,
    // group: AREA_UNIT,
    // longer_alt: LocationName
});

/** khu tập thể */
const KhuTapThe = createToken({
    name: 'KhuTapThe',
    pattern: /khu tập thể/,
    // group: AREA_UNIT,
    // longer_alt: LocationName
});

/** khu đô thị */
const KhuDoThi = createToken({
    name: 'KhuDoThi',
    pattern: /khu đô thị/,
    // group: AREA_UNIT,
    // longer_alt: LocationName
});

/** gia số */
const GiaSo = createToken({
    name: 'GiaSo',
    pattern: /gia số/,
    // group: AREA_UNIT,
    // longer_alt: LocationName
});

/** tổ dân phố */
const ToDanPho = createToken({
    name: 'ToDanPho',
    pattern: /tổ dân phố/,
    // group: AREA_UNIT,
    // longer_alt: LocationName
});

/** hẻm */
const Hem = createToken({
    name: 'Hem',
    pattern: /hẻm/,
    // group: AREA_UNIT,
    // longer_alt: LocationName
});

/** tòa nhà */
const ToaNha = createToken({
    name: 'ToaNha',
    pattern: /tòa nhà/,
    // group: AREA_UNIT,
    // longer_alt: LocationName
});

/** 
 * **thứ tự các token ảnh hưởng đến độ chính xác của việc parse** và perf của tác vụ parse,
 * **các keyword ưu tiên xuất hiện trước các identifier**, những keyword có xu hướng xuất hiện
 * nhiều thì ưu tiên đẩy lên đầu để tối ưu hóa performance.
 */
export const allTokens = [
    Comma,
    KhuTapThe,
    KhuDoThi,
    ToDanPho,
    ThanhPho,
    GiaSo,
    SoNha,
    NhaSo,
    ThiXa,
    TapThe,
    ChungCu,
    ToaNha,
    ThiTran,
    HuyenDao,
    BuonLang,
    WhiteSpace, // dấu cách đứng sau các keywords có 2 âm tiết trở lên
    // Nha,
    Ngach,
    Ngo,
    To,
    Xom,
    Hem,
    Ap,
    Thon,
    Duong,
    Lang,
    Pho,
    Xa,
    Phuong,
    Quan,
    Huyen,
    Tinh,
    // So, // có vẻ hiếm khi dùng từ này
    LocationSep, // identifier
    // LocationNumber, // identifier
    LocationName, // identifier
    // NewLine,
];

const addressLexer = new Lexer(allTokens);

/*
 * === Parser ===
 * 
 * Rules:
 * - Address
 *      : (AddressClause)+
 * 
 * - AddressClause
 *      : (AreaUnit)? LocationClause (Separator)?
 * 
 * - AreaUnit
 *      : ThanhPho|SoNha|NhaSo|ThiXa|TapThe|ChungCu|ThiTran|HuyenDao|BuonLang|Ngach|Ngo|To|Xom|Ap|Thon|Duong|Lang|
 *          Pho|Xa|Phuong|Quan|Huyen|Tinh
 * 
 * - Separator
 *      : Comma
 * 
 * - LocationClause
 *      : LocationName|LocationNumber (LocationSep LocationName|LocationNumber)*
 * 
 */
class AddressParser extends Parser {
    constructor(input) {
        super(input, allTokens, {
            outputCst: true // enable automatic CstOutput.
        });

        const $ = this;

        $.RULE('Address', () => {
            $.AT_LEAST_ONE(() => {
                $.SUBRULE($.AddressClause);
            });
        });

        $.RULE('AddressClause', () => {
            $.OPTION(() => {
                $.SUBRULE($.AreaUnit);
            });
            $.SUBRULE($.LocationClause);
            $.OPTION2(() => {
                $.SUBRULE($.Separator);
            });
        });

        $.RULE('AreaUnit', () => {
            $.OR([
                { ALT: () => $.CONSUME(ThanhPho) },
                { ALT: () => $.CONSUME(SoNha) },
                { ALT: () => $.CONSUME(NhaSo) },
                { ALT: () => $.CONSUME(ThiXa) },
                { ALT: () => $.CONSUME(TapThe) },
                { ALT: () => $.CONSUME(ChungCu) },
                { ALT: () => $.CONSUME(ThiTran) },
                { ALT: () => $.CONSUME(HuyenDao) },
                { ALT: () => $.CONSUME(BuonLang) },
                { ALT: () => $.CONSUME(Ngach) },
                { ALT: () => $.CONSUME(Ngo) },
                { ALT: () => $.CONSUME(To) },
                { ALT: () => $.CONSUME(Xom) },
                { ALT: () => $.CONSUME(Ap) },
                { ALT: () => $.CONSUME(Thon) },
                { ALT: () => $.CONSUME(Duong) },
                { ALT: () => $.CONSUME(Lang) },
                { ALT: () => $.CONSUME(Pho) },
                { ALT: () => $.CONSUME(Xa) },
                { ALT: () => $.CONSUME(Phuong) },
                { ALT: () => $.CONSUME(Quan) },
                { ALT: () => $.CONSUME(Huyen) },
                { ALT: () => $.CONSUME(Tinh) },
                { ALT: () => $.CONSUME(KhuTapThe) },
                { ALT: () => $.CONSUME(KhuDoThi) },
                { ALT: () => $.CONSUME(ToDanPho) },
                { ALT: () => $.CONSUME(GiaSo) },
                { ALT: () => $.CONSUME(ToaNha) },
                { ALT: () => $.CONSUME(Hem) },
            ]);
        });

        $.RULE('Separator', () => {
            $.CONSUME(Comma);
        });

        $.RULE('LocationClause', () => {
            $.AT_LEAST_ONE_SEP({
                NAME: '$locationStatement', // inline rule, phải xuất hiện trước các properties khác và tên phải chứa dấu $
                SEP: LocationSep,
                DEF: () => {
                    $.OR([
                        // { ALT: () => $.CONSUME(LocationNumber) },
                        { ALT: () => $.CONSUME(LocationName) },
                    ]);
                },
            });
        });

        Parser.performSelfAnalysis(this);
    }
}

const addressParser = new AddressParser([]);

/*
 * === Interpreter ===
 * 
 * Rules:
 * - Address
 *      : (AddressClause)+
 *
 * - AddressClause
 *      : (AreaUnit)? LocationClause (Separator)?
 *
 * - AreaUnit
 *      : ThanhPho|SoNha|NhaSo|ThiXa|TapThe|ChungCu|ThiTran|HuyenDao|BuonLang|Ngach|Ngo|To|Xom|Ap|Thon|Duong|Lang|
 *          Pho|Xa|Phuong|Quan|Huyen|Tinh
 *
 * - Separator
 *      : Comma
 *
 * - LocationClause
 *      : LocationName|LocationNumber (LocationSep LocationName|LocationNumber)*
 */
const BaseCstVisitor = addressParser.getBaseCstVisitorConstructor();

class AddressInterpreter extends BaseCstVisitor {
    constructor() {
        super();
        this.validateVisitor();
    }

    /** visit CST của rule Address - xuất phát đầu tiên từ node này */
    Address(ctx) {
        const address = [];
        if (ctx.AddressClause) {
            ctx.AddressClause.forEach((addressClause) => {
                address.push(this.visit(addressClause));
            });
        }
        return address;
    }

    /** visit CST của rule AddressClause - mỗi Address sẽ gồm 1 hoặc nhiều rule này */
    AddressClause(ctx) {
        const areaUnit = this.visit(ctx.AreaUnit) || null;
        const separator = this.visit(ctx.Separator) || null;
        const location = [];
        ctx.LocationClause.forEach((locationClause) => {
            location.push(...this.visit(locationClause));
        });
        return {
            type: 'ADDRESS_ITEM',
            areaUnit,
            separator,
            location
        };
    }

    AreaUnit(ctx) { // eslint-disable-line
        let areaUnit = null;
        if (ctx.ThanhPho) {
            areaUnit = ctx.ThanhPho[0].image;
        } else if (ctx.SoNha) {
            areaUnit = ctx.SoNha[0].image;
        } else if (ctx.NhaSo) {
            areaUnit = ctx.NhaSo[0].image;
        } else if (ctx.ThiXa) {
            areaUnit = ctx.ThiXa[0].image;
        } else if (ctx.TapThe) {
            areaUnit = ctx.TapThe[0].image;
        } else if (ctx.ChungCu) {
            areaUnit = ctx.ChungCu[0].image;
        } else if (ctx.ThiTran) {
            areaUnit = ctx.ThiTran[0].image;
        } else if (ctx.HuyenDao) {
            areaUnit = ctx.HuyenDao[0].image;
        } else if (ctx.BuonLang) {
            areaUnit = ctx.BuonLang[0].image;
        } else if (ctx.Ngach) {
            areaUnit = ctx.Ngach[0].image;
        } else if (ctx.Ngo) {
            areaUnit = ctx.Ngo[0].image;
        } else if (ctx.To) {
            areaUnit = ctx.To[0].image;
        } else if (ctx.Xom) {
            areaUnit = ctx.Xom[0].image;
        } else if (ctx.Ap) {
            areaUnit = ctx.Ap[0].image;
        } else if (ctx.Thon) {
            areaUnit = ctx.Thon[0].image;
        } else if (ctx.Duong) {
            areaUnit = ctx.Duong[0].image;
        } else if (ctx.Lang) {
            areaUnit = ctx.Lang[0].image;
        } else if (ctx.Pho) {
            areaUnit = ctx.Pho[0].image;
        } else if (ctx.Xa) {
            areaUnit = ctx.Xa[0].image;
        } else if (ctx.Phuong) {
            areaUnit = ctx.Phuong[0].image;
        } else if (ctx.Quan) {
            areaUnit = ctx.Quan[0].image;
        } else if (ctx.Huyen) {
            areaUnit = ctx.Huyen[0].image;
        } else if (ctx.Tinh) {
            areaUnit = ctx.Tinh[0].image;
        } else if (ctx.KhuDoThi) {
            areaUnit = ctx.KhuDoThi[0].image;
        } else if (ctx.KhuTapThe) {
            areaUnit = ctx.KhuTapThe[0].image;
        } else if (ctx.ToDanPho) {
            areaUnit = ctx.ToDanPho[0].image;
        } else if (ctx.GiaSo) {
            areaUnit = ctx.GiaSo[0].image;
        } else if (ctx.ToaNha) {
            areaUnit = ctx.ToaNha[0].image;
        } else if (ctx.Hem) {
            areaUnit = ctx.Hem[0].image;
        }
        return areaUnit;
    }

    Separator(ctx) { // eslint-disable-line
        let comma = null;
        if (ctx.Comma) {
            comma = ctx.Comma[0].image;
        }
        return comma;
    }

    /** visit rule inline $locationStatement của rule LocationClause */
    LocationClause$locationStatement(ctx) { // eslint-disable-line
        let locSep = null;
        const locPartials = [];
        if (ctx.LocationSep) {
            // nếu user input nhiều separator trong cùng một tên của location, ví dụ 12-3K/876 thì
            // để đơn giản chúng ta sẽ lấy separator đầu tiên đồng thời chuẩn hóa các separator còn lại
            // về giống như separator đầu tiên
            locSep = ctx.LocationSep[0].image;
        }
        if (ctx.LocationName) {
            ctx.LocationName.forEach((item) => {
                locPartials.push(item.image, locSep || ' ');
            });
        } else if (ctx.LocationNumber) {
            ctx.LocationNumber.forEach((item) => {
                locPartials.push(item.image, locSep || ' ');
            });
        }
        return locPartials.slice(0, -1);
    }

    /** visit rule LocationClause - đây là rule cơ bản của AddressClause */
    LocationClause(ctx) { // eslint-disable-line
        return this.visit(ctx.$locationStatement);
    }
}

const addressInterpreter = new AddressInterpreter();

/**
 * Parsing địa chỉ quốc ngữ thành các thành phần địa chỉ nhỏ để có thể dịch chính xác từng địa chỉ nhỏ 
 * sang chữ Nôm.
 * 
 * Hàm này chấp nhận text địa chỉ nhập vào theo quy ước mỗi địa chỉ gồm nhiều cụm đơn_vị_hành_chính và
 * tên_địa_danh liên tiếp, mỗi cụm như vậy phân biệt với nhau bởi dấu phẩy (,)
 * 
 * ```(đơn_vị_hành_chính)? (tên_địa_danh) [, (đơn_vị_hành_chính)? (tên_địa_danh)]```
 * 
 * Trong đó `đơn_vị_hành_chính` là một tập các từ khóa được định nghĩa trước, xem `allTokens`
 * 
 * Ví dụ "_nhà 123K, phố nhà chung, Hoàn kiếm, hà nội_"
 * 
 * sẽ được parse thành cấu trúc
 * 
 * ```
 * [ 
 *   { 
 *     type: 'ADDRESS_ITEM',
 *     location: [ 'nhà', '123', 'K' ],
 *     separator: ',' 
 *   },
 *   { 
 *     type: 'ADDRESS_ITEM',
 *     areaUnit: 'phố',
 *     location: [ 'nhà', 'chung' ],
 *     separator: ',' 
 *   },
 *   { 
 *     type: 'ADDRESS_ITEM',
 *     location: [ 'Hoàn', 'kiếm' ],
 *     separator: ',' 
 *   },
 *   { 
 *     type: 'ADDRESS_ITEM', 
 *     location: [ 'hà', 'nội' ] 
 *   } 
 * ]
 * ```
 * cấu trúc này giữ nguyên được thứ tự các thành phần địa chỉ mà enduser đã nhập đồng thời thuận
 * tiện cho việc dịch các từ Quốc ngữ sang chữ Nôm.
 * 
 * Nếu không parse được địa chỉ thì hàm trả về mảng rỗng __[ ]__
 * 
 * @param {string} addressText 
 */
export default function interpret(addressText) {
    const lexerResults = addressLexer.tokenize(addressText);
    addressParser.input = lexerResults.tokens;
    const cst = addressParser.Address(); // gọi Rules lớn nhất để lấy toàn bộ cây CST
    if (addressParser.errors.length > 0) {
        throw new Error(`có lỗi trong quá trình parsing địa chỉ: ${addressParser.errors[0].message}`);
    }
    const ast = addressInterpreter.visit(cst);
    // merge kết quả
    const addressFinal = [];
    let addressItem = {};
    const lastIdx = ast.length - 1;
    each(ast, (item, idx) => {
        // aggregate location theo thứ tự kết quả AST trả về
        const location = [...(addressItem.location || []), ...(item.location || [])];
        // bỏ các thành phần falsy
        const itemRefined = pickBy(item);
        // merge
        addressItem = { ...addressItem, ...itemRefined };
        // update lại location sau khi merge để đảm bảo location luôn đúng và đủ
        addressItem.location = location;
        if (addressItem.separator || idx === lastIdx) {
            // push address vào queue chờ return
            addressFinal.push(addressItem);
            addressItem = {};
        }
    });
    return addressFinal;
}
