// Bảng ví dụ của docs/spec/no-thue.md mục 6 (anh duyệt 17/12/2026) — KHÔNG tự sửa cho xanh.
// Tên công ty là tên giả, số tiền là số tròn (bộ kiểm gốc dùng số của khách thật — không đưa vào repo).
// Kiểm QUY TẮC "khi nào cần tra nợ thuế" (lib/noThueLich.js).
//   node scripts/test-no-thue-lich.mjs
//
// Sai ở đây có hai kiểu, đều lặng lẽ: tra THỪA (gõ cửa cổng vô ích, nhân viên gõ captcha vô ích)
// hoặc tra THIẾU (công ty nộp xong nợ mà màn hình vẫn đỏ, hoặc nợ mới phát sinh không ai thấy).

import { canTraNo, tinhTrangNo, ngayGiaiQuyet, khopGiaHan, apCanTru, truMucI, conNoThat, cungMst, soDuocMst } from '../lib/noThueLich.js'

let hong = 0
const kiem = (ten, thucTe, mongDoi) => {
  const a = JSON.stringify(thucTe), b = JSON.stringify(mongDoi)
  const dat = a === b
  console.log(`  ${dat ? 'OK   ' : 'HỎNG '}${ten}${dat ? '' : `\n         ra ${a}\n         đáng lẽ ${b}`}`)
  if (!dat) hong++
}

const HOM_NAY = '2026-11-05'
const BAY_GIO = new Date('2026-11-05T03:00:00Z').getTime()     // 10h sáng giờ VN
const khoan = (hanNop, soTien, giaHan = false) => ({ phan: 'A', hanNop, soTien, giaHan })
const lan = (ngayGioUTC, muc2, conPhaiNop = muc2.reduce((t, k) => t + k.soTien, 0)) =>
  ({ checked_at: ngayGioUTC, ok: true, tong_con_phai_nop: conPhaiNop, muc2 })

console.log('Tình trạng nợ (tính lại theo hôm nay):')
kiem('chưa tra', tinhTrangNo(null, HOM_NAY).loai, 'chua_tra')
kiem('khoản hạn 02/11 — lúc tra chưa tới hạn, NAY đã quá hạn',
  tinhTrangNo(lan('2026-10-30T03:00:00Z', [khoan('2026-11-02', 100)]), HOM_NAY), { loai: 'qua_han', tongQuaHan: 100, hanGanNhat: null, tongChoHachToan: 0, tongChoBuTru: 0, tongBaoNop: 0 })
kiem('đúng ngày hạn vẫn chưa quá hạn', tinhTrangNo(lan('2026-11-01T03:00:00Z', [khoan('2026-11-05', 100)]), HOM_NAY).loai, 'chua_toi_han')
kiem('cổng tự ghi "gia hạn" → không tính quá hạn, tình trạng gia hạn',
  tinhTrangNo(lan('2026-10-30T03:00:00Z', [khoan('2026-10-01', 100, true)], 0), HOM_NAY).loai, 'gia_han')
kiem('Mục I còn nợ mà Mục II trống → vẫn theo dõi như quá hạn',
  tinhTrangNo(lan('2026-10-30T03:00:00Z', [], 500), HOM_NAY).loai, 'qua_han')


// Sửa 04/11/2026: cổng để khoản khách đã nộp qua ngân hàng ở "còn phải nộp" (nhóm IV. chờ xử lý) tới khi
// hạch toán — đã gặp ở nhiều công ty. Không được báo nợ quá hạn.
const nh = (hanNop, soTien, daNopNHTM) => ({ phan: 'A', nhom: 'IV', hanNop, soTien, daNopNHTM, giaHan: false })
kiem('khoản quá hạn đã nộp đủ NH → chờ hạch toán, không quá hạn',
  tinhTrangNo(lan('2026-11-02T03:00:00Z', [nh('2026-07-31', 74000000, 74000000)]), HOM_NAY),
  { loai: 'cho_hach_toan', tongQuaHan: 0, hanGanNhat: null, tongChoHachToan: 74000000, tongChoBuTru: 0, tongBaoNop: 0 })
kiem('Mẫu E: Q2 đã nộp NH + Q3 chưa nộp → quá hạn đúng phần chưa nộp',
  tinhTrangNo(lan('2026-11-02T03:00:00Z', [{ ...khoan('2026-11-02', 41000000), nhom: 'I', daNopNHTM: 0 }, nh('2026-07-31', 74000000, 74000000)]), HOM_NAY),
  { loai: 'qua_han', tongQuaHan: 41000000, hanGanNhat: null, tongChoHachToan: 74000000, tongChoBuTru: 0, tongBaoNop: 0 })
