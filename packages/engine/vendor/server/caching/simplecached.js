import includes from 'lodash/includes';
import isString from 'lodash/isString';
import isArray from 'lodash/isArray';

/**
 * Cache đơn giản dùng cho ứng dụng Desktop
 */
const NodeCached = require('node-cache');

const simpleCached = new NodeCached({ stdTTL: 0, useClones: false });


export const saveToCache = (key, data, ttl = 43200) => simpleCached.set(key, data, ttl);

/**
 * Nếu cache miss trả về `undefined`
 * 
 * @param {string} key 
 */
export const readFromCache = (key) => simpleCached.get(key);

/**
 * Trả về số key thực sự được xóa
 * @param {array} keysExcepted 
 */
export const clearCachedExceptKeys = keysExcepted => {
    const exclusionKeys = [];
    if (isString(keysExcepted)) {
        exclusionKeys.push(keysExcepted);
    } else if (isArray(keysExcepted)) {
        exclusionKeys.push(...keysExcepted);
    }
    const keysDeletion = (simpleCached.keys() || []).filter(_key => !includes(exclusionKeys, _key));
    return simpleCached.del(keysDeletion);
}
