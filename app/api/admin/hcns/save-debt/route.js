import { createClient } from '@supabase/supabase-js'
import { roomsWithRole } from '@/lib/roleUnion'
import { requireLogin } from '@/lib/serverAuth'
import { chanGhiTay } from '@/lib/khoaGhiTay'
import { resolveFeeForMonthWithSource } from '@/lib/feeDue'
import { hcnsStartMonth } from '@/lib/hcnsFee'
import { evaluateCap, CAP_OK, CAP_UNVERIFIABLE } from '@/lib/feeCap'
import { checkPrevMonthUnpaid, prevMonthOf } from '@/lib/prevMonthDebt'
import { vaiTroCoQuyen } from '@/lib/quyenCache'
import { dieuChinhNoTonKy, noTonThat } from '@/lib/debtRollover'

function getAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
}

// POST /api/admin/hcns/save-debt
// Body: { clientId (id bảng clients) HOẶC hcnsClientId, year, month, amount, note, createdBy,
//         periods?: [{year,month,amount}], force?: boolean }
//
// - Không truyền `periods`: ghi 1 kỳ. Nếu vượt phí kỳ -> trả 409 kèm hướng xử lý (rải đều hoặc
//   tách phần dư sang nợ tồn) để giao diện hỏi lại người dùng, KHÔNG tự ý lưu.
// - Truyền `periods`: ghi nhiều kỳ cùng lúc (khách trả gộp) — mỗi kỳ 1 dòng, đúng phí kỳ đó.
//   Đây là cách DUY NHẤT được phép để ghi khoản trả gộp, xem lib/feeCap.js.
export async function POST(request) {
  const auth = await requireLogin()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })
  { const khoa = chanGhiTay(auth.caller); if (khoa) return khoa }   // tạm khóa ghi tay (lib/khoaGhiTay.js)

  try {
    const body = await request.json()
    const { clientId, hcnsClientId, year, month, amount, note, createdBy, periods, force, monthConfirmed } = body
    const supabase = getAdmin()

    // Resolve về đúng bản ghi HCNS, dù giao diện gọi bằng id công ty kế toán hay id HCNS.
    let hcnsId = hcnsClientId || null
    if (!hcnsId && clientId) {
      const { data } = await supabase.from('hcns_clients').select('id')
        .eq('linked_client_id', clientId).eq('is_active', true).maybeSingle()
      hcnsId = data?.id || null
    }
    if (!hcnsId) return Response.json({ error: 'Công ty này chưa bật dịch vụ HCNS' }, { status: 400 })

    const { data: hc } = await supabase.from('hcns_clients').select('*').eq('id', hcnsId).single()
    if (!hc) return Response.json({ error: 'Không tìm thấy công ty HCNS' }, { status: 404 })

    // Phân quyền theo phạm vi: người phụ trách HCNS, HOẶC kế toán đang phụ trách công ty gốc,
    // HOẶC có quyền quản lý HCNS. Nếu chỉ dựa vào manage_hcns thì kế toán sẽ bị chặn ngay ở
    // nghiệp vụ họ làm hàng ngày — xem plan mục 3.
    const allowed = await canWriteHcnsDebt(supabase, auth.caller, hc)
    if (!allowed) return Response.json({ error: 'Không đủ quyền cập nhật công nợ HCNS của công ty này' }, { status: 403 })

    const { data: feePlans } = await supabase.from('hcns_service_fees')
      .select('hcns_client_id, year, month, amount').eq('hcns_client_id', hcnsId).eq('type', 'fee_plan')
    // resolveFeeForMonthWithSource so khớp theo field `client_id` -> map lại cho khớp.
    const planRows = (feePlans || []).map(r => ({ ...r, client_id: r.hcns_client_id }))

    // Tháng trước khi bật DV HCNS -> phí 0 và ĐÁNG TIN (biết chắc chưa dùng dịch vụ), nên trần
    // chặn thu vượt vẫn có hiệu lực thay vì bỏ qua vì "không tra được phí".
    const startYM = hcnsStartMonth(planRows, hcnsId, hc.created_at)
    const feeAt = (y, m) => (y * 12 + m) < startYM
      ? { fee: 0, source: 'before_start', reliable: true }
      : resolveFeeForMonthWithSource(planRows, hcnsId, y, m, hc.hcns_fee, [])

    // Nợ tồn của HCNS dồn chung vào clients.other_debt khi có liên kết công ty kế toán (xem
    // lib/hcnsRollover.js); hồ sơ HCNS độc lập thì dùng cột riêng hcns_clients.other_debt.
    // Nợ tồn THẬT: bỏ phần của kỳ đã chuyển nợ tồn từ ngày 01 nhưng còn trong hạn ghi vào kỳ (05/11/2026).
    const readOtherDebt = async () => {
      if (hc.linked_client_id) {
        const { data: c } = await supabase.from('clients')
          .select('other_debt').eq('id', hc.linked_client_id).maybeSingle()
        return noTonThat(supabase, hc.linked_client_id, c?.other_debt)
      }
      return Number(hc.other_debt) || 0
    }

    // ── Ghi nhiều kỳ (khách trả gộp) ────────────────────────────────────────────
    if (Array.isArray(periods) && periods.length) {
      // Cùng quy tắc với phí kế toán: còn nợ tồn thì không được ghi gộp (chốt 2026-09-09).
      const debtGop = await readOtherDebt()
      if (debtGop > 0) {
        return Response.json({
          error: 'Công ty đang còn nợ tồn ' + debtGop.toLocaleString('vi-VN') + 'đ nên không ghi gộp nhiều kỳ được. '
            + 'Hãy ghi đúng phí của kỳ này, phần dư sẽ được trừ vào nợ tồn.',
        }, { status: 400 })
      }
      const rows = periods.map(p => ({
        hcns_client_id: hcnsId,
        year: Number(p.year), month: Number(p.month),
        type: 'hcns',
        amount: p.amount !== undefined ? Number(p.amount) : feeAt(Number(p.year), Number(p.month)).fee,
        note: note || ('Trả gộp ' + periods.length + ' kỳ'),
        created_by: createdBy || null,
        created_at: new Date().toISOString(),
      }))
      const { data: cuGop } = await supabase.from('hcns_service_fees')
        .select('year, month, amount').eq('hcns_client_id', hcnsId).eq('type', 'hcns')
      const { error } = await supabase.from('hcns_service_fees')
        .upsert(rows, { onConflict: 'hcns_client_id,year,month,type' })
      if (error) return Response.json({ error: error.message }, { status: 500 })
      if (hc.linked_client_id) {
        for (const r of rows) {
          const cu = (cuGop || []).find(x => x.year === r.year && x.month === r.month)
          await dieuChinhNoTonKy(supabase, hc.linked_client_id, r.year, r.month, 'hcns', r.amount - (Number(cu?.amount) || 0))
        }
      }
      return Response.json({ ok: true, savedPeriods: rows.length })
    }

    // ── Ghi 1 kỳ ────────────────────────────────────────────────────────────────
    if (!year || !month || amount === undefined) {
      return Response.json({ error: 'Thiếu thông tin bắt buộc' }, { status: 400 })
    }
    const numYear = Number(year), numMonth = Number(month), numAmount = Number(amount)
    const { fee, reliable } = feeAt(numYear, numMonth)

    const { data: paidRows } = await supabase.from('hcns_service_fees')
      .select('year, month, amount').eq('hcns_client_id', hcnsId).eq('type', 'hcns')
    const paidPeriods = new Set((paidRows || []).map(r => r.year * 12 + r.month))

    // Tháng trước chưa thu mà vẫn còn hạn ghi nhận — cùng luật với phí kế toán. Nhân viên kế toán
    // giờ thu cả hai khoản nên càng dễ ghi nhầm tháng. Xem lib/prevMonthDebt.js.
    if (!monthConfirmed && !force) {
      const prev = prevMonthOf(numYear, numMonth)
      const prevPaid = (paidRows || [])
        .filter(r => r.year === prev.year && r.month === prev.month)
        .reduce((a, r) => a + (Number(r.amount) || 0), 0)
      const warn = checkPrevMonthUnpaid({
        year: numYear, month: numMonth, amount: numAmount,
        feePeriod: hc.fee_period,
        prevFee: feeAt(prev.year, prev.month).fee,
        prevPaid,
        clientName: hc.name,
        label: 'phí HCNS',
      })
      if (warn) return Response.json({ error: warn.message, prevUnpaid: warn }, { status: 409 })
    }

    const verdict = evaluateCap({
      amount: numAmount, fee, reliable, year: numYear, month: numMonth,
      paidPeriods, label: 'phí HCNS',
      // Còn nợ tồn thì KHÔNG gợi ý trả gộp nữa — xem lib/feeCap.js.
      otherDebt: await readOtherDebt(),
    })

    // Vượt phí và người dùng chưa xác nhận -> trả 409 để giao diện hỏi lại.
    if (verdict.kind !== CAP_OK && verdict.kind !== CAP_UNVERIFIABLE && !force) {
      return Response.json({ error: verdict.message, cap: verdict }, { status: 409 })
    }

    const truocKy = (paidRows || []).filter(r => r.year === numYear && r.month === numMonth)
      .reduce((a, r) => a + (Number(r.amount) || 0), 0)
    const { error } = await supabase.from('hcns_service_fees').upsert({
      hcns_client_id: hcnsId,
      year: numYear, month: numMonth, type: 'hcns',
      amount: numAmount,
      note: note || null,
      created_by: createdBy || null,
      created_at: new Date().toISOString(),
    }, { onConflict: 'hcns_client_id,year,month,type' })
    if (error) return Response.json({ error: error.message }, { status: 500 })
    // Kỳ đã chuyển nợ tồn mà còn trong hạn ghi vào kỳ: trừ / cộng lại dòng chốt nợ tồn HCNS (lib/debtRollover.js).
    if (hc.linked_client_id) await dieuChinhNoTonKy(supabase, hc.linked_client_id, numYear, numMonth, 'hcns', numAmount - truocKy)

    return Response.json({
      ok: true,
      warning: verdict.kind === CAP_UNVERIFIABLE ? verdict.message : undefined,
    })
  } catch (e) {
    console.error('hcns/save-debt exception:', e)
    return Response.json({ error: e.message }, { status: 500 })
  }
}