kiem('nộp NH một phần → quá hạn phần còn thiếu',
  tinhTrangNo(lan('2026-10-30T03:00:00Z', [{ ...khoan('2026-07-31', 152000000), nhom: 'I', daNopNHTM: 151000000 }]), HOM_NAY).tongQuaHan, 1000000)
kiem('chưa tới hạn + đã nộp NH → vẫn là chưa tới hạn',
  tinhTrangNo(lan('2026-11-01T03:00:00Z', [khoan('2026-11-20', 50), nh('2026-07-31', 10, 10)]), HOM_NAY).loai, 'chua_toi_han')
const choHT = lan('2026-11-03T03:00:00Z', [nh('2026-07-31', 10, 10)])
kiem('chờ hạch toán, tra 2 ngày trước → chưa tra lại',
  canTraNo({ lanOk: choHT, lanCuoi: choHT, homNay: HOM_NAY, bayGio: BAY_GIO }).can, false)
const choHT3 = lan('2026-11-02T03:00:00Z', [nh('2026-07-31', 10, 10)])
kiem('chờ hạch toán, tra 3 ngày trước → tra lại xem cổng đã gạch chưa',
  canTraNo({ lanOk: choHT3, lanCuoi: choHT3, homNay: HOM_NAY, bayGio: BAY_GIO }),
  { can: true, lyDo: 'Đã nộp qua ngân hàng — xem cơ quan thuế đã hạch toán chưa' })

console.log('')
console.log('Cần tra không:')
kiem('chưa tra lần nào → tra', canTraNo({ lanOk: null, lanCuoi: null, homNay: HOM_NAY, bayGio: BAY_GIO }).can, true)
kiem('lỗi 2 giờ trước → CHƯA thử lại',
  canTraNo({ lanOk: null, lanCuoi: { ok: false, checked_at: '2026-11-05T01:00:00Z' }, homNay: HOM_NAY, bayGio: BAY_GIO }).can, false)
kiem('lỗi 5 giờ trước → thử lại',
  canTraNo({ lanOk: null, lanCuoi: { ok: false, checked_at: '2026-11-04T22:00:00Z' }, homNay: HOM_NAY, bayGio: BAY_GIO }).can, true)

const noQuaHan = lan('2026-11-04T03:00:00Z', [khoan('2026-07-31', 100)])
kiem('nợ quá hạn, tra hôm qua → tra lại hôm nay',
  canTraNo({ lanOk: noQuaHan, lanCuoi: noQuaHan, homNay: HOM_NAY, bayGio: BAY_GIO }),
  { can: true, lyDo: 'Đang nợ thuế quá hạn — xem đã nộp chưa' })
const noQuaHanSang = lan('2026-11-05T01:30:00Z', [khoan('2026-07-31', 100)])     // 8h30 sáng nay
kiem('nợ quá hạn, sáng nay tra rồi → thôi (mỗi ngày một lần)',
  canTraNo({ lanOk: noQuaHanSang, lanCuoi: noQuaHanSang, homNay: HOM_NAY, bayGio: BAY_GIO }).can, false)
// 23h đêm 04/11 giờ VN = 16h UTC ngày 04/11 → vẫn là "hôm qua" theo giờ VN.
const traDem = lan('2026-11-04T16:00:00Z', [khoan('2026-07-31', 100)])
kiem('mốc ngày theo GIỜ VIỆT NAM, không theo giờ quốc tế',
  canTraNo({ lanOk: traDem, lanCuoi: traDem, homNay: HOM_NAY, bayGio: BAY_GIO }).can, true)

const chuaToi = lan('2026-11-01T03:00:00Z', [khoan('2026-11-20', 100)])
kiem('chỉ còn khoản chưa tới hạn → chưa cần tra',
  canTraNo({ lanOk: chuaToi, lanCuoi: chuaToi, homNay: HOM_NAY, bayGio: BAY_GIO }).can, false)

