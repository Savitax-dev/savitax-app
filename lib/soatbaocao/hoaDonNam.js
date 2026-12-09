// Bảng kê hóa đơn CẢ NĂM cho bộ máy Soát xét năm — dùng CHUNG bộ đọc với Soát kỳ (lib/phanTich/doc/bangKe.js), 30/11/2026.
//
// Vì sao không để bộ máy tự đọc: (1) bộ máy nhận MỌI bảng kê cổng là bán ra vì file cổng có cả cột "MST người mua" — mua vào
// thành bán ra; (2) mỗi file đọc sau GHI ĐÈ file trước (bản offline chỉ nạp một file mỗi loại) — thư mục thật 21 file bảng kê
// (JVG 2026) chỉ còn đúng Q3. Ở đây: nhận chiều theo MST công ty, gom mọi file, bỏ trùng theo hóa đơn.
//
// Chống cộng đôi cổng ↔ phần mềm: mỗi THÁNG + CHIỀU chỉ lấy MỘT nguồn — bảng kê cổng, tháng nào không có mới lấy phần mềm
// (cùng luật với màn Tăng trưởng). Không trộn hai nguồn trong một tháng: bảng kê cổng mua vào có khi thiếu cột MST người bán,
// bảng kê phần mềm thiếu ký hiệu, nên khớp từng hóa đơn giữa hai bên là không chắc. So cổng ↔ phần mềm là việc của tab Bảng kê.
import { docBangKe } from '../phanTich/doc/bangKe.js'
import { gopHoaDon } from '../phanTich/soatKy.js'
import { goiYTheoTen } from '../phanTich/thuMuc.js'
import { mstDauTen } from '../phanTich/docHoSo.js'

const khongSo0 = m => String(m || '').replace(/\D/g, '').slice(0, 10).replace(/^0+/, '')
const namCua = h => (h.ngay ? +h.ngay.slice(0, 4) : null)
const nhieuNhat = ds => { const m = new Map(); for (const x of ds) if (x) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null }

// Tên file nói rõ MỘT chiều ("DANH SÁCH HÓA ĐƠN BÁN RA.xlsx", "…MUA VÀO…") → lấy chiều đó. File cổng tải theo kỳ có khi chỉ có cột
// MST của BÊN KIA (bán ra: chỉ "MST người mua") nên không dò được chiều theo MST công ty — ĐẠI KHANG PHÁT Q1/2025 bị bỏ cả hai file
// (09/12/2026). Tên có cả hai chiều ("Bảng kê MV-BR") thì không đoán — để tên sheet / MST quyết.
function chieuTheoChu(ten) {
  const s = String(ten || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toUpperCase().replace(/[^A-Z]/g, '')
  const ra = /BANRA/.test(s), vao = /MUAVAO/.test(s)
  return ra && !vao ? 'ban_ra' : vao && !ra ? 'mua_vao' : null
}

// File cổng mang MST của công ty KHÁC ở đầu tên → không tính (như Soát kỳ)
export function fileCuaCongTyKhac(tenFile, mstCty) {
  const m = mstDauTen(tenFile)
  return !!(m && mstCty && m !== khongSo0(mstCty))
}

// Một bảng (sheet) có phải bảng kê hóa đơn đọc chắc được không. t: { name, rows } như docBang.
// → { chieu, nguon: 'cong'|'pm', hoaDon, nam } | { boQua: lý do } | null (không phải bảng kê / mẫu lạ → để bộ máy tự xử lý)
export function tachBangKe(t, { tenFile = '', mstCty = '' } = {}) {
  const kq = docBangKe([{ ten: t.name || '', hang: t.rows || [] }], { chieu: goiYTheoTen(tenFile)?.chieu || chieuTheoChu(tenFile) || null, mstCty })[0]
  if (!kq || kq.mau === 'khac' || kq.mau === 'tk_pm' || !kq.hoaDon.length) return null
  if (!kq.chieu) return { boQua: 'chưa xác định được mua vào hay bán ra' }
  return { chieu: kq.chieu, nguon: kq.mau === 'cong' ? 'cong' : 'pm', hoaDon: kq.hoaDon, nam: nhieuNhat(kq.hoaDon.map(namCua)) }
}

// ds: [{ chieu, nguon, hoaDon, nam, muc2 }] → Map năm → { ban_ra: [hóa đơn], mua_vao: [...], nguon: { ban_ra: {'2026-01':'cong'} … } }
// Năm chỉ lấy khi có ít nhất một bảng kê mà phần lớn hóa đơn thuộc năm đó (vài hóa đơn 12/2025 kê trễ trong quý 1/2026 không đẻ ra năm 2025).
export function gopNam(ds) {
  const cacNam = new Set(ds.map(b => b.nam).filter(Boolean)), ra = new Map()
  for (const nam of [...cacNam].sort()) {
    const o = { ban_ra: [], mua_vao: [], nguon: { ban_ra: {}, mua_vao: {} } }
    for (const chieu of ['ban_ra', 'mua_vao']) {
      // Thư mục 2. HÓA ĐƠN trước: cùng một hóa đơn thì giữ bản có trạng thái của cổng
      const b = ds.filter(x => x.chieu === chieu).sort((x, y) => (y.muc2 ? 1 : 0) - (x.muc2 ? 1 : 0))
      for (let t = 1; t <= 12; t++) {
        const ma = `${nam}-${String(t).padStart(2, '0')}`
        const lay = nguon => gopHoaDon(b.filter(x => x.nguon === nguon).map(x => x.hoaDon.filter(h => h.ngay?.startsWith(ma))))
        let hd = lay('cong'), nguon = 'cong'
        if (!hd.length) { hd = lay('pm'); nguon = 'pm' }
        if (!hd.length) continue
        o[chieu].push(...hd)
        o.nguon[chieu][ma] = nguon
      }
    }
    if (o.ban_ra.length || o.mua_vao.length) ra.set(nam, o)
  }
  return ra
}

// Thuế suất thực của hóa đơn (thuế ÷ tiền) khi đúng một mức; hóa đơn nhiều thuế suất để trống
export function thueSuatChu(h) {
  if (!h.tienChuaThue || h.thue == null) return ''
  const r = Math.abs(h.thue / h.tienChuaThue)
  const m = [0, 5, 8, 10].find(x => Math.abs(r - x / 100) < 0.0006)
  return m == null ? '' : m + '%'
}

// Bảng chuẩn để đưa vào bộ máy (bộ máy đọc theo tên cột) — một dòng một hóa đơn, kèm trạng thái cổng để bộ máy tự bỏ hóa đơn hủy
export function bangChoBoMay(chieu, hoaDon) {
  const ai = chieu === 'ban_ra' ? 'mua' : 'bán'
  const ngay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12) }
  return {
    name: chieu === 'ban_ra' ? 'Bảng kê bán ra' : 'Bảng kê mua vào', kind: chieu === 'ban_ra' ? 'hdr' : 'hdv', rows: [
      ['Ký hiệu hóa đơn', 'Số hóa đơn', 'Ngày lập', `MST người ${ai}`, `Tên người ${ai}`, 'Tiền chưa thuế', 'Tiền thuế', 'Tổng tiền thanh toán', 'Thuế suất', 'Trạng thái hóa đơn'],
      ...hoaDon.map(h => [h.kyHieu || '', h.so, ngay(h.ngay), h.mst || '', h.ten || '', h.tienChuaThue ?? 0, h.thue ?? 0, (h.tienChuaThue || 0) + (h.thue || 0), thueSuatChu(h), h.trangThai || '']),
    ],
  }
}
