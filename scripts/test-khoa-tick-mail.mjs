// Bộ kiểm khoá tick tay việc "Gửi mail bộ báo cáo thuế" — bảng ví dụ mục 6 của docs/spec/khoa-tick-gui-mail.md
// (anh duyệt 14/12/2026 — KHÔNG tự sửa cho xanh). Thuần, không đụng cơ sở dữ liệu:  node scripts/test-khoa-tick-mail.mjs
// Ví dụ 2 và 9 (mail về tự tick / mail về sau khi đã tick giữ dấu cũ) thuộc app/api/mail/incoming — bộ test-mail-baocao.
import { laViecKhoaTickMail, xetTickMail, dangKhoaTickMail, lyDoHoTro, TIEN_TO_HO_TRO } from '../lib/khoaTickMail.js'

let loi = 0
const kiem = (ten, dk) => { if (dk) console.log('  ✓ ' + ten); else { loi++; console.log('  ✗ ' + ten) } }

const V = 'Gửi mail bộ báo cáo thuế tháng 11 (Tờ khai + Thông báo chấp nhận + Bảng kê mua vào+bán ra) (File XML+PDF)'
const VQ = 'Gửi mail bộ báo cáo thuế Quý 4 (Tờ khai + Thông báo chấp nhận + Bảng kê mua vào + bán ra) (File XML+PDF)'

console.log('Việc nào bị khoá')
kiem('việc tháng', laViecKhoaTickMail(V))
kiem('việc quý', laViecKhoaTickMail(VQ))
kiem('viết thường / thừa khoảng trắng', laViecKhoaTickMail('  gửi  mail bộ báo cáo thuế tháng 1'))
kiem('BCTC năm CHƯA khoá', !laViecKhoaTickMail('Gửi mail bộ báo cáo tài chính năm (Tờ khai + Thông báo chấp nhận) (PDF+XML)'))
kiem('sổ sách kế toán không khoá', !laViecKhoaTickMail('Gửi mail sổ sách kế toán cho khách hàng tháng 4'))
kiem('"Nộp báo cáo thuế" không khoá', !laViecKhoaTickMail('Nộp báo cáo thuế tháng 11'))
kiem('"Gửi báo cáo thuế … xác nhận với khách hàng" không khoá', !laViecKhoaTickMail('Gửi báo cáo thuế tháng 2 xác nhận với khách hàng'))
kiem('tên rỗng', !laViecKhoaTickMail(null) && !laViecKhoaTickMail(''))

console.log('Bảng ví dụ của spec')
let r = xetTickMail({ khoa: true, tenViec: V, duocHoTro: false })
kiem('1. Nhân viên bấm tick V → từ chối 403', !r.ok && r.status === 403)
r = xetTickMail({ khoa: true, tenViec: V, duocHoTro: true, lyDo: '' })
kiem('3. TP tick hỗ trợ không ghi lý do → từ chối', !r.ok && r.status === 400)
r = xetTickMail({ khoa: true, tenViec: V, duocHoTro: true, lyDo: '  abc ' })
kiem('3b. lý do quá ngắn → từ chối', !r.ok && r.status === 400)
r = xetTickMail({ khoa: true, tenViec: V, duocHoTro: true, lyDo: 'khách nhận qua Zalo,  mail lỗi' })
kiem('4. TP tick hỗ trợ có lý do → tick, lưu lý do', r.ok && r.hoTro && r.note === TIEN_TO_HO_TRO + 'khách nhận qua Zalo, mail lỗi')
kiem('4b. đọc lại lý do từ ghi chú', lyDoHoTro(r.note) === 'khách nhận qua Zalo, mail lỗi' && lyDoHoTro('Tự động hoàn thành — …') === '')
r = xetTickMail({ khoa: true, tenViec: V, duocHoTro: false, lyDo: 'có lý do đầy đủ' })
kiem('5. Trưởng phòng KHÁC (không được hỗ trợ) → từ chối 403 dù có lý do', !r.ok && r.status === 403)
r = xetTickMail({ khoa: true, tenViec: VQ, duocHoTro: true, lyDo: 'quản trị tick giúp' })
kiem('6. Quản trị tick hỗ trợ có lý do → tick', r.ok && r.hoTro)
r = xetTickMail({ khoa: true, tenViec: 'Nộp báo cáo thuế tháng 11', duocHoTro: false })
kiem('7. Việc không phải gửi mail → tick thường', r.ok && !r.hoTro)
r = xetTickMail({ khoa: true, tenViec: 'Gửi mail bộ báo cáo tài chính năm (Tờ khai + Thông báo chấp nhận) (PDF+XML)', duocHoTro: false })
kiem('8. BCTC năm → tick thường (chưa khoá)', r.ok && !r.hoTro)
r = xetTickMail({ khoa: false, tenViec: V, duocHoTro: false })
kiem('10. Công tắc tắt → tick thường', r.ok && !r.hoTro)

console.log('Công tắc theo môi trường')
kiem('có khoá bí mật mail → khoá', dangKhoaTickMail({ MAIL_WEBHOOK_SECRET: 'x'.repeat(24) }) === true)
kiem('bản clone không có đường ống mail → không khoá', dangKhoaTickMail({}) === false && dangKhoaTickMail({ MAIL_WEBHOOK_SECRET: 'ngan' }) === false)

console.log(loi ? `\n✗ ${loi} lỗi` : '\n✓ Đạt hết')
process.exitCode = loi ? 1 : 0
