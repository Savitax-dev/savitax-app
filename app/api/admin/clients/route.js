import { createClient } from '@supabase/supabase-js'
import { callerHasPermission, requireAdmin, requireLogin } from '@/lib/serverAuth'
import { locCongTyDuocXem } from '@/lib/phamViCongTy'
import { syncHcnsForClient, getLinkedHcnsMap, stopHcnsForClient } from '@/lib/hcnsSync'
import { shouldUpdateLiveFee } from '@/lib/feeDue'
import { recomputeRolloversFrom } from '@/lib/debtRollover'

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  )
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// NHẬT KÝ SỬA THÔNG TIN CÔNG TY (2026-09-23)
//
// Trước đây client_change_log chỉ ghi 2 thứ: phí dịch vụ và tài khoản/mật khẩu. Đổi tên công ty,
// MST, mã KH, nhân viên phụ trách... đều sửa IM LẶNG, không để lại dấu vết — ca thật: người dùng
// hỏi vì sao một công ty bị đổi tên, phải dò 8 bản backup hằng tuần mới trả lời được, và nếu thay
// đổi xảy ra rồi sửa lại trong cùng tuần thì không cách nào biết.
//
// Mỗi trường đổi = 1 dòng log, để lịch sử của công ty đọc được từng thay đổi một.
const TRACKED = {
  name:           'Tên công ty',
  tax_code:       'Mã số thuế',
  client_code:    'Mã khách hàng',
  representative: 'Người đại diện / Giám đốc',
  address:        'Địa chỉ thuế',
  tax_status:     'Tình trạng thuế',
  assigned_to:    'Nhân viên phụ trách',
  status:         'Trạng thái',
  fee_period:     'Kỳ thu phí',
  report_type:    'Loại báo cáo',
  contract_start: 'Ngày bắt đầu hợp đồng',
  other_debt:     'Nợ tồn cũ',
  uses_hcns:      'Có dùng dịch vụ HCNS',
  is_hkd:         'Là hộ kinh doanh',
  dvk_only:       'Chỉ dùng Dịch vụ khác',
}
const STATUS_LABEL = { pending: 'Trình ký', active: 'Đang sử dụng', inactive: 'Ngưng dịch vụ', transferred: 'Chuyển NV' }
const PERIOD_LABEL = { monthly: 'Tháng', quarterly: 'Quý' }

// Đổi giá trị thô thành chữ người đọc hiểu (id nhân viên -> tên, 'active' -> 'Đang sử dụng'...).
function readable(field, value, staffNames) {
  if (value === null || value === undefined || value === '') return ''
  if (field === 'assigned_to') return staffNames.get(value) || String(value)
  if (field === 'status') return STATUS_LABEL[value] || String(value)
  if (field === 'fee_period' || field === 'report_type') return PERIOD_LABEL[value] || String(value)
  if (field === 'other_debt') return Number(value).toLocaleString('vi-VN') + 'đ'
  if (field === 'uses_hcns' || field === 'is_hkd' || field === 'dvk_only') return value === true ? 'Có' : 'Không'
  return String(value)
}

// So `before` với `updateData`, ghi 1 dòng log cho mỗi trường thật sự đổi. Lỗi ghi log KHÔNG được
// làm hỏng thao tác sửa (dữ liệu đã lưu xong rồi) — chỉ ghi ra console.
async function logClientChanges(supabase, { clientId, before, updateData, changedBy }) {
  try {
    const fields = Object.keys(TRACKED).filter(f => updateData[f] !== undefined
      && String(before?.[f] ?? '') !== String(updateData[f] ?? ''))
    if (!fields.length) return

    const staffNames = new Map()
    if (fields.includes('assigned_to')) {
      const ids = [before?.assigned_to, updateData.assigned_to].filter(Boolean)
      if (ids.length) {
        const { data } = await supabase.from('staff').select('id, full_name').in('id', ids)
        for (const s of data || []) staffNames.set(s.id, s.full_name)
      }
    }

    await supabase.from('client_change_log').insert(fields.map(f => ({
      client_id: clientId,
      entity: 'client_info',
      entity_label: TRACKED[f],
      field: f,
      old_value: readable(f, before?.[f], staffNames),
      new_value: readable(f, updateData[f], staffNames),
      action: 'update',
      changed_by: changedBy || null,
    })))
  } catch (e) {
    console.error('logClientChanges:', e?.message || e)
  }
}

