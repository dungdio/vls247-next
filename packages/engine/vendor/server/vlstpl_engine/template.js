/**
 * Cấu trúc template của lòng sớ
 */
import cloneDeep from 'lodash/cloneDeep';
import isEmpty from 'lodash/isEmpty';
import assign from 'lodash/assign';
import reverse from 'lodash/reverse';
import forOwn from 'lodash/forOwn';
import map from 'lodash/map';
import join from 'lodash/join';
import each from 'lodash/each';
import range from 'lodash/range';
import isNil from 'lodash/isNil';
import mapValues from 'lodash/mapValues';
import capitalize from 'lodash/capitalize';
import fill from 'lodash/fill';
import { createCell, addCellPlaceholder, createFakedCell, VlsTplCell } from './cell';
import { createStyle } from './style';
import * as tplConst from './constant';
import {
    WidthExcessiveError,
    HeightExcessiveError,
    TooManyCellSameColumnError,
    CPCError,
    VLSFontSizeNegative,
    VLSTemplatePaperDoesNotExist,
} from './exceptions';
import commonUtils from '../utils/common';
import Logger from '../utils/Logger';
import bgBase64Map from './bg_base64_map';

/**
 * Chọn ảnh nền giấy gần nhất với kích thước render — port 1:1 từ bundle gốc
 * (`main.prod.js` @2353443, emit @2354586): khoảng cách Euclid theo cả 2 chiều, xa quá 600px thì rơi về a3s.
 */
const PAPER_BG_SHAPES = [
    { key: 'a3s', w: 1760, h: 1106 },
    { key: 'a3', w: 1571, h: 1095 },
    { key: 'long', w: 2063, h: 1106 },
    { key: 'super_long', w: 2959, h: 1109 },
    { key: 'a2', w: 2252, h: 1559 },
];

function pickPaperBackground(width, height) {
    const dist = (x, y, w, h) => Math.hypot(x - w, y - h);
    let best = PAPER_BG_SHAPES[0];
    let min = Infinity;
    for (const shape of PAPER_BG_SHAPES) {
        const d = Math.min(dist(width, height, shape.w, shape.h), dist(width, height, shape.h, shape.w));
        if (d < min) {
            min = d;
            best = shape;
        }
    }
    const key = min > 600 ? 'a3s' : best.key;
    return bgBase64Map[key] || bgBase64Map.a3s;
}

// const htmlMinify = require('html-minifier').minify;

class VlsTplTemplate {
    /**
     * Khởi tạo object handling template lòng sớ, `flexDirection` dùng để sắp xếp các tiny cell qn và nom
     * khi lòng sớ là song ngữ, nếu `flexDirection` là undefined thì thứ tự và hướng sắp xếp các tiny cell
     * sẽ phụ thuộc vào CSS class `cellmultilang`, nếu CSS class này không tồn tại thì thứ tự sắp xếp và
     * hướng các tiny cell sẽ là kết hợp của DOM container và thiết lập mặc định của Browser.
     *
     * @param {string} flexDirection row | column | row-reverse | column-reverse | undefined
     * @param {number} fontSz fontsize hiển để hiển thị tương ứng với lòng sớ, nếu không truyền thì lấy thông
     *      tin fontsize từ template.
     * @param {string} paper loại giấy mà template sẽ được căn chỉnh để fit nhất
     * @param {string} kind loại hình lòng sớ (tradition hay modern)
     * @param {string} lang ngôn ngữ của lòng sớ (songngu | qn | nom)
     */
    constructor(flexDirection = undefined, fontSz = undefined, paper = undefined, kind = undefined, lang = 'nom') {
        /**
         * chỉ có tác dụng vói lòng sớ song ngữ
         * column / row / row-reverse / column-reverse / undefined
         * nếu là undefined thì thứ tự sắp xếp các cell qn và nom sẽ kế thừa setting
         * của DOM container (như tính chất của CSS)
         *
         * `flexDirection` dùng cho việc render (hiển thị) lòng sớ, phân biệt với `cell.direction` với ý
         * nghĩa tương tự nhưng dùng khi estimate kích thước của cell
         */
        this._flexDirection = flexDirection;

        /**
         * mỗi template lòng sớ đều có nhúng sẵn fontSize và giá trị này sẽ được lưu vào template sau
         * mỗi lần render thành công, tuy nhiên trong trường hợp render lỗi vì giá trị fontSize này không
         * thể giảm quá bé thì đấy là lúc cần đến `fontSz` để lòng sớ có thể hiển thị lại, giá trị `fontSz`
         * sẽ được test trên các bộ sớ cung cấp để đảm bảo lòng sớ nào cũng có thể hiển thị được.
         */
        this._fontSz = fontSz;

        /**
         * Loại giấy mà template sẽ được căn chỉnh để fit nhất
         */
        this._paper = paper || tplConst.PAPER_A3;

        /* loại sớ: truyền thống hoặc hiện đại */
        this._worshipType = kind;

        /**
         * liêm luật sớ, lề trên của lá sớ (theo pixel)
         */
        this._paddingTop = tplConst.TEMPLATE_DEFAULT_PADDING_TOP;
        this._originPaddingTop = undefined;

        /**
         * liêm luật sớ, lề dưới của lá sớ (theo pixel)
         */
        this._paddingBottom = tplConst.TEMPLATE_DEFAULT_PADDING_BOTTOM;
        this._originPaddingBottom = undefined;

        this._paddingLeft = tplConst.TEMPLATE_DEFAULT_PADDING_LEFT;
        this._originPaddingLeft = undefined;

        this._paddingRight = tplConst.TEMPLATE_DEFAULT_PADDING_RIGHT;
        this._originPaddingRight = undefined;

        /**
         * số chữ tối đa trên một cột, trong một số trường hợp phải co chữ để đảm bảo ràng buộc thì
         * số cell có thể tăng vượt quá giá trị này.
         */
        this._cellsPerColumn = tplConst.TEMPLATE_DEFAULT_MAX_WORDS_PER_COLUMN;
        this._originCPC = undefined;

        /**
         * chiều rộng của lá sớ, theo pixel
         */
        this._width = tplConst.TEMPLATE_DEFAULT_WIDTH;
        this._originWidth = undefined;

        /**
         * chiều cao của lá sớ, theo pixel
         */
        this._height = tplConst.TEMPLATE_DEFAULT_HEIGHT;
        this._originHeight = undefined;

        /**
         * danh sách các cell thuộc về template
         */
        this._cells = [];

        /**
         * đánh dấu các cell cần được highlight
         */
        this._highlightCells = [];

        /**
         * Khi một chuỗi các cell được đánh dấu là same column nhưng đồng thời chuỗi này cũng phải
         * hoặc move toàn bộ chuỗi sang cột mới hoặc các kí tự trong chuỗi hiện tại phải bị co lại để
         * chuỗi các cell này có thể đặt vừa khớp vào cột hiện tại, vậy tỉ lệ khai báo ở đây là tỉ lệ
         * quyết định nếu tỉ lệ nếu lớn hơn giá trị khai báo thì sẽ chuyển chuỗi các cell sang cột mới
         * ngược lại thì sắp xếp lại các cell của cột hiện tại để đảm bảo chuỗi các cell được đánh dấu
         * same column luôn nằm trên một cột.
         */
        this._forwardOverBackwardMin = tplConst.TEMPLATE_FORWARD_OVER_BACKWARD_MINIMUM;

        /**
         * thông tin kích thước và tọa độ của dấu triện
         */
        this._seal = undefined;

        this._lang = lang || 'nom';
    }

    _detectCellDirection() {
        if (this.flexDirection) {
            return this.flexDirection.startsWith('row') ? tplConst.CELL_DIRECTION_HORIZONTAL : tplConst.CELL_DIRECTION_VERTICAL;
        }
        return null;
    }

    /**
     * Parsing template (object) thành đối tượng _VlsTplTemplate_
     * Cấu trúc của template tuân theo format sau:
     * `
     * {
     *   A3: {
     *     paddingTop: 80,
     *     paddingBottom: 20,
     *     paddingLeft: 15,
     *     paddingRight: 20,
     *     width: 1500,
     *     height: 1250,
     *     cellsPerColumn: 50,
     *     cells: [...],
     *     seal: {...}
     *   },
     *   A3s: {
     *     paddingTop: 80,
     *     paddingBottom: 20,
     *     paddingLeft: 35,
     *     paddingRight: 40,
     *     width: 1700,
     *     height: 1300,
     *     cellsPerColumn: 60,
     *     cells: [...],
     *     seal: {...}
     *   },
     *   ...
     * }
     * `
     *
     * Hàm trả về `this`
     *
     * @param {*} template template của lòng sớ
     * @param {number} fontSizeScale tỉ lệ co giãn kích thước font chữ, luôn >= 0.0, mặc định là 1.0
     */
    fromJson(template, fontSizeScale = 1.0) {
        // const tpl = JSON.parse(template);
        // const tpl = template;
        // const {
        //     paddingTop, paddingBottom, width, height, cellsPerColumn, cells
        // } = tpl;
        // this.padTop = paddingTop || tplConst.TEMPLATE_DEFAULT_PADDING_TOP;
        // this.padBottom = paddingBottom || tplConst.TEMPLATE_DEFAULT_PADDING_BOTTOM;
        // this.width = width || tplConst.TEMPLATE_DEFAULT_WIDTH;
        // this.height = height || tplConst.TEMPLATE_DEFAULT_HEIGHT;
        // this.cellsPerColumn = cellsPerColumn || tplConst.TEMPLATE_DEFAULT_MAX_WORDS_PER_COLUMN;
        const templatePaper = template[this.paper];
        if (!templatePaper) {
            Logger.error(`Không tìm thấy template tương ứng với paper ${this.paper} trong database`);
            throw new VLSTemplatePaperDoesNotExist(this.paper);
        }
        const {
            paddingTop, paddingBottom, paddingLeft, paddingRight, width, height, cellsPerColumn, cells, seal
        } = templatePaper;
        this._originPaddingTop = paddingTop;
        this._originPaddingBottom = paddingBottom;
        this._originPaddingLeft = paddingLeft;
        this._originPaddingRight = paddingRight;
        this._originWidth = width;
        this._originHeight = height;
        this.padTop = paddingTop || tplConst.TEMPLATE_DEFAULT_PADDING_TOP;
        this.padBottom = paddingBottom || tplConst.TEMPLATE_DEFAULT_PADDING_BOTTOM;
        this.padLeft = paddingLeft || tplConst.TEMPLATE_DEFAULT_PADDING_LEFT;
        this.padRight = paddingRight || tplConst.TEMPLATE_DEFAULT_PADDING_RIGHT;
        this.width = width || tplConst.TEMPLATE_DEFAULT_WIDTH;
        this.height = height || tplConst.TEMPLATE_DEFAULT_HEIGHT;
        this.cellsPerColumn = cellsPerColumn || tplConst.TEMPLATE_DEFAULT_MAX_WORDS_PER_COLUMN;
        this._originCPC = cellsPerColumn;
        this._seal = seal;
        if (this.worshipType === 'tradition') {
            const cellDirection = this._detectCellDirection();
            each(cells, cellProperties => {
                // direction của cell sẽ được tùy chỉnh theo giá trị của flexDirection
                // nếu flexDirection=undefined thì direction sẽ lấy theo giá trị được lưu trong template của lòng sớ
                if (cellDirection) {
                    cellProperties.direction = cellDirection;
                }
                const cell = createCell(cellProperties, fontSizeScale);
                // áp đặt fontSize hiển thị lòng sớ
                if (this._fontSz) {
                    cell.qn.fontSize = this._fontSz;
                    cell.nom.fontSize = this._fontSz;
                }
                this.cells.push(cell);
            });
        } else {
            Logger.debug('load template lòng sớ loại', this.worshipType);
            this._cells = cells; // cells lúc này sẽ có type là string
        }
        return this;
    }

    /**
     * Xuất dữ liệu hiện tại ra template dạng JSON, dù template hiện tại để fillup dữ liệu vào
     * thì hàm này vẫn chỉ xuất ra template các cell placeholder và bỏ qua hết dữ liệu mới đẩy vào
     * tuy nhiên style của các cell thì được giữ nguyên và lưu vào template.
     *
     * Hàm trả về template object được format theo kiểu JSON.
     *
     * @param {number} fontSizeScale tỉ lệ co giãn font chữ
     */
    toJson(fontSizeScale = 1.0) {
        const plainObjectCells = [];
        each(this.cells, (cell, cellIdx) => {
            // danh sách cell có thể chứa các cell "added placeholder", những cell này không
            // được lưu vào template
            const {
                placeholderOrigin, isStatic, isFaked, metadata
            } = cell;
            const { noSaved } = metadata || {};
            const savingStaticCell = isStatic && !noSaved;
            const savingPlaceholderCell = placeholderOrigin;
            const savingFakeCell = isFaked && !noSaved;
            if (
                // cell.placeholderOrigin || cell.isStatic ||
                // (cell.isFaked && cell.metadata && !cell.metadata.noSaved)
                savingStaticCell || savingPlaceholderCell || savingFakeCell
            ) {
                if (!cell.isStatic) {
                    // strip hết dữ liệu của các cell placeholder trước khi lưu
                    cell.qn.word = undefined;
                    cell.nom.word = undefined;
                }
                // else if (cell.qn.word !== '!@' && cell.nom.word !== '!@') {
                // }
                plainObjectCells.push(cell.toObject(fontSizeScale));
            }
        });
        const template = {
            paddingTop: isNil(this._originPaddingTop) ? this.padTop : this._originPaddingTop,
            paddingBottom: isNil(this._originPaddingBottom) ? this.padBottom : this._originPaddingBottom,
            paddingLeft: isNil(this._originPaddingLeft) ? this.padLeft : this._originPaddingLeft,
            paddingRight: isNil(this._originPaddingRight) ? this.padRight : this._originPaddingRight,
            width: isNil(this._originWidth) ? this.width : this._originWidth,
            height: isNil(this._originHeight) ? this.height : this._originHeight,
            cellsPerColumn: isNil(this._originCPC) ? this.cellsPerColumn : this._originCPC,
            cells: plainObjectCells,
            seal: this._seal,
        };
        // return JSON.stringify(template);
        return template;
    }

