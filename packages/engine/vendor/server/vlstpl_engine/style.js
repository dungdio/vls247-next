/**
 * Cấu trúc dữ liệu style của một cell hoặc tiny cell
 */
import isNumber from 'lodash/isNumber';
import isNaN from 'lodash/isNaN';
import join from 'lodash/join';
import isBoolean from 'lodash/isBoolean';
import isNil from 'lodash/isNil';
import mapValues from 'lodash/mapValues';
import * as tplConst from './constant';


/**
 * Cấu trúc mô tả style của một cell hay tiny cell
 */
class CellStyle {
    constructor() {
        /**
         * tên font, tên này sẽ được mapping sang file font tương ứng
         */
        this._fontName = tplConst.VLSTPL_DEFAULT_FONT_NAME;

        /**
         * kích thước chữ tính theo pixel
         */
        this._fontSize = tplConst.VLSTPL_DEFAULT_FONT_SIZE;

        /**
         * màu chữ, ví dụ _#000000_ (màu đen)
         */
        this._color = tplConst.VLSTPL_DEFAULT_COLOR;

        /**
         * màu nền, ví dụ _#ffffff_ (màu trắng)
         */
        this._bgColor = tplConst.VLSTPL_DEFAULT_BG_COLOR;

        /**
         * lề của cell (cả 4 phía - top, left, botton, right), tính theo pixel
         */
        this._margin = {
            top: tplConst.VLSTPL_DEFAULT_MARGIN,
            bottom: tplConst.VLSTPL_DEFAULT_MARGIN,
            left: tplConst.VLSTPL_DEFAULT_MARGIN,
            right: tplConst.VLSTPL_DEFAULT_MARGIN
        };

        /**
         * chữ in đậm
         */
        this._isBold = false;

        /**
         * chữ in nghiêng
         */
        this._isItalic = false;

        /**
         * căn theo chiều ngang, các giá trị có thể gán _center_ | _right_ | _left_ | _auto_
         */
        this._horizontalAlignment = tplConst.CELL_ALIGNMENT_CENTER; // left | right | center | auto

        /**
         * căn theo chiều dọc, các giá trị có thể gán _center_ | _right_ | _left_ | _auto_
         */
        this._verticalAlignment = tplConst.CELL_ALIGNMENT_CENTER; // top | bottom | center | auto
    }

    /**
     * Merge các giá trị của `other` vào _style_ hiện tại, các _property_ khác _null/undefined_ của `other` 
     * sẽ được chọn và override các giá trị tương ứng của style hiện tại, nói cách khác các giá trị 
     * _null_/_undefined_ của `other` sẽ bị bỏ qua.
     * 
     * Sau khi merge, **_style_ hiện tại sẽ bị override bởi các giá trị mới**
     * 
     * @param {*} other instance của CellStyle
     */
    merge(other) {
        this._fontName = other.fontName || this._fontName;
        this._fontSize = other.fontSize || this._fontSize;
        this._color = other.color || this._color;
        this._bgColor = other.bgColor || this._bgColor;
        this._margin = other.margin ? { ...other.margin } : this._margin;
        this._isBold = isNil(other.bold) ? this._isBold : other.bold;
        this._isItalic = isNil(other.italic) ? this._isItalic : other.italic;
        this._horizontalAlignment = other.hAlign || this._horizontalAlignment;
        this._verticalAlignment = other.vAlign || this._verticalAlignment;
    }

    /**
     * Tương tự hàm `merge`, tuy nhiên hàm này tạo mới một đối tượng `CellStyle`
     * để chứa các giá trị sau khi merge giữa _style_ hiện tại và `other`.
     * 
     * Các giá trị của _style_ hiện tại sau khi gọi hàm này vẫn giữ nguyên không đổi.
     * 
     * @param {*} other instance của CellStyle
     */
    smartMerge(other) {
        const mergedStyle = new CellStyle();
        mergedStyle.merge(this);
        mergedStyle.merge(other);
        return mergedStyle;
    }

    get fontName() {
        return this._fontName;
    }

    /**
     * Thiết lập font cho cell
     */
    set fontName(name) {
        this._fontName = name;
    }

    get fontSize() {
        return this._fontSize;
    }

    /**
     * Thiết lập kích cỡ của chữ, theo đơn vị pixcel
     */
    set fontSize(value) {
        // trường hợp NaN thì fontSize tự động chuyển thành undefined
        this._fontSize = Math.round(value) || undefined;
    }

    get color() {
        return this._color;
    }

    /**
     * Đặt màu cho chữ, ví dụ __#1fb89e__
     */
    set color(value) {
        this._color = value;
    }

    get bgColor() {
        return this._bgColor;
    }

    /**
     * Đặt màu cho nền, ví dụ __#fff__
     */
    set bgColor(value) {
        this._bgColor = value;
    }

