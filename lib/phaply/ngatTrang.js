// Phân hệ Pháp lý — KIỂM NGẮT TRANG một bản PDF (đổi ở VPS — đúng máy in bản phòng pháp lý tải về). Dùng chung:
// scripts/test-phaply-ngat-trang.mjs (bộ kiểm toàn bộ mẫu) và nút "Xem PDF / Duyệt" ở trang Mẫu Word (app/api/admin/phaply/mau-word).
//   trang KHÔNG phải trang cuối mà phần chữ kết thúc quá cao (trống phía dưới > NGUONG) = ngắt trang bất thường (lỗi);
//   KHỐI CHỮ KÝ đứng MỘT MÌNH đầu trang = lỗi (phòng pháp lý 06/12/2026: chữ ký sang trang phải kéo theo vài dòng cuối của đoạn
//   trên — bộ dựng khung.js tự giữ); chữ ký sang trang CÓ kèm dòng cuối của đoạn trên là ĐÚNG, dù trang trước còn trống;
//   trang trắng = lỗi.
export const NGUONG = 0.22
export const KY = /ngày.{0,12}tháng|NGƯỜI (ĐẠI DIỆN|TRỰC TIẾP|NỘP)|CHỦ SỞ HỮU|CHỦ TỊCH|THÀNH VIÊN|Thành viên|\(Ký/i
// dòng ĐẦU trang là tiêu đề chỗ ký (chữ in hoa / "(Ký…" / dòng "…, ngày … tháng … năm …") → chữ ký đang đứng một mình
export const KY_DAU = /^\s*(\(Ký|NGƯỜI |CHỦ TỊCH|CHỦ SỞ HỮU|THÀNH VIÊN|CỔ ĐÔNG|GIÁM ĐỐC|TỔNG GIÁM ĐỐC|BÊN |ĐẠI DIỆN|TM\.|THƯ KÝ|CHỦ TỌA|CHỦ HỘ|NGƯỜI$)|^[^a-zà-ỹ]{0,40}ngày\s*[.…\d\s]*tháng\s*[.…\d\s]*năm/

// các dòng chữ của một trang, từ trên xuống: [{ y, chu }]
function dongCua(nd) {
  const theoY = new Map()
  for (const it of nd.items) {
    if (!String(it.str || '').trim()) continue
    const y = Math.round(it.transform[5])
    const k = [...theoY.keys()].find(v => Math.abs(v - y) <= 2) ?? y
    theoY.set(k, [...(theoY.get(k) || []), it])
  }
  return [...theoY.entries()].sort((a, b) => b[0] - a[0]).map(([y, ds]) => ({ y, chu: ds.sort((a, b) => a.transform[4] - b.transform[4]).map(i => i.str).join(' ').trim() }))
}

// buf: Buffer / Uint8Array PDF → { soTrang, loi: [chuỗi], nhac: [chuỗi] }
export async function kiemNgatTrang(buf) {
  // nạp sẵn bộ xử lý (worker) và gắn globalThis.pdfjsWorker: chạy trong máy chủ Next (đã đóng gói) pdf.js không tự tìm được file
  // pdf.worker.mjs → báo "Setting up fake worker failed"
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.mjs')])
  globalThis.pdfjsWorker ??= worker
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: false, isEvalSupported: false }).promise
  const loi = [], nhac = []
  const trang = []
  for (let n = 1; n <= doc.numPages; n++) {
    const tr = await doc.getPage(n)
    trang.push({ cao: tr.view[3], dong: dongCua(await tr.getTextContent()) })
  }
  trang.forEach((t, k) => {
    const n = k + 1
    if (!t.dong.length) { loi.push(`trang ${n} TRẮNG`); return }
    // chữ ký đứng một mình đầu trang (không kèm dòng nào của đoạn trên)
    if (n > 1 && KY_DAU.test(t.dong[0].chu)) loi.push(`trang ${n} bắt đầu bằng khối chữ ký — chữ ký đứng một mình, không kèm dòng cuối của đoạn trên`)
    if (n === doc.numPages) return
    const trong = t.dong[t.dong.length - 1].y / t.cao          // tọa độ PDF tính từ đáy trang
    if (trong <= NGUONG) return
    // trang sau mở đầu bằng vài dòng cuối của đoạn trên rồi tới chữ ký → đúng quy tắc (không tính lỗi dù trang này còn trống)
    const sau = trang[k + 1].dong.slice(0, 14).map(d => d.chu).join(' ')
    if (KY.test(sau)) nhac.push(`trang ${n} trống ${Math.round(trong * 100)}% (chữ ký + dòng cuối đoạn trên sang trang ${n + 1})`)
    else loi.push(`trang ${n} trống ${Math.round(trong * 100)}% phía dưới`)
  })
  const soTrang = doc.numPages
  await doc.destroy()
  return { soTrang, loi, nhac }
}