    /**
     * Hàm xử lý dữ liệu `cellProperty` (cấu trúc dữ liệu điền vào các cell placeholder), tùy thuộc loại
     * `cellType` mà cấu trúc dữ liệu `cellProperty` sẽ mỗi khác, tuy nhiên chỉ có 2 cấu trúc của `cellProperty`
     * như sau
     * ```
     * { // cấu trúc này thường dùng cho các placeholder như địa chỉ, tín chủ, gia tiên, ...
     *   qn: [ // mảng của mảng
     *     ['A', 'B', 'C', 'D',], // group 0
     *     ['Z', 'Y', 'X', 'V', 'W'] // group 1
     *   ],
     *   nom: [ // mảng của mảng
     *     ['祖', '久', '戉', '社'], // group 0
     *     ['临', '城', '圃', '河', '㘨'] // group 1
     *   ]
     * }
     *
     * { // cấu trúc này thường dùng cho các placeholder như mùa cúng, năm cúng, hưởng thọ, ...
     *   qn: ['A', 'B', 'C', 'D',], // group 0
     *   nom: ['祖', '久', '戉', '社'] // group 0
     * }
     * ```
     *
     * Hàm trả về mảng mà mỗi phần tử là một tuple 3 phần tử **(qn, nom, group)**, group được đánh số từ 0.
     *
     * @param {string} cellType loại cell gì, ví dụ *<địa chỉ>*, *<tín chủ>*, ...
     * @param {*} cellProperty là dict _{ qn: [...], nom: [...] }_ hoặc _{ nom: [...] }_ hoặc _{ qn: [...] }_
     * @param {string} lang ngôn ngữ dùng trong lòng sớ, các giá trị có thể gán qn | nom | songngu
     */
    _preprocessDataFillup(cellType, cellProperty) { // eslint-disable-line
        /*
         * `qn` và `nom` lần lượt là mảng các từ cần điền vào placeholder, ví dụ
         * placeholder <họ tên> thì mảng qn = ['Nguyễn', 'Văn', 'A'] và nom = ['阮', '文', '亞']
         */
        const { qn, nom } = cellProperty;
        const qnArr = qn || [];
        const nomArr = nom || [];
        const n = Math.max(qnArr.length, nomArr.length); // số group lớn nhất giữa qn và nom
        const results = [];

        // TODO: bổ sung thêm các case tương ứng với các placeholder (được thêm mới)
        switch (cellType) {
            case tplConst.CELL_PLACEHOLDER_DIACHI:
            case tplConst.CELL_PLACEHOLDER_DANH_SACH_TIN_CHU:
            case tplConst.CELL_PLACEHOLDER_DANH_SACH_CHINH_TIEN:
            case tplConst.CELL_PLACEHOLDER_DANH_SACH_GIA_TIEN:
            case tplConst.CELL_PLACEHOLDER_DANH_SACH_DUONG_SO_DUONG:
            case tplConst.CELL_PLACEHOLDER_DANH_SACH_DUONG_SO_AM:
            case tplConst.CELL_PLACEHOLDER_DANH_SACH_TIN_CHU_QUOC_NGU:
            case tplConst.CELL_PLACEHOLDER_NGACH_SO_TU_DONG:
            case tplConst.CELL_PLACEHOLDER_NGACH_SO_RIENG:
            case tplConst.CELL_PLACEHOLDER_NGACH_SO_MAC_DINH:
            case tplConst.CELL_PLACEHOLDER_NGACH_SO_CO_DINH:
                // loại 1: qn và nom là mảng của mảng
                for (let i = 0; i < n; i++) {
                    const qnEltList = qnArr[i] || [];
                    const nomEltList = nomArr[i] || [];
                    const qnEltCount = qnEltList.length;
                    const nomEltCount = nomEltList.length;
                    const count = Math.max(qnEltCount, nomEltCount);
                    for (let j = 0; j < count; j++) {
                        const qnWord = qnEltList[j];
                        const nomWord = nomEltList[j];
                        results.push([qnWord, nomWord, i]); // tuple (qn, nom, group)
                    }
                }
                break;

            case tplConst.CELL_PLACEHOLDER_TEN_SO:
            case tplConst.CELL_PLACEHOLDER_TEN_CHU_HO:
            case tplConst.CELL_PLACEHOLDER_TEN_CON_QUOC_NGU:
            case tplConst.CELL_PLACEHOLDER_TEN_CHINH_TIEN_QUOC_NGU:
            case tplConst.CELL_PLACEHOLDER_XUNG_HO_CHINH_TIEN_QUOC_NGU:
                // loại 3: qn và nom là mảng và tên chủ hộ, tên con quốc ngữ (sớ khoán) và tên sớ luôn là chữ quốc ngữ
                for (let i = 0; i < n; i++) {
                    const qnWord = qnArr[i];
                    const nomWord = nomArr[i];
                    if (this.wsLang === 'songngu') {
                        results.push([qnWord, undefined, 0]); // tuple (qn, nom, group)
                    } else {
                        results.push([qnWord, nomWord, 0]); // tuple (qn, nom, group)
                    }
                }
                break;

            default:
                // loại 2: qn và nom là mảng
                for (let i = 0; i < n; i++) {
                    const qnWord = qnArr[i];
                    const nomWord = nomArr[i];
                    results.push([qnWord, nomWord, 0]); // tuple (qn, nom, group)
                }
                break;
        }
        // mảng các tuple (qnWord, nomWord, group)
        return results;
    }

    /**
     * Tìm các white cell từ cột gần nhất, các white cells này sẽ được padding lên phía trên các cột sinh ra khi điền dữ liệu vào placeholder
     * @param {array} rtCells runtime cells
     */
    _buildWhiteCellsForPlaceholder(rtCells) { // eslint-disable-line
        const whiteCells = [];
        // const cellDirection = this._detectCellDirection();
        for (let i = rtCells.length - 1; i >= 0; i--) {
            const cell = rtCells[i];
            if (cell.isStatic) {
                if (cell.nom.word === ' ' && cell.qn.word === ' ') {
                    // const direction = cellDirection || cell.direction;
                    const newWhiteCell = createCell(cell /* { ...cell, direction } */);
                    newWhiteCell.metadata = { noSaved: true };
                    newWhiteCell.placeholderOrigin = false; // cần thiết để khi lưu lòng sớ thì bỏ qua các white cells này
                    whiteCells.push(newWhiteCell);
                } else {
                    whiteCells.push(null);
                }
            }
            if (cell.isBeginColumn) break;
        }
        whiteCells.reverse();
        const pos = whiteCells.indexOf(null);
        // bỏ đi phần dư thừa phía sau vì đấy là các phần tử padding cuối dòng
        return whiteCells.slice(0, pos < 0 ? whiteCells.length : pos);
    }

    /**
     * Điền dữ liệu vào mẫu lòng sớ và trả về cấu trúc dữ liệu sẵn sàng (ready datastructure), từ cấu trúc
     * dữ liệu này có thể export ra HTML để render lòng sớ.
     *
     * Ví dụ cấu trúc của properties cần truyền vào:
     * ```
     * {
     *   <hoten>: {
     *     qn: ['Nguyễn', 'Văn', 'A'],
     *     nom: ['阮', '文', '亞'],
     *   },
     *   ...
     * }
     * ```
     * nếu chỉ có dữ liệu `qn` thì ready datastructure có thể để dạng:
     * ```
     * {
     *   <hoten>: {
     *     qn: ['Nguyễn', 'Văn', 'A']
     *   },
     *   ...
     * }
     * ```
     * Hàm trả về chính đối tượng `this
     * `
     * @param {*} properties dữ liệu cần điền vào lòng sớ
     */
    fillup(properties) {
        if (this.worshipType === 'tradition') {
            let latestAboveFakedCell;
            const dummyBelowFakedCell = {
                qn: {}, nom: {}, anchor: 0
            };
            // lưu các cell sau khi điền dữ liệu vào các cell placeholder, số lượng cell sẽ tăng lên so với this.cells
            const runtimeCells = [];
            this._highlightCells = [];
            // duyệt qua tất cả các cell của template sớ
            each(this.cells, cell => {
                if (cell.isStatic || cell.isFaked) {
                    runtimeCells.push(cell);
                    if (cell.isFaked && cell.metadata.pos === 'start') {
                        latestAboveFakedCell = cell;
                    }
                } else {
                    const cellProperty = properties[cell.cellType];
                    if (cellProperty) {
                        // Logger.debug('==>> xử lý cell', cell.cellType, cellProperty);
                        const tripleArr = this._preprocessDataFillup(cell.cellType, cellProperty);
                        const posOfPlaceholderOriginCell = runtimeCells.length;
                        let alreadyMarked = false;
                        // duyệt qua các dữ liệu cần điền vào placeholder, có bao nhiêu dữ liệu thì có bấy nhiêu
                        // placeholder mới được thêm mới
                        let currGroup = 0;
                        // white cells điển vào phía trên các cột (tính từ cột 1 trở đi nếu dữ liệu điền vào placeholder sinh ra nhiều cột)
                        const whiteCells = this._buildWhiteCellsForPlaceholder(runtimeCells);
                        each(tripleArr, (triple, idx) => {
                            const rtCell = addCellPlaceholder(cell);
                            // group được đánh số từ 0 trở lên, để phân biệt các nhóm với nhau
                            // thích hợp dùng cho trường hợp như "ngắt dòng tín chủ"
                            const [qnWord, nomWord, group] = triple;
                            rtCell.qn.word = qnWord;
                            rtCell.nom.word = nomWord;

                            if (cell.isSameColumn) {
                                // chuyển lên đầu để tối ưu hóa performance sinh HTML cho lòng sớ
                                rtCell.anchor = rtCell.anchor | tplConst.CELL_ANCHOR_SAME_COLUMN; // eslint-disable-line
                            } else if (
                                !alreadyMarked &&
                                ((idx === 0 && cell.isBeginColumn) || (idx === (tripleArr.length - 1) && cell.isEndColumn))
                            ) {
                                // đánh dấu một phần tử của placeholder là nguyên thủy để sau này xuất template
                                // ra JSON, điều này có nghĩa là style của placeholder sau khi xuất cũng chính là
                                // style của phần tử này.
                                rtCell.placeholderOrigin = true;
                                rtCell.anchor = cell.anchor;
                                alreadyMarked = true;
                                Logger.error('>>> Tool gen template đang có vấn đề khi sinh lòng sớ từ file excel, hãy kiểm tra lại flags của 2 faked cells đầu và cuối <<<');
                            }
                            // else if (cell.isSameColumn) {
                            //     rtCell.anchor = rtCell.anchor | tplConst.CELL_ANCHOR_SAME_COLUMN; // eslint-disable-line
                            // }

                            // nếu là group khác thì tự động đánh dấu thêm cột mới để chứa group này
                            if (group !== currGroup) {
                                // rtCell.anchor = rtCell.anchor | tplConst.CELL_ANCHOR_BEGIN_COLUMN; // eslint-disable-line
                                currGroup = group;
                                // runtimeCells.push(createFakedCell()); // thêm cell faked để phân biệt 2 cột "ngắt dòng tín chủ"

                                const belowAdjustmentCell = this.createAdjustmentCell(dummyBelowFakedCell);
                                runtimeCells.push(belowAdjustmentCell);

                                // điền vào các white cells nếu có
                                runtimeCells.push(...whiteCells);

                                const aboveAdjustmentCell = this.createAdjustmentCell(latestAboveFakedCell, whiteCells.length ? tplConst.CELL_ANCHOR_SAME_COLUMN : tplConst.CELL_ANCHOR_BEGIN_COLUMN);
                                runtimeCells.push(aboveAdjustmentCell);
                            }
                            runtimeCells.push(rtCell);
                            this._highlightCells.push(runtimeCells.length - 1);
                        });
                        if (!alreadyMarked && tripleArr.length > 0) {
                            // cần đánh dấu một phần tử là nguyên thủy, nên chọn là phần tử đầu
                            // trường hợp này xẩy ra khi cell placeholder không được đặt giá trị anchor (anchor=0)
                            // hoặc anchor là same column
                            const rtCell = runtimeCells[posOfPlaceholderOriginCell];
                            rtCell.placeholderOrigin = true;
                            rtCell.anchor = cell.anchor;
                        }
                    } else {
                        // cell là placeholder nhưng dữ liệu cung cấp lại không có cellType tương ứng với cell này
                        // nhưng ta vẫn sẽ đẩy ngược cell này ra kết quả để enduser ra quyết định cuối cùng
                        runtimeCells.push(cell);
                        this._highlightCells.push(runtimeCells.length - 1);
                    }
                }
            });
            // update lại giá trị các thuộc tính của các belowFakedCell
            let latestBelowFakedCell;
            let markBelowAdjustmentCell = false;
            for (let i = runtimeCells.length - 1; i >= 0; i--) {
                const cell = runtimeCells[i];
                if (cell.isFaked) {
                    if (cell.metadata.pos === 'end') {
                        latestBelowFakedCell = cell;
                    } else if (cell.metadata.pos === 'middle') {
                        if (markBelowAdjustmentCell && latestBelowFakedCell) {
                            cell.style = latestBelowFakedCell.style;
                            cell.qn.style = latestBelowFakedCell.qn.style;
                            cell.nom.style = latestBelowFakedCell.nom.style;
                            cell.anchor = cell.anchor | latestBelowFakedCell.anchor; // eslint-disable-line
                        }
                        markBelowAdjustmentCell = !markBelowAdjustmentCell;
                    }
                }
            }
            this._cells = runtimeCells;
        } else {
            Logger.debug('chỉ loại sớ tradition mới cần thao tác fillup');
        }
        return this;
    }