// Xét TẤT CẢ vai trò và TẤT CẢ phòng (chính + kiêm nhiệm) — trưởng phòng HCNS kiêm nhiệm mà chỉ
// xét vai trò chính thì bị chặn ngay ở nghiệp vụ của chính họ.
async function canWriteHcnsDebt(supabase, caller, hcnsClient) {
  if (!caller?.staffId) return false
  const roles = caller.roles?.length ? caller.roles : [caller.role].filter(Boolean)
  const rooms = caller.roomIds?.length ? caller.roomIds : [caller.roomId].filter(Boolean)
  if (roles.includes('admin')) return true
  if (hcnsClient.assigned_to && hcnsClient.assigned_to === caller.staffId) return true

  // Kế toán đang phụ trách chính công ty gốc.
  if (hcnsClient.linked_client_id) {
    const { data: c } = await supabase.from('clients')
      .select('assigned_to, room_id').eq('id', hcnsClient.linked_client_id).maybeSingle()
    if (c?.assigned_to === caller.staffId) return true
    if (c?.room_id && roomsWithRole(caller, ['leader']).includes(c.room_id)) return true
  }

  return vaiTroCoQuyen(supabase, roles, 'manage_hcns')   // bộ nhớ tạm 5 phút — lib/quyenCache.js
}