// Mọi nhân viên đều THÊM được công ty (chủ động thêm khi được giao phụ trách); PATCH: nhân viên thường chỉ sửa
// công ty mình phụ trách. GET chỉ trả công ty người gọi được xem (lib/phamViCongTy.js) — trước 09/12/2026 trả
// TOÀN BỘ (phí, nợ, MST, người đại diện) rồi để trình duyệt lọc, ai gọi thẳng API là thấy hết (báo cáo kiểm thử).
export async function GET() {
  const auth = await requireLogin()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })

  const supabase = getAdmin()
  const [{ data: clients0, error }, { data: staffList }] = await Promise.all([
    supabase.from('clients').select('*').order('name'),
    supabase.from('staff').select('id, full_name, room_id, rooms(name)'),
  ])
  if (error) return Response.json({ error: error.message }, { status: 400 })
  const clients = await locCongTyDuocXem(supabase, auth.caller, clients0 || [], staffList || [])

  const staffMap = {}
  for (const s of (staffList || [])) staffMap[s.id] = s

  // Phí DV HCNS để hiện kèm trên thẻ công ty. Bản clone chưa cài module HCNS thì trả Map rỗng,
  // trang vẫn chạy đủ — xem lib/hcnsSync.js.
  const hcnsMap = await getLinkedHcnsMap(supabase, (clients || []).map(c => c.id))

  const data = (clients || []).map(c => ({
    ...c,
    monthly_fee: Number(c.monthly_fee) || 0,
    other_debt: Number(c.other_debt) || 0,
    client_code:    c.client_code    || null,
    representative: c.representative || null,
    status: c.status || 'active',
    report_type: c.report_type || 'monthly',
    fee_period: c.fee_period || 'monthly',
    uses_hcns: c.uses_hcns === true,
    is_hkd: c.is_hkd === true,
    dvk_only: c.dvk_only === true,
    hcns_fee: c.uses_hcns === true ? Number(hcnsMap.get(c.id)?.hcns_fee) || 0 : 0,
    // Đã từng dùng HCNS rồi ngừng: lần bật lại chỉ nhập phí mới, KHÔNG trừ vào phí kế toán lần
    // nữa — lần tách đầu tiên đã trừ rồi, trừ tiếp là cắt oan tiền của công ty.
    had_hcns: hcnsMap.has(c.id),
    staff: staffMap[c.assigned_to] || null,
  }))
  return Response.json({ data })
}

