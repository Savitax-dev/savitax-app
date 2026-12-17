// Đọc trang "Tra cứu > Thông tin nghĩa vụ" của cổng thuế cũ (thuedientu.gdt.gov.vn) — mục Nợ thuế.
//
// Trang này mở từ dichvucong → Dịch vụ khác → Tra cứu → Thông tin nghĩa vụ, nhưng thật ra nằm ở
// cổng cũ, khung dse_* đời cũ: KHÔNG có JSON, phải bóc HTML. Mẫu thật lấy bằng DevTools 30/10/2026.
// Luồng gọi (dựng ở app/api/admin/tokhai/sync-ext/route.js):
//   1. GET  dichvucong /tthc/dich-vu-khac                       → mã bảo vệ (csrf)
//   2. POST dichvucong /tthc/sso/redirect-to-service?module=360106 → trả THẲNG một địa chỉ (text)
//                                                   https://thuedientu…/etaxnnt/?vnconnect=SSOTHUE&code=…
//   3. GET  địa chỉ đó → 302 sang corpJumpProc, mã phiên cổng cũ (dse_sessionId) CHỈ nằm trong
//      địa chỉ chuyển hướng ⇒ phải để tiện ích ĐI THEO chuyển hướng (cờ theoChuyenHuong, tiện ích
//      bản 1.3). Trang đích là form tự submit có dse_sessionId.
//   4. POST corpUserLoginProc / startSSO_TTHC           (form của bước 3)
//   5. POST corporateHomeProc / startTTHC               (dse_pageId đọc trong trang bước 4)
//   6. POST corpQueryNVTProc / start                    (form bước 5, ĐỔI operationName như JS cổng)
//   7. POST form corpQueryNVTFrom + nextEventName=query  → trang có 2 bảng bên dưới
//
// Bảng Mục I — tổng theo TIỂU MỤC (loại thuế): phải nộp, đã nộp, CÒN PHẢI NỘP, NỘP THỪA…
// Bảng Mục II — từng KHOẢN: kỳ thuế, số tiền, hạn nộp; chia nhóm bằng các dòng tiêu đề
//   A. CÁC KHOẢN CÒN PHẢI NỘP (I. thuế, tiền phạt · II. tiền chậm nộp · III. thu khác · IV. chờ xử lý)
//   B. CÁC KHOẢN THUẾ ĐÃ NỘP · C. CÁC KHOẢN THUẾ CÒN ĐƯỢC HOÀN
//
// ⚠ GIA HẠN: mẫu 30/10/2026 không có khoản gia hạn nào nên CHƯA biết cổng ghi ở cột nào. Tạm dò
// chữ "gia hạn" trên CẢ dòng của khoản đó. Có mẫu thật thì siết lại cho đúng cột.

const BASE_ETAX = 'https://thuedientu.gdt.gov.vn/etaxnnt/'

