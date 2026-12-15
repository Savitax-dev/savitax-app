import { createClient } from '@supabase/supabase-js'
import { requireLogin } from '@/lib/serverAuth'
import { chanGhiTay } from '@/lib/khoaGhiTay'
import { resolveFeeForMonthWithSource, feePeriodAt } from '@/lib/feeDue'
import { checkPrevMonthUnpaid, prevMonthOf } from '@/lib/prevMonthDebt'
import { evaluateCap, CAP_OK, CAP_UNVERIFIABLE } from '@/lib/feeCap'
import { canWriteAccountingDebt } from '@/lib/debtScope'
import { docCtyDacThu } from '@/lib/ctyDacThu'
import { dieuChinhNoTonKy, noTonThat } from '@/lib/debtRollover'

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  )
}

// POST /api/admin/save-debt
// Body: { clientId, year, month, type, amount, note, createdBy }
export async function POST(request) {
  const auth = await requireLogin()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })
  { const khoa = chanGhiTay(auth.caller); if (khoa) return khoa }   // tạm khóa ghi tay (lib/khoaGhiTay.js)

  try {
    const { clientId, year, month, type, amount, note, periods, force, monthConfirmed } = await request.json()
    const createdBy = auth.caller.staffId   // người ghi = phiên đăng nhập, không nhận từ trình duyệt (rà soát mã nguồn 15/12/2026, III.5)

    if (!clientId) return Response.json({ error: 'Missing required fields' }, { status: 400 })

    const supabase = getAdmin()

    // ── Phân quyền theo phạm vi ──────────────────────────────────────────────────
    // Công nợ kế toán (kế toán / khác / nợ tồn cũ) chỉ người làm kế toán của công ty đó mới được
    // ghi. Nhân viên phòng HCNS chỉ thao tác ở mục "Dịch vụ HCNS" (route hcns/save-debt riêng) —
    // nếu để lọt, họ có thể ghi nhầm vào công nợ kế toán khi mở hồ sơ từ trang Phòng HCNS.
    const canWrite = await canWriteAccountingDebt(supabase, auth.caller, clientId)
    if (!canWrite) {
      return Response.json({ error: 'Không đủ quyền cập nhật công nợ dịch vụ kế toán của công ty này' }, { status: 403 })
    }
    // Kiểm quyền TRƯỚC, kiểm đủ dữ liệu SAU (09/12/2026): người không có quyền gọi thiếu trường thì nhận 403, không phải 400.
    if (!type) return Response.json({ error: 'Missing required fields' }, { status: 400 })
    // Chỉ hai loại TIỀN THU đi đường này. 'fee_plan' (mốc phí), 'no_ton' (thu nợ tồn) có route riêng với luật riêng —
    // để lọt là người ghi công nợ sửa được cả lịch mức phí.
    if (!['ketoan', 'khach'].includes(type)) return Response.json({ error: 'Loại ghi không hợp lệ' }, { status: 400 })
    const soHopLe = v => Number.isFinite(Number(v)) && Number(v) >= 0
    if (amount !== undefined && !soHopLe(amount)) return Response.json({ error: 'Số tiền không hợp lệ (phải từ 0 trở lên)' }, { status: 400 })
    if (Array.isArray(periods) && (periods.length > 24 || periods.some(p => p?.amount !== undefined && !soHopLe(p.amount)))) {
      return Response.json({ error: 'Ghi gộp tối đa 24 kỳ, số tiền từng kỳ phải từ 0 trở lên' }, { status: 400 })
    }

    // ── Công ty thu phí THEO QUÝ: không ghi phí kế toán vào THÁNG GIỮA QUÝ (anh duyệt 01/11/2026) ──
    // Kỳ thu của công ty quý là tháng cuối quý (3, 6, 9, 12) — tiền ghi vào tháng giữa quý không được tính cho quý
    // nào (%-công nợ, chuyển nợ tồn chỉ nhìn tháng cuối quý), quý vẫn bị coi là chưa thu rồi chuyển thành NỢ TỒN OAN.
    // Ca thật: PHƯƠNG NAM DD ghi 28/07 vào kỳ T7 và 31/10 vào kỳ T10 → nợ tồn oan 6.480.000. Kỳ thu xét theo LÚC ĐÓ
    // (feePeriodAt — công ty mới đổi Tháng → Quý thì tháng cũ vẫn là kỳ tháng). Số 0 vẫn cho ghi (để xoá dòng ghi nhầm).
    if (type === 'ketoan') {
      const kyCanKiem = (Array.isArray(periods) && periods.length ? periods : [{ year, month, amount }])
        .filter(p => Number(p.amount) > 0 && Number(p.month) % 3 !== 0)
      if (kyCanKiem.length) {
        const [{ data: cq }, { data: doiKy }] = await Promise.all([
          supabase.from('clients').select('fee_period').eq('id', clientId).maybeSingle(),
          supabase.from('client_change_log').select('old_value, changed_at').eq('client_id', clientId).eq('field', 'fee_period'),
        ])
        const sai = kyCanKiem.find(p => feePeriodAt(cq?.fee_period, doiKy || [], Number(p.year), Number(p.month)) === 'quarterly')
        if (sai) {
          const cuoiQuy = Math.ceil(Number(sai.month) / 3) * 3
          return Response.json({
            error: 'Công ty thu phí theo QUÝ — kỳ thu là tháng cuối quý, không ghi phí vào T' + sai.month + '/' + sai.year + ' (tháng giữa quý). '
              + 'Tiền của quý này — kể cả khách TRẢ TRƯỚC (vd tháng 9 trả luôn phần tháng 10) — ghi vào T' + cuoiQuy + '/' + sai.year
              + ', app tính đúng cho quý đó. Tiền trả nợ các quý trước ghi ở mục "Nợ tồn cũ".',
          }, { status: 400 })
        }
      }
    }

    // ── Ghi NHIỀU kỳ cùng lúc (khách trả gộp) ────────────────────────────────────
    // Đây là cách DUY NHẤT đúng để ghi khoản trả gộp: mỗi kỳ 1 dòng, đúng phí kỳ đó. Nếu dồn hết
    // vào 1 tháng thì các tháng còn lại vẫn bị coi là chưa thu -> %-KPI sai và ensureRollovers
    // tự ghi chúng thành "nợ tồn" -> sinh nợ ảo cho tiền đã thu. Xem lib/feeCap.js.
    if (Array.isArray(periods) && periods.length) {
      // Khoá tận gốc: công ty CÒN nợ tồn thì không được ghi gộp (quy tắc chốt 2026-09-09). Luồng
      // gộp không trừ nợ tồn, gộp lúc đang có nợ tồn sẽ tính trùng một khoản tiền hai lần. Có nợ
      // tồn thì ghi đúng phí kỳ rồi trừ phần dư vào nợ tồn (save-old-debt).
      const { data: cliGop } = await supabase.from('clients')
        .select('other_debt').eq('id', clientId).maybeSingle()
      // Nợ tồn THẬT — không tính phần của kỳ đã chuyển nợ tồn từ ngày 01 nhưng còn trong hạn ghi vào kỳ
      // (anh chốt 05/11/2026), không thì 10 ngày đầu tháng không ai ghi gộp được.
      const debtGop = type === 'ketoan' ? await noTonThat(supabase, clientId, cliGop?.other_debt) : Number(cliGop?.other_debt) || 0
      if (debtGop > 0) {
        return Response.json({
          error: 'Công ty đang còn nợ tồn ' + debtGop.toLocaleString('vi-VN') + 'đ nên không ghi gộp nhiều kỳ được. '
            + 'Hãy ghi đúng phí của kỳ này, phần dư sẽ được trừ vào nợ tồn.',
        }, { status: 400 })
      }
      const rows = periods.map(p => ({
        client_id: clientId,
        year: Number(p.year), month: Number(p.month),
        type,
        amount: Number(p.amount) || 0,
        note: note || ('Trả gộp ' + periods.length + ' kỳ'),
        created_by: createdBy || null,
        created_at: new Date().toISOString(),
      }))
      // Số đã thu TRƯỚC khi ghi của từng kỳ — để trừ dòng chốt nợ tồn của kỳ còn trong hạn.
      const { data: cuGop } = type === 'ketoan'
        ? await supabase.from('service_fees').select('year, month, amount').eq('client_id', clientId).eq('type', 'ketoan')
        : { data: [] }
      const { error } = await supabase.from('service_fees')
        .upsert(rows, { onConflict: 'client_id,year,month,type' })
      if (error) return Response.json({ error: error.message }, { status: 500 })
      if (type === 'ketoan') {
        for (const r of rows) {
          const cu = (cuGop || []).find(x => x.year === r.year && x.month === r.month)
          await dieuChinhNoTonKy(supabase, clientId, r.year, r.month, 'ketoan', r.amount - (Number(cu?.amount) || 0))
        }
      }
      return Response.json({ ok: true, savedPeriods: rows.length })
    }

    if (!year || !month || amount === undefined) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 })
    }
    const numYear = Number(year), numMonth = Number(month), numAmount = Number(amount)

    // ── Hai lớp kiểm cho phí kế toán, dùng chung một lần đọc dữ liệu ───────────────────────
    if (type === 'ketoan' && !force) {
      const [{ data: cli }, { data: plans }, { data: chg }, { data: paidRows }] = await Promise.all([
        supabase.from('clients').select('name, monthly_fee, fee_period, other_debt').eq('id', clientId).maybeSingle(),
        supabase.from('service_fees').select('client_id, year, month, amount').eq('client_id', clientId).eq('type', 'fee_plan'),
        supabase.from('client_change_log').select('client_id, old_value, changed_at')
          .eq('client_id', clientId).eq('entity', 'monthly_fee').eq('action', 'update'),
        supabase.from('service_fees').select('year, month, amount').eq('client_id', clientId).eq('type', 'ketoan'),
      ])

      // Lớp 1 — tháng trước chưa thu mà vẫn còn hạn ghi nhận. Kiểm TRƯỚC lớp chặn thu vượt: nếu
      // người dùng chọn dời sang tháng trước, trần phải tính theo phí THÁNG ĐÓ chứ không phải
      // tháng đang mở. Xem lib/prevMonthDebt.js.
      if (!monthConfirmed) {
        const prev = prevMonthOf(numYear, numMonth)
        const prevPaid = (paidRows || [])
          .filter(r => r.year === prev.year && r.month === prev.month)
          .reduce((a, r) => a + (Number(r.amount) || 0), 0)
        const warn = checkPrevMonthUnpaid({
          year: numYear, month: numMonth, amount: numAmount,
          feePeriod: cli?.fee_period,
          prevFee: resolveFeeForMonthWithSource(plans || [], clientId, prev.year, prev.month, cli?.monthly_fee, chg || []).fee,
          prevPaid,
          clientName: cli?.name,
          // công ty được gia hạn thu: tháng trước còn ghi được lâu hơn (lib/ctyDacThu.js)
          giaHanThang: (await docCtyDacThu(supabase)).giaHan.get(clientId) || 0,
        })
        if (warn) return Response.json({ error: warn.message, prevUnpaid: warn }, { status: 409 })
      }

      // Lớp 2 — chặn thu vượt phí kỳ ("Dịch vụ khác" không có mức cố định nên không áp).
      const { fee, reliable } = resolveFeeForMonthWithSource(
        plans || [], clientId, numYear, numMonth, cli?.monthly_fee, chg || [])
      const verdict = evaluateCap({
        amount: numAmount, fee, reliable, year: numYear, month: numMonth,
        paidPeriods: new Set((paidRows || []).map(r => r.year * 12 + r.month)),
        label: 'phí dịch vụ kế toán',
        // Còn nợ tồn (THẬT — bỏ phần kỳ còn trong hạn) thì KHÔNG gợi ý trả gộp nữa — xem lib/feeCap.js.
        otherDebt: await noTonThat(supabase, clientId, cli?.other_debt),
      })
      // Vượt thật -> trả 409 để giao diện hỏi lại, KHÔNG tự ý lưu.
      if (verdict.kind !== CAP_OK && verdict.kind !== CAP_UNVERIFIABLE) {
        return Response.json({ error: verdict.message, cap: verdict }, { status: 409 })
      }
    }

    // Nếu là thu phí kế toán cho 1 tháng đã từng bị chuyển thành "nợ tồn" (rollover),
    // phần mới thu thêm (delta) được tự động trừ vào nợ tồn để tránh tính trùng.
    let prevAmount = 0
    if (type === 'ketoan') {
      const { data: prevRow } = await supabase.from('service_fees')
        .select('amount').eq('client_id', clientId).eq('year', numYear).eq('month', numMonth).eq('type', 'ketoan').maybeSingle()
      prevAmount = Number(prevRow?.amount) || 0
    }

    const { error } = await supabase.from('service_fees').upsert({
      client_id:  clientId,
      year:       numYear,
      month:      numMonth,
      type:       type,
      amount:     numAmount,
      note:       note || null,
      created_by: createdBy || null,
      created_at: new Date().toISOString(),
    }, { onConflict: 'client_id,year,month,type' })

    if (error) {
      console.error('save-debt error:', error)
      return Response.json({ error: error.message }, { status: 500 })
    }

    if (type === 'ketoan') {
      // Kỳ đã chuyển nợ tồn (từ ngày 01 tháng sau — còn ghi vào kỳ được tới hết ngày 10): phần thu thêm trừ
      // vào dòng chốt nợ tồn của kỳ + other_debt, sửa bớt thì cộng lại (lib/debtRollover.js dieuChinhNoTonKy).
      // CHỈ dòng chốt nguồn kế toán — không đụng nợ tồn HCNS cùng tháng.
      await dieuChinhNoTonKy(supabase, clientId, numYear, numMonth, 'ketoan', numAmount - prevAmount)
    }

    return Response.json({ ok: true })
  } catch (e) {
    console.error('save-debt exception:', e)
    return Response.json({ error: e.message }, { status: 500 })
  }
}

