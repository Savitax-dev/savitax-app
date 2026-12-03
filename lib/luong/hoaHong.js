import { docCtyDacThu } from '../ctyDacThu.js'
// Phân hệ Tiền lương — HOA HỒNG GIỚI THIỆU KHÁCH (sql/39, anh chốt 22–23/10/2026). BƯỚC 2 của phân hệ.
//
// Kỳ lương tháng N, mỗi người giới thiệu X:
//   1. Công ty của X: clients.gioi_thieu_boi = X và gioi_thieu_tu ≤ tháng N.
//   2. BẬC: đếm công ty của X ĐANG dùng dịch vụ trong tháng N → % theo luong_hoa_hong_bac (mốc lớn nhất ≤ số đếm).
//      Không còn công ty nào đang dùng (đều đã ngưng) mà vẫn thu được nợ cũ → lấy bậc THẤP NHẤT.
//   3. TIỀN: phần khách trả THÊM kể từ lần chốt trước = tiền đã thu hiện tại − phần đã ghi trong sổ
//      luong_hoa_hong_so ở các kỳ lương KHÁC, theo từng (công ty, nguồn, kỳ): phí kế toán, phí HCNS, dịch vụ
//      khác (hồ sơ + thu lẻ), thu nợ tồn. Chỉ tính kỳ ≥ tháng bắt đầu hưởng. Xoá nợ không phải tiền thu.
//   4. HOA HỒNG từng dòng = tiền thêm ÷ 1,08 (tách VAT) × % (làm tròn đồng); tổng = cộng các dòng.
// Ghi sổ lúc CHỐT bảng lương; mở chốt xoá ghi nhận tháng đó (app/api/admin/luong/chot).

const pad = n => String(n).padStart(2, '0')
export const VAT = 1.08

// Bậc: [{ tu_so_cty, ty_le, tu_doanh_so? }]. soCty = số công ty đang dùng dịch vụ; doanhSo = tổng phí dịch vụ hằng tháng
// (chưa VAT) của các công ty đó. Chính sách "Lợi ích hợp tác" (anh chốt 01/11/2026, sql/46): ĐIỀU KIỆN NÀO ĐẾN TRƯỚC — lấy
// tỉ lệ CAO HƠN giữa bậc theo số khách và bậc theo doanh số.
export function tyLeTheoBac(bac, soCty, doanhSo = 0) {
  const ds = [...(bac || [])].map(b => ({ tu: Number(b.tu_so_cty), tl: Number(b.ty_le), tuDs: b.tu_doanh_so == null || b.tu_doanh_so === '' ? null : Number(b.tu_doanh_so) }))
    .filter(b => b.tu >= 1 && b.tl > 0).sort((a, b) => a.tu - b.tu)
  if (!ds.length) return 0
  let tl = 0
  for (const b of ds) if (soCty >= b.tu) tl = b.tl
  for (const b of ds) if (b.tuDs !== null && (Number(doanhSo) || 0) >= b.tuDs) tl = Math.max(tl, b.tl)
  return soCty === 0 && !tl ? ds[0].tl : tl
}

