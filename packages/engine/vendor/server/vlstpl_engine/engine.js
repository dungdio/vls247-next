/**
 * Engine sinh template sớ phía server-side
 */
import join from 'lodash/join';
import entries from 'lodash/entries';
import isEmpty from 'lodash/isEmpty';
import {
    VLSEngineBadConstructionError,
    VLSEngineInitializingError,
    WidthExcessiveError,
    HeightExcessiveError,
    VLSFontSizeNegative,
} from './exceptions';
import { ALL_FONTS_SUPPORTED } from './constant';
import VlsTemplate from './template';
import {
    shortcutUpdate as updateLongso,
    read as readLongso,
    updateSpecificTemplate
} from '../models/LongSo';
import { getPaperTypeConfig } from '../models/SettingsSo';
import Logger from '../utils/Logger';

const fs = require('fs');
const path = require('path');
const opentype = require('opentype.js');


// function initializeFonts(fontsDirectory) {
//     const fonts = {};
//     let nomFontDefault;
//     let qnFontDefault;
//     const fontsList = entries(ALL_FONTS_SUPPORTED);
//     Logger.debug('Load fonts từ thư mục', fontsDirectory);
//     Logger.debug('Các font được load', join(Object.keys(ALL_FONTS_SUPPORTED), ','));
//     for (let i = 0; i < fontsList.length; i++) {
//         const [fontName, metadata] = fontsList[i];
//         const [lang, isDefault] = metadata;
//         const fontPath = path.join(fontsDirectory, lang, `${fontName}.ttf`);
//         try {
//             const font = opentype.loadSync(fontPath);
//             if (fonts[fontName] === undefined) {
//                 fonts[fontName] = {};
//             }
//             if (lang === 'both') {
//                 fonts[fontName].nom = font;
//                 fonts[fontName].qn = font;
//             } else {
//                 fonts[fontName][lang] = font;
//             }
//             if (isDefault) {
//                 if (lang === 'both') {
//                     nomFontDefault = font;
//                     qnFontDefault = font;
//                 } else if (lang === 'nom') {
//                     nomFontDefault = font;
//                 } else if (lang === 'qn') {
//                     qnFontDefault = font;
//                 }
//             }
//             // console.info(`Đã load metadata của font ${fontName}`);
//             Logger.info('Đã load metadata của font', fontName);
//         } catch (error) {
//             // console.error(`Không load được font [${lang}]${fontName}`);
//             Logger.error('Không thể load được font [', lang, ']', fontName, 'vì:', error);
//         }
//     }
//     return [fonts, nomFontDefault, qnFontDefault];
// }


function getDefaultFontByLang(queryLang) {
    const fontsSupported = entries(ALL_FONTS_SUPPORTED);
    const fontInfo = fontsSupported.find(([fontName, [lang, isDefault]]) => isDefault && lang === queryLang);
    try {
        return fontInfo[0]
    } catch (error) {
        throw new Error(`Không thể tìm thấy cấu hình font mặc định ứng với lang=${queryLang}! Vui lòng xem lại cấu hình font tương ứng với ngôn ngữ tương ứng.`);
    }
}


function loadFontRequired(fontName, lang, fontDirectory) {
    let fontPath = path.join(fontDirectory, lang, `${fontName}.ttf`);
    if (!fs.existsSync(fontPath)) {
        const defaultFontName = getDefaultFontByLang(lang);
        fontPath = path.join(fontDirectory, lang, `${defaultFontName}.ttf`);
    }
    let font;
    try {
        font = opentype.loadSync(fontPath);
    } catch (error) {
        // console.error(`Không load được font [${lang}]${fontName}`);
        Logger.error('Không thể load được font [', lang, ']', fontName, 'vì:', error);
    }
    return font;
}


const singleton = Symbol('singletonEngine');
const singletonEnforcer = Symbol('singletonEnforcerEngine');