    get margin() {
        return this._margin;
    }

    /**
     * Thiết lập margin của cell, có thể truyền vào:
     * - số thực
     * - object {top, bottom, left, right}
     * - null/NaN/undefined sẽ tự động chuyển thành undefined
     */
    set margin(value) {
        if (isNumber(value) && !isNaN(value)) {
            const intValue = Math.round(value);
            this._margin = {
                left: intValue, top: intValue, right: intValue, bottom: intValue
            };
        } else if (!value) {
            // cho phép margin nhận giá trị undefined, kể cả khi value = NaN
            this._margin = value || undefined;
        } else {
            // an toàn nhất là tạo một bản copy object value để tránh hiện tượng 
            // giá trị margin bị thay đổi ngoài ý muốn
            const safeValues = mapValues(value, v => Math.round(v || 0));
            this._margin = {
                left: 0, top: 0, right: 0, bottom: 0, ...safeValues
            };
        }
    }

    get bold() {
        return this._isBold;
    }

    /**
     * On/Off kiểu chữ đậm
     */
    set bold(value) {
        this._isBold = value;
    }

    get italic() {
        return this._isItalic;
    }

    /**
     * On/Off kiểu chữ nghiêng
     */
    set italic(value) {
        this._isItalic = value;
    }

    get hAlign() {
        return this._horizontalAlignment;
    }

    /**
     * Alignment theo chiều ngang, chọn 1 trong các giá trị
     * - left
     * - center
     * - right
     * - auto
     */
    set hAlign(direction) {
        this._horizontalAlignment = direction;
    }

    get vAlign() {
        return this._verticalAlignment;
    }

    /**
     * Alignment theo chiều dọc, chọn 1 trong các giá trị
     * - top
     * - center
     * - bottom
     * - auto
     */
    set vAlign(direction) {
        this._verticalAlignment = direction;
    }

    /**
     * Xuất style ra object, hàm yêu cầu truyền vào tỉ lệ co giãn font chữ, tỉ lệ này trong hầu hết các 
     * trường hợp sẽ là 1.0, tuy nhiên trong một vài trường hợp khi render lòng sớ, font chữ của lòng
     * sớ được tự động căn chỉnh nên tỉ lệ này sẽ được dùng để đảm bảo khi xuất style lòng sớ để lưu thì
     * vẫn giữ nguyên được thiết lập font size gốc (do enduser thiết lập).
     * 
     * @param {number} fontSizeScale tỉ lệ co giãn font chữ, luôn >= 0.0, mặc định là 1.0
     */
    toObject(fontSizeScale = 1.0) {
        return {
            fontName: this.fontName,
            fontSize: Math.round(this.fontSize * fontSizeScale) || undefined,
            color: this.color,
            bgColor: this.bgColor,
            margin: this.margin,
            bold: this.bold,
            italic: this.italic,
            hAlign: this.hAlign,
            vAlign: this.vAlign,
        };
    }

