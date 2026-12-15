import { createClient } from '@supabase/supabase-js'
import { callerHasPermission, requireLogin } from '@/lib/serverAuth'

function getAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
}

// GET /api/admin/client-secondary-staff?clientId=xxx
// GET /api/admin/client-secondary-staff?tatCa=1 — mọi dòng (cột "NV phụ" ở Danh sách công ty / Quản lý khách hàng;
// trước 07/12/2026 trình duyệt đọc thẳng bảng bằng anon key — đã khoá, sql/66). Cùng phạm vi với danh sách
// công ty /api/admin/clients (mọi người đăng nhập).
export async function GET(request) {
  const auth = await requireLogin()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })

  const { searchParams } = new URL(request.url)
  const clientId = searchParams.get('clientId')
  const supabase = getAdmin()
  if (!clientId && searchParams.get('tatCa')) {
    const list = []
    for (let tu = 0; ; tu += 1000) {
      const { data, error } = await supabase
        .from('client_secondary_staff')
        .select('id, client_id, staff_id, staff:staff_id(id, full_name, room_id, rooms(name))')
        .order('id').range(tu, tu + 999)
      if (error) return Response.json({ error: error.message }, { status: 400 })
      list.push(...(data || []))
      if (!data || data.length < 1000) break
    }
    return Response.json({ list })
  }
  if (!clientId) return Response.json({ error: 'Missing clientId' }, { status: 400 })

  const { data, error } = await supabase
    .from('client_secondary_staff')
    .select('id, staff_id, created_at, staff:staff_id(id, full_name, room_id, rooms(name))')
    .eq('client_id', clientId)
    .order('created_at')

  if (error) {
    if (error.message && error.message.includes('client_secondary_staff')) return Response.json({ list: [] })
    return Response.json({ error: error.message }, { status: 400 })
  }
  return Response.json({ list: data || [] })
}

// POST /api/admin/client-secondary-staff — gán nhân viên phụ
export async function POST(request) {
  const permCheck = await callerHasPermission('manage_clients')
  if (!permCheck.caller) return Response.json({ error: permCheck.error }, { status: permCheck.status })

  const body = await request.json()
  const { clientId, staffId, addedBy } = body
  if (!clientId || !staffId) return Response.json({ error: 'Thiếu clientId hoặc staffId' }, { status: 400 })

  const supabase = getAdmin()

  // Không cho gán nhân viên phụ trùng với nhân viên chính
  const { data: client } = await supabase.from('clients').select('assigned_to').eq('id', clientId).single()
  if (client && client.assigned_to === staffId) {
    return Response.json({ error: 'Nhân viên này đã là nhân viên chính của công ty' }, { status: 400 })
  }
  // Nhân viên thường chỉ gán nhân viên phụ được cho công ty mình phụ trách chính.
  if (!permCheck.ok && client?.assigned_to !== permCheck.caller.staffId) {
    return Response.json({ error: 'Không đủ quyền sửa công ty này' }, { status: 403 })
  }

  const { error } = await supabase.from('client_secondary_staff')
    .insert({ client_id: clientId, staff_id: staffId, added_by: permCheck.caller.staffId })   // người thêm = phiên đăng nhập (rà soát mã nguồn 15/12/2026, III.10)

  if (error) {
    if (error.code === '23505') return Response.json({ error: 'Nhân viên này đã được gán làm phụ trách phụ' }, { status: 400 })
    return Response.json({ error: error.message }, { status: 400 })
  }
  return Response.json({ ok: true })
}

// DELETE /api/admin/client-secondary-staff?id=xxx
export async function DELETE(request) {
  const permCheck = await callerHasPermission('manage_clients')
  if (!permCheck.caller) return Response.json({ error: permCheck.error }, { status: permCheck.status })

  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (!id) return Response.json({ error: 'Missing id' }, { status: 400 })

  const supabase = getAdmin()
  // Nhân viên thường chỉ gỡ được nhân viên phụ ở công ty mình phụ trách chính.
  if (!permCheck.ok) {
    const { data: row } = await supabase.from('client_secondary_staff').select('client_id').eq('id', id).single()
    const { data: client } = row ? await supabase.from('clients').select('assigned_to').eq('id', row.client_id).single() : { data: null }
    if (client?.assigned_to !== permCheck.caller.staffId) {
      return Response.json({ error: 'Không đủ quyền sửa công ty này' }, { status: 403 })
    }
  }
  const { error } = await supabase.from('client_secondary_staff').delete().eq('id', id)
  if (error) return Response.json({ error: error.message }, { status: 400 })
  return Response.json({ ok: true })
}
