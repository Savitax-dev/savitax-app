// Bảng ví dụ docs/spec/kiem-tra-du-lieu-cuoi-nam-qt09.md mục 9.7 (anh duyệt 18/12/2026) — KHÔNG tự sửa cho xanh.
//   node scripts/test-kiem-tra-tu-dong.mjs
// Dữ liệu giả, dựng thẳng khuôn bộ máy Soát xét năm trả (C.Rk, C.RC, S.tb, S.bk) — không đọc file nào.
import { chamTuDong, apKetQuaApp, chuanHoaKetQuaApp, soDoiChung, ghiChuApp, tkCua } from '../lib/kiemTraTuDong.js'
import { taoBoMay } from '../lib/soatbaocao/boMay.js'

let hong = 0
const kiem = (ten, thucTe, mongDoi) => {
  const a = JSON.stringify(thucTe), b = JSON.stringify(mongDoi), dat = a === b
  console.log(`  ${dat ? 'OK   ' : 'HỎNG '}${ten}${dat ? '' : `\n         ra ${a}\n         đáng lẽ ${b}`}`)
  if (!dat) hong++
}
const tk = (ma, o = {}) => ({ tk: ma, ten: '', dnd: 0, dcd: 0, psn: 0, psc: 0, dnc: 0, dcc: 0, ...o })
const NAM = 2026
const TB = [tk('111', { dnd: 50, psn: 900, psc: 800, dnc: 150 }), tk('112', { dnc: 500, psn: 1 }), tk('131', { dnc: 10, psn: 10 }), tk('331', { dcc: 20, psc: 20 }),
  tk('334', { psc: 100, psn: 100 }), tk('4211', { dcd: 300, dcc: 400 }), tk('4212', { dcd: 100, psn: 100 }), tk('511', { psc: 1000, psn: 1000 }), tk('642', { psn: 200, psc: 200 })]
const nkc = (o) => ({ d: '2026-03-05', so: 'PC1', dg: '', tk: '', du: '', n: 0, c: 0, dt: '', ...o })
const KC = nkc({ d: '2026-01-01', dg: 'Kết chuyển lãi năm trước', tk: '4212', du: '4211', n: 100 })
const S0 = (them = {}) => ({ tb: TB, tk: [{ ky: 'Q4/2026' }], years: { 2025: { tb: [tk('4211', { dcc: 300 })] } },
  bk: { nkc: [KC], quy: [nkc({ tk: '1111', du: '131', n: 5 })], tgnh: [], sk: [], cn131: [], cn331: [], nxt: [], gt: [], hdv: [], luong: [], ...them.bk }, ...them.goc })
const C0 = (Rk = [], RC = []) => ({ Rk, RC, C: [] })
const cham = (S, C = C0(), soPhu = {}) => chamTuDong({ C, S, soPhu, nam: NAM })
const LUC = '2026-12-18T03:00:00Z', NV = { luc: LUC, ai: 'nv1', ten: 'Nhân viên A' }
const ap = (cu, kq) => apKetQuaApp(cu, kq, NV).muc

