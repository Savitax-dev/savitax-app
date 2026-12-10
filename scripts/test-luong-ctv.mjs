// Bộ kiểm LƯƠNG CTV (phòng remote, sql/51, anh chốt 06/11/2026) — lib/luong/luongCtv.js.
//   node scripts/test-luong-ctv.mjs                     → hàm thuần (ví dụ anh gửi)
//   node --env-file=.env.local scripts/test-luong-ctv.mjs --that [nam] [thang] → bảng thật, CHỈ ĐỌC
import { tinhDongCtv, tyLeCuaPhong, tongCua } from '../lib/luong/luongCtv.js'

let loi = 0
const kiem = (ten, thuc, mong) => {
  const ok = JSON.stringify(thuc) === JSON.stringify(mong)
  if (!ok) loi++
  console.log((ok ? '  OK   ' : '  SAI  ') + ten + (ok ? '' : ' → ' + JSON.stringify(thuc) + ' ≠ ' + JSON.stringify(mong)))
}
const gon = x => [x.doanhThu, x.hoaHong, x.giuLai, x.thuNhap, x.thue, x.thucNhan]

console.log('Ví dụ anh gửi (CTV Savitax 20%): doanh thu 10.000.000')
kiem('hoa hồng 2tr · giữ 400k · thu nhập 1,6tr · thuế 160k · nhận 1,44tr',
  gon(tinhDongCtv({ congTy: [{ doanhThu: 10000000 }], tyLe: tyLeCuaPhong('CTV Savitax') })), [10000000, 2000000, 400000, 1600000, 160000, 1440000])

console.log('Tỷ lệ theo phòng:')
kiem('Dakshin 30%', [tyLeCuaPhong('Dakshin').dn, tyLeCuaPhong('Dakshin').hkd], [0.3, 0.3])
kiem('Danxia DN 30% / HKD 20%', [tyLeCuaPhong('Danxia').dn, tyLeCuaPhong('Danxia').hkd], [0.3, 0.2])
kiem('CTV Savitax 20%', tyLeCuaPhong('CTV Savitax').dn, 0.2)
kiem('phòng lạ → chưa có tỷ lệ', tyLeCuaPhong('Phòng mới'), null)

console.log('Danxia: 1 doanh nghiệp 10tr + 1 hộ kinh doanh 5tr')
kiem('hoa hồng 3tr + 1tr = 4tr → giữ 800k → thu nhập 3,2tr → thuế 320k → nhận 2,88tr',
  gon(tinhDongCtv({ congTy: [{ doanhThu: 10000000, hkd: false }, { doanhThu: 5000000, hkd: true }], tyLe: tyLeCuaPhong('Danxia') })),
  [15000000, 4000000, 800000, 3200000, 320000, 2880000])

console.log('Trả tiền giữ lại 1.000.000 cùng tháng (cộng vào thu nhập, chịu thuế 10%)')
kiem('Dakshin 10tr: hoa hồng 3tr − giữ 600k + trả 1tr = 3,4tr → thuế 340k → nhận 3,06tr',
  gon(tinhDongCtv({ congTy: [{ doanhThu: 10000000 }], tyLe: tyLeCuaPhong('Dakshin'), traGiuLai: 1000000 })),
  [10000000, 3000000, 600000, 3400000, 340000, 3060000])
kiem('chỉ trả giữ lại, không có công ty', gon(tinhDongCtv({ congTy: [], tyLe: tyLeCuaPhong('Dakshin'), traGiuLai: 500000 })), [0, 0, 0, 500000, 50000, 450000])
kiem('cộng tổng', tongCua([{ hoaHong: 1, thucNhan: 2 }, { hoaHong: 3, thucNhan: 4 }]).thucNhan, 6)

