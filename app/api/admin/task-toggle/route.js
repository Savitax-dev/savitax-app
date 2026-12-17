import { createClient } from '@supabase/supabase-js'
import { requireLogin } from '@/lib/serverAuth'
import { canUncheckTask, canTickHoTroMail } from '@/lib/checklistScope'
import { dangKhoaTickMail, laViecKhoaTickMail, xetTickMail, lyDoHoTro } from '@/lib/khoaTickMail'
import { coTheXemCongTy } from '@/lib/phamViCongTy'

function getAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
}

// GET ?clientId= → { khoaMail, hoTro } — giao diện hỏi một lần cho mỗi công ty: việc "Gửi mail bộ báo cáo thuế" có đang khoá
// tick tay không, và người này có được tick hỗ trợ không (lib/khoaTickMail.js). Chỉ để làm mờ nút; POST tự kiểm lại.
export async function GET(request) {
  const authCheck = await requireLogin()
  if (!authCheck.ok) return Response.json({ error: authCheck.error }, { status: authCheck.status })
  const clientId = new URL(request.url).searchParams.get('clientId')
  const khoaMail = dangKhoaTickMail()
  if (!khoaMail || !clientId) return Response.json({ khoaMail, hoTro: false })
  return Response.json({ khoaMail, hoTro: await canTickHoTroMail(getAdmin(), authCheck.caller, clientId) })
}

// POST { clientId, taskDefId, year, month, isDone, userId, lyDo? }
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
// TICK việc "Gửi mail bộ báo cáo thuế" (14/12/2026, lib/khoaTickMail.js): app tự tick theo mail; người bấm tay phải là quản
// trị / trưởng đúng phòng của công ty và gửi kèm `lyDo` — lưu vào task_records.note, giờ hoàn thành = giờ bấm.
export async function POST(request) {
  const { clientId, taskDefId, year, month, isDone, userId, recordId, lyDo } = await request.json()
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
  // Việc gửi mail đang khoá tick tay → chỉ tick hỗ trợ (quản trị / trưởng phòng của công ty, có lý do).
  let ghiChu                                                 // undefined = không đụng cột note
  if (muonXong && dangKhoaTickMail()) {
    const { data: def } = await supabase.from('task_definitions').select('name').eq('id', dong?.task_def_id || taskDefId).maybeSingle()
    if (laViecKhoaTickMail(def?.name)) {
      const x = xetTickMail({ khoa: true, tenViec: def.name, lyDo, duocHoTro: await canTickHoTroMail(supabase, caller, clientId) })
      if (!x.ok) return Response.json({ error: x.loi }, { status: x.status })
      ghiChu = x.note
    }
  }
  // Bỏ tick một dấu tick hỗ trợ → xoá luôn lý do cũ, không để dính sang lần tick sau.
  if (!muonXong && lyDoHoTro(dong?.note)) ghiChu = null
  const now = new Date().toISOString()

  if (dong) {
    const { data, error } = await supabase
      .from('task_records')
      .update({
        is_done: muonXong,
        done_by: muonXong ? nguoiTick : null,
        done_at: muonXong ? now : null,
        ...(ghiChu !== undefined ? { note: ghiChu } : {}),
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
        ...(ghiChu !== undefined ? { note: ghiChu } : {}),
      }, { onConflict: 'client_id,task_def_id,year,month' })
      .select().single()
    if (error) return Response.json({ error: error.message }, { status: 400 })
    return Response.json({ data })
  }
}
