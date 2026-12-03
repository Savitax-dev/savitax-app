// Phân hệ Pháp lý — MẪU WORD SỬA TRÊN APP (sql/66, anh duyệt 03/12/2026).
//   Nhân viên pháp lý (manage_phaply) sửa mẫu thành BẢN NHÁP; TRƯỞNG PHÒNG (view_phaply_all_staff) duyệt mới áp dụng — duyệt chỉ qua
//   khi bản nháp qua đủ kiểm tra: dựng được, không thẻ lạ, điền đủ mọi bộ dữ liệu mẫu, và (có dịch vụ PDF) không ngắt trang bất thường.
//   Lịch sử: mỗi lần duyệt / quay lại = một phiên bản mới, bản trước thành 'cu'. "Về mẫu gốc" = không còn bản áp dụng → dùng mã nguồn.
// GET               → danh sách mẫu (danh mục) + trạng thái sửa + ô tự khai báo + quyền
// GET ?ma=X          → nguồn gốc, bản áp dụng, bản nháp, lịch sử, từ điển thẻ, bộ dữ liệu mẫu
// POST { action, … } → luu_nhap · bo_nhap · xem (dựng thử Word / PDF + kiểm) · duyet · quay_lai · ve_goc · luu_truong · an_truong
import { requirePhapLy, loi } from '@/lib/phaply/quyen'
import { DANH_MUC } from '@/lib/phaply/word/danhMuc'
import { THONG_TIN } from '@/lib/phaply/thongTin'
import { BO } from '@/lib/phaply/boHoSo'
import { chuanBiDuLieu } from '@/lib/phaply/word/duLieu'
import { kiemMau } from '@/lib/phaply/word/kiemMau'
import { tuDienThe } from '@/lib/phaply/word/tuDienThe'
import { docMauSua, xoaNho, nguonGoc } from '@/lib/phaply/mauWordMayChu'
import { coPdf, doiPdf } from '@/lib/phaply/pdf'
import { kiemNgatTrang } from '@/lib/phaply/ngatTrang'
import { DU_LIEU_GIA } from '@/scripts/phaply-du-lieu-gia.mjs'

export const maxDuration = 60

const quyen = a => ({ sua: a.q.sua || a.q.ca_phong || a.q.mau, duyet: a.q.ca_phong })
const mucCua = ma => DANH_MUC.find(m => m.ma === ma)
// bộ dữ liệu giả của một mẫu (như bộ kiểm scripts/test-phaply-word.mjs)
const boCua = m => [...new Set(m.loaiHinh.flatMap(l => [].concat(m.duLieuThu?.[l] || l)))].filter(k => DU_LIEU_GIA[k])
const thuTucCua = m => m.thuTuc || (m.dot === 'ban_giao' ? ['ban_giao'] : ['tlm'])

async function tenNv(admin, ids) {
  const ds = [...new Set(ids.filter(Boolean))]
  if (!ds.length) return new Map()
  const { data } = await admin.from('staff').select('id, full_name').in('id', ds)
  return new Map((data || []).map(s => [s.id, s.full_name]))
}

