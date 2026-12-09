import { createClient } from '@supabase/supabase-js'
import { requireLogin } from '@/lib/serverAuth'
import { chanXemCtyHoacHcns } from '@/lib/phamViCongTy'
import { effectiveDeadlineDate } from '@/lib/deadline'

function getAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
}

// GET /api/admin/hcns/recurring-tasks?hcnsClientId=..&year=..&month=..
//     hoặc ?clientId=<id bảng clients>&year=..&month=..
//
// Checklist định kỳ hàng tháng của khách Thời kỳ. Danh sách công việc KHÔNG lưu sẵn theo tháng —
// nó được suy ra từ mẫu "DV HCNS Thời Kỳ" đang active, ghép với các dòng đã tích của đúng tháng
// đó. Nhờ vậy sửa mẫu là mọi công ty cập nhật ngay, không phải đụng dữ liệu từng công ty.
//
// Dùng requireLogin (không đòi view_hcns) vì nhân viên kế toán cũng xem checklist HCNS của công
// ty mình phụ trách ngay trong hồ sơ công ty.
export async function GET(request) {
  const auth = await requireLogin()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })

  const { searchParams } = new URL(request.url)
  const clientId = searchParams.get('clientId')
  let hcnsClientId = searchParams.get('hcnsClientId')
  const year = Number(searchParams.get('year'))
  const month = Number(searchParams.get('month'))
  if (!year || !month) return Response.json({ error: 'Thiếu year/month' }, { status: 400 })

  const supabase = getAdmin()
  // Chỉ người xem được công ty (lib/phamViCongTy.js) — trước 09/12/2026 chỉ đòi đăng nhập (báo cáo kiểm thử bảo mật).
  if (!clientId && !hcnsClientId) return Response.json({ error: 'Thiếu công ty' }, { status: 400 })
  { const chan = await chanXemCtyHoacHcns(supabase, auth.caller, clientId, hcnsClientId); if (chan) return chan }

  if (!hcnsClientId && clientId) {
    const { data } = await supabase.from('hcns_clients').select('id')
      .eq('linked_client_id', clientId).eq('is_active', true).maybeSingle()
    hcnsClientId = data?.id || null
  }
  // Công ty không dùng HCNS (hoặc bản clone chưa cài module) — trả rỗng, không phải lỗi.
  if (!hcnsClientId) return Response.json({ tasks: [], doneCount: 0, totalCount: 0, percent: 0 })

  const { data: tpl } = await supabase.from('hcns_service_templates')
    .select('id, name').eq('is_recurring', true).eq('is_active', true).maybeSingle()
  if (!tpl) return Response.json({ tasks: [], doneCount: 0, totalCount: 0, percent: 0, templateName: null })

  const [{ data: tplTasks }, { data: records }, { data: staff }] = await Promise.all([
    supabase.from('hcns_service_template_tasks').select('*')
      .eq('template_id', tpl.id).eq('is_active', true).order('sort_order').order('created_at'),
    supabase.from('hcns_recurring_tasks').select('template_task_id, done, done_by, done_at')
      .eq('hcns_client_id', hcnsClientId).eq('year', year).eq('month', month),
    supabase.from('staff').select('id, full_name'),
  ])

  const recByTask = new Map((records || []).map(r => [r.template_task_id, r]))

  // Số nhân sự: tháng đang xem + số gần nhất TRƯỚC đó (để hiện +/- và cho chọn "Không thay đổi").
  // Thiếu bảng (chưa chạy sql/19) -> bỏ qua im lặng.
  let headcount = null, prevHeadcount = null
  if ((tplTasks || []).some(t => t.requires_headcount)) {
    const { data: hc } = await supabase.from('hcns_headcount').select('year, month, headcount, unchanged')
      .eq('hcns_client_id', hcnsClientId)
      .or('year.lt.' + year + ',and(year.eq.' + year + ',month.lte.' + month + ')')
      .order('year', { ascending: false }).order('month', { ascending: false }).limit(2)
    for (const r of hc || []) {
      if (r.year === year && r.month === month) headcount = r
      else if (!prevHeadcount) prevHeadcount = r
    }
  }
  const staffById = new Map((staff || []).map(s => [s.id, s]))

  // Trạng thái theo hạn — dùng ĐÚNG luật của checklist kế toán để hai phòng không lệch nhau:
  // chỉ tính "Quá hạn" sau khi qua HẾT ngày hạn, và ngày hạn tự lùi khi tháng ngắn hoặc rơi Chủ nhật.
  const now = new Date()
  const statusOf = (rec, deadlineDay) => {
    if (!deadlineDay) return rec?.done === true ? 'done_ontime' : 'pending'   // việc không đặt hạn
    const deadline = effectiveDeadlineDate(year, month, deadlineDay)
    if (!rec || rec.done !== true) {
      return now >= new Date(deadline.getTime() + 86400000) ? 'overdue' : 'pending'
    }
    if (!rec.done_at) return 'done_ontime'
    const late = Math.floor((new Date(rec.done_at) - deadline) / 86400000)
    if (late <= 0) return 'done_ontime'
    return late <= 2 ? 'done_late1' : 'done_late3'
  }

  const tasks = (tplTasks || []).map(t => {
    const rec = recByTask.get(t.id)
    return {
      templateTaskId: t.id,
      name: t.name,
      deadlineDay: t.deadline_day || null,
      requiresHeadcount: t.requires_headcount === true,
      status: statusOf(rec, t.deadline_day),
      done: rec?.done === true,
      doneBy: rec?.done_by || null,
      doneByName: rec?.done_by ? (staffById.get(rec.done_by)?.full_name || null) : null,
      doneAt: rec?.done_at || null,
    }
  })
  const doneCount = tasks.filter(t => t.done).length
  // %-công việc chỉ tính việc làm ĐÚNG HẠN — cùng công thức với KPI phòng kế toán (AGENTS.md).
  // Việc tích muộn vẫn hiện dấu tích nhưng không được cộng vào %.
  const ontimeCount = tasks.filter(t => t.status === 'done_ontime').length
  return Response.json({
    tasks, doneCount, ontimeCount, totalCount: tasks.length,
    percent: tasks.length ? Math.round(ontimeCount / tasks.length * 100) : 0,
    templateName: tpl.name,
    hcnsClientId,
    headcount, prevHeadcount,
  })
}