// congTy: [{ id, ten, ma, gioiThieuBoi, gioiThieuTu ('YYYY-MM-DD'), dangDung (tháng N) }]
// thu:    [{ client_id, nguon, ky, kyThang ('YYYY-MM'), thangThu ('YYYY-MM'), khongTinh?, so_tien }] — số đã thu LUỸ KẾ hiện tại của từng khoá.
//         thangThu = tháng KHÁCH TRẢ: ngày ghi trong ghi chú khoản thu (thangTrongGhiChu) nếu có, không thì THÁNG GHI NHẬN THU
//         (giờ VN, created_at — cùng quy ước "ngày thu" của báo cáo Phí đã thu). Hoa hồng
//         tính theo THỜI ĐIỂM KHÁCH TRẢ, không theo kỳ phí (anh chốt 03/11/2026: tiền vào 05/10 trả phí T9 → hoa hồng
//         tháng 10): chỉ tính khoá có thangThu trong [tháng bắt đầu hưởng, tháng N]; ghi sau tháng N → để kỳ lương sau.
// daTinh: Map 'client|nguon|ky' → tổng so_tien đã ghi sổ ở các kỳ lương KHÁC tháng N
export function tinhHoaHong({ congTy, thu, daTinh, bac, nam, thang }) {
  const moc = nam + '-' + pad(thang)
  const theoCty = new Map(congTy.filter(c => c.gioiThieuBoi && c.gioiThieuTu && String(c.gioiThieuTu).slice(0, 7) <= moc).map(c => [c.id, c]))
  const kq = new Map()
  const lay = id => {
    if (!kq.has(id)) kq.set(id, { soCty: 0, soCtyTong: 0, doanhSo: 0, tyLe: 0, tienThem: 0, chuaVat: 0, hoaHong: 0, chiTiet: [] })
    return kq.get(id)
  }
  for (const c of theoCty.values()) { const x = lay(c.gioiThieuBoi); x.soCtyTong++; if (c.dangDung) { x.soCty++; x.doanhSo += Number(c.phiThang) || 0 } }
  for (const [, x] of kq) x.tyLe = tyLeTheoBac(bac, x.soCty, x.doanhSo)
  for (const t of thu) {
    const c = theoCty.get(t.client_id)
    const thangThu = String(t.thangThu || t.kyThang)
    if (!c || t.khongTinh || thangThu < String(c.gioiThieuTu).slice(0, 7) || thangThu > moc) continue
    const them = Math.round((Number(t.so_tien) || 0) - (daTinh.get(t.client_id + '|' + t.nguon + '|' + t.ky) || 0))
    if (!them) continue
    const x = lay(c.gioiThieuBoi)
    // công ty thu phí KHÔNG VAT (lib/ctyDacThu.js): không chia 1,08
    const heSo = c.khongVat ? 1 : VAT
    const hh = Math.round(them / heSo * x.tyLe / 100)
    x.tienThem += them; x.chuaVat += Math.round(them / heSo); x.hoaHong += hh
    x.chiTiet.push({ client_id: c.id, ten: c.ten, ma: c.ma, nguon: t.nguon, ky: t.ky, kyThang: t.kyThang, thangThu, so_tien: them, ty_le: x.tyLe, hoa_hong: hh, khong_vat: !!c.khongVat })
  }
  return kq
}

// ── Đọc dữ liệu (máy chủ) ────────────────────────────────────────────────────────
// Tháng ghi nhận thu theo giờ VN ('YYYY-MM'); không có created_at → null (tinhHoaHong lùi về kỳ phí).
const thangVN = iso => iso ? new Date(new Date(iso).getTime() + 7 * 3600e3).toISOString().slice(0, 7) : null