export async function POST(request) {
  const auth = await requireLogin()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })

  const body = await request.json()
  const { name, tax_code, report_type, monthly_fee, assigned_to, address, tax_status, fee_period, fee_start, other_debt, client_code, representative, status, contract_start, uses_hcns, hcns_fee, is_hkd, dvk_only } = body
  if (!name || !tax_code || !assigned_to) {
    return Response.json({ error: 'Thiếu thông tin bắt buộc' }, { status: 400 })
  }
  const supabase = getAdmin()

  // Trạng thái: 'pending' (Trình ký) hoặc 'active' (Đang sử dụng) — mặc định active
  const newStatus = status === 'pending' ? 'pending' : (status || 'active')

  // Base fields that always exist
  const insertData = {
    name,
    tax_code,
    report_type: report_type || 'monthly',
    monthly_fee: Number(monthly_fee) || 0,
    assigned_to,
    is_active: newStatus === 'active',
    status: newStatus,
  }
  // Optional columns — only include if they have a value to avoid
  // "column not found in schema cache" errors on fresh deployments
  if (address) insertData.address = address
  if (tax_status) insertData.tax_status = tax_status
  if (fee_period) insertData.fee_period = fee_period
  if (other_debt) insertData.other_debt = Number(other_debt)
  // Mã KH gõ tay hay dính dấu cách đầu-cuối → tên thư mục tờ khai hỏng (ca SOHNEX 27/10/2026). Cắt luôn khi lưu.
  if (client_code && String(client_code).trim()) insertData.client_code = String(client_code).trim()
  if (representative) insertData.representative = representative
  // Bỏ trống "Ngày bắt đầu hợp đồng" nhưng có chọn "Áp dụng từ tháng" -> lấy luôn ngày 01 của
  // tháng đó làm mốc hợp đồng. Thiếu mốc này thì countsForMonth rơi về THÁNG NHẬP LÊN APP, công ty
  // bị tính KPI/công nợ ngay tháng đó (ca thật 05/10/2026: TRUETRUST nhập 30/09, phí áp từ T10,
  // vẫn hiện "0/8 việc T9" và kéo %-công việc của nhân viên xuống).
  if (contract_start) insertData.contract_start = contract_start
  else if (fee_start && /^\d{4}-\d{2}/.test(String(fee_start))) {
    insertData.contract_start = String(fee_start).slice(0, 7) + '-01'
  }
  // Ghi ngay lúc TẠO, không đợi sửa: Phân hệ Tờ khai đọc cờ này để bỏ qua hộ kinh doanh khi sinh
  // lịch hạn nộp. Thiếu ở đây thì công ty mới thêm sẽ lãnh nguyên bộ nghĩa vụ của doanh nghiệp.
  if (is_hkd)         insertData.is_hkd         = true
  // Cong ty CHI dung Dich vu khac: khong checklist, khong to khai, khong phi dinh ky.
  // Ghi ngay luc TAO giong is_hkd — thieu o day thi thang dau tien cong ty da bi tinh
  // nguyen bo checklist va keo %-cong viec cua nhan vien xuong. Xem sql/29.
  if (dvk_only)       insertData.dvk_only       = true

  let { data, error } = await supabase.from('clients').insert(insertData).select().single()

  // MST đã tồn tại -> BÁO LỖI, tuyệt đối không ghi đè.
  //
  // Trước đây nhánh này lặng lẽ `update` đè lên công ty cũ: tên, phí, nhân viên phụ trách, trạng
  // thái đều bị thay bằng số liệu vừa nhập, không một dòng nhật ký nào. Nhập nhầm 1 chữ số trong
  // MST là đủ để một công ty đang phục vụ "tự nhiên đổi tên" và đổi cả phí — không ai truy được.
  if (error && (error.code === '23505' || (error.message && error.message.includes('unique')))) {
    const { data: existing } = await supabase
      .from('clients').select('id, name, client_code, status').eq('tax_code', tax_code).maybeSingle()
    return Response.json({
      error: 'MST ' + tax_code + ' đã có trong hệ thống: ' + (existing?.name || '(không đọc được tên)')
        + (existing?.client_code ? ' (mã ' + existing.client_code + ')' : '')
        + '. Mở đúng công ty đó để sửa, hoặc kiểm tra lại MST vừa nhập.',
      duplicate: existing || null,
    }, { status: 409 })
  }

  // Retry with progressively fewer columns if schema is missing optional fields
  if (error && error.message && error.message.includes('schema cache')) {
    // Strip new optional columns first, then older ones
    const cols2 = ['contract_start', 'representative', 'client_code', 'other_debt', 'address', 'tax_status', 'fee_period', 'monthly_fee', 'report_type', 'status', 'is_active']
    let attempt = { ...insertData }
    for (const col of cols2) {
      if (!error || !error.message.includes('schema cache')) break
      delete attempt[col]
      const res = await supabase.from('clients').insert(attempt).select().single()
      data = res.data
      error = res.error
    }
  }

  if (error) return Response.json({ error: error.message }, { status: 400 })

  // Record initial fee to service_fees if monthly_fee is provided.
  // Công ty "Trình ký" (pending) CHƯA tính phí/tỉ lệ → không ghi service_fees ban đầu.
  if (data && newStatus !== 'pending' && monthly_fee && Number(monthly_fee) > 0) {
    let effectY, effectM
    const startSrc = contract_start || fee_start
    if (startSrc) {
      const parts = String(startSrc).split('-')
      effectY = Number(parts[0])
      effectM = Number(parts[1])
    } else {
      const now = new Date()
      effectY = now.getFullYear()
      effectM = now.getMonth() + 1
    }
    await supabase.from('service_fees').upsert({
      client_id: data.id,
      year: effectY,
      month: effectM,
      amount: Number(monthly_fee),
      note: fee_start ? ('Áp dụng từ T' + effectM + '/' + effectY) : 'Phí ban đầu',
    }, { onConflict: 'client_id,year,month' })
  }

  // Tick "Có sử dụng DV HCNS" ngay khi thêm công ty -> sinh luôn công ty bên Phòng HCNS.
  if (uses_hcns && data?.id) {
    await supabase.from('clients').update({ uses_hcns: true }).eq('id', data.id)
    await syncHcnsForClient(supabase, {
      clientId: data.id, usesHcns: true, hcnsFee: hcns_fee, createdBy: auth.caller?.staffId || null,
    })
  }

  return Response.json({ data })
}