    /**
     * Kiểm duyệt lại các cell static (tĩnh) xem những cell nào cần được edit nội dung,
     * những cell nào cần xóa, những cell nào được chèn vào theo yêu cầu của user.
     *
     * **Hàm sẽ modify giá trị `cellsConfigRuntime` truyền vào trong trường hợp
     * `cellsConfigRuntime` có thông tin về các cell được chèn vào lòng sớ**
     *
     * @param {*} cellsConfigRuntime
     */
    validateAndTuningStaticCells(cellsConfigRuntime) {
        if (this.worshipType === 'tradition') {
            const createCell = (cellSource, cellMetadata) => {
                const newCell = cloneDeep(cellSource);
                if (this.wsLang === 'songngu') {
                    newCell.qn.word = cellMetadata.after.qn;
                    newCell.nom.word = cellMetadata.after.nom;
                } else {
                    newCell[this.wsLang].word = cellMetadata.after;
                }
                return newCell;
            };

            const resetStyleAnchor = cell => {
                assign(cell.style.margin, {
                    top: 0, left: 0, right: 0, bottom: 0
                });
                // assign(cell.qn.style.margin, {
                //     top: 0, left: 0, right: 0, bottom: 0
                // });
                // assign(cell.nom.style.margin, {
                //     top: 0, left: 0, right: 0, bottom: 0
                // });
                cell.anchor = 0;
            };

            const copyStyleAnchor = (cellSource, cellDest) => {
                assign(cellDest.style.margin, cellSource.style.margin);
                cellDest.anchor = cellSource.anchor;
            };

            const validatedResults = []; // các cell đã được validate theo requirements của user
            const cellsConfigRuntimeManipulation = {}; // cấu hình cellConfigRuntime hiệu chỉnh theo cellId sau khi chèn thêm các cell
            // mảng các cellid được highlight được điều chỉnh sau khi chèn thêm các cell mới
            const hlCellIds = [];

            /**
             * Thêm mới cell vào mảng kết quả và configRuntime của cell mới chèn vào mảng các cell cần edit style hiển thị
             * Trả về cellId của phần tử xa nhất so với cell mẫu, nếu không chèn được cell trả về `null`
             *
             * @param {array} arrCells mảng metadata chừa thông tin (text) các cell cần chèn
             * @param {*} sourceCell cell mẫu, các cell cần chèn sẽ được copy từ cell mẫu này
             * @param {*} cellConfig cấu hình style runtime của cell mẫu, nếu `attachCellConfig=true` thì các cell
             *                      được chèn cũng sẽ dùng chung style runtime của cell mẫu
             * @param {boolean} attachCellConfig
             * @param {string} direction hướng chèn các cell, 'up' | 'down'
             */
            const insertAdditionalCells = (arrCells, sourceCell, cellConfig, attachCellConfig, direction) => {
                // nếu chèn phía trên thì phần tử đầu tiên của arrCells là phần tử xa nhất so với cell mẫu
                // nếu chèn phái dưới thì phần tử cuối của arrCells là phần tử xa nhất so với cell mẫu
                arrCells.forEach((additionalCellMetadata) => {
                    const newCell = createCell(sourceCell, additionalCellMetadata);
                    resetStyleAnchor(newCell);
                    validatedResults.push(newCell);
                    if (attachCellConfig) {
                        cellsConfigRuntimeManipulation[validatedResults.length - 1] = cellConfig;
                    }
                });
                Logger.debug('Thêm mới', arrCells.length, 'cells vào vlstpl template');
                if (direction === 'up' && arrCells.length > 0) {
                    return validatedResults.length - arrCells.length - 1;
                } else if (direction === 'down' && arrCells.length > 0) {
                    return validatedResults.length - 1;
                }
                return null;
            };

            Logger.debug('### BEFORE VALIDATE STATIC CELL ###', cellsConfigRuntime);

            for (let i = 0; i < this.cells.length; i++) {
                const cell = this.cells[i];
                // cellsConfigRuntime là một object có key là id của mỗi cell tương ứng
                const cellConfig = cellsConfigRuntime[i];
                const { content } = cellConfig || {};
                if (content) {
                    const {
                        above, // danh sách các cell chèn phía trên cell hiện tại, phần tử đầu tiên nằm liền kề cell hiện tại
                        update, // nội dung cần cập nhật cho cell hiện tại
                        below, // danh sách các cell chèn phía dưới cell hiện tại, phần tử đầu tiên nằm liền kề cell hiện tại
                        del, // cờ đánh dấu có xóa cell hiện tại không?
                        loc, // vị trí của cell hiện tại so với cột chứa nó, các giá trị có thể nhận falsy(emtpy/null/undefined), 'bc' và 'ec'
                    } = content;
                    delete cellConfig.content;
                    const isCellConfigEmpty = isEmpty(cellConfig);

                    Logger.debug('Chèn các cell lên trên cell', cell);
                    // các cell chèn bên trên cell hiện tại theo cách lưu trữ là những cell có id bé
                    // hơn cell hiện tại và id càng bé thì càng cách xa cell hiện tại
                    const farthestAboveCellId = insertAdditionalCells(reverse(above || []), cell, cellConfig, !isCellConfigEmpty, 'up');

                    if (del) {
                        Logger.debug('Không thêm cell hiện tại vào danh sách validation nghĩa là đã xóa cell!');
                    } else {
                        if (update) {
                            Logger.debug('Cập nhật nội dung cell', cell);
                            if (this.wsLang === 'songngu') {
                                // Người dùng có thể chỉ sửa 1 trong 2 mặt chữ (qn/nom); mặt còn lại
                                // phải giữ nguyên bản gốc, không được gán undefined.
                                if (update.after.qn !== undefined) cell.qn.word = update.after.qn;
                                if (update.after.nom !== undefined) cell.nom.word = update.after.nom;
                            } else {
                                // Override luôn lưu dạng {qn, nom}; khi mẫu chỉ có một mặt chữ thì
                                // lấy đúng mặt của mẫu, thiếu thì giữ nguyên chữ gốc.
                                const after = update.after;
                                const word =
                                    after && typeof after === 'object' ? after[this.wsLang] : after;
                                if (word !== undefined) cell[this.wsLang].word = word;
                            }
                        }
                        validatedResults.push(cell);
                        if (!isCellConfigEmpty) {
                            cellsConfigRuntimeManipulation[validatedResults.length - 1] = cellConfig;
                        }
                    }

                    Logger.debug('Chèn các cell xuống dưới cell', cell);
                    // các cell chèn phía dưới cell hiện tại theo cách lưu trữ là những cell có id lớn
                    // hơn cell hiện tại và id càng lớn thì càng cách xa cell hiện tại
                    const farthestBelowCellId = insertAdditionalCells(below || [], cell, cellConfig, !isCellConfigEmpty, 'down');
                    // modify margin
                    if (loc === 'bc' && farthestAboveCellId !== null) {
                        copyStyleAnchor(cell, validatedResults[farthestAboveCellId]);
                        resetStyleAnchor(cell);
                    } else if (loc === 'ec' && farthestBelowCellId !== null) {
                        copyStyleAnchor(cell, validatedResults[farthestBelowCellId]);
                        resetStyleAnchor(cell);
                    }
                } else {
                    // cell này không cần tuning, cho luôn vào danh sách kết quả các cell đã validated
                    validatedResults.push(cell);
                    const newCellId = validatedResults.length - 1;
                    if (cellConfig) {
                        cellsConfigRuntimeManipulation[newCellId] = cellConfig;
                    }
                    // cập nhật lại danh sách các cell cần highlight
                    if (!(cell.isStatic || cell.isFaked)) {
                        hlCellIds.push(newCellId);
                    }
                }
            }

            this._cells = validatedResults;
            // giá trị của cellsConfigRuntime phải được cập nhật lại theo các cellId mới
            assign(
                cellsConfigRuntime,
                mapValues(cellsConfigRuntime, () => undefined),
                cellsConfigRuntimeManipulation
            );
            this._highlightCells = hlCellIds;
            Logger.debug('### AFTER VALIDATE STATIC CELL (cellsConfigRuntimeManipulation) ###', cellsConfigRuntimeManipulation);
            Logger.debug('### AFTER VALIDATE STATIC CELL ###', cellsConfigRuntime);
        } else {
            Logger.debug('chỉ loại sớ tradition mới cần phải review các cell tĩnh');
        }
        return this;
    }

    createAdjustmentCell(sampleFakedCell, additionalFlag = 0) { // eslint-disable-line
        const adjustmentCell = createFakedCell();
        adjustmentCell.style = sampleFakedCell.style;
        adjustmentCell.qn.style = sampleFakedCell.qn.style;
        adjustmentCell.nom.style = sampleFakedCell.nom.style;
        adjustmentCell.anchor = sampleFakedCell.anchor | additionalFlag; // eslint-disable-line
        // tạo mới metadata để không làm thay đổi dữ liệu metadata của latestAboveFakedCell
        adjustmentCell.metadata = {
            pos: 'middle',
            noSaved: true,
        };
        return adjustmentCell;
    }

    /**
     * Chỉnh sửa cell bất kì sau khi đã fillup data, cấu trúc của `configCellsRT` như sau
     * ```
     * {
     *   // key là id của cell trong mảng các cell được sinh ra sau khi gọi hàm `fillup`
     *   0: {
     *        style: {
     *          margin: 4,
     *          fontSize: 12,
     *          fontName: 'Roboto',
     *          ...
     *          qn: { // style cho tiny cell quốc ngữ
     *            margin: 4,
     *            fontSize: 12,
     *            fontName: 'Roboto',
     *            ...
     *          },
     *          nom: { // style cho tiny cell nôm
     *            margin: 4,
     *            fontSize: 12,
     *            fontName: 'Roboto',
     *            ...
     *          }
     *        },
     *        anchor: 5, // nếu edit anchor thì gửi giá trị mới, nếu không sửa thì không gửi lên server
     *        word: { // nếu sửa word thì gửi lên server từ nào được sửa
     *          qn: 'Năm',
     *          nom: '於'
     *        }
     *      },
     *   ...
     * }
     * ```
     * trong đó key của dict chính là idx của một cell trong mảng dữ liệu các cell.
     *
     * Nếu truyền `configCellsRT`là *null* hoặc *undefined* thì template giữ nguyên không đổi
     *
     * Hàm trả về đối tượng `this`
     *
     * @param {*} configCellsRT cấu trúc dữ liệu chứa các thay đổi tương ứng với các cell như mô tả phía trên
     * @param {number} fontSizeScale tỉ lệ co gian font chữ, chú ý tỉ lệ này là do ứng dụng tự động căn chỉnh
     *                              để lòng sớ có thể hiển thị đúng, phân biệt với tỉ lệ co giãn font chữ do
     *                              enduser thiết lập ở editor, tỉ lệ này luôn >= 0.0 và mặc định là 1.0
     */
    editMyCells(configCellsRT, fontSizeScale = 1.0) {
        if (this.worshipType === 'tradition') {
            forOwn(configCellsRT || {}, (cellConfig, cid) => {
                const cellId = Number.parseInt(cid, 10);
                const cell = this.cells[cellId];
                if (cell && cellConfig) {
                    const { style, anchor, word } = cellConfig;
                    if (style !== undefined) {
                        const { qn: qnStyle, nom: nomStyle } = style;
                        // không xóa các thuộc tính của style vì một số cell có share chung style
                        // delete style.qn;
                        // delete style.nom;
                        if (!isEmpty(style)) {
                            cell.style.merge(createStyle(style, false, fontSizeScale));
                        }
                        if (!isEmpty(qnStyle)) {
                            cell.qn.style.merge(createStyle(qnStyle, false, fontSizeScale));
                        }
                        if (!isEmpty(nomStyle)) {
                            cell.nom.style.merge(createStyle(nomStyle, false, fontSizeScale));
                        }
                    }
                    if (anchor !== undefined) {
                        cell.anchor = anchor || 0;
                    }
                    /* không sửa nội dung cell trong hàm này, xem hàm validateAndTuningStaticCells */
                    // if (word !== undefined) {
                    //     const { qn: qnTerm, nom: nomTerm } = word;
                    //     // chỉ chấp nhận sửa nội dung của cell nếu ban đầu cell đã có dữ liệu
                    //     if (cell.qn.word && qnTerm) cell.qn.word = qnTerm;
                    //     if (cell.nom.word && nomTerm) cell.nom.word = nomTerm;
                    // }
                }
            });
        } else {
            Logger.debug('thay đổi style của các cell lúc runtime chỉ làm việc với loại sớ tradition!');
        }
        return this;
    }