export async function GET(request) {
  const auth = await requirePhapLy()
  if (!auth.ok) return loi(auth.status, auth.error)
  const { admin } = auth
  const ma = new URL(request.url).searchParams.get('ma')
  const { data: rows, error } = await admin.from('legal_word_templates').select('id, ma, ban, trang_thai, ten, ghi_chu, kiem, created_by, created_at, updated_at, duyet_boi, duyet_luc')
    .order('ma').order('ban', { ascending: false }).order('id')
  if (error) return error.code === '42P01' ? Response.json({ chua_cai: true }) : loi(500, error.message)
  const { truong } = await docMauSua(admin)
  const ten = await tenNv(admin, rows.flatMap(r => [r.created_by, r.duyet_boi]))
  const voiTen = r => ({ ...r, ten_nguoi_sua: ten.get(r.created_by) || '', ten_nguoi_duyet: ten.get(r.duyet_boi) || '' })

  if (!ma) {
    const theoMa = new Map()
    for (const r of rows) { const x = theoMa.get(r.ma) || {}; if (r.trang_thai === 'ap_dung') x.ap_dung = r.ban; if (r.trang_thai === 'nhap') x.nhap = voiTen(r); theoMa.set(r.ma, x) }
    return Response.json({
      mau: DANH_MUC.map(m => ({ ma: m.ma, ten: m.ten, thuTuc: thuTucCua(m), dot: m.dot, loaiHinh: m.loaiHinh, donVi: m.donVi || null, nguoiKy: m.nguoiKy || {},
        an: !!m.an, coDieuKien: !!m.dieuKien, ...theoMa.get(m.ma) })),
      bo: Object.fromEntries(Object.entries(BO).map(([bt, ds]) => [bt, ds.map(([dot, t]) => ({ dot, ten: t }))])),
      truong, quyen: quyen(auth), pdf: coPdf(),
    })
  }

  const m = mucCua(ma)
  if (!m) return loi(404, 'Không có mẫu ' + ma)
  let goc = ''
  try { goc = nguonGoc(ma) } catch { goc = '' }
  const cua = rows.filter(r => r.ma === ma)
  const apDung = cua.find(r => r.trang_thai === 'ap_dung'), nhap = cua.find(r => r.trang_thai === 'nhap')
  const nguonCua = async id => id ? (await admin.from('legal_word_templates').select('nguon').eq('id', id).single()).data?.nguon : null
  // từ điển thẻ: gộp các bộ dữ liệu mẫu của mẫu này (bộ đầu tiên làm giá trị ví dụ) + tên ô thông tin thủ tục
  const bo = boCua(m)
  const nhanO = {}
  for (const ds of Object.values(THONG_TIN)) for (const o of ds) nhanO['tt_' + o.k] = o.nhan
  for (const o of truong) nhanO['tt_' + o.k] = o.nhan + ' (tự khai báo)'
  const daCo = new Set(), tuDien = []
  for (const k of bo) for (const t of tuDienThe(chuanBiDuLieu({ ...DU_LIEU_GIA[k], truong_them: truong }), nhanO)) if (!daCo.has(t.the)) { daCo.add(t.the); tuDien.push(t) }
  return Response.json({
    ma, ten: m.ten, thuTuc: thuTucCua(m), dot: m.dot, loaiHinh: m.loaiHinh, nguoiKy: m.nguoiKy || {},
    goc, ap_dung: apDung ? { ...voiTen(apDung), nguon: await nguonCua(apDung.id) } : null,
    nhap: nhap ? { ...voiTen(nhap), nguon: await nguonCua(nhap.id) } : null,
    lich_su: cua.filter(r => r.trang_thai !== 'nhap').map(voiTen),
    tu_dien: tuDien.sort((a, b) => a.nhom.localeCompare(b.nhom, 'vi') || a.the.localeCompare(b.the)), bo_du_lieu: bo,
    quyen: quyen(auth), pdf: coPdf(),
  })
}

// Kiểm một bản nguồn trên các bộ dữ liệu mẫu; coPdfKiem → đổi PDF ở VPS và đo ngắt trang
async function kiemDayDu(admin, m, nguon, { chiBo, coPdfKiem }) {
  const { truong } = await docMauSua(admin)
  const bo = (chiBo ? [chiBo] : boCua(m)).filter(k => DU_LIEU_GIA[k])
  const kq = kiemMau(nguon, bo.map(k => [k, { ...DU_LIEU_GIA[k], truong_them: truong }]), { tieuDe: m.ten })
  const ngat = []
  if (coPdfKiem && !kq.loi.length && kq.files.length && coPdf()) {
    const pdfs = await doiPdf(kq.files.map(f => ({ ten: `${m.ma}_${f.bo}.docx`, buf: f.buf })))
    for (let i = 0; i < pdfs.length; i++) ngat.push({ bo: kq.files[i].bo, ...(await kiemNgatTrang(pdfs[i].buf)), buf: pdfs[i].buf })
  }
  return { ...kq, ngat }
}

