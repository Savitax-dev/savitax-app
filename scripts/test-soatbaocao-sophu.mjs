// Bộ kiểm sổ phụ MISA của Soát xét năm (lib/soatbaocao/soPhuNam.js) — dữ liệu GIẢ, bố cục chép từ file MISA thật năm 2025.
//   node scripts/test-soatbaocao-sophu.mjs
import { tachSoPhu, gopSoPhu, kiemSoPhu } from '../lib/soatbaocao/soPhuNam.js'

let loi = 0
const kiem = (dk, ten) => { if (dk) console.log('  ✓', ten); else { loi++; console.log('  ✗', ten) } }
const dau = (tieuDe, nam = 2025) => [['CÔNG TY MẪU'], ['Địa chỉ'], ['MST 9999999999'], [], [tieuDe], [`Năm ${nam}`], []]

// 1. Sổ theo dõi CCDC (1 tầng tên cột)
const soCcdc = { name: 'S', rows: [...dau('SỔ THEO DÕI CÔNG CỤ DỤNG CỤ'),
  ['Mã CCDC', 'Tên CCDC', 'Loại CCDC', 'Lý do ghi tăng', 'Ngày ghi tăng', 'Số CT ghi tăng', 'Số kỳ phân bổ', 'Số kỳ PB còn lại', 'ĐVT', 'SL ghi tăng', 'Lũy kế SL đã giảm', 'SL còn lại', 'Giá trị CCDC', 'Giá trị PB hàng kỳ', 'Phân bổ trong kỳ', 'Lũy kế đã PB', 'Giá trị còn lại', 'TK chờ phân bổ'],
  ['CC1', 'Phần mềm', '', '', '12/04/2024', 'GT1', '12.00', '0.00', 'Gói', '1.00', '0.00', '1.00', '2,400,000', '200,000', '800,000', '2,400,000', '0', '242'],
  ['CC2', 'Máy tính', '', '', '21/04/2025', 'GT2', '48.00', '40.00', 'Bộ', '1.00', '0.00', '1.00', '36,000,000', '750,000', '6,000,000', '6,000,000', '30,000,000', '242'],
  ['Tổng cộng', '', '', '', '', '', '', '', '', '2.00', '0.00', '2.00', '38,400,000', '950,000', '6,800,000', '8,400,000', '30,000,000', ''],
] }
const a = tachSoPhu(soCcdc)
kiem(a?.loai === 'ccdc_so' && a.nam === 2025 && a.muc.length === 2, 'Sổ CCDC: nhận loại, năm, 2 dòng (bỏ Tổng cộng)')
kiem(a.muc[1].conLai === 30e6 && a.muc[1].pbKy === 6e6 && a.muc[1].ky === 48 && a.muc[1].tk === '242', 'Sổ CCDC: giá trị còn lại, phân bổ trong kỳ, số kỳ, TK')
kiem(a.muc[1].ngay?.getFullYear() === 2025 && a.muc[1].ngay.getMonth() === 3, 'Sổ CCDC: ngày dd/mm/yyyy')

// 2. Bảng tính phân bổ chi phí trả trước (2 tầng: "Phân bổ trong kỳ" › "Số tiền PB trong kỳ")
const cptt = { name: 'S', rows: [...dau('BẢNG TÍNH PHÂN BỔ CHI PHÍ TRẢ TRƯỚC'),
  ['Mã chi phí trả trước', 'Tên chi phí trả trước', 'Ngày ghi nhận', 'Số kỳ phân bổ', 'Số kỳ PB còn lại', 'Số tiền', 'Phân bổ trong kỳ', '', '', 'Lũy kế đã PB', 'Số tiền còn lại', 'TK chờ phân bổ'],
  ['', '', '', '', '', '', 'Đối tượng phân bổ', 'TK chi phí', 'Số tiền PB trong kỳ', '', '', ''],
  ['THUEVP', 'Thuê văn phòng', '15/07/2025', '6', '0', '3,600,000', 'VP', '6427', '3,000,000', '3,000,000', '600,000', '242'],
  ['Tổng cộng', '', '', '6', '0', '3,600,000', '', '', '3,000,000', '3,000,000', '600,000', ''],
] }
const b = tachSoPhu(cptt)
kiem(b?.loai === 'cptt_pb' && b.muc.length === 1 && b.muc[0].pbKy === 3e6 && b.muc[0].conLai === 6e5 && b.muc[0].giaTri === 3.6e6, 'CPTT: cột 2 tầng "Phân bổ trong kỳ › Số tiền"')

