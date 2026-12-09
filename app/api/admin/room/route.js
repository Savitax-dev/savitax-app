import { createClient } from '@supabase/supabase-js'
import { ensureRollovers } from '@/lib/debtRollover'
import { effectiveDeadlineDate } from '@/lib/deadline'
import { countsForMonth } from '@/lib/contractDates'
import { docDvkOnly } from '@/lib/dvkOnly'
import { feeCountsForMonth, resolveFeeForMonth } from '@/lib/feeDue'
import { requireRoomAccess } from '@/lib/serverAuth'
import { xemToanBoPhong } from '@/lib/phamViCongTy'
import { tinhDongTienPhong } from '@/lib/dongTienPhong'
import { ngungConNoHienTai, kyHienTaiVN } from '@/lib/ngungConNo'
import { loadHcnsFees } from '@/lib/hcnsPhiCongTy'
import { docViPham, truViPham } from '@/lib/viPham'
import { docCtyDacThu, tamBoQuaCongNo } from '@/lib/ctyDacThu'

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  )
}

// Supabase/PostgREST giới hạn TỐI ĐA 1000 dòng/query mặc định (im lặng cắt bớt, KHÔNG báo lỗi)
// — xem [[project_postgrest_1000row_limit]]. Route này scope theo 1 phòng nên hiện còn dư dả
// (phòng đông nhất ~490 dòng task_records/tháng), nhưng phòng sẽ tiếp tục nhận thêm nhân viên/
// khách hàng nên vẫn phân trang phòng ngừa thay vì đợi vỡ lại như kpi-overview/work-log.
async function fetchAllRows(buildQuery, pageSize = 1000) {
  let all = []
  let from = 0
  while (true) {
    // Sắp theo id để lật trang ổn định — không sắp thì trang sau lặp / bỏ sót dòng (đo thật 17/10/2026).
    const { data, error } = await buildQuery().order('id').range(from, from + pageSize - 1)
    if (error) throw error
    all = all.concat(data || [])
    if (!data || data.length < pageSize) break
    from += pageSize
  }
  return all
}

