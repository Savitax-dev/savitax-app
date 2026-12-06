// Bộ kiểm tab "Doanh số nhân sự" (Báo cáo KPI) — spec docs/spec/bao-cao-doanh-so-nhan-su.md (anh duyệt 06/12/2026).
// Bảng ví dụ mục 5 của spec là bộ kiểm ĐÃ KHOÁ: số lệch thì sửa CODE, muốn đổi ví dụ phải hỏi anh.
//   node scripts/test-doanh-so-nhan-su.mjs                          — quy tắc, không đụng database
//   node --env-file=.env.local scripts/test-doanh-so-nhan-su.mjs --that   — thêm số thật phòng Grand + so với bảng lương (chỉ đọc)
import { dsThang, docThang, tongHopDoanhSo } from '../lib/doanhSoNhanSu.js'

let hong = 0
const kiem = (ten, thuc, mong) => {
  const a = JSON.stringify(thuc), b = JSON.stringify(mong)
  if (a === b) console.log('  OK   ' + ten)
  else { hong++; console.log('  HỎNG ' + ten + '\n         ra ' + a + '\n         đáng lẽ ' + b) }
}

console.log('Chọn kỳ:')
kiem('07/2026 → 12/2026 = 6 tháng', dsThang(docThang('2026-07'), docThang('2026-12'))?.length, 6)
kiem('qua năm 11/2026 → 02/2027', dsThang(docThang('2026-11'), docThang('2027-02')), [{ nam: 2026, thang: 11 }, { nam: 2026, thang: 12 }, { nam: 2027, thang: 1 }, { nam: 2027, thang: 2 }])
kiem('đúng 12 tháng được', dsThang(docThang('2026-01'), docThang('2026-12'))?.length, 12)
kiem('13 tháng → từ chối', dsThang(docThang('2026-01'), docThang('2027-01')), null)
kiem('ngược → từ chối', dsThang(docThang('2026-12'), docThang('2026-11')), null)
kiem('tháng 13 → sai', docThang('2026-13'), null)
kiem('chữ rác → sai', docThang('abc'), null)

console.log('\nTổng hợp (dữ liệu giả):')
const thangs = [{ nam: 2026, thang: 11 }, { nam: 2026, thang: 12 }]
const m = (o) => new Map(Object.entries(o))
const theoThang = [
  m({ tp: { tong: 10e6, tongGomVat: 10.8e6, soCty: 2, congTy: [] }, a: { tong: 30e6, tongGomVat: 32.4e6, soCty: 6, congTy: [] }, b: { tong: 20e6, tongGomVat: 21.6e6, soCty: 4, congTy: [] } }),
  m({ tp: { tong: 10e6, tongGomVat: 10.8e6, soCty: 2, congTy: [] }, a: { tong: 40e6, tongGomVat: 43.2e6, soCty: 8, congTy: [{ ma: 'X', doanhThu: 5e6, phiThang: 5.4e6 }, { ma: 'Y', doanhThu: 0, phiThang: 0 }] },
     b: { tong: 22e6, tongGomVat: 23.76e6, soCty: 4, congTy: [] }, nghi1: { tong: 0, tongGomVat: 0, soCty: 0, congTy: [] } }),
]
const kq = tongHopDoanhSo({
  thangs, theoThang, phong: [{ id: 'P', ten: 'Phòng P' }, { id: 'Q', ten: 'Phòng trống' }],
  nhanVien: [
    { id: 'a', ten: 'An', roomId: 'P' }, { id: 'b', ten: 'Bình', roomId: 'P' }, { id: 'tp', ten: 'Trưởng', roomId: 'P', laTruongPhong: true },
    { id: 'c', ten: 'Chưa đặt', roomId: 'P' }, { id: 'nghi1', ten: 'Đã nghỉ', roomId: 'P', nghi: true },
  ],
  toiThieuCua: id => ({ a: 35e6, b: 27e6, tp: 99e6 })[id] ?? null,
})
const P = kq.phong[0], dong = id => P.dong.find(d => d.id === id)
kiem('phòng không có ai → không hiện', kq.phong.length, 1)
kiem('trưởng phòng đứng đầu', P.dong[0].id, 'tp')
kiem('người đã nghỉ không còn doanh số → bỏ', !!dong('nghi1'), false)
kiem('người chưa có công ty vẫn hiện, doanh số 0', dong('c').thang.map(t => t.chuaVat), [0, 0])
kiem('TP không có tối thiểu dù hồ sơ có số', [dong('tp').toiThieu, dong('tp').chenhLech, dong('tp').goiYSoCty], [null, null, null])
kiem('chưa đặt tối thiểu → không chênh lệch, không gợi ý', [dong('c').toiThieu, dong('c').chenhLech, dong('c').goiYSoCty], [null, null, null])
kiem('vượt: An 40tr − 35tr', [dong('a').chenhLech, dong('a').goiYSoCty], [5e6, null])
kiem('tổng phòng T12 chưa VAT / gồm VAT / số cty', P.tong[1], { chuaVat: 72e6, gomVat: 77.76e6, soCty: 14 })
kiem('phí bình quân = 72tr ÷ 14 cty', P.phiBinhQuan, Math.round(72e6 / 14))
kiem('thiếu: Bình 22tr − 27tr = −5tr ≈ 1 cty (làm tròn LÊN)', [dong('b').chenhLech, dong('b').goiYSoCty], [-5e6, 1])
kiem('chênh lệch tính theo tháng CUỐI, không phải tháng đầu', dong('b').thang.map(t => t.chuaVat), [20e6, 22e6])
kiem('danh sách công ty tháng cuối bỏ công ty 0đ', dong('a').congTy.map(c => c.ma), ['X'])
{
  const g = tt => tongHopDoanhSo({ thangs, theoThang, phong: [{ id: 'P', ten: 'P' }], nhanVien: [{ id: 'b', ten: 'B', roomId: 'P' }], toiThieuCua: () => tt }).phong[0].dong[0].goiYSoCty
  kiem('bình quân 22tr ÷ 4 = 5,5tr: thiếu 5tr → 1 cty', g(27e6), 1)
  kiem('thiếu đúng 11tr = 2 × 5,5tr → 2 (không cộng thừa)', g(33e6), 2)
  kiem('thiếu 11.000.001 → 3', g(33000001), 3)
  kiem('đạt đúng tối thiểu → không gợi ý', g(22e6), null)
}

