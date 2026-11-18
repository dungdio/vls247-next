/**
 * Cấu trúc dữ liệu của một cell trong lòng sớ
 */
import { createStyle, cloneStyle } from './style';
import {
    CELL_TYPE_STATIC,
    CELL_TYPE_FAKED,
    CELL_DIRECTION_VERTICAL,
    CELL_DIRECTION_HORIZONTAL,
    CELL_ANCHOR_BEGIN_COLUMN,
    CELL_ANCHOR_END_COLUMN,
    CELL_ANCHOR_SAME_COLUMN,
    VLSTPL_LINE_HEIGHT_RATIO,
} from './constant';
import { VLSFontError, WrongCellPlaceholderError } from './exceptions';

/**
 * Estimate kích thước của bounding box nhỏ nhất bao trọn `text` khi render với `font` có kích thước
 * `fontSize`
 *
 * Hàm trả về cấu trúc như sau:
 * ```
 * {
 *   width: 49,
 *   actualHeight: 31,
 *   fontHeight: 37
 * }
 * ```
 *
 * @param {string} text có thể là một từ hoặc một chữ cái, cũng có thể là một đoạn text
 * @param {integer} fontSize tính theo pixel
 * @param {*} font opentype's Font
 */
function measureText(text, fontSize, font) {
    let ascent = 0;
    let descent = 0;
    let width = 0;
    const scale = fontSize / font.unitsPerEm;
    const glyphs = font.stringToGlyphs(text);

    for (let i = 0; i < glyphs.length; i++) {
        const glyph = glyphs[i];
        if (glyph.advanceWidth) {
            width += glyph.advanceWidth * scale;
        }
        if (i < glyphs.length - 1) {
            const kerningValue = font.getKerningValue(glyph, glyphs[i + 1]);
            width += kerningValue * scale;
        }
        ascent = Math.max(ascent, glyph.yMax);
        descent = Math.min(descent, glyph.yMin);
    }

    // chiều cao thực tế của đoạn text
    const actualHeight = (ascent - descent) * scale;
    // chiều cao của đoạn text tính theo glyph cao nhất trong font family (tính dựa trên phác thảo thiết kế của font designer)
    const fontHeight = (font.ascender - font.descender) * scale;
    // chiều cao của text tính theo glyph cao nhất trong font family (tính dựa trên font family thực tế)
    const { yMax, yMin } = font.tables.head;
    const realFontHeight = (yMax - yMin) * scale;


    return {
        width: Math.ceil(width),
        actualHeight,
        fontHeight,
        height: Math.ceil(realFontHeight),
    };
}


/**
 * Thành phần nhỏ nhất, chúng cấu tạo nên một cell, được design để dùng trong các lòng sớ song ngữ,
 * mỗi tiny cell đều được sở hữu một đối tượng style, trong đó mỗi đối tượng style đều có thuộc tính
 * margin, tuy nhiên chú ý margin của mỗi tiny cell chỉ được applied nếu cell chứa chúng có đồng thời
 * cả chữ Nôm và chữ Quốc ngữ, thêm nữa margin này chỉ được tính giữa 2 tiny cell, nghĩa là khi đặt
 * các tiny cell vào một cell thì margin chỉ applied khi các cạnh của tiny cell không tiếp xúc với
 * các cạnh của cell, trường hợp các cạnh của tiny cell tiếp xúc với cạnh của cell thì margin của
 * tiny cell sẽ bị bỏ qua.
 */
export class VlsTplSubTinyCell {
    /**
     * Tạo mới một tiny cell
     *
     * @param {string} word
     * @param {*} lang hoặc là `nom` hoặc là `qn`
     * @param {*} style nếu không truyền `style` hoặc style mang giá trị falsy, style mặc định tự động tạo
     */
    constructor(word, lang, style = undefined) {
        this._word = word ? word.normalize() : undefined;
        this._lang = lang;
        if (style) {
            this._style = style;
        } else {
            this._style = createStyle();
        }
    }

    /**
     * Gán/nhận style cho tiny cell hiện tại
     */
    get style() {
        return this._style;
    }

