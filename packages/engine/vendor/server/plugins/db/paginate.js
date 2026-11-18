import Logger from '../../utils/Logger';

/**
 * Plugin dùng để paginate
 * được customize từ https://github.com/edwardhotchkiss/mongoose-paginate
 * 
 * @package mongoose-paginate
 * @param {Object} [query={}]
 * @param {Object} [options={}]
 * @param {Object|String} [options.select]
 * @param {Object|String} [options.sort]
 * @param {Array|Object|String} [options.populate]
 * @param {Boolean} [options.lean=false]
 * @param {Boolean} [options.leanWithId=true]
 * @param {Number} [options.offset=0] - Use offset or page to set skip position
 * @param {Number} [options.page=1]
 * @param {Number} [options.limit=10]
 * @param {Object} [options.hint]
 * @param {Function} [callback]
 * @returns {Promise}
 */
async function paginate(query, options, callback) {
    query = query || {};
    options = Object.assign({}, paginate.options, options);
    const { 
        select, sort, populate, hint
    } = options;
    const lean = options.lean || false;
    const leanWithId = options.leanWithId ? options.leanWithId : true;
    const limit = options.limit ? options.limit : 10;
    let { page, offset } = options;
    let skip;
    let promises;
    if (offset) {
        skip = offset;
    } else if (page) {
        skip = (page - 1) * limit;
    } else {
        page = 1;
        offset = 0;
        skip = offset;
    }
    if (limit) {
        // Logger.debug('Native collection', this.collection);
        let docsQuery = this.find(query);
        if (hint) docsQuery = docsQuery.hint(hint);
        docsQuery = docsQuery.select(select)
            .sort(sort)
            .skip(skip)
            .limit(limit)
            .lean(lean);
        if (populate) {
            [].concat(populate).forEach((item) => {
                docsQuery.populate(item);
            });
        }
        promises = {
            docs: docsQuery.exec(),
            count: this.countDocuments(query).exec(), // dùng hàm estimatedDocumentCount() không trả về kết quả chính xác với điều kiện query
        };
        if (lean && leanWithId) {
            promises.docs = promises.docs.then((docs) => {
                docs.forEach((doc) => {
                    doc.id = String(doc._id);
                });
                return docs;
            });
        }
    }
    const data = await Promise.all([promises.docs, promises.count]);
    const result = {
        docs: data[0],
        total: data[1],
        limit
    };
    if (offset !== undefined) {
        result.offset = offset;
    }
    if (page !== undefined) {
        result.page = page;
        result.pages = Math.ceil(data.count / limit) || 1;
    }
    if (typeof callback === 'function') {
        return callback(null, result);
    }
    return result;
}

/**
 * @param {Schema} schema
 */

module.exports = function (schema) {
    schema.statics.paginate = paginate;
};

module.exports.paginate = paginate;
