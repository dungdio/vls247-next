/*
 * Các exception khi xử lý render các lòng sớ template
 * TODO: cài thêm plugin **babel-plugin-transform-builtin-extend** để sử dụng đúng chức năng hàm **instanceof**
 * tham khảo
 * https://github.com/loganfsmyth/babel-plugin-transform-builtin-extend
 * https://stackoverflow.com/questions/33870684/why-doesnt-instanceof-work-on-instances-of-error-subclasses-under-babel-node/33877501#33877501
 */


/**
 * Chiều rộng lòng sớ không đủ để chứa dữ liệu khi rendering
 */
export class WidthExcessiveError extends Error {
    /**
     * Chiều rộng lòng sớ không đủ để chứa dữ liệu khi rendering
     * 
     * @param {string} message thông báo lỗi
     * @param {number} expectedWidth chiều rộng cần có
     * @param {number} actualWidth chiều rộng thực có
     * @param {number} noOfColumns số lượng cột của lòng sớ
     */
    constructor(message, expectedWidth, actualWidth, noOfColumns) {
        super(message);
        this.name = 'WidthExcessiveError';
        Error.captureStackTrace(this, WidthExcessiveError); // hàm này chỉ có trên môi trường Node
        this._expected = expectedWidth;
        this._actual = actualWidth;
        this._noOfColumns = noOfColumns;
    }

    /**
     * Chiều rộng cần có
     */
    get expected() {
        return this._expected;
    }

    /**
     * Chiều rộng thực có
     */
    get actual() {
        return this._actual;
    }

    /**
     * Số lượng cột của lòng sớ
     */
    get noOfColumns() {
        return this._noOfColumns;
    }
}


/**
 * Chiều cao của lòng sớ không đủ để chứa dữ liệu khi rendering
 */
export class HeightExcessiveError extends Error {
    /**
     * Chiều cao của lòng sớ không đủ để chứa dữ liệu khi rendering
     * 
     * @param {string} message thông báo lỗi
     * @param {number} expectedHeight chiều cao cần có
     * @param {number} actualHeight chiều cao thực có
     * @param {number} startCellId id của cell bắt đầu
     * @param {number} endCellId id của cell kết thúc
     */
    constructor(message, expectedHeight, actualHeight, startCellId, endCellId) {
        super(message);
        this.name = 'HeightExcessiveError'; // this.constructor.name; -> lỗi khi minify
        Error.captureStackTrace(this, HeightExcessiveError); // hàm này chỉ có trên môi trường Node
        this._expected = expectedHeight;
        this._actual = actualHeight;
        this._startCellId = startCellId;
        this._endCellId = endCellId;
    }

    /**
     * Chiều cao cần có
     */
    get expected() {
        return this._expected;
    }

    /**
     * Chiều cao thực có
     */
    get actual() {
        return this._actual;
    }

    /**
     * Id của cell bắt đầu, cell${startCellId} sẽ thành id của HTMLelement
     */
    get startCellId() {
        return this._startCellId;
    }

    /**
     * Id của cell kết thúc, cell${endCellId} sẽ thành id của HTMLelement
     */
    get endCellId() {
        return this._endCellId;
    }
}


/**
 * Quá nhiều cell bị dồn vào một cột
 */
export class TooManyCellSameColumnError extends Error {
    constructor() {
        super('Có quá nhiều cell được đánh dấu SAME_COLUMN phải dồn vào một cột! Nếu gặp lỗi này nghĩa là phần tự động căn chỉnh font-size đang có vấn đề về logic');
        this.name = 'TooManyCellSameColumnError'; // this.constructor.name; -> lỗi khi minify
        Error.captureStackTrace(this, TooManyCellSameColumnError);
    }
}


/**
 * Cấu hình CPC thấp hơn số chữ trong một cột, thường gặp lỗi CPC = 0
 */
export class CPCError extends Error {
    constructor(wordsOfColumn, configCPC) {
        super(`Cấu hình hiện tại CPC = ${configCPC}, bạn cần tăng CPC thêm (thông thường x2 hoặc x3)`);
        this.name = 'CPCError'; // this.constructor.name; -> bug khi minify
        Error.captureStackTrace(this, CPCError);
        this._totalWordsOfCol = wordsOfColumn;
    }

    get wordsOfColumn() {
        return this._totalWordsOfCol;
    }
}


/**
 * Lỗi khi cell yêu một một font không được hỗ trợ hoặc/và font mặc định không được thiết lập
 */
export class VLSFontError extends Error {
    constructor(fontName) {
        super(`Hiện tại không hỗ trợ font "${fontName}", đồng thời bạn chưa thiết lập font mặc định`);
        this.name = 'VLSFontError'; // this.constructor.name;  -> bug khi minify
        Error.captureStackTrace(this, VLSFontError);
    }
}


/**
 * Lỗi không tạo được cell placeholder do cell bị sai cellType hoặc sai instance
 */
export class WrongCellPlaceholderError extends Error {
    constructor(cellType) {
        super(`Cell phải là instance của VlsTplCell và không được là static cell, thực tế cellType hiện tại là ${cellType}`);
        this.name = 'WrongCellPlaceholderError'; // this.constructor.name; -> bug khi minify
        Error.captureStackTrace(this, WrongCellPlaceholderError);
    }
}


export class VLSEngineInitializingError extends Error {
    constructor() {
        super('VlsTplEngine đang trong quá trình khởi tạo!');
        this.name = 'VLSEngineInitializingError'; // this.constructor.name; -> bug khi minify
        Error.captureStackTrace(this, VLSEngineInitializingError);
    }
}


export class VLSEngineBadConstructionError extends Error {
    constructor() {
        super('Constructor không được phép gọi trực tiếp, hãy dùng "const vlstplEngine = VlsTplEngine.instance;"');
        this.name = 'VLSEngineBadConstructionError'; // this.constructor.name; -> bug khi minify
        Error.captureStackTrace(this, VLSEngineBadConstructionError);
    }
}

export class VLSFontSizeNegative extends Error {
    constructor(badFontsize, diffFontsize) {
        super('Fontsize không thể là một số âm');
        this.name = 'VLSFontSizeNegative'; // this.constructor.name; -> bug khi minify
        Error.captureStackTrace(this, VLSFontSizeNegative);
        this._badFontsize = badFontsize;
        this._diffFontsize = diffFontsize;
    }

    /**
     * Kích thước font mới
     */
    get badFontsize() {
        return this._badFontsize;
    }

    /**
     * Sai lệch giữa font hiện tại và font bị âm (luôn là số dương)
     * diff = |newFontsize - curFontsize|
     */
    get diffFontsize() {
        return this._diffFontsize;
    }
}

export class VLSTemplatePaperDoesNotExist extends Error {
    constructor(paper) {
        super(`Mẫu lòng sớ ứng với loại giấy "${paper}" không tồn tại`);
        this.name = 'VLSTemplatePaperDoesNotExist'; // this.constructor.name; -> bug khi minify
        Error.captureStackTrace(this, VLSTemplatePaperDoesNotExist);
    }
}
