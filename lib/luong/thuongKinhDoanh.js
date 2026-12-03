// Thưởng doanh số Phòng Kinh doanh trên BẢNG LƯƠNG (anh chốt 03/12/2026): (doanh số tháng − mốc tối thiểu) × tỷ lệ.
// Trước đây bảng lương không tự tính cho phòng KD → nhân viên KD khai từng hợp đồng thành dòng "Dịch vụ khác"
// ([Ngoài app] … × 10%) mà quên trừ mốc. Giờ lấy THẲNG số của tab "Doanh số & thưởng" (Phòng Kinh doanh → Báo cáo):
//   · doanh số = tiền về tài khoản trong tháng (paid_month = tháng lương), chưa VAT, chỉ khoản tính hoa hồng,
//     phí hằng tháng chỉ ăn kỳ đầu — đúng revenueByStaff (lib/salesContract.js), BẮT BUỘC kèm bảng khoản phí;
//   · mốc theo cấp (thử việc 30tr / chính thức 35tr) + tỷ lệ 10% đọc từ "Cài đặt thưởng" (sales_bonus_settings,
//     sales_staff_bonus) — KHÔNG dùng doanh_thu_toi_thieu của hồ sơ lương (mức đó là của phòng kế toán).
// Một luật, hai nơi hiển thị: route /api/admin/sales/bonus và bảng lương cùng gọi nguongCua / tinhThuong.
// Chưa chạy sql/55 / sql/54 → Map rỗng (bảng lương chạy như cũ).
import { revenueByStaff, salesNet } from '../salesContract.js'
import { defaultSettings, nguongCua, tinhThuong, mucOf, trangThaiOf } from '../salesBonus.js'

const pad = n => String(n).padStart(2, '0')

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

// Map staffId → { doanhSo, nguong, vuot, thuong, tyLe, capDo, trangThai, lech, hopDong: [{ cty, kyPhi, tienVe, doanhSo }] }
export async function thuongKinhDoanhThang(supabase, nam, thang) {
  const ky = nam + '-' + pad(thang)
  let paid
  try {
    paid = await docHet(() => supabase.from('sales_contract_payments')
      .select('id, quote_id, due_month, paid_month, gross, vat_rate, net, staff_id').eq('paid_month', ky))
  } catch { return new Map() }
  const quoteIds = [...new Set(paid.map(p => p.quote_id).filter(Boolean))]
  const items = quoteIds.length ? await docHet(() => supabase.from('sales_quote_items')
    .select('id, quote_id, service, billing, amount, months, start_month, to_savitax, tinh_hoa_hong').in('quote_id', quoteIds)) : []
  const itemsByQuote = new Map()
  for (const it of items) { if (!itemsByQuote.has(it.quote_id)) itemsByQuote.set(it.quote_id, []); itemsByQuote.get(it.quote_id).push(it) }
  const [st, lv, bc, qt] = await Promise.all([
    supabase.from('sales_bonus_settings').select('*').eq('id', 1).maybeSingle(),
    supabase.from('sales_staff_bonus').select('staff_id, level, nguong'),
    supabase.from('sales_bonus_reports').select('staff_id, doanh_so, trang_thai').eq('period', ky),
    quoteIds.length ? supabase.from('sales_quotes').select('id, company_name').in('id', quoteIds) : { data: [] },
  ])
  const s = { ...defaultSettings(), ...(st.error ? {} : st.data || {}) }
  const capNv = new Map((lv.error ? [] : lv.data || []).map(l => [l.staff_id, l]))
  const daTrinh = new Map((bc.error ? [] : bc.data || []).map(r => [r.staff_id, r]))
  const tenCty = new Map((qt.data || []).map(q => [q.id, q.company_name]))

  const out = new Map()
  const dsNv = revenueByStaff(paid, ky, itemsByQuote)
  // Người đã đặt cấp mà tháng này chưa có lần thu nào vẫn có dòng (0 đồng) để bảng lương hiện đúng mốc của họ
  for (const staffId of new Set([...dsNv.keys(), ...capNv.keys()])) {
    if (!staffId) continue
    const doanhSo = dsNv.get(staffId) || 0
    const cap = capNv.get(staffId) || { level: 'chinh_thuc', nguong: null }
    const nguong = nguongCua(cap, s)
    const { vuot, thuong } = tinhThuong(doanhSo, nguong, s.ty_le)
    const bcNv = daTrinh.get(staffId)
    out.set(staffId, {
      doanhSo, nguong, vuot, thuong, tyLe: Number(s.ty_le) || 0, capDo: mucOf(cap.level).label,
      // Trạng thái báo cáo thưởng bên Phòng Kinh doanh — chỉ để nhắc, bảng lương không chờ duyệt mới tính
      trangThai: bcNv ? trangThaiOf(bcNv.trang_thai).label : 'Chưa làm báo cáo tháng',
      lech: !!bcNv && Math.round(Number(bcNv.doanh_so) || 0) !== doanhSo,
      hopDong: paid.filter(p => p.staff_id === staffId).map(p => ({
        cty: tenCty.get(p.quote_id) || '—', kyPhi: p.due_month, tienVe: Math.round(Number(p.gross) || 0), doanhSo: salesNet(p, itemsByQuote),
      })),
    })
  }
  return out
}
