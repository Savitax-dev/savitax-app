// Sổ phụ xuất từ MISA mà bộ máy Soát xét năm (boMay.js) chưa đọc — CCDC, chi phí trả trước, TSCĐ, sổ chi tiết bán hàng,
// lãi lỗ công trình, bảng tính giá thành. CHỈ ĐỌC. Kế hoạch: docs/spec/kiem-tra-du-lieu-cuoi-nam-qt09.md mục 3b (anh duyệt 10/12/2026).
//
// Bố cục đo trên thư mục năm 2025 thật (8 công ty, 10/12/2026): MISA ghi 3 dòng tên / địa chỉ / MST, tiêu đề, "Năm 2025", rồi hàng
// tên cột (có khi 2 tầng: "Phân bổ trong kỳ" › "Số tiền", "Số tiền phân bổ từng tháng" › "Tháng 1"…), dữ liệu, dòng "Tổng cộng".
// Cùng một báo cáo có cột tùy chọn khác nhau giữa các công ty → nhận cột theo TÊN, không theo vị trí.
//
// docThuMuc.js tách các bảng này ra (tachSoPhu) như bảng kê hóa đơn, gom theo năm (gopSoPhu), rồi kiemSoPhu() so với bảng cân đối
// tài khoản của năm và thêm vào kết quả bộ máy (C.RC — đối chiếu, C.Rk — phát hiện).

const bo = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim()
const so = v => {
  if (typeof v === 'number') return v
  const t = String(v ?? '').trim()
  if (!t) return null
  const am = /^\(.*\)$/.test(t) || /^-/.test(t)
  const s = t.replace(/[()\s-]/g, '')
  if (!/^[\d.,]+$/.test(s)) return null
  // MISA xuất "2,050,000" hoặc "12.00"; có cả kiểu Việt "2.050.000"
  let x
  if (/,\d{3}(,|$)/.test(s) && !/\.\d{3}(\.|$)/.test(s)) x = Number(s.replace(/,/g, ''))
  else if (/\.\d{3}(\.|$)/.test(s) && !/,\d{3}(,|$)/.test(s) && (s.match(/\./g) || []).length > 1) x = Number(s.replace(/\./g, '').replace(',', '.'))
  else x = Number(s.replace(/,/g, ''))
  return Number.isFinite(x) ? (am ? -x : x) : null
}
const ngay = v => {
  if (v instanceof Date) return new Date(v.getTime() + 20 * 60000)   // SheetJS lệch vài phút múi giờ — như bộ máy gốc
  const m = String(v ?? '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  return m ? new Date(+m[3], +m[2] - 1, +m[1], 12) : null
}
const LA_TONG = /^(tong cong|cong|tong)$/

// Nhận loại theo tiêu đề (bỏ dấu) trong 10 dòng đầu
const LOAI = [
  ['ccdc_so', /^so theo doi cong cu dung cu$/],
  ['ccdc_th', /^bang tong hop tinh hinh phan bo cong cu dung cu$/],
  ['ccdc_pb', /^bang tinh phan bo cong cu dung cu$/],
  ['cptt_th', /^bang tong hop tinh hinh phan bo chi phi tra truoc$/],
  ['cptt_pb', /^bang tinh phan bo chi phi tra truoc$/],
  ['tscd_so', /^so tai san co dinh$/],
  ['tscd_kh', /^bang tong hop tinh hinh trich khau hao tai san co dinh$|^bang tinh khau hao tai san co dinh$/],
  ['ban_hang', /^so chi tiet ban hang$/],
  ['cong_trinh', /^bao cao tong hop lai lo theo cong trinh$/],
  ['gia_thanh', /^bang tinh gia thanh$/],
]
export const TEN_LOAI = {
  ccdc_so: 'Sổ theo dõi CCDC', ccdc_th: 'Bảng tổng hợp phân bổ CCDC', ccdc_pb: 'Bảng tính phân bổ CCDC',
  cptt_th: 'Bảng tổng hợp phân bổ chi phí trả trước', cptt_pb: 'Bảng tính phân bổ chi phí trả trước',
  tscd_so: 'Sổ tài sản cố định', tscd_kh: 'Bảng tính khấu hao TSCĐ', ban_hang: 'Sổ chi tiết bán hàng',
  cong_trinh: 'Lãi lỗ theo công trình', gia_thanh: 'Bảng tính giá thành',
}

function timTieuDe(rows) {
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const dong = rows[i].map(c => String(c ?? '').trim()).filter(Boolean)
    if (dong.length !== 1) continue
    const t = bo(dong[0]).replace(/\s*\(.*\)$/, '')
    for (const [ma, re] of LOAI) if (re.test(t)) return { ma, i }
  }
  return null
}

function namCua(rows, iTieuDe) {
  for (let i = iTieuDe; i < Math.min(rows.length, iTieuDe + 4); i++) {
    const t = bo(rows[i].join(' '))
    const m = t.match(/nam (20\d\d)/) || t.match(/\d{1,2}\/\d{1,2}\/(20\d\d)/)
    if (m) return +m[1]
  }
  return null
}

