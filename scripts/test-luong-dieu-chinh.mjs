// Kiểm phụ cấp / điều chỉnh NHIỀU DÒNG (lib/luong/dieuChinh.js, sql/47 — anh yêu cầu 02/11/2026).
//   node scripts/test-luong-dieu-chinh.mjs                                  — chỉ quy tắc, không đụng database
//   node --env-file=.env.local scripts/test-luong-dieu-chinh.mjs --that     — thêm: bảng lương thật T10 đọc được khoản cũ (chỉ đọc)
import { chuanHoaDong, dongCuaBanGhi, vanBanLyDo, tongHoanVat } from '../lib/luong/dieuChinh.js'
import { tinhThuNhapThucLinh } from '../lib/luong/bangLuong.js'
import { khauTru, congTyDong } from '../lib/luong/khauTru.js'

let hong = 0
const kiem = (ten, thuc, mong) => {
  const a = JSON.stringify(thuc), b = JSON.stringify(mong)
  if (a === b) console.log('  OK   ' + ten)
  else { hong++; console.log('  HỎNG ' + ten + '\n         ra ' + a + '\n         đáng lẽ ' + b) }
}

console.log('Cộng nhiều khoản:')
const kq = chuanHoaDong([
  { loai: 'phu_cap', so_tien: 500000, noi_dung: 'Phụ cấp xăng xe' },
  { loai: 'phu_cap', so_tien: 300000, noi_dung: 'Phụ cấp điện thoại' },
  { loai: 'dieu_chinh', so_tien: -200000, noi_dung: 'Truy thu BHXH T9' },
  { loai: 'dieu_chinh', so_tien: 1000000, noi_dung: 'Bù lương T9 thiếu công' },
  { loai: 'phu_cap', so_tien: 0, noi_dung: '' },   // dòng trống bị bỏ
], [], 'nv-a', '2026-11-02T10:00:00Z')
kiem('không lỗi', kq.loi, undefined)
kiem('4 khoản (bỏ dòng trống)', kq.dong.length, 4)
kiem('tổng phụ cấp 800.000', kq.phuCap, 800000)
kiem('tổng điều chỉnh +800.000', kq.dieuChinh, 800000)
kiem('lý do gộp', kq.lyDo, '+500.000 Phụ cấp xăng xe; +300.000 Phụ cấp điện thoại; −200.000 Truy thu BHXH T9; +1.000.000 Bù lương T9 thiếu công')
kiem('ghi người nhập', kq.dong.every(d => d.nguoi === 'nv-a'), true)

console.log('\nChặn nhập sai:')
kiem('thiếu nội dung', !!chuanHoaDong([{ loai: 'phu_cap', so_tien: 500000, noi_dung: ' ' }], [], 'a', 't').loi, true)
kiem('thiếu số tiền', !!chuanHoaDong([{ loai: 'phu_cap', so_tien: 0, noi_dung: 'Xăng xe' }], [], 'a', 't').loi, true)
kiem('phụ cấp âm', !!chuanHoaDong([{ loai: 'phu_cap', so_tien: -5, noi_dung: 'Xăng xe' }], [], 'a', 't').loi, true)
kiem('loại lạ', !!chuanHoaDong([{ loai: 'thuong', so_tien: 5, noi_dung: 'Xăng xe' }], [], 'a', 't').loi, true)
kiem('quá 1 tỉ', !!chuanHoaDong([{ loai: 'dieu_chinh', so_tien: 2e9, noi_dung: 'Xăng xe' }], [], 'a', 't').loi, true)
const rong = chuanHoaDong([], [], 'a', 't')
kiem('xoá hết → tổng 0, lý do rỗng', [rong.phuCap, rong.dieuChinh, rong.lyDo, rong.dong.length], [0, 0, null, 0])

