import { createClient } from '@supabase/supabase-js'
import { requireLogin } from '@/lib/serverAuth'
import { canUncheckTask } from '@/lib/checklistScope'
import { coTheXemCongTy } from '@/lib/phamViCongTy'

function getAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
}

// POST { clientId, taskDefId, year, month, isDone, userId }
//
// isDone = trạng thái HIỆN TẠI trước khi toggle — isDone=true nghĩa là request này đang xin BỎ
// TICK (chuyển đã làm -> chưa làm).
//
// TICK MỚI: mọi nhân viên XEM ĐƯỢC công ty đó (lib/phamViCongTy.js — từ 09/12/2026; trước đó ai đăng nhập cũng tick được
// việc của mọi công ty, kể cả tài khoản chưa được giao công ty nào). Người tick = người đăng nhập (không tin `userId` gửi lên).
// BỎ TICK: phải có quyền `uncheck_task` VÀ công ty phải trong phạm vi của người đó
// (lib/checklistScope.js). Trước 01/10/2026 chỗ này là `requireAdmin()` cứng; anh chốt mở cho
// trưởng phòng nhưng "không đụng lẫn nhau" nên quyền thôi chưa đủ, còn phải đúng phạm vi.
// Chặn ở đây là lớp THẬT — giao diện chỉ làm mờ nút, gọi thẳng API vẫn phải qua cửa này.
export async function POST(request) {
  const { clientId, taskDefId, year, month, isDone, userId, recordId } = await request.json()
  if (!clientId || !taskDefId) return Response.json({ error: 'Missing params' }, { status: 400 })

  const authCheck = await requireLogin()
  if (!authCheck.ok) return Response.json({ error: authCheck.error }, { status: authCheck.status })

  const supabase = getAdmin()
  const caller = authCheck.caller
  const nguoiTick = caller.staffId || userId || null

  if (!(await coTheXemCongTy(supabase, caller, clientId))) {
    return Response.json({ error: 'Không có quyền thao tác checklist của công ty này' }, { status: 403 })
  }

  // Xét TRẠNG THÁI THẬT trong bảng, không tin `isDone` / `recordId` trình duyệt gửi. Trước 09/12/2026: gửi isDone=false
  // kèm recordId của việc ĐÃ tick (hoặc bỏ recordId để đi đường upsert) là ghi đè done_at = bây giờ — đúng hạn thành trễ hạn
  // — mà không cần quyền bỏ tick; recordId cũng không bị đối chiếu với clientId (đi qua công ty mình sửa dòng công ty khác).
  let dong = null
  if (recordId) {
    const { data: r } = await supabase.from('task_records').select('*').eq('id', recordId).maybeSingle()
    if (!r || r.client_id !== clientId) return Response.json({ error: 'Không tìm thấy việc này của công ty' }, { status: 404 })
    dong = r
  } else {
    const { data: r } = await supabase.from('task_records').select('*')
      .eq('client_id', clientId).eq('task_def_id', taskDefId).eq('year', Number(year)).eq('month', Number(month)).maybeSingle()
    dong = r || null
  }
  const muonXong = !isDone                                   // ý người bấm: tick (true) / bỏ tick (false)
  if (!!dong?.is_done === muonXong) return Response.json({ data: dong })   // đã đúng trạng thái (người khác vừa bấm) → giữ nguyên

  if (!muonXong && !(await canUncheckTask(supabase, caller, clientId))) {
    return Response.json(
      { error: 'Không có quyền bỏ tick việc đã hoàn thành của công ty này' }, { status: 403 })
  }
  const now = new Date().toISOString()

  if (dong) {
    const { data, error } = await supabase
      .from('task_records')
      .update({
        is_done: muonXong,
        done_by: muonXong ? nguoiTick : null,
        done_at: muonXong ? now : null,
      })
      .eq('id', dong.id)
      .select().single()
    if (error) return Response.json({ error: error.message }, { status: 400 })
    return Response.json({ data })
  } else {
    // Chưa có dòng → tạo mới (chỉ khi tick)
    const { data, error } = await supabase
      .from('task_records')
      .upsert({
        client_id:   clientId,
        task_def_id: taskDefId,
        year:        Number(year),
        month:       Number(month),
        is_done:     true,
        done_by:     nguoiTick,
        done_at:     now,
      }, { onConflict: 'client_id,task_def_id,year,month' })
      .select().single()
    if (error) return Response.json({ error: error.message }, { status: 400 })
    return Response.json({ data })
  }
}
