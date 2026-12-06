// Nạp nội dung 11 quy trình ISO (bộ V3 của Savitax) từ file Word GỐC → lib/iso/noiDung.json + ảnh sơ đồ lib/iso/anh/.
// Trang "📘 Quy trình ISO" (/quy-trinh) đọc file JSON này — KHÔNG gõ lại nội dung bằng tay, anh sửa Word thì chạy lại script.
//   node scripts/iso-nap-noi-dung.mjs ["D:\Savitax ISO 9001-2015\Quy Trinh v3"]
// Bộ 11 QT là của Savitax; bộ 8 QT ("Quy Trinh v3 - Anpha - Savitax") là bản chuyển giao cho khách — KHÔNG nạp bộ đó.
// File Word do script _cong-cu-dung-quy-trinh-v3 dựng nên cấu trúc đều: tiêu đề cấp 1 cỡ 14pt đậm ("1. …"), cấp 2 cỡ 12pt đậm
// ("2.1 …"), gạch đầu dòng kiểu ListBullet, bảng 1 cột = khung ghi chú (nền xanh / vàng), bảng nhiều cột = bảng bước,
// cây thư mục font Consolas. Phần trước tiêu đề "1." là bìa + kiểm soát tài liệu (lấy mã, tên, phiên bản, ngày hiệu lực).
import PizZip from 'pizzip'
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const GOC = process.argv[2] || 'D:\\Savitax ISO 9001-2015\\Quy Trinh v3'
const RA = join(dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'iso')
const ANH = join(RA, 'anh')

const giaiMa = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')

// Tách các phần tử CON TRỰC TIẾP (w:p / w:tbl / w:tr / w:tc …) của một đoạn XML, giữ đúng thứ tự.
function conTrucTiep(xml, the) {
  const out = []
  const re = new RegExp('<(/?)w:(' + the.join('|') + ')\\b[^>]*?(/?)>', 'g')
  let sau = 0, batDau = -1, ten = null, m
  while ((m = re.exec(xml))) {
    const [, dong, t, tuDong] = m
    if (tuDong) { if (sau === 0) out.push({ the: t, xml: m[0] }); continue }
    if (!dong) { if (sau === 0) { batDau = m.index; ten = t } if (t === ten) sau++ }
    else if (t === ten) { sau--; if (sau === 0) out.push({ the: ten, xml: xml.slice(batDau, re.lastIndex) }) }
  }
  return out
}

// Một đoạn văn → { runs: [{x, b}], co, dam, mono, gach, anh: [rId] }
function docDoan(p) {
  const runs = []
  let co = null, dam = false, mono = true, coChu = false
  for (const r of p.match(/<w:r\b[\s\S]*?<\/w:r>/g) || []) {
    const rpr = (r.match(/<w:rPr>[\s\S]*?<\/w:rPr>/) || [''])[0]
    const b = /<w:b\/>|<w:b w:val="(1|true)"\/>/.test(rpr)
    const sz = (rpr.match(/<w:sz w:val="(\d+)"/) || [])[1]
    let x = ''
    for (const t of r.match(/<w:t[^>]*>[^<]*<\/w:t>|<w:tab\/>|<w:br\/>/g) || []) {
      if (t === '<w:tab/>') x += '\t'; else if (t === '<w:br/>') x += '\n'; else x += giaiMa(t.replace(/<[^>]+>/g, ''))
    }
    if (!x) continue
    if (x.trim()) { coChu = true; if (!/Consolas/.test(rpr)) mono = false; if (sz) co = co || Number(sz); if (b) dam = true }
    const truoc = runs[runs.length - 1]
    if (truoc && truoc.b === b) truoc.x += x; else runs.push({ x, b })
  }
  const anh = [...p.matchAll(/<a:blip r:embed="([^"]+)"/g)].map(m => m[1])
  return { runs, co, dam, mono: coChu && mono, gach: /<w:pStyle w:val="ListBullet"/.test(p), anh }
}
const chu = d => d.runs.map(r => r.x).join('').trim()

function docBang(tbl) {
  const hang = conTrucTiep(tbl, ['tr']).map(tr => conTrucTiep(tr.xml, ['tc']).map(tc => conTrucTiep(tc.xml, ['p']).map(p => docDoan(p.xml))))
  const nen = (tbl.match(/<w:shd [^>]*w:fill="([0-9A-Fa-f]{6})"/) || [])[1] || ''
  return { hang, nen: nen.toUpperCase() }
}
const runsO = doans => doans.filter(d => chu(d)).map(d => ({ runs: d.runs, gach: d.gach, mono: d.mono }))

const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