console.log('Chấm từng mục (9.7):')
let r = cham(S0())
kiem('V1 đủ sổ quỹ, không cảnh báo → mục 3 Đạt', r[3], { kq: 'dat' })
kiem('   ghi vào bảng: Đạt, ghi chú "App kiểm …: 0 cảnh báo", người chấm App', [ap({}, r)[3].tt, ap({}, r)[3].ghiChu, ap({}, r)[3].ten, ap({}, r)[3].boiApp], ['dat', 'App kiểm 18/12 10:00: 0 cảnh báo', 'App · Nhân viên A', true])
r = cham(S0(), C0([{ code: 'QUY_AM', sev: 'NT', t: 'Quỹ tiền mặt âm 2 ngày', cat: 'so' }]))
kiem('V2 sổ quỹ âm 2 ngày → mục 3 có cảnh báo', r[3], { kq: 'canh_bao', n: 1, phep: ['Quỹ tiền mặt âm 2 ngày'] })
kiem('   ghi vào bảng: Không đạt', [ap({}, r)[3].tt, ap({}, r)[3].ghiChu], ['khong_dat', 'App kiểm 18/12 10:00: 1 cảnh báo — Quỹ tiền mặt âm 2 ngày'])
r = cham(S0({ bk: { nkc: [], quy: [] } }))
kiem('V3 không có sổ quỹ lẫn nhật ký chung → mục 3 thiếu báo cáo, giữ Chưa kiểm', [r[3], ap({}, r)[3].tt, ap({}, r)[3].ghiChu],
  [{ kq: 'thieu', thieu: ['Sổ quỹ tiền mặt (hoặc Sổ nhật ký chung)'] }, 'chua', 'Thiếu: Sổ quỹ tiền mặt (hoặc Sổ nhật ký chung)'])
r = cham(S0())
kiem('V4 bảng cân đối không có TK 152–156 → mục 9 Không áp dụng', [r[9], ap({}, r)[9].tt, ap({}, r)[9].ghiChu], [{ kq: 'kad', lyDo: 'không có TK 152 – 156' }, 'kad', 'App: bảng cân đối không có TK 152 – 156'])
r = cham({ ...S0(), tb: [...TB, tk('141', { dnc: 3000000, psn: 3000000 })] })
kiem('V5 141 còn dư → mục 5 Đang xử lý, còn phần kiểm tay', [r[5].kq, /người nhận phải có tên trên bảng lương/.test(r[5].conTay), ap({}, r)[5].tt], ['phan', true, 'dang_xl'])
{
  const nguoi = { 3: { tt: 'dat', ghiChu: 'Đã đối chiếu biên bản kiểm kê quỹ', ai: 'nv1', ten: 'Nhân viên A', luc: '2026-12-10T00:00:00Z' } }
  const co = cham(S0(), C0([{ code: 'QUY_AM', t: 'Quỹ tiền mặt âm 1 ngày' }]))
  const m = ap(nguoi, co)[3]
  kiem('V6 người đã chốt Đạt tay, đọc lại ra 1 cảnh báo → Không đạt, GIỮ ghi chú cũ + dòng app',
    [m.tt, m.ghiChu], ['khong_dat', 'Đã đối chiếu biên bản kiểm kê quỹ · App kiểm 18/12 10:00: 1 cảnh báo — Quỹ tiền mặt âm 1 ngày'])
  const sach = ap(nguoi, cham(S0()))[3]
  kiem('   người đã chốt Đạt tay, đọc lại 0 cảnh báo → giữ nguyên của người, chỉ gắn kết quả app', [sach.tt, sach.ghiChu, sach.ten, sach.app.kq], ['dat', 'Đã đối chiếu biên bản kiểm kê quỹ', 'Nhân viên A', 'dat'])
}
r = cham(S0())
kiem('V7 mục 20 → app không đụng', [r[20], ap({ 20: { tt: 'dang_xl', ghiChu: 'x' } }, r)[20]], [{ kq: 'tay' }, { tt: 'dang_xl', ghiChu: 'x' }])