class VlsTplEngine {
    /**
     * Tạo mới instance of engine template
     */
    constructor(enforcer) {
        if (enforcer !== singletonEnforcer) {
            // throw new Error('Constructor không được phép gọi trực tiếp, hãy dùng "const vlstplEngine = VlsTplEngine.instance;"');
            throw new VLSEngineBadConstructionError();
        }
        // VLS_FONTS_DIR dùng khi build Electron desktop app
        this._fontsDirectory = process.env.VLS_FONTS_DIR || path.resolve(__dirname, '../fonts');
        // FIXED: trên Electron vì lý do nào đấy VLS_FONTS_DIR không kịp cập nhật giá trị, điều này có thể
        // dẫn đến đường dẫn thư mục _fontsDirectory không tồn tại
        if (process.versions.electron !== undefined && !fs.existsSync(this._fontsDirectory)) {
            // FIXED: chỉ đúng cho project VLS_Desktop_App
            if (process.env.NODE_ENV === 'production') {
                this._fontsDirectory = path.resolve(__dirname, '../../fonts');
            } else {
                this._fontsDirectory = path.resolve(__dirname, '../../../fonts');
            }
        }
        this._maxRetry = 1;
        // this._initialize();
        this._supportedFonts = {}; // lưu các font được khởi tạo, phải chủ động giải phóng các đối tượng này để thu hồi RAM khi cần thiết
    }

    // _initialize() {
    //     this._initializing = true;
    //     const [fontsSupported, nomFontDefault, qnFontDefault] = initializeFonts(this._fontsDirectory);
    //     this._supportedFonts = fontsSupported;
    //     this._nomFontDef = nomFontDefault;
    //     this._qnFontDef = qnFontDefault;
    //     this._initializing = false;
    // }

    static get instance() {
        if (!this[singleton]) {
            this[singleton] = new VlsTplEngine(singletonEnforcer);
        }

        return this[singleton];
    }

    setFontsDirectory(fontsDirectory) {
        this._fontsDirectory = fontsDirectory;
        return this;
    }

    // reinitialize() {
    //     Logger.info('load lại thông tin các font từ thư mục', this._fontsDirectory);
    //     this._initialize();
    // }

    /**
     * Tham chiếu đến font có tên ứng với giá trị của `fontName`, nếu không có font
     * tương ứng với ngôn ngữ `lang` thì trả về giá trị _undefined_
     * 
     * Hàm hoạt động theo nguyên tắc lazy load.
     *
     * @param {string} fontName tên font
     * @param {string} lang `nom` hoặc `qn`
     */
    font(fontName, lang) {
        let font = this._supportedFonts[fontName];
        if (font) {
            return font[lang];
        }
        this._initializing = true;
        font = loadFontRequired(fontName, lang, this._fontsDirectory);
        this._supportedFonts[fontName] = {
            qn: font,
            nom: font
        };
        this._initializing = false;
        return font;
    }

    freeMemory() {
        Logger.debug('Giải phóng bộ nhớ chỉ cần thiết với môi trường Electron!')
        if (process.versions && process.versions.electron) {
            Logger.debug('Giải phóng vùng nhớ chiếm bởi font metadata!');
            // nếu môi trường Electron thì release RAM
            this._supportedFonts = {};
        }
    }

    // /**
    //  * opentype's font mặc định cho chữ Nôm, có thể là undefined nếu không set font Nôm mặc định,
    //  * dùng khi yêu cầu một font chữ Nôm nào đấy nhưng hệ thống không có sẵn.
    //  */
    // get nomFont() {
    //     return this._nomFontDef;
    // }

    // /**
    //  * opentype's font mặc định cho chữ Quốc ngữ, có thể là undefined nếu không set font Quốc ngữ mặc định,
    //  * dùng khi yêu cầu một font chữ Quốc ngữ nào đấy nhưng hệ thống không sẵn có.
    //  */
    // get qnFont() {
    //     return this._qnFontDef;
    // }

    get initializing() {
        return this._initializing;
    }

    get maxRetry() {
        return this._maxRetry;
    }

    /**
     * Thông tin debug cột chứa quá nhiều cell được đánh dấu SAME_COLUMN
     *
     * @param {array} cells các cells của mẫu sớ
     * @param {number} startCId vị trí bắt đầu cell thuộc cột quá cao
     * @param {number} endCId vị trị kết thúc của cell thuộc cột quá cao
     * @param {number} roomAvailable chiều cao thực có
     * @param {number} roomNeeded chiều cao tối thiểu cần có
     */
    debugHeightExcessError(cells, startCId, endCId, roomAvailable, roomNeeded) { // eslint-disable-line
        Logger.debug('Các cell này được đánh dấu SAME_COLUMN, nhưng chiều cao lòng sớ không đủ để chứa');
        for (let whichId = startCId; whichId <= endCId; whichId++) {
            const whichCell = cells[whichId];
            Logger.debug('cell số', whichId, '[', whichCell.qn.word, whichCell.nom.word, '], anchor =', whichCell.anchor);
        }
        Logger.debug('Để hiển thị đúng lóng sớ cần height =', roomNeeded, ', thực tế height =', roomAvailable);
        Logger.debug(`Trên web hãy inspect và tìm các element có id từ cell${startCId}-cell${endCId}`);
    }