// Hàng tên cột (1 hoặc 2 tầng) → tên đầy đủ từng cột "cha › con"
function cotCua(rows, iTieuDe) {
  let h = -1
  for (let i = iTieuDe + 1; i < Math.min(rows.length, iTieuDe + 10); i++) {
    if (rows[i].filter(c => /[a-zA-ZÀ-ỹ]/.test(String(c ?? ''))).length >= 3) { h = i; break }
  }
  if (h < 0) return null
  const cha = rows[h].map(c => bo(c))
  const sau = rows[h + 1] || []
  const laTang2 = sau.some(c => /[a-zA-ZÀ-ỹ]/.test(String(c ?? ''))) && !sau.some(c => ngay(c)) && sau.filter(c => so(c) != null && String(c).trim()).length === 0
  const ten = [], chaDien = []
  let truoc = ''
  for (let c = 0; c < Math.max(cha.length, laTang2 ? sau.length : 0); c++) {
    if (cha[c]) truoc = cha[c]
    chaDien[c] = cha[c] || (laTang2 && bo(sau[c]) ? truoc : '')
    const con = laTang2 ? bo(sau[c]) : ''
    ten[c] = con ? (chaDien[c] ? chaDien[c] + ' › ' + con : con) : chaDien[c]
  }
  return { ten, batDau: h + (laTang2 ? 2 : 1) }
}

const tim = (ten, re, tu = 0) => { for (let c = tu; c < ten.length; c++) if (ten[c] && re.test(ten[c])) return c; return -1 }
const thang = (ten, gocRe) => {   // 12 cột "… › Tháng n" (bỏ cột "TK chi phí")
  const ra = Array(13).fill(-1)
  ten.forEach((t, c) => { if (!t || !gocRe.test(t)) return; const m = t.match(/thang (\d{1,2})(?! .*tk)/); if (m && !/tk chi phi/.test(t) && ra[+m[1]] < 0) ra[+m[1]] = c })
  return ra
}

// Dòng dữ liệu: cột mã (đầu tiên có chữ), bỏ dòng tiêu đề lặp lại ở trang sau, dừng ở "Tổng cộng" (giữ lại làm tổng)
function docDong(rows, batDau, ten, cotMa, giuCon = false) {
  const dong = []; let tong = null
  for (let i = batDau; i < rows.length; i++) {
    const r = rows[i]
    const ma = String(r[cotMa] ?? '').trim()
    if (LA_TONG.test(bo(ma))) { tong = r; continue }
    if (!ma) { if (giuCon && dong.length && r.some(c => typeof c === 'number' || so(c) != null)) dong.push(r); continue }
    if (bo(ma) === ten[cotMa]) continue   // tiêu đề lặp
    if (r.every((c, j) => j === cotMa || !String(c ?? '').trim())) continue
    dong.push(r)
  }
  return { dong, tong }
}

const lay = (r, c) => (c >= 0 ? so(r[c]) : null) ?? 0

// ---- từng loại ----
function docCcdcCptt(ma, ten, rows, batDau) {
  const cMa = 0
  const cTen = tim(ten, /^ten (ccdc|chi phi tra truoc)/)
  const cNgay = tim(ten, /^ngay (ghi tang|ghi nhan)/)
  const cGiaTri = tim(ten, /^(gia tri ccdc|so tien)$/)
  const cKy = tim(ten, /^so ky phan bo( \(thang\))?$/)
  const cConLaiKy = tim(ten, /^so ky (pb|phan bo) con lai/)
  const cPbKy = (() => { let c = tim(ten, /^phan bo trong ky( › so tien( pb trong ky)?)?$/); if (c >= 0 && /›/.test(ten[c]) === false) { const c2 = tim(ten, /^phan bo trong ky › so tien/); if (c2 >= 0) c = c2 } return c >= 0 ? c : tim(ten, /so tien phan bo tung thang › tong$/) })()
  const cLuyKe = tim(ten, /^luy ke da (pb|phan bo)$/)
  const cConLai = tim(ten, /^(gia tri con lai|so tien con lai)$/)
  const cTk = tim(ten, /^tk cho phan bo$/)
  const th = thang(ten, /so tien phan bo tung thang/)
  const { dong, tong } = docDong(rows, batDau, ten, cMa, ma === 'ccdc_pb')
  const muc = []
  let ma0 = null
  for (const r of dong) {
    const maMuc = String(r[cMa] ?? '').trim()
    // Bảng tính phân bổ: một CCDC nhiều dòng (mỗi đối tượng phân bổ) — dòng con không có giá trị CCDC
    if (ma0 && ma === 'ccdc_pb' && !maMuc) { ma0.pbKy += lay(r, cPbKy); continue }
    const m = {
      ma: maMuc, ten: String(r[cTen] ?? '').trim(), ngay: cNgay >= 0 ? ngay(r[cNgay]) : null,
      giaTri: lay(r, cGiaTri), ky: cKy >= 0 ? so(r[cKy]) : null, kyConLai: cConLaiKy >= 0 ? so(r[cConLaiKy]) : null,
      pbKy: lay(r, cPbKy), luyKe: lay(r, cLuyKe), conLai: lay(r, cConLai), tk: cTk >= 0 ? String(r[cTk] ?? '').replace(/\s/g, '') : '',
      thang: th.some(c => c >= 0) ? th.map(c => (c >= 0 ? lay(r, c) : 0)) : null,
    }
    muc.push(m); ma0 = m
  }
  return { muc, tong, coThang: th.some(c => c >= 0) }
}

