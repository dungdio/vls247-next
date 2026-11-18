import Elastic from '../es/indexing';
import { printingStatus as getPrintingStatus } from '../services/swagger/PrintingService';
import Logger from '../utils/Logger';
import ImportData from '../utils/import_old_versions';

const path = require('path');

const WebSocketServer = require('ws').Server;

function noop() { }

function heartbeat() {
    this.isAlive = true;
}

function parseData(data) {
    try {
        return JSON.parse(data);
    } catch (error) {
        Logger.debug('Dữ liệu không đúng format', error);
        return {};
    }
}

class Socket {
    constructor(server) {
        this.wss = new WebSocketServer({ server });
        this.terminateBrokenConnection();
    }

    terminateBrokenConnection() {
        const interval = setInterval(() => {
            this.wss.clients.forEach(ws => {
                if (!ws.isAlive) return ws.terminate();
                ws.isAlive = false;
                ws.ping(noop);
            });
        }, 30000);
    }

    subscribe() { // eslint-disable-line class-methods-use-this
        this.wss.on('connection', function (ws, req) {
            Logger.debug(`Kết nối với client ${req.connection.remoteAddress}:${req.connection.remotePort}`);
            ws.isAlive = true;
            ws.on('pong', heartbeat);
            ws.on('message', async function incoming(data) {
                const { eventName, bodyData } = parseData(data);
                Logger.log('eventName', eventName);
                Logger.log(bodyData);
                if (eventName === 'reindex' || eventName === 'status') {
                    Logger.debug('Bắt đầu đánh index lại trên các model', bodyData);
                    if (eventName !== 'status') Elastic.instance.indexAllModels(bodyData);
                    const responseReIndexStatus = setInterval(() => {
                        const reIndexStatus = Elastic.instance.getIndexingStatus();
                        Logger.debug('>>> reIndexStatus <<<', reIndexStatus);
                        const responseData = {
                            eventName: 'reindex-progress',
                            bodyData: { success: true, data: reIndexStatus }
                        };
                        ws.send(JSON.stringify(responseData), error => {
                            if (error) {
                                Logger.debug('Lỗi khi gửi trạng thái indexing qua WS:', error);
                            }
                        });
                        if (reIndexStatus.finished) {
                            clearInterval(responseReIndexStatus);
                        }
                    }, 500);
                }

                if (eventName === 'printing-status') {
                    Logger.debug('Bắt in các lòng sớ trên máy in', bodyData);
                    const responsePrintingStatus = setInterval(() => {
                        const printingStatus = getPrintingStatus(bodyData);
                        Logger.debug('>>> printingStatus <<<', printingStatus);
                        const responseData = {
                            eventName: 'printing-progress',
                            bodyData: { success: true, data: printingStatus }
                        };
                        ws.send(JSON.stringify(responseData), error => {
                            if (error) {
                                Logger.debug('Lỗi khi gửi trạng thái in qua WS:', error);
                            }
                        });
                        if (printingStatus.finished) {
                            clearInterval(responsePrintingStatus);
                        }
                    }, 300);
                }

                if (eventName === 'import-data' || eventName === 'import-data-status') {
                    Logger.debug('Bắt đầu import data');
                    if (eventName !== 'import-data-status') ImportData._importData(bodyData);
                    const responseImportDataStatus = setInterval(() => {
                        const responseData = {
                            eventName: 'import-data-progress',
                            bodyData: ImportData._getStatus()
                        };
                        ws.send(JSON.stringify(responseData), error => {
                            if (error) {
                                Logger.debug('Lỗi khi gửi trạng thái indexing qua WS:', error);
                            }
                        });
                        if (responseData.bodyData.success) {
                            clearInterval(responseImportDataStatus);
                        }
                    }, 500);
                }

                if (eventName === 'dumpDb') {
                    Logger.debug('Bắt đầu sao lưu dữ liệu');
                    if (process.versions['electron']) {
                        const MongoServices = require('../../mongo_services');
                        const mongoService = new MongoServices(path.join(process.env.LICENSE_FOLDER, 'bin'));
                        const backupFile = path.join(process.env.LICENSE_FOLDER, 'backup', 'vlsdb.gz');
                        Logger.debug("backup file", backupFile);
                        const status = await mongoService.dumpDB(backupFile, process.env.VLS_DBNAME || 'vls', process.env.MONGODB_PORT || 7101);
                        ws.send(JSON.stringify({
                            eventName: 'dumpDb-status',
                            bodyData: { success: status },
                        }), error => {
                            if (error) {
                                Logger.debug('Lỗi khi gửi trạng thái indexing qua WS:', error);
                            }
                        });
                    }
                }
            });
        });
    }
}


export default Socket;
