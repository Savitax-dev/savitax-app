// Báo cáo KPI → tab "Doanh số nhân sự" (anh duyệt 06/12/2026, spec docs/spec/bao-cao-doanh-so-nhan-su.md).
//   GET ?tu=YYYY-MM&den=YYYY-MM  (tối đa 12 tháng)
// Phạm vi: quản trị + người có view_payroll → mọi phòng nghiệp vụ (bỏ remote, HCNS, KD, Pháp lý);
//          trưởng phòng → phòng mình làm trưởng (kể cả kiêm nhiệm, roomsWithRole); còn lại 403.
// KHÔNG trả lương cơ bản, cấp bậc, tiền thưởng — chỉ doanh số + mức tối thiểu (anh chốt Q1: TP được thấy tối thiểu).
import { requireLogin } from '@/lib/serverAuth'
import { roomsWithRole } from '@/lib/roleUnion'
import { getAdmin, loi, quyenCua } from '@/lib/luong/api'
import { laPhongNgoaiNghiepVu } from '@/lib/loaiPhong'
import { dsThang, docThang, docBaoCaoDoanhSo } from '@/lib/doanhSoNhanSu'

export const maxDuration = 60

export async function GET(req) {
  const auth = await requireLogin()
  if (!auth.ok) return loi(auth.error, auth.status)
  const caller = auth.caller
  const url = new URL(req.url)
  const thangs = dsThang(docThang(url.searchParams.get('tu')), docThang(url.searchParams.get('den')), 12)
  if (!thangs) return loi('Khoảng tháng không hợp lệ (từ tháng ≤ đến tháng, tối đa 12 tháng)')

  const supabase = getAdmin()
  try {
    const quyen = await quyenCua(supabase, caller)
    const { data: rooms, error } = await supabase.from('rooms').select('id, name, type').order('name')
    if (error) throw new Error(error.message)
    const phongNghiepVu = (rooms || []).filter(r => !laPhongNgoaiNghiepVu(r.type) && r.type !== 'remote')
    const xemHet = quyen.admin || quyen.view
    const phongTp = new Set(roomsWithRole(caller, ['leader']))
    const phong = xemHet ? phongNghiepVu : phongNghiepVu.filter(r => phongTp.has(r.id))
    if (!phong.length) return loi('Chỉ trưởng phòng / người có quyền xem lương mới xem được báo cáo này', 403)
    return Response.json({ ...(await docBaoCaoDoanhSo(supabase, { thangs, phong })), xemHet })
  } catch (e) {
    return loi(String(e.message || e), 500)
  }
}
