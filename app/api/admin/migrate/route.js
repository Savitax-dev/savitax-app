import { callerHasPermission } from '@/lib/serverAuth'

// ĐÃ GỠ (rà soát mã nguồn 15/12/2026, III.22). Route này từng chạy nguyên file supabase/schema.sql qua kết nối Postgres
// trực tiếp — file đó còn các policy "using (true)" đời đầu, chạy lại là mở lại đúng lỗ hổng sql/67 đã đóng (07/12/2026).
// Cài cơ sở dữ liệu mới: chạy lần lượt các file trong sql/ ở Supabase SQL Editor (docs/clone-app-checklist.md).
export async function POST() {
  const auth = await callerHasPermission('manage_database')
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })
  return Response.json({ ok: false, error: 'Chức năng này đã gỡ. Cài / cập nhật cơ sở dữ liệu bằng các file trong thư mục sql/ ở Supabase SQL Editor.' }, { status: 410 })
}
