/**
 * VLS Elastic search client
 */
import elasticsearch from 'elasticsearch';
import Logger from '../utils/Logger';

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const getHost = esConf => {
    const { http, network } = esConf;
    if (http && http.host) return http.host;
    if (esConf['http.host']) return esConf['http.host'];
    if (network && network.host) return network.host;
    return esConf['network.host'];
};

const getPort = esConf => {
    const { http } = esConf;
    if (http && http.port) return http.port;
    return esConf['http.port'];
};

/**
 * Elastic phải được khởi tạo trước khi plugin được plug vào mongoose do
 * vậy cấu hình của Elastic không thể được load qua dotenv và phải load từ
 * file elasticsearch.yaml (đường dẫn lấy theo biến môi trường ES_HOME)
 */
const loadESConfig = () => {
    const esHome = process.env.ES_PATH_CONF;
    let esHost = '127.0.0.1';
    let esPort = 9200;
    if (!esHome) {
        Logger.warn('Biến môi trường ES_HOME chưa được thiết lập, Elastic search sẽ được kết nối theo cấu hình mặc định!');
    } else {
        let esConfigFile = path.join(esHome, 'elasticsearch.yml');
        if (!fs.existsSync(esConfigFile)) esConfigFile = `${esConfigFile.slice(0, -4)}.yaml`;
        if (!fs.existsSync(esConfigFile)) {
            Logger.warn('Không tìm thấy file cấu hình của Elastic search, cấu hình mặc định sẽ được sử dụng!');
        } else {
            Logger.info('Cấu hình Elastic đọc từ file', esConfigFile);
            try {
                const esConf = yaml.safeLoad(fs.readFileSync(esConfigFile, 'utf-8'));
                // Logger.debug('=== esConf ===', esConf);
                esHost = getHost(esConf);
                esPort = getPort(esConf);
                if (esHost === undefined) {
                    Logger.info('Không tìm thấy cấu hình http.host hoặc network.host trong file cấu hình, sử dụng host mặc định 127.0.0.1');
                    esHost = '127.0.0.1';
                } else if (esHost === '_local_' || esHost === '_global_' || esHost === '_site_' || esHost === '_[networkInterface]_') {
                    Logger.warn(`Không thể đổi giá trị đặc biệt (${esHost}) của ES sang địa chỉ IP tương ứng, esHost sẽ gán mặc định thành 127.0.0.1`);
                    esHost = '127.0.0.1';
                }
                esHost = esHost.trim();
                esPort = Number.parseInt(esPort, 10);
                if (Number.isNaN(esPort)) esPort = 9200;
            } catch (error) {
                Logger.error('Lỗi khi load và parse file cấu hình elastic search:', error);
            }
        }
    }
    // Logger.debug('final esHost', esHost);
    // Logger.debug('final esPort', esPort);
    return { esHost, esPort };
};

const { esHost, esPort } = loadESConfig();

const esClient = new elasticsearch.Client({
    apiVersion: '6.3',
    host: `http://${esHost}:${esPort}`,
    maxRetries: 5,
    // requestTimeout: 10000,
    // deadTimeout: 30000,
    // pingTimeout: 3000,
    // maxSockets: 3,
    keepAlive: false,
    connectionClass: 'http',
    // log: {
    //     type: 'stdio',
    //     levels: ['debug', 'info', 'error']
    // }
});

export default esClient;
