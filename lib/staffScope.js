// Phạm vi trang "Quản lý nhân viên" — ai được xem / sửa / khoá / đặt lại mật khẩu nhân viên PHÒNG NÀO.
//
// Anh chốt 27/10/2026: trưởng phòng quản lý nhân viên phòng mình. Người KIÊM NHIỆM (vd Lương Tấn Đức:
// nhân viên Grand, kiêm trưởng phòng Danxia) dùng MỘT tài khoản quản lý phòng kiêm nhiệm, còn ở phòng
// cũ chỉ là nhân viên nên KHÔNG thấy nhân viên phòng cũ.
//
// Luật: phòng trong phạm vi = phòng mà người đó giữ một vai trò có quyền `manage_staff` (vai trò chính
// ở phòng chính, vai trò kiêm nhiệm ở đúng phòng kiêm nhiệm — lib/roleUnion.js). Không hard-code
// 'leader': quyền gán ở trang Vai trò & phân quyền quyết định.
// Nhân viên "thuộc phòng" theo staff.room_id (phòng chính của nhân viên đó).
import { roomsWithRole } from './roleUnion.js'
import { coVaiTroHeThong, vaiTroNamQuyen } from './quyenCache.js'

// Trả null = toàn quyền (quản trị), hoặc mảng room_id được quản lý (có thể rỗng).
export async function phongQuanLyNhanVien(supabase, caller) {
  if (!caller) return []
  const roles = caller.roles?.length ? caller.roles : [caller.role].filter(Boolean)
  if (roles.includes('admin')) return null
  if (await coVaiTroHeThong(supabase, roles)) return null
  return roomsWithRole(caller, await vaiTroNamQuyen(supabase, 'manage_staff'))   // nhớ tạm 5 phút
}

// Kiểm một nhân viên có trong phạm vi không. Trả { ok } | { ok:false, status, error }.
// Tài khoản quản trị luôn ngoài phạm vi của người không phải quản trị.
export async function kiemNhanVienTrongPhamVi(supabase, caller, staffId) {
  const phong = await phongQuanLyNhanVien(supabase, caller)
  if (phong === null) return { ok: true, phong }
  const { data: t } = await supabase.from('staff').select('role, room_id').eq('id', staffId).single()
  if (!t) return { ok: false, status: 404, error: 'Không tìm thấy nhân viên' }
  // Xét CẢ vai trò kiêm nhiệm (báo cáo rà soát mã nguồn 15/12/2026, mục II.9): người kiêm admin / vai trò hệ thống ở
  // staff_extra_roles cũng có toàn quyền (lib/serverAuth.js), nên trưởng phòng đổi được mật khẩu / email của họ là
  // chiếm được quyền quản trị. Không đọc được bảng kiêm nhiệm thì TỪ CHỐI (không đoán là "không kiêm gì").
  const { data: kiem, error: loiKiem } = await supabase.from('staff_extra_roles').select('role').eq('staff_id', staffId)
  // Bảng chưa có (bản clone chưa cài kiêm nhiệm) = không ai kiêm gì, đúng như lib/serverAuth.js đang đọc.
  if (loiKiem && !['42P01', 'PGRST205'].includes(loiKiem.code)) return { ok: false, status: 500, error: 'Không kiểm được vai trò kiêm nhiệm của nhân viên này' }
  const vaiTro = [t.role, ...(kiem || []).map(k => k.role)].filter(Boolean)
  if (await coVaiTroHeThong(supabase, vaiTro)) return { ok: false, status: 403, error: 'Không đủ quyền với tài khoản quản trị' }
  if (!t.room_id || !phong.includes(t.room_id)) {
    return { ok: false, status: 403, error: 'Chỉ thao tác được với nhân viên phòng mình quản lý' }
  }
  return { ok: true, phong }
}
