// Bộ kiểm "Kiểm tra hàng loạt" (lib/phanTich/hangLoat.js) — dữ liệu giả, chạy offline.
//   node scripts/test-phantich-hangloat.mjs
import { timThuMucCongTy, ghepCongTy, maKhTuTen, laTenThuMucCongTy, chayGioiHan, tenTrongBoBaoCao } from '../lib/phanTich/hangLoat.js'

let hong = 0
const kiem = (ten, thuc, mong) => {
  const ok = JSON.stringify(thuc) === JSON.stringify(mong)
  if (!ok) hong++
  console.log(`  ${ok ? 'OK  ' : 'SAI '} ${ten}${ok ? '' : `\n       thực: ${JSON.stringify(thuc)}\n       mong: ${JSON.stringify(mong)}`}`)
}

// Cây thư mục giả: { tên: con | null(file) }
const tay = (ten, cay) => ({
  name: ten, kind: 'directory',
  async *entries() { for (const [k, v] of Object.entries(cay)) yield [k, v === null ? { name: k, kind: 'file' } : tay(k, v)] },
})
const congTyMau = { '2. HỒ SƠ KẾ TOÁN': { 'NĂM 2026': {} } }

console.log('Tìm thư mục công ty:')
const nhanSu = tay('3. Nguyễn Minh Ngọc', {
  '1. NEXTHINK': congTyMau, '7. 355 DECOR': congTyMau, '12. TRUNG LIỄU': { '2026': {} },   // năm ngay dưới công ty cũng nhận
  'Tài liệu chung': { 'a.docx': null }, 'ghi chu.txt': null,
})
const r1 = await timThuMucCongTy(nhanSu)
kiem('thư mục nhân sự → các công ty con, xếp theo số thứ tự', r1.congTy.map(c => c.ten), ['1. NEXTHINK', '7. 355 DECOR', '12. TRUNG LIỄU'])
kiem('thư mục không phải công ty → bỏ qua có lý do', r1.boQua.map(b => b.ten), ['3. Nguyễn Minh Ngọc \\ Tài liệu chung'])
const phong = tay('9. AORAKI', { '3. Nguyễn Minh Ngọc': { '7. 355 DECOR': congTyMau }, '5. Nguyễn Thị Thùy Dương': { '3. .JVG THÚ Y': congTyMau, '2. 127HOME': congTyMau } })
const r2 = await timThuMucCongTy(phong)
kiem('thư mục phòng → xuống từng nhân sự → công ty', r2.congTy.map(c => c.duongDan.slice(1).join(' / ')), ['3. Nguyễn Minh Ngọc / 7. 355 DECOR', '5. Nguyễn Thị Thùy Dương / 2. 127HOME', '5. Nguyễn Thị Thùy Dương / 3. .JVG THÚ Y'])
const r3 = await timThuMucCongTy(tay('7. 355 DECOR', congTyMau))
kiem('trỏ thẳng một công ty → chính nó', r3.congTy.map(c => c.ten), ['7. 355 DECOR'])
kiem('nhận thư mục công ty theo con', [laTenThuMucCongTy(['2. HỒ SƠ KẾ TOÁN']), laTenThuMucCongTy(['Năm 2026']), laTenThuMucCongTy(['Tài liệu'])], [true, true, false])
const hong1 = { name: 'X', kind: 'directory', async *entries() { const e = new Error('not found'); e.name = 'NotFoundError'; throw e } }
const r4 = await timThuMucCongTy(tay('P', { 'A': congTyMau, 'X': null }))
kiem('file lẻ ở thư mục gốc không làm lỗi', r4.congTy.length, 1)
const r5 = await timThuMucCongTy(hong1)
kiem('thư mục gốc mở lỗi → bỏ qua kèm lý do đường dẫn quá dài', r5.boQua[0]?.lyDo.includes('đường dẫn quá dài'), true)

