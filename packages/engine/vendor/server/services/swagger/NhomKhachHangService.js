import {
    addCustomerGroup,
    updateCustomerGroup,
    removeCustomerGroup,
    loadCustomerGroupsByPage,
    countCustomerGroups
} from '../../utils/vlsresources';
import { loadCustomerGroupsByPage as getGroupsAtPage } from '../../models/NhomKhachHang';

const handleNhomKhachHang = (nhomKhachHang) => {
    const {
        _id, name, description, latestModified, customers = []
    } = nhomKhachHang;

    return {
        id: _id, name, description, latestModified, nCustomers: customers.length
    };
};

export const getNhomKhachHang = async (pageSize, pageNum) => {
    // const [cacNhomKhachHang, count] = await Promise.all([
    //     loadCustomerGroupsByPage(pageNum, pageSize).exec(),
    //     countCustomerGroups()
    // ]);
    // const results = cacNhomKhachHang.map(handleNhomKhachHang);
    // return { results, count };
    const { docs, total: count } = await getGroupsAtPage(pageNum, pageSize);
    return {
        results: docs.map(handleNhomKhachHang),
        count
    };
};

export const saveNhomKhachHang = async (body) => {
    const {
        id,
        name,
        description
    } = body;
    if (id) {
        // không cho update lại tên nhóm khách hàng vì tên được dùng để phân biệt các nhóm
        // khách hành với nhau
        return handleNhomKhachHang(await updateCustomerGroup(id, true, description).exec());
    }
    return handleNhomKhachHang(await addCustomerGroup(name, description));
};

export const deleteNhomKhachHang = async (body) => {
    const { id, force } = body;
    if (force === true) {
        return removeCustomerGroup(id).exec();
    }
    return updateCustomerGroup(id, false).exec();
};