// 3. Bảng tổng hợp phân bổ CCDC (12 cột tháng + Tổng, không có TK)
const thCols = ['Mã CCDC', 'Tên CCDC', 'Số tiền phân bổ từng tháng', ...Array(12).fill(''), 'Đơn vị tính', 'Số lượng', 'Giá trị CCDC', 'Số kỳ phân bổ (tháng)', 'Lũy kế đã phân bổ', 'Giá trị còn lại', 'Số kỳ phân bổ còn lại']
const thCon = ['', '', ...Array.from({ length: 12 }, (_, i) => `Tháng ${i + 1}`), 'Tổng', '', '', '', '', '', '', '']
const thang = arr => arr.map(v => String(v))
const ccdcTh = { name: 'S', rows: [...dau('BẢNG TỔNG HỢP TÌNH HÌNH PHÂN BỔ CÔNG CỤ DỤNG CỤ'), thCols, thCon,
  ['CC9', 'Tủ', ...thang([100, 100, 100, 100, 0, 100, 100, 100, 100, 100, 100, 100]), '1100', 'Cái', '1', '2400', '24', '2400', '0', '0'],
  ['Tổng cộng', '', ...thang([100, 100, 100, 100, 0, 100, 100, 100, 100, 100, 100, 100]), '1100', '', '1', '2400', '', '2400', '0', ''],
] }
const c = tachSoPhu(ccdcTh)
kiem(c?.loai === 'ccdc_th' && c.coThang && c.muc[0].thang[5] === 0 && c.muc[0].thang[6] === 100 && c.muc[0].pbKy === 1100, 'Tổng hợp CCDC: 12 cột tháng + cột Tổng làm phân bổ trong kỳ')

// 4. Sổ TSCĐ
const ts = { name: 'S', rows: [...dau('SỔ TÀI SẢN CỐ ĐỊNH'),
  ['Mã TSCĐ', 'Tên TSCĐ', 'Loại TSCĐ', 'Đơn vị sử dụng', 'Ngày ghi tăng', 'Số CT ghi tăng', 'Ngày bắt đầu tính KH', 'Thời gian SD (tháng)', 'Thời gian SD còn lại (tháng)', 'Nguyên giá', 'Giá trị tính KH', 'Hao mòn trong kỳ', 'Hao mòn lũy kế', 'Giá trị còn lại', 'Giá trị KH tháng', 'TK nguyên giá', 'TK khấu hao'],
  ['TS1', 'Máy cuộn sợi', 'Máy móc', 'QL', '12/07/2025', 'GT1', '12/07/2025', '60', '54', '120,000,000', '120,000,000', '12,000,000', '12,000,000', '108,000,000', '2,000,000', '2112', '2141'],
  ['TS2', 'Xe ô tô con Toyota 7 chỗ', 'Phương tiện', 'QL', '01/03/2024', 'GT2', '01/03/2024', '120', '100', '2,000,000,000', '2,000,000,000', '200,000,000', '400,000,000', '1,600,000,000', '16,666,667', '2113', '2141'],
  ['TS3', 'Máy in', 'TB', 'QL', '05/05/2025', 'GT3', '05/05/2025', '36', '30', '25,000,000', '25,000,000', '5,000,000', '5,000,000', '20,000,000', '694,444', '2112', '2141'],
  ['Tổng cộng', '', '', '', '', '', '', '', '', '2,145,000,000', '', '217,000,000', '417,000,000', '', '', '', ''],
] }
const d = tachSoPhu(ts)
kiem(d?.loai === 'tscd_so' && d.muc.length === 3 && d.coLuyKe && d.muc[0].nguyenGia === 120e6 && d.muc[0].tkNg === '2112', 'Sổ TSCĐ: nguyên giá, hao mòn, TK')