console.log('\nGiữ người nhập của khoản không sửa:')
const lan2 = chuanHoaDong([
  { id: kq.dong[0].id, loai: 'phu_cap', so_tien: 500000, noi_dung: 'Phụ cấp xăng xe' },     // giữ nguyên
  { id: kq.dong[1].id, loai: 'phu_cap', so_tien: 350000, noi_dung: 'Phụ cấp điện thoại' },  // sửa số
  { loai: 'phu_cap', so_tien: 100000, noi_dung: 'Ăn trưa' },                                 // mới
], kq.dong, 'nv-b', '2026-11-03T10:00:00Z')
kiem('khoản giữ nguyên vẫn của nv-a', [lan2.dong[0].nguoi, lan2.dong[0].luc], ['nv-a', '2026-11-02T10:00:00Z'])
kiem('khoản sửa → nv-b', lan2.dong[1].nguoi, 'nv-b')
kiem('khoản mới → nv-b, có id', [lan2.dong[2].nguoi, !!lan2.dong[2].id], ['nv-b', true])
kiem('id gửi lên mà không có trong bản lưu → id mới', chuanHoaDong([{ id: 'gia-mao', loai: 'phu_cap', so_tien: 1, noi_dung: 'Xăng xe' }], kq.dong, 'x', 't').dong[0].id !== 'gia-mao', true)

console.log('\nBản ghi cũ (trước sql/47) dựng lại thành khoản:')
kiem('phụ cấp + điều chỉnh cũ → 2 khoản', dongCuaBanGhi({ phu_cap: 500000, dieu_chinh: -100000, ly_do: 'Xăng xe', sua_boi: 'u' }).map(d => [d.loai, d.so_tien, d.noi_dung]),
  [['phu_cap', 500000, 'Xăng xe'], ['dieu_chinh', -100000, 'Xăng xe']])
kiem('có chi_tiet → dùng chi_tiet', dongCuaBanGhi({ phu_cap: 1, chi_tiet: kq.dong }).length, 4)
kiem('không có gì → rỗng', dongCuaBanGhi(null), [])
kiem('văn bản lý do rỗng', vanBanLyDo([]), null)


// ── Hoàn 4% VAT — ví dụ số trong docs/spec/luong-hoan-vat-4.md (anh duyệt 06/12/2026). KHOÁ: code sai thì sửa code. ──
console.log('\nHoàn 4% VAT — kế toán nhập thẳng số tiền hoàn (anh đổi 06/12/2026):')
const hv = chuanHoaDong([
  { loai: 'hoan_vat', so_tien: 250000, noi_dung: 'HĐ 0001 ngày 05/11 — Cty A' },
  { loai: 'hoan_vat', so_tien: 150000, noi_dung: 'HĐ 0002 ngày 07/11 — Cty B' },
  { loai: 'phu_cap', so_tien: 500000, noi_dung: 'Phụ cấp xăng xe' },
], [], 'kt', '2026-12-06T10:00:00Z', { choHoanVat: true })
kiem('D — 2 khoản: 250.000 + 150.000 = 400.000', [hv.loi, hv.dong.filter(d => d.loai === 'hoan_vat').map(d => d.so_tien), hv.hoanVat], [undefined, [250000, 150000], 400000])
kiem('hoàn VAT KHÔNG lẫn vào tổng phụ cấp / điều chỉnh', [hv.phuCap, hv.dieuChinh], [500000, 0])
kiem('lý do điều chỉnh không ghép hoàn VAT', hv.lyDo, '+500.000 Phụ cấp xăng xe')
kiem('tongHoanVat đọc lại từ chi_tiet', tongHoanVat(dongCuaBanGhi({ chi_tiet: hv.dong })), 400000)
kiem('E — số tiền hoàn âm → báo lỗi', !!chuanHoaDong([{ loai: 'hoan_vat', so_tien: -100000, noi_dung: 'HĐ 0003' }], [], 'a', 't', { choHoanVat: true }).loi, true)
kiem('E — số tiền hoàn 0 → báo lỗi', !!chuanHoaDong([{ loai: 'hoan_vat', so_tien: 0, noi_dung: 'HĐ 0003' }], [], 'a', 't', { choHoanVat: true }).loi, true)
kiem('E — quá 1 tỷ → báo lỗi', !!chuanHoaDong([{ loai: 'hoan_vat', so_tien: 1000000001, noi_dung: 'HĐ 0003' }], [], 'a', 't', { choHoanVat: true }).loi, true)
kiem('F — thiếu nội dung → báo lỗi', !!chuanHoaDong([{ loai: 'hoan_vat', so_tien: 300000, noi_dung: '' }], [], 'a', 't', { choHoanVat: true }).loi, true)
kiem('Lương CTV (không bật choHoanVat) → từ chối hoàn VAT', !!chuanHoaDong([{ loai: 'hoan_vat', so_tien: 300000, noi_dung: 'HĐ 0004' }], [], 'a', 't').loi, true)
const hv2 = chuanHoaDong([{ id: hv.dong[0].id, loai: 'hoan_vat', so_tien: 250000, noi_dung: 'HĐ 0001 ngày 05/11 — Cty A' },
  { id: hv.dong[1].id, loai: 'hoan_vat', so_tien: 200000, noi_dung: 'HĐ 0002 ngày 07/11 — Cty B' }], hv.dong, 'kt2', 't2', { choHoanVat: true })
