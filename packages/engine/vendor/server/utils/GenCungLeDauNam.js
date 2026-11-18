import common from './common';

const { capitalizeText } = common;

export function genCungLeDauNam(families) {
    return families.map((family, index) => {
        let people = '';
        let dsGiaTien = '';
        family.giaQuyen.forEach((giaQuyen, idx) => {
            people = `${people} <tr key=${idx}>
      <th>${idx + 1}</th>
      <td style="text-align: center ">${giaQuyen.ten ? capitalizeText(giaQuyen.ten) : ''}</td>
    </tr>`;
        });
        family.giaTien.forEach((giaTien, idx) => {
            dsGiaTien = `${dsGiaTien} <tr key=${idx}>
      <th>${idx + 1}</th>
      <td style="text-align: center">${giaTien.tenGiaTien ? capitalizeText(giaTien.tenGiaTien) : ''}</td>
      <td style="text-align: center">${giaTien.noiAnTang || ''}</td>
    </tr>`;
        });
        return `
    <div style="
          margin: 20px;
          padding: 20px;
          border: 1px solid;
          border-radius: 10px
        ">
        <div>
            <div style="
              display: flex;
              align-items: stretch
            ">
                <div style=" flex-grow: 9; font-size: 16px; font-weight: bold ">
                    Gia đình tín chủ: ${family.hostName ? capitalizeText(family.hostName) : ''}
                </div>
                <div style=" flex-grow: 1 ">
                    STT: ${index + 1}
                </div>
            </div>
            <div>
                Địa chỉ: ${family.address || ''}
            </div>
            <div>
                Thành viên:
                <table style="width:100%; border: 1px solid">
                    <tr>
                        <th>Thành viên</th>
                        <th>Gia tiên</th>
                    </tr>
                    <tr>
                        <td style="vertical-align: top">
                            <table style="width:100%">
                                <tr>
                                    <th>STT</th>
                                    <th>Họ Tên</th>
                                </tr>
                                ${people}
                            </table>
                        </td>
                        <td style="vertical-align: top">
                            <table style="width:100%">
                                <tr>
                                    <th>SST</th>
                                    <th>Họ tên</th>
                                    <th>Nghĩa trang</th>
                                </tr>
                                ${dsGiaTien}
                            </table>
                        </td>
                    </tr>
                </table>
            </div>
        </div>
    </div>
    `;
    });
}
