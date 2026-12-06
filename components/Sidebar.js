'use client'
import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { createClient } from '@/lib/supabase'
import { loadPermissionData, can, clearPermissionCache } from '@/lib/permissions'
import { xoaBoNhoNhacHan } from './NhacHanNop'
import { xoaDauNhacNho } from './NotificationBell'
import { layMe } from '@/lib/khoiDong'
import { LOC_PHONG_NGOAI } from '@/lib/loaiPhong'

/* ─── Brand colors ───────────────────────────────────────────────
   Đỏ chủ đạo : #8B1A1A   Gold chủ đạo : #C9A84C
──────────────────────────────────────────────────────────────── */

/* ─── Icons ─────────────────────────────────────────────────── */
const IconChevron = ({ open }) => (
  <svg className={'w-4 h-4 transition-transform duration-200 ' + (open ? 'rotate-180' : '')}
    fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
  </svg>
)

/* ─── Role helpers ───────────────────────────────────────────── */
const ROLE_LABEL = {
  admin:     'Quản trị viên',
  leader:    'Trưởng phòng',
  manager:   'Trưởng phòng',
  staff:     'Chuyên viên',
  intern:    'Thực tập',
  trainee:   'Học việc',
  probation: 'Thử việc',
  collab:    'Cộng tác viên',
}

/* ─── NavItem ────────────────────────────────────────────────── */
function NavItem({ href, icon, label, pathname, onClose, khop }) {
  // khop(pathname): mục sáng cho cả một nhóm đường dẫn (VD "Hồ sơ pháp lý" sáng ở mọi trang nhóm thủ tục + trang hồ sơ)
  const active = khop ? khop(pathname || '') : pathname === href
  return (
    <Link href={href} onClick={onClose}
      className={'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ' +
        (active
          ? 'bg-[#8B1A1A] text-white shadow-sm'
          : 'text-gray-600 hover:bg-red-50 hover:text-[#8B1A1A]')}>
      <span className="text-lg">{icon}</span>
      {label}
    </Link>
  )
}

/* ─── Tiêu đề phân khu ───────────────────────────────────────
   Tách từ khối "Quản trị" vốn đã có sẵn để dùng lại cho cả 3 khu (Kế toán / HCNS / Quản trị),
   giữ nguyên kiểu gạch gradient vàng — không thêm style mới. */
function SectionLabel({ children }) {
  return (
    <div className="flex items-center gap-2 px-3 pb-2 pt-3">
      <div className="h-px flex-1" style={{ background: 'linear-gradient(to right, #C9A84C60, transparent)' }} />
      <p className="text-xs font-semibold uppercase tracking-wider whitespace-nowrap" style={{ color: '#C9A84C' }}>{children}</p>
      <div className="h-px flex-1" style={{ background: 'linear-gradient(to left, #C9A84C60, transparent)' }} />
    </div>
  )
}

/* ─── Main Sidebar ───────────────────────────────────────────── */
// Cache cấp module: user + rooms chỉ tải 1 lần cho cả phiên, dùng lại khi chuyển
// trang (AppShell mount lại mỗi trang nên không có cache sẽ fetch lặp mỗi lần điều
// hướng → chậm). Xóa khi đăng xuất.
let _sidebarCache = null // { user, rooms }
export function clearSidebarCache() { _sidebarCache = null }

// Vị trí cuộn của menu lúc người dùng bấm một mục. Mỗi trang tự dựng lại Sidebar (AppShell nằm trong
// từng trang) nên menu nhảy về đầu sau khi chuyển trang — bấm mục ở khu Quản trị xong phải lướt xuống
// lại. Nhớ ở biến module: sống qua các lần chuyển trang, tải lại cả trang thì về đầu như thường.
let _navScroll = 0

