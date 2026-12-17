// Bộ kiểm bảng 20 mục kiểm tra cuối năm (lib/kiemTraCuoiNam.js) — bảng ví dụ ở docs/spec/kiem-tra-du-lieu-cuoi-nam-qt09.md mục 8.
//   node scripts/test-kiem-tra-cuoi-nam.mjs
import {
  SO_MUC, MUC, TRANG_THAI, chuanHoaMuc, demTrangThai, coTheNghiemThu, tinhTrangBang, tongHop, lyDoNgoaiDot,
  laViecBctcNam, namBctcCuaChecklist, namMacDinh, namHopLe, themNhatKy,
} from '../lib/kiemTraCuoiNam.js'

let loi = 0
const kiem = (dk, ten) => { if (dk) console.log('  ✓', ten); else { loi++; console.log('  ✗', ten) } }
// Dựng bảng: mặc định mọi mục `macDinh`, rồi ghi đè theo `rieng` { tt: [số mục] }
const bang = (macDinh, rieng = {}) => {
  const muc = {}
  for (let so = 1; so <= SO_MUC; so++) if (macDinh !== 'chua') muc[so] = { tt: macDinh }
  for (const [tt, ds] of Object.entries(rieng)) for (const so of ds) muc[so] = { tt, ghiChu: 'lý do' }
  return muc
}

console.log('Danh mục')
kiem(MUC.length === 20 && MUC.every((m, i) => m.so === i + 1 && m.ten && m.kiem && m.nguon), '20 mục, đánh số 1–20, đủ tên / cách kiểm / nguồn')
kiem(/5 triệu/.test(MUC[17].ten) && !/20 triệu/.test(MUC[17].ten + MUC[17].kiem), 'Mục 18 ghi mốc 5 triệu, không còn 20 triệu')
kiem(/bãi bỏ từ 01\/01\/2026/.test(MUC[0].kiem), 'Mục 1 ghi môn bài đã bãi bỏ từ 01/01/2026')
kiem(Object.keys(TRANG_THAI).length === 5, '5 trạng thái')

console.log('Đánh trạng thái')
kiem(chuanHoaMuc(3, 'dat', '').ok, 'Đạt không cần ghi chú')
kiem(!chuanHoaMuc(18, 'khong_dat', '  ').ok, 'Không đạt thiếu ghi chú → từ chối')
kiem(!chuanHoaMuc(9, 'kad', '').ok, 'Không áp dụng thiếu ghi chú → từ chối')
kiem(chuanHoaMuc(9, 'kad', ' Công ty dịch vụ,\n không có kho ').ghiChu === 'Công ty dịch vụ, không có kho', 'Ghi chú gọn khoảng trắng')
kiem(!chuanHoaMuc(0, 'dat').ok && !chuanHoaMuc(21, 'dat').ok && !chuanHoaMuc(1.5, 'dat').ok, 'Số mục ngoài 1–20 → từ chối')
kiem(!chuanHoaMuc(1, 'xong').ok && !chuanHoaMuc(1, 'constructor').ok, 'Trạng thái lạ → từ chối')
kiem(chuanHoaMuc(1, 'dang_xl', 'x'.repeat(900)).ghiChu.length === 500, 'Ghi chú cắt ở 500 ký tự')

