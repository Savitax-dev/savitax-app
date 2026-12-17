// Tự đồng bộ tờ khai theo lịch — phía web app (anh duyệt 17/12/2026, docs/spec/tu-dong-bo.md).
//
// Phần tính GIỜ nằm ở chrome-extension/lich.js (file thuần) để tiện ích và app dùng CHUNG một bản:
// tiện ích không nhập được gì từ lib/, còn app thì nhập được file của tiện ích.
// (Tên file này cố ý KHÔNG là tokhaiLich.js — file đó là luật sinh lịch hạn nộp.)
export {
  chuanHoaLich, cacGioCuaNgay, lanNhacKeTiep, mocDaQuaHomNay, ngayVNChu, gioTuongVN, tuGioTuongVN,
} from '../chrome-extension/lich.js'

// Mặc định khi bảng tax_auto_sync_settings chưa có (chưa chạy sql/71) — giống hệt giá trị mặc định trong file SQL.
export const LICH_MAC_DINH = {
  enabled: true, times: ['08:30'], extra_times: ['14:00'],
  extra_days: [1, 2, 18, 19, 20, 21, 22, 28, 29, 30, 31], skip_weekend: true, stale_days: 7,
}

// Báo thức nổ muộn quá chừng này (máy tắt suốt buổi) thì thôi không nhắc giờ đã qua lâu.
// Tiện ích có hằng số riêng cùng giá trị (chrome-extension/background.js TRE_TOI_DA) — test-tu-dong-bo so hai bên.
export const TRE_TOI_DA_MS = 2 * 3600 * 1000
export const conNhac = (gioHen, gioNo) => gioNo - gioHen <= TRE_TOI_DA_MS

// Khoảng ngày tra mỗi lượt tự đồng bộ: 31 ngày gần nhất (đúng MỘT cửa sổ của cổng → một mã tra
// cứu). Không tra "từ lần trước tới nay": hồ sơ nộp 10 ngày trước có thể HÔM NAY mới được chấp
// nhận, tra hẹp là không bao giờ thấy thông báo đó.
export function cuaSoTuDong(luc = new Date()) {
  const den = new Date(luc.getTime() + 7 * 3600e3)
  const tu = new Date(den.getTime() - 30 * 864e5)
  return { tuNgay: tu.toISOString().slice(0, 10), denNgay: den.toISOString().slice(0, 10) }
}

const dd_mm = iso => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '')
const ngayVNCua = iso => new Date(new Date(iso).getTime() + 7 * 3600e3).toISOString().slice(0, 10)