export default function Sidebar({ onClose }) {
  const navRef = useRef(null)
  const router   = useRouter()
  const pathname = usePathname()
  const [user,       setUser]       = useState(_sidebarCache ? _sidebarCache.user : null)
  const [rooms,      setRooms]      = useState(_sidebarCache ? _sidebarCache.rooms : [])
  const [roles,      setRoles]      = useState(_sidebarCache ? _sidebarCache.roles : [])
  // Nhân viên CHỈ thuộc phòng không làm kế toán (HCNS, Kinh doanh) thì ẩn hẳn phân khu Kế toán.
  const [noAccounting, setNoAccounting] = useState(_sidebarCache ? !!_sidebarCache.noAccounting : false)
  const [roomsOpen,  setRoomsOpen]  = useState(false)
  const [logoError,  setLogoError]  = useState(false)
  const [permData,   setPermData]   = useState(null)

  // Trả menu về đúng chỗ đang đứng. Chạy lại mỗi khi danh sách mục dài ra (quyền / phòng tải xong):
  // lúc mới dựng, khu Quản trị chưa hiện nên menu còn ngắn, đặt một lần là bị cắt cụt.
  useLayoutEffect(() => {
    if (navRef.current && _navScroll > 0) navRef.current.scrollTop = _navScroll
  }, [permData, user, roles, rooms, noAccounting])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      // ⚡ BA VIỆC DƯỚI ĐÂY KHÔNG PHỤ THUỘC NHAU → CHẠY SONG SONG.
      //
      // Trước 01/10/2026 chúng xếp hàng một: tải bảng quyền (~215ms) → lấy phiên đăng nhập
      // (~100ms) → hỏi staff/rooms/me (~300ms). Từng cái đều nhanh, cộng lại mới chậm: đo trên
      // production thấy khung trang hiện ở 108ms mà menu đầy đủ phải tới 1,66 GIÂY — suốt 1,5
      // giây đó menu trông như bị thiếu mục, nhân viên tưởng mất quyền.
      //
      // Đừng gộp lại thành `await` nối tiếp nữa khi sửa chỗ này.
      const supabase = createClient()

      // Vai trò KHÔNG được lấy từ cache: quản trị gán/bỏ kiêm nhiệm trong lúc nhân viên đang mở
      // app thì menu phải đổi theo ở lần chuyển trang kế tiếp, không bắt họ tải lại cả trang.
      // Đây là một request rất nhẹ, đổi lại quyền luôn đúng.
      // Gọi /api/admin/me, thử lại 1 lần nếu hỏng. Phiên đăng nhập đôi khi lỡ nhịp làm request
      // đầu trả 401 — trước đây menu tụt ngay về "nhân viên thường" và giấu hết Phòng nghiệp vụ /
      // HCNS / Quản trị, nhìn như bị mất quyền (gặp 2026-09-23).
      const fetchMe = async () => {
        for (let i = 0; i < 2; i++) {
          try {
            const me = await layMe()
            if (me?.roles?.length) return me
          } catch (_) { /* thử lại */ }
          if (i === 0) await new Promise(r => setTimeout(r, 1200))
        }
        return null
      }

      // Nhận SẴN lời hứa /api/admin/me đã khởi chạy từ đầu, không tự gọi lại — gọi lại là mất
      // thêm một vòng chờ nữa.
      const freshRoles = async (fallbackRole, hua) => {
        const me = await hua
        if (me) {
          if (!cancelled) setNoAccounting(!!me.noAccounting)
          if (_sidebarCache) _sidebarCache.noAccounting = !!me.noAccounting
          return me.roles
        }
        // Không đọc được quyền -> GIỮ NGUYÊN vai trò đang có, không hạ quyền.
        return _sidebarCache?.roles?.length ? _sidebarCache.roles : [fallbackRole].filter(Boolean)
      }

      // Khởi chạy cả ba NGAY, rồi mới chờ từng cái khi thật sự cần.
      const huaQuyen  = loadPermissionData()
      const huaPhien  = supabase.auth.getSession()
      // /api/admin/me đọc cookie phía máy chủ nên không phải chờ getSession() xong. Hiếm khi
      // cookie lỡ nhịp thì lượt đầu trả 401, nhưng `fetchMe` đã tự thử lại sau 1,2 giây — lúc đó
      // phiên chắc chắn đã sẵn sàng, nên trường hợp xấu nhất cũng chỉ bằng cách cũ.
      const huaMe     = fetchMe()

      // Bắt lỗi tại chỗ: nếu bảng quyền hỏng thì menu chỉ còn mục ai cũng thấy, chứ không ném
      // lỗi lạc ra ngoài làm chết cả hàm nạp (user/rooms vẫn phải hiện).
      huaQuyen.then(pd => { if (!cancelled) setPermData(pd) }).catch(() => {})

      // user + rooms thì dùng lại cache cho nhẹ (ít khi đổi, và đổi thì cũng không ảnh hưởng quyền)
      if (_sidebarCache) {
        const r = await freshRoles(_sidebarCache.user?.role, huaMe)
        if (!cancelled) {
          setUser(_sidebarCache.user); setRooms(_sidebarCache.rooms); setRoles(r)
          _sidebarCache.roles = r
        }
        return
      }

      const { data: sessionData } = await huaPhien
      const session = sessionData.session
      if (!session) return
      // Lấy kèm vai trò KIÊM NHIỆM — nhân viên có thể vừa là kế toán phòng nghiệp vụ vừa là
      // trưởng phòng HCNS; nếu chỉ đọc staff.role thì menu HCNS sẽ không hiện cho họ.
      const [resMe, resRooms, resMyRoles] = await Promise.all([
        supabase.from('staff').select('*, rooms(name)').eq('id', session.user.id).single(),
        // Danh sách con của "Phòng nghiệp vụ" — phòng HCNS KHÔNG nằm ở đây vì nó có phân khu
        // riêng bên dưới và không dùng giao diện /room/[roomId].
        supabase.from('rooms').select('*').not('type', 'in', LOC_PHONG_NGOAI).order('type').order('name'),
        huaMe,
      ])
      let staffData = resMe.data

      // Fallback: nếu không tìm thấy hoặc thiếu room_id, thử query theo email
      if ((!staffData || !staffData.room_id) && session.user.email) {
        const { data: byEmail } = await supabase
          .from('staff').select('*, rooms(name)').eq('email', session.user.email).single()
        if (byEmail && byEmail.room_id) staffData = byEmail
      }

      if (!staffData || !staffData.role) {
        const email = session.user.email || ''
        const metaRole = session.user.user_metadata && session.user.user_metadata.role
        const fallbackRole = metaRole || (email === 'admin@savitax.vn' ? 'admin' : 'staff')
        staffData = staffData
          ? { ...staffData, role: fallbackRole }
          : { id: session.user.id, full_name: email.split('@')[0], role: fallbackRole, rooms: null }
      }
      const roomsData = resRooms.data || []
      const myRoles = resMyRoles?.roles?.length ? resMyRoles.roles : [staffData.role].filter(Boolean)
      const myNoAccounting = !!resMyRoles?.noAccounting
      // Đọc quyền hỏng -> không ghi vào bộ nhớ tạm, để lần chuyển trang sau gọi lại.
      if (!resMyRoles) {
        if (!cancelled) { setUser(staffData); setRooms(roomsData); setRoles(myRoles) }
        return
      }
      if (!cancelled) setNoAccounting(myNoAccounting)
      // (resMyRoles lấy ở Promise.all bên trên — lần tải đầu tiên đã là dữ liệu mới)
      _sidebarCache = { user: staffData, rooms: roomsData, roles: myRoles, noAccounting: myNoAccounting }
      if (!cancelled) { setUser(staffData); setRooms(roomsData); setRoles(myRoles) }
    }
    load()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (pathname && pathname.startsWith('/room/')) setRoomsOpen(true)
  }, [pathname])

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    clearSidebarCache()
    clearPermissionCache()
    // Dải nhắc hạn nộp giữ số liệu 5 phút trong bộ nhớ — không xoá thì người đăng nhập SAU trên cùng
    // máy thấy số công ty chưa nộp của người trước, ngoài phạm vi của mình.
    xoaBoNhoNhacHan()
    xoaDauNhacNho()
    router.push('/login')
  }

  // Mọi kiểm tra quyền dùng TẤT CẢ vai trò (chính + kiêm nhiệm); `user.role` chỉ còn dùng để
  // hiển thị chức danh ở thanh chào.
  const role      = roles.length ? roles : (user ? user.role : null)
  const isManager = can(role, 'manage_staff', permData) || can(role, 'manage_clients', permData) || can(role, 'view_all_rooms', permData)
  const canViewRooms   = can(role, 'view_all_rooms', permData)
  const canViewKpi      = can(role, 'view_kpi_report', permData)
  // Phân hệ Tờ khai: chưa chạy sql/15 thì quyền không tồn tại → mục tự ẩn, y như HCNS/Kinh doanh.
  const canViewToKhai   = can(role, 'view_tax_filings', permData)
  const canManageStaff   = can(role, 'manage_staff', permData)
  const canManageClients  = can(role, 'manage_clients', permData)
  const canManageRooms    = can(role, 'manage_rooms', permData)
  const canManageChecklist = can(role, 'manage_checklist_template', permData)
  const canViewAllDebt     = can(role, 'view_all_debt', permData)
  const canManageDatabase  = can(role, 'manage_database', permData)
  const canManageRoles     = can(role, 'manage_roles', permData)
  // Đối soát ngân hàng — quyền riêng `bank_reconcile` (sql/21_bank_transactions.sql), nằm ở phân
  // khu Kế toán để tích thêm cho kế toán / trưởng phòng kế toán.
  const canBankReconcile   = can(role, 'bank_reconcile', permData)
  // Chấm công & Lương (sql/31) — `cham_cong` gán sẵn cho mọi vai trò; chưa chạy SQL thì quyền không tồn tại, mục tự ẩn.
  const canChamCong        = can(role, 'cham_cong', permData) || can(role, 'view_payroll', permData) || can(role, 'cham_cong_toan_cty', permData)
  const showAdminSection = canManageRooms || canManageStaff || canManageClients || canManageChecklist || canViewAllDebt || canManageDatabase || canManageRoles
  // Khu HCNS tự ẩn với người không có quyền — bản clone không cài module thì quyền này không tồn
  // tại nên can() trả false, khu biến mất mà không phải sửa code.
  const canViewHcns = can(role, 'view_hcns', permData)
  // Khu Phòng Kinh doanh — cùng cơ chế tự ẩn như HCNS. Giám đốc chỉ có quyền duyệt giá vẫn thấy để duyệt.
  const canViewSales = can(role, 'view_sales', permData) || can(role, 'approve_sales_quote', permData)
  // Khu PHÁP LÝ (sql/56) — tự ẩn như HCNS; bản clone không cài thì quyền không tồn tại, khu biến mất.
  const canViewPhapLy = can(role, 'view_phaply', permData) || can(role, 'view_phaply_all_staff', permData)
  const canMauPhapLy = can(role, 'manage_phaply_template', permData)
  const onRoomPage = pathname && pathname.startsWith('/room/')

  // Greeting by time — dùng full_name trực tiếp
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Chào buổi sáng' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'
  const firstName = user?.full_name ? user.full_name.trim() : ''

  return (
    <div className="flex flex-col h-full bg-white border-r border-gray-100">

      {/* ── Logo header ── */}
      <div className="flex-shrink-0 border-b border-gray-100">
        {/* Top brand band */}
        <div className="bg-gradient-to-r from-[#8B1A1A] to-[#6B1212] px-4 py-3 flex items-center gap-3">
          {!logoError ? (
            <div className="w-10 h-10 rounded-lg overflow-hidden bg-white flex items-center justify-center flex-shrink-0 shadow-md p-0.5">
              <Image
                src="/logo-savitax.png"
                alt="Savitax"
                width={40}
                height={40}
                className="object-contain w-full h-full"
                onError={() => setLogoError(true)}
              />
            </div>
          ) : (
            /* Fallback logo mark khi chưa có file */
            <div className="w-9 h-9 rounded-lg bg-white flex items-center justify-center flex-shrink-0 shadow-sm">
              <span className="text-[#8B1A1A] text-base font-black">S</span>
            </div>
          )}
          <div>
            <p className="text-sm font-bold text-white tracking-wide">SAVITAX</p>
            <p className="text-xs text-red-200">Hệ thống nội bộ</p>
          </div>
        </div>

        {/* Greeting bar */}
        {user && (
          <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-100 flex items-center gap-2.5">
            {/* Avatar */}
            <div className="w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center text-white text-xs font-bold shadow-sm"
              style={{ background: 'linear-gradient(135deg,#8B1A1A,#C9A84C)' }}>
              {user.full_name ? user.full_name.trim().split(' ').pop().charAt(0).toUpperCase() : '?'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-gray-800 truncate">
                {greeting}, <span style={{ color: '#8B1A1A' }}>{firstName}</span> 👋
              </p>
              <div className="flex items-center gap-1.5">
                <p className="text-xs text-gray-400 truncate">{ROLE_LABEL[user.role] || 'Nhân viên'}{user.rooms ? ' · ' + user.rooms.name : ''}</p>
                <span className="text-gray-300">·</span>
                <Link href="/change-password" onClick={onClose} className="text-xs hover:underline flex-shrink-0" style={{ color: '#8B1A1A' }}>
                  Đổi mật khẩu
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Nav ── */}
      <nav ref={navRef} onClickCapture={() => { _navScroll = navRef.current ? navRef.current.scrollTop : 0 }}
        className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">

        <NavItem href="/dashboard"  icon="🏠" label="Trang chủ"           pathname={pathname} onClose={onClose} />
        <NavItem href="/clients"    icon="🏢" label="Danh sách công ty"   pathname={pathname} onClose={onClose} />
        {canChamCong && <NavItem href="/luong" icon="🗓️" label="Chấm công & Lương" pathname={pathname} onClose={onClose} />}
        {/* Mọi nhân viên (anh chốt 06/12/2026). Phân hệ riêng Savitax — bản clone bỏ dòng này + app/quy-trinh. */}
        <NavItem href="/quy-trinh" icon="📘" label="Quy trình ISO" pathname={pathname} onClose={onClose} />

        {!noAccounting && <SectionLabel>Kế toán</SectionLabel>}
        {!noAccounting && <NavItem href="/checklist"  icon="📋" label="Checklist công việc" pathname={pathname} onClose={onClose} />}
        {!noAccounting && <NavItem href="/my-debt"    icon="💰" label="Quản lý công nợ"     pathname={pathname} onClose={onClose} />}
        {canBankReconcile && !noAccounting && (
          <NavItem href="/bank" icon="🏦" label="Đối soát ngân hàng" pathname={pathname} onClose={onClose} />
        )}
        {canViewToKhai && !noAccounting && (
          <NavItem href="/tokhai" icon="🧾" label="Tờ khai & Hạn nộp" pathname={pathname} onClose={onClose} />
        )}
        {/* Soát xét báo cáo: mọi nhân viên kế toán, API tự giới hạn theo công ty phụ trách / phòng.
            Module rời — KHÔNG đưa vào bản clone (bỏ mục này cùng app/soatbaocao, lib/phanTich). */}
        {!noAccounting && (
          <NavItem href="/soatbaocao" icon="🔎" label="Soát xét báo cáo" pathname={pathname} onClose={onClose} />
        )}
        {/* Rủi ro thuế (39 tiêu chí): cùng phạm vi + cùng thư mục với Soát xét. Module rời — KHÔNG đưa vào bản clone
            (bỏ mục này cùng app/ruirothue, lib/ruiro). */}
        {!noAccounting && (
          <NavItem href="/ruirothue" icon="⚖️" label="Rủi ro thuế" pathname={pathname} onClose={onClose} />
        )}
        {/* Nhật ký mail báo cáo: ai cũng vào được, nhưng API tự giới hạn phạm vi — nhân viên chỉ
            thấy mail mình gửi hoặc mail của công ty mình phụ trách (app/api/admin/mail-log). */}
        {!noAccounting && (
          <NavItem href="/mail-log" icon="📧" label="Nhật ký mail báo cáo" pathname={pathname} onClose={onClose} />
        )}
        {/* Nhật ký làm việc: để ở menu chính cho người KHÔNG có mục Quản trị (nhân viên/trưởng phòng);
            với tài khoản quản trị thì hiện trong mục Quản trị bên dưới cho đồng bộ */}
        {!showAdminSection && !noAccounting && (
          <NavItem href="/work-log" icon="📔" label="Nhật ký làm việc"    pathname={pathname} onClose={onClose} />
        )}

        {canViewKpi && !noAccounting && (
          <NavItem href="/report" icon="📊" label="Báo cáo KPI" pathname={pathname} onClose={onClose} />
        )}
        {isManager && !noAccounting && (
          <NavItem href="/staff" icon="👥" label="Nhân viên Savitax" pathname={pathname} onClose={onClose} />
        )}

        {/* Phòng nghiệp vụ */}
        {canViewRooms && !noAccounting && (
          <div>
            <div className={'flex items-center rounded-xl overflow-hidden ' +
              (onRoomPage || pathname === '/rooms' ? 'bg-[#8B1A1A]' : '')}>
              <Link href="/rooms" onClick={onClose}
                className={'flex-1 flex items-center gap-3 px-3 py-2.5 text-sm font-medium transition-all ' +
                  (pathname === '/rooms' || onRoomPage
                    ? 'text-white'
                    : 'text-gray-600 hover:bg-red-50 hover:text-[#8B1A1A]')}>
                <span className="text-lg">🏛️</span>
                Phòng nghiệp vụ
              </Link>
              <button onClick={() => setRoomsOpen(v => !v)}
                className={'px-2 py-2.5 transition-colors ' +
                  (onRoomPage || pathname === '/rooms'
                    ? 'text-red-200 hover:text-white'
                    : 'text-gray-400 hover:text-[#8B1A1A]')}>
                <IconChevron open={roomsOpen} />
              </button>
            </div>
            {roomsOpen && (
              <div className="mt-0.5 ml-5 space-y-0.5 border-l-2 pl-3" style={{ borderColor: '#C9A84C40' }}>
                {rooms.length === 0 && <p className="text-xs text-gray-400 px-2 py-1">Đang tải...</p>}
                {rooms.map(room => {
                  const active = pathname === '/room/' + room.id
                  return (
                    <Link key={room.id} href={'/room/' + room.id} onClick={onClose}
                      className={'flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-sm transition-all ' +
                        (active ? 'font-medium' : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50')}
                      style={active ? { color: '#8B1A1A', backgroundColor: '#8B1A1A18' } : {}}>
                      <span className={'w-1.5 h-1.5 rounded-full flex-shrink-0 ' +
                        (active ? '' : 'bg-gray-300')}
                        style={active ? { backgroundColor: '#C9A84C' } : {}} />
                      <span className="truncate">Phòng {room.name}</span>
                      {room.type === 'remote' && <span className="text-xs text-gray-400 ml-auto flex-shrink-0">Remote</span>}
                    </Link>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* Phân khu HCNS — 2 trang riêng, KHÔNG chèn vào danh sách phòng nghiệp vụ ở trên vì
            phòng HCNS không dùng giao diện /room/[roomId] của phòng kế toán. */}
        {canViewHcns && (
          <div>
            <SectionLabel>HCNS - BHXH</SectionLabel>
            <NavItem href="/hcns"           icon="💼" label="Phòng HCNS" pathname={pathname} onClose={onClose} />
            <NavItem href="/hcns/checklist" icon="📝" label="Checklist HCNS"    pathname={pathname} onClose={onClose} />
            <NavItem href="/hcns/work-log"  icon="📔" label="Nhật ký làm việc HCNS" pathname={pathname} onClose={onClose} />
          </div>
        )}

        {/* Phân khu PHÁP LÝ — anh chốt 31/10/2026: khu RIÊNG, ngay dưới HCNS - BHXH (không lồng vào). */}
        {canViewPhapLy && (
          <div>
            <SectionLabel>Pháp lý</SectionLabel>
            {/* Nhóm thủ tục (Thành lập · Thay đổi · Tạm ngừng · Giải thể · Khác · Tất cả) chuyển bằng thanh tab TRONG trang — menu chỉ
                giữ MỘT mục "Hồ sơ pháp lý" (mockup anh duyệt 25/11/2026), sáng ở mọi trang nhóm + trang hồ sơ */}
            <NavItem href="/phaply/thanh-lap" icon="⚖️" label="Hồ sơ pháp lý" pathname={pathname} onClose={onClose}
              khop={p => p === '/phaply' || /^\/phaply\/(thanh-lap|thay-doi|tam-ngung|giai-the|khac|ho-so)(\/|$)/.test(p)} />
            <NavItem href="/phaply/bao-cao"   icon="📈" label="Báo cáo pháp lý"     pathname={pathname} onClose={onClose} />
            {canMauPhapLy && <NavItem href="/phaply/mau" icon="🗂️" label="Mẫu & checklist" pathname={pathname} onClose={onClose} />}
            {/* Mẫu Word sửa trên app (03/12/2026): nhân viên soạn nháp, trưởng phòng duyệt — máy chủ kiểm quyền */}
            <NavItem href="/phaply/mau-word"  icon="📄" label="Mẫu Word"           pathname={pathname} onClose={onClose} />
            <NavItem href="/phaply/toi"       icon="🪪" label="Thông tin cá nhân"  pathname={pathname} onClose={onClose} />
            <NavItem href="/phaply/huong-dan" icon="📖" label="Hướng dẫn"          pathname={pathname} onClose={onClose} />
            {/* Người chỉ ở phòng Pháp lý bị ẩn phân khu Kế toán (noAccounting) → mục Đối soát ngân hàng đặt lại ở đây để TP pháp lý
                ghép tiền khách vào công nợ pháp lý (18/11/2026). Người thấy phân khu Kế toán đã có mục này ở đó — không lặp. */}
            {canBankReconcile && noAccounting && <NavItem href="/bank" icon="🏦" label="Đối soát ngân hàng" pathname={pathname} onClose={onClose} />}
          </div>
        )}

        {/* Phân khu Phòng Kinh doanh — tiếp nhận khách từ các kênh truyền thông, báo giá, báo cáo. */}
        {canViewSales && (
          <div>
            <SectionLabel>Phòng Kinh doanh</SectionLabel>
            <NavItem href="/sales"        icon="🎯" label="Khách tiềm năng"     pathname={pathname} onClose={onClose} />
            <NavItem href="/sales/quotes" icon="🧾" label="Báo giá"             pathname={pathname} onClose={onClose} />
            <NavItem href="/sales/report" icon="📈" label="Báo cáo kinh doanh"  pathname={pathname} onClose={onClose} />
          </div>
        )}

        {/* Admin section */}
        {showAdminSection && (
          <div>
            <SectionLabel>Quản trị</SectionLabel>
            {canManageRooms && (
              <NavItem href="/admin/rooms"     icon="🏛️" label="Quản lý phòng ban"     pathname={pathname} onClose={onClose} />
            )}
            {canManageStaff && (
              <NavItem href="/admin/staff"     icon="👤" label="Quản lý nhân viên"     pathname={pathname} onClose={onClose} />
            )}
            {canManageClients && (
              <NavItem href="/admin/clients"   icon="💼" label="Quản lý khách hàng"   pathname={pathname} onClose={onClose} />
            )}
            {canManageChecklist && (
              <NavItem href="/admin/checklist" icon="📋" label="Checklist mẫu"         pathname={pathname} onClose={onClose} />
            )}
            {canViewAllDebt && (
              <NavItem href="/debt"            icon="💵" label="Công nợ toàn công ty"  pathname={pathname} onClose={onClose} />
            )}
            <NavItem href="/work-log"          icon="📔" label="Nhật ký làm việc"      pathname={pathname} onClose={onClose} />
            {canManageRoles && (
              <NavItem href="/admin/roles"     icon="🔑" label="Vai trò & phân quyền"  pathname={pathname} onClose={onClose} />
            )}
            {canManageDatabase && (
              <NavItem href="/admin/backups"   icon="💾" label="Backup dữ liệu"        pathname={pathname} onClose={onClose} />
            )}
            {canManageDatabase && (
              <NavItem href="/admin/migrate"   icon="🗄️" label="Cài đặt Database"      pathname={pathname} onClose={onClose} />
            )}
          </div>
        )}

      </nav>

      {/* ── User footer ── */}
      <div className="flex-shrink-0 border-t border-gray-100">
        {/* Gold accent line */}
        <div className="h-0.5" style={{ background: 'linear-gradient(to right, #8B1A1A, #C9A84C, #8B1A1A)' }} />
        <div className="px-3 py-3">
          <button onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-gray-500 hover:text-red-700 hover:bg-red-50 transition-colors">
            <span className="text-lg">🚪</span>
            Đăng xuất
          </button>
        </div>
      </div>
    </div>
  )
}
