import { genCungLeDauNam } from './GenCungLeDauNam';
import { genDangSaoGiaiHan } from './GenDangSaoGiaiHan';
import { renderCungLeDauNam, renderDangSaoGiaiHan } from '../services/swagger/RenderTemplateService';

export const renderDanhSachCungLeDauNam = async (listFamiliesId) => {
    const dataCungLe = await renderCungLeDauNam(listFamiliesId);
    return genCungLeDauNam(dataCungLe);
};

export const renderDanhSachDangSaoGiaiHan = async (listFamiliesId) => {
    const dataDangSao = await renderDangSaoGiaiHan(listFamiliesId);
    return genDangSaoGiaiHan(dataDangSao);
};
