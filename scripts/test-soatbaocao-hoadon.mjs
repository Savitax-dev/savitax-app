// Bộ kiểm bảng kê hóa đơn cả năm của Soát xét năm (lib/soatbaocao/hoaDonNam.js) — dữ liệu GIẢ, chạy offline.
//   node scripts/test-soatbaocao-hoadon.mjs
import * as XLSX from 'xlsx'
import { tachBangKe, gopNam, thueSuatChu, fileCuaCongTyKhac } from '../lib/soatbaocao/hoaDonNam.js'
import { docHoSoSoat, tinhNamSoat } from '../lib/soatbaocao/docThuMuc.js'

let hong = 0
const kiem = (ten, thuc, mong) => {
  const ok = JSON.stringify(thuc) === JSON.stringify(mong)
  if (!ok) hong++
  console.log(`  ${ok ? 'OK  ' : 'SAI '} ${ten}${ok ? '' : `\n       thực: ${JSON.stringify(thuc)}\n       mong: ${JSON.stringify(mong)}`}`)
}

const CTY = '9999000001', A = '9999000002', B = '9999000003'
const DAU = ['STT', 'Ký hiệu mẫu số', 'Ký hiệu hóa đơn', 'Số hóa đơn', 'Ngày lập', 'MST người bán/MST người xuất hàng', 'Tên người bán/Tên người xuất hàng', 'MST người mua/MST người nhận hàng', 'Tên người mua/Tên người nhận hàng',
  'Tổng tiền chưa thuế', 'Tổng tiền thuế', 'Tổng tiền thanh toán', 'Trạng thái hóa đơn']
// Bảng kê cổng: ban = công ty bán; mua = công ty mua
const cong = (chieu, ds) => [['DANH SÁCH HÓA ĐƠN'], DAU, ...ds.map(([kh, so, ngay, mst, tien, thue, tt], i) => [i + 1, '1', kh, so, ngay,
  ...(chieu === 'ban' ? [CTY, 'CÔNG TY MẪU', mst, 'KHÁCH ' + mst.slice(-1)] : [mst, 'NCC ' + mst.slice(-1), CTY, 'CÔNG TY MẪU']), tien, thue, tien + thue, tt || 'Hóa đơn mới'])]
// Bảng kê phần mềm mẫu quản trị (không ký hiệu, mỗi mặt hàng một dòng)
const pm = (chieu, ds) => [[`BẢNG KÊ HÓA ĐƠN, CHỨNG TỪ HÀNG HÓA, DỊCH VỤ ${chieu === 'ban' ? 'BÁN RA' : 'MUA VÀO'} (MẪU QUẢN TRỊ)`],
  ['Số hóa đơn', 'Ngày hóa đơn', chieu === 'ban' ? 'Tên người mua' : 'Tên người bán', chieu === 'ban' ? 'Mã số thuế người mua' : 'Mã số thuế người bán', 'Mặt hàng', chieu === 'ban' ? 'Doanh số bán chưa có thuế GTGT' : 'Giá trị HHDV mua vào chưa có thuế', 'Thuế suất', 'Thuế GTGT', 'Tài khoản thuế'],
  ['Nhóm HHDV: 4. Hàng hóa, dịch vụ chịu thuế suất thuế GTGT 10%', '', '', '', '', ds.reduce((s, d) => s + d[3], 0), '', ds.reduce((s, d) => s + d[4], 0), ''],
  ...ds.map(([so, ngay, mst, tien, thue]) => [so, ngay, 'ĐỐI TÁC ' + mst.slice(-1), mst, 'Hàng', tien, '10 %', thue, '1331']), ['Tổng cộng', '', '', '', '', ds.reduce((s, d) => s + d[3], 0), '', ds.reduce((s, d) => s + d[4], 0), '']]
const tach = (rows, tenFile = 'x.xlsx') => tachBangKe({ name: 'Sheet1', rows }, { tenFile, mstCty: CTY })

