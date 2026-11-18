import uniqBy from 'lodash/uniqBy';
import keyBy from 'lodash/keyBy';
import isEmpty from 'lodash/isEmpty';
import min from 'lodash/min';
import Logger from '../utils/Logger';
import { getTopRecentAddress } from '../models/DiaChiCung';
import Translator from '../translator/general';

const Levenshtein = require('fast-levenshtein');

const singleton = Symbol('addSugSingleton');
const singletonEnforcer = Symbol('addSugSingletonEnforcer');


class AddressSuggestion {
    constructor(enforcer) {
        // Logger.debug('Khởi tạo translator instance!');
        if (enforcer !== singletonEnforcer) {
            throw new Error('Constructor không được phép gọi trực tiếp, hãy dùng "const translator = AddressSuggestion.instance;"');
        }
        this.addressRecent = {};
    }

    static get instance() {
        if (!this[singleton]) {
            this[singleton] = new AddressSuggestion(singletonEnforcer);
        }

        return this[singleton];
    }

    async initTopRecentAddress() {
        const addresses = await getTopRecentAddress(process.env.TOP_ADD_RECENT).lean().exec();
        // Logger.log('address', addresses);
        let addressRecent = (addresses || []).map(address => {
            const { diachi } = address;
            const text = diachi.map(({ dvhc, diaChi }) => `${diaChi || ''}`.trim()).join(' ');
            return {
                text: text.toLowerCase(), diachi
            };
        });
        // Logger.error('addressRecent 1 ', addressRecent);
        addressRecent = uniqBy(addressRecent, item => item.text);
        // Logger.error('addressRecent 2', addressRecent);
        this.addressRecent = keyBy(addressRecent, item => item.text);
        // Logger.error('this.addresssRecent', this.addressRecent);
    }

    /**
     * 
     * @param {array} address [{dvhc, diaChi}, ...]
     */
    addNewAddress(address) {
        let duration = new Date();
        const { diaChi = [] } = address || {};
        if (diaChi.length > 0) {
            const dc = diaChi.map(({ dvhc, diaChi }) => ({ dvhc, diaChi }));
            const text = dc.map(({ dvhc, diaChi }) => `${diaChi || ''}`.trim()).join(' ').toLowerCase();
            // Logger.error('dc', dc);
            const keys = Object.keys(this.addressRecent);
            for (let i = 0; i < keys.length; i++) {
                const key = keys[i];
                if (text.startsWith(key)) {
                    // this.addressRecent[text] = dc;
                    delete this.addressRecent[key];
                    // Logger.error('address suggestion add =>', text);
                    // Logger.error('address suggestion del =>', key);
                    break;
                }
            }
            this.addressRecent[text] = {
                text, diachi: dc
            };
        }
        duration = new Date() - duration;
        // Logger.error(`keys=${Object.keys(this.addressRecent).length}, took=${duration}ms`);
    }

    validateInitialized() {
        if (isEmpty(this.addressRecent)) {
            throw new Error('Chưa khởi tạo top N địa chỉ gần nhất! Hãy gọi hàm initTopRecentAddress()!');
        }
    }

    suggest(diaChis) {
        this.validateInitialized();
        let editDistanceThreshold = 10;
        try {
            editDistanceThreshold = Number.parseInt(process.env.EDIT_DISTANCE_THRESHOLD, 10);
        } catch (error) { }
        if (diaChis && diaChis.length) {
            const addressText = diaChis.map(({ dvhc, diaChi }) => `${diaChi || ''}`.trim()).join(' ').toLowerCase();
            const keys = Object.keys(this.addressRecent).filter(k => k.length > addressText.length);
            const distances = keys.map(text => Levenshtein.get(text, addressText));
            const distancesNearest = [];

            for (let i = 0; i < keys.length; i++) {
                const distancesClosest = min(distances);
                const candidateIndex = distances.findIndex((value) => value === distancesClosest);
                distances.splice(candidateIndex, 1);
                if (distancesClosest > 0 && distancesClosest < editDistanceThreshold) {
                    distancesNearest.push({
                        distancesClosest,
                        candidateIndex,
                        len: (keys[candidateIndex] || '').length
                    });
                }
                if (distancesNearest.length > 2) break;
                // Logger.error('distanceClosest', distancesClosest, candidateIndex);
            }

            distancesNearest.sort((self, other) => {
                const lenDiff = other.len - self.len;
                if (!lenDiff) {
                    return self.distancesClosest - other.distancesClosest;
                }
                return lenDiff;
            });

            // Logger.error('Các kết quả suggestion sắp xếp theo độ ưu tiên giảm dần');
            // distancesNearest.forEach(({ candidateIndex, distancesClosest }, idx) => {
            //     Logger.error(`${idx + 1}.${distancesClosest}. ${keys[candidateIndex]}`);
            // });

            for (let k = 0; k < distancesNearest.length; k++) {
                const { candidateIndex } = distancesNearest[k];
                // const candidates = [];
                // for (let j = 0; j < distances.length; j++) {
                //     if (distances[j] == distancesClosest) candidates.push(j); // eslint-disable-line
                // }
                // const candidateIdx = candidates.length > 1 ? random(candidates.length) : candidates[0];
                // const candidate = keys[candidateIdx];
                const addressTextCoresponding = keys[candidateIndex];
                // Logger.error('candidate', candidate);
                // Logger.error('addressTextCoresponding', addressTextCoresponding);
                const suggestionResult = this.addressRecent[addressTextCoresponding];

                if (suggestionResult) {
                    const lastDiaChiItem = diaChis[diaChis.length - 1];

                    const candidateItems = [];
                    const sampleDvhc = (lastDiaChiItem.dvhc || '').toLowerCase();
                    const sampleDiaChi = (lastDiaChiItem.diaChi || '').toLowerCase();
                    for (let i = suggestionResult.diachi.length - 1; i >= 0; i--) {
                        const { dvhc, diaChi } = suggestionResult.diachi[i];
                        if (dvhc.toLowerCase() === sampleDvhc || diaChi.toLowerCase() === sampleDiaChi) {
                            break;
                        }
                        if (diaChi) {
                            candidateItems.push({
                                dvhc, diaChi
                            });
                        }
                    }
                    candidateItems.reverse();
                    const finalAddSuggestion = [...diaChis, ...candidateItems];

                    const addressPairs = finalAddSuggestion.map((item) => {
                        const { dvhc, diaChi } = item;
                        return [dvhc, diaChi];
                    });
                    // Logger.error('finalAddSuggestion', finalAddSuggestion);
                    // Logger.error('addressPairs', addressPairs);
                    return Translator.instance.translateAddress(addressPairs);
                }
            }
        }
    }
}

export default AddressSuggestion.instance;
