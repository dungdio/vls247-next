import tracer from 'tracer';
import { blue, white, magenta, green, yellow, cyan, redBright, gray, grey } from 'chalk';

const logColor = (str, color1, color2, color3) => {
    color3 = color3 || color1;
    color2 = color2 || color1;
    const [timestamp, message, fileLine] = str.split('>>colors<<');
    return color1(timestamp) + color2(message) + color3(fileLine);
};

const getLogger = () => {
    if (Object.prototype.hasOwnProperty.call(process.versions, 'electron')) {
        // Electron specific code
        return tracer.dailyfile({
            root: process.env.VLS_ELECTRON_LOG_DIR || 'logs',
            logPathFormat: '{{root}}/{{prefix}}_{{date}}.log',
            splitFormat: 'yyyymmdd',
            maxLogFiles: 5,
            allLogsFileName: 'vls4',
            level: 5, // 'log':0, 'trace':1, 'debug':2, 'info':3, 'warn':4, 'error':5, 'fatal':6
            inspectOpt: {
                showHidden: false,
                depth: 2,
            }
        });
    }
    return tracer.console({
        format: '{{timestamp}} [{{title}}] >>colors<< {{message}} >>colors<< ({{file}}:{{line}})',
        dateformat: 'HH:MM:ss.l',
        filters: [
            {
                log: (str) => logColor(str, blue, white, yellow),
                trace: (str) => logColor(str, magenta),
                debug: (str) => logColor(str, grey, blue, gray),
                info: (str) => logColor(str, green),
                warn: (str) => logColor(str, yellow),
                error: (str) => logColor(str, cyan, redBright, yellow),
            },
        ],
    });
};

export default getLogger();
