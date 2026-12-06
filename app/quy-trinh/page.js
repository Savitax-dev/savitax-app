// 📘 Quy trình ISO — 11 quy trình Savitax V3 (anh chốt 06/12/2026: mọi nhân viên xem, chỉ xem trong app, hiệu lực 01/01/2027).
// Kiểm đăng nhập ở MÁY CHỦ rồi mới đưa nội dung xuống (tài liệu nội bộ). Nội dung = lib/iso/noiDung.json sinh từ file Word
// gốc (`node scripts/iso-nap-noi-dung.mjs`); PDF ban hành có ký duyệt ở bucket riêng `iso` (`scripts/iso-ky-tai-len.mjs`).
// Phân hệ RIÊNG của Savitax — KHÔNG đưa vào bản clone (xem AGENTS.md).
import { redirect } from 'next/navigation'
import AppShell from '@/components/AppShell'
import TrangQuyTrinh from '@/components/iso/TrangQuyTrinh'
import { requireLogin } from '@/lib/serverAuth'
import noiDung from '@/lib/iso/noiDung.json'
import './iso.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Quy trình ISO — App Savitax' }

export default async function TrangIso() {
  if (!(await requireLogin()).ok) redirect('/login')
  return (
    <AppShell>
      <div className="p-4 md:p-6 w-full">
        <TrangQuyTrinh noiDung={noiDung} />
      </div>
    </AppShell>
  )
}
