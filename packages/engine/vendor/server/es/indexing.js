/**
 * Tác vụ đánh index cho dữ liệu VLS
 */
// import last from 'lodash/last';

import BoSoModel from '../models/BoSo';
import ChinhTienModel from '../models/ChinhTien';
import DiaChiModel from '../models/DiaChi';
import DiaChiCungModel from '../models/DiaChiCung';
import DonViHanhChinhModel from '../models/DonViHanhChinh';
import GiaTienModel from '../models/GiaTien';
import HoTenModel from '../models/HoTen';
import DonViMa from '../models/DonViMa';
import KhachHangModel from '../models/KhachHang';
import KinhTriTungModel from '../models/KinhTriTung';
import LongSoModel from '../models/LongSo';
import NgachSoModel from '../models/NgachSo';
import NguoiDungCungModel from '../models/NguoiDungCung';
import NhomKhachHangModel from '../models/NhomKhachHang';
import NoiCungModel from '../models/NoiCung';
import NomDictModel from '../models/NomDict';
import TenMaModel from '../models/TenMa';
import TinChuModel from '../models/TinChu';
import TuanCungModel from '../models/TuanCung';
import XungHoModel from '../models/XungHo';
import Logger from '../utils/Logger';

import { deleteIndexes } from './services';

const singleton = Symbol('singletonIndexing');
const singletonEnforcer = Symbol('singletonIndexingEnforcer');

const modelsOption = [
    { name: 'Bộ sớ', value: 'BoSo', index: 'vlsboso' },
    { name: 'Chính tiến', value: 'ChinhTien', index: 'vlschinhtien' },
    { name: 'Từ điển địa chỉ', value: 'DiaChi', index: 'vlsdiachi' },
    { name: 'Địa chỉ cúng ', value: 'DiaChiCung', index: 'vlsdiachicung' },
    { name: 'Đơn vị hành chính', value: 'DonViHanhChinh', index: 'vlsdvhc' },
    { name: 'Gia tiên', value: 'GiaTien', index: 'vlsgiatien' },
    { name: 'Đơn vị mã', value: 'DonViMa', index: 'vlsdonvima' },
    { name: 'Họ tên', value: 'HoTen', index: 'vlshoten' },
    { name: 'Khách hàng', value: 'KhachHang', index: 'vlskhachhang' },
    { name: 'Nhóm Khách hàng', value: 'NhomKhachHang', index: 'vlsnhomkhachhang' },
    { name: 'Kinh trì tụng', value: 'KinhTriTung', index: 'vlskinhtritung' },
    { name: 'Lòng sớ', value: 'LongSo', index: 'vlslongso' },
    { name: 'Ngạch sớ', value: 'NgachSo', index: 'vlsngachso' },
    { name: 'Người đứng cúng', value: 'NguoiDungCung', index: 'vlsnguoidungcung' },
    { name: 'Nơi cúng', value: 'NoiCung', index: 'vlsnoicung' },
    { name: 'Từ điển chung', value: 'NomDict', index: 'vlsnomdict' },
    { name: 'Tên mã', value: 'TenMa', index: 'vlstenma' },
    { name: 'Tín chủ', value: 'TinChu', index: 'vlstinchu' },
    { name: 'Tuần cúng', value: 'TuanCung', index: 'vlstuancung' },
    { name: 'Xưng hô', value: 'XungHo', index: 'vlsxungho' },
];