console.log('Bảng ví dụ (spec mục 8)')
const A = { muc: bang('dat', { kad: [11, 17] }) }
const B = { muc: bang('dat', { kad: [9, 10, 11], dang_xl: [4, 15] }) }
const C = { muc: bang('dat', { khong_dat: [18] }) }
const D = { muc: bang('chua') }
kiem(coTheNghiemThu(A.muc).duoc, 'A: 18 Đạt + 2 Không áp dụng → được nghiệm thu')
const b = coTheNghiemThu(B.muc)
kiem(!b.duoc && b.con.join() === '4,15', 'B: còn 2 mục Đang xử lý (4, 15) → chưa được')
const c = coTheNghiemThu(C.muc)
kiem(!c.duoc && c.con.join() === '18', 'C: 1 mục Không đạt (18) → chưa được')
kiem(!coTheNghiemThu(D.muc).duoc && coTheNghiemThu(D.muc).con.length === 20, 'D: 20 mục Chưa kiểm → chưa được')
kiem(!coTheNghiemThu(null).duoc && !coTheNghiemThu({}).duoc, 'Bảng trống / null → chưa được')
const dA = demTrangThai(A.muc), dB = demTrangThai(B.muc)
kiem(dA.dat === 18 && dA.kad === 2 && dA.xong === 20, 'A: đếm 18 Đạt, 2 Không áp dụng')
kiem(dB.dat === 15 && dB.kad === 3 && dB.dang_xl === 2 && dB.xong === 18, 'B: đếm 15 Đạt, 3 Không áp dụng, 2 Đang xử lý')
const phong = tongHop([{ ...A, nghiem_thu_luc: '2027-03-01T02:00:00Z' }, B, C, D])
kiem(phong.soCty === 4 && phong.daNghiemThu === 1 && phong.pctNghiemThu === 25, 'Phòng A, B, C, D: đã nghiệm thu 1/4 (25%)')
kiem(phong.mucXong === 57 && phong.tongMuc === 80 && phong.pctMuc === 71, 'Phòng: mục đã xong 57/80 (71%)')
kiem(phong.dangKiem === 2 && phong.chuaLam === 1 && phong.khongDat === 1, 'Phòng: 2 công ty đang kiểm, 1 chưa làm, 1 mục Không đạt')

console.log('Tình trạng bảng')
kiem(tinhTrangBang(A) === 'cho_nt', 'Đủ 20 mục mà TP chưa bấm → chờ nghiệm thu')
kiem(tinhTrangBang({ ...A, nghiem_thu_luc: '2027-03-01T02:00:00Z' }) === 'da_nt', 'Đã bấm → đã nghiệm thu')
kiem(tinhTrangBang(B) === 'dang' && tinhTrangBang(D) === 'chua' && tinhTrangBang(undefined) === 'chua', 'Đang kiểm / chưa làm / chưa có bảng')
kiem(demTrangThai({ 3: { tt: 'la' }, 4: null }).chua === 20, 'Trạng thái hỏng trong dữ liệu coi là Chưa kiểm')
kiem(tongHop([]).pctMuc === 0 && tongHop(null).soCty === 0, 'Nhóm rỗng không chia cho 0')

console.log('Phạm vi đợt (anh chốt 14/12/2026)')
kiem(lyDoNgoaiDot({ id: 1, status: 'active' }) === null, 'Doanh nghiệp đang phục vụ → thuộc đợt')
kiem(/Hộ kinh doanh/.test(lyDoNgoaiDot({ is_hkd: true })), 'Hộ kinh doanh → loại')
kiem(/Dịch vụ khác/.test(lyDoNgoaiDot({}, { dvkOnly: true })) && /Dịch vụ khác/.test(lyDoNgoaiDot({ report_type: 'khac' })), 'Chỉ Dịch vụ khác → loại')
kiem(/ngưng/.test(lyDoNgoaiDot({ status: 'inactive' })) && /ngưng/.test(lyDoNgoaiDot({}, { ngung: true })) && /ngưng/.test(lyDoNgoaiDot({ is_active: false })), 'Đã ngưng dịch vụ → loại')

console.log('Checklist + năm')
kiem(laViecBctcNam('Gửi BCTC năm hoàn thành cho khách hàng') && laViecBctcNam('Nộp BCTC năm'), 'Nhận việc Gửi / Nộp BCTC năm')
kiem(!laViecBctcNam('Gửi BCT quý 4 cho khách') && !laViecBctcNam('Nộp tờ khai GTGT'), 'Không nhận việc báo cáo thuế quý')
kiem(namBctcCuaChecklist(2027) === 2026, 'Checklist tháng 3/2027 → BCTC năm 2026')
kiem(namMacDinh('2026-12-14') === 2026 && namMacDinh('2027-02-20') === 2026 && namMacDinh('2027-10-01') === 2027, 'Năm mở sẵn: T10–T12 năm nay, T1–T9 năm trước')
kiem(namHopLe(2026) && !namHopLe(2023) && !namHopLe(2026.5) && !namHopLe(NaN), 'Năm hợp lệ')
kiem(themNhatKy(Array.from({ length: 200 }, (_, i) => i), 'moi').length === 200 && themNhatKy(null, 1).length === 1, 'Nhật ký giữ 200 dòng mới nhất')

console.log(loi ? `\n✗ ${loi} bài sai` : '\n✓ Tất cả bài đều đúng')
process.exit(loi ? 1 : 0)