console.log('Dịch vụ khác + điều chỉnh (anh chốt 18/11/2026): hồ sơ đã thanh lý thì KHÔNG giữ 20%')
const dvkMau = tinhDongCtv({ congTy: [{ doanhThu: 10000000 }], tyLe: tyLeCuaPhong('CTV Savitax'),
  dvk: [{ ten: 'Thanh lý xong', thuong: 1000000, thanhLy: true }, { ten: 'Còn mở', thuong: 500000, thanhLy: false }], dieuChinh: -200000 })
// hoa hồng 2tr (giữ 400k) + DVK 1,5tr (giữ 0 + 100k) − 200k điều chỉnh → thu nhập 2,8tr → thuế 280k → nhận 2,52tr
kiem('DVK 1,5tr · giữ 400k + 100k · điều chỉnh −200k → thu nhập 2,8tr · thuế 280k · nhận 2,52tr',
  [dvkMau.dvk, dvkMau.giuHoaHong, dvkMau.giuDvk, dvkMau.giuLai, dvkMau.dieuChinh, dvkMau.thuNhap, dvkMau.thue, dvkMau.thucNhan],
  [1500000, 400000, 100000, 500000, -200000, 2800000, 280000, 2520000])
kiem('từng dòng DVK ghi phần giữ', dvkMau.dvkDong.map(d => d.giu), [0, 100000])
kiem('chỉ DVK đã thanh lý, không công ty: không giữ, thuế 10%', gon(tinhDongCtv({ congTy: [], tyLe: tyLeCuaPhong('Danxia'), dvk: [{ thuong: 2000000, thanhLy: true }] })),
  [0, 0, 0, 2000000, 200000, 1800000])
kiem('điều chỉnh âm hơn thu nhập → thuế 0, thực nhận âm (để quản trị thấy)', [tinhDongCtv({ congTy: [], tyLe: null, dieuChinh: -300000 }).thue, tinhDongCtv({ congTy: [], tyLe: null, dieuChinh: -300000 }).thucNhan], [0, -300000])
kiem('không DVK, không điều chỉnh → y như cũ', gon(tinhDongCtv({ congTy: [{ doanhThu: 10000000 }], tyLe: tyLeCuaPhong('CTV Savitax'), dvk: [], dieuChinh: 0 })),
  [10000000, 2000000, 400000, 1600000, 160000, 1440000])

// Ô tick "Không giữ 20%" (sql/69, spec docs/spec/luong-ctv-khong-giu-lai.md — anh duyệt 10/12/2026). Số = màn hình Dakshin anh gửi.
console.log('Không giữ 20% — bảng ví dụ trong spec (Dakshin 30%)')
const dak = tyLeCuaPhong('Dakshin')
const vd = [
  ['Bùi Thị Thu Hằng (giữ)', 18000000, false, [18000000, 5400000, 1080000, 4320000, 432000, 3888000]],
  ['Hoàng Minh Huyền (giữ)', 2500000, false, [2500000, 750000, 150000, 600000, 60000, 540000]],
  ['Nguyễn Thị Lan (giữ)', 40000000, false, [40000000, 12000000, 2400000, 9600000, 960000, 8640000]],
  ['Huỳnh Thị Mỹ Trang (không giữ)', 36000000, true, [36000000, 10800000, 0, 10800000, 1080000, 9720000]],
  ['Lê Thị Hồng (không giữ)', 20500000, true, [20500000, 6150000, 0, 6150000, 615000, 5535000]],
  ['Nguyễn Thị Huệ (không giữ)', 5000000, true, [5000000, 1500000, 0, 1500000, 150000, 1350000]],
  ['Nguyễn Thị Hương (không giữ)', 3800000, true, [3800000, 1140000, 0, 1140000, 114000, 1026000]],
  ['Phùng Thanh Thúy (không giữ)', 10500000, true, [10500000, 3150000, 0, 3150000, 315000, 2835000]],
  ['Trương Thị Thu Hiền (không giữ)', 7000000, true, [7000000, 2100000, 0, 2100000, 210000, 1890000]],
]
for (const [ten, dt, khongGiu, mong] of vd) kiem(ten, gon(tinhDongCtv({ congTy: [{ doanhThu: dt }], tyLe: dak, khongGiu })), mong)
const kgDvk = tinhDongCtv({ congTy: [], tyLe: dak, khongGiu: true, dvk: [{ thuong: 1000000, thanhLy: false }] })
kiem('không giữ + DVK 1tr hồ sơ còn mở → giữ DVK 0 (anh chốt: không giữ luôn DVK)', [kgDvk.giuDvk, kgDvk.dvkDong[0].giu, kgDvk.thuNhap], [0, 0, 1000000])
kiem('mặc định (không truyền khongGiu) → vẫn giữ 20% như cũ', tinhDongCtv({ congTy: [{ doanhThu: 10000000 }], tyLe: dak }).giuLai, 600000)

