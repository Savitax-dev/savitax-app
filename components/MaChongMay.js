'use client'
// Ô "Kiểm tra chống máy tự động" (CAPTCHA Cloudflare Turnstile) cho các lượt đăng nhập bằng mật khẩu — chặn dò mật khẩu
// hàng loạt (báo cáo bảo mật 07/12/2026, mục 10). Chốt THẬT nằm ở Supabase Auth (Attack Protection → Captcha, khoá bí mật
// Turnstile): bật ở đó thì mọi signInWithPassword thiếu / sai mã đều bị từ chối, kể cả kẻ gọi thẳng API bằng anon key.
//
// - Không có NEXT_PUBLIC_TURNSTILE_SITE_KEY → không hiện gì, không gửi mã (app chạy như trước khi có CAPTCHA).
// - Mã chỉ dùng MỘT lần: sau mỗi lượt đăng nhập (đúng hay sai) phải gọi lamMoi() để lấy mã mới.
// - CSP: challenges.cloudflare.com đã thêm vào script-src / frame-src / connect-src ở next.config.mjs.
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'

export const CO_MA_CHONG_MAY = !!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY

let _napScript = null
function napTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (!_napScript) {
    _napScript = new Promise((ok, loi) => {
      const s = document.createElement('script')
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      s.async = true
      s.onload = () => ok(window.turnstile)
      s.onerror = () => { _napScript = null; loi(new Error('Không tải được ô kiểm tra chống máy tự động')) }
      document.head.appendChild(s)
    })
  }
  return _napScript
}

// onMa(maHoacRong): gọi khi có mã mới ('…') hoặc mã hết hạn / lỗi ('').
const MaChongMay = forwardRef(function MaChongMay({ onMa }, ref) {
  const khung = useRef(null)
  const idWidget = useRef(null)
  const goiLai = useRef(onMa)
  useEffect(() => { goiLai.current = onMa }, [onMa])

  useImperativeHandle(ref, () => ({
    lamMoi() {
      goiLai.current?.('')
      if (window.turnstile && idWidget.current != null) window.turnstile.reset(idWidget.current)
    },
  }), [])

  useEffect(() => {
    if (!CO_MA_CHONG_MAY) return
    let huy = false
    napTurnstile().then(ts => {
      if (huy || !khung.current) return
      idWidget.current = ts.render(khung.current, {
        sitekey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
        language: 'vi',
        theme: 'light',
        size: 'flexible',
        callback: (ma) => goiLai.current?.(ma),
        'expired-callback': () => goiLai.current?.(''),
        'error-callback': () => goiLai.current?.(''),
      })
    }).catch(() => goiLai.current?.(''))
    return () => {
      huy = true
      if (window.turnstile && idWidget.current != null) { try { window.turnstile.remove(idWidget.current) } catch (_) { /* đã gỡ */ } }
      idWidget.current = null
    }
  }, [])

  if (!CO_MA_CHONG_MAY) return null
  return <div ref={khung} className="min-h-[65px]" />
})

export default MaChongMay

// Lời báo lỗi đăng nhập dễ hiểu (Supabase trả mã lỗi tiếng Anh).
export function loiDangNhap(error, macDinh = 'Email hoặc mật khẩu không đúng') {
  const ma = error?.code || ''
  const chu = String(error?.message || '').toLowerCase()
  if (error?.status === 429 || ma === 'over_request_rate_limit' || chu.includes('rate limit')) {
    return 'Đăng nhập quá nhiều lần trong thời gian ngắn — vui lòng chờ vài phút rồi thử lại.'
  }
  if (ma.startsWith('captcha') || chu.includes('captcha')) {
    return 'Chưa qua bước kiểm tra chống máy tự động — chờ ô kiểm tra hiện dấu ✓ rồi bấm lại.'
  }
  return macDinh
}
