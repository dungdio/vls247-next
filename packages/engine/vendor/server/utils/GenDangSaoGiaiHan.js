import common from './common';

const { capitalizeText } = common;

export function genDangSaoGiaiHan(families) {
  return families.map((family, index) => {
    let people = '';
    family.giaQuyen.forEach((giaQuyen, idx) => {
      people = `${people} <tr key=${idx} style="height: 40px; text-align: center ">
      <th scope="row ">${idx + 1}</th>
      <td>${giaQuyen.ten ? capitalizeText(giaQuyen.ten) : ''}</td>
      <td>${giaQuyen.namAm ? capitalizeText(giaQuyen.namAm) : ''}</td>
      <td>${giaQuyen.tuoiAm || ''}</td>
      <td>${giaQuyen.sao ? giaQuyen.sao.qn : ''}</td>
      <td>${giaQuyen.han ? giaQuyen.han.qn : ''}</td>
      <td>${giaQuyen.batQuai ? giaQuyen.batQuai.qn : ''}</td>
    </tr>`;
    });
    return `
    <div style="margin: 20px; padding: 20px; border: 1px solid; border-radius: 10px">
    <div>
      <div style="display: flex; align-items: stretch">
        <div style="flex-grow: 9; font-size: 16px; font-weight: bold">
          Gia đình tín chủ: ${family.hostName ? capitalizeText(family.hostName) : ''}
        </div>
        <div style="flex-grow: 1">
          STT: ${index + 1}
        </div>
      </div>
      <div>
        Địa chỉ: ${family.address || ''}
      </div>
      <div>
        Thành viên:
        <table style="width: 100%; border: 1px solid #ddd">
          <thead>
            <tr>
              <th>STT</th>
              <th>Họ tên</th>
              <th>Năm sinh</th>
              <th>Tuổi</th>
              <th>Sao</th>
              <th>Hạn</th>
              <th>Bát quái</th>
            </tr>
          </thead>
          <tbody>
            ${people}
          </tbody>
        </table>
      </div>
    </div>
  </div>
    `;
  });
}