// GET /api/admin/room?roomId=xxx&year=2026&month=5
export async function GET(request) {
  const { searchParams } = new URL(request.url)
  const roomId = searchParams.get('roomId')
  const year   = Number(searchParams.get('year')  || new Date().getFullYear())
  const month  = Number(searchParams.get('month') || new Date().getMonth() + 1)

  if (!roomId) return Response.json({ error: 'Missing roomId' }, { status: 400 })

  const auth = await requireRoomAccess(roomId)
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })

  const supabase = getAdmin()

  // Parallel fetch: room + staff + task_definitions
  const [{ data: room }, { data: staffList }, { data: taskDefs }] = await Promise.all([
    supabase.from('rooms').select('*').eq('id', roomId).single(),
    supabase.from('staff').select('id, full_name, role').eq('room_id', roomId).order('full_name'),
    supabase.from('task_definitions').select('id, name, deadline_day, sort_order, applies_to, report_type, is_active, month').eq('is_active', true).order('sort_order'),
  ])

  if (!room) return Response.json({ error: 'Room not found' }, { status: 404 })
  if (!staffList || staffList.length === 0) {
    return Response.json({
      room, staff: [],
      totals: { taskPct: 0, debtPct: 0, clientCount: 0, totalTasks: 0, doneTasks: 0, totalFee: 0, collected: 0 },
      taskDefs: [],
    })
  }

  const staffIds = staffList.map(s => s.id)
  // Đã gộp address/tax_status/other_debt vào select chính — bỏ hẳn round-trip "extraMap" cũ
  // (trước đây truy vấn lại y nguyên bảng clients chỉ để lấy thêm 3 cột này).
  const CLIENT_COLS = 'id, name, tax_code, assigned_to, monthly_fee, report_type, fee_period, status, client_code, address, tax_status, other_debt, contract_start, created_at'

  // Clients chính (assigned_to) và "phụ trách phụ" không phụ thuộc nhau — chạy song song
  const [{ data: ownedClients }, { data: secondaryRows }] = await Promise.all([
    supabase.from('clients').select(CLIENT_COLS).in('assigned_to', staffIds),
    supabase.from('client_secondary_staff').select('client_id, staff_id').in('staff_id', staffIds),
  ])

  const secondaryClientIds = [...new Set((secondaryRows || []).map(r => r.client_id))]
  const { data: secondaryClientRecords } = secondaryClientIds.length > 0
    ? await supabase.from('clients').select(CLIENT_COLS).in('id', secondaryClientIds)
    : { data: [] }

  const clients = [...(ownedClients || []), ...(secondaryClientRecords || [])]
  const extraMap = {}
  for (const c of clients) extraMap[c.id] = c

  // Active = đang sử dụng + đã tới mốc bắt đầu hợp đồng cho tháng đang xem (Trình ký + chưa
  // tới mốc đều bị loại khỏi tính toán tháng này)
  const isCounted = (c) => (c.status || 'active') === 'active' && countsForMonth(c, year, month)
  const activeOwnedClients = (ownedClients || []).filter(isCounted)
  const activeSecondaryClients = (secondaryClientRecords || []).filter(isCounted)
  const clientIds = [...new Set([...activeOwnedClients, ...activeSecondaryClients].map(c => c.id))]

  if (clientIds.length === 0) {
    const staffData = staffList.map(s => ({ ...s, clientCount: 0, clients: [], taskPct: 100, debtPct: 0, totalTasks: 0, doneTasks: 0, totalFee: 0, collectedFee: 0 }))
    return Response.json({ room, staff: staffData, totals: { taskPct: 100, debtPct: 0, clientCount: 0, doneTasks: 0, totalTasks: 0, totalFee: 0, collected: 0 }, taskDefs: taskDefs || [] })
  }

  // Tự động chuyển nợ thiếu của các tháng trước thành nợ tồn — chỉ khi đang xem đúng tháng hiện tại.
  const nowDt = new Date()
  if (year === nowDt.getFullYear() && month === nowDt.getMonth() + 1) {
    await ensureRollovers(supabase, clientIds, year, month)
    // other_debt có thể vừa được cập nhật bởi ensureRollovers — refetch để extraMap không bị stale
    const { data: refreshedDebt } = await supabase.from('clients').select('id, other_debt').in('id', clientIds)
    for (const r of (refreshedDebt || [])) {
      if (extraMap[r.id]) extraMap[r.id].other_debt = r.other_debt
    }
  }

  // Phí HCNS của các công ty có tick "Có sử dụng DV HCNS". Đọc riêng, KHÔNG trộn vào
  // feeCollections — %-KPI thu hồi công nợ chỉ tính phí kế toán (yêu cầu chốt 2026-09-03).
  // Thiếu bảng hcns_* (bản clone) -> map rỗng, phần kế toán chạy nguyên vẹn.
  const hcns = await loadHcnsFees(supabase, clientIds, year, month)
  const hcnsByClient = hcns.byClient

  // task_records + fee_collections for selected month (both types)
  const [taskRecords, feeCollections, feeKhach, feePlanRows, changeLogRows, rolloverRows] = await Promise.all([
    fetchAllRows(() => supabase.from('task_records').select('id, client_id, task_def_id, is_done, done_at, note').in('client_id', clientIds).eq('year', year).eq('month', month)),
    fetchAllRows(() => supabase.from('service_fees').select('client_id, amount').in('client_id', clientIds).eq('year', year).eq('month', month).eq('type', 'ketoan')),
    // Lấy kèm `note` — tab "Công nợ phòng" hiển thị nội dung ghi chú của khoản thu khác
    // (vd "Phí làm BCTC năm 2025") để biết khoản đó thu về việc gì, không chỉ số tiền.
    fetchAllRows(() => supabase.from('service_fees').select('client_id, amount, note').in('client_id', clientIds).eq('year', year).eq('month', month).eq('type', 'khach')),
    // Lịch sử đổi phí — tra đúng phí tại tháng đang xem thay vì monthly_fee sống.
    fetchAllRows(() => supabase.from('service_fees').select('client_id, year, month, amount').in('client_id', clientIds).eq('type', 'fee_plan')),
    fetchAllRows(() => supabase.from('client_change_log').select('client_id, old_value, changed_at')
      .in('client_id', clientIds).eq('entity', 'monthly_fee').eq('action', 'update')),
    // Dòng "nợ tồn tự động" của ĐÚNG tháng đang xem. Tháng đã quá hạn thì khoản chưa thu đã
    // chuyển sang nợ tồn và được thu ở mục "Nợ tồn cũ" (tạo dòng type='no_ton', KHÔNG tạo dòng
    // 'ketoan' cho tháng gốc) — nên "phí trừ đã thu" của tháng gốc không còn nói đúng số nợ nữa.
    // Số nợ thật của tháng đó là remaining_amount ở đây. Xem lib/debtRollover.js.
    // CHỈ nguồn kế toán. Từ sql/28 một tháng có thể có hai dòng (kế toán + HCNS); không lọc thì
    // rolloverMap bên dưới ghi đè dòng này bằng dòng kia và số nợ kế toán của tháng hiện sai.
    // Phí HCNS đi đường riêng qua loadHcnsFees, không gộp vào đây.
    // Dùng .or thay .eq: dòng cũ của bản clone chưa chạy sql/11 có thể để source rỗng, mà
    // PostgREST loại luôn dòng rỗng khi so sánh bằng.
    fetchAllRows(() => supabase.from('debt_rollovers').select('client_id, remaining_amount')
      .in('client_id', clientIds).eq('year', year).eq('month', month)
      .or('source.is.null,source.eq.ketoan')),
  ])

  // Công ty CHỈ dùng Dịch vụ khác — đọc riêng, thiếu cột thì coi như không có ai (lib/dvkOnly.js).
  const dvkOnly = await docDvkOnly(supabase, clientIds)
  // Công ty đặc thù (lib/ctyDacThu.js): gia hạn thu → kỳ còn gia hạn mà chưa thu đủ tạm không tính %-công nợ
  const dacThu = await docCtyDacThu(supabase)
  const boQuaNo = (c, phi) => tamBoQuaCongNo(dacThu.giaHan.get(c.id) || 0, year, month, phi, feeMap[c.id] || 0)

  // Dấu "TP đã kiểm tra" của đúng tháng đang xem (sql/27). Bản clone chưa chạy file SQL đó thì
  // chưa có bảng — nuốt lỗi, coi như chưa công ty nào được đóng dấu, cả trang vẫn chạy nguyên vẹn.
  // (fetchAllRows NÉM lỗi chứ không trả rỗng, nên bắt buộc phải bọc try.)
  let reviewRows = []
  try {
    reviewRows = await fetchAllRows(() => supabase.from('checklist_reviews')
      .select('client_id, reviewed_by, reviewed_at, done_count')
      .in('client_id', clientIds).eq('year', year).eq('month', month))
  } catch (_) { reviewRows = [] }

  // Build lookup maps
  const taskRecMap = {}  // clientId_taskDefId → record
  for (const r of (taskRecords || [])) taskRecMap[r.client_id + '_' + r.task_def_id] = r

  // Số việc ĐANG xong của từng công ty — đếm thẳng dòng task_records có is_done, đúng cách mà
  // /api/admin/checklist-review đếm lúc đóng dấu. Hai chỗ đếm lệch nhau thì dấu vừa đóng xong đã
  // tự báo "đã đổi".
  const doneCountMap = {}
  for (const r of (taskRecords || [])) if (r.is_done) doneCountMap[r.client_id] = (doneCountMap[r.client_id] || 0) + 1

  const staffNameMap = {}
  for (const s of staffList) staffNameMap[s.id] = s.full_name
  // CÙNG HÌNH DẠNG với /api/admin/checklist-review — ClientChecklist nhận dấu từ đây làm giá trị
  // ban đầu để nút hiện ra ngay, khỏi phải chờ thêm một lượt gọi API nữa (anh báo 14/10/2026: nút
  // này ra chậm hơn các nút còn lại). Đổi tên trường ở một bên mà quên bên kia là nút tắt ngúm.
  const reviewMap = {}
  for (const r of reviewRows) {
    reviewMap[r.client_id] = {
      reviewedBy: r.reviewed_by,
      // Trưởng phòng đã chuyển phòng khác thì không còn trong staffList -> để null, giao diện chỉ
      // hiện ngày kiểm. Vẫn hơn là giấu luôn cái dấu đi.
      reviewedName: staffNameMap[r.reviewed_by] || null,
      reviewedAt: r.reviewed_at,
      doneCount: r.done_count,
      currentCount: doneCountMap[r.client_id] || 0,
      changed: (doneCountMap[r.client_id] || 0) !== r.done_count,
    }
  }

  const feeMap = {}
  for (const f of (feeCollections || [])) feeMap[f.client_id] = Number(f.amount) || 0
  // clientId → số nợ CÒN LẠI của tháng này sau khi đã chuyển sang nợ tồn. Có mặt trong map =
  // tháng này đã chốt sổ chuyển nợ tồn; giá trị 0 = đã thu xong qua mục "Nợ tồn cũ".
  const rolloverMap = {}
  for (const r of (rolloverRows || [])) rolloverMap[r.client_id] = Number(r.remaining_amount) || 0
  const feeKhachMap = {}
  const feeKhachNoteMap = {}
  for (const f of (feeKhach || [])) {
    feeKhachMap[f.client_id] = Number(f.amount) || 0
    feeKhachNoteMap[f.client_id] = f.note || null
  }

  // Tiền thu của HỒ SƠ "Dịch vụ khác" (sql/24) cộng chung vào "đã thu khác" của tháng — nếu không,
  // từ lúc chuyển sang hồ sơ thì số thu khác trên trang phòng tụt về 0 dù tiền vẫn về.
  // Bảng chưa tạo (bản clone / chưa chạy SQL) -> bỏ qua im lặng.
  try {
    const { data: dvk } = await supabase.from('other_service_payments')
      .select('client_id, amount').in('client_id', clientIds).eq('year', year).eq('month', month)
    for (const p of dvk || []) feeKhachMap[p.client_id] = (feeKhachMap[p.client_id] || 0) + (Number(p.amount) || 0)
  } catch (_) { /* chưa có bảng dịch vụ khác */ }

  // Deadline date helper: deadline_day of selected month/year — clamp về số ngày thực có
  // của tháng + dời sang thứ 2 nếu rơi Chủ nhật.
  const deadlineDate = (deadlineDay) => effectiveDeadlineDate(year, month, deadlineDay)
  const daysLate = (doneAt, deadlineDay) => {
    if (!doneAt) return null
    const done = new Date(doneAt)
    const deadline = deadlineDate(deadlineDay)
    return Math.floor((done - deadline) / 86400000) // diff in days
  }

  // Tasks applicable for a client in the selected month
  const getApplicableTasks = (client) => dvkOnly.has(client.id) ? [] : (taskDefs || []).filter(t => {
    if (t.is_active === false) return false
    // Only tasks for this specific month
    if (t.month && Number(t.month) !== month) return false
    // Match report_type — checklist mẫu đã có sẵn task riêng cho từng tháng/từng loại báo cáo
    const taskType = t.report_type || 'monthly'
    const clientType = client.report_type || 'monthly'
    return taskType === clientType
  })

  // Task status: 'done_ontime' | 'done_late1' | 'done_late3' | 'pending' | 'overdue'
  const taskStatus = (rec, deadlineDay) => {
    if (!rec || !rec.is_done) {
      const today = new Date()
      // Chỉ tính "Quá hạn" khi đã qua HẾT ngày hạn (từ 0h ngày kế tiếp)
      const deadlineEnd = new Date(deadlineDate(deadlineDay).getTime() + 86400000)
      return today >= deadlineEnd ? 'overdue' : 'pending'
    }
    const late = daysLate(rec.done_at, deadlineDay)
    if (late <= 0) return 'done_ontime'
    if (late <= 2) return 'done_late1'
    return 'done_late3'
  }

  const buildClientWithTasks = (c0, isSecondary) => {
    const c = { ...c0, khong_vat: dacThu.khongVat.has(c0.id), gia_han_thu_thang: dacThu.giaHan.get(c0.id) || 0 }
    const appTasks = getApplicableTasks(c)
    const tasksWithStatus = appTasks.map(t => {
      const rec = taskRecMap[c.id + '_' + t.id] || null
      const status = taskStatus(rec, t.deadline_day)
      return { ...t, rec, status }
    })
    const extra = extraMap[c.id] || {}
    return {
      ...c, isSecondary,
      // Phí ĐÚNG tại tháng đang xem — không phải monthly_fee sống, tránh đổi phí hôm nay làm
      // sai lại công nợ của tháng cũ đang xem.
      monthly_fee: resolveFeeForMonth(feePlanRows || [], c.id, year, month, c.monthly_fee, changeLogRows || []),
      address: extra.address || null, tax_status: extra.tax_status || null, other_debt: Number(extra.other_debt) || 0,
      collected: feeMap[c.id] || 0, collectedKhach: feeKhachMap[c.id] || 0,
      collectedKhachNote: feeKhachNoteMap[c.id] || null,
      // Tháng này đã chốt sổ chuyển nợ tồn chưa, và còn nợ bao nhiêu sau khi thu qua "Nợ tồn cũ".
      // null = chưa chuyển (còn trong hạn thu bình thường).
      rolloverRemaining: Object.prototype.hasOwnProperty.call(rolloverMap, c.id) ? rolloverMap[c.id] : null,
      // Phí HCNS — chỉ để hiển thị/gộp vào "Còn phải thu", KHÔNG cộng vào collected.
      usesHcns: !!hcnsByClient[c.id],
      hcnsFee: hcnsByClient[c.id]?.fee || 0,
      hcnsCollected: hcnsByClient[c.id]?.collected || 0,
      hcnsDue: hcnsByClient[c.id]?.due || false,
      tasks: tasksWithStatus, taskTotal: tasksWithStatus.length,
      taskDone: tasksWithStatus.filter(t => t.status.startsWith('done')).length,
      // null = trưởng phòng chưa soát tháng này của công ty này.
      review: reviewMap[c.id] || null,
      // Giao diện đọc cờ này để hiện nhãn "Dịch vụ khác" và ẩn dòng đếm việc.
      dvk_only: dvkOnly.has(c.id),
    }
  }

  const mean = (arr) => arr.length === 0 ? 0 : Math.round(arr.reduce((a, v) => a + v, 0) / arr.length)
  // % công việc của 1 công ty (dùng để tính trung bình cộng theo nhân viên) — cùng công thức với
  // app/api/admin/kpi-overview/route.js (KHÔNG dồn tổng số việc toàn bộ công ty rồi chia — cách
  // đó làm công ty nhiều việc lấn át công ty ít việc, ra số khác Trang chủ/Báo cáo KPI dù cùng 1
  // nhân viên cùng 1 tháng). %-công nợ thì NGƯỢC LẠI — xem debtPct bên dưới.
  const clientTaskPct = (built) => built.tasks.length === 0 ? 100 : Math.round(built.tasks.filter(t => t.status === 'done_ontime').length / built.tasks.length * 100)

  const viPham = await docViPham(supabase, year, month, staffIds)

  // Build per-staff data
  const staffData = staffList.map(s => {
    const myOwnedClients = activeOwnedClients.filter(c => c.assigned_to === s.id)
    const mySecondaryClientIds = (secondaryRows || []).filter(r => r.staff_id === s.id).map(r => r.client_id)
    const mySecondaryClients = activeSecondaryClients.filter(c => mySecondaryClientIds.includes(c.id))

    let totalTasks = 0, doneTasks = 0, totalFee = 0, collectedFee = 0

    const ownedWithTasks = myOwnedClients.map(c => {
      const built = buildClientWithTasks(c, false)
      const countable = built.tasks.filter(t => t.status !== 'done_late3')
      const doneCountable = countable.filter(t => t.status === 'done_ontime' || t.status === 'done_late1')
      totalTasks += built.tasks.length
      doneTasks  += doneCountable.length + built.tasks.filter(t => t.status === 'done_late3').length
      // Doanh thu chỉ tính công ty mình là nhân viên chính — công ty quý chưa tới hạn thu (hoặc
      // còn trong hạn khoan) không tính vào công nợ tháng này.
      built.tamBoQuaNo = feeCountsForMonth(c.fee_period, year, month) && boQuaNo(c, Number(built.monthly_fee) || 0)
      if (feeCountsForMonth(c.fee_period, year, month) && !built.tamBoQuaNo) {
        totalFee     += Number(built.monthly_fee) || 0
        collectedFee += feeMap[c.id] || 0
      }
      return built
    })

    const secondaryWithTasks = mySecondaryClients.map(c => {
      const built = buildClientWithTasks(c, true)
      // Việc vẫn tính để theo dõi tiến độ chung, nhưng KHÔNG cộng doanh thu/công nợ
      const countable = built.tasks.filter(t => t.status !== 'done_late3')
      const doneCountable = countable.filter(t => t.status === 'done_ontime' || t.status === 'done_late1')
      totalTasks += built.tasks.length
      doneTasks  += doneCountable.length + built.tasks.filter(t => t.status === 'done_late3').length
      return built
    })

    const clientsWithTasks = [...ownedWithTasks, ...secondaryWithTasks]

    // %-KPI: TRUNG BÌNH CỘNG theo từng công ty CHÍNH (owned) — cùng công thức với kpi-overview
    // (Trang chủ, Báo cáo KPI), KHÔNG dồn tổng số việc/tổng phí rồi chia (cách cũ làm công ty
    // nhiều việc/phí lấn át công ty ít việc/phí, ra số khác 2 trang kia dù cùng 1 nhân viên/tháng).
    // Công ty phụ trách phụ vẫn hiện trong danh sách (clientsWithTasks) nhưng không tính vào %.
    // Cong ty CHI dung Dich vu khac: khong co checklist nen LOAI HAN khoi trung binh. De nguyen
    // thi no roi vao nhanh `tasks.length === 0 ? 100` cua clientTaskPct, thanh 100% cho khong.
    const ctyChamViec = ownedWithTasks.filter(c => !dvkOnly.has(c.id))
    const taskPcts = ctyChamViec.map(clientTaskPct)
    const debtCountedClients = ownedWithTasks.filter(c => feeCountsForMonth(c.fee_period, year, month) && !c.tamBoQuaNo)
    // %-công việc GỐC rồi mới trừ vi phạm (lib/viPham.js) — trả cả hai để trang ghi rõ đã trừ bao nhiêu.
    // Chỉ phụ trách công ty DVK → 100% mặc định, vẫn không vào TB phòng (chamViec false) — anh chốt 02/11/2026,
    // giữ cùng luật với lib/kpiTongQuan.js
    const chiDvk = ctyChamViec.length === 0 && ownedWithTasks.some(c => dvkOnly.has(c.id))
    const taskPctGoc = ctyChamViec.length === 0 ? (chiDvk ? 100 : 0) : mean(taskPcts)
    const taskPct = truViPham(taskPctGoc, viPham.get(s.id))
    // %-công nợ nhân viên (2026-08-24, đổi theo yêu cầu) = TỔNG tiền đã thu / TỔNG phí phải thu
    // gộp tất cả công ty đến hạn của người đó — totalFee/collectedFee đã dồn sẵn ở vòng lặp
    // ownedWithTasks.map bên trên, KHÔNG phải trung bình cộng % từng công ty (khác task ở trên).
    const debtPct = myOwnedClients.length === 0 ? 0 : (debtCountedClients.length ? (totalFee === 0 ? 100 : Math.round(collectedFee / totalFee * 100)) : 100)

    const chamViec = ctyChamViec.length > 0
    // Công ty "chỉ Dịch vụ khác" vẫn tính vào %-công nợ (thu hằng tháng) — chỉ bỏ khỏi %-công việc.
    const chamNo = myOwnedClients.length > 0
    return { ...s, clientCount: myOwnedClients.length, clients: clientsWithTasks, taskPct, taskPctGoc, viPham: viPham.get(s.id) || null, debtPct, totalTasks, doneTasks, totalFee, collectedFee, chamViec, chamNo }
  })

  const sumKpiTotal = staffData.reduce((a, s) => a + s.clients.reduce((b, c) => b + c.tasks.length, 0), 0)
  const sumKpiDone  = staffData.reduce((a, s) => a + s.clients.reduce((b, c) => b + c.tasks.filter(t => t.status === 'done_ontime').length, 0), 0)
  const sumFee      = staffData.reduce((a, s) => a + s.totalFee, 0)
  const sumCollect  = staffData.reduce((a, s) => a + s.collectedFee, 0)

  const totals = {
    // Trung bình cộng theo nhân viên trong phòng — khớp avg_task_pct/avg_debt_pct của
    // kpi-overview (Trang chủ) cho cùng phòng, thay vì dồn tổng việc/phí toàn phòng rồi chia.
    // Người KHÔNG có công ty nào để chấm trong tháng (chưa nhận công ty, tài khoản dùng chung kiểu
    // "TP Dakshin", hay chỉ ôm công ty "chỉ Dịch vụ khác") vẫn hiện 0% ở danh sách nhân viên nhưng
    // KHÔNG được tính vào trung bình phòng — tính 0% là kéo oan cả phòng (anh duyệt 17/10/2026:
    // Danxia T8 43% → 65%, Grand 85% → 95%). Áp cho cả %-công việc lẫn %-công nợ.
    taskPct:     mean(staffData.filter(s => s.chamViec).map(s => s.taskPct)),
    debtPct:     mean(staffData.filter(s => s.chamNo).map(s => s.debtPct)),
    totalTasks:  sumKpiTotal,
    doneTasks:   sumKpiDone,
    totalFee:    sumFee,
    collected:   sumCollect,
    clientCount: activeOwnedClients.length,
  }

  // Khối DÒNG TIỀN công nợ phòng (tồn đầu kỳ + phát sinh − đã thu = chuyển kỳ sau). Tính ở
  // MÁY CHỦ, giao diện chỉ hiển thị — trước đây mỗi trang tự cộng lại nên ra số khác nhau
  // (ca %-công nợ 01/10/2026). Truyền TẤT CẢ công ty nhân viên chính kể cả đã ngưng dịch vụ:
  // còn nợ thì vẫn phải đòi, chỉ phí phát sinh trong kỳ mới gate theo hợp đồng/kỳ thu.
  let dongTien = null
  try {
    dongTien = await tinhDongTienPhong(supabase, {
      clients: ownedClients || [],
      year, month,
      feePlanRows: feePlanRows || [],
      changeLogRows: changeLogRows || [],
      feeKetoanMap: feeMap,
      hcnsByClient,
      hcnsLichSu: { links: hcns.links || [], plans: hcns.plans || [], paid: hcns.paid || [] },
    })
  } catch (e) {
    console.error('dongTienPhong:', e?.message || e)
  }
  // Khối "Đã ngưng dịch vụ — còn phải thu" lấy số dư TỚI HÔM NAY, không theo tháng đang xem (lib/ngungConNo.js,
  // ca KARAOKE STAR 16/11/2026). Đang xem đúng tháng hiện tại thì số đã đúng, khỏi tính lại.
  if (dongTien) {
    const ht = kyHienTaiVN()
    if (ht.year * 12 + ht.month !== year * 12 + month) {
      try { dongTien.ngungConNo = await ngungConNoHienTai(supabase, ownedClients || []) }
      catch (e) { console.error('ngungConNo:', e?.message || e) }
    }
  }

  // hcnsInstalled: bản clone không chạy sql/06_hcns_module.sql -> false -> thẻ HCNS không
  // render. Savitax thì luôn true, thẻ hiện kể cả khi chưa công ty nào dùng dịch vụ.
  // NHÂN VIÊN THƯỜNG chỉ thấy công ty của chính mình (anh chốt 09/12/2026, đề nghị Trương Gia lần 2): công ty + tiền từng người
  // của đồng nghiệp bị bỏ khỏi phản hồi (giữ công ty mình là nhân viên phụ), khối dòng tiền (có danh sách công ty ngưng còn nợ)
  // không trả. Số tổng của phòng (% và tổng phí / đã thu) vẫn giữ — cùng số Trang chủ / Báo cáo KPI.
  if (!(await xemToanBoPhong(supabase, auth.caller, roomId))) {
    const toi = auth.caller.staffId
    const { data: phuCuaToi } = await supabase.from('client_secondary_staff').select('client_id').eq('staff_id', toi)
    const laPhu = new Set((phuCuaToi || []).map(r => r.client_id))
    const gon = staffData.map(s => s.id === toi ? s : {
      ...s, clients: s.clients.filter(c => laPhu.has(c.id)), totalFee: 0, collectedFee: 0,
    })
    return Response.json({ room, staff: gon, totals, dongTien: null, hcnsInstalled: hcns.installed, taskDefs: taskDefs || [], chiCuaToi: true })
  }
  return Response.json({ room, staff: staffData, totals, dongTien, hcnsInstalled: hcns.installed, taskDefs: taskDefs || [] })
}