    handleMargins(margin1, margin2) { // eslint-disable-line
        // return Math.max(margin1, margin2);
        return margin1 + margin2;
    }

    /**
     * Bắt đầu từ cell có id là `fromIdx` nếu tiến lên phía trước cho đến khi gặp cell không được đánh
     * dấu là `CELL_ANCHOR_SAME_COLUMN` (tinh khiết) thì sẽ thu được bao nhiêu cell và tổng số chiều cao
     * (*gồm cả margin*) của các cell thu được là bao nhiêu, tương tự nếu thụt lùi về sau thì nhận được
     * bao nhiêu cell và tổng số chiều cao (*gồm cả margin*) thu được là bao nhiêu.
     *
     * Hàm trả về mảng __[ sumHeight, steps, sumHeightNoMargin ]__ tương ứng là tổng chiều cao của các cell
     * thu được và số cell thu được tương ứng.
     *
     * @param {number} fromIdx cell đứng trước hoặc sau id này sẽ được estimate
     * @param {*} engine
     * @param {boolean} backward
     */
    estimateSteps(fromIdx, engine, backward = true) {
        const sampleCellType = this.cells[fromIdx].cellType;
        let cell;
        let i = fromIdx;
        let sumHeight = 0;
        let sumHeightNoMargin = 0;

        do {
            i = backward ? i - 1 : i + 1;
            cell = this.cells[i];
            if (cell) {
                if (cell.anchor === 0 || cell.isBeginColumn || cell.cellType !== sampleCellType) {
                    break;
                }
                const [cellWidth, cellHeight] = cell.estimateSize(engine, this._lang); // eslint-disable-line
                sumHeight += cellHeight;
                sumHeightNoMargin += cellHeight;
                // let prevCell;
                // if (backward) {
                //     prevCell = this.cells[i + 1];
                // } else {
                //     prevCell = this.cells[i - 1];
                // }
                // if (prevCell) {
                //     const { top, bottom } = prevCell.style.margin;
                //     if (backward) {
                //         sumHeight += this.handleMargins(cell.style.margin.bottom, top);
                //     } else {
                //         sumHeight += this.handleMargins(cell.style.margin.top, bottom);
                //     }
                // }
                const { top, bottom } = this.getMargins(cell);
                sumHeight += this.handleMargins(top, bottom);
                // riêng trường hợp cell được đánh dấu EOC (end of column) thì xử lý xong cell này mới thoát
                if (cell.isEndColumn) break;
            }
        } while (cell);
        return [sumHeight, i - fromIdx, sumHeightNoMargin];
    }

    // printCellWxH(idx, cell, w, h) { // eslint-disable-line
    //     const qnW = cell.qn.word || '';
    //     const nomW = cell.nom.word || '';
    //     const qnFontSize = cell.qn.style.fontSize;
    //     const nomFontSize = cell.nom.style.fontSize;
    //     console.log('***DEBUG***', idx, `${join([qnW, nomW], ' | ')} qnFsz=${qnFontSize} nomFsz=${nomFontSize} w=${w} h=${h}`);
    // }

    /**
     * Xuất cấu trúc template hiện tại sang format HTML, HTML sẽ phụ thuộc vào cấu hình style
     * hiện tại của template. _Hàm này phải được gọi sau khi đã gọi hàm __fillup__ mới có ý nghĩa._
     *
     * Hàm trả về _String_ format HTML hoặc exception nếu chiều rộng hiện tại không đủ để hiển thị
     * toàn bộ lòng sớ.
     *
     * @param {*} engine instance của VlsTplEngine
     *
     * @deprecated hãy dùng hàm `exportToHTMLv2` fix triệt để vấn đề infinity loop
     */
    exportToHTML(engine) {
        const actualHeight = this.height - this.padTop - this.padBottom;
        const actualWidth = this.width - this.padLeft - this.padRight;
        Logger.debug('Chiều cao giấy in sớ', this.height, ', lề trên', this.padTop, ', lề dưới', this.padBottom);
        Logger.debug('Chiều rộng giấy in sớ', this.width, ', lề trái', this.padLeft, ', lề phải', this.padRight);
        // mỗi phẩn tử là một verticalRangeCells
        const cols = [];
        // tập hợp các cell của cùng một cột
        let verticalRangeCells = [];
        // tổng chiều cao (theo pixel) của một cột
        let sumHeightOfCol = 0;
        // tổng số từ của một cột
        let totalWordOfCol = 0;
        // tổng chiều rộng (theo pixel) của tất cả các cell, tổng này chưa tính width margin của các cell
        let sumWidthOfCols = 0;
        // kích thước chiều rộng của cell lớn nhất trong cột
        let maxWidthOfCol = 0;
        // thông tin tracing cột có chiều cao vượt ngưỡng nhiều nhất
        let highestColumnTracing;
        let deltaHeight = 0;
        Logger.debug('Xử lý', this.cells.length, 'cells');
        // phân loại các cell vào các row và các col tương ứng
        for (let idx = 0; idx < this.cells.length; idx++) {
            let cell = this.cells[idx];
            // kích thước estimate của cell hiện tại
            const [cellWidth, cellHeight] = cell.estimateSize(engine, this._lang);
            // Logger.debug('Estimate kích thước cell số', idx, '[', cell.qn.word, ',', cell.nom.word, ']', 'wxh =', cellWidth, 'x', cellHeight);
            // margin bottom của cell đứng trước cell hiện tại nếu có
            const aboveCellBottomMargin = verticalRangeCells.length > 0 ? verticalRangeCells[verticalRangeCells.length - 1].style.margin.bottom : 0;
            const { top: cellMarginTop, bottom: cellMarginBottom } = cell.style.margin || { top: 0, bottom: 0 };

            const isExcessColHeight = (sumHeightOfCol + cellHeight + cellMarginTop + cellMarginBottom + aboveCellBottomMargin) > actualHeight;
            const isExcessColWords = totalWordOfCol > this.cellsPerColumn;

            // this.printCellWxH(idx, cell, cellWidth, cellHeight);

            if (isExcessColWords) {
                // lỗi này thì enduser phải tăng CPC lên càng cao càng tốt
                throw new CPCError(totalWordOfCol, this.cellsPerColumn);
            }

            // if (isExcessColHeight) {
            //     Logger.debug(map(cols[cols.length - 1], item => `${item.qn.word || ''}-${item.nom.word || ''}`));
            //     Logger.debug('idx =', idx);
            //     // chương trình chạy tốt và ổn định sẽ không bao giờ lâm vào hoàn cảnh này :'(
            //     throw new TooManyCellSameColumnError();
            // }

            // cell hiện tại có 1 trong số các tiêu chí định sẵn, đến lúc đẩy "QUEUE" rows vào "QUEUE" cols
            if (idx > 0 && (cell.isBeginColumn || cell.isEndColumn || isExcessColHeight)) { // shoulde be rename to hasBeginFlag || hasEndFlag
                if (!cell.isSameColumn && !cell.isEndColumn) { // should be rename to hasSameFlag && hasEndFlag
                    // cell hiện tại không bị ràng buộc gì
                    // Logger.debug('cột các cell được đưa vào queue, sẵn sàng để gen HTML');
                    cols.push(verticalRangeCells);
                    sumWidthOfCols += maxWidthOfCol;
                } else if (cell.isSameColumn) { // should be rename to hasSameFlag
                    // cell hiện tại không thể bị tách rời khỏi (các) neighbour của nó
                    const [forwardSize, stepsForward, forwardSizeNoMargin] = this.estimateSteps(idx, engine, false); // eslint-disable-line
                    const [backwardSize, stepsBackward, backwardSizeNoMargin] = this.estimateSteps(idx, engine, true); // eslint-disable-line
                    // forwardSize phải bao gồm cả cell hiện tại
                    const ratio = (forwardSizeNoMargin + cellHeight) / backwardSizeNoMargin;
                    // tổng chiều cao các cell cần cấp (không tính margin)
                    const roomNeeded = forwardSize + cellHeight + cellMarginBottom + cellMarginTop;
                    // dung lượng còn trống của cột
                    const roomAvailable = this.calculateRoomAvail(actualHeight, verticalRangeCells, engine);
                    if (roomNeeded > roomAvailable) {
                        const startCId = idx + (stepsBackward + 1);
                        const endCId = idx + (stepsForward - 1);
                        // Logger.debug('Các cell này được đánh dấu SAME_COLUMN, nhưng chiều cao lòng sớ không đủ để chứa');
                        // for (let whichId = startCId; whichId <= endCId; whichId++) {
                        //     const whichCell = this.cells[whichId];
                        //     Logger.debug('cell số', whichId, '[', whichCell.qn.word, whichCell.nom.word, '], anchor =', whichCell.anchor);
                        // }
                        // Logger.debug('Room cần h =', roomNeeded, ', room sẵn có h =', roomAvailable);
                        // throw new Error(`Quá nhiều cell (được đánh dấu SAME_COLUMN) trong một cột (chiều cao lòng sớ cần thêm ${roomNeeded - roomAvailable}px), cell${startCId}-cell${endCId}`);
                        const heightDiff = roomNeeded - roomAvailable;
                        if (heightDiff > deltaHeight) {
                            deltaHeight = heightDiff;
                            highestColumnTracing = [roomNeeded, roomAvailable, startCId, endCId];
                        }
                    }
                    // ratio cũng có thể là Infinity và tất nhiên là > tỉ lệ forwardOverBackwardMin
                    if (ratio > this.forwardOverBackwardMin) {
                        Logger.debug('ưu tiên forward');
                        // if (isExcessColWords) {
                        //     // curentCPC = endCId - startCId + 1 = stepsForward - stepsBackward - 1
                        //     throw new CPCError(stepsForward - stepsBackward - 1, this.cellsPerColumn);
                        // }
                        // Logger.debug('chuyển các cell vào cột mới vì forward/backward ratio =', ratio, '> threshold =', this.forwardOverBackwardMin);
                        // xóa các cell thuộc backward ra khởi rows hiện tại để tự động dồn các cell này vào row mới
                        for (let j = 0; j < Math.abs(stepsBackward) - 1; j++) {
                            // xóa phần tử cuối của rows và lưu vết phẩn tử được xóa gần nhất để
                            // khi xóa xong rồi sau khi thoát khỏi điều kiện if thì phần tử cell sẽ
                            // được đưa luôn vào row mới.
                            const [deletedCell] = verticalRangeCells.splice(-1, 1);
                            if (deletedCell === undefined) break;
                            cell = deletedCell;
                            idx--;
                            // hiệu chỉnh các chỉ số
                            const [cw, ch] = cell.estimateSize(engine, this._lang); // eslint-disable-line
                            const { top } = cell.style.margin || {};
                            const bottom = verticalRangeCells.length > 0 ? verticalRangeCells[verticalRangeCells.length - 1].style.margin.bottom : 0;
                            sumHeightOfCol -= ch;
                            sumHeightOfCol -= this.handleMargins(top, bottom);
                            totalWordOfCol -= 1;
                        }
                        // cập nhật lại cell có chiều rộng lớn nhất sau khi đã xóa một vài phần tử cuối cột
                        for (let k = 0; k < verticalRangeCells.length; k++) {
                            const [cw, ch] = verticalRangeCells[k].estimateSize(engine, this._lang); // eslint-disable-line
                            if (cw > maxWidthOfCol) {
                                maxWidthOfCol = cw;
                            }
                        }
                    } else {
                        Logger.debug('ưu tiên backward');
                        // if (isExcessColHeight) {
                        //     const startCId = idx + (stepsBackward + 1);
                        //     const endCId = idx + (stepsForward - 1);
                        //     throw new TooManyCellSameColumnError(startCId, endCId);
                        // }
                        // gom tất cả các cell (có flag same column) vào cột cũ
                        // stepsForward + 1 nên được hiểu là 1 + (stepsForward - 1) + 1 trong đó
                        // 1 là cell hiện tại cần đẩy vào column queue
                        // (stepsForward - 1) là số cell tiếp theo cần đẩy vào column queue
                        // 1 là cell chỉ định cho vòng lặp mới sau khi tất cả các cell có ràng buộc SAME_COLUMN đã được đẩy vào column queue
                        for (let j = 0; j < stepsForward + 1; j++) {
                            verticalRangeCells.push(cell);
                            const [cw, ch] = cell.estimateSize(engine, this._lang); // eslint-disable-line
                            if (cw > maxWidthOfCol) {
                                maxWidthOfCol = cw;
                            }
                            cell = this.cells[++idx];
                        }
                        // hiệu chỉnh lại margin top và margin bottom của các cell trong cột
                        this.modifyMarginCellsOfCol(verticalRangeCells, roomAvailable - roomNeeded);
                    }
                    cols.push(verticalRangeCells);
                    sumWidthOfCols += maxWidthOfCol;
                } else {
                    Logger.debug('cell được đánh dấu là end column');
                    // trường hợp cell được đánh dấu là CELL_ANCHOR_END_COLUMN
                    const { top, bottom } = cell.style.margin || {};
                    const bottomPrevCell = verticalRangeCells.length > 0 ? verticalRangeCells[verticalRangeCells.length - 1].style.margin.bottom : 0;
                    const [cw, ch] = cell.estimateSize(engine, this._lang);
                    sumHeightOfCol += ch;
                    sumHeightOfCol += this.handleMargins(top, bottomPrevCell);
                    totalWordOfCol += 1;
                    // cell hiện tại bắt buộc phải nằm cuối cùng của cột
                    verticalRangeCells.push(cell);
                    cols.push(verticalRangeCells);
                    if (cw > maxWidthOfCol) {
                        maxWidthOfCol = cw;
                    }
                    sumWidthOfCols += maxWidthOfCol;
                    if (isExcessColHeight) {
                        Logger.debug('thêm cell end column làm cột bị quá tải');
                        const roomNeeded = ch + (top || 0) + (bottom || 0);
                        const roomAvailable = actualHeight - (sumHeightOfCol - ch - this.handleMargins(top, bottomPrevCell));
                        const heightDiff = roomNeeded - roomAvailable;
                        if (heightDiff > deltaHeight) {
                            deltaHeight = heightDiff;
                            highestColumnTracing = [roomNeeded, roomAvailable, (idx - verticalRangeCells.length) + 1, idx];
                        }
                    }
                    cell = this.cells[++idx];
                }
                // reset bộ đếm về ban đầu
                verticalRangeCells = [];
                sumHeightOfCol = 0;
                totalWordOfCol = 0;
                maxWidthOfCol = 0;
            }
            // cell được đẩy vào "QUEUE" rows
            verticalRangeCells.push(cell);
            totalWordOfCol += 1;
            sumHeightOfCol += cellHeight;
            // cập nhật chiều cao của row hiện tại sau khi cell đã vào queue
            if (verticalRangeCells.length > 1) {
                // margin giữa các cell cùng cột cũng phải được tính vào tổng chiều cao hiện tại của cột
                const { top: currTop } = cell.style.margin;
                const prevBottom = verticalRangeCells.length > 0 ? verticalRangeCells[verticalRangeCells.length - 1].style.margin.bottom : 0;
                sumHeightOfCol += this.handleMargins(currTop, prevBottom);
            } else if (verticalRangeCells.length === 1) {
                sumHeightOfCol += verticalRangeCells[0].style.margin.top;
            }
            // cập nhật chiều rộng lớn nhất của các cell hiện tại trong queue
            if (cellWidth > maxWidthOfCol) {
                maxWidthOfCol = cellWidth;
            }
            // Logger.debug('gom cell vào cột,', `kích thước cell rộng nhất của cột là ${maxWidthOfCol},`, `totalWordOfCol==verticalRangeCells.length is ${totalWordOfCol === verticalRangeCells.length}`);
        }
        // row cuối cùng
        if (!isEmpty(verticalRangeCells)) {
            cols.push(verticalRangeCells);
            for (let k = 0; k < verticalRangeCells.length; k++) {
                const [cw, ch] = verticalRangeCells[k].estimateSize(engine, this._lang); // eslint-disable-line
                if (cw > maxWidthOfCol) {
                    maxWidthOfCol = cw;
                }
            }
            sumWidthOfCols += maxWidthOfCol;
        }

        if (highestColumnTracing !== undefined) {
            const [roomNeeded, roomAvailable, startCId, endCId] = highestColumnTracing;
            const expectedHeight = actualHeight + (roomNeeded - roomAvailable);
            throw new HeightExcessiveError('Lòng sớ không đủ cao để hiển thị', expectedHeight, actualHeight, startCId, endCId);
        }

        // đảo ngược mảng các cột để evaluate width và construct HTML chính xác
        const reverseCols = reverse(cols);

        const expectedWidth = this.evaluateWidthOfWorship(reverseCols, sumWidthOfCols);

        if (expectedWidth > actualWidth) {
            // throw new Error(`Chọn lại chiều rộng để hiển thị được toàn bộ chữ, hiện tại rộng ${actualWidth}px, nhưng cần tối thiểu ${expectedWidth}px`);
            throw new WidthExcessiveError('Lòng sớ không đủ rộng để hiển thị', expectedWidth, actualWidth, reverseCols.length);
        }

        return this.constructHTML(reverseCols, actualWidth, actualHeight, this.cells.length);
    }