kiem('sửa số tiền → người nhập mới; không sửa → giữ người cũ', [hv2.dong[0].nguoi, hv2.dong[1].nguoi, hv2.hoanVat], ['kt', 'kt2', 450000])

console.log('\nHoàn 4% VAT — thực lĩnh (bảng ví dụ số):')
const dongLuong = (thuNhap, luongBhxh, hoanVat) => tinhThuNhapThucLinh({
  luongTheoCong: thuNhap, tongThuong: 0, phuCap: 0, dieuChinh: 0, hoanVat,
  thamGiaBhxh: luongBhxh > 0, soNguoiPhuThuoc: 0, khongTinhThue: false,
  khauTru: khauTru(luongBhxh, luongBhxh > 0), congTyDong: congTyDong(luongBhxh, luongBhxh > 0),
})
const A = dongLuong(20000000, 8000000, 0), B = dongLuong(20000000, 8000000, 1200000)
const C = dongLuong(10000000, 0, 400000), D = dongLuong(10000000, 0, 400000)
kiem('A — có BHXH, không hoàn: trừ 920.000, thuế 183.000, thực lĩnh 18.897.000', [A.khauTru.tong, A.thueTncn.thue, A.thucLinh], [920000, 183000, 18897000])
kiem('B — như A + hoàn 1.200.000: thuế VẪN 183.000, thực lĩnh 20.097.000', [B.thueTncn.thue, B.thucLinh], [183000, 20097000])
kiem('B — thu nhập không gồm hoàn VAT', B.thuNhap, 20000000)
kiem('C — thử việc + hoàn 400.000: thuế 1.000.000 (không phải 1.040.000), thực lĩnh 9.400.000', [C.thueTncn.thue, C.thucLinh], [1000000, 9400000])
kiem('D — 2 khoản cộng 400.000: thực lĩnh 9.400.000', D.thucLinh, 9400000)
kiem('chi phí lương công ty không gồm hoàn VAT', B.chiPhiLuong, A.chiPhiLuong)

