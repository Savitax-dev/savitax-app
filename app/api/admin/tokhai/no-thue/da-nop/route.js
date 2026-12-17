// Nhân viên BÁO ĐÃ NỘP một khoản nợ thuế mà cổng chưa hiện (sql/71, quy tắc gốc 06/11/2026).
//
// POST   { clientId, idKhoan, ngayNop, ghiChu? }  → đánh dấu (khoản đã có dấu thì thay bằng dấu mới)
// DELETE { id }                                   → gỡ dấu (giữ lịch sử)
//
// Dấu có hiệu lực 10 ngày kể từ ngày nộp; quá mà khoản còn trên cổng thì nợ trở lại — lib/noThueLich.js.
// Phạm vi: như gia hạn và mật khẩu cổng (lib/credentialScope.js).
import { createClient } from '@supabase/supabase-js'
import { requireLogin } from '@/lib/serverAuth'
import { canAccessCredentials } from '@/lib/credentialScope'
import { homNayVN } from '@/lib/noThueDuLieu'

function getAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
}

const laNgay = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !Number.isNaN(new Date(s).getTime())
const loiBang = e => /tax_debt_paid_marks/.test(e?.message || '')
  ? 'Chưa tạo bảng — cần chạy sql/71_tokhai_no_thue_tu_dong.sql trong Supabase.'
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
  const idKhoan = String(b.idKhoan || '').trim()
  if (!idKhoan) return Response.json({ error: 'Thiếu khoản nợ' }, { status: 400 })
  if (!laNgay(b.ngayNop)) return Response.json({ error: 'Chọn ngày nộp' }, { status: 400 })
  if (b.ngayNop > homNayVN()) return Response.json({ error: 'Ngày nộp không được sau hôm nay' }, { status: 400 })

  const luc = new Date().toISOString()
  const { error: e1 } = await supabase.from('tax_debt_paid_marks')
    .update({ removed_at: luc, removed_by: auth.caller.staffId })
    .eq('client_id', b.clientId).eq('id_khoan', idKhoan).is('removed_at', null)
  if (e1) return Response.json({ error: loiBang(e1) }, { status: 400 })

  const { data, error } = await supabase.from('tax_debt_paid_marks').insert({
    client_id: b.clientId, id_khoan: idKhoan, ngay_nop: b.ngayNop,
    ghi_chu: String(b.ghiChu || '').trim().slice(0, 300) || null,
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

  const { data: dong, error } = await supabase.from('tax_debt_paid_marks')
    .select('id, client_id').eq('id', b.id || '').is('removed_at', null).maybeSingle()
  if (error) return Response.json({ error: loiBang(error) }, { status: 400 })
  if (!dong) return Response.json({ error: 'Không tìm thấy dấu đã nộp (có thể đã gỡ)' }, { status: 404 })
  if (!(await canAccessCredentials(supabase, auth.caller, dong.client_id))) {
    return Response.json({ error: 'Không có quyền với công ty này' }, { status: 403 })
  }
  const { error: e2 } = await supabase.from('tax_debt_paid_marks')
    .update({ removed_at: new Date().toISOString(), removed_by: auth.caller.staffId }).eq('id', dong.id)
  if (e2) return Response.json({ error: e2.message }, { status: 400 })
  return Response.json({ ok: true })
}