    /**
     * Luôn trả về object { top, bottom, left, right } của cell
     *
     * @param {*} cell instance của VlsTplCell hoặc VlsTplTinyCell
     */
    getMargins(cell) { // eslint-disable-line
        const margin = (cell && !cell.isFaked) ? cell.style.margin : undefined;
        return margin || {
            top: 0, bottom: 0, left: 0, right: 0
        };
    }

    /**
     * Sinh mã HTML cho sớ ngang (kind modern)
     *
     * @param {*} worshipMetadata object { lsname, lslang, lsid, isPreview, placeholders, dataOfPlaceholders }
     */
    constructHTMLforModernWorship(worshipMetadata) {
        let html = this.cells;
        // Logger.debug('worshipMetadat', worshipMetadata);
        const { placeholders, dataOfPlaceholders } = worshipMetadata;
        (placeholders || []).forEach((plh, idx) => {
            const realData = dataOfPlaceholders[plh];
            // Logger.debug('placeholder', plh);
            // Logger.debug('data of', plh, realData);
            const rePlh = new RegExp(commonUtils.escapeRegExp(plh), 'g');
            html = html.replace(rePlh, realData);
        });
        return html;
    }

    /**
     * Xuất cấu trúc template hiện tại sang format HTML, HTML sẽ phụ thuộc vào cấu hình style
     * hiện tại của template. _Hàm này phải được gọi sau khi đã gọi hàm __fillup__ mới có ý nghĩa._
     *
     * Hàm trả về _String_ format HTML hoặc exception nếu template lòng sớ không đạt chuẩn (exception
     * chỉ được bắn khi cấu hình VALIDATE_PRESET_TEMPLATE = true)
     *
     * Chức năng của hàm tương tự hàm `exportToHMTL`
     *
     * @param {*} engine instance của VlsTplEngine
     * @param {*} worshipMetadata object { lsname, lslang, lsid, isPreview, placeholders, dataOfPlaceholders, columnDisplay }
     */
    exportToHTMLv2(engine, worshipMetadata) {
        if (this.worshipType !== 'tradition') {
            Logger.debug('Sinh mã HTML cho loại sớ', this.worshipType);
            return this.constructHTMLforModernWorship(worshipMetadata);
        }

        Logger.debug('Xử lý', this.cells.length, 'cells');

        const actualHeight = this.height - this.padTop - this.padBottom;
        const actualWidth = this.width - this.padLeft - this.padRight;

        Logger.debug('Chiều cao giấy in sớ', this.height, ', lề trên', this.padTop, ', lề dưới', this.padBottom);
        Logger.debug('Chiều rộng giấy in sớ', this.width, ', lề trái', this.padLeft, ', lề phải', this.padRight);

        // các cột của lòng sớ
        const cols = [];

        // tập hợp các cell của cùng một cột
        let verticalRangeCells = [];

        // tổng chiều cao (theo pixel) của một cột
        let sumHeightOfCol = 0;

        // tổng số từ của một cột
        let totalWordOfCol = 0;

        /**
         * tổng chiều rộng (theo pixel) của tất cả các cột
         */
        let sumWidthOfCols = 0;

        // kích thước chiều rộng của cell lớn nhất trong cột
        let maxWidthOfCol = 0;

        const updateMaxWidthColumn = () => {
            for (let k = 0; k < verticalRangeCells.length; k++) {
                const cell = verticalRangeCells[k];
                const [cw, ch] = cell.estimateSize(engine, this._lang); // eslint-disable-line
                const { left, right } = this.getMargins(cell);
                const width = left + cw + right;
                if (width > maxWidthOfCol) {
                    maxWidthOfCol = width;
                }
            }
        };

        for (let idx = 0; idx < this.cells.length; idx++) {
            // const isExcessColWords = totalWordOfCol > this.cellsPerColumn;
            // if (isExcessColWords) {
            //     // lỗi này thì enduser phải tăng CPC lên càng cao càng tốt
            //     throw new CPCError(totalWordOfCol, this.cellsPerColumn);
            // }

            let cell = this.cells[idx];

            if (idx > 0 && (cell.isBeginColumn || cell.isEndColumn)) { // should be rename to hasBeginFlag, hasEndFlag
                if (cell.isSameColumn) {
                    const [cellWidth, cellHeight] = cell.estimateSize(engine, this._lang); // eslint-disable-line
                    // cell hiện tại không thể bị tách rời khỏi (các) neighbour của nó
                    const [forwardSize, stepsForward, forwardSizeNoMargin] = this.estimateSteps(idx, engine, false); // eslint-disable-line
                    const [backwardSize, stepsBackward, backwardSizeNoMargin] = this.estimateSteps(idx, engine, true); // eslint-disable-line
                    // forwardSize phải bao gồm cả cell hiện tại
                    const ratio = (forwardSizeNoMargin + cellHeight) / backwardSizeNoMargin;
                    // ratio cũng có thể là Infinity và tất nhiên là > tỉ lệ forwardOverBackwardMin
                    if (ratio > this.forwardOverBackwardMin) {
                        // xóa các cell thuộc backward ra khởi rows hiện tại để tự động dồn các cell này vào row mới
                        for (let j = 0; j < Math.abs(stepsBackward) - 1; j++) {
                            // xóa phần tử cuối của rows và lưu vết phẩn tử được xóa gần nhất để
                            // khi xóa xong rồi sau khi thoát khỏi điều kiện if thì phần tử cell sẽ
                            // được đưa luôn vào row mới.
                            const [deletedCell] = verticalRangeCells.splice(-1, 1);
                            if (deletedCell === undefined) break;
                            cell = deletedCell;
                            idx--;
                            // hiệu chỉnh các chỉ số
                            const [cw, ch] = cell.estimateSize(engine, this._lang); // eslint-disable-line
                            const { top, bottom } = this.getMargins(cell);
                            sumHeightOfCol -= (ch + this.handleMargins(top, bottom));
                            totalWordOfCol -= 1;
                        }
                        // cập nhật lại cell có chiều rộng lớn nhất sau khi đã xóa một vài phần tử cuối cột
                        updateMaxWidthColumn();
                    } else {
                        // gom tất cả các cell (có flag same column) vào cột cũ
                        // stepsForward + 1 nên được hiểu là 1 + (stepsForward - 1) + 1 trong đó
                        // 1 là cell hiện tại cần đẩy vào column queue
                        // (stepsForward - 1) là số cell tiếp theo cần đẩy vào column queue
                        // 1 là cell chỉ định cho vòng lặp mới sau khi tất cả các cell có ràng buộc SAME_COLUMN đã được đẩy vào column queue
                        for (let j = 0; j < stepsForward + 1; j++) {
                            verticalRangeCells.push(cell);
                            const [cw, ch] = cell.estimateSize(engine, this._lang); // eslint-disable-line
                            const {
                                top, bottom, left, right
                            } = this.getMargins(cell);
                            const cellWidth = left + cw + right;
                            if (cellWidth > maxWidthOfCol) {
                                maxWidthOfCol = cellWidth;
                            }
                            sumHeightOfCol += (ch + this.handleMargins(top, bottom));
                            totalWordOfCol += 1;
                            cell = this.cells[++idx];
                        }
                    }
                } else if (cell.isEndColumn) {
                    // cell hiện tại bắt buộc phải nằm cuối cùng của cột
                    verticalRangeCells.push(cell);
                    const {
                        top, bottom, left, right
                    } = this.getMargins(cell);
                    const [cw, ch] = cell.estimateSize(engine, this._lang);
                    sumHeightOfCol += (ch + this.handleMargins(top, bottom));
                    totalWordOfCol += 1;
                    const cellWidth = left + cw + right;
                    if (cellWidth > maxWidthOfCol) {
                        maxWidthOfCol = cellWidth;
                    }
                    cell = this.cells[++idx];
                }
                // đóng gói cell vào cột và reset bộ đếm để chuẩn bị cho cột mới
                cols.push({
                    verticalRangeCells, sumHeightOfCol, maxWidthOfCol, totalWordOfCol
                });
                sumWidthOfCols += maxWidthOfCol;
                // reset bộ đếm về ban đầu
                verticalRangeCells = [];
                sumHeightOfCol = 0;
                totalWordOfCol = 0;
                maxWidthOfCol = 0;
            }
            verticalRangeCells.push(cell);
            const [cw, ch] = cell.estimateSize(engine, this._lang);
            const {
                top, bottom, left, right
            } = this.getMargins(cell);
            totalWordOfCol += 1;
            sumHeightOfCol += (ch + this.handleMargins(top, bottom));
            const cellWidth = left + cw + right;
            // cập nhật chiều rộng lớn nhất của các cell hiện tại trong queue
            if (cellWidth > maxWidthOfCol) {
                maxWidthOfCol = cellWidth;
            }
        }

        // row cuối cùng
        if (!isEmpty(verticalRangeCells)) {
            cols.push({
                verticalRangeCells, sumHeightOfCol, maxWidthOfCol, totalWordOfCol
            });
            sumWidthOfCols += maxWidthOfCol;
        }

        this.validateParamsPresetTemplate(engine, cols, actualWidth, actualHeight);

        Logger.debug('Tự động scaling các cột của lòng sớ');
        const colsFit = this.autoScalingWorshipPaper(engine, cols, sumWidthOfCols, actualWidth, actualHeight);

        // đảo ngược mảng các cột để evaluate width và construct HTML chính xác
        const reverseCols = reverse(colsFit);

        Logger.debug('Bắt đầu gen HTML cho lòng sớ để', worshipMetadata.isPreview ? 'preview' : 'print');
        return this.constructHTML(reverseCols, actualWidth, actualHeight, this.cells.length, tplConst.GEN_WHOLE_HTML, worshipMetadata);
    }

