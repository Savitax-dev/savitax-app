// Phân hệ Pháp lý — KIỂM MỘT MẪU WORD trước khi áp dụng (dùng chung: scripts/test-phaply-word.mjs và nút Duyệt ở trang Mẫu Word).
// Một văn bản nguồn (cú pháp khung.js) → dựng .docx → với TỪNG bộ dữ liệu giả của mẫu:
//   1. mọi thẻ {…} phải có trong từ điển (chuanBiDuLieu) — kể cả thẻ trong vòng lặp; thẻ nằm trong danh sách RỖNG ở bộ này thì
//      phải có bộ khác soi được (không thì báo "không kiểm được");
//   2. điền dữ liệu không lỗi docxtemplater, không còn thẻ sót "{…}".
// Ngắt trang (cần đổi PDF ở VPS) làm riêng ở lib/phaply/ngatTrang.js.
import PizZip from 'pizzip'
import { dongGoi } from './khung.js'
import { chuanBiDuLieu } from './duLieu.js'
import { dienMau } from './xuat.js'

export const THIEU = '⟦THIẾU⟧'

export const chuTrongDocx = buf => new PizZip(buf).file('word/document.xml').asText()
  .replace(/<w:tab\/>/g, '\t').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')

// Thẻ theo phạm vi: [{ten, pham_vi: ['thanh_vien', …]}] hoặc { loi }
export function theVaPhamVi(text) {
  const ds = [], ngan = []
  for (const m of text.matchAll(/\{([#^/]?)([a-z0-9_]+)\}/g)) {
    const [, k, ten] = m
    if (k === '/') { if (ngan[ngan.length - 1] !== ten) return { loi: `đóng {/${ten}} không khớp mở {#${ngan[ngan.length - 1] || '…'}}` }; ngan.pop(); continue }
    ds.push({ ten, pham_vi: [...ngan] })
    if (k) ngan.push(ten)
  }
  if (ngan.length) return { loi: `chưa đóng {#${ngan.join('}, {#')}}` }
  return { ds }
}

// true / false · 'rong' = thẻ nằm trong danh sách RỖNG ở bộ dữ liệu này (không soi được — phải có bộ dữ liệu khác soi tới)
export function coTruong(duLieu, { ten, pham_vi }) {
  const tang = [duLieu]
  for (const s of pham_vi) {
    const v = tang[tang.length - 1]?.[s] ?? duLieu[s]
    if (Array.isArray(v) && !v.length) return 'rong'
    tang.push(Array.isArray(v) ? v[0] : duLieu)
  }
  return tang.some(o => o && Object.prototype.hasOwnProperty.call(o, ten))
}

// nguon: văn bản nguồn · boDuLieu: [[tên bộ, hồ sơ giả]] → { loi: [chuỗi], canhBao: [chuỗi], soThe, files: [{ bo, buf }] }
export function kiemMau(nguon, boDuLieu, { tieuDe } = {}) {
  const loi = [], canhBao = [], files = []
  let goc
  try { goc = dongGoi(nguon, { tieuDe }) } catch (e) { return { loi: ['Văn bản nguồn lỗi cú pháp: ' + e.message], canhBao, soThe: 0, files } }
  const pv = theVaPhamVi(chuTrongDocx(goc))
  if (pv.loi) return { loi: ['Thẻ mở / đóng không khớp: ' + pv.loi], canhBao, soThe: 0, files, goc }
  const daSoi = new Set(), la = new Set()
  for (const [bo, hs] of boDuLieu) {
    const duLieu = chuanBiDuLieu(hs)
    for (const t of pv.ds) {
      const v = coTruong(duLieu, t), k = [...t.pham_vi, t.ten].join('.')
      if (v === true) daSoi.add(k)
      else if (v === false) la.add(k)
    }
    try {
      const out = dienMau(goc, duLieu, { choTrong: THIEU })
      const sot = chuTrongDocx(out).match(/\{[#^/]?[a-z0-9_]+\}/g)
      if (sot) loi.push(`[${bo}] còn thẻ chưa điền: ${[...new Set(sot)].join(' ')}`)
      files.push({ bo, buf: dienMau(goc, duLieu) })
    } catch (e) {
      const ct = e.properties?.errors?.map(x => x.properties?.explanation).join('; ') || e.message
      loi.push(`[${bo}] lỗi điền dữ liệu: ${ct}`)
    }
  }
  const that = [...la].filter(k => !daSoi.has(k))
  if (that.length) loi.push('Thẻ không có trong từ điển (gõ sai tên trường?): ' + that.map(k => '{' + k.split('.').pop() + '}').join(' '))
  const khongSoi = [...new Set(pv.ds.map(t => [...t.pham_vi, t.ten].join('.')))].filter(k => !daSoi.has(k) && !la.has(k))
  if (khongSoi.length) canhBao.push('Thẻ nằm trong danh sách rỗng ở mọi bộ dữ liệu mẫu (chưa kiểm được): ' + khongSoi.map(k => '{' + k.split('.').pop() + '}').join(' '))
  return { loi, canhBao, soThe: pv.ds.length, files, goc }
}
