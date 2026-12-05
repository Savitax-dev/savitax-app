// Chụp một khối HTML thành ảnh PNG bằng html2canvas — DÙNG CHUNG cho mọi ảnh gửi Zalo (mẫu nhắc chứng từ, Báo cáo KH).
//
// ⚠ Vì sao không gọi html2canvas thẳng (05/12/2026, anh báo "ảnh trên app chuẩn, chép gửi Zalo lệch dòng"):
// html2canvas đo đường chân chữ (baseline) bằng một <div> ẩn gắn vào body, trong đó có <span> chữ mẫu + <img> 1×1
// `vertical-align: baseline`, rồi lấy baseline = img.offsetTop − span.offsetTop. Tailwind v4 (preflight) đặt
// `img { display: block }` → ảnh mẫu rơi xuống dòng riêng → baseline đo ra bằng cả một dòng chữ → MỌI chữ trên ảnh vẽ
// thấp xuống (chữ trong ô tròn / thẻ bị lệch dưới, tiêu đề chạm khung). Ở đây trả ảnh mẫu đó về `inline` trong lúc chụp.
const ANH_MAU = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7' // SMALL_IMAGE của html2canvas

export async function chupAnhPng(el, tuyChon) {
  if (document.fonts?.ready) await document.fonts.ready
  const { default: html2canvas } = await import('html2canvas')
  const vaLoi = document.createElement('style')
  vaLoi.textContent = `img[src="${ANH_MAU}"]{display:inline !important}`
  document.head.appendChild(vaLoi)
  let cv
  try {
    cv = await html2canvas(el, { scale: 1, logging: false, ...tuyChon })
  } finally {
    vaLoi.remove()
  }
  return new Promise((ok, hong) => cv.toBlob(b => (b ? ok(b) : hong(new Error('Không dựng được ảnh'))), 'image/png'))
}