if (process.argv.includes('--that')) {
  const { createClient } = await import('@supabase/supabase-js')
  const { tinhBangLuongCtv } = await import('../lib/luong/luongCtv.js')
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  const i = process.argv.indexOf('--that'), nam = Number(process.argv[i + 1]) || 2026, thang = Number(process.argv[i + 2]) || 10
  const kq = await tinhBangLuongCtv(sb, nam, thang)
  // Cờ "Không giữ 20%" đọc THẲNG từ bảng staff (sql/69) — không tin cờ bảng lương trả về; chưa chạy SQL thì coi như không ai
  const { data: kg, error: eKg } = await sb.from('staff').select('id').eq('khong_giu_lai_ctv', true)
  const khongGiu = new Set(eKg ? [] : (kg || []).map(r => r.id))
  console.log('\nBảng lương CTV thật T' + thang + '/' + nam + ':' + (khongGiu.size ? ' (' + khongGiu.size + ' người tick "Không giữ 20%")' : ''))
  for (const x of kq.dong) {
    const lai = tinhDongCtv({ congTy: x.congTy, tyLe: tyLeCuaPhong(x.phong), traGiuLai: x.traGiuLai, dvk: x.dvkDong || [], dieuChinh: x.dieuChinh || 0, khongGiu: khongGiu.has(x.staff_id) })
    kiem(x.ten + ': giữ lại ' + (khongGiu.has(x.staff_id) ? '= 0 (tick không giữ)' : '= 20% hoa hồng + DVK chưa thanh lý'), x.giuLai,
      khongGiu.has(x.staff_id) ? 0 : Math.round(x.hoaHong * 0.2) + (x.dvkDong || []).reduce((a, d) => a + (d.thanhLy ? 0 : Math.round(d.thuong * 0.2)), 0))
    kiem(x.phong + ' · ' + x.ten + ' → nhận ' + x.thucNhan.toLocaleString('vi-VN') + (x.dvk ? ' · DVK ' + x.dvk.toLocaleString('vi-VN') : '') + (x.dieuChinh ? ' · đc ' + x.dieuChinh.toLocaleString('vi-VN') : ''), gon(x), gon(lai))
    kiem(x.ten + ': thu nhập = hoa hồng + DVK − giữ + trả + điều chỉnh, nhận = thu nhập − thuế', [x.thuNhap, x.thucNhan],
      [x.hoaHong + (x.dvk || 0) - x.giuLai + x.traGiuLai + (x.dieuChinh || 0), x.thuNhap - x.thue])
  }
  kiem('tổng thực nhận = cộng từng người', kq.tong.thucNhan, kq.dong.reduce((a, x) => a + x.thucNhan, 0))
  kiem('tổng phòng = tổng chung', kq.phong.reduce((a, p) => a + p.thucNhan, 0), kq.tong.thucNhan)
  console.log('  Tổng ' + kq.tong.soNguoi + ' người · thực nhận ' + kq.tong.thucNhan.toLocaleString('vi-VN') + 'đ · giữ lại ' + kq.tong.giuLai.toLocaleString('vi-VN') + 'đ')
}

console.log(loi ? '\n' + loi + ' CHỖ SAI' : '\nTẤT CẢ ĐẠT')
process.exitCode = loi ? 1 : 0
