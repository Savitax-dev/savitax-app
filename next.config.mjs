/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  // reactCompiler: true, // Disabled — causes Turbopack SyntaxError with Next.js 16

  // Chạy `next build` trong lúc `next dev` đang chạy thì HAI BÊN CÙNG GHI VÀO .next và làm hỏng
  // bảng định tuyến của dev: toàn bộ /api/admin/tokhai/* trả 404 kèm trang HTML, trình duyệt đem
  // HTML đi JSON.parse nên màn hình báo `Unexpected token '<'`. Dính ngày 29/09/2026, phải xoá
  // sạch .next mới chạy lại được.
  //
  // Nay build để kiểm thì cho ra thư mục khác:
  //   NEXT_DIST_DIR=node_modules/.cache/next-build npx next build
  // Đặt trong node_modules cho khỏi phải sửa .gitignore. Không đặt biến thì vẫn là .next như cũ,
  // nên Vercel không ảnh hưởng gì.
  distDir: process.env.NEXT_DIST_DIR || '.next',

  // Đảm bảo file template Word (đọc bằng readFileSync ngoài public/) được đóng gói
  // vào serverless function khi deploy Vercel — file-tracing tự động không nhận diện
  // được path động join(process.cwd(), 'templates', ...).
  outputFileTracingIncludes: {
    '/api/admin/contract': ['./templates/**'],
    // Phân hệ Pháp lý — xuất bộ hồ sơ Word (đọc mẫu dựng sẵn bằng readFileSync)
    '/api/admin/phaply/ho-so/[id]/word': ['./templates/phaply/word/**'],
    '/api/admin/phaply/ho-so/[id]/drive': ['./templates/phaply/word/**'],
    '/api/admin/phaply/ho-so/[id]/pdf': ['./templates/phaply/word/**'],
    // trang Mẫu Word (sửa mẫu trên app, sql/66) đọc văn bản nguồn gốc + mẫu dựng sẵn
    '/api/admin/phaply/mau-word': ['./lib/phaply/word/nguon/**', './templates/phaply/word/**'],
    // Trang tài liệu (components/TrangTaiLieu.js) đọc docs lúc chạy — cần đăng nhập nên không dựng tĩnh được
    '/soatbaocao/quy-uoc': ['./docs/quy-uoc-luu-ho-so.md'],
    '/tokhai/huong-dan': ['./docs/huong-dan-phan-he-to-khai.md'],
    '/phaply/huong-dan': ['./docs/huong-dan-phan-he-phap-ly.md'],
    '/api/admin/tai-lieu/anh/[ten]': ['./docs/img/**'],
    // Quy trình ISO: ảnh sơ đồ + phông Arimo để đóng dấu chìm tên người xem lên PDF
    '/api/admin/iso/anh/[ten]': ['./lib/iso/anh/**'],
    '/api/admin/iso/pdf': ['./public/fonts/Arimo-Regular.ttf'],
  },

  // HTTP security header (báo cáo bảo mật 07/12/2026, mục 8–9). CSP liệt kê ĐÚNG những gì trình duyệt cần:
  //  - script/style 'unsafe-inline': Next chèn script nội tuyến + React dùng style={…}; 'unsafe-eval' chỉ bật ở máy
  //    dev (Turbopack dev cần), production không có.
  //  - connect-src: API của app + Supabase (đăng nhập) + api.vietqr.io (tra MST ở Rủi ro thuế). Cổng thuế
  //    (dichvucong, tracuunnt) đi qua TIỆN ÍCH Chrome, không chịu CSP của trang.
  //  - worker-src blob: + 'self': pdf.js (Quy trình ISO, Soát xét) chạy worker từ /_next.
  //  - frame-ancestors 'none' + X-Frame-Options DENY: không cho trang lạ nhúng app vào khung (clickjacking).
  // Thêm dịch vụ ngoài mới mà trình duyệt gọi thẳng → thêm vào connect-src ở đây, không thì bị chặn im lặng
  // (xem tab Console: "Refused to connect…").
  async headers() {
    const dev = process.env.NODE_ENV !== 'production'
    const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://*.supabase.co'
    // CAPTCHA đăng nhập (Cloudflare Turnstile, components/MaChongMay.js): script + khung kiểm tra từ challenges.cloudflare.com
    const cf = 'https://challenges.cloudflare.com'
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'" + (dev ? " 'unsafe-eval'" : '') + ' blob: ' + cf,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' " + supabase + ' ' + supabase.replace(/^https:/, 'wss:') + ' https://api.vietqr.io ' + cf + (dev ? ' ws:' : ''),
      "worker-src 'self' blob:",
      "frame-src 'self' blob: data: " + cf,
      "media-src 'self' blob: data:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; ')
    return [{
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: csp },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()' },
        // Vercel mặc định trả "*" cho trang tĩnh — chỉ cho đúng tên miền của app (bản clone đặt APP_ORIGIN riêng).
        { key: 'Access-Control-Allow-Origin', value: process.env.APP_ORIGIN || (process.env.NEXT_PUBLIC_DEMO_MODE === '1' ? 'https://demo.savitax.vn' : 'https://app.savitax.vn') },
      ],
    }]
  },
};

export default nextConfig;
