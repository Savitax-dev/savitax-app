// Ảnh sơ đồ trong nội dung quy trình ISO (lib/iso/anh, sinh bởi scripts/iso-nap-noi-dung.mjs). Bắt đăng nhập như
// mọi tài liệu nội bộ. Chỉ nhận tên dạng "qt05-1.png" để không đọc được file nào ngoài lib/iso/anh.
import fs from 'fs'
import path from 'path'
import { requireLogin } from '@/lib/serverAuth'

export async function GET(request, { params }) {
  const auth = await requireLogin()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })
  const { ten } = await params
  const m = String(ten || '').match(/^qt\d{2}-\d+\.(png|jpe?g)$/)
  if (!m) return Response.json({ error: 'Tên file không hợp lệ' }, { status: 400 })
  try {
    const buf = fs.readFileSync(path.join(process.cwd(), 'lib', 'iso', 'anh', ten))
    return new Response(buf, { headers: { 'Content-Type': m[1] === 'png' ? 'image/png' : 'image/jpeg', 'Cache-Control': 'private, max-age=3600' } })
  } catch {
    return Response.json({ error: 'Không có ảnh' }, { status: 404 })
  }
}
