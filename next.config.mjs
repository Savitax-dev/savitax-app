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
};

export default nextConfig;
