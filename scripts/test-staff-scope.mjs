// Phạm vi "Quản lý nhân viên" (lib/staffScope.js) — bài kiểm cho mục II.9 báo cáo rà soát mã nguồn 15/12/2026:
// trưởng phòng KHÔNG được đụng tài khoản có vai trò quản trị, kể cả khi quản trị chỉ là vai trò KIÊM NHIỆM.
//   node --env-file=.env.local scripts/test-staff-scope.mjs
// CHỈ ĐỌC: bảng vai trò / phân quyền đọc thật; nhân viên + kiêm nhiệm là dữ liệu GIẢ (không ghi gì vào cơ sở dữ liệu).
import { createClient } from '@supabase/supabase-js'
import { kiemNhanVienTrongPhamVi } from '../lib/staffScope.js'
import { vaiTroNamQuyen } from '../lib/quyenCache.js'

const that = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const R = 'phong-gia-R', R2 = 'phong-gia-khac'
// Máy khách giả: bảng staff + staff_extra_roles trả dữ liệu của ca thử, bảng khác đọc thật.
const gia = (nv, kiem, loiKiem = null) => ({
  from(bang) {
    if (bang === 'staff') return { select: () => ({ eq: () => ({ single: async () => ({ data: nv }) }) }) }
    if (bang === 'staff_extra_roles') return { select: () => ({ eq: async () => ({ data: loiKiem ? null : kiem, error: loiKiem }) }) }
    return that.from(bang)
  },
})

const coQuyen = await vaiTroNamQuyen(that, 'manage_staff')
const vaiTroTP = [...coQuyen].find(r => r !== 'admin')
if (!vaiTroTP) { console.log('✗ không vai trò nào (ngoài admin) có manage_staff — không thử được'); process.exit(1) }
const tp = { staffId: 'tp', role: vaiTroTP, roomId: R, roles: [vaiTroTP], roomIds: [R], extraRoles: [] }

let loi = 0
const ca = async (nhan, sb, mong, chua) => {
  const r = await kiemNhanVienTrongPhamVi(sb, tp, 'nv')
  const st = r.ok ? 200 : r.status
  const ok = st === mong && (!chua || (r.error || '').includes(chua))
  console.log((ok ? '  ✓ ' : '  ✗ ') + nhan + ': ' + st + (r.error ? ' — ' + r.error : ''))
  if (!ok) loi++
}
console.log('Trưởng phòng (vai trò "' + vaiTroTP + '") thao tác với nhân viên:')
await ca('nhân viên thường phòng mình', gia({ role: 'staff', room_id: R }, []), 200)
await ca('nhân viên phòng mình, kiêm vai trò khác không phải quản trị', gia({ role: 'staff', room_id: R }, [{ role: 'leader' }]), 200)
await ca('vai trò chính là quản trị', gia({ role: 'admin', room_id: R }, []), 403, 'quản trị')
await ca('nhân viên phòng mình KIÊM NHIỆM quản trị', gia({ role: 'staff', room_id: R }, [{ role: 'admin' }]), 403, 'quản trị')
await ca('nhân viên phòng khác', gia({ role: 'staff', room_id: R2 }, []), 403, 'phòng mình')
await ca('bảng kiêm nhiệm chưa có (bản clone)', gia({ role: 'staff', room_id: R }, null, { code: 'PGRST205' }), 200)
await ca('đọc bảng kiêm nhiệm lỗi khác → từ chối', gia({ role: 'staff', room_id: R }, null, { code: '57014' }), 500)
const qt = await kiemNhanVienTrongPhamVi(gia({ role: 'admin', room_id: R }, [{ role: 'admin' }]), { staffId: 'qt', role: 'admin', roles: ['admin'], roomIds: [], extraRoles: [] }, 'nv')
console.log((qt.ok ? '  ✓ ' : '  ✗ ') + 'quản trị vẫn thao tác được với mọi tài khoản'); if (!qt.ok) loi++
console.log(loi ? `\n✗ ${loi} lỗi` : '\n✓ Đạt')
process.exitCode = loi ? 1 : 0