// 5. Sổ chi tiết bán hàng
const bhCols = ['Ngày hạch toán', 'Ngày chứng từ', 'Số chứng từ', 'Ngày hóa đơn', 'Số hóa đơn', 'Diễn giải chung', 'Diễn giải', 'Mã khách hàng', 'Tên khách hàng', 'Mã hàng', 'Tên hàng', 'ĐVT', 'Tổng số lượng bán', 'Đơn giá', 'Doanh số bán', 'Chiết khấu', 'Tổng số lượng trả lại', 'Giá trị trả lại', 'Giá trị giảm giá', 'Giá vốn']
const bh = { name: 'S', rows: [...dau('SỔ CHI TIẾT BÁN HÀNG'), bhCols,
  ['11/06/2025', '11/06/2025', 'BH1', '11/06/2025', '1', '', '', 'KH1', 'Khách 1', 'A', 'Dầu gội', 'Chai', '10', '100', '1,000,000', '0', '0', '0', '0', '900,000'],
  ['12/06/2025', '12/06/2025', 'BH2', '12/06/2025', '2', '', '', 'KH1', 'Khách 1', 'B', 'Sữa tắm', 'Chai', '10', '100', '500,000', '0', '0', '0', '0', '0'],
  ['13/06/2025', '13/06/2025', 'BH3', '13/06/2025', '3', '', '', 'KH2', 'Khách 2', 'C', 'Phí vận chuyển', 'Chuyến', '1', '100', '200,000', '0', '0', '0', '0', '0'],
  ['14/06/2025', '14/06/2025', 'BH4', '14/06/2025', '4', '', '', 'KH2', 'Khách 2', 'D', 'Lăn khử mùi', 'Chai', '1', '100', '300,000', '0', '0', '0', '0', '450,000'],
  ['Tổng cộng', '', '', '', '', '', '', '', '', '', '', '', '22', '', '2,000,000', '0', '0', '0', '0', '1,350,000'],
] }
const e = tachSoPhu(bh)
kiem(e?.loai === 'ban_hang' && e.muc.length === 4 && e.coGiaVon, 'Sổ chi tiết bán hàng: 4 dòng, có giá vốn')

// 6. Lãi lỗ công trình (2 tầng "Chi phí phát sinh" › "Cộng")
const ct = { name: 'S', rows: [...dau('BÁO CÁO TỔNG HỢP LÃI LỖ THEO CÔNG TRÌNH'),
  ['Mã công trình', 'Tên công trình', 'Doanh thu', 'Giảm trừ doanh thu', 'Doanh thu thuần', 'Dở dang đầu kỳ', 'Chi phí phát sinh', '', '', '', '', 'Khoản giảm giá thành', 'Dở dang cuối kỳ', 'Giá vốn hàng bán', 'Chi phí bán hàng', 'Chi phí quản lý', 'Chi phí khác', 'Lãi/Lỗ', 'Tỷ suất lợi nhuận/Doanh thu'],
  ['', '', '', '', '', '', 'NVL trực tiếp', 'Nhân công trực tiếp', 'Chi phí máy thi công', 'Chi phí chung', 'Cộng', '', '', '', '', '', '', '', ''],
  ['CT1', 'Công trình 1', '100', '0', '100', '0', '0', '40', '0', '50', '90', '0', '0', '90', '0', '0', '0', '10', '10'],
  ['CT2', 'Công trình 2', '0', '0', '0', '500', '0', '0', '0', '0', '0', '0', '500', '0', '0', '0', '0', '0', '0'],
  ['CT3', 'Công trình 3', '200', '0', '200', '0', '0', '30', '0', '30', '60', '0', '60', '0', '0', '0', '0', '200', '100'],
  ['Tổng cộng', '', '300', '0', '300', '500', '0', '70', '0', '80', '150', '0', '560', '90', '0', '0', '0', '210', ''],
] }
const f = tachSoPhu(ct)
kiem(f?.loai === 'cong_trinh' && f.muc.length === 3 && f.muc[0].cp === 90 && f.muc[2].ddCuoi === 60, 'Lãi lỗ công trình: chi phí = cột "Cộng", dở dang cuối kỳ')

