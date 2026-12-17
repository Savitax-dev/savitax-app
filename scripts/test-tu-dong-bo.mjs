// Bảng ví dụ của docs/spec/tu-dong-bo.md mục 6 (anh duyệt 17/12/2026) — KHÔNG tự sửa cho xanh: code sai thì sửa code.
//   node scripts/test-tu-dong-bo.mjs
//
// A. Lần nhắc kế tiếp (chrome-extension/lich.js — tiện ích và app dùng chung)
// B. Công ty cần quét không (chamCongTy, lib/tuDongBoLich.js)
// + Tiện ích 1.5: danh sách thao tác được phép (chrome-extension/duocGoi.js) phủ hết địa chỉ app đang gọi.
// Bảng C (ai thấy công ty nào) cần tài khoản thật → nằm trong scripts/test-pham-vi-cong-ty.mjs.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chuanHoaLich, lanNhacKeTiep, mocDaQuaHomNay } from '../chrome-extension/lich.js'
import { LICH_MAC_DINH, chamCongTy, conNhac, cuaSoTuDong } from '../lib/tuDongBoLich.js'
import { duocGoi, thuocMienThue, nguonDuocPhep } from '../chrome-extension/duocGoi.js'

const GOC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
let hong = 0
const kiem = (ten, thucTe, mongDoi) => {
  const a = JSON.stringify(thucTe), b = JSON.stringify(mongDoi)
  const dat = a === b
  console.log(`  ${dat ? 'OK   ' : 'HỎNG '}${ten}${dat ? '' : `\n         ra ${a}\n         đáng lẽ ${b}`}`)
  if (!dat) hong++
}

