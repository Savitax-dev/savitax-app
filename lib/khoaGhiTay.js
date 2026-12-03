// TẠM KHÓA GHI CÔNG NỢ TAY (anh chốt 03/12/2026): nhân viên, trưởng phòng KHÔNG ghi tiền thu tay ở thẻ công ty / Quản lý công nợ
// (phí kế toán + thu khác, nợ tồn cũ, phí HCNS, khoản thu Dịch vụ khác) — mọi khoản thu đi qua Đối soát ngân hàng (/bank), để mỗi
// đồng ghi vào app đều khớp một giao dịch ngân hàng (ngày tiền về đúng → hoa hồng giới thiệu, dòng tiền không lệch).
// Quản trị (role admin) vẫn ghi tay được: tiền mặt, ngân hàng app chưa đọc (Agribank…), USD.
// Mở khóa: đổi công tắc dưới đây thành false. Máy chủ chặn ở 4 route (save-debt, save-old-debt, hcns/save-debt, other-services
// pay/delPay); giao diện (ClientChecklist, DichVuKhac) ẩn ô nhập theo cùng hàm.
// Hàm thuần — dùng chung trình duyệt + máy chủ.
export const KHOA_GHI_TAY_CONG_NO = true

export const LOI_KHOA_GHI_TAY = 'Đang tạm khóa ghi công nợ tay — khoản thu ghi qua Đối soát ngân hàng (chỉ quản trị được ghi tay)'

const vaiTro = x => (Array.isArray(x) ? x : x?.roles?.length ? x.roles : [x?.role]).filter(Boolean)

// x: mảng vai trò, hoặc caller / me ({ roles, role })
export function biKhoaGhiTay(x) {
  return KHOA_GHI_TAY_CONG_NO && !vaiTro(x).includes('admin')
}

// Dùng ở route: trả Response 403 khi bị khóa, null khi được ghi
export function chanGhiTay(caller) {
  return biKhoaGhiTay(caller) ? Response.json({ error: LOI_KHOA_GHI_TAY }, { status: 403 }) : null
}