// CHẤM MỘT CÔNG TY: có cần quét không, vì sao (docs/spec/tu-dong-bo.md mục 2.2). Hàm THUẦN — kiểm bằng
// scripts/test-tu-dong-bo.mjs; route /api/admin/tokhai/tu-dong chỉ nạp dữ liệu rồi gọi hàm này.
//
//   trangThaiTaiKhoan : tax_accounts.status ('active' | 'portal_error' | 'wrong_password' | … | 'not_connected')
//   nghiaVuThieu      : nghĩa vụ hạn nộp trong [hôm nay − 30, hôm nay + 3] còn 'not_filed' / 'overdue'
//                       [{ due_date, nhan }]  (nhan = '01/GTGT T11')
//   hoSo              : hồ sơ nộp trong 31 ngày qua [{ state, file_path }]
//   luot              : lượt đồng bộ ĐÃ KẾT THÚC gần đây [{ started_at, result }]
//   no                : kết quả lib/noThueDuLieu.js của công ty { canTra, lyDo, tinhTrang } hoặc null
//   homNay 'YYYY-MM-DD' giờ VN · bayGio (ms) · ngayCu (số ngày "lâu chưa đồng bộ") · mocISO (mốc giờ nhắc gần nhất đã qua hôm nay)
//
// Lý do NẶNG (thiếu tờ khai, lâu chưa đồng bộ) lúc nào cũng tính. Lý do NHẸ (chờ chấp nhận, chưa tải file) chỉ
// tính khi hôm nay CHƯA quét thành công — không bắt gõ lại mã lúc 14h cho công ty vừa quét 8h30.
export function chamCongTy({ trangThaiTaiKhoan, nghiaVuThieu = [], hoSo = [], luot = [], no = null, homNay, bayGio = Date.now(), ngayCu = 7, mocISO = null }) {
  const ls = [...luot].sort((a, b) => b.started_at.localeCompare(a.started_at))
  const cuoi = ls[0] || null
  const thanhCong = ls.find(l => l.result === 'success') || null
  const lyDo = []
  let uuTien = 0
  let coLyDoNang = false

  const thieu = [...nghiaVuThieu].sort((a, b) => a.due_date.localeCompare(b.due_date))
  if (thieu.length) {
    const quaHan = thieu.filter(o => o.due_date < homNay)
    lyDo.push((quaHan.length ? 'Quá hạn, chưa thấy tờ khai: ' : 'Sắp tới hạn, chưa thấy tờ khai: ')
      + thieu.slice(0, 3).map(o => `${o.nhan} (hạn ${dd_mm(o.due_date)})`).join(', ')
      + (thieu.length > 3 ? ` và ${thieu.length - 3} tờ khác` : ''))
    uuTien += quaHan.length ? 3 : 2
    coLyDoNang = true
  }
  const choCN = hoSo.filter(h => h.state === 'received').length
  if (choCN) { lyDo.push(`${choCN} hồ sơ đang chờ thông báo chấp nhận`); uuTien += 1 }
  const chuaTai = hoSo.filter(h => !h.file_path).length
  if (chuaTai) lyDo.push(`${chuaTai} hồ sơ chưa tải file`)
  const ngayTuLanTruoc = thanhCong
    ? Math.floor((bayGio - new Date(thanhCong.started_at).getTime()) / 864e5) : null
  if (ngayTuLanTruoc === null) { lyDo.push('Chưa đồng bộ thành công lần nào gần đây'); coLyDoNang = true }
  else if (ngayTuLanTruoc >= ngayCu) { lyDo.push(`${ngayTuLanTruoc} ngày chưa đồng bộ`); coLyDoNang = true }

  // Sai mật khẩu / bị khoá / chỉ đăng nhập VNeID thì KHÔNG đưa vào: thử lại là cổng khoá tài
  // khoản của khách. Nhân viên sửa ở tab Kết nối cổng rồi mới quét được.
  const coTheChay = trangThaiTaiKhoan === 'active' || trangThaiTaiKhoan === 'portal_error'
  const homNayCua = l => !!l && ngayVNCua(l.started_at) === homNay
  const quetHomNay = homNayCua(thanhCong)
  const canToKhai = coLyDoNang || (lyDo.length > 0 && !quetHomNay)

  // Tới lượt tra nợ: thêm lý do. Chỉ cần tra nợ (tờ khai đã đủ) → lượt CHỈ TRA NỢ, 1 mã thay vì 2.
  if (no?.canTra) {
    lyDo.push(no.lyDo)
    if (no.tinhTrang?.loai === 'qua_han') uuTien += 2
  }

  return {
    trangThaiTaiKhoan,
    canQuet: coTheChay && (canToKhai || !!no?.canTra),
    chiTraNo: coTheChay && !canToKhai && !!no?.canTra,
    lyDo, uuTien,
    lanCuoi: cuoi ? { luc: cuoi.started_at, ketQua: cuoi.result } : null,
    lanThanhCong: thanhCong?.started_at || null,
    // Đã quét thành công SAU mốc giờ gần nhất của hôm nay → đợt này xong.
    daQuetDotNay: !!(thanhCong && mocISO && thanhCong.started_at >= mocISO),
    quetHomNay,
    loiHomNay: !!(cuoi && cuoi.result !== 'success' && homNayCua(cuoi)),
  }
}
