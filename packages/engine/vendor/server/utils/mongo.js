/**
 * Hỗ trợ kết nối với mongo
 */
import Logger from './Logger';

const mongoose = require('mongoose');

mongoose.Promise = global.Promise;

// TODO: log các query Mongoose trước khi sent to Mongo
// mongoose.set('debug', true);

/**
 * Kết nối đến MongoDB, sau khi gọi hàm này đầu tiên trước khi thực hiện các transaction với MongoDB
 * 
 * Nếu db chưa tồn tại thì db sẽ tự động được tạo.
 * 
 * @param {string} mongoConnStr connection string đến MongoDB
 */
const autoHandlingMongo = (mongoConnStr = undefined) => {
    // các tham số cấu hình kết nối Mongo tham khảo ở http://mongoosejs.com/docs/connections.html#options
    // và http://mongodb.github.io/node-mongodb-native/2.2/api/MongoClient.html#connect
    let connStr = mongoConnStr || process.env.MONGODB_URI;
    if (!connStr) {
        if (process.env.NODE_ENV !== 'production') {
            Logger.debug('không thấy cấu hình MONGODB_URI từ env, load mặc định mongo connection string từ .env.dev');
            require('dotenv').load({ path: '.env.dev' });; // eslint-disable-line
            connStr = process.env.MONGODB_URI;
        } else {
            throw new Error(`process.env.MONGODB_URI=${process.env.MONGODB_URI}`);
        }
    }
    const promiseConn = mongoose.connect(connStr, {
        useNewUrlParser: true,
        bufferCommands: true,
        // bufferMaxEntries: 0, // bắn exception ngay khi không kết nối được với Mongo, yêu cầu bufferCommands = false
        autoIndex: true, // (process.env.NODE_ENV !== 'production'), // TODO: bật tắt chức năng tự động đánh index của Mongo
        user: process.env.MONGODB_USER,
        pass: process.env.MONGODB_PWD,
        autoReconnect: true,
        reconnectTries: 12,
        reconnectInterval: 5000,
        poolSize: 3,
        loggerLevel: process.env.MONGODB_LOGLEVEL || 'error',
        keepAlive: 30000,
        connectTimeoutMS: 150000,
        socketTimeoutMS: 3600000,
        family: 4, // dùng IPv4
    });
    mongoose.connection.on('error', (err) => {
        Logger.error('Dịch vụ database gặp lỗi', err);
        Logger.debug(process.env.MONGODB_USER, process.env.MONGODB_PWD);
        process.exit();
    });
    mongoose.connection.on('reconnectFailed', (err) => {
        // không áp dụng khi kết nối với tập các replica của Mongo, chỉ áp dụng với chế độ standalone
        Logger.error('Đã thử retries kết nối nhiều lần với MongoDB nhưng vẫn lỗi do', err);
        process.exit();
    });
    return promiseConn;
};


/**
 * Xóa collection trong Mongo, hàm trả về Promise
 * 
 * @param {string} collectionName 
 */
const deleteTable = (collectionName) => mongoose.connection.dropCollection(collectionName);

/**
 * Xóa database trong Mongo, hàm trả về Promise
 */
const dropDatabase = () => mongoose.connection.dropDatabase();

/**
 * Đóng kết nối với MongoDB
 */
const closeConnection = () => mongoose.connection.close();


/**
 * Liệt kê các model được Mongoose sử dụng
 */
const getAllModelNames = () => mongoose.connection.modelNames();


/**
 * Trạng thái hiện tại của kết nối giữa client và MongoDB
 */
const getConnectionState = () => {
    switch (mongoose.connection.readyState) {
        case 0:
            return 'disconnected';
        case 1:
            return 'connnected';
        case 2:
            return 'connecting';
        case 3:
            return 'disconnecting';
        default:
            return 'undetermined';
    }
};


export default {
    autoHandlingMongo,
    deleteTable,
    dropDatabase,
    closeConnection,
    getAllModelNames,
    getConnectionState
};
