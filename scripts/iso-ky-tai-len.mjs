// Đóng chữ ký Giám đốc + dấu công ty vào ô PHÊ DUYỆT (trang bìa) của 11 PDF quy trình ISO V3 + Sổ tay V3 (cả hai đều có ô ký), rồi tải lên
// bucket RIÊNG `iso` của Supabase (không public). Trang "📘 Quy trình ISO" đọc PDF qua route /api/admin/iso/pdf (phải đăng nhập).
//   node --env-file=.env.local scripts/iso-ky-tai-len.mjs <anh-chu-ky-dau.png> [thư mục Quy Trinh v3]           ← chỉ ký, ghi ra thư mục tạm để xem
//   node --env-file=.env.local scripts/iso-ky-tai-len.mjs <anh-chu-ky-dau.png> [thư mục] --tai-len              ← ký + tải lên
// ⚠ Ảnh chữ ký + dấu KHÔNG được đưa vào git (anh chốt 06/12/2026) — truyền đường dẫn file khi chạy. Ô SOẠN THẢO / KIỂM TRA để trống.
// Sau khi ký: cắt phông bằng PyMuPDF (python + pymupdf trên máy chạy script) — Word nhúng NGUYÊN phông Segoe UI Emoji (~4 MB)
// chỉ vì vài biểu tượng ở tiêu đề khung ghi chú → file 4,2 MB, quá giới hạn trả về 4,5 MB của Vercel khi đóng dấu chìm. Cắt xong ~0,4 MB.
// Vị trí ô lấy từ chữ trên trang bìa (pdfjs): cột của chữ "PHÊ DUYỆT", từ dòng tên "Đinh Thị Huyền" lên tới dòng "Giám đốc".
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { PDFDocument } from 'pdf-lib'
import { createClient } from '@supabase/supabase-js'
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { execFileSync } from 'child_process'

const args = process.argv.slice(2)
const taiLen = args.includes('--tai-len')
const [anhKy, goc = 'D:\\Savitax ISO 9001-2015\\Quy Trinh v3'] = args.filter(a => !a.startsWith('--'))
if (!anhKy) { console.error('Thiếu đường dẫn ảnh chữ ký + dấu (PNG nền trong).'); process.exit(1) }
const BUCKET = 'iso'

async function oPheDuyet(bytes) {
  const doc = await getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, verbosity: 0 }).promise
  const pg = await doc.getPage(1)
  const items = (await pg.getTextContent()).items
  const nhan = items.find(i => i.str.trim() === 'PHÊ DUYỆT')
  if (!nhan) return null
  const x0 = nhan.transform[4], xc = x0 + nhan.width / 2
  const chucVu = items.find(i => /Giám đốc/.test(i.str) && Math.abs(i.transform[4] + i.width / 2 - xc) < 30 && i.transform[5] < nhan.transform[5])
  // Dòng ký tên: tên Giám đốc (anh điền vào Word 06/12/2026) — file cũ còn dòng chấm thì nhận dòng chấm
  const cham = items.filter(i => /^(\.{10,}|Đinh Thị Huyền)$/.test(i.str.trim()) && Math.abs(i.transform[4] + i.width / 2 - xc) < 40)
    .sort((a, b) => b.transform[5] - a.transform[5])[0]
  if (!chucVu || !cham) return null
  await doc.destroy()
  return { xc: cham.transform[4] + cham.width / 2, duoi: cham.transform[5] + 4, tren: chucVu.transform[5] - 4 }
}

async function kyTep(bytes, png) {
  const o = await oPheDuyet(bytes)
  if (!o) throw new Error('không tìm thấy ô PHÊ DUYỆT trên trang bìa')
  const pdf = await PDFDocument.load(bytes)
  const anh = await pdf.embedPng(png)
  // Vừa ô ký: cao tối đa từ dòng tên tới "Giám đốc", rộng tối đa 140pt (cột rộng ~155pt — nét chữ ký không được tràn khung bảng)
  const day = o.duoi + 7   // đáy ảnh nằm TRÊN dòng tên — dấu không che tên Giám đốc
  let cao = Math.min(o.tren - day + 2, 78), rong = cao * anh.width / anh.height
  if (rong > 140) { rong = 140; cao = rong * anh.height / anh.width }
  pdf.getPage(0).drawImage(anh, { x: o.xc - rong / 2, y: day, width: rong, height: cao })
  return { bytes: await pdf.save(), o }
}

const png = readFileSync(anhKy)
const tep = readdirSync(goc).filter(f => /\.pdf$/i.test(f) && (/^SVT\.QT\.\d+\./i.test(f) || /^So_Tay_ISO_9001_Savitax V3\.pdf$/i.test(f))).sort()
const qt = tep.filter(f => /^SVT\.QT/i.test(f))
if (qt.length !== 11) throw new Error('Bộ Savitax phải có 11 PDF quy trình, thư mục này có ' + qt.length)

const ra = join(tmpdir(), 'iso-da-ky'); mkdirSync(ra, { recursive: true })
const sb = taiLen ? createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }) : null
if (sb) {
  const { data: bks } = await sb.storage.listBuckets()
  if (!bks?.some(b => b.name === BUCKET)) {
    const { error } = await sb.storage.createBucket(BUCKET, { public: false })
    if (error) throw error
    console.log('Đã tạo bucket riêng', BUCKET)
  }
}

for (const f of tep) {
  const ma = (f.match(/^SVT\.(QT\.\d+)\./i) || [])[1]?.toUpperCase() || 'SO-TAY'
  const goc1 = readFileSync(join(goc, f))
  const k = await kyTep(goc1, png)
  const ten = ma.replace('.', '-') + '.pdf'
  writeFileSync(join(ra, ten), k.bytes)
  execFileSync('python', ['-I', '-W', 'ignore', '-c',
    'import pymupdf,sys; d=pymupdf.open(sys.argv[1]); d.subset_fonts(); d.ez_save(sys.argv[2])', join(ra, ten), join(ra, 'gon-' + ten)])
  const bytes = readFileSync(join(ra, 'gon-' + ten))
  const ghiChu = `ký tại x=${k.o.xc.toFixed(0)} y=${k.o.duoi.toFixed(0)}–${k.o.tren.toFixed(0)}`
  if (sb) {
    const { error } = await sb.storage.from(BUCKET).upload(ten, bytes, { contentType: 'application/pdf', upsert: true })
    if (error) throw new Error(ten + ': ' + error.message)
  }
  console.log(ma.padEnd(7), (bytes.length / 1048576).toFixed(1) + ' MB', ghiChu, sb ? '→ đã tải lên' : '')
}
console.log('Bản đã ký để xem:', ra)