    set style(newStyle) {
        this._style = newStyle;
    }

    get lang() {
        return this._lang;
    }

    /**
     * Ước lượng kích thước __text__ của tiny cell, đơn vị ước lượng tính theo pixel.
     *
     * Hàm trả về mảng 2 phần tử __[ width, height ]__ theo đơn vị pixel
     *
     * @param {*} engine instance của VlsTplEngine
     */
    estimateTextSize(engine) {
        if (this.word) {
            let font = engine.font(this.style.fontName, this._lang);
            if (!font) {
                // font yêu cầu không sẵn có, tự switch sang font mặc định tương ứng với ngôn ngữ
                font = this._lang === 'nom' ? engine.nomFont : engine.qnFont;
            } else if (!font) {
                // throw new Error(`Font "${this.style.fontName}" không được hỗ trợ, đồng thời font mặc định chưa được cài đặt!`);
                throw new VLSFontError(this.style.fontName);
            }
            const { width, height } = measureText(this.word, this.style.fontSize, font);
            return [width, height];
        }
        return [0, 0];
    }

    /**
     * Trả về margin của tiny cell theo cấu trúc __{top, left, bottom, right}__, theo đơn vị pixel
     */
    getMargin() {
        return this.style.margin;
    }

    /**
     * Nội dung text của tiny cell
     */
    set word(text) {
        this._word = text ? text.normalize() : undefined;
    }

    get word() {
        return this._word;
    }

    /**
     * Xuất style ra object, hàm yêu cầu truyền vào tỉ lệ co giãn font chữ, tỉ lệ này trong hầu hết các
     * trường hợp sẽ là 1.0, tuy nhiên trong một vài trường hợp khi render lòng sớ, font chữ của lòng
     * sớ được tự động căn chỉnh nên tỉ lệ này sẽ được dùng để đảm bảo khi xuất style lòng sớ để lưu thì
     * vẫn giữ nguyên được thiết lập font size gốc (do enduser thiết lập).
     *
     * @param {number} fontSizeScale tỉ lệ co gian font chữ
     */
    toObject(fontSizeScale = 1.0) {
        return {
            word: this.word,
            lang: this.lang,
            style: this.style.toObject(fontSizeScale),
        };
    }
}

/**
 * Cấu trúc dữ liệu của một cell trong template sớ
 */
export class VlsTplCell {
    /**
     * Tạo mới instance cell
     *
     * @param {string} qnWord chữ quốc ngữ trong cell, có thể nhận giá trị null/undefined
     * @param {string} nomWord chữ Nôm trong cell, có thể nhận giá trị null/undefined
     * @param {string} direction `vertical` | `horizontal`, chỉ có ý nghĩa với sớ song ngữ
     * @param {*} type `static` hoặc tên của placeholder, nếu truyền undefined/null thì hiểu là kiểu `static`
     * @param {*} style style của cell, nếu truyền undefined/null thì tự động tạo style mặc định
     */
    constructor(qnWord, nomWord, direction = CELL_DIRECTION_VERTICAL, type = undefined, style = undefined) {
        /**
         * tiny cell cho chữ quốc ngữ (với style mặc định của tiny cell)
         */
        this._qnTinyCell = new VlsTplSubTinyCell(qnWord, 'qn');

        /**
         * tiny cell cho chữ Nôm (với style mặc định của tiny cell)
         */
        this._nomTinyCell = new VlsTplSubTinyCell(nomWord, 'nom');

        /**
         * chiều sắp xếp của các tiny cell trong cell này, thuộc tính này dùng khi lòng sớ là song ngữ
         */
        this._direction = direction || CELL_DIRECTION_VERTICAL;

        if (style) {
            this._style = style;
        } else {
            this._style = createStyle();
        }

        /**
         * là loại `static` hay `placeholder`, nếu là placeholder thì type chính là tên của placeholder,
         * chú ý tên của placeholder được bao bởi cặp dấu <>
         */
        this._cellType = type || CELL_TYPE_STATIC;

        /**
         * flag đánh dấu cell hiện tại được sẽ được sắp xếp như nào trong lòng sớ, các giá trị có thể
         * nhận của flag này tham khảo file constant.js, flag bắt đầu với tiền tố *CELL_ANCHOR_XXX* và
         * một cell có thể đồng thời được đánh dấu bằng nhiều flag.
         */
        this._anchor = 0;

        /**
         * cell này là placeholder nguyên thủy, khi chạy thực tế sẽ có nhiều placeholder khác được tự
         * động thêm vào để fit với dữ liệu thực, tuy nhiên các placeholder mới đấy luôn luôn có giá
         * trị placeholderOrigin là false. Khi serialize dữ liệu để lưu thì chỉ những cell placeholder
         * nguyên thủy được serialize.
         */
        this._placeholderOrigin = true;

        /**
         * lưu các thông tin tùy ý phụ thuộc theo từng loại cellType
         */
        this._metadata = undefined;
    }