const gtBangT = th => ({ name: 'S', rows: [['C'], ['D'], ['M'], [], ['BẢNG TÍNH GIÁ THÀNH'], [`Kỳ tính giá thành: Kỳ tính giá thành từ ngày 01/${String(th).padStart(2, '0')}/2025 đến ngày 28/${String(th).padStart(2, '0')}/2025`], [],
  ['Mã thành phẩm', 'Tên thành phẩm', 'Tên Đối tượng THCP', 'Giá thành', '', '', 'Số lượng thành phẩm', 'Giá thành đơn vị'], ['', '', '', 'NVL trực tiếp', 'Chi phí khác', 'Tổng', '', ''],
  ['SP', 'Hàng', 'Hàng', '0', '0', '0', '0', '0'], ['Tổng cộng', '', '', '0', '0', '0', '0', '']] })
// 7. Gộp: file "(1)" trùng nội dung bỏ, sổ bán hàng chia 2 file nối lại
const sp = gopSoPhu([a, tachSoPhu(soCcdc), b, d, e, { ...tachSoPhu(bh), dau: 'khac', muc: [e.muc[0]] }, f])
kiem(sp[2025].ccdc_so.soFile === 1, 'Gộp: file trùng nội dung chỉ tính một lần')
kiem(sp[2025].ban_hang.muc.length === 4, 'Gộp: file chép một phần sổ bán hàng (công văn giải trình) không cộng thêm')
const doiSo = { ...e, dau: 'doiSo', muc: e.muc.slice(0, 3).map(m => ({ ...m, so: m.so + 'X' })) }
kiem(gopSoPhu([e, doiSo])[2025].ban_hang.muc.length === 4, 'Gộp: bản chép một phần mang số chứng từ khác (đánh số lại) vẫn nhận là trùng')
const thang7 = m => ({ ...m, ngay: new Date(2025, 6, m.ngay.getDate(), 12) })
const t6 = { ...e, dau: 't6', muc: e.muc.slice(0, 2) }, t7 = { ...e, dau: 't7', muc: e.muc.slice(2).map(thang7) }
kiem(gopSoPhu([t6, t7])[2025].ban_hang.muc.length === 4, 'Gộp: sổ bán hàng chia 2 file (tháng 6, tháng 7) nối đủ dòng')
const trung = { ...e, dau: 'trung', muc: [...e.muc, e.muc[0]] }
kiem(gopSoPhu([trung])[2025].ban_hang.muc.length === 5, 'Gộp: 2 dòng giống hệt trong cùng một file vẫn giữ cả hai')
const giaiTrinh = { ...e, dau: 'gt', muc: [e.muc[0], { ...e.muc[1], ds: e.muc[1].ds + 3600000 }] }
kiem(gopSoPhu([e, giaiTrinh])[2025].ban_hang.muc.reduce((x, m) => x + m.ds, 0) === 2000000, 'Gộp: bản chép một phần có dòng khác số (HOÀNG TIẾN) — tháng đó lấy sổ đủ dòng, không lọt 3,6 triệu')
const gtT7 = { ...tachSoPhu(gtBangT(7)) }, gtT8 = { ...tachSoPhu(gtBangT(8)) }
kiem(gtT7.dau !== gtT8.dau && gopSoPhu([gtT7, gtT8])[2025].gia_thanh.thangKy.join() === '7,8', 'Gộp: giá thành tháng 7, 8 cùng dòng tổng vẫn là 2 kỳ (VKP)')