function docTscd(ma, ten, rows, batDau) {
  const cTen = tim(ten, /^ten tscd$/)
  const cNgayTang = tim(ten, /^ngay ghi tang$/)
  const cNgayKh = tim(ten, /^ngay bat dau tinh kh$/)
  const cTg = tim(ten, /^thoi gian sd \(thang\)$/)
  const cNg = tim(ten, /^nguyen gia$/)
  const cHmKy = tim(ten, /^hao mon trong ky$/)
  const cHmLk = tim(ten, /^hao mon luy ke$/)
  const cGtcl = tim(ten, /^gia tri con lai$/)
  const cGiam = tim(ten, /^gia tri giam tscd$/)
  const cTkNg = tim(ten, /^tk nguyen gia$/)
  const cTkKh = tim(ten, /^tk khau hao$/)
  const cTongKh = tim(ten, /^tong$/)
  const cLoai = tim(ten, /^loai tscd$/)
  const th = thang(ten, /^(gia tri khau hao tung thang › thang|thang \d+ › gia tri khau hao)/)
  const thang2 = Array(13).fill(-1)
  ten.forEach((t, c) => { const m = t && t.match(/^thang (\d{1,2}) › gia tri khau hao$/); if (m) thang2[+m[1]] = c })
  const cotThang = th.some(c => c >= 0) ? th : thang2
  const { dong, tong } = docDong(rows, batDau, ten, 0)
  const muc = dong.map(r => ({
    ma: String(r[0]).trim(), ten: String(r[cTen] ?? '').trim(), loai: cLoai >= 0 ? String(r[cLoai] ?? '').trim() : '',
    ngayTang: cNgayTang >= 0 ? ngay(r[cNgayTang]) : null, ngayKh: cNgayKh >= 0 ? ngay(r[cNgayKh]) : null, thoiGian: cTg >= 0 ? so(r[cTg]) : null,
    nguyenGia: lay(r, cNg), hmKy: cHmKy >= 0 ? lay(r, cHmKy) : (cTongKh >= 0 ? lay(r, cTongKh) : 0), hmLk: cHmLk >= 0 ? lay(r, cHmLk) : null,
    giam: cGiam >= 0 ? lay(r, cGiam) : 0, gtcl: cGtcl >= 0 ? lay(r, cGtcl) : null, tkNg: cTkNg >= 0 ? String(r[cTkNg] ?? '').trim() : '', tkKh: cTkKh >= 0 ? String(r[cTkKh] ?? '').trim() : '',
    thang: cotThang.some(c => c >= 0) ? cotThang.map(c => (c >= 0 ? lay(r, c) : 0)) : null,
  }))
  return { muc, tong, coLuyKe: cHmLk >= 0, coHmKy: cHmKy >= 0 || cTongKh >= 0, coGtcl: cGtcl >= 0 }
}

function docBanHang(ten, rows, batDau) {
  const c = {
    ngay: tim(ten, /^ngay hach toan$/), so: tim(ten, /^so chung tu$/), soHd: tim(ten, /^so hoa don$/), maKh: tim(ten, /^ma khach hang$/),
    tenKh: tim(ten, /^ten khach hang$/), maHang: tim(ten, /^ma hang$/), tenHang: tim(ten, /^ten hang$/), dvt: tim(ten, /^dvt$/),
    sl: tim(ten, /^tong so luong ban$/), ds: tim(ten, /^doanh so ban$/), ck: tim(ten, /^chiet khau$/), tl: tim(ten, /^gia tri tra lai$/),
    gg: tim(ten, /^gia tri giam gia$/), gv: tim(ten, /^gia von$/),
  }
  if (c.ds < 0 || c.ngay < 0) return null
  const { dong, tong } = docDong(rows, batDau, ten, c.ngay)
  const muc = dong.filter(r => ngay(r[c.ngay])).map(r => ({
    ngay: ngay(r[c.ngay]), so: String(r[c.so] ?? '').trim(), soHd: c.soHd >= 0 ? String(r[c.soHd] ?? '').trim() : '',
    kh: String(r[c.tenKh] ?? r[c.maKh] ?? '').trim(), maHang: c.maHang >= 0 ? String(r[c.maHang] ?? '').trim() : '', tenHang: c.tenHang >= 0 ? String(r[c.tenHang] ?? '').trim() : '',
    dvt: c.dvt >= 0 ? String(r[c.dvt] ?? '').trim() : '', sl: lay(r, c.sl), ds: lay(r, c.ds), giam: lay(r, c.ck) + lay(r, c.tl) + lay(r, c.gg),
    gv: c.gv >= 0 ? lay(r, c.gv) : null,
  }))
  return { muc, tong, coGiaVon: c.gv >= 0 }
}

function docCongTrinh(ten, rows, batDau) {
  const c = {
    ten: tim(ten, /^ten cong trinh$/), dt: tim(ten, /^doanh thu thuan$/), ddDau: tim(ten, /^do dang dau ky$/), cp: tim(ten, /^chi phi phat sinh( › cong)?$/),
    ddCuoi: tim(ten, /^do dang cuoi ky$/), gv: tim(ten, /^gia von hang ban$/), lai: tim(ten, /^lai\/lo$/),
  }
  const cCong = tim(ten, /^chi phi phat sinh › cong$/); if (cCong >= 0) c.cp = cCong
  const { dong, tong } = docDong(rows, batDau, ten, 0)
  const muc = dong.map(r => ({ ma: String(r[0]).trim(), ten: String(r[c.ten] ?? '').trim(), dt: lay(r, c.dt), ddDau: lay(r, c.ddDau), cp: lay(r, c.cp), ddCuoi: lay(r, c.ddCuoi), gv: lay(r, c.gv), lai: lay(r, c.lai) }))
  return { muc, tong }
}

function docGiaThanh(ten, rows, batDau, kyChu) {
  const cTong = tim(ten, /^gia thanh › tong$/)
  const cSl = tim(ten, /^so luong thanh pham$/)
  const cDv = tim(ten, /^gia thanh don vi$/)
  const { dong, tong } = docDong(rows, batDau, ten, 0)
  const muc = dong.map(r => ({ ma: String(r[0]).trim(), ten: String(r[1] ?? '').trim(), tong: lay(r, cTong), sl: lay(r, cSl), donGia: lay(r, cDv) }))
  return { muc, tong, ky: kyChu }
}