const khongNo = lan('2026-10-25T03:00:00Z', [])
kiem('không nợ, đã qua hạn nộp 02/11 từ lần tra → tra nợ mới',
  canTraNo({ lanOk: khongNo, lanCuoi: khongNo, cacHanNop: ['2026-10-20', '2026-11-02', '2026-11-20'], homNay: HOM_NAY, bayGio: BAY_GIO }),
  { can: true, lyDo: 'Đã qua hạn nộp 02/11 — tra nợ mới phát sinh' })
kiem('không nợ, hạn kế tiếp chưa tới → thôi',
  canTraNo({ lanOk: khongNo, lanCuoi: khongNo, cacHanNop: ['2026-10-20', '2026-11-20'], homNay: HOM_NAY, bayGio: BAY_GIO }).can, false)
const khongNoLau = lan('2026-10-01T03:00:00Z', [])
kiem('không nợ, 35 ngày không có hạn nào → vẫn tra (chậm nhất 30 ngày)',
  canTraNo({ lanOk: khongNoLau, lanCuoi: khongNoLau, cacHanNop: [], homNay: HOM_NAY, bayGio: BAY_GIO }).lyDo, '35 ngày chưa tra nợ thuế')

console.log('')
console.log('Đánh dấu gia hạn (nhân viên nhập):')
const kQ2 = { phan: 'A', idKhoan: 'ID-Q2', kyThue: '00/Q2/2026', maTieuMuc: '1701', hanNop: '2026-07-31', soTien: 117 }
const kQ3 = { phan: 'A', idKhoan: 'ID-Q3', kyThue: '00/Q3/2026', maTieuMuc: '1701', hanNop: '2026-11-02', soTien: 60 }
kiem('khớp theo ID khoản', khopGiaHan(kQ2, { id_khoan: 'ID-Q2', han_moi: '2026-12-31' }), true)
kiem('ID khác thì không khớp', khopGiaHan(kQ3, { id_khoan: 'ID-Q2', han_moi: '2026-12-31' }), false)
kiem('khớp theo kỳ + nhóm thuế', khopGiaHan(kQ2, { ky_thue: 'Q2/2026', nhom_thue: 'GTGT', han_moi: '2026-12-31' }), true)
kiem('đúng kỳ nhưng khác nhóm thuế → không', khopGiaHan(kQ2, { ky_thue: 'Q2/2026', nhom_thue: 'TNDN', han_moi: '2026-12-31' }), false)
kiem('kỳ, để trống nhóm = mọi loại', khopGiaHan(kQ2, { ky_thue: 'Q2/2026', nhom_thue: null, han_moi: '2026-12-31' }), true)

const coNo = lan('2026-11-04T03:00:00Z', [kQ2])          // Q2 hạn 31/07 → đang quá hạn
const giaHanCon = [{ id: 'g1', id_khoan: 'ID-Q2', han_moi: '2026-12-31' }]
kiem('quá hạn nhưng đã gia hạn tới 31/12 → tình trạng gia hạn, xem lại ngày 31/12',
  tinhTrangNo(coNo, HOM_NAY, giaHanCon), { loai: 'gia_han', tongQuaHan: 0, hanGanNhat: '2026-12-31', tongChoHachToan: 0, tongChoBuTru: 0, tongBaoNop: 0 })
kiem('đã gia hạn → KHÔNG tra lại hằng ngày',
  canTraNo({ lanOk: coNo, lanCuoi: coNo, giaHan: giaHanCon, homNay: HOM_NAY, bayGio: BAY_GIO }).can, false)
const giaHanHet = [{ id: 'g1', id_khoan: 'ID-Q2', han_moi: '2026-11-01' }]
kiem('qua ngày gia hạn mà khoản vẫn còn → quá hạn, nhắc lại', tinhTrangNo(coNo, HOM_NAY, giaHanHet).loai, 'qua_han')
kiem('… và tra lại hằng ngày',
  canTraNo({ lanOk: coNo, lanCuoi: coNo, giaHan: giaHanHet, homNay: HOM_NAY, bayGio: BAY_GIO }).can, true)
kiem('gia hạn một khoản, khoản khác vẫn quá hạn → vẫn quá hạn (chỉ tính khoản chưa gia hạn)',
  tinhTrangNo(lan('2026-11-04T03:00:00Z', [kQ2, { ...kQ3, idKhoan: 'ID-Q1', hanNop: '2026-05-04', soTien: 152 }]), HOM_NAY, giaHanCon),
  { loai: 'qua_han', tongQuaHan: 152, hanGanNhat: '2026-12-31', tongChoHachToan: 0, tongChoBuTru: 0, tongBaoNop: 0 })
