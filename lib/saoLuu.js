// SAO LƯU — hàm thuần dùng chung cho /api/cron/backup và scripts/khoi-phuc-tu-backup.mjs.
// Bộ kiểm: node scripts/test-sao-luu.mjs

const NGAY = 86400000

// Ngày giờ VIỆT NAM của một thời điểm, dạng YYYY-MM-DD (Vercel chạy giờ quốc tế: 2h sáng VN vẫn là hôm trước).
export function ngayVNCua(luc) {
  return new Date(new Date(luc).getTime() + 7 * 3600e3).toISOString().slice(0, 10)
}
export const laThuBay = ngay => new Date(ngay + 'T00:00:00Z').getUTCDay() === 6

// Tên file backup: bản cũ (hằng tuần) là backup-<ngày>.json, bản mới (hằng đêm) là backup-<ngày>.json.gz
export const tenBackup = ngay => 'backup-' + ngay + '.json.gz'
export function ngayTrongTen(ten) {
  const m = /^backup-(\d{4}-\d{2}-\d{2})\.json(\.gz)?$/.exec(String(ten || ''))
  return m ? m[1] : null
}
const tuoi = (ngay, homNay) => Math.round((Date.parse(homNay) - Date.parse(ngay)) / NGAY)

// Giữ trên Supabase: 14 đêm gần nhất + bản thứ Bảy (và mọi bản .json hằng tuần cũ) trong 8 tuần.
export function conGiuSupabase(ten, homNay) {
  const ngay = ngayTrongTen(ten)
  if (!ngay) return true                         // file lạ: không đụng
  const t = tuoi(ngay, homNay)
  return t <= 14 || (t <= 56 && (laThuBay(ngay) || !ten.endsWith('.gz')))
}
// Giữ trên Google Drive: 30 đêm gần nhất + bản ngày 01 hằng tháng trong 24 tháng.
export function conGiuDrive(ten, homNay) {
  const ngay = ngayTrongTen(ten)
  if (!ngay) return true
  const t = tuoi(ngay, homNay)
  return t <= 30 || (ngay.endsWith('-01') && t <= 731)
}

// File trong kho (bucket) → tên phẳng trên Drive và ngược lại. Đường dẫn trong kho chỉ dùng chữ, số, - _ . / nên '~' không trùng.
export const tenTepDrive = (bucket, path) => bucket + '~' + String(path).replace(/\//g, '~')
export function tachTenTep(ten) {
  const [bucket, ...con] = String(ten).split('~')
  return con.length ? { bucket, path: con.join('/') } : null
}

// Khoá chính từng bảng đọc từ mô tả OpenAPI của PostgREST: { bang: ['id'] }. Dùng làm thứ tự lật trang.
export function khoaChinhTuSpec(definitions) {
  const ra = {}
  for (const [t, d] of Object.entries(definitions || {})) {
    ra[t] = Object.entries(d.properties || {}).filter(([, v]) => /<pk\/>/.test(v?.description || '')).map(([c]) => c)
  }
  return ra
}
// Khoá ngoại: { bang: Set(bảng cha) }
export function khoaNgoaiTuSpec(definitions) {
  const ra = {}
  for (const [t, d] of Object.entries(definitions || {})) {
    ra[t] = new Set()
    for (const v of Object.values(d.properties || {})) {
      const m = /<fk table='([^']+)'/.exec(v?.description || '')
      if (m && m[1] !== t) ra[t].add(m[1])
    }
  }
  return ra
}
// Thứ tự nạp: bảng cha trước bảng con. Vòng khoá ngoại thì nạp cuối cùng (bên nạp tự thử nhiều lượt).
export function thuTuNap(bang, khoaNgoai) {
  const ra = [], xong = new Set()
  let con = [...bang]
  while (con.length) {
    let duoc = con.filter(t => [...(khoaNgoai[t] || [])].every(c => xong.has(c) || !con.includes(c)))
    if (!duoc.length) duoc = [...con]
    for (const t of duoc) { xong.add(t); ra.push(t) }
    con = con.filter(t => !xong.has(t))
  }
  return ra
}

// So hai dòng: bằng nhau về nội dung (jsonb không phụ thuộc thứ tự khoá, giờ không phụ thuộc cách viết múi giờ).
const chuan = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x))
export function oKhac(a, b) {
  return Object.keys(a).filter(c => {
    if (!(c in b)) return true
    if (chuan(a[c]) === chuan(b[c])) return false
    return !(typeof a[c] === 'string' && typeof b[c] === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(a[c]) && Date.parse(a[c]) === Date.parse(b[c]))
  })
}
