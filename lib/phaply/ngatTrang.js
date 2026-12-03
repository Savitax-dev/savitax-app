// Phân hệ Pháp lý — KIỂM NGẮT TRANG một bản PDF (đổi ở VPS — đúng máy in bản phòng pháp lý tải về). Dùng chung:
// scripts/test-phaply-ngat-trang.mjs (bộ kiểm toàn bộ mẫu) và nút "Xem PDF / Duyệt" ở trang Mẫu Word (app/api/admin/phaply/mau-word).
//   trang KHÔNG phải trang cuối mà phần chữ kết thúc quá cao (trống phía dưới > NGUONG) = ngắt trang bất thường (lỗi);
//   cả KHỐI CHỮ KÝ không đủ chỗ nên sang trang sau là ĐÚNG (không được tách đôi chữ ký) → chỉ nhắc;
//   trang trắng = lỗi.
export const NGUONG = 0.22
export const KY = /ngày.{0,12}tháng|NGƯỜI (ĐẠI DIỆN|TRỰC TIẾP|NỘP)|CHỦ SỞ HỮU|CHỦ TỊCH|THÀNH VIÊN|Thành viên|\(Ký/i

// buf: Buffer / Uint8Array PDF → { soTrang, loi: [chuỗi], nhac: [chuỗi] }
export async function kiemNgatTrang(buf) {
  // nạp sẵn bộ xử lý (worker) và gắn globalThis.pdfjsWorker: chạy trong máy chủ Next (đã đóng gói) pdf.js không tự tìm được file
  // pdf.worker.mjs → báo "Setting up fake worker failed"
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.mjs')])
  globalThis.pdfjsWorker ??= worker
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: false, isEvalSupported: false }).promise
  const loi = [], nhac = []
  for (let n = 1; n <= doc.numPages; n++) {
    const tr = await doc.getPage(n)
    const [, , , cao] = tr.view
    const nd = await tr.getTextContent()
    const ys = nd.items.filter(it => String(it.str || '').trim()).map(it => it.transform[5])
    if (!ys.length) { loi.push(`trang ${n} TRẮNG`); continue }
    if (n === doc.numPages) continue
    const trong = Math.min(...ys) / cao          // tọa độ PDF tính từ đáy trang
    if (trong <= NGUONG) continue
    const sau = await (await doc.getPage(n + 1)).getTextContent()
    const dau = sau.items.filter(it => String(it.str || '').trim()).sort((a, b) => b.transform[5] - a.transform[5]).slice(0, 3).map(it => it.str).join(' ')
    if (KY.test(dau)) nhac.push(`trang ${n} trống ${Math.round(trong * 100)}% (khối chữ ký sang trang ${n + 1})`)
    else loi.push(`trang ${n} trống ${Math.round(trong * 100)}% phía dưới`)
  }
  const soTrang = doc.numPages
  await doc.destroy()
  return { soTrang, loi, nhac }
}
