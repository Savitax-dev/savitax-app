// Phân hệ Pháp lý — xuất PDF (GĐ 3): ?dot=so|thue|ban_giao [&ma=MÃ (một file .pdf)]. Cả bộ: .zip gồm từng PDF + "00. Bo trinh ky (gop)
// .pdf" (gộp đúng thứ tự in). Dựng Word bằng lib/phaply/xuatBo.js (giống nút Word) rồi đổi PDF ở VPS (lib/phaply/pdf.js).
// Dịch vụ PDF lỗi / chưa cấu hình → báo rõ, nút Word vẫn dùng được (PDF không chặn quy trình).
import PizZip from 'pizzip'
import { requirePhapLy, xemDuoc, loi } from '@/lib/phaply/quyen'
import { COT_HO_SO, ghiNhatKy } from '@/lib/phaply/hoSoMayChu'
// tờ dùng mẫu SỬA TRÊN APP thì ghi kèm số phiên bản vào nhật ký (biết hồ sơ đã nộp theo bản mẫu nào)
const banMau = files => { const x = files.filter(f => f.ban); return x.length ? ' · mẫu sửa trên app: ' + x.map(f => f.ma + ' bản ' + f.ban).join(', ') : '' }
import { dungBoWord, LOAI_CO_MAU, tenFile } from '@/lib/phaply/xuatBo'
import { bienThe, coBo, tenBo } from '@/lib/phaply/boHoSo'
import { coPdf, doiPdf, gopPdf } from '@/lib/phaply/pdf'

export const maxDuration = 60
const TEN_DOT = { so: 'Ho so thanh lap', thue: 'Ho so phap ly ban dau', ban_giao: 'Ban giao' }
const taiVe = (buf, ten, kieu) => new Response(buf, { headers: {
  'Content-Type': kieu, 'Cache-Control': 'no-store',
  'Content-Disposition': `attachment; filename="${ten.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(ten)}`,
} })

export async function GET(request, { params }) {
  const auth = await requirePhapLy()
  if (!auth.ok) return loi(auth.status, auth.error)
  const { id } = await params
  const { data: hs } = await auth.admin.from('legal_cases').select(COT_HO_SO).eq('id', id).maybeSingle()
  if (!hs || hs.is_deleted || !xemDuoc(auth, hs)) return loi(404, 'Không tìm thấy hồ sơ')
  if (!coPdf()) return loi(400, 'Chưa cấu hình dịch vụ PDF — dùng nút Word')
  const u = new URL(request.url).searchParams
  const dot = u.get('dot'), ma = u.get('ma')
  const bt = bienThe(hs.procedure_code, hs.entity_type)
  if (!coBo(bt, dot)) return loi(400, 'Thủ tục này không có bộ hồ sơ ' + dot)
  if (!LOAI_CO_MAU.includes(hs.entity_type)) return loi(400, 'Chưa có mẫu cho loại hình này')
  const laHuongDan = ma === 'HUONG_DAN' && dot !== 'ban_giao'   // tờ hướng dẫn in ký riêng (18/11/2026)
  try {
    const { files, huongDan, dauVao } = await dungBoWord(auth.admin, hs, dot, { ma })
    // tải lẻ một tờ: không thuộc bộ / loại hình, hoặc không đúng trường hợp (dieuKien) → 404
    if (ma && !laHuongDan && !files.length) return loi(404, 'Mẫu này không có trong bộ hồ sơ của hồ sơ này')
    // tờ hướng dẫn in ký: PDF riêng, KHÔNG gộp vào bộ trình ký (bộ gộp là thứ khách in ra ký)
    const kemHd = huongDan && (!ma || laHuongDan)
    const ds = await doiPdf(kemHd ? [huongDan, ...files] : files)
    const hd = kemHd ? ds[0] : null, pdfs = kemHd ? ds.slice(1) : ds
    await ghiNhatKy(auth.admin, id, 'edit', null, null, auth.caller.staffId, `Xuất PDF: ${ma || 'cả bộ'} (${tenBo(bt, dot).toLowerCase()})` + banMau(files))
    const goc = tenFile(`${hs.code} ${dauVao.cty.ten || hs.title || ''}`)
    if (laHuongDan) return taiVe(hd.buf, `${goc} - ${hd.ten}`, 'application/pdf')
    if (ma) return taiVe(pdfs[0].buf, `${goc} - ${pdfs[0].ten}`, 'application/pdf')
    const zip = new PizZip()
    zip.file('00. Bo trinh ky (gop).pdf', await gopPdf(pdfs.map(p => p.buf)))
    if (hd) zip.file(hd.ten, hd.buf)
    for (const p of pdfs) zip.file(p.ten, p.buf)
    return taiVe(zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }), `${goc} - ${tenFile(tenBo(bt, dot).split(' — ')[0] + (tenBo(bt, dot).includes(' — ') ? ' - ' + tenBo(bt, dot).split(' — ')[1] : ''))} (PDF).zip`, 'application/zip')
  } catch (e) { return loi(502, e.message) }
}
