// GET /api/admin/iso/pdf?ma=QT-06 (| SO-TAY) — bản PDF ban hành (đã ký duyệt) của một quy trình ISO, để XEM trong app.
// Anh chốt 06/12/2026: mọi nhân viên xem, KHÔNG cho tải về → không có URL ký sẵn tới Storage, không có nút tải; file đi qua
// máy chủ, đóng dấu chìm tên người xem + giờ xem lên từng trang (lib/iso/dauChim.js), `no-store`.
// File nằm ở bucket RIÊNG `iso` (tải lên bằng scripts/iso-ky-tai-len.mjs — ảnh chữ ký Giám đốc không nằm trong git).
import { createClient } from '@supabase/supabase-js'
import { requireLogin } from '@/lib/serverAuth'
import { dongDauChim } from '@/lib/iso/dauChim'

export const runtime = 'nodejs'

const gioVN = () => new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export async function GET(request) {
  const auth = await requireLogin()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })
  const ma = new URL(request.url).searchParams.get('ma') || ''
  if (!/^(QT-(0[1-9]|1[01])|SO-TAY)$/.test(ma)) return Response.json({ error: 'Mã quy trình không hợp lệ' }, { status: 400 })

  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  const [{ data: tep, error }, { data: nv }] = await Promise.all([
    sb.storage.from('iso').download(ma + '.pdf'),
    sb.from('staff').select('full_name, email').eq('id', auth.caller.staffId).maybeSingle(),
  ])
  if (error || !tep) return Response.json({ error: 'Chưa có bản PDF ban hành của ' + ma }, { status: 404 })

  const ten = nv?.full_name || nv?.email || 'Nhân viên Savitax'
  const bytes = await dongDauChim(new Uint8Array(await tep.arrayBuffer()), [
    `${ten} · xem lúc ${gioVN()}`,
    'Tài liệu nội bộ Savitax — không sao chép, không gửi ra ngoài',
  ])
  return new Response(bytes, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
