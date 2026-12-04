'use client'
// Ô gõ mã captcha cổng thuế — dùng chung cho Kết nối / Đồng bộ theo lô / Tải file (Phân hệ Tờ khai).
//
// Bớt thao tác, KHÔNG đọc ảnh: nhân viên vẫn tự nhìn ảnh và gõ mã (app không nhận diện captcha — anh hỏi 04/12/2026,
// em từ chối: đọc ảnh để điền mã là vượt captcha của cổng). Chỉ bỏ bước bấm Enter:
//   · App HỌC độ dài mã: 3 lần gửi gần nhất cùng độ dài L → từ đó gõ đủ L ký tự là tự gửi.
//     Cổng đổi độ dài mã thì nhân viên bấm Enter vài lần, app tự học lại. Tắt được bằng ô "Tự gửi".
//   · Dán mã vào ô → gửi luôn.
//   · Mỗi ảnh chỉ gửi MỘT lần (khoá theo `anh`) — tránh gửi đúp khi vừa tự gửi vừa bấm Enter.
import { useEffect, useRef, useState } from 'react'

const KHO = 'captcha-dvc-do-dai'      // { lich: [độ dài các lần gửi gần nhất], tat: bool }
const SO_LAN_HOC = 3

function docKho() {
  try { return JSON.parse(localStorage.getItem(KHO) || '{}') || {} } catch { return {} }
}
function ghiKho(x) { try { localStorage.setItem(KHO, JSON.stringify(x)) } catch { /* máy chặn lưu: thôi */ } }
export function doDaiDaHoc(kho = docKho()) {
  const l = (kho.lich || []).slice(-SO_LAN_HOC)
  return l.length === SO_LAN_HOC && l.every(n => n === l[0]) && l[0] >= 3 ? l[0] : null
}
const sach = s => String(s || '').replace(/\s+/g, '')

export default function OMaCaptcha({ value, onChange, onGui, anh, placeholder, className = '' }) {
  // Ô này chỉ hiện SAU khi cổng trả ảnh (đã ở trình duyệt) → đọc kho ngay lúc tạo, không lệch với bản máy chủ dựng
  const [kho, setKho] = useState(() => (typeof window === 'undefined' ? {} : docKho()))
  const daGui = useRef(null)          // ảnh (anh) đã gửi mã — cùng ảnh thì không gửi lại
  const o = useRef(null)
  const hen = useRef(null)            // lượt tự gửi đang hẹn — Enter / dán / đổi ảnh thì huỷ, không gửi đúp
  useEffect(() => { clearTimeout(hen.current); daGui.current = null; o.current?.focus() }, [anh])
  useEffect(() => () => clearTimeout(hen.current), [])
  // Trang xoá ô sau khi gửi (hoặc cổng báo sai, hiện lại cùng ảnh) → cho gửi lại
  useEffect(() => { if (!value) daGui.current = null }, [value])

  const L = kho.tat ? null : doDaiDaHoc(kho)

  const gui = (ma) => {
    clearTimeout(hen.current)
    ma = sach(ma)
    if (!ma || daGui.current === (anh || '·')) return
    daGui.current = anh || '·'
    const moi = { ...docKho() }; moi.lich = [...(moi.lich || []), ma.length].slice(-10); ghiKho(moi); setKho(moi)
    onGui(ma)
  }
  const doi = (v) => {
    const s = sach(v)
    onChange(s)
    clearTimeout(hen.current)
    if (L && s.length === L) hen.current = setTimeout(() => gui(s), 120)     // chờ một nhịp cho chữ cuối kịp hiện ra
  }
  const batTat = () => { const moi = { ...docKho(), tat: !kho.tat }; ghiKho(moi); setKho(moi) }

  return (
    <div className="flex flex-col gap-1">
      <input ref={o} value={value} autoFocus autoComplete="off" spellCheck={false}
        onChange={e => doi(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); gui(value) } }}
        onPaste={e => { const t = sach(e.clipboardData.getData('text')); if (t) { e.preventDefault(); onChange(t); gui(t) } }}
        placeholder={placeholder || (L ? `Gõ đủ ${L} ký tự là tự gửi` : 'Gõ mã rồi Enter')}
        className={className} />
      <label className="flex items-center gap-1.5 text-[11px] text-gray-500 select-none cursor-pointer">
        <input type="checkbox" checked={!kho.tat} onChange={batTat} />
        {kho.tat ? 'Tự gửi khi gõ đủ ký tự (đang tắt)'
          : L ? <>Tự gửi khi gõ đủ <b>{L}</b> ký tự — không cần Enter</>
          : 'Tự gửi khi gõ đủ ký tự (app đang học độ dài mã — vài lần đầu bấm Enter)'}
      </label>
    </div>
  )
}