console.log('Nhận bảng kê:')
const muaCong = cong('mua', [['C26TAA', '11', '05/01/2026', A, 1000000, 100000], ['C26TAA', '12', '06/01/2026', B, 2000000, 160000]])
kiem('bảng kê cổng MUA VÀO không bị nhận là bán ra (chiều theo MST công ty)', (r => [r.chieu, r.nguon, r.hoaDon.length, r.nam])(tach(muaCong)), ['mua_vao', 'cong', 2, 2026])
kiem('bảng kê cổng bán ra', tach(cong('ban', [['C26TMM', '1', '05/01/2026', A, 5000000, 500000]])).chieu, 'ban_ra')
kiem('bảng kê phần mềm → nguồn pm', (r => [r.chieu, r.nguon, r.hoaDon.length])(tach(pm('mua', [['11', '05/01/2026', A, 600000, 60000], ['11', '05/01/2026', A, 400000, 40000]]))), ['mua_vao', 'pm', 2])
kiem('không phải bảng kê → null (để bộ máy tự nhận)', tach([['BẢNG CÂN ĐỐI'], ['Tài khoản', 'Tên'], ['111', 'Tiền mặt']]), null)
kiem('file cổng mang MST công ty khác', [fileCuaCongTyKhac('9999000009 - Mua vào - Chi tiết.xlsx', CTY), fileCuaCongTyKhac('9999000001 - Mua vào - Chi tiết.xlsx', CTY), fileCuaCongTyKhac('BẢNG KÊ.xlsx', CTY)], [true, false, false])

console.log('\nGộp cả năm:')
const b = (rows, muc2 = true) => ({ ...tach(rows), muc2 })
const tongKy = o => [o.length, o.reduce((s, h) => s + h.tienChuaThue, 0)]
const t2 = cong('mua', [['C26TAA', '21', '05/02/2026', A, 3000000, 300000]])
kiem('nhiều file: cộng đủ các tháng, không ghi đè', tongKy(gopNam([b(muaCong), b(t2)]).get(2026).mua_vao), [3, 6000000])
kiem('cùng hóa đơn ở hai file cổng → một lần', tongKy(gopNam([b(muaCong), b(muaCong, false)]).get(2026).mua_vao), [2, 3000000])
const pmT1 = pm('mua', [['11', '05/01/2026', A, 1000000, 100000], ['12', '06/01/2026', B, 2000000, 160000]])
kiem('tháng có cổng thì KHÔNG cộng thêm bảng kê phần mềm', (o => [...tongKy(o.mua_vao), o.nguon.mua_vao])(gopNam([b(muaCong), b(pmT1, false)]).get(2026)), [2, 3000000, { '2026-01': 'cong' }])
const pmT3 = pm('mua', [['31', '05/03/2026', A, 700000, 70000]])
kiem('tháng không có cổng → lấy phần mềm', (o => [...tongKy(o.mua_vao), o.nguon.mua_vao])(gopNam([b(muaCong), b(pmT3, false)]).get(2026)), [3, 3700000, { '2026-01': 'cong', '2026-03': 'pm' }])
const treo = cong('mua', [['C25TAA', '99', '30/12/2025', A, 9000000, 900000], ['C26TAA', '1', '05/01/2026', A, 1000000, 100000], ['C26TAA', '2', '06/01/2026', A, 1000000, 100000]])
kiem('hóa đơn 12/2025 lẻ trong bảng kê 2026 không đẻ ra năm 2025', [...gopNam([b(treo)]).keys()], [2026])
kiem('thuế suất: 10% · 8% · nhiều mức → trống', [thueSuatChu({ tienChuaThue: 1000000, thue: 100000 }), thueSuatChu({ tienChuaThue: 1000000, thue: 80000 }), thueSuatChu({ tienChuaThue: 1000000, thue: 75000 })], ['10%', '8%', ''])