// ── Chữ ─────────────────────────────────────────────────────────────────────
export function boThe(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

// '152,084,805' → 152084805 ; '' → 0. Số âm có thể dạng '-1,000' hoặc '(1,000)'.
export function docSo(s) {
  const t = String(s || '').trim()
  if (!t) return 0
  const am = /^\(.*\)$/.test(t) || t.startsWith('-')
  const n = Number(t.replace(/[^\d]/g, ''))
  return Number.isFinite(n) ? (am ? -n : n) : 0
}

// '04/05/2026' → '2026-05-04'
export function docNgay(s) {
  const m = String(s || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null
}

// '1701 - Thuế GTGT…' → { ma: '1701', ten: 'Thuế GTGT…' }
function tachTieuMuc(s) {
  const m = String(s || '').match(/^(\d{4})\s*-\s*(.*)$/)
  return m ? { ma: m[1], ten: m[2].trim() } : { ma: '', ten: String(s || '').trim() }
}

const cacDong = html => [...String(html || '').matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(m => m[1])
const cacO = tr => [...tr.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/gi)].map(m => ({ thuocTinh: m[1], chu: boThe(m[2]) }))

// ── Form ẩn của khung dse_* ─────────────────────────────────────────────────
// Lấy mọi <input name=… value=…> trong form (theo id/name), mặc định form đầu tiên.
export function docTruongAn(html, tenForm = null) {
  let khoi = String(html || '')
  if (tenForm) {
    const m = khoi.match(new RegExp(`<form[^>]*(?:id|name)=["']${tenForm}["'][^>]*>([\\s\\S]*?)</form>`, 'i'))
    if (!m) return null
    khoi = m[1]
  } else {
    const m = khoi.match(/<form[^>]*>([\s\S]*?)<\/form>/i)
    if (!m) return null
    khoi = m[1]
  }
  const ra = {}
  for (const [the] of khoi.matchAll(/<input[^>]*>/gi)) {
    const ten = the.match(/name=["']([^"']+)["']/i)?.[1]
    if (!ten) continue
    // Ô tick / ô chọn chưa tick thì trình duyệt KHÔNG gửi.
    if (/type=["']?(checkbox|radio)/i.test(the) && !/\bchecked\b/i.test(the)) continue
    if (/type=["']?(button|submit|reset|image)/i.test(the)) continue
    ra[ten] = the.match(/value=["']([^"']*)["']/i)?.[1] ?? ''
  }
  // Ô chọn <select> và <textarea>: trình duyệt gửi kèm khi bấm Tra cứu, nên app cũng phải gửi (17/12/2026: 4 công ty đầu
  // tiên trên bản thật đều nhận "Không tìm thấy thông tin nghĩa vụ thuế" — bản gốc chỉ gửi các ô <input>).
  for (const [, thuocTinh, trong] of khoi.matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/gi)) {
    const ten = thuocTinh.match(/name=["']([^"']+)["']/i)?.[1]
    if (!ten || ten in ra) continue
    const cacO = [...trong.matchAll(/<option\b([^>]*)>([\s\S]*?)(?=<option\b|<\/option>|$)/gi)]
    const chon = cacO.find(o => /\bselected\b/i.test(o[1])) || cacO[0]
    if (!chon) { ra[ten] = ''; continue }
    ra[ten] = chon[1].match(/value=["']([^"']*)["']/i)?.[1] ?? boThe(chon[2])
  }
  for (const [, thuocTinh, trong] of khoi.matchAll(/<textarea\b([^>]*)>([\s\S]*?)<\/textarea>/gi)) {
    const ten = thuocTinh.match(/name=["']([^"']+)["']/i)?.[1]
    if (ten && !(ten in ra)) ra[ten] = boThe(trong)
  }
  return ra
}

// TÊN các ô của một form (không kèm giá trị) + ô chọn có những lựa chọn nào — để chẩn đoán khi cổng trả "không tìm thấy".
export function tenTruongForm(html, tenForm) {
  const m = String(html || '').match(new RegExp(`<form[^>]*(?:id|name)=["']${tenForm}["'][^>]*>([\\s\\S]*?)</form>`, 'i'))
  if (!m) return null
  const khoi = m[1]
  const o = [...khoi.matchAll(/<(input|select|textarea)\b([^>]*)>/gi)].map(([, loai, tt]) => {
    const ten = tt.match(/name=["']([^"']+)["']/i)?.[1] || tt.match(/id=["']([^"']+)["']/i)?.[1] || '?'
    const kieu = loai.toLowerCase() === 'input' ? (tt.match(/type=["']?(\w+)/i)?.[1] || 'text') : loai.toLowerCase()
    const coGiaTri = /value=["'][^"']+["']/i.test(tt)
    return `${ten}:${kieu}${coGiaTri ? '' : ':trong'}`
  })
  const nut = [...khoi.matchAll(/onclick=["']([^"']{0,120})/gi)].map(x => x[1].replace(/\s+/g, ' ')).slice(0, 4)
  return { o: o.slice(0, 40), nut }
}

export const docMaPhienEtax = html =>
  String(html || '').match(/name=["']dse_sessionId["']\s+value=["']([^"']+)["']/i)?.[1]
  || String(html || '').match(/dse_sessionId=([A-Za-z0-9_-]+)/)?.[1] || null

// Trang sau đăng nhập SSO không có form gọn — JS gọi goProc('corporateHomeProc','startTTHC') với
// dse_pageId nằm rải trong các địa chỉ trong trang.
export const docPageId = html => String(html || '').match(/dse_pageId["']?\s*(?:value=["']|=)(\d+)/)?.[1] || null

// ── Yêu cầu tới cổng cũ ─────────────────────────────────────────────────────
export function yeuCauFormEtax(truong) {
  return {
    url: BASE_ETAX + 'Request', method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Origin: 'https://thuedientu.gdt.gov.vn',
      Referer: BASE_ETAX + 'Request',
    },
    body: new URLSearchParams(truong).toString(),
  }
}

export const laDiaChiEtax = u => typeof u === 'string' && u.startsWith(BASE_ETAX)

// ── Đọc 2 bảng ──────────────────────────────────────────────────────────────
// Trang cổng có thể viết chữ có dấu bằng thực thể HTML (M&#7909;c) hoặc chữ tách dấu — đổi hết về chữ thường dùng
// (NFC) trước khi dò mốc. Chỉ đổi thực thể SỐ và &nbsp;: không đụng &lt; &gt; &amp; để khỏi làm hỏng thẻ.
const chuanTrang = html => String(html || '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&nbsp;/g, ' ')
  .normalize('NFC')

// Khi KHÔNG đọc được bảng: tóm tắt trang để biết cổng trả cái gì (17/12/2026: 4 công ty đầu tiên trên bản thật đều hỏng ở
// bước cuối mà dòng lỗi chỉ giữ được 300 ký tự đầu — toàn khai báo DOCTYPE, không đoán được gì).
export function chanDoanTrang(html) {
  const t = chuanTrang(html)
  const chu = boThe(t.replace(/<(script|style|head)\b[\s\S]*?<\/\1>/gi, ' '))
  const quanh = tu => { const i = chu.search(tu); return i < 0 ? null : chu.slice(Math.max(0, i - 40), i + 160) }
  return {
    tieuDe: boThe(t.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || ''),
    dai: t.length, soBang: (t.match(/<table\b/gi) || []).length, soDong: (t.match(/<tr\b/gi) || []).length,
    coForm: /corpQueryNVTFrom/.test(t), coBangKetQua: /allResultTableBody/.test(t),
    quanhMuc: quanh(/m[ụu]c\s+I\b/i), quanhLoi: quanh(/lỗi|không tìm thấy|hết phiên|không có dữ liệu|chưa được phân quyền|thông báo/i),
    dauTrang: chu.slice(0, 160),
    form: tenTruongForm(t, 'corpQueryNVTFrom'),
  }
}

export function docNghiaVuThue(html) {
  const t = chuanTrang(html)
  const iMuc1 = t.search(/M[ụu]c\s+I\s*[:.\-–]/i)
  let iMuc2 = t.search(/M[ụu]c\s+II\s*[:.\-–]/i)
  // BỐ CỤC MỚI của cổng (anh chụp 17/12/2026, ca một công ty không nợ): KHÔNG còn "Mục I / Mục II" — chỉ MỘT bảng dưới dòng
  // "Các khoản còn phải nộp, nộp thừa, còn được hoàn đã được ghi nhận trong hệ thống ứng dụng quản lý thuế", cột y như Mục II
  // cũ (STT · Thứ tự thanh toán · Cơ quan thu · Loại nghĩa vụ · Số tham chiếu · ID khoản phải nộp · … · Tiểu mục · Số tiền …),
  // chia nhóm A / I–IV / B / C bằng dòng tiêu đề. Không có bảng tổng theo tiểu mục → tự cộng từ các khoản (muc1Suy).
  let boCucMoi = false
  if (!(iMuc1 >= 0 && iMuc2 > iMuc1)) {
    const iMoi = t.search(/Các khoản còn phải nộp,\s*nộp thừa/i)
    const iA = t.search(/A\.\s*CÁC KHOẢN CÒN PHẢI NỘP/i)
    if (iMoi >= 0 && iA > iMoi) { boCucMoi = true; iMuc2 = iMoi }
  }
  // Cổng trả "Không tìm thấy thông tin nghĩa vụ thuế" ngay trên ĐÚNG trang tra cứu (có form corpQueryNVTFrom): công ty chưa có
  // khoản nào trên hệ thống (gặp ở công ty mới lập) → kết quả HỢP LỆ, không nợ. Xác nhận 17/12/2026: cùng lượt, cùng mã, công ty
  // khác ra đủ bảng — tức câu này là câu trả lời thật của cổng chứ không phải app hỏi thiếu.
  const khongCoDuLieu = !boCucMoi && !(iMuc1 >= 0 && iMuc2 > iMuc1)
    && /corpQueryNVTFrom/.test(t) && /Không tìm thấy thông tin nghĩa vụ thuế/i.test(boThe(t.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')))
  const ra = { docDuoc: khongCoDuLieu || boCucMoi || (iMuc1 >= 0 && iMuc2 > iMuc1), boCucMoi, khongCoDuLieu, mst: null, muc1: [], muc2: [] }
  // Thẻ <input … id/name="mst" … value="…"> — nhận cả khi value đứng TRƯỚC id/name (cổng đổi thứ tự thuộc tính là mất
  // phép đối chiếu MST nếu chỉ dò một chiều).
  const theMst = (t.match(/<input\b[^>]*\b(?:id|name)=["']mst["'][^>]*>/i) || [])[0] || ''
  ra.mst = theMst.match(/\bvalue=["'](\d{10}(?:-\d{3})?)["']/i)?.[1] || null
  if (!ra.docDuoc || khongCoDuLieu) return ra

  // Mục I: mỗi dòng 17 ô, ô đầu là số thứ tự.
  for (const tr of (boCucMoi ? [] : cacDong(t.slice(iMuc1, iMuc2)))) {
    const o = cacO(tr).map(x => x.chu)
    if (o.length < 17 || !/^\d+$/.test(o[0])) continue
    const tm = tachTieuMuc(o[3])
    ra.muc1.push({
      coQuanThu: o[1], chuong: o[2], maTieuMuc: tm.ma, tenTieuMuc: tm.ten, loaiTien: o[4],
      phaiNop: docSo(o[5]), phaiNopTruyThu: docSo(o[6]), daNop: docSo(o[7]),
      conPhaiNop: docSo(o[8]), nopThua: docSo(o[9]), mienGiam: docSo(o[10]), xoaNo: docSo(o[11]),
      duocHoan: docSo(o[12]), daHoan: docSo(o[15]), conDuocHoan: docSo(o[16]),
    })
  }

  // Mục II: dòng tiêu đề (1 ô colspan) đổi nhóm; dòng dữ liệu có ô đầu là số thứ tự.
  let phan = '', nhom = ''
  for (const tr of cacDong(t.slice(iMuc2))) {
    const o = cacO(tr)
    if (o.length === 1 && /colspan/i.test(o[0].thuocTinh)) {
      const chu = o[0].chu
      const mPhan = chu.match(/^([ABC])\.\s/)
      if (mPhan) { phan = mPhan[1]; nhom = ''; continue }
      const mNhom = chu.match(/^(I{1,3}|IV)\.\s/)
      if (mNhom) nhom = mNhom[1]
      continue
    }
    const c = o.map(x => x.chu)
    if (c.length < 16 || !/^\d+$/.test(c[0]) || !phan) continue
    const tm = tachTieuMuc(c[9])
    const conLai = c.slice(16).filter(Boolean)
    ra.muc2.push({
      phan, nhom,
      loaiNghiaVu: c[3], soThamChieu: c[4], idKhoan: c[5], soQuyetDinh: c[6],
      kyThue: c[7], ngayQuyetDinh: docNgay(c[8]),
      maTieuMuc: tm.ma, tenTieuMuc: tm.ten,
      soTien: docSo(c[10]), loaiTien: c[11], chuong: c[12], dbhc: c[13],
      hanNop: docNgay(c[14]), daNopNHTM: docSo(c[15]),
      ghiChu: conLai.join(' · '),
      giaHan: /gia\s*hạn/i.test(c.join(' ')),
    })
  }
  // Bố cục mới không có bảng tổng → cộng theo tiểu mục từ chính các khoản: còn phải nộp = Σ phần A, nộp thừa = Σ phần B.
  if (boCucMoi) {
    const theo = new Map()
    for (const k of ra.muc2) {
      if (k.phan !== 'A' && k.phan !== 'B') continue
      const o = theo.get(k.maTieuMuc) || { maTieuMuc: k.maTieuMuc, tenTieuMuc: k.tenTieuMuc, loaiTien: k.loaiTien, conPhaiNop: 0, nopThua: 0, suy: true }
      if (k.phan === 'A') o.conPhaiNop += k.soTien; else o.nopThua += k.soTien
      theo.set(k.maTieuMuc, o)
    }
    ra.muc1 = [...theo.values()]
  }
  return ra
}

// Gom cho màn hình: tổng còn phải nộp / nộp thừa (Mục I) và các khoản còn phải nộp (Mục II, phần A).
export function tomTatNo(kq, homNayISO) {
  const tongConPhaiNop = kq.muc1.reduce((t, r) => t + Math.max(0, r.conPhaiNop), 0)
  const tongNopThua = kq.muc1.reduce((t, r) => t + Math.max(0, r.nopThua), 0)
  const khoan = kq.muc2.filter(r => r.phan === 'A')
  const quaHan = khoan.filter(r => !r.giaHan && r.hanNop && r.hanNop < homNayISO)
  return {
    tongConPhaiNop, tongNopThua,
    soKhoanConNo: khoan.length,
    // Trừ phần đã nộp tại ngân hàng (chờ hạch toán) — không phải nợ.
    tongQuaHan: quaHan.reduce((t, r) => t + Math.max(0, r.soTien - (r.daNopNHTM || 0)), 0),
    coGiaHan: kq.muc2.some(r => r.giaHan),
  }
}