// 8. Đối chiếu với bảng cân đối
const tb = [
  { tk: '242', dnd: 0, dcd: 0, psn: 0, psc: 9_800_000, dnc: 30_600_000, dcc: 0 },
  { tk: '2112', dnd: 0, dcd: 0, psn: 0, psc: 0, dnc: 145_000_000, dcc: 0 },
  { tk: '2113', dnd: 0, dcd: 0, psn: 0, psc: 0, dnc: 2_000_000_000, dcc: 0 },
  { tk: '2141', dnd: 0, dcd: 0, psn: 0, psc: 217_000_000, dnc: 0, dcc: 400_000_000 },
  { tk: '5111', dnd: 0, dcd: 0, psn: 2_000_000, psc: 2_000_000, dnc: 0, dcc: 0 },
  { tk: '632', dnd: 0, dcd: 0, psn: 1_350_000, psc: 1_350_000, dnc: 0, dcc: 0 },
  { tk: '154', dnd: 0, dcd: 0, psn: 150, psc: 90, dnc: 560, dcc: 0 },
  { tk: '141', dnd: 0, dcd: 0, psn: 0, psc: 0, dnc: 5_000_000, dcc: 0 },
]
const sp2 = gopSoPhu([a, b, d, e, f])[2025]
const k = kiemSoPhu(sp2, tb, 2025)
const rc = ma => k.RC.find(r => r.code === ma), rk = ma => k.Rk.find(r => r.code === ma)
kiem(rc('CCDC_242_DU')?.a === 30_600_000 && rc('CCDC_242_DU').st === 'ok', 'Mục 12: giá trị còn lại CCDC + CPTT = dư Nợ 242')
kiem(rc('CCDC_242_PB')?.a === 9_800_000 && rc('CCDC_242_PB').st === 'ok', 'Mục 12: phân bổ trong năm = phát sinh Có 242')
kiem(rk('CCDC_36T')?.items.length === 1, 'Mục 12: CCDC phân bổ 48 kỳ (> 36) bị nêu')
kiem(rk('CCDC_30TR')?.items.length === 1, 'Mục 12: CCDC ghi tăng trong năm ≥ 30 triệu bị nêu')
kiem(rc('TSCD_NG')?.st === 'ok' && rc('TSCD_NG').a === 2_145_000_000, 'Mục 13: nguyên giá = dư Nợ 211')
kiem(rc('TSCD_HM')?.a === 417_000_000 && rc('TSCD_HM').st === 'fail', 'Mục 13: hao mòn lũy kế ≠ dư Có 214 → báo chênh')
kiem(rc('TSCD_GTCL')?.a === 1_728_000_000 && rc('TSCD_GTCL').b === 1_745_000_000 && rc('TSCD_GTCL').st === 'fail', 'Mục 13 (đề xuất ISO): giá trị còn lại sổ TSCĐ ↔ dư 211 − dư Có 214')
kiem(rc('TSCD_KH')?.st === 'ok', 'Mục 13: khấu hao trong năm = phát sinh Có 214')
kiem(rk('TSCD_30TR')?.items.length === 1 && rk('TSCD_30TR').items[0].so === 'TS3', 'Mục 13: TSCĐ < 30 triệu ghi tăng trong năm bị nêu')
kiem(rk('TSCD_OTO')?.amt === 400_000_000, 'Mục 13: ô tô con > 1,6 tỷ — phần vượt 400 triệu')
kiem(rc('BH_511')?.st === 'ok' && rc('BH_632')?.st === 'ok', 'Mục 10: sổ bán hàng = PS Có 511, giá vốn = PS Nợ 632')
kiem(rk('BH_KHONG_GV')?.items.length === 1 && rk('BH_KHONG_GV').items[0].so === 'BH2', 'Mục 10: hàng hóa không giá vốn (bỏ qua dịch vụ ĐVT "Chuyến")')
kiem(rk('BH_LO')?.items[0]?.so === 'D', 'Mục 10: mặt hàng bán dưới giá vốn')
kiem(rc('CT_154')?.st === 'ok', 'Mục 11: dở dang cuối kỳ công trình = dư Nợ 154')
kiem(rk('CT_DT_DD')?.items[0]?.so === 'CT3', 'Mục 11: công trình có doanh thu còn dở dang')
kiem(rk('CT_TREO')?.items[0]?.so === 'CT2', 'Mục 11: công trình dở dang không phát sinh trong năm')
kiem(rk('DU_141')?.amt === 5_000_000, 'Mục 5: tạm ứng 141 còn dư')
const k3 = kiemSoPhu(gopSoPhu([a, c])[2025], tb, 2025)
kiem(k3.Rk.find(r => r.code === 'CCDC_THANG')?.t.includes('Tháng 5'), 'Mục 12: tháng 5 trống giữa hai tháng có phân bổ (lấy từ bảng tổng hợp dù đã có sổ CCDC)')
kiem(!k.Rk.some(r => r.code === 'THIEU_CPTT'), 'Không nhắc thiếu bảng CPTT khi đã có')
// Bảng tính giá thành từng quý — thiếu kỳ (VU NGUYEN 2025: có Q1, Q3, Q4)
const gtBang = (tu, den, sp, sl) => ({ name: 'S', rows: [['C'], ['D'], ['M'], [], ['BẢNG TÍNH GIÁ THÀNH'], [`Kỳ tính giá thành: Kỳ tính giá thành từ ngày ${tu} đến ngày ${den}`], [],
  ['Mã thành phẩm', 'Tên thành phẩm', 'Tên Đối tượng THCP', 'Giá thành', '', '', 'Số lượng thành phẩm', 'Giá thành đơn vị'],
  ['', '', '', 'NVL trực tiếp', 'Chi phí khác', 'Tổng', '', ''],
  [sp, 'Vải nỉ', 'Vải nỉ', '1,000', '0', '1,000', String(sl), '1'],
  ['Tổng cộng', '', '', '1,000', '0', '1,000', String(sl), '']] })