    /**
     * Tinycell của Quốc ngữ
     */
    get qn() {
        return this._qnTinyCell;
    }

    /**
     * Tinycell của Nôm
     */
    get nom() {
        return this._nomTinyCell;
    }

    get direction() {
        return this._direction;
    }

    /**
     * Hướng sắp xếp của các tiny cell trong cell hiện tại, các giá trị có thể gán/nhận:
     * - horizontal
     * - vertical
     */
    set direction(value) {
        this._direction = value;
    }

    /**
     * Style hiện tại của cell
     */
    get style() {
        return this._style;
    }

    set style(newStyle) {
        this._style = newStyle;
    }

    /**
     * Loại cell gì?, giá trị gán/nhận hoặc là `static` hoặc là tên của placeholder,
     * tên của placeholder phải bao bởi cặp dấu `<>`
     */
    set cellType(type) {
        this._cellType = type;
    }

    get cellType() {
        return this._cellType;
    }

    set anchor(value) {
        this._anchor = value;
    }

    /**
     * Flag đánh dấu vị trí tương đối của cell trong lòng sớ
     */
    get anchor() {
        return this._anchor;
    }

    set placeholderOrigin(value) {
        this._placeholderOrigin = value;
    }

    get placeholderOrigin() {
        return this._placeholderOrigin;
    }

    /**
     * Cell này là song ngữ?
     */
    isMultiLang() {
        const qnWord = this.qn.word;
        const nomWord = this.nom.word;
        return (qnWord && nomWord && qnWord != ' ' && nomWord != ' ' && qnWord != '!@' && nomWord != '!@');
    }

    /**
     * Ước lượng kích thước của cell ứng với style hiện tại, hàm trả về
     * một tuple (width, height) tính theo pixel khi cell được render.
     *
     * Hàm chỉ ước lượng kích thước __width*height__ của __bounding box__ nhỏ nhất bao trọn
     * 2 tiny cell Quốc ngữ và Nôm (nếu có), phần margin của cell sẽ không được tính vào. Phần margin
     * của cell sế được để dành sử dụng khi tính toán sắp xếp lại các cell trên grid.
     *
     * Nếu ước lượng cho lòng sớ song ngữ thì hàm này sẽ giả thiết chữ Nôm đặt trước chữ Quốc ngữ
     * hoặc chữ Nôm đứng trên chữ Quốc ngữ
     *
     * Hàm trả về mảng __[ width, height ]__
     *
     * @param {object} engine instance của VlsTplEngine
     * @param {string} lang songngu | qn | nom
     */
    estimateSize(engine, lang = 'songngu') {
        let width = 0;
        let height = 0;
        if (!this.isFaked) {
            const [qnTxtWidth, qnTxtHeight] = this.qn.estimateTextSize(engine);
            const {
                top: qnTop, bottom: qnBottom, left: qnLeft, right: qnRight // eslint-disable-line
            } = this.qn.getMargin();

            const [nomTxtWidth, nomTxtHeight] = this.nom.estimateTextSize(engine);
            const {
                top: nomTop, bottom: nomBottom, left: nomLeft, right: nomRight // eslint-disable-line
            } = this.nom.getMargin();

            if (this.direction === CELL_DIRECTION_VERTICAL) {
                width = Math.max(qnTxtWidth, nomTxtWidth);
                if (lang === 'songngu' /* this.isMultiLang() */) {
                    height = qnTxtHeight + nomTxtHeight;
                    // TODO: chữ Nôm đặt trên chữ Quốc ngữ
                    // height += Math.max(nomBottom, qnTop);
                    height += (nomBottom + qnTop);
                } else if (lang === 'qn') {
                    height = qnTxtHeight;
                } else if (lang === 'nom') {
                    height = nomTxtHeight;
                }
            } else {
                height = Math.max(qnTxtHeight, nomTxtHeight);
                if (lang === 'songngu' /* this.isMultiLang() */) {
                    width = qnTxtWidth + nomTxtWidth;
                    // TODO: chữ Nôm đứng trước chữ Quốc ngữ
                    // width += Math.max(nomRight, qnLeft);
                    width += (nomRight + qnLeft);
                } else if (lang === 'qn') {
                    width = qnTxtWidth;
                } else if (lang === 'nom') {
                    width = nomTxtWidth;
                }
            }
        }
        return [width, height];
    }