kiem('hạn gia hạn nhập SỚM hơn hạn cổng → vô nghĩa, giữ hạn cổng',
  tinhTrangNo(lan('2026-11-01T03:00:00Z', [{ ...kQ3, hanNop: '2026-11-20' }]), HOM_NAY,
    [{ id: 'g2', id_khoan: 'ID-Q3', han_moi: '2026-11-10' }]), { loai: 'chua_toi_han', tongQuaHan: 0, hanGanNhat: '2026-11-20', tongChoHachToan: 0, tongChoBuTru: 0, tongBaoNop: 0 })

console.log('')
console.log('Đã giải quyết xong:')
kiem('nợ → hết nợ: ngày lần tra đầu tiên thấy hết',
  ngayGiaiQuyet([{ checked_at: 'a', tong_qua_han: 100 }, { checked_at: 'b', tong_qua_han: 0 }, { checked_at: 'c', tong_qua_han: 0 }]), 'b')
kiem('vẫn còn nợ → chưa', ngayGiaiQuyet([{ checked_at: 'a', tong_qua_han: 0 }, { checked_at: 'b', tong_qua_han: 50 }]), null)
kiem('chưa từng nợ → không gọi là "giải quyết"', ngayGiaiQuyet([{ checked_at: 'a', tong_qua_han: 0 }]), null)

console.log('\nCấn trừ nộp thừa (mẫu thật 06/11/2026):')
const A = (ky, tm, soTien, hanNop, daNopNHTM = 0, idKhoan = ky + tm) => ({ phan: 'A', nhom: 'I', kyThue: ky, maTieuMuc: tm, soTien, hanNop, daNopNHTM, idKhoan, giaHan: false })
const B = (tm, soTien) => ({ phan: 'B', maTieuMuc: tm, soTien, daNopNHTM: 0, giaHan: false })
const lanM = (muc2, conPhaiNop) => ({ checked_at: '2026-11-05T03:00:00Z', ok: true, tong_con_phai_nop: conPhaiNop, muc2 })
kiem('Mẫu A: phần B đúng bằng khoản → chờ bù trừ, hết quá hạn',
  tinhTrangNo(lanM([A('Q3', '1701', 57000000, '2026-11-02'), B('1701', 57000000)], 57000000), HOM_NAY),
  { loai: 'cho_bu_tru', tongQuaHan: 0, hanGanNhat: null, tongChoHachToan: 0, tongChoBuTru: 57000000, tongBaoNop: 0 })
kiem('Mẫu B: thừa nhiều hơn khoản → chờ bù trừ', tinhTrangNo(lanM([A('Q3', '1001', 3000000, '2026-11-02'), B('1001', 5000000)], 0), HOM_NAY).loai, 'cho_bu_tru')
kiem('thừa KHÁC tiểu mục không bù', tinhTrangNo(lanM([A('Q3', '1001', 100, '2026-11-02'), B('1052', 500)], 100), HOM_NAY).tongQuaHan, 100)
kiem('thừa thiếu → quá hạn đúng phần còn lại', tinhTrangNo(lanM([A('Q3', '1701', 100, '2026-11-02'), B('1701', 30)], 100), HOM_NAY).tongQuaHan, 70)
kiem('Mẫu C: phần B chính là tiền NHTM → không bù hai lần',
  tinhTrangNo(lanM([A('07', '1701', 164000000, '2026-08-20'), A('09', '1701', 2000000, '2026-10-20', 2000000), A('08', '1701', 20000000, '2026-09-21', 20000000), A('02', '1701', 44000000, '2026-03-20', 44000000), B('1701', 66000000)], 230000000), HOM_NAY).tongQuaHan, 164000000)
kiem('Mẫu D: phần B dư đúng phần NHTM còn thiếu của Q1',
  tinhTrangNo(lanM([A('Q1', '1701', 152000000, '2026-05-04', 151000000), A('Q2', '1701', 117000000, '2026-07-31'), A('Q3', '1701', 60000000, '2026-11-02'), B('1701', 151000000), B('1701', 1000000)], 329000000), HOM_NAY).tongQuaHan, 177000000)
kiem('bù khoản hạn sớm trước, thứ tự khoản giữ nguyên',
  apCanTru([A('Q3', '1701', 100, '2026-11-02'), A('Q1', '1701', 100, '2026-05-04'), B('1701', 120)], HOM_NAY).map(k => k.canTru), [20, 100])