function docQuyTrinh(tep) {
  const zip = new PizZip(readFileSync(tep))
  const doc = zip.file('word/document.xml').asText()
  const rels = zip.file('word/_rels/document.xml.rels').asText()
  const relMap = new Map([...rels.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)].map(m => [m[1], m[2]]))
  const than = doc.slice(doc.indexOf('<w:body>') + 8, doc.lastIndexOf('<w:sectPr'))
  const phan = conTrucTiep(than, ['p', 'tbl'])

  const qt = { ma: '', ten: '', banHanh: '', phienBan: '', hieuLuc: '', khoi: [], anh: [] }
  let biaXong = false, h1 = '', soAnh = 0
  for (const ph of phan) {
    if (ph.the === 'p') {
      const d = docDoan(ph.xml)
      const t = chu(d)
      if (!biaXong) {
        if (d.dam && d.co === 28 && /^1\.\s/.test(t)) biaXong = true
        else {
          if (/^SVT\.QT\.\d+$/.test(t)) qt.ma = t.replace('SVT.', '')
          else if (d.co === 44 && /^QUY TRÌNH/i.test(t)) qt.ten = t
          else if (/^Ban hành:/.test(t)) qt.banHanh = t
          continue
        }
      }
      if (d.anh.length) {
        for (const id of d.anh) {
          const dich = relMap.get(id); if (!dich) continue
          const duoi = dich.split('.').pop().toLowerCase()
          const ten = qt.ma.replace('.', '').toLowerCase() + '-' + (++soAnh) + '.' + duoi
          writeFileSync(join(ANH, ten), zip.file('word/' + dich.replace(/^\.?\//, '')).asNodeBuffer())
          qt.khoi.push({ t: 'anh', ten })
        }
        continue
      }
      if (!t) continue
      if (d.dam && d.co === 28) { h1 = t; qt.khoi.push({ t: 'h1', id: slug(t.split(' ')[0]) || slug(t), text: t }); continue }
      if (d.dam && d.co === 24 && /^\d+\.\d+/.test(t)) { qt.khoi.push({ t: 'h2', id: 'm-' + slug(t.split(' ')[0]), text: t }); continue }
      if (d.mono) {
        const truoc = qt.khoi[qt.khoi.length - 1]
        if (truoc?.t === 'pre') truoc.dong.push(d.runs.map(r => r.x).join('')); else qt.khoi.push({ t: 'pre', dong: [d.runs.map(r => r.x).join('')] })
        continue
      }
      // Chú thích hình ("Hình 3.1 …") ngay dưới ảnh
      if (/^Hình \d/.test(t) && qt.khoi[qt.khoi.length - 1]?.t === 'anh') { qt.khoi[qt.khoi.length - 1].chuThich = t; continue }
      qt.khoi.push({ t: d.gach ? 'li' : 'p', runs: d.runs })
      continue
    }
    // Bảng
    const { hang, nen } = docBang(ph.xml)
    if (!biaXong) {
      // Kiểm soát tài liệu: cặp (nhãn, giá trị)
      for (const r of hang) if (r.length === 2) {
        const k = r[0].map(chu).join(' '), v = r[1].map(chu).join(' ')
        if (/Lần ban hành/i.test(k)) qt.phienBan = v
        if (/Ngày hiệu lực/i.test(k)) qt.hieuLuc = v
      }
      continue
    }
    const soCot = Math.max(...hang.map(r => r.length))
    if (soCot === 1) {
      // Khung ghi chú: dòng đầu là tiêu đề
      const dong = hang.map(r => r[0])
      const tieuDe = chu(dong[0]?.[0] || { runs: [] })
      const conLai = [...runsO(dong[0].slice(1)), ...dong.slice(1).flatMap(runsO)]
      qt.khoi.push({ t: 'hop', mau: /^B7|^C9|^D4|^F[0-9A-F]D/i.test(nen) ? 'vang' : 'xanh', tieuDe, dong: conLai })
      continue
    }
    const o = c => c.filter(d => chu(d)).map(d => ({ runs: d.runs, gach: d.gach, mono: d.mono }))
    qt.khoi.push({ t: 'bang', dau: hang[0].map(c => c.map(chu).filter(Boolean).join(' ')), hang: hang.slice(1).map(r => r.map(o)) })
  }
  if (!qt.ma || !qt.ten) throw new Error('Không đọc được mã / tên: ' + tep)
  return qt
}

rmSync(ANH, { recursive: true, force: true }); mkdirSync(ANH, { recursive: true })
const tepList = readdirSync(GOC).filter(f => /^SVT\.QT\.\d+\..*\.docx$/i.test(f) && !f.startsWith('~$')).sort()
if (tepList.length !== 11) throw new Error('Bộ Savitax phải có 11 quy trình, thư mục này có ' + tepList.length)
const ds = tepList.map(f => docQuyTrinh(join(GOC, f)))
writeFileSync(join(RA, 'noiDung.json'), JSON.stringify({ napLuc: new Date().toISOString(), quyTrinh: ds }))
for (const q of ds) console.log(q.ma.padEnd(6), String(q.khoi.length).padStart(3), 'khối ·', q.phienBan, '·', q.hieuLuc, '·', q.ten)