    /**
     * Validate kích thước (margin, fontsize, ...) thiết lập sẵn, nếu các thiết lập này
     * vượt quá kích thước cho phép của lòng sớ hàm sẽ bắn exception!
     *
     * Hàm này chỉ chạy ở chế độ development!
     *
     * @param {*} engine
     * @param {*} columns
     * @param {number} actualWidth
     * @param {number} actualHeight
     */
    validateParamsPresetTemplate(engine, columns, actualWidth, actualHeight) { // eslint-disable-line
        if (process.env.VALIDATE_PRESET_TEMPLATE === 'true') {
            Logger.warn('Validate các param preset của mẫu lòng sớ sẽ làm chậm quá trình render lòng sớ, không nên dùng ở chế độ production');
            Logger.info('Validate các tham số preset của mẫu lòng sớ');
            let presetWidth = 0;
            each(columns, (col, idx) => {
                const { verticalRangeCells } = col;
                let presetColHeight = 0;
                let maxCellWidth = 0;
                each(verticalRangeCells, (cell, cellIdx) => {
                    if (cell.isStatic) {
                        const {
                            top, bottom, left, right
                        } = this.getMargins(cell);
                        const [cw, ch] = cell.estimateSize(engine, this._lang);
                        const cellWidth = left + cw + right;
                        if (cellWidth > maxCellWidth) maxCellWidth = cellWidth;
                        presetColHeight += (top + ch + bottom);
                    } else if (!cell.isFaked) {
                        const qnWord = cell.qn.word;
                        const nomWord = cell.nom.word;
                        if (qnWord === null || nomWord === null) {
                            Logger.debug(`Template không đạt chuẩn, cột ${idx}, cell ${cellIdx} bị null`);
                            throw new Error('Template không đạt chuẩn, properties "word" của cells bị null');
                        }
                    }
                });
                if (presetColHeight > actualHeight) {
                    Logger.debug(`Template không đạt chuẩn: presetColHeight=${presetColHeight}, actualHeight=${actualHeight}, diffHeight=${actualHeight - presetColHeight}`);
                    Logger.debug(`Kiểm tra cột thứ ${idx + 1} từ phải sang trái`);
                    Logger.debug(map(verticalRangeCells, item => `${item.qn.word || '*'}--${item.nom.word || '*'}`));
                    Logger.debug('Hãy import lại lòng sớ với thiết lập fontsize và margin bé hơn');
                    throw new Error('Template không đạt chuẩn, chiều cao vượt quá tiêu chuẩn render của lòng sớ!');
                }
                presetWidth += maxCellWidth;
            });
            Logger.info('Tổng chiều rộng của các placeholder tĩnh thuộc mẫu sớ chiếm', presetWidth, 'so với khả năng render theo chiều rộng là', actualWidth);
            if (presetWidth > actualWidth) {
                Logger.debug(`Template không đạt chuẩn: presetWidth=${presetWidth}, actualWidth=${actualWidth}, diffWidth=${actualWidth - presetWidth}`);
                Logger.debug('Hãy import lại lòng sớ với thiết lập fontsize và margin bé hơn');
                throw new Error('Template không đạt chuẩn, chiều rộng vượt quá tiêu chuẩn render của lòng sớ!');
            }
        }
    }

    /**
     * Tự động co giãn lòng sớ
     *
     * @param {*} engine instance của VlsTplEngine
     * @param {*} columns các cột, mỗi cột chứa các cell
     * @param {number} sumOfWidthCols tổng chiều rộng các cột
     * @param {number} actualWidth chiều rộng thực có để render lòng sớ
     * @param {number} actualHeight chiều cao thực có để render lòng sớ
     */
    autoScalingWorshipPaper(engine, columns, sumOfWidthCols, actualWidth, actualHeight) {
        Logger.debug('Lòng sớ có', columns.length, 'cột');
        const diffWidth = actualWidth - sumOfWidthCols;
        // lượng pixel cần giảm theo chiều rộng của mỗi cột
        const widthDecAmount = diffWidth < 0 ? Math.abs(diffWidth / columns.length) : 0;
        Logger.debug('Lòng sớ theo chiều rộng, diffWidth =', diffWidth, ', mỗi cột phải giảm width một lượng', widthDecAmount);
        const cols = [];
        for (let cid = 0; cid < columns.length; cid++) {
            const col = columns[cid];
            const {
                verticalRangeCells, sumHeightOfCol, maxWidthOfCol, totalWordOfCol
            } = col;
            const diffHeight = actualHeight - sumHeightOfCol;
            const heightDecAmount = diffHeight < 0 ? Math.abs(diffHeight) : 0;
            if ((diffHeight < 0 && verticalRangeCells.length > 0) || diffWidth < 0) {
                Logger.debug('diffHeight =', diffHeight, ', diffWidth =', diffWidth, ', cột thứ', cid + 1, 'vượt ngưỡng của chiều rộng hoặc chiều cao hoặc cả hai');
                Logger.debug(map(verticalRangeCells, item => `${item.qn.word || '*'}--${item.nom.word || '*'}`));
                if (totalWordOfCol !== verticalRangeCells.length) {
                    // nếu xẩy ra lỗi này là do chưa xử lý triệt để phần stepforward và stepbackward
                    throw new Error('Số lượng cell và số lượng chữ trong cùng một cột khác nhau');
                }
                // cols.push(this.scaleColumn(engine, verticalRangeCells, heightDecAmount, widthDecAmount));
                Logger.debug('Tự động giảm kích thước fontsize và margin các cell trong cột, lưu ý các faked cell sẽ bị bỏ qua khi thực hiện giảm kích thước cột')
                this.scaleColumn(engine, verticalRangeCells.filter(cell => !cell.isFaked), heightDecAmount, widthDecAmount);
            }
            // else {
            //     cols.push(verticalRangeCells);
            // }
            cols.push(verticalRangeCells);
        }
        return cols;
    }

    /**
     * Ước lượng tỉ lệ các margin và fontsize theo chiều dọc và chiều ngang của một cell bất kì
     *
     * @param {*} margin
     * @param {number} width chiều rộng của cell
     * @param {number} heigh chiều cao của cell
     */
    calcCellMarginFontsizeRatio(margin, width, heigh) { // eslint-disable-line
        const {
            top, bottom, left, right
        } = margin || {
            top: 0, bottom: 0, left: 0, right: 0
        };
        const horizontal = width + left + right;
        const vertical = heigh + top + bottom;
        return {
            left: horizontal ? left / horizontal : 0,
            right: horizontal ? right / horizontal : 0,
            top: vertical ? top / vertical : 0,
            bottom: vertical ? bottom / vertical : 0,
            fontSizeV: vertical ? heigh / vertical : 0,
            fontSizeH: horizontal ? width / horizontal : 0,
        };
    }

    /**
     * Co kích thước của cell theo tỉ lệ yêu cầu, kích thước sau khi co sẽ được cập nhật
     * trực tiếp vào các thuộc tính của `cellStyle` nên hàm sẽ không trả về kích thước mới.
     *
     * @param {*} cellStyle instance của CellStyle, các kích thước sau cập nhật sẽ được update trực tiếp vào instance này
     * @param {*} ratio các tỉ lệ cần co, tham khảo hàm `calcCellMarginFontsizeRatio`
     * @param {number} horVal lượng chiều rộng cần giảm của cell
     * @param {number} verVal lượng chiều cao cần giảm của cell
     */
    scaleCell(cellStyle, ratio, horVal, verVal) { // eslint-disable-line
        if (cellStyle.margin) {
            const {
                top, bottom, left, right
            } = ratio;
            const newMarginTop = cellStyle.margin.top - (top * verVal);
            const newMarginBottom = cellStyle.margin.bottom - (bottom * verVal);
            const newMarginLeft = cellStyle.margin.left - (left * horVal);
            const newMarginRight = cellStyle.margin.right - (right * horVal);
            cellStyle.margin.top = newMarginTop > 0 ? newMarginTop : 0;
            cellStyle.margin.bottom = newMarginBottom > 0 ? newMarginBottom : 0;
            cellStyle.margin.left = newMarginLeft > 0 ? newMarginLeft : 0;
            cellStyle.margin.right = newMarginRight > 0 ? newMarginRight : 0;
        } else {
            Logger.debug('Margin của cell là undefined/NaN, bỏ qua chức năng scaling margin');
        }
        // Logger.debug('ratio', ratio, 'horVal', horVal, 'verVal', verVal);
        const fontSizeDecH = ratio.fontSizeH * horVal;
        const fontSizeDecV = ratio.fontSizeV * verVal;
        const newFontsize = cellStyle.fontSize - Math.max(fontSizeDecH, fontSizeDecV);
        Logger.debug('Quá trình scaling làm fontsize giảm từ', cellStyle.fontSize, 'sang', newFontsize);
        if (newFontsize <= 0) {
            Logger.debug(`Không thể giảm fontsize từ ${cellStyle.fontSize} về ${newFontsize}, hãy import lại template với kích thước font bé hơn`);
            // throw new Error(`Không thể giảm fontsize về giá trị bé hơn 0 (newFontsize=${newFontsize})`);
            throw new VLSFontSizeNegative(newFontsize, Math.max(fontSizeDecH, fontSizeDecV));
        }
        cellStyle.fontSize = newFontsize;
    }

    /**
     * Chỉnh sửa lại margin của cell thuộc lòng sớ song ngữ và tính toán tỉ lệ giảm của fontsize
     * và margin của cell thuộc lòng sớ song ngữ
     *
     * Hàm này chỉ dùng cho cell thuộc lòng sớ song ngữ
     *
     * @param {*} cell VlsTplCell
     * @param {*} engine VlsTplEngine
     */
    modifyCellMargin(cell, engine) {
        const { direction } = cell;
        const margin = this.getMargins(cell);
        const [qnTxtWidth, qnTxtHeight] = cell.qn.estimateTextSize(engine);
        const [nomTxtWidth, nomTxtHeight] = cell.nom.estimateTextSize(engine);
        const qnMargin = this.getMargins(cell.qn);
        const nomMargin = this.getMargins(cell.nom);
        const qnFontsize = cell.qn.style.fontSize;
        const nomFontsize = cell.nom.style.fontSize;
        const qnNoChars = (cell.qn.word || '').length; // số kí tự latin của chữ quốc ngữ
        let ratio;
        if (direction === tplConst.CELL_DIRECTION_HORIZONTAL) {
            // chiều ngang, mặc định sắp xếp theo thứ tự chữ Nôm rồi đến Quốc ngữ
            const qnH = qnTxtHeight + qnMargin.top + qnMargin.bottom;
            const nomH = nomTxtHeight + nomMargin.top + nomMargin.bottom;
            const additionH = (Math.max(qnH, nomH) - Math.max(qnTxtHeight, nomTxtHeight)) / 2;
            const rightSide = (this.flexDirection || '').startsWith('row-') ? 'left' : 'right';
            const leftSide = rightSide === 'right' ? 'left' : 'right';
            margin.top += additionH;
            margin.bottom += additionH;
            margin.left += nomMargin[leftSide];
            margin.right += qnMargin[rightSide];
            cell.style.margin = margin;
            cell.qn.style.margin = 0;
            cell.qn.style.margin[leftSide] = qnMargin[leftSide];
            cell.nom.style.margin = 0;
            cell.nom.style.margin[rightSide] = nomMargin[rightSide];
            // tỉ lệ được ước lượng gần đúng chứ không chính xác 100%
            ratio = this.calcCellMarginFontsizeRatio(
                margin,
                (qnFontsize * qnNoChars) + nomFontsize + nomMargin[rightSide] + qnMargin[leftSide],
                Math.max(qnFontsize, nomFontsize)
            );
        } else {
            // chiều dọc, mặc định thì chữ Nôm xếp trên chữ Quốc ngữ
            const qnW = qnTxtWidth + qnMargin.left + qnMargin.right;
            const nomW = nomTxtWidth + nomMargin.left + nomMargin.right;
            const addtionW = (Math.max(qnW, nomW) - Math.max(qnTxtWidth, nomTxtWidth)) / 2;
            const above = (this.flexDirection || '').startsWith('column-') ? 'bottom' : 'top';
            const below = above === 'top' ? 'bottom' : 'top';
            margin.top += nomMargin[above];
            margin.bottom += qnMargin[below];
            margin.left += addtionW;
            margin.right += addtionW;
            cell.style.margin = margin;
            cell.qn.style.margin = 0;
            cell.qn.style.margin[above] = qnMargin[above];
            cell.nom.style.margin = 0;
            cell.nom.style.margin[below] = nomMargin[below];
            // tỉ lệ được ước lượng gần đúng chứ không chính xác 100%
            ratio = this.calcCellMarginFontsizeRatio(
                margin,
                Math.max(qnFontsize * qnNoChars, nomFontsize),
                qnFontsize + nomFontsize + nomMargin[below] + qnMargin[above]
            );
        }
        return ratio;
    }