    /**
     * Xuất style ra object, hàm yêu cầu truyền vào tỉ lệ co giãn font chữ, tỉ lệ này trong hầu hết các
     * trường hợp sẽ là 1.0, tuy nhiên trong một vài trường hợp khi render lòng sớ, font chữ của lòng
     * sớ được tự động căn chỉnh nên tỉ lệ này sẽ được dùng để đảm bảo khi xuất style lòng sớ để lưu thì
     * vẫn giữ nguyên được thiết lập font size gốc (do enduser thiết lập).
     *
     * @param {number} fontSizeScale tỉ lệ co giãn font chữ
     */
    toObject(fontSizeScale = 1.0) {
        return {
            qn: this.qn.toObject(fontSizeScale),
            nom: this.nom.toObject(fontSizeScale),
            // direction: this.direction,
            style: this.style.toObject(fontSizeScale),
            cellType: this.cellType,
            anchor: this.anchor,
            metadata: this.metadata || undefined,
        };
    }

    get isBeginColumn() {
        return (this.anchor & CELL_ANCHOR_BEGIN_COLUMN) === CELL_ANCHOR_BEGIN_COLUMN; // eslint-disable-line
    }

    get isEndColumn() {
        return (this.anchor & CELL_ANCHOR_END_COLUMN) === CELL_ANCHOR_END_COLUMN; // eslint-disable-line
    }

    get isSameColumn() {
        return (this.anchor & CELL_ANCHOR_SAME_COLUMN) === CELL_ANCHOR_SAME_COLUMN; // eslint-disable-line
    }

    /**
     * Cell loại faked (là kiểu đặc biệt dùng như một separator cho kiểu "ngắt dòng tín chủ")
     */
    get isFaked() {
        return this.cellType === CELL_TYPE_FAKED;
    }

    /**
     * Cell dữ liệu tĩnh
     */
    get isStatic() {
        return this.cellType === CELL_TYPE_STATIC;
    }

    /**
     * Gán tùy ý loại dữ liệu, phụ thuộc vào mục đích sử dụng của cell
     */
    set metadata(bundle) {
        this._metadata = bundle;
    }

    get metadata() {
        return this._metadata;
    }
}


