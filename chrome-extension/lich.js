// Tính giờ TỰ ĐỒNG BỘ tờ khai — dùng CHUNG cho tiện ích Chrome và web app (lib/tuDongBoLich.js
// nhập lại file này), để hai bên không bao giờ lệch nhau về "mấy giờ thì nhắc".
//
// File THUẦN: không gọi mạng, không đụng chrome.*, không đụng DOM.
//
// Mọi hàm làm việc trên GIỜ TƯỜNG (wall clock) Việt Nam, biểu diễn bằng một Date mà các trường
// getUTC* chính là ngày giờ VN. Lý do: máy chủ Vercel chạy giờ quốc tế, máy nhân viên chạy giờ VN —
// đọc getHours() là hai bên ra hai số. Đổi qua lại bằng gioTuongVN / tuGioTuongVN.

const LECH_VN = 7 * 3600 * 1000

export const gioTuongVN = (luc = new Date()) => new Date(luc.getTime() + LECH_VN)
export const tuGioTuongVN = tuong => new Date(tuong.getTime() - LECH_VN)

const laGio = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s)

// Một dòng tax_auto_sync_settings (hoặc thứ trang gửi cho tiện ích) → dạng dùng chung.
// Thiếu / hỏng thì về mặc định — đừng để một ô nhập sai làm mất nhắc cả công ty.
export function chuanHoaLich(dong) {
  const d = dong || {}
  const gio = ds => [...new Set((Array.isArray(ds) ? ds : []).map(String).map(s => s.trim()).filter(laGio))].sort()
  const ngay = [...new Set((Array.isArray(d.extra_days ?? d.ngayThem) ? (d.extra_days ?? d.ngayThem) : [])
    .map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 31))].sort((a, b) => a - b)
  return {
    batTat: (d.enabled ?? d.batTat) !== false,
    gio: gio(d.times ?? d.gio ?? ['08:30']),
    gioThem: gio(d.extra_times ?? d.gioThem ?? []),
    ngayThem: ngay,
    boCuoiTuan: (d.skip_weekend ?? d.boCuoiTuan) !== false,
    ngayCu: Math.min(60, Math.max(1, Number(d.stale_days ?? d.ngayCu) || 7)),
  }
}

// Ngày cuối tháng của "giờ tường" này.
const soNgayThang = t => new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate()

// Ngày quanh hạn nộp? Ngày 31 trong danh sách cũng tính cho ngày cuối của tháng ngắn (28/29/30)
// — hạn "ngày cuối tháng" của tháng 2 là 28/29, không có ngày 31 nào để khớp.
function laNgayThem(lich, t) {
  const n = t.getUTCDate()
  if (lich.ngayThem.includes(n)) return true
  return n === soNgayThang(t) && lich.ngayThem.some(x => x > n)
}

// Các khung giờ 'HH:MM' của MỘT ngày (giờ tường VN). Rỗng = ngày đó không nhắc.
export function cacGioCuaNgay(lich, tuong) {
  if (!lich.batTat) return []
  const thu = tuong.getUTCDay()
  if (lich.boCuoiTuan && (thu === 0 || thu === 6)) return []
  const ds = [...lich.gio]
  if (laNgayThem(lich, tuong)) ds.push(...lich.gioThem)
  return [...new Set(ds)].sort()
}

const ghepGio = (tuong, hhmm) => {
  const [h, m] = hhmm.split(':').map(Number)
  return new Date(Date.UTC(tuong.getUTCFullYear(), tuong.getUTCMonth(), tuong.getUTCDate(), h, m))
}

// Lần nhắc KẾ TIẾP sau thời điểm `luc` (Date thật). Trả Date thật, hoặc null nếu lịch tắt.
export function lanNhacKeTiep(lich, luc = new Date()) {
  const nay = gioTuongVN(luc)
  for (let i = 0; i < 15; i++) {
    const ngay = new Date(nay.getTime() + i * 864e5)
    for (const g of cacGioCuaNgay(lich, ngay)) {
      const moc = ghepGio(ngay, g)
      if (moc > nay) return tuGioTuongVN(moc)
    }
  }
  return null
}

// Mốc nhắc GẦN NHẤT ĐÃ QUA trong HÔM NAY (Date thật), hoặc null nếu hôm nay chưa tới giờ nào.
// Dùng để biết "đã tới giờ mà chưa quét" — công ty quét trước mốc này coi như chưa quét đợt này.
export function mocDaQuaHomNay(lich, luc = new Date()) {
  const nay = gioTuongVN(luc)
  let ra = null
  for (const g of cacGioCuaNgay(lich, nay)) {
    const moc = ghepGio(nay, g)
    if (moc <= nay) ra = moc
  }
  return ra ? tuGioTuongVN(ra) : null
}

// Ngày 'YYYY-MM-DD' theo giờ VN.
export const ngayVNChu = (luc = new Date()) => gioTuongVN(luc).toISOString().slice(0, 10)
