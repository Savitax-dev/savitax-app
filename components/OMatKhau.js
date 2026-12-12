'use client'
// Ô nhập mật khẩu có nút con mắt ẩn / hiện (trang đăng nhập + đổi mật khẩu, anh yêu cầu 12/12/2026).
// che = true (đang gửi form) → tự che lại, không để mật khẩu hiện trên màn hình lúc chờ.
import { useState } from 'react'

export default function OMatKhau({ value, onChange, autoComplete = 'current-password', che = false, className = '', ...conLai }) {
  const [hien, setHien] = useState(false)
  if (che && hien) setHien(false)
  const nhan = hien ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'
  return (
    <div className="relative">
      {/* [&::-ms-reveal]: tắt con mắt có sẵn của Edge, không thì hiện hai con mắt */}
      <input {...conLai} type={hien ? 'text' : 'password'} value={value} onChange={onChange}
        autoComplete={autoComplete} autoCapitalize="none" spellCheck={false}
        className={`w-full pl-3 pr-11 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 [&::-ms-reveal]:hidden ${className}`} />
      {/* type="button" để không gửi form; chặn mousedown để con trỏ vẫn ở trong ô */}
      <button type="button" onClick={() => setHien(v => !v)} onMouseDown={e => e.preventDefault()}
        aria-label={nhan} title={nhan}
        className="absolute inset-y-0 right-0 w-11 flex items-center justify-center rounded-r-lg text-gray-400 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" />
          <circle cx="12" cy="12" r="3" />
          {hien && <path d="M3 3l18 18" />}
        </svg>
      </button>
    </div>
  )
}