console.log('\nCác mục khác:')
kiem('mục 2: có bút toán kết chuyển 4212 → 4211 đúng số, đầu năm khớp → Đạt', cham(S0())[2], { kq: 'dat' })
kiem('mục 2: thiếu bút toán kết chuyển → cảnh báo', cham(S0({ bk: { nkc: [nkc({ tk: '642', du: '111', n: 1 })] } }))[2].kq, 'canh_bao')
kiem('mục 2: không có bảng cân đối năm trước → thiếu báo cáo', cham({ ...S0(), years: {} })[2], { kq: 'thieu', thieu: ['Bảng cân đối tài khoản năm trước'] })
kiem('mục 1: còn bút toán môn bài năm 2026 → cảnh báo', cham(S0({ bk: { nkc: [KC, nkc({ dg: 'Nộp lệ phí môn bài 2026', tk: '6425', du: '3339', n: 2000000 })] } }))[1].kq, 'canh_bao')
kiem('mục 1: năm 2025 (luật cũ) → làm tay', chamTuDong({ C: C0(), S: S0(), soPhu: {}, nam: 2025 })[1], { kq: 'tay' })
kiem('mục 4: có 112 nhưng không có sao kê Excel → thiếu', cham(S0())[4].thieu, ['Sao kê ngân hàng (file Excel)'])
kiem('mục 7: thiếu tổng hợp công nợ phải trả → thiếu', cham(S0())[7], { kq: 'thieu', thieu: ['Tổng hợp công nợ phải trả'] })
kiem('mục 8: 244 dư Có → cảnh báo sai bên', cham({ ...S0(), tb: [...TB, tk('244', { dcc: 5 })] })[8].kq, 'canh_bao')
kiem('mục 12: có 242 mà chưa có sổ CCDC → thiếu', cham({ ...S0(), tb: [...TB, tk('242', { dnc: 9 })] })[12], { kq: 'thieu', thieu: ['Sổ theo dõi CCDC / Bảng phân bổ CCDC, chi phí trả trước'] })
kiem('mục 12: có sổ CCDC, lệch 242 → cảnh báo', cham({ ...S0(), tb: [...TB, tk('242', { dnc: 9 })] }, C0([], [{ code: 'CCDC_242_DU', n: 'Giá trị còn lại (CCDC) ↔ dư Nợ 242 cuối năm', st: 'fail' }]), { ccdc_so: {} })[12].kq, 'canh_bao')
kiem('mục 14: lệch nhỏ do làm tròn (st round) KHÔNG tính cảnh báo', cham(S0(), C0([], [{ code: 'LK_CT22', n: '[22] ↔ [43]', st: 'round' }]))[14], { kq: 'dat' })
kiem('mục 17: không vay, không 635 → Không áp dụng', cham(S0())[17].kq, 'kad')
kiem('mục 15: bảng lương thiếu → thiếu', cham(S0())[15], { kq: 'thieu', thieu: ['Bảng lương'] })
kiem('tkCua: không cộng đôi cha + con', tkCua([tk('111', { dnc: 5 }), tk('1111', { dnc: 5 })], '111').dnc, 5)
kiem('tkCua: không có dòng cha thì cộng các dòng con', tkCua([tk('3411', { dcc: 5 }), tk('3412', { dcc: 7 })], '341').dcc, 12)

