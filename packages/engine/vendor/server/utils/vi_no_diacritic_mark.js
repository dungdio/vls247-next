/**
 * Chuyển đổi tiếng Việt từ có dấu sang không dấu, tham số đầu vào `text` có thể là
 * nội dung cần chuyển đổi / null / undefined / empty string.
 * 
 * @param {string} text nội dung cần chuyển đổi
 */
const toDiacriticalMark = text => {
    let resultText = text;
    if (text) {
        resultText = resultText.replace(/(á|à|ả|ã|ạ|ă|ắ|ằ|ẳ|ẵ|ặ|â|ấ|ầ|ẩ|ẫ|ậ)/g, 'a');
        resultText = resultText.replace(/(A|Á|À|Ả|Ã|Ạ|Ă|Ắ|Ằ|Ẳ|Ẵ|Ặ|Â|Ấ|Ầ|Ẩ|Ẫ|Ậ)/g, 'A');
        resultText = resultText.replace(/đ/g, 'd');
        resultText = resultText.replace(/Đ/g, 'D');
        resultText = resultText.replace(/(é|è|ẻ|ẽ|ẹ|ê|ế|ề|ể|ễ|ệ)/g, 'e');
        resultText = resultText.replace(/(É|È|Ẻ|Ẽ|Ẹ|Ê|Ế|Ề|Ể|Ễ|Ệ)/g, 'E');
        resultText = resultText.replace(/(í|ì|ỉ|ĩ|ị)/g, 'i');
        resultText = resultText.replace(/(Í|Ì|Ỉ|Ĩ|Ị)/g, 'I');
        resultText = resultText.replace(/(ó|ò|ỏ|õ|ọ|ô|ố|ồ|ổ|ỗ|ộ|ơ|ớ|ờ|ở|ỡ|ợ)/g, 'o');
        resultText = resultText.replace(/(Ó|Ò|Ỏ|Õ|Ọ|Ô|Ố|Ồ|Ổ|Ỗ|Ộ|Ơ|Ớ|Ờ|Ở|Ỡ|Ợ)/g, 'O');
        resultText = resultText.replace(/(ú|ù|ủ|ũ|ụ|ư|ứ|ừ|ử|ữ|ự)/g, 'u');
        resultText = resultText.replace(/(Ú|Ù|Ủ|Ũ|Ụ|Ư|Ứ|Ừ|Ử|Ữ|Ự)/g, 'U');
        resultText = resultText.replace(/(ý|ỳ|ỷ|ỹ|ỵ)/g, 'y');
        resultText = resultText.replace(/(Ý|Ỳ|Ỷ|Ỹ|Ỵ)/g, 'Y');
    }
    return resultText;
};

export default toDiacriticalMark;