if (process.argv.includes('--that')) {
  const { createClient } = await import('@supabase/supabase-js')
  const { tinhBangLuong } = await import('../lib/luong/bangLuong.js')
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  const bl = await tinhBangLuong(sb, 2026, 10)
  console.log('\nBảng lương thật T10/2026 — khoản phụ cấp / điều chỉnh đang có:')
  for (const x of bl.dong.filter(x => x.phuCap || x.dieuChinh)) {
    const tong = x.dongDieuChinh.reduce((a, d) => a + d.so_tien, 0)
    kiem(x.ten + ': ' + x.dongDieuChinh.length + ' khoản, tổng khớp ' + (x.phuCap + x.dieuChinh).toLocaleString('vi-VN'), tong, x.phuCap + x.dieuChinh)
  }
  kiem('người không có khoản → danh sách rỗng', bl.dong.filter(x => !x.phuCap && !x.dieuChinh).every(x => x.dongDieuChinh.length === 0), true)
  kiem('chưa ai có hoàn VAT → hoanVat = 0 hết', bl.dong.every(x => x.hoanVat === 0), true)

  // Bản ĐÃ CHỐT: tính lại bây giờ phải ra đúng thực lĩnh từng người như bản chụp (tách hàm thực lĩnh không đổi số)
  for (const [nam, thang] of [[2026, 10], [2026, 11]]) {
    const { data: chot } = await sb.from('luong_bang_chot').select('du_lieu').eq('nam', nam).eq('thang', thang).maybeSingle()
    const cu = chot?.du_lieu?.dong || []
    if (!cu.length) { console.log('  (T' + thang + ' chưa chốt — bỏ qua so bản chụp)'); continue }
    const moi = thang === 10 ? bl : await tinhBangLuong(sb, nam, thang)
    const mMoi = new Map(moi.dong.map(x => [x.staff_id, x.thucLinh]))
    const lech = cu.filter(x => mMoi.has(x.staff_id) && mMoi.get(x.staff_id) !== x.thucLinh)
    console.log('  T' + thang + ': ' + cu.length + ' người trong bản chốt, ' + lech.length + ' người tính lại khác bản chụp' + (lech.length ? ' (dữ liệu nguồn đã đổi sau chốt?): ' + lech.slice(0, 5).map(x => x.ten + ' ' + x.thucLinh + '→' + mMoi.get(x.staff_id)).join('; ') : ''))
  }

  // Excel: cột Hoàn 4% VAT + THỰC LĨNH cộng cột này (gắn thử khoản hoàn vào MỘT dòng trong bộ nhớ — không ghi gì)
  const { taoWorkbookBangLuong } = await import('../lib/luong/excel.js')
  const thu = bl.dong.find(x => x.luongCoBan !== null)
  const goc = thu.thucLinh
  thu.hoanVat = 1200000; tinhThuNhapThucLinh(thu)
  kiem('thêm hoàn 1.200.000 → thực lĩnh tăng đúng 1.200.000', thu.thucLinh - goc, 1200000)
  const wb = await taoWorkbookBangLuong({ ...bl, daChot: null })
  const ws = wb.worksheets[0], h4 = ws.getRow(4).values
  const cHv = h4.indexOf('✎ Hoàn 4% VAT'), cTl = h4.indexOf('THỰC LĨNH')
  kiem('Excel có cột ✎ Hoàn 4% VAT ngay trước THỰC LĨNH', [cHv > 0, cTl - cHv], [true, 1])
  let hang = null
  ws.eachRow((row, r) => { if (r >= 5 && row.getCell(2).value === thu.ten) hang = row })
  kiem('Excel: ô hoàn VAT = 1.200.000', hang?.getCell(cHv).value, 1200000)
  kiem('Excel: công thức THỰC LĨNH cộng cột hoàn VAT', (hang?.getCell(cTl).value?.formula || '').includes('N(' + ws.getColumn(cHv).letter), true)
  kiem('Excel: kết quả THỰC LĨNH = app', hang?.getCell(cTl).value?.result, thu.thucLinh)
  kiem('Excel: Tổng thu nhập KHÔNG cộng hoàn VAT', (hang?.getCell(h4.indexOf('Tổng thu nhập')).value?.formula || '').includes(ws.getColumn(cHv).letter), false)
}

console.log(hong === 0 ? '\nTẤT CẢ ĐỀU ĐẠT.' : '\nCÓ ' + hong + ' MỤC HỎNG.')
process.exit(hong === 0 ? 0 : 1)