    /* for internal using only */
    doGenlsHTML(lsData, dataOfPlaceholders, cellsConfigRuntime, printingConfig, fontSizeScale = 1.0, retryCounter = 0, isPreview = true) {
        const {
            width, height, top, bottom, left, right, cpc, cpcsn, cpcqn, flexDirection, paper, globalPadding, columnDisplay = 'flex', capitalize
        } = printingConfig;
        const {
            template, longsoId, name, lang, kind, placeholders
        } = lsData;
        let fontSz;
        Logger.debug('/////////////////////////////// lòng sớ', name, lang, '/////////////////////////////////');
        if (retryCounter > 0 && retryCounter <= this.maxRetry) {
            fontSz = getPaperTypeConfig(paper).fontSize[lang];
            Logger.warn(`Áp đặt fontSz=${fontSz}, khổ giấy ${paper}, cho lòng sớ ${name} ${longsoId}`);
        } else if (retryCounter > this.maxRetry) {
            Logger.error(`Không thể điền hết dữ liệu vào lòng sớ ${name}-${lang} (${longsoId}) với khổ giấy ${paper}`);
            // thiết lập lại fontsize mặc định cho mỗi loại fontsize tương ứng với mỗi loại giấy in
            Logger.debug('Thiết lập lại kích thước fontsize mặc định tương ứng với loại giấy in và lòng sớ', lang, 'có thể giải quyết vấn đề này');
            throw new Error(`Không thể điền hết tất cả dữ liệu vào lòng sớ '${name}-${lang}' trên khổ giấy '${paper}', chọn khổ giấy to hơn có thể giải quyết được vấn đề này!`);
        }
        const vlstpl = new VlsTemplate(flexDirection, fontSz, paper, kind, lang);
        try {
            // load lòng sớ từ template, các cấu hình in cũng sẽ được load từ template
            vlstpl.fromJson(template, fontSizeScale)
                .fillup(dataOfPlaceholders)
                .validateAndTuningStaticCells(cellsConfigRuntime); // phải gọi sau hàm fillup để validate chính xác cell mà user mong muốn
            // Logger.debug('Cấu hình printingConfig runtime', printingConfig);
            // cập nhật lại cấu hình in lòng sớ nếu có
            if (width) vlstpl.width = width;
            if (height) vlstpl.height = height;
            if (globalPadding) {
                vlstpl.padTop = top || 0;
                vlstpl.padBottom = bottom || 0;
                vlstpl.padLeft = left || 0;
                vlstpl.padRight = right || 0;
            }
            if (lang === 'songngu' && cpcsn) {
                vlstpl.cellsPerColumn = cpcsn;
            } else if (lang === 'qn' && cpcqn) {
                vlstpl.cellsPerColumn = cpcqn;
            } else {
                vlstpl.cellsPerColumn = cpc;
            }
            // cấu hình các cell theo cấu hình runtime (font, fontsize, margin, ...) và sinh mã HTML
            return [
                vlstpl,
                vlstpl.editMyCells(cellsConfigRuntime, fontSizeScale)
                    .exportToHTMLv2(this, {
                        lsname: name,
                        // lslang: lang,
                        lsid: longsoId,
                        isPreview,
                        placeholders,
                        dataOfPlaceholders,
                        columnDisplay,
                        capitalize
                    }),
                fontSizeScale
            ];
        } catch (error) {
            // TODO: khi minify code thì error instanceof không hoạt động chính xác nên check kèm điều kiện error.name
            if (error instanceof HeightExcessiveError || error.name === 'HeightExcessiveError') {
                const {
                    expected, actual, startCellId, endCellId
                } = error;
                // thông tin debug cột nào quá dài
                this.debugHeightExcessError(vlstpl.cells, startCellId, endCellId, actual, expected);
                // ước lượng tỉ lệ co giãn của font chữ để fit lòng sớ vào khổ giấy
                const fontSizeScale = 2 - (expected / actual); // công thức này được giản lược để tăng hiệu năng tính toán
                Logger.debug('Expected height =', expected, ', Actual height =', actual, ', nCells =', (endCellId - startCellId) + 1);
                Logger.debug('Sinh lại lòng sớ với fontSizeScale =', fontSizeScale);
                return this.doGenlsHTML(lsData, dataOfPlaceholders, cellsConfigRuntime, printingConfig, fontSizeScale, 0, isPreview);
            } else if (error instanceof WidthExcessiveError || error.name === 'WidthExcessiveError') {
                const {
                    actual, expected, noOfColumns
                } = error;
                // không tự động xử lý lòng không đủ chiều rộng do co kích thước chữ gây ảnh hưởng đến liêm luật sớ
                Logger.debug(`Lòng sớ không đủ rộng: actual=${actual}, expected=${expected}, cols=${noOfColumns}`);
                throw error;
            } else if (error instanceof VLSFontSizeNegative || error.name === 'VLSFontSizeNegative') {
                Logger.debug('Tự động render lại lòng sớ do lỗi', error.message);
                return this.doGenlsHTML(lsData, dataOfPlaceholders, cellsConfigRuntime, printingConfig, 1.0, retryCounter + 1, isPreview);
            } else {
                throw error;
            }
        }
    }

