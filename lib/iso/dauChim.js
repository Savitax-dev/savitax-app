// Dấu chìm "người xem + giờ xem" lên MỌI trang PDF quy trình ISO trước khi gửi xuống trình duyệt (anh chốt 06/12/2026:
// chỉ xem trong app, không cho tải). Đóng ở MÁY CHỦ nên dù ai lấy được file từ trình duyệt, trên file vẫn có tên người đó.
// Phông Arimo (public/fonts, SIL OFL) cắt còn đúng các chữ cần (lib/catPhong.js) rồi nhúng nguyên — `subset: true` của
// pdf-lib 1.17 làm hỏng chữ có dấu (xem ghi chú ở lib/catPhong.js).
import fs from 'fs'
import path from 'path'
import { PDFDocument, rgb, degrees } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import { catPhong } from '@/lib/catPhong'

let _phong = null
const phongGoc = () => (_phong ||= new Uint8Array(fs.readFileSync(path.join(process.cwd(), 'public', 'fonts', 'Arimo-Regular.ttf'))))

export async function dongDauChim(bytes, dong) {
  const goc = phongGoc()
  const fk = fontkit.create(goc)
  const cap = new Map()
  for (const ch of new Set(dong.join(''))) { const g = fk.glyphForCodePoint(ch.codePointAt(0)); if (g?.id) cap.set(ch.codePointAt(0), g.id) }
  const pdf = await PDFDocument.load(bytes)
  pdf.registerFontkit(fontkit)
  const font = await pdf.embedFont(catPhong(goc, cap), { subset: false })
  const co = 15
  for (const trang of pdf.getPages()) {
    const { width: W, height: H } = trang.getSize()
    // 3 dải chéo 30° rải đều trang, chữ xám nhạt — đọc được nội dung, chụp màn hình vẫn thấy tên
    for (const [fx, fy] of [[0.12, 0.18], [0.2, 0.5], [0.28, 0.82]]) {
      dong.forEach((s, i) => {
        // dòng sau lùi xuống VUÔNG GÓC với chiều chữ nghiêng 30°
        trang.drawText(s, { x: W * fx + i * (co + 4) * 0.5, y: H * fy - i * (co + 4) * 0.866, size: i ? co - 3 : co, font, color: rgb(0.55, 0.12, 0.1), opacity: 0.13, rotate: degrees(30) })
      })
    }
  }
  return pdf.save()
}