console.log('\nGhi vào bảng / trưởng phòng chấp nhận / Ban ISO:')
{
  const co2 = cham(S0(), C0([{ code: 'QUY_AM', t: 'Quỹ tiền mặt âm 2 ngày' }]))
  let muc = ap({}, co2)
  muc[3] = { ...muc[3], tt: 'dat', ghiChu: 'TP chấp nhận dù app còn 1 cảnh báo: ghi lệch ngày', boiApp: false, chapNhan: { n: 1 } }
  kiem('TP đã chấp nhận, đọc lại vẫn 1 cảnh báo → giữ Đạt', ap(muc, co2)[3].tt, 'dat')
  const co3 = cham(S0(), C0([{ code: 'QUY_AM', t: 'Quỹ tiền mặt âm 2 ngày' }, { code: 'RUT_KHONG_NHAP_QUY', t: '1 lần rút tiền không nhập quỹ' }]))
  kiem('TP đã chấp nhận, đọc lại ra THÊM cảnh báo → về Không đạt', [ap(muc, co3)[3].tt, !!ap(muc, co3)[3].chapNhan], ['khong_dat', false])
  kiem('app đặt Không đạt, sửa sổ xong đọc lại sạch → app tự chuyển Đạt', ap(ap({}, co2), cham(S0()))[3].tt, 'dat')
  kiem('V10 Ban ISO đọc khớp kết quả nhân viên', soDoiChung(ap({}, co2), co2), { khop: true, lech: [] })
  kiem('    Ban ISO đọc ra khác (mục 3 sạch) → lệch mục 3', soDoiChung(ap({}, co2), cham(S0())), { khop: false, lech: [3] })
}
{
  const co2 = cham(S0(), C0([{ code: 'QUY_AM', t: 'Quỹ tiền mặt âm 2 ngày' }]))
  const muc = ap({}, co2); muc[3] = { ...muc[3], nv: 'đang chờ khách bổ sung phiếu thu' }
  const sau = ap(muc, cham(S0()))[3]
  kiem('nhân viên ghi thêm ghi chú vào mục app đặt: đọc lại sạch → app vẫn tự chuyển Đạt, giữ phần nhân viên ghi', [sau.tt, sau.ghiChu], ['dat', 'App kiểm 18/12 10:00: 0 cảnh báo · đang chờ khách bổ sung phiếu thu'])
}
kiem('máy chủ làm sạch kết quả trình duyệt gửi: thiếu mục → từ chối', chuanHoaKetQuaApp({ 1: { kq: 'dat' } }), null)
kiem('… trạng thái lạ → từ chối', chuanHoaKetQuaApp(Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, { kq: i ? 'dat' : 'xong' }]))), null)
{
  const dai = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, { kq: 'canh_bao', n: 5000, phep: Array(30).fill('x'.repeat(500)), la: 'nội dung file' }]))
  const s = chuanHoaKetQuaApp(dai)[1]
  kiem('… cắt độ dài, bỏ trường lạ', [s.n, s.phep.length, s.phep[0].length, 'la' in s], [999, 6, 110, false])
}
kiem('ghi chú app không vượt 500 ký tự', ghiChuApp({ kq: 'canh_bao', n: 6, phep: Array(6).fill('y'.repeat(110)) }, LUC).length <= 500, true)

// Chạy thật qua bộ máy với bộ mẫu giả lập: không được ném lỗi, đủ 20 mục, mục 20 luôn 'tay'
console.log('\nQua bộ máy Soát xét năm (bộ mẫu giả lập 8 loại hình):')
{
  const X = taoBoMay({ homNay: '2026-10-26T03:00:00Z' })
  let ok = true, dem = {}
  for (const L of Object.keys(X.MODELS)) {
    const ds = X.demoYears(L), yrs = {}
    ds.forEach(d => { yrs[d.meta.nam] = { v: d.v, tb: d.tb, tk: d.tk, dk: d.dk, bk: d.bk, cheDo: d.meta.cheDo, ky: 'nam', quy: 4, skBal: d.skBal, skMap: {}, ck: {}, notes: { kl: '', ai: '' }, files: [] } })
    X.setS(X.normCase({ ...X.blank(), meta: { ...ds.at(-1).meta }, years: yrs })); X.invalidate(); X.setYear(2026); X.syncYear(); X.invalidate()
    const kq = chamTuDong({ C: X.compute(), S: X.getS(), soPhu: {}, nam: 2026 })
    if (Object.keys(kq).length !== 20 || kq[20].kq !== 'tay' || !chuanHoaKetQuaApp(kq)) ok = false
    for (const k of Object.values(kq)) dem[k.kq] = (dem[k.kq] || 0) + 1
  }
  kiem('8 loại hình: đủ 20 mục, khuôn hợp lệ', ok, true)
  console.log('  phân bố kết quả trên bộ mẫu (có cài lỗi sẵn):', JSON.stringify(dem))
}

console.log(hong === 0 ? '\n✓ Tất cả bài đều đúng' : `\n✗ CÓ ${hong} BÀI HỎNG`)
process.exit(hong === 0 ? 0 : 1)
