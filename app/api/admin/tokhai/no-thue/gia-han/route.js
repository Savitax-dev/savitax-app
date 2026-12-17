// Đánh dấu / gỡ dấu GIA HẠN nợ thuế — Phân hệ Tờ khai (sql/71, chốt 30/10/2026).
//
// POST   { clientId, idKhoan?, kyThue?, nhomThue?, hanMoi, ghiChu? }   → đánh dấu
//          idKhoan: đúng "ID khoản phải nộp" trên cổng — khoản đã hiện trên cổng
//          kyThue ('Q4/2026' | '10/2026') + nhomThue ('GTGT'|'TNDN'|'TNCN'|trống) — khoản chưa hiện
// DELETE { id }                                                        → gỡ dấu (giữ lịch sử)
//
// Có dấu còn hạn thì app thôi tính khoản đó là quá hạn, thôi tra lại hằng ngày (lib/noThueLich.js).
// Phạm vi: như mật khẩu cổng (lib/credentialScope.js) — nhân viên phụ trách, trưởng phòng, quản trị.
import { createClient } from '@supabase/supabase-js'
import { requireLogin } from '@/lib/serverAuth'
import { canAccessCredentials } from '@/lib/credentialScope'

function getAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
}

const laNgay = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !Number.isNaN(new Date(s).getTime())
const laKy = s => /^(Q[1-4]|0[1-9]|1[0-2])\/\d{4}$/.test(String(s || ''))
const loiBang = e => /tax_debt_extensions/.test(e?.message || '')
  ? 'Chưa tạo bảng gia hạn — cần chạy sql/71_tokhai_no_thue_tu_dong.sql trong Supabase.'
  : e?.message

export async function POST(request) {
  const auth = await requireLogin()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })
  const b = await request.json().catch(() => ({}))
  const supabase = getAdmin()

  if (!b.clientId) return Response.json({ error: 'Thiếu công ty' }, { status: 400 })
  if (!(await canAccessCredentials(supabase, auth.caller, b.clientId))) {
    return Response.json({ error: 'Không có quyền với công ty này' }, { status: 403 })
  }
  if (!laNgay(b.hanMoi)) return Response.json({ error: 'Ngày gia hạn đến không hợp lệ' }, { status: 400 })
  const idKhoan = String(b.idKhoan || '').trim() || null
  const kyThue = idKhoan ? null : String(b.kyThue || '').trim().toUpperCase()
  if (!idKhoan && !laKy(kyThue)) {
    return Response.json({ error: 'Kỳ phải dạng Q4/2026 (quý) hoặc 10/2026 (tháng)' }, { status: 400 })
  }
  const nhomThue = idKhoan ? null : (['GTGT', 'TNDN', 'TNCN'].includes(b.nhomThue) ? b.nhomThue : null)

  const { data, error } = await supabase.from('tax_debt_extensions').insert({
    client_id: b.clientId, id_khoan: idKhoan, ky_thue: kyThue, nhom_thue: nhomThue,
    han_moi: b.hanMoi, ghi_chu: String(b.ghiChu || '').trim().slice(0, 300) || null,
    created_by: auth.caller.staffId,
  }).select('id').single()
  if (error) return Response.json({ error: loiBang(error) }, { status: 400 })
  return Response.json({ ok: true, id: data.id })
}

export async function DELETE(request) {
  const auth = await requireLogin()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })
  const b = await request.json().catch(() => ({}))
  const supabase = getAdmin()

  const { data: dong, error } = await supabase.from('tax_debt_extensions')
    .select('id, client_id').eq('id', b.id || '').is('removed_at', null).maybeSingle()
  if (error) return Response.json({ error: loiBang(error) }, { status: 400 })
  if (!dong) return Response.json({ error: 'Không tìm thấy dấu gia hạn (có thể đã gỡ)' }, { status: 404 })
  if (!(await canAccessCredentials(supabase, auth.caller, dong.client_id))) {
    return Response.json({ error: 'Không có quyền với công ty này' }, { status: 403 })
  }
  const { error: e2 } = await supabase.from('tax_debt_extensions')
    .update({ removed_at: new Date().toISOString(), removed_by: auth.caller.staffId }).eq('id', dong.id)
  if (e2) return Response.json({ error: e2.message }, { status: 400 })
  return Response.json({ ok: true })
}