    /**
     * Sinh HTML tương ứng với lòng sớ.
     * Hàm tự động cập nhật lòng sớ nếu phát hiện có cấu hình thay đổi (cấu hình của bất cứ cell nào thay đổi)
     * Hàm trả về một `Promise` và luôn đảm bảo trả về HTML được sinh ra dù có lỗi khi update database.
     *
     * @param {*} lsData cấu trúc { template, longsoId, name, lang, kind, placeholders }
     * @param {*} dataOfPlaceholders dữ liệu điền vào template lòng sớ
     * @param {*} cellsConfigRuntime cấu hình style của các cell sau khi được user chỉnh sửa
     * @param {*} printingConfig cấu hình in của lòng sớ
     * @param {boolean} isPreview
     */
    genLsHTML(lsData, dataOfPlaceholders, cellsConfigRuntime, printingConfig, isPreview) {
        // if (this.initializing) {
        //     // throw new Error('VlsTplEngine đang trong quá trình khởi tạo!');
        //     throw new VLSEngineInitializingError();
        // }
        const { longsoId, name, lang } = lsData;
        const [vlstpl, lshtml, fontSizeScale] =
            this.doGenlsHTML(lsData, dataOfPlaceholders, cellsConfigRuntime, printingConfig, 1.0, 0, isPreview);
        // Hook đọc-only cho tầng trên (liệt kê ô chữ để sửa). Không ảnh hưởng kết quả render.
        if (typeof this.cellsHook === 'function') {
            try {
                this.cellsHook(lsData, vlstpl);
            } catch (hookError) {
                Logger.error('cellsHook lỗi', hookError);
            }
        }
        // cập nhật lại cấu hình lòng sớ nếu cần thiết
        if (!isEmpty(cellsConfigRuntime) && this.allowTemplateWrite !== false) {
            // return updateLongso(longsoId, { template: vlstpl.toJson(1 / fontSizeScale) })
            //     .then(() => {
            //         Logger.debug(`Sinh mã HTML của lòng sớ ${longsoId} thành công`);
            //         return lshtml;
            //     })
            //     .catch((error) => {
            //         Logger.error('Sinh mã HTML của lòng sớ', longsoId, 'thành công, tuy nhiên không thể cập nhật cấu hình lòng sớ vào database vì', error);
            //         return lshtml;
            //     });
            return updateSpecificTemplate(longsoId, vlstpl.toJson(1 / fontSizeScale), vlstpl.paper)
                .then(() => {
                    Logger.debug(`Cập nhật style và sinh mã HTML của lòng sớ ${name}-${lang}(${longsoId}) thành công`);
                    return lshtml;
                })
                .catch((error) => {
                    Logger.error('Sinh mã HTML của lòng sớ', name, lang, longsoId, 'thành công, tuy nhiên không thể cập nhật style của lòng sớ vào database vì', error);
                    return lshtml;
                });
        }
        Logger.debug(`Sinh mã HTML của lòng sớ ${name}-${lang}(${longsoId}) thành công`);
        return Promise.resolve(lshtml);
    }
}


export default VlsTplEngine;