class Elastic {
    constructor(enforcer) {
        if (enforcer !== singletonEnforcer) {
            throw new Error('Constructor không được phép gọi trực tiếp, hãy dùng "const es = Elastic.instance;"');
        }

        // this.allModels = [
        //     'BoSo', 'ChinhTien', 'DiaChi', 'DiaChiCung', 'DonViHanhChinh', 'GiaTien', 'HoTen',
        //     'KhachHang', 'KinhTriTung', 'LongSo', 'NgachSo', 'NguoiDungCung', 'NhomKhachHang',
        //     'NoiCung', 'NomDict', 'TenMa', 'TinChu', 'TuanCung', 'XungHo', 'DonViMa'
        // ];
        this.allModels = modelsOption.map(item => item.value);

        this.actionsOnTrigger = model => {
            const tableName = model.collection.collectionName;
            model.on('es-bulk-sent', function () {
                // Logger.debug('đã đánh index xong collection', tableName);
            });

            model.on('es-bulk-data', function (doc) {
                // Logger.debug('Collection', tableName, ': Adding document', doc._id);
            });

            model.on('es-bulk-error', function (err) {
                Logger.error('Có lỗi trong quá trình đánh index collection', tableName, ':', err);
            });
        };

        this.modelsSuccess = 0;
        this.isReIndexing = false;
    }

    static get instance() {
        if (!this[singleton]) {
            this[singleton] = new Elastic(singletonEnforcer);
        }

        return this[singleton];
    }

    async indexModel(name) {
        let result;
        switch (name) {
            case 'BoSo':
                this.actionsOnTrigger(BoSoModel);
                result = await BoSoModel.esSynchronize({ active: true }, {
                    name: 1, cacLongSo: 1, latestModified: 1
                });
                break;
            case 'ChinhTien':
                this.actionsOnTrigger(ChinhTienModel);
                result = await ChinhTienModel.esSynchronize({ active: true }, {
                    anTangText: 1, properName: 1, hoGiaDinh: 1
                });
                break;
            case 'DiaChi':
                this.actionsOnTrigger(DiaChiModel);
                result = await DiaChiModel.esSynchronize({ active: true, __t: name }, {
                    qn: 1, nom: 1, latestModified: 1
                });
                break;
            case 'DiaChiCung':
                this.actionsOnTrigger(DiaChiCungModel);
                result = await DiaChiCungModel.esSynchronize({ active: true }, {
                    diachiText: 1
                });
                break;
            case 'DonViHanhChinh':
                this.actionsOnTrigger(DonViHanhChinhModel);
                result = await DonViHanhChinhModel.esSynchronize({ active: true, __t: name }, {
                    qn: 1, nom: 1, latestModified: 1
                });
                break;
            case 'GiaTien':
                this.actionsOnTrigger(GiaTienModel);
                result = await GiaTienModel.esSynchronize({ active: true }, {
                    anTangText: 1, properName: 1, hoGiaDinh: 1
                });
                break;
            case 'DonViMa':
                this.actionsOnTrigger(DonViMa);
                result = await DonViMa.esSynchronize({ active: true, __t: name }, {
                    qn: 1, nom: 1, latestModified: 1
                });
                break;
            case 'HoTen':
                this.actionsOnTrigger(HoTenModel);
                result = await HoTenModel.esSynchronize({ active: true, __t: name }, {
                    qn: 1, nom: 1, htType: 1, latestModified: 1
                });
                break;
            case 'KhachHang':
                this.actionsOnTrigger(KhachHangModel);
                result = await KhachHangModel.esSynchronize({ active: true }, {
                    address: 1, cellphone: 1, notes: 1, ngayDangKiCung: 1
                });
                break;
            case 'KinhTriTung':
                this.actionsOnTrigger(KinhTriTungModel);
                result = await KinhTriTungModel.esSynchronize({ active: true, __t: name }, {
                    qn: 1, nom: 1, latestModified: 1
                });
                break;
            case 'LongSo':
                this.actionsOnTrigger(LongSoModel);
                result = await LongSoModel.esSynchronize({ active: true }, {
                    name: 1, lang: 1, shortUID: 1, latestModified: 1, verified: 1
                });
                break;
            case 'NgachSo':
                this.actionsOnTrigger(NgachSoModel);
                result = await NgachSoModel.esSynchronize({ active: true, __t: name }, {
                    nsName: 1, nsType: 1, qn: 1, nom: 1, latestModified: 1
                });
                break;
            case 'NguoiDungCung':
                this.actionsOnTrigger(NguoiDungCungModel);
                result = await NguoiDungCungModel.esSynchronize({ active: true, __t: name }, {
                    qn: 1, nom: 1, name: 1, latestModified: 1
                });
                break;
            case 'NhomKhachHang':
                this.actionsOnTrigger(NhomKhachHangModel);
                result = await NhomKhachHangModel.esSynchronize({ active: true }, {
                    name: 1, latestModified: 1, description: 1
                });
                break;
            case 'NoiCung':
                this.actionsOnTrigger(NoiCungModel);
                result = await NoiCungModel.esSynchronize({ active: true, __t: name }, {
                    qn: 1, nom: 1, name: 1, latestModified: 1
                });
                break;
            case 'NomDict':
                this.actionsOnTrigger(NomDictModel);
                result = await NomDictModel.esSynchronize({ active: true, __t: name }, {
                    qn: 1, nom: 1, latestModified: 1
                });
                break;
            case 'TenMa':
                this.actionsOnTrigger(TenMaModel);
                result = await TenMaModel.esSynchronize({ active: true, __t: name }, {
                    qn: 1, nom: 1, latestModified: 1
                });
                break;
            case 'TinChu':
                this.actionsOnTrigger(TinChuModel);
                result = await TinChuModel.esSynchronize({ active: true }, {
                    properName: 1, hoGiaDinh: 1, hoh: true,
                });
                break;
            case 'TuanCung':
                this.actionsOnTrigger(TuanCungModel);
                result = await TuanCungModel.esSynchronize({ active: true, __t: name }, {
                    qn: 1, nom: 1, latestModified: 1
                });
                break;
            case 'XungHo':
                this.actionsOnTrigger(XungHoModel);
                result = await XungHoModel.esSynchronize({ active: true, __t: name }, {
                    qn: 1, nom: 1, xhType: 1, latestModified: 1
                });
                break;
            default:
                Logger.warn('Không hỗ trợ đánh index model', name);
                break;
        }
        return result;
    }