// Kỳ tính giá thành → các tháng [1..12] của năm mà kỳ phủ. Nhận "từ ngày 01/07/2025 đến ngày 30/09/2025", "Tháng 3 năm 2025",
// "Quý 2 năm 2025", "Năm 2025". Không nhận ra → null (không kết luận thiếu kỳ).
export function thangCuaKy(chu, nam) {
  const t = bo(chu)
  const ng = [...t.matchAll(/(\d{1,2})\/(\d{1,2})\/(20\d\d)/g)].map(m => ({ th: +m[2], nam: +m[3] }))
  if (ng.length >= 2) {
    const ra = []
    for (let y = ng[0].nam, m = ng[0].th; y < ng[1].nam || (y === ng[1].nam && m <= ng[1].th); m === 12 ? (m = 1, y++) : m++) if (y === nam) ra.push(m)
    return ra
  }
  let m = t.match(/thang (\d{1,2})\b/); if (m) return [+m[1]]
  m = t.match(/quy (\d)\b/); if (m) return [1, 2, 3].map(i => (+m[1] - 1) * 3 + i)
  if (/nam 20\d\d/.test(t) && !/ky|thang|quy/.test(t.replace(/ky tinh gia thanh/g, ''))) return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
  return null
}

// Một bảng (sheet) → null nếu không phải sổ phụ MISA trong danh sách; ngược lại { loai, nam, ...dữ liệu }
export function tachSoPhu(t, { namGoiY } = {}) {
  const rows = t.rows || []
  const td = timTieuDe(rows)
  if (!td) return null
  const cot = cotCua(rows, td.i)
  if (!cot) return null
  const nam = namCua(rows, td.i) || namGoiY || null
  const kyChu = rows.slice(td.i + 1, td.i + 3).map(r => r.filter(Boolean).join(' ')).find(s => /ky|thang|nam/i.test(bo(s))) || ''
  let d = null
  if (/^(ccdc|cptt)_/.test(td.ma)) d = docCcdcCptt(td.ma, cot.ten, rows, cot.batDau)
  else if (/^tscd_/.test(td.ma)) d = docTscd(td.ma, cot.ten, rows, cot.batDau)
  else if (td.ma === 'ban_hang') d = docBanHang(cot.ten, rows, cot.batDau)
  else if (td.ma === 'cong_trinh') d = docCongTrinh(cot.ten, rows, cot.batDau)
  else if (td.ma === 'gia_thanh') d = docGiaThanh(cot.ten, rows, cot.batDau, kyChu)
  if (!d) return null
  const kyGt = td.ma === 'gia_thanh' ? bo(kyChu) : ''
  const thang = td.ma === 'gia_thanh' && nam ? thangCuaKy(kyChu, nam) : null
  return { loai: td.ma, nam, ...d, ky: kyGt || undefined, thangKy: thang || undefined, soDong: d.muc.length, dau: chuKy(d) + '|' + (kyGt || '') }   // giá thành: tháng 7 và 8 cùng dòng tổng vẫn là 2 kỳ (VKP 2025)
}

// Chữ ký nội dung để bỏ file trùng (xuất 2 lần, "(1)") — cùng số dòng + cùng dòng tổng
const chuKy = d => d.muc.length + '|' + (d.tong ? d.tong.map(c => String(c ?? '')).join('|') : JSON.stringify(d.muc.slice(0, 3)))

// Gom theo năm: { [nam]: { [loai]: phần đã gộp } } — trùng nội dung bỏ; sổ bán hàng / giá thành chia tháng thì nối; loại cả năm lấy file NHIỀU DÒNG nhất
export function gopSoPhu(ds) {
  const ra = {}
  for (const x of ds) {
    if (!x.nam) continue
    const o = (ra[x.nam] ||= {})
    const a = (o[x.loai] ||= { loai: x.loai, phan: [] })
    if (a.phan.some(p => p.dau === x.dau)) continue
    a.phan.push(x)
  }
  for (const o of Object.values(ra)) for (const a of Object.values(o)) {
    if (a.loai === 'ban_hang' || a.loai === 'gia_thanh') {
      // Nối các file chia tháng / quý, nhưng MỖI THÁNG (sổ bán hàng) / MỖI KỲ (giá thành) CHỈ LẤY MỘT FILE — file nhiều dòng nhất của
      // tháng / kỳ đó (như bảng kê hóa đơn cả năm). HOÀNG TIẾN SG 2025: sổ chuẩn 1.319 dòng + bản chép một phần (819 dòng, tháng 6–10)
      // trong công văn giải trình, số chứng từ khác (BH00002 ↔ BH00001/25) và vài dòng khác số → khử trùng từng dòng vẫn lọt 3,6 triệu.
      const nhom = m => a.loai === 'ban_hang' ? (m.ngay ? m.ngay.getFullYear() * 100 + m.ngay.getMonth() + 1 : 'khong_ngay') : null
      const chon = new Map()   // tháng / kỳ → { p, muc }
      for (const p of a.phan) {
        const theo = new Map()
        if (a.loai === 'gia_thanh') theo.set(p.thangKy ? p.thangKy.join(',') : p.dau, p.muc)
        else for (const m of p.muc) { const k = nhom(m); if (!theo.has(k)) theo.set(k, []); theo.get(k).push(m) }
        for (const [k, muc] of theo) if (!chon.has(k) || muc.length > chon.get(k).muc.length) chon.set(k, { p, muc })
      }
      a.muc = [...chon.values()].flatMap(x => x.muc)
      a.boFile = a.phan.filter(p => ![...chon.values()].some(x => x.p === p)).length   // file bị bỏ hẳn (bản chép trùng)
      a.coGiaVon = a.phan.every(p => p.coGiaVon)
      if (a.loai === 'gia_thanh') a.thangKy = a.phan.some(p => !p.thangKy) ? null : [...new Set(a.phan.flatMap(p => p.thangKy))].sort((x, y) => x - y)
    }
    else { const p = [...a.phan].sort((x, y) => y.muc.length - x.muc.length)[0]; a.muc = p.muc; a.tong = p.tong; a.coThang = p.coThang; a.coLuyKe = p.coLuyKe; a.coHmKy = p.coHmKy; a.coGiaVon = p.coGiaVon; a.coGtcl = p.coGtcl }
    a.soFile = a.phan.length
  }
  return ra
}