export async function POST(request) {
  const auth = await requirePhapLy()
  if (!auth.ok) return loi(auth.status, auth.error)
  const { admin, caller } = auth
  const Q = quyen(auth)
  const b = await request.json().catch(() => ({}))
  const bay = new Date().toISOString()

  try {
    // ── ô thông tin tự khai báo ──
    if (b.action === 'luu_truong') {
      if (!Q.sua) return loi(403, 'Không có quyền thêm trường')
      const bt = String(b.bien_the || ''), nhan = String(b.nhan || '').trim()
      if (!BO[bt] && bt !== 'tlm') return loi(400, 'Thủ tục không hợp lệ')
      if (!nhan) return loi(400, 'Nhập tên trường')
      if (!['chu', 'dai', 'ngay', 'so', 'chon', 'co'].includes(b.kieu)) return loi(400, 'Kiểu trường không hợp lệ')
      const k = String(b.k || '').trim() || 'them_' + nhan.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40)
      if (!/^[a-z0-9_]{2,50}$/.test(k)) return loi(400, 'Khoá trường chỉ gồm a-z, 0-9, _')
      if ((THONG_TIN[bt] || []).some(o => o.k === k)) return loi(400, `Thủ tục này đã có trường {tt_${k}} trong mã nguồn`)
      const chon = b.kieu === 'chon' ? (Array.isArray(b.chon) ? b.chon : []).map(x => Array.isArray(x) ? x : [String(x), String(x)])
        .map(([g, n]) => [String(g).trim(), String(n || g).trim()]).filter(([g]) => g) : null
      if (b.kieu === 'chon' && !chon.length) return loi(400, 'Kiểu chọn cần ít nhất một lựa chọn')
      const dong = { bien_the: bt, k, nhan, kieu: b.kieu, chon, bat_buoc: !!b.bat_buoc, goi_y: String(b.goi_y || '').trim() || null, thu_tu: Number(b.thu_tu) || 0, is_active: true }
      const { error } = await admin.from('legal_custom_fields').upsert({ ...dong, created_by: caller.staffId }, { onConflict: 'bien_the,k' })
      if (error) throw new Error(error.message)
      xoaNho()
      return Response.json({ ok: true, k, the: 'tt_' + k })
    }
    if (b.action === 'an_truong') {
      if (!Q.duyet) return loi(403, 'Chỉ trưởng phòng ẩn được trường')
      const { error } = await admin.from('legal_custom_fields').update({ is_active: false }).eq('id', b.id)
      if (error) throw new Error(error.message)
      xoaNho()
      return Response.json({ ok: true })
    }

    const m = mucCua(b.ma)
    if (!m) return loi(404, 'Không có mẫu ' + b.ma)
    const layDong = async tt => (await admin.from('legal_word_templates').select('*').eq('ma', m.ma).eq('trang_thai', tt).maybeSingle()).data

    if (b.action === 'luu_nhap') {
      if (!Q.sua) return loi(403, 'Không có quyền sửa mẫu')
      const nguon = String(b.nguon || '')
      if (!nguon.trim()) return loi(400, 'Văn bản nguồn trống')
      if (nguon.length > 400000) return loi(400, 'Văn bản nguồn quá dài')
      const kq = await kiemDayDu(admin, m, nguon, {})
      const cu = await layDong('nhap')
      const dong = { nguon, ghi_chu: String(b.ghi_chu || '').trim() || null, kiem: { loi: kq.loi, canh_bao: kq.canhBao }, updated_at: bay, created_by: caller.staffId }
      const { error } = cu ? await admin.from('legal_word_templates').update(dong).eq('id', cu.id)
        : await admin.from('legal_word_templates').insert({ ...dong, ma: m.ma, ban: 0, trang_thai: 'nhap', ten: m.ten })
      if (error) throw new Error(error.message)
      return Response.json({ ok: true, loi: kq.loi, canh_bao: kq.canhBao })
    }

    if (b.action === 'bo_nhap') {
      const cu = await layDong('nhap')
      if (!cu) return Response.json({ ok: true })
      if (!Q.duyet && cu.created_by !== caller.staffId) return loi(403, 'Chỉ người soạn hoặc trưởng phòng bỏ được bản nháp')
      await admin.from('legal_word_templates').delete().eq('id', cu.id)
      return Response.json({ ok: true })
    }

    // dựng thử: Word (base64) hoặc PDF (base64) của MỘT bộ dữ liệu mẫu + kết quả kiểm
    if (b.action === 'xem') {
      const nguon = String(b.nguon || '')
      const bo = b.bo && DU_LIEU_GIA[b.bo] ? b.bo : boCua(m)[0]
      const pdf = b.kieu === 'pdf'
      if (pdf && !coPdf()) return loi(400, 'Chưa cấu hình dịch vụ PDF')
      const kq = await kiemDayDu(admin, m, nguon, { chiBo: bo, coPdfKiem: pdf })
      if (kq.loi.length && !kq.files.length) return Response.json({ ok: false, loi: kq.loi, canh_bao: kq.canhBao })
      const ng = kq.ngat[0]
      return Response.json({
        ok: true, bo, loi: kq.loi, canh_bao: kq.canhBao, so_the: kq.soThe,
        ...(pdf ? { pdf: ng?.buf.toString('base64'), ngat: ng && { so_trang: ng.soTrang, loi: ng.loi, nhac: ng.nhac } } : { docx: kq.files[0]?.buf.toString('base64') }),
      })
    }

    if (b.action === 'duyet') {
      if (!Q.duyet) return loi(403, 'Chỉ trưởng phòng duyệt áp dụng mẫu')
      const nhap = await layDong('nhap')
      if (!nhap) return loi(400, 'Mẫu này không có bản nháp')
      const kq = await kiemDayDu(admin, m, nhap.nguon, { coPdfKiem: true })
      const ngatLoi = kq.ngat.filter(x => x.loi.length).map(x => `[${x.bo}] ${x.loi.join(' · ')}`)
      if (kq.loi.length || ngatLoi.length) {
        return Response.json({ ok: false, error: 'Bản nháp chưa qua kiểm tra — chưa áp dụng', loi: [...kq.loi, ...ngatLoi.map(x => 'Ngắt trang bất thường ' + x)], canh_bao: kq.canhBao }, { status: 409 })
      }
      const { data: mx } = await admin.from('legal_word_templates').select('ban').eq('ma', m.ma).order('ban', { ascending: false }).limit(1)
      const ban = (mx?.[0]?.ban || 0) + 1
      const kiem = { loi: [], canh_bao: kq.canhBao, ngat: kq.ngat.map(x => ({ bo: x.bo, so_trang: x.soTrang, nhac: x.nhac })), pdf: coPdf() }
      const { error: e1 } = await admin.from('legal_word_templates').update({ trang_thai: 'cu', updated_at: bay }).eq('ma', m.ma).eq('trang_thai', 'ap_dung')
      if (e1) throw new Error(e1.message)
      const { error: e2 } = await admin.from('legal_word_templates').update({ trang_thai: 'ap_dung', ban, kiem, duyet_boi: caller.staffId, duyet_luc: bay, updated_at: bay }).eq('id', nhap.id)
      if (e2) throw new Error(e2.message)
      xoaNho()
      return Response.json({ ok: true, ban, canh_bao: kq.canhBao, ngat: kiem.ngat, pdf: coPdf() })
    }

    if (b.action === 'quay_lai') {
      if (!Q.duyet) return loi(403, 'Chỉ trưởng phòng quay lại bản cũ')
      const { data: cu } = await admin.from('legal_word_templates').select('*').eq('id', b.id).eq('ma', m.ma).maybeSingle()
      if (!cu || cu.trang_thai === 'nhap') return loi(404, 'Không thấy phiên bản này')
      if (cu.trang_thai === 'ap_dung') return loi(400, 'Phiên bản này đang áp dụng')
      const { data: mx } = await admin.from('legal_word_templates').select('ban').eq('ma', m.ma).order('ban', { ascending: false }).limit(1)
      const ban = (mx?.[0]?.ban || 0) + 1
      await admin.from('legal_word_templates').update({ trang_thai: 'cu', updated_at: bay }).eq('ma', m.ma).eq('trang_thai', 'ap_dung')
      const { error } = await admin.from('legal_word_templates').insert({ ma: m.ma, ban, trang_thai: 'ap_dung', nguon: cu.nguon, ten: cu.ten, ghi_chu: `Quay lại bản ${cu.ban}`,
        kiem: cu.kiem, created_by: caller.staffId, duyet_boi: caller.staffId, duyet_luc: bay })
      if (error) throw new Error(error.message)
      xoaNho()
      return Response.json({ ok: true, ban })
    }

    if (b.action === 've_goc') {
      if (!Q.duyet) return loi(403, 'Chỉ trưởng phòng đổi về mẫu gốc')
      await admin.from('legal_word_templates').update({ trang_thai: 'cu', updated_at: bay }).eq('ma', m.ma).eq('trang_thai', 'ap_dung')
      xoaNho()
      return Response.json({ ok: true })
    }

    return loi(400, 'Thao tác không hợp lệ')
  } catch (e) { return loi(500, e.message) }
}