console.log('\nTrọn đường qua thư mục giả → bộ máy:')
const xlsx = cac => { const wb = XLSX.utils.book_new(); for (const [ten, rows] of cac) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), ten); return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' })) }
const tep = (name, buf) => ({ name, kind: 'file', getFile: async () => ({ size: buf.length, lastModified: 1, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), text: async () => '' }) })
const thuMuc = (name, con) => ({ name, kind: 'directory', async *entries() { for (const c of con) yield [c.name, c] } })
const cay = thuMuc('NĂM 2026', [
  thuMuc('2. HÓA ĐƠN MUA VÀO_BÁN RA', [
    tep('9999000001 - Mua vào - Chi tiết - 2026-01-01_2026-01-31.xlsx', xlsx([['Sheet1', muaCong]])),
    tep('9999000001 - Mua vào - Chi tiết - 2026-02-01_2026-02-28.xlsx', xlsx([['Sheet1', t2]])),
    tep('9999000001 - Bán ra - Chi tiết - 2026-01-01_2026-01-31.xlsx', xlsx([['Sheet1', cong('ban', [['C26TMM', '1', '05/01/2026', A, 5000000, 500000], ['C26TMM', '2', '06/01/2026', A, 4000000, 400000, 'Hóa đơn đã bị hủy']])]])),
    tep('9999000009 - Mua vào - Chi tiết - 2026-04-01_2026-04-30.xlsx', xlsx([['Sheet1', cong('mua', [['C26TZZ', '7', '05/04/2026', A, 8000000, 800000]])]])),
  ]),
  thuMuc('9. SỔ PHỤ NGÂN HÀNG', [tep('1035689274- VCB - Tháng 1.2026.xlsx', xlsx([['Sheet1', [['SAO KÊ TÀI KHOẢN'], ['Số tài khoản: 1035689274'], ['Ngày giao dịch', 'Diễn giải', 'Ghi nợ', 'Ghi có', 'Số dư'], ['05/01/2026', 'Thu tien A', '', 5000000, 15000000], ['06/01/2026', 'Chi tien B', 2000000, '', 13000000], ['07/01/2026', 'Phi', 11000, '', 12989000]]]]))]),
  // Một file hai sheet: phần mềm + cổng của CÙNG các hóa đơn (kiểu "DANH SÁCH HÓA ĐƠN MUA VÀO")
  thuMuc('7. BỘ BÁO CÁO', [tep('DANH SÁCH HÓA ĐƠN MUA VÀO.xlsx', xlsx([['BẢNG KÊ HÓA ĐƠN', pmT1], ['HDDT', muaCong]]))]),
])
const kq = await docHoSoSoat({ quetTheoNam: { 2026: { nam: 2026, ten: 'NĂM 2026', tay: cay, duongDan: ['NĂM 2026'] } }, meta: { ten: 'CÔNG TY MẪU', mst: CTY }, homNay: '2026-11-30' })
tinhNamSoat(kq.X, 2026)
const S = kq.X.getS(), tong = k => [S.bk[k].length, S.bk[k].reduce((s, h) => s + h.truoc, 0), S.bk[k].reduce((s, h) => s + h.thue, 0)]
kiem('mua vào: đủ 2 tháng, không cộng đôi sheet phần mềm + cổng, bỏ file công ty khác', tong('hdv'), [3, 6000000, 560000])
kiem('bán ra: chỉ hóa đơn bán ra', tong('hdr'), [2, 9000000, 900000])
kiem('ngày + tên + trạng thái giữ đúng', (h => [h.d, h.kh, h.so, h.ten, h.tt])(S.bk.hdr[1]), ['2026-01-06', 'C26TMM', '2', 'KHÁCH 2', 'Hóa đơn đã bị hủy'])
kiem('danh sách file đã đọc: mua vào ghi là mua vào', kq.file.filter(f => f.kind === 'hdv').length, 4)
kiem('cảnh báo file mang MST công ty khác', kq.canhBao.some(c => c.includes('9999000009') && c.includes('MST công ty khác')), true)

kiem('sao kê tên bắt đầu bằng số tài khoản 10 chữ số KHÔNG bị coi là của công ty khác', [kq.file.some(f => f.kind === 'sk' && f.ten.startsWith('1035689274')), kq.canhBao.some(c => c.includes('1035689274'))], [true, false])

console.log(hong ? `\n${hong} phép kiểm SAI` : '\nTất cả đạt.')
process.exit(hong ? 1 : 0)