    /**
     * Co kích thước của các cell trong một cột lại để fit vừa đủ chiều cao lá sớ
     *
     * @param {*} engine instance của VlsTplEngine
     * @param {array} cells các cell của cột
     * @param {number} heightDecAmount lượng chiều cao cần giảm của cột đề fit vừa lá sớ
     * @param {number} widthDecAmount lượng chiều rộng cần giảm của cột để fit vừa lá sớ
     */
    scaleColumn(engine, cells, heightDecAmount, widthDecAmount) {
        const chDec = heightDecAmount / cells.length; // lượng giảm của mỗi cell theo chiều cao
        const cwDec = widthDecAmount; // lượng giảm của mỗi cell theo chiều rộng
        Logger.debug('Mỗi cell thuộc cột phải giảm theo chiều rộng', cwDec, ', theo chiều cao', chDec);
        for (let i = 0; i < cells.length; i++) {
            const cell = cells[i];
            if (cell.isMultiLang()) {
                // song ngữ
                const ratio = this.modifyCellMargin(cell, engine);
                // Logger.debug('////////////////////// song ngữ //////////////////////');
                // Logger.debug('ratio', ratio);
                // Logger.debug('--------------------------------------------');
                this.scaleCell(cell.style, ratio, cwDec, chDec);
                this.scaleCell(cell.qn.style, ratio, cwDec, chDec); // TODO: có thể có side-effect giảm margin giữa 2 cell Quốc ngữ và Nôm về zero
                this.scaleCell(cell.nom.style, ratio, cwDec, chDec);
            } else if (cell.nom.word !== undefined) {
                // nôm, tỉ lệ chỉ được ước lượng tương đối, không chính xác 100%
                const ratio = this.calcCellMarginFontsizeRatio(
                    cell.style.margin,
                    cell.nom.style.fontSize,
                    cell.nom.style.fontSize
                );
                // Logger.debug('/////////////////////// nôm /////////////////////');
                // Logger.debug('ratio', ratio);
                // Logger.debug('margin', cell.style.margin);
                // Logger.debug('fontSize', cell.nom.style.fontSize);
                // Logger.debug('word', cell.nom.word);
                // Logger.debug('cellType', cell.cellType);
                // Logger.debug('placeholderOrigin', cell.placeholderOrigin);
                // Logger.debug('--------------------------------------------');
                cell.style.fontSize = cell.nom.style.fontSize;
                this.scaleCell(cell.style, ratio, cwDec, chDec);
                cell.nom.style.fontSize = cell.style.fontSize;
            } else {
                // mặc định là quốc ngữ, tỉ lệ chỉ được ước lượng tương đối, không chính xác 100%
                const qnNoChars = (cell.qn.word || '').length;
                const ratio = this.calcCellMarginFontsizeRatio(
                    cell.style.margin,
                    cell.qn.style.fontSize * qnNoChars,
                    cell.qn.style.fontSize
                );
                // Logger.debug('/////////////////////// quốc ngữ /////////////////////');
                // Logger.debug('ratio', ratio);
                // Logger.debug('margin', cell.style.margin);
                // Logger.debug('fontSize', cell.qn.style.fontSize);
                // Logger.debug('word', cell.qn.word);
                // Logger.debug('cellType', cell.cellType);
                // Logger.debug('placeholderOrigin', cell.placeholderOrigin);
                // Logger.debug('--------------------------------------------');
                cell.style.fontSize = cell.qn.style.fontSize;
                this.scaleCell(cell.style, ratio, cwDec, chDec);
                cell.qn.style.fontSize = cell.style.fontSize;
            }
        }
        return cells;
    }

    /**
     * Ước lượng kích thước còn trống của cột hiện tại
     *
     * @param {number} actualHeight tổng kích thước của cột
     * @param {array} existedCells các cell hiện tại có trong cột
     * @param {*} engine
     */
    calculateRoomAvail(actualHeight, existedCells, engine) {
        let availRoom = actualHeight;
        each(existedCells, cell => {
            const [cellWidth, cellHeight] = cell.estimateSize(engine, this._lang); // eslint-disable-line
            const { top, bottom } = this.getMargins(cell); // cell.style.margin || { top: 0, bottom: 0 };
            availRoom -= (cellHeight + top + bottom);
        });
        return availRoom;
    }

    /**
     * Hiệu chỉnh lại margin top và margin bottom của các cell trong cột
     *
     * @param {array} cells các cell trong cột
     * @param {number} availableMargins tổng số margin cần phân phối
     */
    modifyMarginCellsOfCol(cells, availableMargins) { // eslint-disable-line
        const avgMargin = Math.floor(availableMargins / (cells.length - 1) / 2);
        for (let i = 1; i < cells.length; i++) {
            const aboveCell = cells[i - 1];
            const belowCell = cells[i];
            aboveCell.style.margin.bottom = avgMargin;
            belowCell.style.margin.top = avgMargin;
        }
    }

    /**
     * Sinh mã HTML tương ứng với dữ liệu truyền vào `cols`, mã HTML sinh ra được nhúng Flexbox CSS
     * để hiển thị.
     *
     * @param {array} cols mảng các column, mỗi column là mảng của các cell
     * @param {number} maxWidth chiều rộng tối đa lá sớ
     * @param {*} maxHeight chiều cao tối đa của lá sớ
     * @param {number} totalCells tổng số cells sau khi fillup dữ liệu
     * @param {boolean} wholeHtml nếu true thì có tag html, head, body, ngược lại chỉ sinh div để bao template
     * @param {*} worshipMetadata object { lsname, lslang, lsid, isPreview, capitalize }
     */
    constructHTML(cols, maxWidth, maxHeight, totalCells, wholeHtml = tplConst.GEN_WHOLE_HTML, worshipMetadata) {
        // const findEndingCellPos = column => {
        //     let idx = column.length - 1;
        //     for (; idx >= 0; idx--) {
        //         if (!column[idx].isFaked) break;
        //     }
        //     return idx;
        // };
        const htmlCols = [];
        const interactiveCellIds = []; // danh sách các cellId sẽ gửi cho client
        const interactiveCellFonts = {}; // kích thước font của các cell
        const {
            isPreview, columnDisplay, capitalize: capitalizeConfig
        } = worshipMetadata;
        let remainCells = totalCells;
        const endColumnPos = cols.length - 1;

        const capitalismWord = (wordText, paddingSpace = false) => {
            let term = wordText;
            if (wordText) {
                if (capitalizeConfig === 'capitalizeAll') {
                    term = wordText.toUpperCase();
                } else if (capitalizeConfig === 'capitalizeFirst') {
                    term = capitalize(wordText);
                }
                // if (paddingSpace) {
                //     const nChars = term.length;
                //     const diff = 15 - nChars; // giả thiết tổng số kí tự một cell cột chứa dấu triện không vượt quá 9 kí tự
                //     if (this.flexDirection === 'row' && diff > 0) {
                //         term = `${term}${fill(Array(diff), '&nbsp;').join('')}`;
                //     } else if (this.flexDirection === 'row-reverse' && diff > 0) {
                //         term = `${fill(Array(diff), '&nbsp;').join('')}${term}`;
                //     }
                // }
            }
            return term;
        };

        each(cols, (column, columnIdx) => {
            const htmlCells = [];
            // số lượng cell còn lại cần xử lý (không bao gồm các cell của cột hiện tại đang xử lý)
            remainCells -= column.length;
            const endCellPos = column.length - 1; /* findEndingCellPos(column); */
            let columnLoc = '';
            if (columnIdx === 0) {
                columnLoc = 'ecol'; // end column
            } else if (columnIdx === endColumnPos) {
                columnLoc = 'bcol'; // begin column
            }
            const placeholdersOfColumn = []; // giải pháp vá víu khi tự động giãn các chữ
            const isSealInCol = columnIdx === this.seal.offset;
            each(column, (cell, cellIdx) => {
                const tncQn = cell.qn; // tnc = tiny cell
                const tncNom = cell.nom;
                const orientation = cell.direction;
                // cellId tương ứng với các cell thuộc mảng `this.cells`, cellId này được dùng để tạo id cho
                // mỗi tag div đại diện cho mỗi cell trong HTML
                const cId = cellIdx + remainCells;
                let cellLoc = '';
                if (cellIdx === 0) {
                    cellLoc = 'bc'; // begin cell
                } else if (cellIdx === endCellPos) {
                    cellLoc = 'ec'; // end cell
                }
                const isAdjustmentCell = (cell.isFaked && cell.metadata);
                if (/* tncQn.word && tncNom.word */ this.wsLang === 'songngu') {
                    // sớ song ngữ hoặc adjustment cell
                    const tncQnHtml = this.genCellHTML(cId, capitalismWord(tncQn.word, isSealInCol), tncQn.style, '', true, true, orientation);
                    const tncNomHtml = this.genCellHTML(cId, tncNom.word, tncNom.style, '', true, false, orientation);
                    const cellHtml = this.genCellHTML(
                        cId, `${tncNomHtml}${tncQnHtml}`, cell.style, cellLoc, false, null, orientation,
                        isAdjustmentCell, isPreview, cell.metadata
                    );
                    htmlCells.push(cellHtml);
                    interactiveCellIds.push(cId);
                    interactiveCellFonts[cId] = {
                        qn: {
                            fontSize: tncQn.style.fontSize,
                            margin: tncQn.style.margin,
                        },
                        nom: {
                            fontSize: tncNom.style.fontSize,
                            margin: tncNom.style.margin,
                        }
                    };
                } else if (/* tncQn.word */ this.wsLang === 'qn') {
                    // sớ quốc ngữ
                    tncQn.style.margin = cell.style.margin || tncQn.style.margin;
                    htmlCells.push(this.genCellHTML(
                        cId, capitalismWord(tncQn.word), tncQn.style, cellLoc, false, null, null,
                        isAdjustmentCell, isPreview, cell.metadata
                    ));
                    interactiveCellIds.push(cId);
                    interactiveCellFonts[cId] = {
                        fontSize: tncQn.style.fontSize,
                        margin: tncQn.style.margin,
                    };
                } else if (/* tncNom.word */ this.wsLang === 'nom') {
                    // sớ nôm
                    tncNom.style.margin = cell.style.margin || tncNom.style.margin;
                    htmlCells.push(this.genCellHTML(
                        cId, tncNom.word, tncNom.style, cellLoc, false, null, null,
                        isAdjustmentCell, isPreview, cell.metadata
                    ));
                    interactiveCellIds.push(cId);
                    interactiveCellFonts[cId] = {
                        fontSize: tncNom.style.fontSize,
                        margin: tncNom.style.margin,
                    };
                }
                if (!(cell.isStatic || cell.isFaked)) placeholdersOfColumn.push(cell.cellType);
            });
            let flexColumnCnf;
            let sealRegionHtml = ''; // HTML của cột chứa dấu triện
            let columnMarginLR = ''; // nếu cột đầu tiên chứa triện thì cần tới margin để căn dấu cho dễ và nhìn sớ cân đối
            if (columnIdx > this.seal.offset) {
                flexColumnCnf = '1 0 auto';
                // if (lslang === 'qn') columnMarginLR = 'margin-right:2px';
            } else if (columnIdx < this.seal.offset) {
                flexColumnCnf = `0 0 ${this.seal.x / this.seal.offset}px`;
            } else {
                flexColumnCnf = `0 0 ${this.seal.width}px`;
                /*
                 * 8 cell đầu của cột sẽ đưa vào region của dấu triện
                 * thứ tự các phần tử sẽ là 1.Thiên, 2.Vận, 3.<faked cell>, 4.<can năm cúng>, 5.<faked cell>,
                 * 6.<faked cell>, 7.<chi năm cúng>, 8.<faked cell> ==> DEPRECATED
                 *
                 * UPDATED: cột chứa dấu triện đã bỏ hết các faked cell chứa flags, thứ tự sẽ như sau:
                 * 1.Thiên, 2.Vận, 3.<can năm cúng>, 4.<dấu triện>, 5.<chi năm cúng>
                 */
                const sealRegionCells = htmlCells.splice(0, 5);
                sealRegionHtml = `<div style="width:100%">
                                    <div style="display:flex;
                                        flex-flow:column nowrap;
                                        justify-content:flex-start;
                                        align-items:center;
                                        height:${this.seal.y - this.padTop}px;
                                        width:100%">
                                        ${join(sealRegionCells.splice(0, 2), '')}
                                    </div>
                                    <div id="vlswsseal"
                                        style="display:flex;
                                        background:lightgrey;
                                        flex-flow:column nowrap;
                                        justify-content:flex-start;
                                        align-items:center;
                                        width:100%">
                                        ${join(sealRegionCells, '')}
                                    </div>
                                 </div>`;
                if (this.seal.offset === 0) {
                    columnMarginLR = `margin:0 ${this.seal.x}px`;
                } else {
                    columnMarginLR = `margin-right:${this.seal.x}px`;
                }
            }
            let alignItemsOfCol = 'center'; // các chữ của cùng cột căn theo trục giữa của cột
            if (!sealRegionHtml) {
                if (this.wsLang === 'songngu' && this.flexDirection === 'row') {
                    // sớ song ngữ Nôm-Qn ngang thì căn thẳng hàng theo chữ Nôm
                    alignItemsOfCol = 'flex-start';
                } else if (this.wsLang === 'songngu' && this.flexDirection === 'row-reverse') {
                    // sớ song ngữ Qn-Nôm ngang thì căn thẳng hàng theo chữ Nôm
                    alignItemsOfCol = 'flex-end';
                } else if (this.wsLang === 'qn') {
                    // sớ Quốc ngữ thì căn các chữ trong cột theo bên trái
                    alignItemsOfCol = 'flex-start';
                }
            }
            // các cell thuộc cùng một cột, được sắp xếp theo chiều dọc
            const styleDisplay = 'flex'; // this.shouldHandlingSpacing(placeholdersOfColumn) ? columnDisplay : 'flex';
            let styleHeight = '';
            if (columnDisplay === 'flex') {
                // tự động giãn chữ
                // let columnHeight = maxHeight;
                // if (placeholdersOfColumn.length) {
                //     columnHeight = Math.ceil(maxHeight * (column.length / this.cellsPerColumn));
                // }
                const columnHeight = Math.ceil(maxHeight * (column.length / this.cellsPerColumn));
                styleHeight = `height:${Math.min(columnHeight, maxHeight)}px;`;
            }
            const html = `<div id="col${htmlCols.length}" loc="${columnLoc}"
                                style="display:${styleDisplay};
                                      flex-flow:column nowrap;
                                      justify-content:flex-start;
                                      align-items:${alignItemsOfCol};
                                      flex:${flexColumnCnf};
                                      ${styleHeight}
                                      ${columnMarginLR}">
                                ${sealRegionHtml}${join(htmlCells, '')}
                         </div>`;
            htmlCols.push(html);
        });
        // các cột được sắp xếp theo chiều ngang, trái sang phải
        // nền giấy: HTML chỉ MANG DỮ LIỆU, CSS do editor phía client gán (giống bản gốc)
        const paperBgBase64 = pickPaperBackground(maxWidth, maxHeight);
        const htmlContent = `<div id="vlscontent"
                                style="width: ${maxWidth}px;
                                       height: ${maxHeight}px;
                                       padding: ${this.padTop}px ${this.padRight}px ${this.padBottom}px ${this.padLeft}px;
                                       display: flex;
                                       flex-flow: row nowrap;
                                       justify-content: center;
                                       align-items: flex-start">
                                ${join(htmlCols, '')}
                                <div style="display:none;">
                                    <script id="vlsscript" type="text/javascript">
                                    window.VLS_BG_BASE64 = ${JSON.stringify(paperBgBase64)};
                                        var hlcells = [${this.highlightCells}];
                                        var cells = [${interactiveCellIds}];
                                        var cols = [${range(htmlCols.length)}];
                                        var supportedFonts = ${JSON.stringify(tplConst.FONTNAMES_SUPPORTED)};
                                        var supportedFontSizes = ${JSON.stringify(tplConst.FONTSIZES_SUPPORTED)};
                                        var refreshTemplate = "${tplConst.VLSTPL_REFRESH_TEMPLATE_FUNC}";
                                        var fontCells = ${JSON.stringify(interactiveCellFonts)};
                                        var previewWorship = ${isPreview};
                                    </script>
                                </div>
                            </div>`;
        // const htmlContent = `<div id="vlscontent"
        //                         style="width: ${maxWidth}px;
        //                                height: ${maxHeight}px;
        //                                padding: ${this.padTop}px ${this.padRight}px ${this.padBottom}px ${this.padLeft}px;
        //                                display: flex;
        //                                flex-flow: row nowrap;
        //                                justify-content: center;
        //                                align-items: flex-start">
        //                         ${join(htmlCols, '')}
        //                     </div>`;

        let resultHtml = `<div id="vlscontainer" style="display: flex;">
                            ${htmlContent}
                         </div>`;
        if (wholeHtml) {
            resultHtml = `<!DOCTYPE html>
                            <head>
                                <meta charset="UTF-8">
                                <link rel="stylesheet" href="${tplConst.VLSTPL_EDITOR_CSS}" />
                                <script src="${tplConst.VLSTPL_JQUERY_SCRIPT}"></script>
                                <script src="${tplConst.VLSTPL_JQUERY_UI_SCRIPT}"></script>
                                <script src="${tplConst.VLSTPL_JQUERY_CONTEXT_MENU_SCRIPT}"></script>
                                <script src="${tplConst.VLSTPL_SPECTRUM_SCRIPT}"></script>
                                <script src="${tplConst.VLSTPL_EDITOR_SCRIPT}"></script>
                            </head>
                            <body>
                                ${resultHtml}
                            </body>
                          </html>`;
        }
        // return htmlMinify(resultHtml, {
        //     minifyCSS: true,
        //     minifyJS: true,
        // });
        return {
            html: resultHtml,
            metaBundle: {
                hlcells: this.highlightCells,
                cells: interactiveCellIds,
                cols: range(htmlCols.length),
                supportedFonts: tplConst.FONTNAMES_SUPPORTED,
                supportedFontSizes: tplConst.FONTSIZES_SUPPORTED,
                refreshTemplate: tplConst.VLSTPL_REFRESH_TEMPLATE_FUNC,
                fontCells: interactiveCellFonts,
                previewWorship: isPreview
            }
        };
    }