console.log('\nMã KH trong tên:')
kiem('BAOCAOTHUE_Q1_2026_JVG / _BSL1 / PS', [maKhTuTen('BAOCAOTHUE_Q1_2026_JVG'), maKhTuTen('BAOCAOTHUE_Q2_2026_GIATHANHTAI_BSL1'), maKhTuTen('BAOCAOTHUE_PS0412_2026_ABC')], ['JVG', 'GIATHANHTAI', 'ABC'])
kiem('TK_GTGT_Q3.2026_JVG.xml / TBCN_TNCN_Q3.2026_355DECOR.pdf', [maKhTuTen('TK_GTGT_Q3.2026_JVG.xml'), maKhTuTen('TBCN_TNCN_Q3.2026_355DECOR.pdf')], ['JVG', '355DECOR'])
kiem('tên khác → null', [maKhTuTen('05KK.xml'), maKhTuTen('BẢNG KÊ MUA VÀO.xlsx')], [null, null])

console.log('\nGhép công ty:')
const ds = [
  { id: 1, ten: 'CÔNG TY TNHH JVG - BỆNH VIỆN THÚ Y NHẬT BẢN', maKH: 'JVG', mst: '0316843581' },
  { id: 2, ten: 'CÔNG TY TNHH XUẤT NHẬP KHẨU 355 DECOR', maKH: '355DECOR', mst: '0316755536' },
  { id: 3, ten: 'CÔNG TY TNHH THƯƠNG MẠI DỊCH VỤ 127HOME', maKH: '127HOME', mst: '0318938359' },
  { id: 4, ten: 'HỘ KINH DOANH PHẠM DUY PHƯƠNG', maKH: 'DUYPHUONG', mst: '079090006349' },
  { id: 5, ten: 'CÔNG TY TNHH NEXTHINK', maKH: 'NEXTHINK', mst: '0399999991' },
  { id: 6, ten: 'CÔNG TY TNHH NEXTHINK MIỀN BẮC', maKH: 'NEXTHINKMB', mst: '0399999992' },
]
const g = x => { const r = ghepCongTy(x, ds); return [r.cty?.id ?? null, r.cach] }
kiem('MST tờ khai (thiếu số 0 đầu vẫn khớp) thắng tên thư mục', g({ tenThuMuc: '7. 355 DECOR', mstTk: ['316843581', '0316843581'] }), [1, 'mst'])
kiem('MST CCCD hộ kinh doanh 12 số', g({ tenThuMuc: 'HKD', mstTk: ['079090006349'] }), [4, 'mst'])
kiem('không MST → mã KH trong tên thư mục kỳ / file', g({ tenThuMuc: 'Khách A', mstTk: [], tenKy: ['BAOCAOTHUE_Q1_2026_JVG', 'TK_GTGT_Q3.2026_JVG.xml', 'x.pdf'] }), [1, 'ma_kh'])
kiem('chỉ có tên thư mục "7. 355 DECOR" → mã KH', g({ tenThuMuc: '7. 355 DECOR' }), [2, 'ten'])
kiem('tên thư mục "3. .JVG THÚ Y" (có dấu chấm thừa) → JVG', g({ tenThuMuc: '3. .JVG THÚ Y' }), [1, 'ten'])
kiem('"1. NEXTHINK" khớp ĐÚNG mã → không lẫn NEXTHINKMB', g({ tenThuMuc: '1. NEXTHINK' }), [5, 'ten'])
kiem('MST không có trong danh sách (công ty ngoài phạm vi) → chưa ghép, giữ MST để báo', (r => [r.cty, r.mst])(ghepCongTy({ tenThuMuc: 'Lạ', mstTk: ['0311111111'] }, ds)), [null, '311111111'])
kiem('tên quá ngắn / mơ hồ → chưa ghép', g({ tenThuMuc: '2. AB' }), [null, null])

console.log('\nTiện ích:')
const thuTu = []
await chayGioiHan([1, 2, 3, 4, 5], 2, async x => { await new Promise(r => setTimeout(r, (6 - x) * 5)); thuTu.push(x) })
kiem('chayGioiHan chạy đủ mọi phần tử', thuTu.sort(), [1, 2, 3, 4, 5])
kiem('tenTrongBoBaoCao gom tên kỳ + file', tenTrongBoBaoCao({ boBaoCao: { ky: [{ ten: 'BAOCAOTHUE_Q1_2026_JVG', vung: { tk: [{ ten: 'a.xml' }], tb: [{ ten: 'b.xml' }] } }] } }), ['BAOCAOTHUE_Q1_2026_JVG', 'a.xml', 'b.xml'])

console.log(hong ? `\n${hong} phép kiểm SAI` : '\nTất cả đạt.')
process.exit(hong ? 1 : 0)
