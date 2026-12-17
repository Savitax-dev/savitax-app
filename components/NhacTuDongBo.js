'use client'
// Dải nhắc "Đến giờ đồng bộ tờ khai" — đầu mọi trang, dưới dải hạn nộp (anh duyệt 17/12/2026, docs/spec/tu-dong-bo.md).
//
// Hai việc:
//   1. Gửi lịch tự đồng bộ xuống tiện ích Chrome (bản 1.5) để nó tự hẹn giờ hiện thông báo —
//      nhân viên chỉ cần mở app là tiện ích có lịch mới nhất, không phải vào trang Tự đồng bộ.
//   2. Máy tắt / Chrome đóng đúng lúc tới giờ thì thông báo không hiện được → lần mở app sau, nếu
//      đã qua mốc giờ hôm nay mà vẫn còn công ty của mình chưa quét đợt này, hiện dải nhắc.
// Không có công ty nào phải quét thì không hiện gì.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { datLichTienIch } from '@/lib/portalBridge'

// Đọc chung cả phiên như dải hạn nộp: khung chung dựng lại ở mỗi lần chuyển trang, không giữ thì
// mỗi cú bấm menu lại hỏi máy chủ. 10 phút là đủ — mốc giờ cách nhau cả buổi.
const SONG = 10 * 60 * 1000
let _nho = { luc: 0, kq: null, dangTai: null }

// GỌI KHI ĐĂNG XUẤT (components/Sidebar.js) — người sau trên cùng máy không thấy số của người trước.
export function xoaBoNhoTuDongBo() {
  _nho = { luc: 0, kq: null, dangTai: null }
}

function layTinh() {
  if (_nho.kq && Date.now() - _nho.luc < SONG) return Promise.resolve(_nho.kq)
  if (_nho.dangTai) return _nho.dangTai
  _nho.dangTai = fetch('/api/admin/tokhai/tu-dong?nhe=1')
    .then(r => r.json())
    .then(j => {
      const kq = j.error ? null : j
      // Gửi lịch cho tiện ích MỖI lần đọc mới (10 phút một lần) — rẻ, và lịch vừa sửa tới máy ngay.
      // Người không phụ trách chính công ty nào (khongNhac): gửi lịch TẮT để tiện ích huỷ báo thức đã hẹn trên máy đó.
      if (kq?.lich) datLichTienIch(kq.khongNhac ? { ...kq.lich, batTat: false } : kq.lich)
      _nho = { luc: Date.now(), kq, dangTai: null }
      return kq
    })
    .catch(() => { _nho.dangTai = null; return null })
  return _nho.dangTai
}

export default function NhacTuDongBo() {
  const pathname = usePathname()
  const [kq, setKq] = useState(() => (_nho.kq && Date.now() - _nho.luc < SONG ? _nho.kq : null))

  useEffect(() => {
    let conSong = true
    layTinh().then(d => { if (conSong) setKq(d) })
    return () => { conSong = false }
  }, [pathname])

  if (!kq?.moc || !kq.soChuaQuetDotNay || pathname === '/tokhai/tu-dong') return null
  const gio = new Date(kq.moc).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })

  return (
    <div className="border-b px-4 py-1.5 bg-green-50 border-green-200 text-xs text-green-900 flex items-center gap-2">
      <span className="font-semibold whitespace-nowrap">🔄 Tự đồng bộ:</span>
      <span className="flex-1 min-w-0 truncate">
        Đã qua giờ đồng bộ {gio} — còn <b>{kq.soChuaQuetDotNay}</b> công ty của bạn chưa quét đợt này.
      </span>
      <Link href="/tokhai/tu-dong" className="px-2 py-0.5 rounded-md bg-green-600 text-white font-medium whitespace-nowrap">
        Mở danh sách
      </Link>
    </div>
  )
}