    /**
     * Sinh mã HTML cho một cell, cell sẽ được bao bởi thẻ `div`. Trong trường hợp sinh mã HTML cho cell
     * của sớ song ngữ thì `direction` nhận 1 trong 2 giá trị `vertical` hoặc `horizontal`, ngược lại
     * trường hợp sinh mã HTML cho cell của sớ Quốc ngữ hoặc Nôm thì direction nhận giá trị `null`.
     *
     * Nếu lòng sớ gen ở chế độ preview thì đặt `flexDirection=undefined`
     *
     * @param {number} cellIdx
     * @param {string} text
     * @param {*} style instance của CellStyle
     * @param {string} cellLoc vị trí của cell trong cột, hoặc là 'bc' (begin cell), 'ec' (end cell) hay '' (mid cell)
     * @param {boolean} isTinyCell
     * @param {boolean} isQn có thể truyền null, trường này chỉ được dùng khi `isTinyCell=true`
     * @param {string} direction `vertical` | `horizontal` | `null`
     * @param {boolean} isAdjustmentCell gen HTML cho adjustment cell?
     * @param {boolean} isPreview gen cell's HTML ở chế độ preview (dùng khi `isAdjustmentCell = true`)
     * @param {*} cellMetadata thông tin bổ sung của cell
     */
    genCellHTML( // eslint-disable-line
        cellIdx, text, style, cellLoc, isTinyCell, isQn, direction,
        isAdjustmentCell = false, isPreview = true, cellMetadata = undefined
    ) {
        let cellIdentity = `cell${cellIdx}`;
        let cellClass = 'cell'; // class="cell"
        if (isTinyCell) {
            if (isQn) {
                cellIdentity = `qn${cellIdx}`;
                cellClass = `qn  ${cellClass}`; // class="qn cell" cho tiny cell quốc ngữ
            } else {
                cellIdentity = `nom${cellIdx}`;
                cellClass = `nom  ${cellClass}`; // class="nom cell" cho tiny cell nôm
            }
        }
        // if (isAdjustmentCell) {
        //     // thêm class .ignore cho adjustment cell đứng giữa (pos = middle)
        //     if (cellMetadata && cellMetadata.pos === 'middle') cellClass = `${cellClass} ignore`;
        //     cellClass = `${cellClass} vlsflag`;
        // }

        let toggleClass = 'class="cellmultilang"'; // class CSS dùng để toggle khi render lòng sớ song ngữ
        if (this.flexDirection) {
            toggleClass = `style="display:flex;flex-direction:${this.flexDirection};align-items:center;"`; // cần thiết để chuyển đổi Nôm-Qn ngang dọc với lòng sớ song ngữ
        }

        let cellStyle = style.toInlineStyle(isTinyCell, isQn, direction);
        let textDisplay = ((text === ' ' || text === '!@') ? '&nbsp;' : text) || '';
        // let textDisplay = (text || '').replace(' ', '&nbsp;');
        if (isAdjustmentCell) {
            // thêm class .ignore cho adjustment cell đứng giữa (pos = middle)
            if (cellMetadata && cellMetadata.pos === 'middle') cellClass = `${cellClass} ignore`;
            cellClass = `${cellClass} vlsflag`;
            const {
                top, left, right, bottom
            } = style.margin;
            textDisplay = '&nbsp;';
            cellStyle = `display: inline-table; margin: ${top}px ${right}px ${bottom}px ${left}px;`;
            if (isPreview && cellMetadata && cellMetadata.pos !== 'middle') {
                textDisplay = tplConst.ADJUSTMENT_SYMBOL;
            } else if (!(top || left || right || bottom)) {
                // chế độ print thì sẽ ẩn adjustment cell khi tất cả margin set về zero
                cellStyle = 'display: none;';
            }
        }
        return `<div id="${cellIdentity}" class="${cellClass}" style="${cellStyle}" loc="${cellLoc}">
                    <span ${toggleClass}>${textDisplay}</span>
                </div>`;
    }

    /**
     * Ước lượng chiều rộng để bao trọn lá sớ gồm tất cả các cột và margin giữa các cột.
     *
     * @param {array} cols mảng các column, mỗi column là một mảng các cell
     * @param {*} sumWidthCells tổng chiều rộng của các column (chưa tính margin giữa các column)
     */
    evaluateWidthOfWorship(cols, sumWidthCells) { // eslint-disable-line
        let width = sumWidthCells;
        for (let i = 1; i < cols.length; i++) {
            const leftCol = cols[i - 1];
            const rightCol = cols[i];
            let maxMarginRight = 0;
            let maxMarginLeft = 0;
            for (let j = 0; j < leftCol.length; j++) {
                const mr = leftCol[j].style.margin.right;
                if (mr > maxMarginRight) maxMarginRight = mr;
            }
            for (let j = 0; j < rightCol.length; j++) {
                const ml = rightCol[j].style.margin.left;
                if (ml > maxMarginLeft) maxMarginLeft = ml;
            }
            width += this.handleMargins(maxMarginRight, maxMarginLeft);
        }
        return width;
    }

    get padTop() {
        return this._paddingTop;
    }

    set padTop(value) {
        this._paddingTop = Math.round(value);
    }

    get padBottom() {
        return this._paddingBottom;
    }

    set padBottom(value) {
        this._paddingBottom = Math.round(value);
    }

    get padLeft() {
        return this._paddingLeft;
    }

    set padLeft(value) {
        this._paddingLeft = Math.round(value);
    }

    get padRight() {
        return this._paddingRight;
    }

    set padRight(value) {
        this._paddingRight = Math.round(value);
    }

    get cellsPerColumn() {
        return this._cellsPerColumn;
    }

    set cellsPerColumn(value) {
        this._cellsPerColumn = value;
    }

    /**
     * chiều rộng của lá sớ, theo pixel
     */
    get width() {
        return this._width;
    }

    set width(value) {
        this._width = Math.round(value);
    }

    /**
     * chiều cao của lá sớ, theo pixel
     */
    get height() {
        return this._height;
    }

    set height(value) {
        this._height = Math.round(value);
    }

    /**
     * danh sách các cells của template sớ
     */
    get cells() {
        return this._cells;
    }

    /**
     * Danh sách cellId của các cell được điền dữ liệu
     */
    get highlightCells() {
        return this._highlightCells;
    }

    get forwardOverBackwardMin() {
        return this._forwardOverBackwardMin;
    }

    /**
     * Tỉ lệ tối thiểu giữa `forward/backword` để chuyển các cell được đánh dầu là *SAME_COLUMN*
     * sang cột mới.
     *
     * Giá trị được gán nằm trong khoảng [0, 100]
     *
     * Giá trị trả về được chuẩn hóa trong khoảng [0.0, 1.0]
     */
    set forwardOverBackwardMin(value) {
        if (value > 1) {
            this._forwardOverBackwardMin = value / 100;
        } else {
            this._forwardOverBackwardMin = value;
        }
    }

    get flexDirection() {
        return this._flexDirection;
    }

    get fontSz() {
        return this._fontSz;
    }

    get paper() {
        return this._paper;
    }

    get worshipType() {
        return this._worshipType;
    }

    /**
     * Object trả về theo format
     * `{
     *      x, // tọa độ theo trục hoành vị trí bắt đầu của triện (px)
     *      y, // tọa độ theo trục tung vị trí bắt đầu của triện (px)
     *      width, // chiều rộng của triện (px)
     *      height, // chiều cao của triện (px)
     *      cpos, (id của cột chứa triện cpos = columns.length - offset - 1)
     *      offset // vị trí cột chứa triện tính theo chiều ngược lại (ngược với cpos)
     * }`
     */
    get seal() {
        return Object.freeze(this._seal);
    }

    /**
     * Trả về true nếu một trong số các `placeholders` nằm trong danh sác cần hiệu chỉnh co giãn khoảng không
     * gian giữa các chữ
     *
     * @param {array} placeholders các placeholder cần kiểm tra
     */
    shouldHandlingSpacing(placeholders) { // eslint-disable-line
        let should = false;
        placeholders.forEach(plh => {
            should = (
                plh === tplConst.CELL_PLACEHOLDER_DIACHI ||
                plh === tplConst.CELL_PLACEHOLDER_DANH_SACH_TIN_CHU ||
                plh === tplConst.CELL_PLACEHOLDER_DANH_SACH_GIA_TIEN ||
                // plh === tplConst.CELL_PLACEHOLDER_NOICUNG ||
                plh === tplConst.CELL_PLACEHOLDER_DANH_SACH_DUONG_SO_AM ||
                plh === tplConst.CELL_PLACEHOLDER_DANH_SACH_DUONG_SO_DUONG ||
                plh === tplConst.CELL_PLACEHOLDER_NGACH_SO_TU_DONG ||
                plh === tplConst.CELL_PLACEHOLDER_NGACH_SO_RIENG ||
                plh === tplConst.CELL_PLACEHOLDER_NGACH_SO_MAC_DINH ||
                plh === tplConst.CELL_PLACEHOLDER_NGACH_SO_CO_DINH
            );
            if (should) {
                return false;
            }
        });
        return should;
    }

    get wsLang() {
        return this._lang;
    }

    /**
     * Nếu thiết lập `value=undefined hoặc null hoặc ""` thì sẽ reset lang về `nom`
     */
    set wsLang(value) {
        this._lang = value || 'nom';
    }
}


export default VlsTplTemplate;