// Ngày KHÁCH TRẢ nhân viên ghi trong ghi chú khoản thu (anh duyệt 03/11/2026 — ca TENNOODLES: khách trả 16/09 nhưng nhập
// app 01/10 → không được tính vào hoa hồng T10). Ưu tiên ngày đứng sau chữ "ngày"; không có thì lấy ngày DUY NHẤT trong
// ghi chú (vd "29-10-2026"); nhiều ngày mà không có chữ "ngày" → không đoán. Trả 'YYYY-MM' hoặc null.
export function thangTrongGhiChu(note) {
  const s = String(note || '')
  const sauChuNgay = /ng[aà]y\s*(\d{1,2})\s*[\/.\-]\s*(\d{1,2})\s*[\/.\-]\s*(20\d{2})/i.exec(s)
  const tatCa = [...s.matchAll(/(\d{1,2})\s*[\/.\-]\s*(\d{1,2})\s*[\/.\-]\s*(20\d{2})/g)]
  // Chỉ biết THÁNG khách trả (vd "Khách trả tháng 9/2026" — ca TRUNGKIENTHINH, anh xác nhận 03/11/2026)
  const traThang = !sauChuNgay && /tr[ảa]\s+(?:trong\s+)?th[áa]ng\s*(\d{1,2})\s*[\/.\-]\s*(20\d{2})/i.exec(s)
  if (traThang) { const t = +traThang[1]; return t >= 1 && t <= 12 ? traThang[2] + '-' + String(t).padStart(2, '0') : null }
  const m = sauChuNgay || (tatCa.length === 1 ? tatCa[0] : null)
  if (!m) return null
  const d = +m[1], t = +m[2]
  if (t < 1 || t > 12 || d < 1 || d > 31) return null
  return m[3] + '-' + String(t).padStart(2, '0')
}
// THÁNG TIỀN VỀ theo Đối soát ngân hàng (anh báo 03/12/2026: VNQC, Mì cay Tân Sơn Nhì tiền về 30/11 nhưng ghi app 01–03/12 → hoa hồng
// bị dời sang tháng 12). Khoản thu khớp một giao dịch ngân hàng CỦA CÔNG TY ĐÓ (đã ghi qua đối soát hoặc "tự khớp sổ"): cùng số tiền
// — hoặc bằng tổng các dòng ghi cùng lúc (trả gộp nhiều kỳ) — tiền về trước lúc ghi tối đa 20 ngày → lấy tháng tiền về.
// gd: [{ tx_time, amount }] của công ty; tongCung: tổng các dòng của công ty ghi cùng phút với dòng này. Trả 'YYYY-MM' | null.
export function thangTienVe(r, gd, tongCung) {
  if (!r?.created_at || !gd?.length) return null
  const ghi = Date.parse(r.created_at), so = Number(r.amount) || 0
  if (!so) return null
  const hop = gd.filter(g => {
    const t = Date.parse(g.tx_time), a = Number(g.amount) || 0
    return t <= ghi + 3600e3 && t >= ghi - 20 * 86400e3 && (a === so || (tongCung > so && a === tongCung))
  }).sort((a, b) => Date.parse(b.tx_time) - Date.parse(a.tx_time))
  return hop.length ? thangVN(hop[0].tx_time) : null
}
// Ưu tiên: ngày ghi trong ghi chú → ngày tiền về theo Đối soát NH → tháng ghi lên app
const thangThuCua = (r, gd, tongCung) => thangTrongGhiChu(r.note) || thangTienVe(r, gd, tongCung) || thangVN(r.created_at)
// Tổng các dòng ghi cùng phút của mỗi công ty (trả gộp nhiều kỳ tạo nhiều dòng một lúc)
const khoaPhut = (cty, iso) => cty + '|' + String(iso || '').slice(0, 16)
function tongTheoPhut(rows, ctyCua) {
  const m = new Map()
  for (const r of rows) { const k = khoaPhut(ctyCua(r), r.created_at); m.set(k, (m.get(k) || 0) + (Number(r.amount) || 0)) }
  return m
}
// Ghi chú có "không tính hoa hồng" → khoản này KHÔNG bao giờ vào hoa hồng (anh duyệt 03/11/2026 — ca Gold Tea: tháng 10 khách
// chỉ CK 06/10 cho kỳ T9, khoản thu nợ tồn T8 ghi cùng ngày không có tiền vào tháng 10). Ghi kèm lý do trong ghi chú.
export const khongTinhHoaHong = note => /kh[ôo]ng\s+t[íi]nh\s+hoa\s+h[ồo]ng/i.test(String(note || ''))
async function docHet(q) {
  const out = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await q().order('id').range(from, from + 999)
    if (error) throw new Error(error.message)
    out.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  return out
}