if (process.argv.includes('--that')) {
  const { createClient } = await import('@supabase/supabase-js')
  const { docBaoCaoDoanhSo } = await import('../lib/doanhSoNhanSu.js')
  const { tinhBangLuong } = await import('../lib/luong/bangLuong.js')
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  const { data: rooms } = await sb.from('rooms').select('id, name, type')
  const grand = rooms.find(r => /grand/i.test(r.name))

  console.log('\nSố thật phòng Grand T12/2026 — BẢNG KHOÁ mục 5 spec:')
  const r = await docBaoCaoDoanhSo(sb, { thangs: dsThang({ nam: 2026, thang: 7 }, { nam: 2026, thang: 12 }), phong: [grand] })
  const G = r.phong[0]
  const cuoi = G.dong[0].thang.length - 1
  const theoTen = ten => G.dong.find(d => d.ten === ten)
  const BANG = [
    ['Nguyễn Thị Mỹ Hạnh', 17000000, null, null],
    ['Huỳnh Thị Mỹ Lệ', 63000000, 35200000, 27800000],
    ['Lương Tấn Đức', 48962963, 32000000, 16962963],
    ['Nguyễn Thị Kim Quý', 30055556, 27000000, 3055556],
    ['Dương Thúy An', 29500000, 27000000, 2500000],
    ['Lê Thị Thu Trang', 25500000, 27000000, -1500000],
    ['Lương Thị Bảo Hương', 24900000, 27000000, -2100000],
    ['Lê Thị Mai Hương', 24300000, 27000000, -2700000],
    ['Cao Nguyễn Thanh Thi', 16000000, 27000000, -11000000],
  ]
  for (const [ten, ds, tt, cl] of BANG) {
    const d = theoTen(ten)
    kiem(ten + ' · ' + ds.toLocaleString('vi-VN') + ' · tối thiểu ' + (tt ?? '—') + ' · chênh ' + (cl ?? '—'),
      d ? [d.thang[cuoi].chuaVat, d.toiThieu, d.chenhLech] : 'không có trong báo cáo', [ds, tt, cl])
  }
  kiem('Mỹ Hạnh là trưởng phòng', theoTen('Nguyễn Thị Mỹ Hạnh')?.laTruongPhong, true)
  kiem('Tổng phòng Grand T12 chưa VAT = 279.218.519', G.tong[cuoi].chuaVat, 279218519)
  kiem('Tổng phòng Grand T12 gồm VAT = 301.076.000', G.tong[cuoi].gomVat, 301076000)
  const mh = theoTen('Lê Thị Mai Hương')
  kiem('Mai Hương T11 = 25.800.000, T12 = 24.300.000', mh ? [mh.thang[cuoi - 1].chuaVat, mh.thang[cuoi].chuaVat] : null, [25800000, 24300000])
  kiem('không trả lương / cấp bậc / thưởng', JSON.stringify(r).match(/luongCoBan|luong_co_ban|capBac|cap_bac|thuong/gi), null)

  console.log('\nNhiều trang cùng một số — so với cột doanh thu bảng lương (mọi phòng nghiệp vụ):')
  const { laPhongNgoaiNghiepVu } = await import('../lib/loaiPhong.js')
  const phongNv = rooms.filter(x => !laPhongNgoaiNghiepVu(x.type) && x.type !== 'remote')
  for (const t of [10, 11, 12]) {
    const bl = await tinhBangLuong(sb, 2026, t)
    const ds = await docBaoCaoDoanhSo(sb, { thangs: [{ nam: 2026, thang: t }], phong: phongNv })
    const cuaDs = new Map(ds.phong.flatMap(p => p.dong.map(d => [d.id, d.thang[0].chuaVat])))
    let lech = 0, so = 0
    for (const x of bl.dong) {
      if (!cuaDs.has(x.staff_id) || laPhongNgoaiNghiepVu(rooms.find(rr => rr.id === x.room_id)?.type)) continue
      so++
      if (Math.round(x.doanhThu) !== cuaDs.get(x.staff_id)) { lech++; console.log('         lệch', x.ten, Math.round(x.doanhThu), cuaDs.get(x.staff_id)) }
    }
    kiem('T' + t + '/2026: ' + so + ' người, doanh số = doanh thu bảng lương', lech, 0)
  }
}

console.log(hong ? '\nCÓ ' + hong + ' CA HỎNG.' : '\nTẤT CẢ ĐỀU ĐẠT.')
process.exit(hong ? 1 : 0)
