// Chốt trang ở MÁY CHỦ (Next 16: "proxy" = middleware cũ) — báo cáo bảo mật 07/12/2026, mục 7.
//
// Chưa đăng nhập mà mở thẳng /dashboard, /clients… thì trước đây máy chủ vẫn trả khung trang + menu, việc
// đẩy về /login do mã trình duyệt làm. Nay mọi trang (trừ /login) cần có cookie phiên Supabase, không có là
// chuyển về /login ngay ở máy chủ.
//
// Đây là chốt "lạc quan" (chỉ xem có cookie phiên hay không, không gọi Supabase cho từng lượt chuyển trang —
// Next khuyên proxy không làm việc chậm). Dữ liệu thật vẫn chỉ đi qua /api/admin/**, nơi lib/serverAuth.js kiểm
// đủ: phiên hợp lệ + đã qua 2 lớp + còn hồ sơ nhân viên đang làm + vai trò lấy từ bảng staff. Cookie giả thì
// cũng chỉ thấy khung trang rỗng.
import { NextResponse } from 'next/server'

// Trang mở được khi chưa đăng nhập.
const TRANG_CONG_KHAI = ['/login']

// Cookie phiên của @supabase/ssr: sb-<ref>-auth-token, phiên dài bị cắt thành sb-<ref>-auth-token.0, .1…
const coPhien = (request) => request.cookies.getAll().some(c => /^sb-.+-auth-token(\.\d+)?$/.test(c.name) && c.value)

export function proxy(request) {
  const { pathname } = request.nextUrl
  if (TRANG_CONG_KHAI.some(p => pathname === p || pathname.startsWith(p + '/'))) return NextResponse.next()
  if (coPhien(request)) return NextResponse.next()
  const url = request.nextUrl.clone()
  url.pathname = '/login'
  url.search = ''
  return NextResponse.redirect(url)
}

export const config = {
  // Bỏ qua: API (tự kiểm quyền từng route; VPS ngân hàng + cron gọi bằng khoá riêng), tài nguyên tĩnh của Next,
  // và mọi đường dẫn có đuôi file (logo, phông chữ, ảnh trong public/…).
  matcher: ['/((?!api/|_next/static|_next/image|.*\\.[a-zA-Z0-9]+$).*)'],
}