// Hoa hồng cho kỳ lương (nam, thang). Chưa chạy sql/39 → Map rỗng (bảng lương vẫn chạy như cũ).
export async function hoaHongThang(supabase, nam, thang, { countsForMonth } = {}) {
  let clients
  try {
    clients = await docHet(() => supabase.from('clients')
      .select('id, name, client_code, status, service_end, contract_start, created_at, gioi_thieu_boi, gioi_thieu_tu, monthly_fee, fee_period, uses_hcns').not('gioi_thieu_boi', 'is', null))
  } catch { return new Map() }
  if (!clients.length) return new Map()
  // Cột tu_doanh_so (sql/46) chưa có thì đọc như cũ — bậc chỉ theo số khách
  let { data: bac, error: eb } = await supabase.from('luong_hoa_hong_bac').select('tu_so_cty, ty_le, tu_doanh_so')
  if (eb) ({ data: bac, error: eb } = await supabase.from('luong_hoa_hong_bac').select('tu_so_cty, ty_le'))
  if (eb) return new Map()
  const hcnsThang = new Map()   // phí HCNS hằng tháng (gồm VAT) của công ty — cho doanh số xét bậc
  const ids = clients.map(c => c.id)
  const thu = [], so = []
  for (let i = 0; i < ids.length; i += 200) {
    const lo = ids.slice(i, i + 200)
    // Giao dịch ngân hàng đã xử lý của các công ty này — để lấy tháng TIỀN VỀ (thangTienVe). Bảng chưa có (bản clone) → bỏ qua.
    let gdNh = []
    try { gdNh = await docHet(() => supabase.from('bank_transactions').select('id, client_id, tx_time, amount').in('client_id', lo).in('state', ['posted', 'ignored'])) } catch { gdNh = [] }
    const gdCua = new Map()
    for (const g of gdNh) { if (!gdCua.has(g.client_id)) gdCua.set(g.client_id, []); gdCua.get(g.client_id).push(g) }
    const sf = await docHet(() => supabase.from('service_fees').select('id, client_id, year, month, type, amount, note, created_at').in('client_id', lo).in('type', ['ketoan', 'khach', 'no_ton']))
    const phutSf = tongTheoPhut(sf, r => r.client_id)
    for (const f of sf) thu.push({ client_id: f.client_id, nguon: f.type, ky: f.year + '-' + pad(f.month), kyThang: f.year + '-' + pad(f.month), thangThu: thangThuCua(f, gdCua.get(f.client_id), phutSf.get(khoaPhut(f.client_id, f.created_at))), khongTinh: khongTinhHoaHong(f.note), so_tien: Number(f.amount) || 0 })
    const op = await docHet(() => supabase.from('other_service_payments').select('id, client_id, year, month, amount, note, created_at').in('client_id', lo))
    for (const p of op) thu.push({ client_id: p.client_id, nguon: 'dvk', ky: p.id, kyThang: p.year + '-' + pad(p.month), thangThu: thangThuCua(p, gdCua.get(p.client_id), Number(p.amount) || 0), khongTinh: khongTinhHoaHong(p.note), so_tien: Number(p.amount) || 0 })
    const hc = await docHet(() => supabase.from('hcns_clients').select('id, linked_client_id, hcns_fee, fee_period, category, is_active').in('linked_client_id', lo))
    for (const h of hc) if (h.category === 'thoi_ky' && h.is_active) hcnsThang.set(h.linked_client_id, (Number(h.hcns_fee) || 0) / (h.fee_period === 'quarterly' ? 3 : 1))
    if (hc.length) {
      const map = new Map(hc.map(h => [h.id, h.linked_client_id]))
      const hf = await docHet(() => supabase.from('hcns_service_fees').select('id, hcns_client_id, year, month, amount, note, created_at').in('hcns_client_id', hc.map(h => h.id)).eq('type', 'hcns'))
      for (const f of hf) thu.push({ client_id: map.get(f.hcns_client_id), nguon: 'hcns', ky: f.year + '-' + pad(f.month), kyThang: f.year + '-' + pad(f.month), thangThu: thangThuCua(f), khongTinh: khongTinhHoaHong(f.note), so_tien: Number(f.amount) || 0 })
    }
    so.push(...await docHet(() => supabase.from('luong_hoa_hong_so').select('id, nam, thang, client_id, nguon, ky, so_tien').in('client_id', lo)))
  }
  // Gộp các dòng cùng khoá (phòng khi một khoá có nhiều dòng) — luỹ kế = tổng.
  const gop = new Map()
  // nhiều dòng cùng khoá → tháng ghi nhận = lần ghi MUỘN NHẤT
  for (const t of thu) { const k = t.client_id + '|' + t.nguon + '|' + t.ky; const g = gop.get(k); if (g) { g.so_tien += t.so_tien; if (String(t.thangThu || '') > String(g.thangThu || '')) g.thangThu = t.thangThu } else gop.set(k, { ...t }) }
  const daTinh = new Map()
  for (const r of so) {
    if (r.nam === nam && r.thang === thang) continue
    const k = r.client_id + '|' + r.nguon + '|' + r.ky
    daTinh.set(k, (daTinh.get(k) || 0) + (Number(r.so_tien) || 0))
  }
  const moc = new Date(Date.UTC(nam, thang - 1, 1)).toISOString().slice(0, 10)
  const dacThu = await docCtyDacThu(supabase)
  const congTy = clients.map(c => ({
    id: c.id, ten: c.name, ma: c.client_code, gioiThieuBoi: c.gioi_thieu_boi, gioiThieuTu: c.gioi_thieu_tu,
    khongVat: dacThu.khongVat.has(c.id),
    // Phí dịch vụ HẰNG THÁNG chưa VAT (kế toán + HCNS nếu đang dùng; công ty quý ÷ 3) — doanh số xét bậc (sql/46)
    phiThang: Math.round(((Number(c.monthly_fee) || 0) / (c.fee_period === 'quarterly' ? 3 : 1) + (c.uses_hcns === true ? hcnsThang.get(c.id) || 0 : 0)) / (dacThu.khongVat.has(c.id) ? 1 : VAT)),
    dangDung: (c.service_end ? String(c.service_end).slice(0, 10) > moc : c.status === 'active') && (countsForMonth ? countsForMonth(c, nam, thang) : true),
  }))
  return tinhHoaHong({ congTy, thu: [...gop.values()], daTinh, bac: bac || [], nam, thang })
}

export const TEN_NGUON = { ketoan: 'Phí kế toán', hcns: 'Phí HCNS', khach: 'Thu khác', dvk: 'Dịch vụ khác', no_ton: 'Thu nợ tồn' }