export async function PATCH(request) {
  const permCheck = await callerHasPermission('manage_clients')
  if (!permCheck.caller) return Response.json({ error: permCheck.error }, { status: permCheck.status })

  const body = await request.json()
  const { id, assigned_to, address, tax_status, fee_period, status, monthly_fee, fee_history, other_debt, client_code, name, tax_code, representative, contract_start, report_type, updatedBy, uses_hcns, hcns_fee, hcns_from, hcns_stop_from, is_hkd, dvk_only, service_end } = body
  if (!id) return Response.json({ error: 'Missing id' }, { status: 400 })
  const supabase = getAdmin()

  // Lấy giá trị cũ để ghi lịch sử thay đổi + kiểm tra quyền sở hữu. Phải đọc ĐỦ các trường có ghi
  // nhật ký (xem TRACKED) — thiếu trường nào thì thay đổi của trường đó không được ghi lại.
  const { data: before } = await supabase.from('clients')
    .select('monthly_fee, ' + Object.keys(TRACKED).join(', ')).eq('id', id).single()
  const prevFee = before ? Number(before.monthly_fee) || 0 : null

  // Nhân viên thường (không có manage_clients) chỉ sửa được công ty mình đang phụ trách chính.
  if (!permCheck.ok && before?.assigned_to !== permCheck.caller.staffId) {
    return Response.json({ error: 'Không đủ quyền sửa công ty này' }, { status: 403 })
  }

  const updateData = {}
  if (assigned_to !== undefined) updateData.assigned_to = assigned_to
  if (address !== undefined) updateData.address = address
  if (tax_status !== undefined) updateData.tax_status = tax_status
  if (fee_period !== undefined) updateData.fee_period = fee_period
  if (status !== undefined) { updateData.status = status; updateData.is_active = status === 'active' }
  if (contract_start !== undefined) updateData.contract_start = contract_start || null
  if (monthly_fee !== undefined) updateData.monthly_fee = Number(monthly_fee)
  if (other_debt   !== undefined) updateData.other_debt   = Number(other_debt)
  if (client_code    !== undefined) updateData.client_code    = typeof client_code === 'string' ? client_code.trim() : client_code
  if (representative !== undefined) updateData.representative = representative
  if (name         !== undefined) updateData.name         = name
  if (tax_code     !== undefined) updateData.tax_code     = tax_code
  if (report_type  !== undefined) updateData.report_type  = report_type
  if (uses_hcns    !== undefined) updateData.uses_hcns    = uses_hcns === true
  // Hộ kinh doanh nộp 01/CNKD (TT40/2021), không nộp 01/GTGT, 05/KK-TNCN, 03/TNDN, BCTC — nên
  // Phân hệ Tờ khai BỎ QUA nhóm này khi sinh lịch hạn nộp. Xem scripts/soat-hkd.mjs.
  if (is_hkd       !== undefined) updateData.is_hkd       = is_hkd === true
  if (dvk_only     !== undefined) updateData.dvk_only     = dvk_only === true

  // Áp phí LÙI về tháng cũ: chỉ ghi mốc fee_plan cho tháng đó, KHÔNG được đụng vào
  // clients.monthly_fee (phí "sống" hiện tại). Nếu đã có mốc phí ở tháng SAU tháng đang áp thì
  // phí hiện tại vẫn phải là mốc mới nhất đó — ghi đè sẽ làm phí hiện tại tụt về mức cũ và
  // client_change_log ghi một lần "đổi phí" không có thật.
  // liveFeeKept: mốc phí mới nhất đang giữ phí hiện tại (nếu lần này là áp phí LÙI). Trả về cho
  // giao diện báo rõ — trước đây server lặng lẽ bỏ qua monthly_fee nên nhân viên tưởng lưu hỏng
  // (ca thật: HKD KIM HẰNG đã có mốc T9/2026 = 0đ, áp phí từ tháng trước đó nên phí vẫn là 0đ).
  let liveFeeKept = null
  if (fee_history && monthly_fee !== undefined) {
    const { data: existingPlans } = await supabase.from('service_fees')
      .select('year, month').eq('client_id', id).eq('type', 'fee_plan')
    if (!shouldUpdateLiveFee(existingPlans, fee_history.year, fee_history.month)) {
      delete updateData.monthly_fee
      const target = Number(fee_history.year) * 12 + Number(fee_history.month)
      const newer = (existingPlans || [])
        .filter(p => Number(p.year) * 12 + Number(p.month) > target)
        .sort((a, b) => (b.year * 12 + b.month) - (a.year * 12 + a.month))[0]
      liveFeeKept = {
        currentFee: prevFee,
        newerYear:  newer ? Number(newer.year)  : null,
        newerMonth: newer ? Number(newer.month) : null,
      }
    }
  }

  // Tháng ngưng dịch vụ (sql/25): lưu ngày 01 của tháng ngưng. Chuyển về trạng thái khác thì xoá,
  // không thì công ty dùng lại dịch vụ vẫn bị chặn phí theo mốc ngưng cũ.
  let seData = null
  if (status !== undefined) {
    if (status === 'inactive') {
      const m = /^(\d{4})-(\d{2})/.exec(String(service_end || ''))
      if (m) seData = { service_end: m[1] + '-' + m[2] + '-01' }
    } else {
      seData = { service_end: null }
    }
  }

  const { error } = await supabase.from('clients').update(updateData).eq('id', id)
  if (error) return Response.json({ error: error.message }, { status: 400 })
  if (seData) {
    // Ghi riêng: chưa chạy sql/25 thì cột chưa có — không được vì thế mà hỏng việc đổi trạng thái.
    const { error: seErr } = await supabase.from('clients').update(seData).eq('id', id)
    if (seErr) console.error('service_end chưa ghi được (đã chạy sql/25 chưa?):', seErr.message)
  }

  // Ghi nhật ký mọi thay đổi thông tin công ty (tên, MST, mã KH, nhân viên phụ trách...). Phí dịch
  // vụ có đường ghi riêng bên dưới nên không nằm trong TRACKED, tránh ghi 2 dòng cho cùng 1 việc.
  await logClientChanges(supabase, {
    clientId: id, before, updateData,
    changedBy: permCheck.caller?.staffId || updatedBy || null,
  })

  // Ngừng dùng DV HCNS kể từ một tháng: ghi mốc phí 0 tại tháng đó + gỡ khỏi tag Thời kỳ.
  // Đi đường riêng vì cần THÁNG ngừng, khác hẳn việc chỉ bật/tắt cờ uses_hcns.
  let hcnsStop = null
  if (hcns_stop_from && hcns_stop_from.year && hcns_stop_from.month) {
    hcnsStop = await stopHcnsForClient(supabase, {
      clientId: id, stopAt: hcns_stop_from, createdBy: permCheck.caller?.staffId || updatedBy || null,
    })
  }

  // Bật/tắt DV HCNS -> tạo hoặc ẩn công ty tương ứng bên Phòng HCNS. Không chặn luồng kế toán
  // nếu module HCNS chưa cài (bản clone) — syncHcnsForClient tự bỏ qua trong im lặng.
  else if (uses_hcns !== undefined || hcns_fee !== undefined || fee_period !== undefined) {
    await syncHcnsForClient(supabase, {
      clientId: id,
      usesHcns: uses_hcns !== undefined ? uses_hcns === true : true,
      hcnsFee: hcns_fee,
      createdBy: permCheck.caller?.staffId || updatedBy || null,
      // Tháng bắt đầu áp mức phí HCNS. Mặc định (bỏ trống) là tháng hiện tại như trước.
      feeAt: hcns_from && hcns_from.year && hcns_from.month ? hcns_from : undefined,
    })
  }

  // Ghi lịch sử khi phí dịch vụ kế toán hàng tháng thay đổi
  // updateData.monthly_fee bị gỡ ở trên nghĩa là đây là lần áp phí LÙI — phí hiện tại không đổi
  // nên không được ghi nhật ký "đổi phí", tránh client_change_log có dòng sai (dòng này còn được
  // resolveFeeForMonth dùng làm lớp fallback, ghi sai sẽ tính sai phí tháng cũ).
  if (updateData.monthly_fee !== undefined && prevFee !== null && prevFee !== Number(monthly_fee)) {
    await supabase.from('client_change_log').insert({
      client_id: id,
      entity: 'monthly_fee',
      entity_label: 'Phí dịch vụ kế toán hàng tháng',
      field: 'monthly_fee',
      old_value: String(prevFee),
      new_value: String(Number(monthly_fee)),
      action: 'update',
      // Lấy từ PHIÊN ĐĂNG NHẬP trước, không chờ client gửi `updatedBy` — giao diện sửa phí
      // trước đây quên gửi trường này nên 109/109 lần đổi phí đều không có tên người sửa
      // (mục "Ai đổi, lúc nào" luôn hiện "—"), trong khi cùng bảng thì credential ghi đủ.
      changed_by: permCheck.caller?.staffId || updatedBy || null,
    })
  }

  // If fee changed, also log to service_fees history (type 'fee_plan' — mức phí áp dụng,
  // tách riêng khỏi 'ketoan'/'khach' là số tiền đã thu thực tế)
  let rolloverChanges = []
  if (fee_history) {
    const { year, month, amount, note } = fee_history

    // Công ty chưa có "Ngày bắt đầu hợp đồng" mà áp phí từ tháng X: nếu TRƯỚC tháng X công ty chưa
    // có việc nào đã tick và chưa thu đồng nào thì đây là công ty mới -> lấy 01/X làm mốc hợp đồng.
    // Không có mốc này, countsForMonth rơi về tháng nhập lên app nên công ty bị tính KPI/công nợ
    // sớm hơn thực tế (ca TRUETRUST 05/10/2026). Công ty CŨ đã có dữ liệu tháng trước thì KHÔNG
    // đụng tới — số liệu các tháng đã chốt phải đứng yên.
    if (!before?.contract_start) {
      const moc = Number(year) * 12 + Number(month)
      const [{ data: viecCu }, { data: thuCu }] = await Promise.all([
        supabase.from('task_records').select('year, month').eq('client_id', id).eq('is_done', true),
        supabase.from('service_fees').select('year, month, amount').eq('client_id', id).in('type', ['ketoan', 'khach', 'no_ton']),
      ])
      const truocMoc = (r) => Number(r.year) * 12 + Number(r.month) < moc
      const coViec = (viecCu || []).some(truocMoc)
      const coThu  = (thuCu  || []).some(r => truocMoc(r) && Number(r.amount) > 0)
      if (!coViec && !coThu) {
        const mocNgay = String(year) + '-' + String(month).padStart(2, '0') + '-01'
        await supabase.from('clients').update({ contract_start: mocNgay }).eq('id', id)
        await logClientChanges(supabase, {
          clientId: id, before, updateData: { contract_start: mocNgay },
          changedBy: permCheck.caller?.staffId || updatedBy || null,
        })
      }
    }

    await supabase.from('service_fees').upsert({
      client_id: id,
      year: Number(year),
      month: Number(month),
      type: 'fee_plan',
      amount: Number(amount),
      note: note || null,
    }, { onConflict: 'client_id,year,month,type' })

    // Đổi phí LÙI phải tính lại các dòng "nợ tồn tự động" đã ghi cho những tháng đó — nếu không,
    // nợ tồn vẫn treo theo mức phí CŨ (ca thật: KING DƯỢC treo 5.640.000đ trong khi thực tế chỉ
    // còn thiếu 240.000đ sau khi giảm giá áp lùi từ T7). Xem lib/debtRollover.js.
    rolloverChanges = await recomputeRolloversFrom(supabase, id, Number(year), Number(month))
  }

  // Khi chuyển sang "Đang sử dụng" kèm ngày bắt đầu hợp đồng: ghi mốc phí ban đầu
  // tại tháng đó (nếu chưa có) để bắt đầu tính từ tháng áp dụng.
  if (status === 'active' && contract_start) {
    const parts = String(contract_start).split('-')
    const effectY = Number(parts[0]), effectM = Number(parts[1])
    if (effectY && effectM) {
      const { data: cli } = await supabase.from('clients').select('monthly_fee').eq('id', id).single()
      const fee = cli ? Number(cli.monthly_fee) || 0 : 0
      if (fee > 0) {
        const { data: existed } = await supabase.from('service_fees')
          .select('id').eq('client_id', id).eq('year', effectY).eq('month', effectM).eq('type', 'fee_plan').maybeSingle()
        if (!existed) {
          await supabase.from('service_fees').upsert({
            client_id: id, year: effectY, month: effectM, type: 'fee_plan',
            amount: fee, note: 'Áp dụng từ T' + effectM + '/' + effectY,
          }, { onConflict: 'client_id,year,month,type' })
        }
      }
    }
  }

  // Trả về để giao diện báo cho nhân viên biết nợ tồn đã được tính lại — đây là thay đổi
  // số tiền, không được lặng lẽ.
  return Response.json({ success: true, rolloverChanges, liveFeeKept, hcnsStop })
}

export async function DELETE(request) {
  const auth = await requireAdmin()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })

  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (!id) return Response.json({ error: 'Missing id' }, { status: 400 })
  const supabase = getAdmin()
  const { error } = await supabase.from('clients').delete().eq('id', id)
  if (error) return Response.json({ error: error.message }, { status: 400 })
  return Response.json({ success: true })
}
