// Phân hệ Pháp lý — XEM NHANH văn bản nguồn mẫu Word (cú pháp lib/phaply/word/khung.js) thành HTML trang A4 trên trình duyệt, ô
// trường tự điền {the} hiện thành ô xanh. Chỉ để soạn cho nhanh — bản in CHÍNH XÁC (ngắt trang, khoảng cách) xem bằng nút PDF
// (dựng đúng bộ dựng khung.js + đổi PDF ở VPS). Hàm thuần, không phụ thuộc thư viện.
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// trong dòng: **đậm** *nghiêng* __gạch__ {the} [...] [>] [ ] [X] [x:the]
export function dongHtml(s, nhan = {}) {
  let h = esc(s).replace(/\\\*/g, '&#42;')
  h = h.replace(/\[x:([a-z0-9_]+)\]/g, (_, t) => `<span class="xn-o" title="đánh dấu khi {${t}} đúng">☐<sub>${t}</sub></span>`)
    .replace(/\[X\]/g, '☒').replace(/\[ \]/g, '☐')
    .replace(/\[\.\.(\d+)\]/g, '<span class="xn-cham"></span>').replace(/\[\.\.\.\]/g, '<span class="xn-cham"></span>')
    .replace(/\[&gt;\d*\]/g, '<span class="xn-tab"></span>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/__(.+?)__/g, '<u>$1</u>').replace(/\*(.+?)\*/g, '<i>$1</i>')
    .replace(/\{([#^/]?)([a-z0-9_]+)\}/g, (_, k, t) => k
      ? `<span class="xn-khoi" title="${k === '#' ? 'bắt đầu lặp / điều kiện' : k === '^' ? 'khi KHÔNG có' : 'kết thúc'} ${t}">${k === '/' ? '⟧' : k === '^' ? '⟦không ' : '⟦'}${t}${k === '/' ? '' : ''}</span>`
      : `<span class="xn-the" title="${esc(nhan[t] || t)}">${esc(nhan[t] || t)}</span>`)
  return h
}

function maDoan(dong) {
  const m = dong.match(/^#([a-z]*)(\d*)\s?(.*)$/)
  if (!m) return { cls: 'xn-deu', chu: dong }
  const [, ma, co, chu] = m
  const cls = []
  if (ma === '' && !co) cls.push('xn-giua', 'xn-dam', 'xn-to')
  if (ma.includes('c')) cls.push('xn-giua')
  if (ma.includes('r')) cls.push('xn-phai')
  if (ma.includes('l')) cls.push('xn-trai')
  if (ma.includes('b')) cls.push('xn-dam')
  if (ma.includes('i')) cls.push('xn-nghieng')
  if (ma.includes('t')) cls.push('xn-thut')
  if (!cls.some(c => ['xn-giua', 'xn-phai', 'xn-trai'].includes(c))) cls.push('xn-deu')
  return { cls: cls.join(' '), chu, co: co ? Number(co) : null, giu: ma.includes('k') }
}

const doanHtml = (dong, nhan) => {
  const d = maDoan(dong)
  return `<p class="${d.cls}"${d.co ? ` style="font-size:${d.co}pt"` : ''}>${dongHtml(d.chu, nhan) || '&nbsp;'}</p>`
}

const oHtml = (o, nhan) => o.split(' // ').map(x => doanHtml(x.trim(), nhan)).join('')

// → { html, ngang } ; nhan: { the → tên dễ hiểu } để ô xanh ghi tiếng Việt
export function xemNhanh(nguon, nhan = {}) {
  const dongs = String(nguon || '').replace(/\r/g, '').split('\n')
  let ngang = false, co = 12
  const ra = []
  for (let i = 0; i < dongs.length; i++) {
    const d = dongs[i]
    if (d.startsWith('//')) continue
    if (d.startsWith('@')) {
      if (d === '@ngang') ngang = true
      const mc = d.match(/^@co (\d+)/); if (mc) co = Number(mc[1])
      if (d === '@ngat-trang') ra.push('<div class="xn-ngat">— sang trang —</div>')
      continue
    }
    if (d.startsWith('::bang')) {
      const hang = []
      let lapLai = false
      for (i++; i < dongs.length && dongs[i] !== '::'; i++) {
        if (dongs[i] === '---') { lapLai = true; continue }
        if (dongs[i].startsWith('//')) continue
        hang.push(dongs[i].split(/ \|(?=\s|$)/).map(s => s.trim()))
      }
      ra.push('<table class="xn-bang' + (d.includes('khong-vien') ? ' xn-kv' : '') + '">' + hang.map(h => '<tr>' + h.map(o =>
        o === '<<' || o === '^^' ? '' : `<td>${oHtml(o, nhan)}</td>`).join('') + '</tr>').join('') + '</table>' + (lapLai ? '' : ''))
      continue
    }
    if (d.startsWith('::cot')) {
      const hangs = [[[]]]
      for (i++; i < dongs.length && dongs[i] !== '::'; i++) {
        const x = dongs[i]
        if (x === '||') hangs[hangs.length - 1].push([])
        else if (x === '==') hangs.push([[]])
        else { const h = hangs[hangs.length - 1]; h[h.length - 1].push(x) }
      }
      ra.push('<table class="xn-cot">' + hangs.map(h => '<tr>' + h.map(c => '<td>' + c.map(x => x.startsWith('~') ? '<p class="xn-ky">&nbsp;</p>' : doanHtml(x, nhan)).join('') + '</td>').join('') + '</tr>').join('') + '</table>')
      continue
    }
    if (/^~+$/.test(d)) { ra.push(d.length > 1 ? '<p class="xn-ky">&nbsp;</p>'.repeat(d.length - 1) : '<div class="xn-gian"></div>'); continue }
    if (!d.trim()) continue
    ra.push(doanHtml(d, nhan))
  }
  return { html: ra.join('\n'), ngang, co }
}

// CSS đi kèm (đặt trong trang): khung A4 + ô xanh
export const CSS_XEM_NHANH = `
.xn-trang{background:#fff;margin:0 auto;max-width:100%;box-sizing:border-box;padding:15mm 15mm 15mm 25mm;box-shadow:0 1px 6px rgba(0,0,0,.15);font-family:"Times New Roman",Times,serif;color:#111;line-height:1.3}
.xn-trang p{margin:0 0 4px}
.xn-giua{text-align:center}.xn-phai{text-align:right}.xn-trai{text-align:left}.xn-deu{text-align:justify}
.xn-dam{font-weight:700}.xn-nghieng{font-style:italic}.xn-to{font-size:1.08em}.xn-thut{text-indent:1cm}
.xn-the{background:#DBEAFE;color:#1E40AF;border-radius:4px;padding:0 4px;font-family:Arial,sans-serif;font-size:.82em;white-space:nowrap}
.xn-khoi{background:#FEF3C7;color:#92400E;border-radius:4px;padding:0 3px;font-family:Arial,sans-serif;font-size:.72em}
.xn-o sub{font-family:Arial;font-size:.6em;color:#1E40AF}
.xn-cham{display:inline-block;min-width:80px;border-bottom:1px dotted #555;flex:1}
.xn-tab{display:inline-block;width:40px}
.xn-gian{height:6px}.xn-ky{height:1.2em}
.xn-ngat{border-top:2px dashed #C2410C;color:#C2410C;font:11px Arial;text-align:center;margin:8px 0}
.xn-bang{width:100%;border-collapse:collapse;margin:4px 0}.xn-bang td{border:1px solid #333;padding:2px 4px;vertical-align:top}
.xn-bang.xn-kv td{border:0}.xn-cot{width:100%;border-collapse:collapse}.xn-cot td{vertical-align:top;padding:0 4px;width:50%}
`