    async indexAllModels(models) {
        if (this.isReIndexing) {
            throw new Error('Đang trong quá trình reindex toàn bộ các model, gọi hàm này không có tác dụng.');
        }
        this.isReIndexing = true;
        this.modelsSuccess = 0;
        this.allModels = models;
        const indexNameNeedDelete = this.allModels.map((model) => modelsOption.find((option) => option.value === model).index);
        const deleteIndexStatus = await deleteIndexes(indexNameNeedDelete);
        if (!deleteIndexStatus.success) {
            Logger.error('Không thể xóa các index', indexNameNeedDelete);
        }
        Logger.info('Hoàn thành xóa các index', deleteIndexStatus);
        Logger.info('Bắt đầu đánh các model', this.allModels);
        const promises = this.allModels.map(async (name) => {
            Logger.info('Bắt đầu reindex model', name);
            let response;
            try {
                response = await this.indexModel(name);
            } catch (error) {
                Logger.error('reindex thất bại model', error);
            }
            if (response) {
                this.modelsSuccess += 1;
                Logger.info('reindex thành công model', name);
                return { indexName: name, status: true };
            }
            Logger.warn('reindex thất bại model', name);
            return { indexName: name, status: false };
        });
        const response = await Promise.all(promises.filter(item => item !== undefined));
        this.isReIndexing = false;
        return response;
    }


    getIndexingStatus() {
        if (!this.isReIndexing) return { progress: 100, finished: true };
        const processDone = this.modelsSuccess;
        const totalProcess = this.allModels.length;
        const progress = ((processDone * 100) / totalProcess);
        return {
            progress,
            finished: progress === 100,
            inProcess: { model: this.allModels[this.modelsSuccess] || '' },
        };
    }
}

export default Elastic;
