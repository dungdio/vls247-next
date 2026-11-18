/**
 * Dịch địa chỉ Quốc ngữ sang Nôm
 */
import map from 'lodash/map';
import sortBy from 'lodash/sortBy';
import isNil from 'lodash/isNil';
import isNull from 'lodash/isNull';
import isArray from 'lodash/isArray';
import each from 'lodash/each';
import join from 'lodash/join';
import isString from 'lodash/isString';
import interpret from './address_grammar';
import { translateTextEnhance } from './translate_text';
import Logger from '../utils/Logger';

/**
 * Mức độ ưu tiên của các đơn vị hành chính, giá trị càng nhở thì độ ưu tiên càng cao, độ
 * ưu tiên cao nhất là 1, những đơn vị hành chính không có tên trong bảng này thì có độ ưu
 * tiên thấp nhất.
 */
const AREA_UNIT_PRIORITIES = {
    tỉnh: 1,
    'thành phố': 2,
    quận: 3,
    huyện: 4,
    'huyện đảo': 5,
    phường: 6,
    xã: 7,
    'thị xã': 8
};


/**
 * Sắp xếp lại danh sách các đơn vị hành chính theo mức độ ưu tiên định nghĩa ở `AREA_UNIT_PRIORITIES`
 * 
 * @param {*} areaUnits danh sách các đơn vị hành chính cần sắp xếp
 */
const rankingAreaUnit = (areaUnits) => sortBy(areaUnits, [(dvhc) => (AREA_UNIT_PRIORITIES[dvhc] || 100)]);


/**
 * Hàm quét cấu trúc dữ liệu và tự động cập nhật đơn vị hành chính vào cấu trúc dữ liệu địa chỉ nếu
 * cấu trúc dữ liệu địa chỉ thiếu thông tin về đơn vị hành chính.
 * Lưu ý việc cập nhật thông tin đơn vị hành chính cho địa chỉ dựa thuần túy vào từ điển nên điều này
 * có thể đúng hoặc sai, kết quả hàm này vẫn cần phải show lại cho enduser để họ review.
 * 
 * Nếu hàm cập nhật thông tin về đơn vị hành chính thì mỗi item của địa chỉ sẽ có thêm một thuộc tính
 * `dvhcFound` (nếu dự đoán được đơn vị hành chính thì `dvhcFound=true`, ngược lại `dvhcFound=false`)
 * trong trường hợp hàm không cập nhật thì item địa chỉ vẫn giữ nguyên nghĩa là sẽ không có thuộc tính
 * `dvhcFound` nào được thêm vào item địa chỉ đó.
 * 
 * Cấu trúc dữ liệu từ điển `address` là kết quả của hàm `interpret`, tham khảo hàm này để nắm rõ
 * cấu trúc dữ liệu từ điển truyền vào
 * 
 * @param {*} address tham khảo hàm `interpret`
 * @param {*} dicLocation từ điển _$reversed$_ thuộc từ điển địa chỉ
 */
const predictDvhcIfNecessary = (address, dicLocation) => {
    const totalItems = address.length;
    const itemToPredict = totalItems > 3 ? 3 : totalItems;
    let previousPriority = 0;
    for (let i = 0; i < itemToPredict; i++) {
        const item = address[totalItems - 1 - i];
        const { areaUnit } = item;
        if (!areaUnit) {
            // dự đoán đơn vị hành chính
            const { location } = item;
            const loctionName = join(location, ' ');
            const availableAreaUnits = dicLocation[loctionName]; // không bao giờ có thể xẩy ra mảng []
            if (availableAreaUnits) {
                // danh sách các đơn vị hành chính đã có nhưng nên được sắp xếp lại cho hợp lý để chọn
                const candidateAreaUnits = rankingAreaUnit(availableAreaUnits);

                let bestAreaUnit = null;
                each(candidateAreaUnits, au => { // eslint-disable-line
                    const auPrio = AREA_UNIT_PRIORITIES[au] || previousPriority + 1;
                    bestAreaUnit = au;
                    if (auPrio > previousPriority) {
                        previousPriority = auPrio;
                        return false;
                    }
                });

                item.areaUnit = AREA_UNIT_PRIORITIES[bestAreaUnit] ? bestAreaUnit : null;
                item.dvhcFound = !!AREA_UNIT_PRIORITIES[bestAreaUnit];
            } else {
                item.dvhcFound = false; // không thể dự đoán đơn vị hành chính
            }
        }
    }
};