// 'YYYY-MM-DD HH:MM' giờ Việt Nam ↔ Date thật.
const vn = s => new Date(s.replace(' ', 'T') + ':00+07:00')
const raVN = d => (d ? new Date(d.getTime() + 7 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') : null)
const lich = chuanHoaLich(LICH_MAC_DINH)

console.log('A. Lần nhắc kế tiếp (lịch mặc định, giờ VN):')
kiem('A1 Thứ Ba 08/12/2026 07:00 → 08/12 08:30', raVN(lanNhacKeTiep(lich, vn('2026-12-08 07:00'))), '2026-12-08 08:30')
kiem('A2 Thứ Ba 08/12 09:00 → 09/12 08:30 (ngày 8 không quanh hạn)', raVN(lanNhacKeTiep(lich, vn('2026-12-08 09:00'))), '2026-12-09 08:30')
kiem('A3 Thứ Sáu 18/12 09:00 → 18/12 14:00', raVN(lanNhacKeTiep(lich, vn('2026-12-18 09:00'))), '2026-12-18 14:00')
kiem('A4 Thứ Sáu 18/12 15:00 → Thứ Hai 21/12 08:30 (bỏ cuối tuần)', raVN(lanNhacKeTiep(lich, vn('2026-12-18 15:00'))), '2026-12-21 08:30')
kiem('A5 Thứ Sáu 26/02/2027 09:00 → Thứ Hai 01/03 08:30', raVN(lanNhacKeTiep(lich, vn('2027-02-26 09:00'))), '2027-03-01 08:30')
kiem('A6 Chủ nhật 28/02/2027 → Thứ Hai 01/03 08:30', raVN(lanNhacKeTiep(lich, vn('2027-02-28 10:00'))), '2027-03-01 08:30')
kiem('A7 lịch tắt → không nhắc', lanNhacKeTiep(chuanHoaLich({ ...LICH_MAC_DINH, enabled: false }), vn('2026-12-08 07:00')), null)
kiem('A8 báo thức 08:30 nổ lúc 10:00 → vẫn nhắc', conNhac(vn('2026-12-08 08:30').getTime(), vn('2026-12-08 10:00').getTime()), true)
kiem('A9 báo thức 08:30 nổ lúc 11:00 → không nhắc', conNhac(vn('2026-12-08 08:30').getTime(), vn('2026-12-08 11:00').getTime()), false)
kiem('   tiện ích dùng cùng mốc trễ 2 giờ',
  /const TRE_TOI_DA = 2 \* 3600 \* 1000/.test(fs.readFileSync(path.join(GOC, 'chrome-extension/background.js'), 'utf8')), true)
kiem('   ngày cuối tháng ngắn tính như ngày 31: Thứ Sáu 26/02/2027 không, nhưng 30/04/2027 (Thứ Sáu) có 14:00',
  raVN(lanNhacKeTiep(lich, vn('2027-04-30 09:00'))), '2027-04-30 14:00')
kiem('   mốc đã qua hôm nay: 18/12 15:00 → 14:00', raVN(mocDaQuaHomNay(lich, vn('2026-12-18 15:00'))), '2026-12-18 14:00')
kiem('   mốc đã qua hôm nay: 18/12 07:00 → chưa có', mocDaQuaHomNay(lich, vn('2026-12-18 07:00')), null)
kiem('   cửa sổ tra: 31 ngày tính cả hôm nay', cuaSoTuDong(vn('2026-12-18 09:00')), { tuNgay: '2026-11-18', denNgay: '2026-12-18' })
kiem('   ô nhập giờ sai không làm mất lịch', chuanHoaLich({ times: ['8h30', '25:00', '09:15'] }).gio, ['09:15'])

console.log('\nB. Công ty cần quét không (hôm nay 18/12/2026, mốc 08:30):')
const HOM_NAY = '2026-12-18'
const BAY_GIO = vn('2026-12-18 09:00').getTime()
const MOC = vn('2026-12-18 08:30').toISOString()
const luotOk = s => ({ started_at: vn(s).toISOString(), result: 'success' })
const cham = o => chamCongTy({ trangThaiTaiKhoan: 'active', homNay: HOM_NAY, bayGio: BAY_GIO, ngayCu: 7, mocISO: MOC, ...o })
const gon = r => ({ canQuet: r.canQuet, chiTraNo: r.chiTraNo, lyDo: r.lyDo })

kiem('B1 01/GTGT T11 hạn 21/12 chưa thấy; đồng bộ lần cuối 15/12',
  gon(cham({ nghiaVuThieu: [{ due_date: '2026-12-21', nhan: '01/GTGT T11' }], luot: [luotOk('2026-12-15 10:00')] })),
  { canQuet: true, chiTraNo: false, lyDo: ['Sắp tới hạn, chưa thấy tờ khai: 01/GTGT T11 (hạn 21/12)'] })
const b2 = cham({ nghiaVuThieu: [{ due_date: '2026-11-20', nhan: '01/GTGT T10' }], luot: [luotOk('2026-12-17 10:00')] })
kiem('B2 tờ khai hạn 20/11 chưa thấy → quá hạn, ưu tiên cao nhất',
  [b2.canQuet, b2.lyDo[0], b2.uuTien], [true, 'Quá hạn, chưa thấy tờ khai: 01/GTGT T10 (hạn 20/11)', 3])
kiem('B3 đủ tờ khai; đồng bộ lần cuối 10/12', gon(cham({ luot: [luotOk('2026-12-10 08:00')] })),
  { canQuet: true, chiTraNo: false, lyDo: ['8 ngày chưa đồng bộ'] })
const hs2 = [{ state: 'accepted', file_path: null }, { state: 'accepted', file_path: null }, { state: 'accepted', file_path: 'x' }]
kiem('B4 đủ tờ khai; đồng bộ 16/12; 2 hồ sơ chưa tải file; hôm nay chưa quét',
  gon(cham({ hoSo: hs2, luot: [luotOk('2026-12-16 10:00')] })), { canQuet: true, chiTraNo: false, lyDo: ['2 hồ sơ chưa tải file'] })
const b5 = cham({ hoSo: hs2, luot: [luotOk('2026-12-18 08:45'), luotOk('2026-12-16 10:00')] })
kiem('B5 như B4 nhưng 08:45 hôm nay đã quét thành công → không', [b5.canQuet, b5.daQuetDotNay, b5.quetHomNay], [false, true, true])
kiem('B6 đủ tờ khai, đồng bộ hôm qua, không nợ', gon(cham({ luot: [luotOk('2026-12-17 10:00')], no: { canTra: false } })),
  { canQuet: false, chiTraNo: false, lyDo: [] })
kiem('B7 như B6 nhưng đang nợ thuế quá hạn, tra hôm qua → chỉ tra nợ (1 mã)',
  gon(cham({ luot: [luotOk('2026-12-17 10:00')], no: { canTra: true, lyDo: 'Đang nợ thuế quá hạn — xem đã nộp chưa', tinhTrang: { loai: 'qua_han' } } })),
  { canQuet: true, chiTraNo: true, lyDo: ['Đang nợ thuế quá hạn — xem đã nộp chưa'] })
const b8 = cham({ trangThaiTaiKhoan: 'wrong_password', nghiaVuThieu: [{ due_date: '2026-12-21', nhan: '01/GTGT T11' }], luot: [luotOk('2026-12-15 10:00')] })
kiem('B8 như B1 nhưng tài khoản sai mật khẩu → KHÔNG quét', [b8.canQuet, b8.trangThaiTaiKhoan], [false, 'wrong_password'])
kiem('B9 chưa nối tài khoản cổng → không quét (route không hiện dòng này)', cham({ trangThaiTaiKhoan: 'not_connected' }).canQuet, false)
kiem('   chưa đồng bộ lần nào → cần quét', gon(cham({})), { canQuet: true, chiTraNo: false, lyDo: ['Chưa đồng bộ thành công lần nào gần đây'] })
kiem('   quét 23h đêm 17/12 giờ VN không tính là "hôm nay"', cham({ hoSo: hs2, luot: [luotOk('2026-12-17 23:00')] }).canQuet, true)
kiem('   lượt hôm nay bị lỗi → báo lỗi hôm nay',
  cham({ luot: [{ started_at: vn('2026-12-18 08:40').toISOString(), result: 'portal_error' }, luotOk('2026-12-17 10:00')] }).loiHomNay, true)
kiem('   quét lúc 08:00 (trước mốc 08:30) → đợt này CHƯA xong', cham({ hoSo: hs2, luot: [luotOk('2026-12-18 08:00')] }).daQuetDotNay, false)

console.log('\nTiện ích 1.5 — danh sách thao tác được phép (II.5):')
const duoc = (url, method = 'GET') => duocGoi({ url, method }).ok
kiem('trang đăng nhập cổng', duoc('https://dichvucong.gdt.gov.vn/tthc/login'), true)
kiem('chi tiết hồ sơ (có mã phía sau)', duoc('https://dichvucong.gdt.gov.vn/tthc/tchs/files/detail/G12.18-260716-001?loai='), true)
kiem('tải tờ khai', duoc('https://dichvucong.gdt.gov.vn/tthc/tchs/downloadhoso', 'POST'), true)
kiem('đăng xuất phải là POST', [duoc('https://dichvucong.gdt.gov.vn/tthc/logout', 'POST'), duoc('https://dichvucong.gdt.gov.vn/tthc/logout')], [true, false])
kiem('địa chỉ cổng mà app KHÔNG dùng → từ chối', duoc('https://dichvucong.gdt.gov.vn/tthc/nop-ho-so', 'POST'), false)
kiem('phương thức lạ → từ chối', duoc('https://dichvucong.gdt.gov.vn/tthc/tchs', 'DELETE'), false)
kiem('đường dẫn có .. → từ chối', duocGoi({ url: 'https://dichvucong.gdt.gov.vn/tthc/tchs/files/detail/..%2f..%2fnop', method: 'GET' }).ok, false)
kiem('tên miền giả đuôi → từ chối', duoc('https://dichvucong.gdt.gov.vn.evil.example/tthc/login'), false)
kiem('http thường → từ chối', duoc('http://dichvucong.gdt.gov.vn/tthc/login'), false)
kiem('kèm tài khoản trong địa chỉ → từ chối', duoc('https://a:b@dichvucong.gdt.gov.vn/tthc/login'), false)
kiem('cổng thuế điện tử: chỉ trong /etaxnnt/', [duoc('https://thuedientu.gdt.gov.vn/etaxnnt/Request', 'POST'), duoc('https://thuedientu.gdt.gov.vn/khac/')], [true, false])
kiem('tra cứu MST', [duoc('https://tracuunnt.gdt.gov.vn/tcnnt/mstdn.jsp'), duoc('https://tracuunnt.gdt.gov.vn/tcnnt/mstdn.jsp', 'POST'), duoc('https://tracuunnt.gdt.gov.vn/tcnnt/captcha.png?uid=1')], [true, true, true])
kiem('đích chuyển hướng chỉ xét tên miền', [thuocMienThue('https://thuedientu.gdt.gov.vn/etaxnnt/Request?x=1'), thuocMienThue('https://evil.example/')], [true, false])
kiem('nguồn ra lệnh: app + localhost (bản dev)', ['https://app.savitax.vn', 'http://localhost:3000', 'https://app.savitax.vn.evil.example', 'https://demo.savitax.vn']
  .map(g => nguonDuocPhep(g, ['https://app.savitax.vn/*', 'http://localhost/*'])), [true, true, false, false])
kiem('nguồn ra lệnh: bản phát hành không có localhost', nguonDuocPhep('http://localhost:3000', ['https://app.savitax.vn/*']), false)

// Dò MỌI địa chỉ dichvucong viết trong mã nguồn app (BASE + '…' và `${BASE}…`) — thiếu cái nào trong danh sách là
// tính năng đó gãy sau khi nhân viên cài bản 1.5.
console.log('\nMọi địa chỉ Dịch vụ công app đang gọi đều có trong danh sách:')
const TEP = ['app/api/admin/tokhai/connect-ext/route.js', 'app/api/admin/tokhai/sync-ext/route.js',
  'app/api/admin/tokhai/tai-file/route.js', 'lib/noThueBuoc.js', 'lib/gntCong.js']
const thay = new Map()
for (const t of TEP) {
  const s = fs.readFileSync(path.join(GOC, t), 'utf8')
  const them = (duong, pt) => { const k = pt + ' ' + duong.split('?')[0]; if (!thay.has(k)) thay.set(k, t) }
  // url: BASE + 'x'  |  url: `${BASE}x…`  |  BASE + (đk ? 'a' : 'b'), kèm method ở gần đó
  for (const m of s.matchAll(/url:\s*(?:BASE|DVC)\s*\+\s*\(([^)]*)\)[\s\S]{0,80}?method:\s*'(\w+)'/g)) {
    // bỏ phần điều kiện (nguon === 'etax' ? … : …), chỉ lấy hai nhánh địa chỉ
    for (const [, d] of m[1].replace(/^[^?]*\?/, '').matchAll(/'([^']+)'/g)) them(d, m[2])
  }
  for (const m of s.matchAll(/url:\s*(?:(?:BASE|DVC)\s*\+\s*'([^']*)'|`\$\{(?:BASE|DVC)\}([^`$?]*)[^`]*`)\s*,\s*method:\s*'(\w+)'/g)) {
    them(m[1] ?? m[2], m[3])
  }
}
kiem('dò ra ít nhất 15 địa chỉ (bộ dò còn chạy đúng)', thay.size >= 15, true)
for (const [k, t] of [...thay].sort()) {
  const [pt, d] = k.split(' ')
  const kq = duocGoi({ url: 'https://dichvucong.gdt.gov.vn/tthc/' + d + (d.endsWith('/') ? 'MA-HO-SO' : ''), method: pt })
  if (!kq.ok) kiem(`${pt} /tthc/${d}  (${t})`, kq.lyDo, 'được phép')
}
console.log(`  đã soát ${thay.size} địa chỉ`)

console.log(hong === 0 ? '\nTẤT CẢ ĐỀU ĐẠT.' : `\nCÓ ${hong} MỤC HỎNG.`)
process.exit(hong === 0 ? 0 : 1)
