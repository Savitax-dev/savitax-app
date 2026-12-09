import { createClient } from '@supabase/supabase-js'
import { requireLogin } from '@/lib/serverAuth'
import { chanXemCtyHoacHcns } from '@/lib/phamViCongTy'
import { resolveFeeForMonthWithSource } from '@/lib/feeDue'
import { resolveHcnsFeeForMonth } from '@/lib/hcnsFee'

function getAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
}

// GET /api/admin/hcns/debt-history?clientId=<id bảng clients>  (hoặc ?hcnsClientId=<id>)
// Trả lịch sử thu phí HCNS kèm mức phí ĐÚNG của từng kỳ, để giao diện đánh dấu kỳ nào thu thiếu.
export async function GET(request) {
  const auth = await requireLogin()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })

  const { searchParams } = new URL(request.url)
  const clientId = searchParams.get('clientId')
  const hcnsClientIdParam = searchParams.get('hcnsClientId')
  if (!clientId && !hcnsClientIdParam) {
    return Response.json({ error: 'Thiếu clientId' }, { status: 400 })
  }

  const supabase = getAdmin()
  // Chỉ người xem được công ty (lib/phamViCongTy.js) — trước 09/12/2026 chỉ đòi đăng nhập (báo cáo kiểm thử bảo mật).
  { const chan = await chanXemCtyHoacHcns(supabase, auth.caller, clientId, hcnsClientIdParam); if (chan) return chan }

  let hcnsId = hcnsClientIdParam
  if (!hcnsId) {
    const { data } = await supabase.from('hcns_clients').select('id')
      .eq('linked_client_id', clientId).eq('is_active', true).maybeSingle()
    hcnsId = data?.id || null
  }
  // Công ty chưa bật DV HCNS (hoặc bản clone chưa cài module) — trả rỗng, không phải lỗi.
  if (!hcnsId) return Response.json({ data: [], hcnsClient: null })

  const [{ data: hc }, { data: rows }] = await Promise.all([
    supabase.from('hcns_clients').select('*').eq('id', hcnsId).single(),
    supabase.from('hcns_service_fees')
      .select('year, month, amount, note, created_at, created_by, type')
      .eq('hcns_client_id', hcnsId).order('year', { ascending: false }).order('month', { ascending: false }),
  ])

  const all = rows || []
  const planRows = all.filter(r => r.type === 'fee_plan').map(r => ({ ...r, client_id: hcnsId }))
  const paid = all.filter(r => r.type === 'hcns')

  const data = paid.map(r => {
    const { fee, reliable } = resolveFeeForMonthWithSource(planRows, hcnsId, r.year, r.month, hc?.hcns_fee, [])
    return {
      year: r.year, month: r.month,
      amount: Number(r.amount) || 0,
      note: r.note, created_at: r.created_at, created_by: r.created_by,
      type: 'hcns',
      feeAtThatTime: fee,
      feeReliable: reliable,
    }
  })

  // Phí HCNS ĐÚNG của từng tháng trong 24 tháng gần nhất — để panel công nợ hiện đúng khi nhân
  // viên đổi tháng trên thẻ công ty (cùng lý do với /api/admin/debt-history).
  const feeByPeriod = {}
  const now = new Date()
  let fy = now.getFullYear(), fm = now.getMonth() + 1
  for (let i = 0; i < 24; i++) {
    feeByPeriod[fy + '-' + fm] = resolveHcnsFeeForMonth(planRows, hcnsId, fy, fm, hc?.hcns_fee, hc?.created_at)
    fm--; if (fm === 0) { fm = 12; fy-- }
  }

  const plans = planRows
    .map(r => ({ year: r.year, month: r.month, amount: Number(r.amount) || 0, note: r.note }))
    .sort((a, b) => (b.year * 12 + b.month) - (a.year * 12 + a.month))

  return Response.json({ data, plans, hcnsClient: hc || null, feeByPeriod })
}