const nhn = apCanTru([A('Q3', '1701', 240000000, '2026-11-02'), A('Q3', '1001', 53000000, '2026-11-02'), B('1701', 344000000)], HOM_NAY)
kiem('một công ty: Mục I GTGT đã bằng 0 → không trừ lấn sang TNCN',
  truMucI([{ maTieuMuc: '1701', conPhaiNop: 0 }, { maTieuMuc: '1001', conPhaiNop: 53000000 }], nhn).tong, 53000000)
kiem('Mục I trừ phần bù → chip đúng',
  truMucI([{ maTieuMuc: '1701', conPhaiNop: 57000000 }], apCanTru([A('Q3', '1701', 57000000, '2026-11-02'), B('1701', 57000000)], HOM_NAY)).theoLoai[0].choBuTru, 57000000)
const buTru = { ...lanM([A('Q3', '1701', 10, '2026-11-02'), B('1701', 10)], 10), checked_at: '2026-11-03T03:00:00Z' }
kiem('chờ bù trừ, tra 2 ngày trước → chưa tra lại', canTraNo({ lanOk: buTru, lanCuoi: buTru, homNay: HOM_NAY, bayGio: BAY_GIO }).can, false)
const buTru3 = { ...buTru, checked_at: '2026-11-02T03:00:00Z' }
kiem('chờ bù trừ, tra 3 ngày trước → tra lại', canTraNo({ lanOk: buTru3, lanCuoi: buTru3, homNay: HOM_NAY, bayGio: BAY_GIO }).can, true)

console.log('\nBáo đã nộp (hiệu lực 10 ngày kể từ ngày nộp):')
const mot = lanM([A('Q3', '1701', 100, '2026-11-02', 0, 'K1')], 100)
const dau = ngay => [{ id: 'd', id_khoan: 'K1', ngay_nop: ngay }]
kiem('còn hiệu lực → da_bao_nop, không quá hạn', tinhTrangNo(mot, HOM_NAY, [], dau('2026-11-04')),
  { loai: 'da_bao_nop', tongQuaHan: 0, hanGanNhat: null, tongChoHachToan: 0, tongChoBuTru: 0, tongBaoNop: 100 })
kiem('ngày thứ 10 vẫn còn hiệu lực', tinhTrangNo(mot, HOM_NAY, [], dau('2026-10-26')).loai, 'da_bao_nop')
kiem('quá 10 ngày → nợ trở lại', tinhTrangNo(mot, HOM_NAY, [], dau('2026-10-25')).tongQuaHan, 100)
kiem('dấu của khoản khác không áp', tinhTrangNo(mot, HOM_NAY, [], [{ id: 'd', id_khoan: 'K2', ngay_nop: '2026-11-04' }]).loai, 'qua_han')
kiem('lần tra TRƯỚC ngày nộp giữ nguyên số cũ', tinhTrangNo(mot, '2026-11-03', [], dau('2026-11-04')).loai, 'qua_han')
kiem('khoản báo nộp còn 0', conNoThat(apCanTru(mot.muc2, HOM_NAY, dau('2026-11-04'))[0]), 0)
kiem('báo nộp không ăn tiền nộp thừa', apCanTru([A('Q3', '1701', 100, '2026-11-02', 0, 'K1'), A('Q2', '1701', 40, '2026-07-31', 0, 'K2'), B('1701', 40)], HOM_NAY, dau('2026-11-04')).map(k => k.canTru), [0, 40])

console.log('\nĐúng công ty:')
kiem('cùng MST', cungMst('0100000002', '0100000002'), true)
kiem('khác MST', cungMst('0100000003', '0100000002'), false)
kiem('chi nhánh cùng gốc', cungMst('0100000002-001', ' 0100000002 '), true)
kiem('cổng không ghi MST → không kết luận', cungMst(null, '0100000002'), true)
kiem('hộ kinh doanh lưu CCCD 12 số, cổng trả MST 10 số → không so được, vẫn lưu (Savitax thêm)', [cungMst('8000000001', '079000000001'), soDuocMst('8000000001', '079000000001')], [true, false])
kiem('hai MST 10 số thì so được', soDuocMst('0100000003', '0100000002'), true)

console.log(hong === 0 ? '\nTẤT CẢ ĐỀU ĐẠT.' : `\nCÓ ${hong} MỤC HỎNG.`)
process.exit(hong === 0 ? 0 : 1)
