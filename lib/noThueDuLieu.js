// Đọc đầu vào cho quy tắc tra nợ (lib/noThueLich.js) theo LÔ công ty — dùng chung cho
// lib/noThueBuoc.js, /api/admin/tokhai/tu-dong, /api/admin/tokhai/no-thue.
import { canTraNo, tinhTrangNo, ngayGiaiQuyet, ngayVNCua, cungMst } from './noThueLich.js'

// Lịch sử nợ đọc trong chừng này ngày (muc1/muc2 là jsonb — đọc cả đời là nặng vô ích).
const SO_NGAY_LICH_SU = 90
// Hạn nộp tờ khai đọc lùi chừng này ngày — đủ phủ khoảng "từ lần tra cuối tới nay" (≤ 30 ngày).
const SO_NGAY_HAN_NOP = 45

export const homNayVN = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)

// .order('id') làm khoá phụ để lật trang ổn định — PostgREST cắt im lặng ở 1000 dòng.
async function docHet(query) {
  let ra = [], tu = 0
  for (;;) {
    const { data, error } = await query().order('id').range(tu, tu + 999)
    if (error) throw new Error(error.message)
    ra = ra.concat(data)
    if (data.length < 1000) return ra
    tu += 1000
  }
}

async function docTheoLo(idCty, taoQuery) {
  let ra = []
  for (let i = 0; i < idCty.length; i += 300) {
    ra = ra.concat(await docHet(() => taoQuery().in('client_id', idCty.slice(i, i + 300))))
  }
  return ra
}

async function docMst(supabase, idCty) {
  const ra = new Map()
  for (let i = 0; i < idCty.length; i += 300) {
    const ds = await docHet(() => supabase.from('clients').select('id, tax_code, is_hkd').in('id', idCty.slice(i, i + 300)))
    for (const c of ds) ra.set(c.id, c)
  }
  return ra
}

// → Map clientId → { lanOk, lanCuoi, lichSu, cacHanNop, giaHan, daNop, tinhTrang, canTra, lyDo, giaiQuyet }
//   Bảng chưa tạo (chưa chạy sql/71) → ném lỗi có chữ 'tax_debt_checks' để bên gọi tự quyết.
export async function docTrangThaiNo(supabase, idCty, { kemMuc = false } = {}) {
  const homNay = homNayVN()
  const tuLanTra = new Date(Date.now() - SO_NGAY_LICH_SU * 864e5).toISOString()
  const tuHan = new Date(Date.now() - SO_NGAY_HAN_NOP * 864e5).toISOString().slice(0, 10)
  const cot = 'id, client_id, checked_at, ok, mst, error_detail, tong_con_phai_nop, tong_nop_thua, tong_qua_han, co_gia_han, muc2'
    + (kemMuc ? ', muc1' : '')

  const [lanTra, han, giaHan, daNop, mstCty] = await Promise.all([
    docTheoLo(idCty, () => supabase.from('tax_debt_checks').select(cot).gte('checked_at', tuLanTra)),
    docTheoLo(idCty, () => supabase.from('tax_obligations').select('id, client_id, due_date')
      .gte('due_date', tuHan).lte('due_date', homNay)),
    // Dấu gia hạn chưa gỡ (sql/71). Bảng chưa tạo → coi như không có dấu nào, đừng làm hỏng cả trang.
    docTheoLo(idCty, () => supabase.from('tax_debt_extensions')
      .select('id, client_id, id_khoan, ky_thue, nhom_thue, han_moi, ghi_chu, created_by, created_at')
      .is('removed_at', null)).catch(() => []),
    // Dấu báo đã nộp chưa gỡ (sql/71). Bảng chưa tạo → coi như không có.
    docTheoLo(idCty, () => supabase.from('tax_debt_paid_marks')
      .select('id, client_id, id_khoan, ngay_nop, ghi_chu, created_by, created_at')
      .is('removed_at', null)).catch(() => []),
    docMst(supabase, idCty),
  ])

  const theoCty = new Map(idCty.map(id => [id, { lan: [], han: [], gh: [], dn: [] }]))
  // Lần tra mang MST công ty khác = dữ liệu lẫn của cổng: coi như chưa từng có.
  for (const r of lanTra) if (!r.ok || cungMst(r.mst, mstCty.get(r.client_id)?.tax_code)) theoCty.get(r.client_id)?.lan.push(r)
  for (const h of han) theoCty.get(h.client_id)?.han.push(h.due_date)
  for (const g of giaHan) theoCty.get(g.client_id)?.gh.push(g)
  for (const d of daNop) theoCty.get(d.client_id)?.dn.push(d)

  const ra = new Map()
  for (const [id, { lan, han: cacHanNop, gh, dn }] of theoCty) {
    lan.sort((a, b) => a.checked_at.localeCompare(b.checked_at))
    // Quá hạn của từng lần tra TÍNH LẠI theo ngày tra (lần lưu trước 04/11/2026 chưa trừ phần đã nộp
    // tại ngân hàng) — để lịch sử và "đã giải quyết" khớp cách tính hiện hành.
    const lichSu = lan.filter(r => r.ok).map(r => {
      if (!r.muc2) return r
      const tt = tinhTrangNo(r, ngayVNCua(r.checked_at), gh, dn)
      return { ...r, tong_qua_han: tt.tongQuaHan, cho_hach_toan: tt.tongChoHachToan }
    })
    const lanOk = lichSu[lichSu.length - 1] || null
    const lanCuoi = lan[lan.length - 1] || null
    // Hộ kinh doanh: cổng chuyển sang cổng thuế CÁ NHÂN, app chưa tra được (lib/noThueBuoc.js) → không tự tra, không
    // đưa vào danh sách cần quét — kẻo mỗi lượt đồng bộ của hộ lại gõ cửa cổng 2 lượt vô ích.
    const khongHoTro = mstCty.get(id)?.is_hkd === true
    const { can, lyDo } = khongHoTro ? { can: false, lyDo: null } : canTraNo({ lanOk, lanCuoi, cacHanNop, giaHan: gh, daNop: dn, homNay })
    ra.set(id, {
      lanOk, lanCuoi, lichSu, cacHanNop, giaHan: gh, daNop: dn,
      tinhTrang: tinhTrangNo(lanOk, homNay, gh, dn),
      canTra: can, lyDo, khongHoTro,
      giaiQuyet: ngayGiaiQuyet(lichSu),
    })
  }
  return ra
}