// ---- so với bảng cân đối tài khoản ----
const T0 = { dnd: 0, dcd: 0, psn: 0, psc: 0, dnc: 0, dcc: 0 }
function tbGet(tb, tk) {
  if (!tb?.length) return null
  const ex = tb.find(r => r.tk === tk); if (ex) return ex
  const ch = tb.filter(r => r.tk.startsWith(tk)); if (!ch.length) return null
  const ml = Math.min(...ch.map(r => r.tk.length))
  return ch.filter(r => r.tk.length === ml).reduce((a, r) => { for (const k of Object.keys(T0)) a[k] += r[k] || 0; return a }, { tk, ...T0 })
}
const fm = v => Math.round(v).toLocaleString('vi-VN')
const st = (d, ref) => (Math.abs(d) <= 1 ? 'ok' : Math.abs(d) <= Math.max(1000, Math.abs(ref || 0) * 0.0005) ? 'round' : 'fail')
const cong = (ds, f) => ds.reduce((s, x) => s + (f(x) || 0), 0)

// Trả { RC: [...], Rk: [...] } cùng khuôn bộ máy
export function kiemSoPhu(sp, tb, nam) {
  const RC = [], Rk = []
  if (!sp) return { RC, Rk }
  const coTb = !!tb?.length
  const tg = k => tbGet(tb, k) || T0
  const row = (grp, n, a, b, la, lb, code) => { if (a == null || b == null) return; const d = a - b; RC.push({ grp, n, a, b, la, lb, d, st: st(d, b), code, causes: null, nguon: 'soPhu' }) }
  const phat = (code, sev, t, d, kn, items, amt) => Rk.push({ code, sev, t, d, kn, cb: 'QT.09 — kiểm tra dữ liệu cuối năm', cat: 'so', amt: amt || 0, items: (items || []).slice(0, 200) })
  const dNgay = x => (x ? `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}/${x.getFullYear()}` : '')
  const trongNam = x => x && x.getFullYear() === nam

  // Mục 12 — CCDC + chi phí trả trước ↔ 242
  const ccdc = sp.ccdc_so || sp.ccdc_th || sp.ccdc_pb, cptt = sp.cptt_pb || sp.cptt_th
  const pb = [...(ccdc?.muc || []).filter(m => !m.tk || m.tk.startsWith('242')), ...(cptt?.muc || []).filter(m => !m.tk || m.tk.startsWith('242'))]
  if (pb.length && coTb && tbGet(tb, '242')) {
    const nguon = [ccdc && 'CCDC', cptt && 'chi phí trả trước'].filter(Boolean).join(' + ')
    row('Sổ CCDC, chi phí trả trước', `Giá trị còn lại (${nguon}) ↔ dư Nợ 242 cuối năm`, cong(pb, m => m.conLai), tg('242').dnc, `Sổ ${nguon}`, 'Bảng cân đối TK 242', 'CCDC_242_DU')
    row('Sổ CCDC, chi phí trả trước', `Phân bổ trong năm (${nguon}) ↔ phát sinh Có 242`, cong(pb, m => m.pbKy), tg('242').psc, `Sổ ${nguon}`, 'Bảng cân đối TK 242', 'CCDC_242_PB')
    if (!cptt && ccdc && RC.some(r => r.code === 'CCDC_242_DU' && r.st === 'fail')) phat('THIEU_CPTT', 'NHO', 'Chưa có bảng phân bổ chi phí trả trước', 'Đối chiếu 242 chỉ dùng sổ CCDC — nếu công ty có chi phí trả trước (thuê nhà, phần mềm…) phần chênh có thể nằm ở đó.', 'Xuất thêm "Bảng tính phân bổ chi phí trả trước" cả năm.')
  }
  const dai = pb.filter(m => (m.ky || 0) > 36)
  if (dai.length) phat('CCDC_36T', 'TY', `${dai.length} khoản phân bổ quá 36 tháng`, 'CCDC / chi phí trả trước phân bổ tối đa 3 năm (TT 45/2013, TT 96/2015).', 'Sửa số kỳ phân bổ ≤ 36; phần đã phân bổ vượt kỳ hạn điều chỉnh.', dai.map(m => ({ d: dNgay(m.ngay), so: m.ma, dg: `${m.ten} — ${m.ky} kỳ`, amt: m.giaTri })), cong(dai, m => m.giaTri))
  const lon = (ccdc?.muc || []).filter(m => trongNam(m.ngay) && m.giaTri >= 30e6)
  if (lon.length) phat('CCDC_30TR', 'NHO', `${lon.length} CCDC ghi tăng trong năm giá trị ≥ 30 triệu`, 'Tài sản ≥ 30 triệu, dùng trên 1 năm là TSCĐ (TT 45/2013) — xem lại có phải ghi TSCĐ, trích khấu hao không.', 'Đối chiếu hóa đơn, công dụng; đủ điều kiện thì chuyển sang TSCĐ.', lon.map(m => ({ d: dNgay(m.ngay), so: m.ma, dg: m.ten, amt: m.giaTri })), cong(lon, m => m.giaTri))
  // Tháng trống giữa hai tháng có số = quên chạy bút toán (lấy cột tháng ở bất kỳ bảng nào có)
  const hoThang = ds => { const t = Array(13).fill(0); ds.forEach(m => m.thang.forEach((v, i) => { t[i] += v || 0 })); const ho = []; for (let i = 2; i <= 11; i++) if (t[i] === 0 && t[i - 1] > 0 && t[i + 1] > 0) ho.push(i); return ho }
  const tongThang = ['ccdc_so', 'ccdc_th', 'ccdc_pb', 'cptt_pb', 'cptt_th'].map(k => sp[k]).filter(x => x?.coThang).flatMap(x => x.muc).filter(m => m.thang)
  if (tongThang.length) {
    const ho = hoThang(tongThang)
    if (ho.length) phat('CCDC_THANG', 'TY', `Tháng ${ho.join(', ')} không phân bổ CCDC / chi phí trả trước`, 'Tháng trước và sau đều có phân bổ — có thể quên chạy bút toán phân bổ.', 'Mở MISA chạy lại "Phân bổ chi phí" cho tháng thiếu.')
  }

  // Mục 13 — TSCĐ ↔ 211/213, 214
  const ts = sp.tscd_so || sp.tscd_kh
  if (ts?.muc.length && coTb) {
    const huuHinh = ts.muc.filter(m => !m.tkNg || /^21[12]/.test(m.tkNg)), voHinh = ts.muc.filter(m => /^213/.test(m.tkNg))
    const tkNg = voHinh.length ? (tbGet(tb, '211') ? tg('211').dnc : 0) + tg('213').dnc : tg('211').dnc
    if (tbGet(tb, '211') || tbGet(tb, '213')) row('Sổ tài sản cố định', `Nguyên giá (${TEN_LOAI[ts.loai]}) ↔ dư Nợ 211${voHinh.length ? ' + 213' : ''}`, cong([...huuHinh, ...voHinh], m => m.nguyenGia - (m.giam || 0)), tkNg, TEN_LOAI[ts.loai], 'Bảng cân đối TK 211' + (voHinh.length ? '/213' : ''), 'TSCD_NG')
    if (sp.tscd_so?.coLuyKe && tbGet(tb, '214')) row('Sổ tài sản cố định', 'Hao mòn lũy kế (sổ TSCĐ) ↔ dư Có 214', cong(sp.tscd_so.muc, m => m.hmLk), tg('214').dcc, 'Sổ tài sản cố định', 'Bảng cân đối TK 214', 'TSCD_HM')
    // Đề xuất của phòng ISO (10/12/2026): giá trị còn lại trên sổ TSCĐ = dư Nợ 211 (+213) − dư Có 214
    if (sp.tscd_so?.coGtcl && tbGet(tb, '214')) row('Sổ tài sản cố định', `Giá trị còn lại (sổ TSCĐ) ↔ dư Nợ 211${voHinh.length ? ' + 213' : ''} − dư Có 214`, cong(sp.tscd_so.muc, m => m.gtcl), tkNg - tg('214').dcc, 'Sổ tài sản cố định', 'Bảng cân đối 211' + (voHinh.length ? '/213' : '') + ' − 214', 'TSCD_GTCL')
    const kh = sp.tscd_so?.coHmKy ? sp.tscd_so : sp.tscd_kh
    if (kh && tbGet(tb, '214')) row('Sổ tài sản cố định', `Khấu hao trong năm (${TEN_LOAI[kh.loai]}) ↔ phát sinh Có 214`, cong(kh.muc, m => m.hmKy), tg('214').psc, TEN_LOAI[kh.loai], 'Bảng cân đối TK 214', 'TSCD_KH')
  }
  if (ts?.muc.length) {
    const nho = ts.muc.filter(m => trongNam(m.ngayTang) && m.nguyenGia > 0 && m.nguyenGia < 30e6)
    if (nho.length) phat('TSCD_30TR', 'TY', `${nho.length} TSCĐ ghi tăng trong năm nguyên giá dưới 30 triệu`, 'Dưới 30 triệu không đủ tiêu chuẩn TSCĐ (TT 45/2013) — phải ghi CCDC / chi phí trả trước.', 'Chuyển sang CCDC, phân bổ tối đa 36 tháng.', nho.map(m => ({ d: dNgay(m.ngayTang), so: m.ma, dg: m.ten, amt: m.nguyenGia })), cong(nho, m => m.nguyenGia))
    const oto = ts.muc.filter(m => m.nguyenGia > 1.6e9 && /o to|xe (con|du lich|hoi)|vinfast|toyota|mercedes|lexus|ford|honda|mazda|kia|hyundai/.test(bo(m.ten)) && !/tai|pick ?up|ban tai/.test(bo(m.ten)))
    if (oto.length) phat('TSCD_OTO', 'TY', `${oto.length} ô tô nguyên giá trên 1,6 tỷ`, 'Ô tô chở người ≤ 9 chỗ: khấu hao phần nguyên giá vượt 1,6 tỷ KHÔNG được trừ khi tính thuế TNDN (TT 96/2015 điều 4).', 'Tách khấu hao phần vượt, loại khỏi chi phí được trừ ở 03/TNDN (chỉ tiêu B4).', oto.map(m => ({ d: dNgay(m.ngayTang), so: m.ma, dg: m.ten, amt: m.nguyenGia })), cong(oto, m => m.nguyenGia - 1.6e9))
  }

  const khThang = [sp.tscd_kh, sp.tscd_so].filter(Boolean).flatMap(x => x.muc).filter(m => m.thang)
  if (khThang.length) {
    const ho = hoThang(khThang)
    if (ho.length) phat('TSCD_THANG', 'TY', `Tháng ${ho.join(', ')} không trích khấu hao TSCĐ`, 'Tháng trước và sau đều có khấu hao — có thể quên chạy bút toán khấu hao.', 'Mở MISA chạy lại "Tính khấu hao TSCĐ" cho tháng thiếu.')
  }

  // Mục 10 — sổ chi tiết bán hàng ↔ 511, 632; dòng hàng không có giá vốn; mặt hàng bán dưới giá vốn
  const bh = sp.ban_hang
  if (bh?.muc.length) {
    const ds = bh.muc.filter(m => trongNam(m.ngay))
    if (coTb && tbGet(tb, '511')) row('Sổ chi tiết bán hàng', 'Doanh số (sổ chi tiết bán hàng) ↔ phát sinh Có 511', cong(ds, m => m.ds), tg('511').psc, 'Sổ chi tiết bán hàng', 'Bảng cân đối TK 511', 'BH_511')
    if (bh.coGiaVon && coTb && tbGet(tb, '632')) row('Sổ chi tiết bán hàng', 'Giá vốn (sổ chi tiết bán hàng) ↔ phát sinh Nợ 632', cong(ds, m => m.gv), tg('632').psn, 'Sổ chi tiết bán hàng', 'Bảng cân đối TK 632', 'BH_632')
    if (bh.coGiaVon) {
      const dichVu = m => !m.dvt || /dich vu|^dv$|cuoc|^phi|^lan$|^gio$|^thang$|^goi$|^cong$|^chuyen$|^ngay$|^nam$|^m2$|^km$/.test(bo(m.dvt))
      const khong = ds.filter(m => m.ds > 0 && !m.gv && m.maHang && !dichVu(m))
      if (khong.length) phat('BH_KHONG_GV', 'TY', `${khong.length} dòng bán hàng hóa không có giá vốn`, 'Hóa đơn bán hàng hóa nhưng chưa xuất kho / chưa tính giá xuất kho (giá vốn = 0).', 'Kiểm tra chứng từ bán hàng có "Kiêm phiếu xuất kho"; chạy lại Tính giá xuất kho cả năm.', khong.map(m => ({ d: dNgay(m.ngay), so: m.so, dg: `${m.tenHang || m.maHang} (${m.dvt || 'không ĐVT'})`, amt: m.ds })), cong(khong, m => m.ds))
      const theoHang = new Map()
      for (const m of ds) { if (!m.maHang) continue; const h = theoHang.get(m.maHang) || { ten: m.tenHang, ds: 0, giam: 0, gv: 0 }; h.ds += m.ds; h.giam += m.giam; h.gv += m.gv || 0; theoHang.set(m.maHang, h) }
      const lo = [...theoHang].filter(([, h]) => h.gv > 0 && h.ds - h.giam > 0 && h.gv > (h.ds - h.giam) * 1.0001).sort((a, b) => (b[1].gv - b[1].ds) - (a[1].gv - a[1].ds))
      if (lo.length) phat('BH_LO', 'NHO', `${lo.length} mặt hàng cả năm bán dưới giá vốn`, 'Giá vốn lớn hơn doanh thu thuần của mặt hàng — có thể sai giá xuất kho, sai mã hàng, hoặc bán lỗ thật (cần giải trình).', 'Xem thẻ kho từng mã; kiểm tra đơn vị tính, giá nhập.', lo.map(([ma, h]) => ({ d: '', so: ma, dg: `${h.ten} — doanh thu ${fm(h.ds - h.giam)}, giá vốn ${fm(h.gv)}`, amt: h.gv - (h.ds - h.giam) })), cong(lo, ([, h]) => h.gv - (h.ds - h.giam)))
    }
  }

  // Mục 11 — bảng tính giá thành phải phủ đủ các kỳ tới tháng 12 (từ kỳ đầu tiên có file — công ty mới sản xuất giữa năm không bị báo)
  const gt = sp.gia_thanh
  if (gt?.thangKy?.length) {
    const tu = gt.thangKy[0], thieu = []
    for (let m = tu; m <= 12; m++) if (!gt.thangKy.includes(m)) thieu.push(m)
    if (thieu.length) {
      const quy = [1, 2, 3, 4].filter(q => [0, 1, 2].every(i => thieu.includes((q - 1) * 3 + 1 + i)))
      const chu = quy.length && quy.length * 3 === thieu.length ? 'quý ' + quy.join(', ') : 'tháng ' + thieu.join(', ')
      phat('GT_THIEU_KY', 'TY', `Bảng tính giá thành thiếu kỳ: ${chu}`, `Có ${gt.phan.length} file bảng tính giá thành (từ tháng ${tu}) nhưng không có kỳ ${chu} — có thể chưa tính giá thành kỳ đó hoặc quên xuất.`, 'Mở MISA kiểm tra đã tính giá thành kỳ thiếu chưa; xuất bổ sung bảng tính giá thành của kỳ đó vào thư mục.', gt.phan.map(p => ({ d: '', so: p.thangKy ? 'Tháng ' + p.thangKy[0] + '–' + p.thangKy[p.thangKy.length - 1] : '', dg: p.ky || '', amt: 0 })))
    }
  }

  // Mục 11 — lãi lỗ công trình ↔ 154
  const ct = sp.cong_trinh
  if (ct?.muc.length) {
    if (coTb && tbGet(tb, '154')) row('Sổ giá thành, công trình', 'Dở dang cuối kỳ (lãi lỗ theo công trình) ↔ dư Nợ 154', cong(ct.muc, m => m.ddCuoi), tg('154').dnc, 'Lãi lỗ theo công trình', 'Bảng cân đối TK 154', 'CT_154')
    const coDtConDd = ct.muc.filter(m => m.dt > 0 && m.ddCuoi > 0)
    if (coDtConDd.length) phat('CT_DT_DD', 'TY', `${coDtConDd.length} công trình đã có doanh thu nhưng còn chi phí dở dang`, 'Công trình đã ghi doanh thu thì chi phí tương ứng phải kết chuyển giá vốn; còn dở dang là giá vốn bị ghi thiếu (lãi ảo) — trừ khi công trình mới nghiệm thu một phần.', 'Đối chiếu biên bản nghiệm thu; kết chuyển 154 → 632 phần tương ứng doanh thu.', coDtConDd.map(m => ({ d: '', so: m.ma, dg: `${m.ten} — doanh thu ${fm(m.dt)}`, amt: m.ddCuoi })), cong(coDtConDd, m => m.ddCuoi))
    const dtKhongGv = ct.muc.filter(m => m.dt > 0 && !m.gv)
    if (dtKhongGv.length) phat('CT_DT_GV0', 'TY', `${dtKhongGv.length} công trình có doanh thu nhưng giá vốn bằng 0`, 'Doanh thu không đi kèm giá vốn.', 'Kiểm tra tập hợp chi phí cho công trình.', dtKhongGv.map(m => ({ d: '', so: m.ma, dg: m.ten, amt: m.dt })), cong(dtKhongGv, m => m.dt))
    const treo = ct.muc.filter(m => m.ddCuoi > 0 && !m.cp && !m.dt && m.ddDau === m.ddCuoi)
    if (treo.length) phat('CT_TREO', 'NHO', `${treo.length} công trình dở dang không phát sinh gì trong năm`, 'Chi phí dở dang treo từ năm trước, cả năm không phát sinh chi phí lẫn doanh thu.', 'Xem công trình đã dừng / hủy chưa; xử lý chi phí treo.', treo.map(m => ({ d: '', so: m.ma, dg: m.ten, amt: m.ddCuoi })), cong(treo, m => m.ddCuoi))
  }

  // Mục 5, 6, 8, 17 — số dư cuối năm cần giải trình (chỉ cần bảng cân đối)
  if (coTb) {
    const du = (tks, ben) => tks.map(k => [k, tbGet(tb, k)]).filter(([, r]) => r && (ben === 'n' ? r.dnc : r.dcc) > 0)
    const liet = (code, tks, ben, t, d, kn) => { const x = du(tks, ben); if (x.length) phat(code, 'NHO', t, d, kn, x.map(([k, r]) => ({ d: '', so: 'TK ' + k, dg: '', amt: ben === 'n' ? r.dnc : r.dcc })), cong(x, ([, r]) => (ben === 'n' ? r.dnc : r.dcc))) }
    liet('DU_141', ['141'], 'n', 'Tạm ứng (141) còn dư cuối năm', 'QT.09 mục 5: tạm ứng phải tất toán cuối năm; người nhận phải có tên trên bảng lương.', 'Xuất "Tổng hợp công nợ nhân viên", thu hồi / hoàn ứng từng người.')
    liet('DU_1388', ['1388'], 'n', 'Phải thu khác (1388) còn dư cuối năm', 'QT.09 mục 6: rà từng khoản chi hộ / phải thu khác, tất toán cuối năm.', 'Đối chiếu từng đối tượng trên sổ chi tiết 1388.')
    liet('DU_KYQUY', ['244', '1386'], 'n', 'Ký quỹ, ký cược (244 / 1386) còn dư', 'QT.09 mục 8: đối chiếu hợp đồng đặt cọc; hợp đồng hết hạn mà còn dư là treo.', 'Liệt kê theo hợp đồng; khoản đã cấn trừ / hoàn trả thì tất toán.')
    liet('DU_NHAN_KQ', ['344', '3386'], 'c', 'Nhận ký quỹ (344 / 3386) còn dư', 'QT.09 mục 8: xem có phải tiền đặt cọc thật hay là ứng trước tiền hàng (131).', 'Đối chiếu hợp đồng với khách.')
    liet('DU_VAY', ['341', '3411', '3412'], 'c', 'Vay (341) còn dư cuối năm', 'QT.09 mục 17: đối chiếu xác nhận dư nợ vay; tách phần dài hạn đến hạn trả trong 12 tháng; vay khi chưa góp đủ vốn / vay bên liên kết thì kiểm lãi vay được trừ.', 'Lấy xác nhận số dư của bên cho vay; kiểm hồ sơ vốn góp.')
  }
  return { RC, Rk }
}

// Mô tả ngắn cho danh sách "File đã đọc"
export function ghiChuSoPhu(x) {
  return `${x.soDong} dòng · ${TEN_LOAI[x.loai]}${x.ky ? ' · ' + x.ky : ''}`
}