const q1 = tachSoPhu(gtBang('01/01/2025', '31/03/2025', 'V1', 10)), q3 = tachSoPhu(gtBang('01/07/2025', '30/09/2025', 'V1', 30)), q4 = tachSoPhu(gtBang('01/10/2025', '31/12/2025', 'V1', 40))
kiem(q1?.loai === 'gia_thanh' && q1.nam === 2025 && q1.thangKy.join() === '1,2,3' && q1.muc[0].tong === 1000, 'Giá thành: đọc kỳ "từ ngày … đến ngày …" ra tháng 1–3, tổng giá thành')
const kGt = kiemSoPhu(gopSoPhu([q1, q3, q4])[2025], tb, 2025).Rk.find(r => r.code === 'GT_THIEU_KY')
kiem(kGt?.t === 'Bảng tính giá thành thiếu kỳ: quý 2', 'Giá thành: có quý 1, 3, 4 → báo thiếu quý 2')
kiem(!kiemSoPhu(gopSoPhu([q3, q4])[2025], tb, 2025).Rk.some(r => r.code === 'GT_THIEU_KY'), 'Giá thành: bắt đầu sản xuất từ quý 3 → không báo thiếu quý 1, 2')
kiem(kiemSoPhu(gopSoPhu([q1, q3])[2025], tb, 2025).Rk.find(r => r.code === 'GT_THIEU_KY')?.t.endsWith('quý 2, 4'), 'Giá thành: thiếu cả quý cuối năm → báo quý 2, 4')
kiem(kiemSoPhu(sp2, [], 2025).RC.length === 0, 'Không có bảng cân đối thì không đối chiếu')

console.log(loi ? `\n✗ ${loi} bài sai` : '\n✓ Tất cả bài đều đúng')
process.exit(loi ? 1 : 0)