/**
 * Dịch địa chỉ từ chữ Quốc ngữ sang chữ Nôm, hàm trả về cấu trúc địa chỉ như sau
 * ```
 * [
 *   {
 *     areaUnit: [ 
 *       { 
 *         qn: 'ngách', 
 *         nom: '𬤴', 
 *         found: true, 
 *         dic: 'secondary' 
 *       },
 *       ...
 *     ],
 *     location: [ 
 *       { 
 *         qn: '13', 
 *         nom: '13', 
 *         found: false 
 *       },
 *       ...
 *     ],
 *   },
 *   {
 *     areaUnit: [ 
 *       { 
 *         qn: 'xóm', 
 *         nom: '𥯎', 
 *         found: true, 
 *         dic: 'secondary' 
 *       }, 
 *       ... 
 *     ],
 *     location: [ 
 *       { 
 *         qn: '3', 
 *         nom: '3', 
 *         found: false 
 *       }, 
 *       ... 
 *     ]
 *   },
 *   {
 *     dvhcFound: true, // giá trị của thuộc tính "areaUnit" trong item này được tự động phát hiện
 *     areaUnit: [ 
 *       { 
 *         qn: 'phường', 
 *         nom: '坊', 
 *         found: true, 
 *         dic: 'master' 
 *       }, 
 *       ... 
 *     ],
 *     location: [ 
 *       { 
 *         qn: 'trâu quỳ', 
 *         nom: '𤠋跪', 
 *         found: true, 
 *         dic: 'master' 
 *       }, 
 *       ... 
 *     ]
 *   },
 *   {
 *     dvhcFound: true,
 *     areaUnit: [ 
 *       { qn: 'xã', nom: '社', found: true, dic: 'master' }, 
 *       ... 
 *     ],
 *     location: [ 
 *       { qn: 'gia lâm', nom: '嘉林', found: true, dic: 'master' }, 
 *       ... 
 *     ]
 *   },
 *   {
 *     dvhcFound: true,
 *     areaUnit: [ 
 *       { qn: 'thành phố', nom: '城鋪', found: true, dic: 'master' }, 
 *       ... 
 *     ],
 *     location: [ 
 *       { qn: 'hà nội', nom: '河内', found: true, dic: 'master' }, 
 *       ... 
 *     ]
 *   }
 * ]
 * ```
 * 
 * Lưu ý là phụ thuộc vào cụm từ đơn vị hành chính (`areaUnit`) gắn với tên địa danh mà hàm sẽ dò cụm từ tên địa 
 * danh (`location`) trong từ điển địa chỉ tương ứng với đơn vị hành chính, ví dụ nếu nhập là "_xã trâu quỳ_" 
 * thì hàm sẽ bắt được từ _"xã"_ là đơn vị hành chính và từ đó dò cụm từ Nôm "_trâu quỳ_" trong từ điển 
 * `diachi["xã"]`, nếu không có hàm sẽ dò "_trâu quỳ_" trong từ điển Quốc ngữ - Nôm 1 âm tiết.
 * 
 * _Do vậy nếu không nhập đơn vị hành chính để hàm tự động đoán đơn vị hành chính thông qua tên địa danh thì xác
 * suất dịch được chính xác tên địa danh cao hơn là để người dùng nhập cả đơn vị hành chính và tên địa danh._
 * 
 * Nếu không dịch được địa chỉ hàm trả về mảng rỗng __[ ]__
 * 
 * @param {*} address _string_ | _[ [dvhc, location], ... ]_ mỗi phần tử là 1 tuple (dvhc, location)
 * @param {*} dicDiaChi từ điển địa chỉ Quốc ngữ - Nôm, từ điển được tổ chức theo cấu trúc
 *                      __{ đơn_vị_hành_chính1: Dictionary, đơn_vị_hành_chính2: Dictionary,..., $reversed$: {...} }__, 
 *                      trong đó Dictionary là cấu trúc từ điển tên địa danh tương ứng với đơn vị hành chính, 
 *                      cấu trúc Dictionary tham khảo file dict.js, ngoài ra còn có từ điển phụ `$reversed$` dùng
 *                      để tra cứu tên địa danh được liên kết với những đơn vị hành chính nào.
 * @param {*} dicDvhc từ điển đơn vị hành chính
 * @param {*} dicQnNom từ điển Quốc ngữ - Nôm 1 âm tiết - sử dụng khi 2 từ điển trên không có entry nào được tìm thấy
 */
export default function translateAddress(address, dicDiaChi, dicDvhc, dicQnNom) {
    let addressItems = [];
    if (isString(address)) {
        addressItems = interpret(address);
        predictDvhcIfNecessary(addressItems, dicDiaChi.$reversed$);
        // Logger.debug('chuyển địa chỉ "', address, '" sang cấu trúc', addressItems);
    } else if (isArray(address)) {
        // giữ tương thích với bản client hiện tại
        addressItems = map(address, (item, idx) => {
            const [dvhc, location] = item;
            if (isNil(location) || location === '') {
                throw new Error(`Không có dữ liệu địa chỉ ở item thứ ${idx + 1}, location="${location}"`);
            }
            const loc = {
                // type: 'ADDRESS_ITEM',
                // separator: ',',
                areaUnit: dvhc || null,
                // location: (isString(location) ? split(location, ' ') : location)
                location
            };
            if (isNull(loc.areaUnit)) loc.dvhcFound = false;
            return loc;
        });
    }
    // console.log('địa chỉ được parse trước khi dịch', util.inspect(addressItems, false, null));
    // dịch sang chữ Nôm
    each(addressItems, (item, idx) => {
        const { areaUnit, location } = item;
        if (areaUnit) {
            const areaUnitTranslation = translateTextEnhance(areaUnit, dicDvhc, dicQnNom);
            // console.log('đơn vị hành chính được dịch', areaUnitTranslation);
            addressItems[idx].areaUnit = areaUnitTranslation;
        }
        if (location) {
            // const locationName = join(location, ' ');
            const locationName = location;
            // địa chỉ cho phép user nhập không có đơn vị hành chính, do vậy trường hợp không có đơn vị hành
            // chính thì từ điển địa chỉ tương ứng sẽ là 'uncategorized', chi tiết xem thêm hàm aggregate ở
            // model DiaChi (model/DiaChi.js)
            const locationDict = dicDiaChi[(areaUnit || 'uncategorized').toLowerCase()] || dicQnNom;
            const locationTranslation = translateTextEnhance(locationName, locationDict, dicQnNom);
            addressItems[idx].location = locationTranslation;
        }
    });
    // Logger.debug('địa chỉ được translated', util.inspect(addressItems, false, null));
    return addressItems;
}