    /**
     * Chuyển từ style object sang inline style dùng trong HTML
     * 
     * @param {boolean} isTinyCell 
     * @param {boolean} isQn 
     * @param {string} direction vertical | horizontal | null
     */
    toInlineStyle(isTinyCell, isQn, direction) {
        const styleElts = [];
        if (this.bgColor) styleElts.push(`background-color: ${this.bgColor}`);
        if (this.color) styleElts.push(`color: ${this.color}`);
        if (this.fontName) styleElts.push(`font-family: ${this.fontName}`);
        if (this.fontSize) styleElts.push(`font-size: ${this.fontSize}px`);
        if (this.bold) styleElts.push('font-weight: bold');
        if (this.italic) styleElts.push('font-style: italic');
        if (this.margin) {
            const {
                top, right, bottom, left
            } = this.margin;
            let mValue;
            if (isTinyCell) {
                // margin cho tiny cell
                if (direction === tplConst.CELL_DIRECTION_VERTICAL) {
                    mValue = isQn ? `${top}px 0 0 0` : `0 0 ${bottom}px 0`;
                } else {
                    mValue = isQn ? `0 0 0 ${left}px` : `0 ${right}px 0 0`;
                }
            } else {
                // margin cho cell
                mValue = `${top}px ${right}px ${bottom}px ${left}px`;
            }
            styleElts.push(`margin: ${mValue}`);
        }
        if (!isNil(direction)) {
            const flexDirection = direction === tplConst.CELL_DIRECTION_HORIZONTAL ? 'row' : 'column';
            const flexFlow = `flex-flow: ${flexDirection} nowrap`;
            let justifyContent; // flex alignment in horizontal
            let alignItems; // flex alignment in vertical
            if (isTinyCell && this.hAlign) {
                // tinycell chỉ áp dụng canh theo chiều ngang
                let textAlign = this.hAlign;
                if (textAlign === 'auto') textAlign = 'justify';
                styleElts.push(`text-align: ${textAlign}`);
            } else if (this.hAlign) {
                // chỉ áp dụng cho container các cell/tinycell
                if (this.hAlign === 'auto') {
                    justifyContent = 'space-between';
                } else if (this.hAlign === 'left') {
                    justifyContent = 'flex-start';
                } else if (this.hAlign === 'right') {
                    justifyContent = 'flex-end';
                } else {
                    justifyContent = 'center';
                }
                justifyContent = `justify-content: ${justifyContent}`;
            }
            if (!isTinyCell && this.vAlign) {
                // chỉ áp dụng cho container các cell/tinycell
                if (this.vAlign === 'top') {
                    alignItems = 'flex-start';
                } else if (this.vAlign === 'bottom') {
                    alignItems = 'flex-end';
                } else if (this.vAlign === 'auto') {
                    alignItems = 'flex-start';
                } else {
                    alignItems = 'center';
                }
                alignItems = `align-items: ${alignItems}`;
            }
            if (justifyContent || alignItems) {
                styleElts.push(flexFlow);
                styleElts.push('flex: 1 0 auto'); // enable flex grow equaly, no shrink and auto flex-basis
                if (justifyContent) styleElts.push(justifyContent);
                if (alignItems) styleElts.push(alignItems);
            }
        } else {
            /*
             * trường hợp này xẩy ra khi cell (phân biệt với tiny cell) được dùng để chứa text, ví dụ
             * khi sớ chữ Quốc ngữ hoặc chữ Nôm, lúc này direction không có ý nghĩa với cell (direction = null)
             * do vậy cần đưa thêm thuộc tính flex (vì cell này sẽ thuộc một cột nào đó) và text-align để
             * điều khiển các sắp xếp text trong cell.
             */
            styleElts.push('flex: 1 0 auto'); // enable flex grow equaly, no shrink and auto flex-basis
            let textAlign = this.hAlign || 'center';
            if (textAlign === 'auto') textAlign = 'justify';
            styleElts.push(`text-align: ${textAlign}`);
        }
        return join(styleElts, ';');
    }
}

/**
 * Tạo mới một `style` theo cấu hình truyền vào từ tham số `properties`, ví dụ cấu trúc của `properties`:
 * ```
 * {
 *   fontName: 'Roboto',
 *   fontSize: 15,
 *   color: '#000000',
 *   bgColor: '#ffffff',
 *   margin: { top: 3, right: 3, bottom: 3, left: 3 }, // hoặc dùng dạng rút gọn "margin: 3"
 *   bold: false,
 *   italic: false,
 *   hAlign: 'auto',
 *   vAlign: 'auto'
 * }
 * ```
 * Nếu giá trị của tham số `properties` là _empty_ thì hàm trả về đối tượng style theo cấu hình mặc định
 * 
 * @param {*} properties 
 * @param {boolean} hasDefault
 * @param {number} fontSizeScale tỉ lệ scale font chữ, nhận giá trị >= 0.0, mặc định là 1.0
 */
export function createStyle(properties, hasDefault = true, fontSizeScale = 1.0) {
    const {
        fontName,
        fontSize,
        color,
        bgColor,
        margin,
        bold,
        italic,
        hAlign,
        vAlign,
    } = properties || {};
    const style = new CellStyle();
    let marginValue = margin;
    if (!marginValue) {
        if (marginValue !== 0) {
            marginValue = hasDefault ? tplConst.VLSTPL_DEFAULT_MARGIN : undefined;
        }
    }
    style.fontName = fontName || (hasDefault ? tplConst.VLSTPL_DEFAULT_FONT_NAME : undefined);
    style.fontSize = (fontSize || (hasDefault ? tplConst.VLSTPL_DEFAULT_FONT_SIZE : undefined)) * fontSizeScale || undefined;
    style.color = color || (hasDefault ? tplConst.VLSTPL_DEFAULT_COLOR : undefined);
    style.bgColor = bgColor; // mặc định sẽ là undefined tức là sẽ để browser quyết định màu nền của cell
    style.margin = marginValue;
    style.bold = isBoolean(bold) ? bold : undefined;
    style.italic = isBoolean(italic) ? italic : undefined;
    style.hAlign = hAlign || (hasDefault ? tplConst.CELL_ALIGNMENT_AUTO : undefined);
    style.vAlign = vAlign || (hasDefault ? tplConst.CELL_ALIGNMENT_AUTO : undefined);
    return style;
}

/**
 * Clone style từ mẫu có sẵn, hàm trả về một instance mới độc lập với `style`
 * 
 * @param {CellStyle} style style muốn clone
 */
export function cloneStyle(style) {
    const clone = new CellStyle();
    clone.merge(style);
    return clone;
}

export default CellStyle;