/**
 * Tạo mới cell theo cấu hình mô tả trong tham số đầu vào `properties`, ví dụ cấu trúc của _properties_:
 * ```
 * {
 *   qn: {
 *     word: 'Nguyễn',
 *     lang: 'qn',
 *     style: {
 *       margin: 2, // hoặc { top: 2, left: 2, bottom: 2, right: 2 }
 *       fontName: 'UVNBoQuen',
 *       fontSize: 13,
 *     }
 *   },
 *   nom: {
 *     word: '',
 *     lang: 'nom',
 *     style: {
 *       margin: { top: 2, left: 2, bottom: 2, right: 2 },
 *       fontName: 'HAN NOM A',
 *       fontSize: 20,
 *       color: '#ff0000',
 *     }
 *   },
 *   direction: 'vertical',
 *   style : {
 *     fontName: 'Arial',
 *     fontSize: 20,
 *     color: '#000000',
 *     bgColor: '#ffffff',
 *     margin: 4,
 *     bold: false,
 *     italic: false,
 *     hAlign: 'auto',
 *     vAlign: 'auto',
 *   },
 *   cellType: 'static',
 *   anchor: 0,
 * }
 * ```
 * Nếu không truyền vào tham số `properties` hoặc `properties` là null/undefined thì hàm tạo một cell
 * với các thiết lập mặc định.
 *
 * @param {*} properties
 * @param {number} fontSizeScale tỉ lệ co giãn kích thước font chữ, giá trị phải >= 0.0, mặc định là 1.0
 */
export function createCell(properties, fontSizeScale = 1.0) {
    const {
        qn, nom, direction, style, cellType, anchor, metadata
    } = properties || {};
    const { word: qnWord, style: qnTinyCellStyle } = qn || {};
    const { word: nomWord, style: nomTinyCellStyle } = nom || {};

    // tạo mới cell theo cấu hình tham số đầu vào
    const cell = new VlsTplCell(qnWord, nomWord, direction, cellType, createStyle(style, true, fontSizeScale));
    cell.anchor = anchor || 0;
    cell.metadata = metadata;

    if (qnTinyCellStyle) {
        // cập nhật lại style của tiny cell Quốc ngữ theo cấu hình tham số truyền vào
        cell.qn.style = createStyle(qnTinyCellStyle, true, fontSizeScale);
    }

    if (nomTinyCellStyle) {
        // cập nhật lại style của tiny cell Nôm theo cấu hình tham số truyền vào
        cell.nom.style = createStyle(nomTinyCellStyle, true, fontSizeScale);
    }

    return cell;
}

/**
 * Tạo mới một cell loại faked
 */
export function createFakedCell() {
    const fakedCell = createCell({ cellType: CELL_TYPE_FAKED });
    fakedCell.style.margin = 0;
    fakedCell.style.fontSize = 0;
    fakedCell.qn.style.margin = 0;
    fakedCell.qn.style.fontSize = 0;
    fakedCell.nom.style.margin = 0;
    fakedCell.nom.style.fontSize = 0;
    fakedCell.direction = CELL_DIRECTION_HORIZONTAL;
    fakedCell.placeholderOrigin = false;
    return fakedCell;
}

/**
 * Tạo mới thêm cell kiểu placeholder từ cell đầu vào `originPlaceholderCell`
 * Cell mới tạo sẽ cùng chia sẻ style với cell `originPlaceholderCell`
 *
 * Hàm này dùng trong trường hợp điền dữ liệu vào cell placeholder.
 *
 * Chú ý cell trả lại của hàm này *`anchor = 0`* và *`placeholderOrigin = false`*, *lưu ý thiết lập
 * 2 tham số này theo mục đích sử dụng của cell*.
 *
 * @param {*} originPlaceholderCell instance kiểu VlsTplCell
 */
export function addCellPlaceholder(originPlaceholderCell) {
    if (!(originPlaceholderCell instanceof VlsTplCell) || originPlaceholderCell.cellType === CELL_TYPE_STATIC) {
        // throw new Error(`hàm yêu cầu truyền vào là một cell kiểu placeholder, input cell's type=${originPlaceholderCell.cellType}`);
        throw new WrongCellPlaceholderError(originPlaceholderCell.cellType);
    }
    const {
        qn, nom, direction, style, cellType
    } = originPlaceholderCell;
    const cell = new VlsTplCell(null, null, direction, cellType, cloneStyle(style));
    cell.qn.style = cloneStyle(qn.style);
    cell.nom.style = cloneStyle(nom.style);
    cell.placeholderOrigin = false;
    return cell;
}
