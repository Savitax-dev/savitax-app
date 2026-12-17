// KHOÁ TICK TAY việc "Gửi mail bộ báo cáo thuế …" trong Checklist công việc (anh chốt 14/12/2026, spec
// docs/spec/khoa-tick-gui-mail.md). Việc này chỉ còn được tick theo MAIL THẬT nhân viên gửi khách (app/api/mail/incoming,
// lib/mailBaoCao.js — chạy từ 15/10/2026); mail không tự khớp được thì TRƯỞNG PHÒNG đúng phòng của công ty hoặc QUẢN TRỊ tick
// hỗ trợ, bắt buộc ghi lý do. Giờ hoàn thành khi tick hỗ trợ = giờ bấm (qua hạn là trễ; ca oan quản trị sửa "trễ → đúng hạn").
//
// Hàm THUẦN — máy chủ (app/api/admin/task-toggle) thi hành, giao diện (components/ClientChecklist.js) chỉ làm mờ.
// Bộ kiểm: node scripts/test-khoa-tick-mail.mjs (bảng ví dụ của spec — KHÔNG tự sửa cho xanh).

// Công tắc. Tắt = mọi người tick tay như trước 14/12/2026.
export const KHOA_TICK_MAIL = true

// Bản clone không có đường ống mail (không đặt MAIL_WEBHOOK_SECRET) thì KHÔNG khoá — khoá mà không có gì tự tick là kẹt cả phòng.
// Chỉ gọi ở máy chủ (biến môi trường này không có ở trình duyệt).
export function dangKhoaTickMail(env = process.env) {
  return KHOA_TICK_MAIL && String(env?.MAIL_WEBHOOK_SECRET || '').length >= 24
}

export const LY_DO_TOI_THIEU = 5
export const LY_DO_TOI_DA = 300
// Lý do tick hỗ trợ lưu ở task_records.note với tiền tố này (cột có sẵn, Nhật ký làm việc đã hiện) — không cần SQL mới.
export const TIEN_TO_HO_TRO = 'Tick hỗ trợ: '

const boDau = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toUpperCase()

// Việc bị khoá: tên bắt đầu bằng "Gửi mail bộ báo cáo thuế" (17 việc tháng / quý). CHƯA khoá "Gửi mail bộ báo cáo tài chính
// năm" (app chưa nhận lá mail BCTC năm thật nào để kiểm — anh chốt 14/12/2026) và "Gửi mail sổ sách kế toán" (app không đọc).
export function laViecKhoaTickMail(ten) {
  return /^\s*GUI\s+MAIL\s+BO\s+BAO\s+CAO\s+THUE(\s|$)/.test(boDau(ten))
}

// Xét MỘT lượt bấm TICK (không phải bỏ tick). khoa: dangKhoaTickMail(); duocHoTro: quản trị / trưởng đúng phòng của công ty.
// Trả { ok: true, hoTro: false }            — tick thường như cũ
//     { ok: true, hoTro: true, note }       — tick hỗ trợ, ghi `note` vào task_records.note
//     { ok: false, status, loi }            — từ chối
export function xetTickMail({ khoa, tenViec, duocHoTro, lyDo }) {
  if (!khoa || !laViecKhoaTickMail(tenViec)) return { ok: true, hoTro: false }
  if (!duocHoTro) {
    return { ok: false, status: 403, loi: 'Việc này app tự tick khi mail gửi khách về hộp công nợ. Mail đã gửi mà chưa được tick thì báo trưởng phòng tick hỗ trợ.' }
  }
  const g = String(lyDo ?? '').replace(/\s+/g, ' ').trim().slice(0, LY_DO_TOI_DA)
  if (g.length < LY_DO_TOI_THIEU) return { ok: false, status: 400, loi: 'Tick hỗ trợ phải ghi lý do (ít nhất ' + LY_DO_TOI_THIEU + ' ký tự)' }
  return { ok: true, hoTro: true, note: TIEN_TO_HO_TRO + g }
}

// Ghi chú của một dấu tick có phải tick hỗ trợ không → trả lý do, không thì ''.
export function lyDoHoTro(note) {
  const s = String(note || '')
  return s.startsWith(TIEN_TO_HO_TRO) ? s.slice(TIEN_TO_HO_TRO.length) : ''
}
