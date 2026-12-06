'use client'
// Xem bản PDF ban hành (có ký duyệt) NGAY TRONG APP — vẽ từng trang ra <canvas> bằng pdfjs, không có nút tải / in, chặn chuột
// phải (anh chốt 06/12/2026: "không cho tải về"). Dấu chìm tên người xem đã đóng ở máy chủ (/api/admin/iso/pdf).
import { useEffect, useRef, useState } from 'react'

let napSan = null
function napPdfjs() {
  if (!napSan) {
    napSan = import('pdfjs-dist').then(lib => {
      if (!lib.GlobalWorkerOptions.workerPort) {
        lib.GlobalWorkerOptions.workerPort = new Worker(new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url), { type: 'module' })
      }
      return lib
    })
  }
  return napSan
}

export default function XemPdf({ ma }) {
  const khung = useRef(null)
  const [tt, setTt] = useState({ dang: true, loi: '', soTrang: 0 })

  useEffect(() => {
    let huy = false, doc = null
    const noi = khung.current
    noi.innerHTML = ''
    ;(async () => {
      try {
        const r = await fetch('/api/admin/iso/pdf?ma=' + encodeURIComponent(ma), { cache: 'no-store' })
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Không mở được bản PDF')
        const buf = await r.arrayBuffer()
        if (huy) return
        const pdfjs = await napPdfjs()
        doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise
        if (huy) return
        setTt({ dang: true, loi: '', soTrang: doc.numPages })
        const rong = Math.min(noi.clientWidth || 800, 860)
        const tiLe = window.devicePixelRatio || 1
        for (let i = 1; i <= doc.numPages && !huy; i++) {
          const trang = await doc.getPage(i)
          const vp0 = trang.getViewport({ scale: 1 })
          const vp = trang.getViewport({ scale: (rong / vp0.width) * tiLe })
          const canvas = document.createElement('canvas')
          canvas.width = vp.width; canvas.height = vp.height
          const o = document.createElement('div')
          o.className = 'pdf-trang'; o.style.maxWidth = rong + 'px'
          o.appendChild(canvas)
          noi.appendChild(o)
          await trang.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise
        }
        if (!huy) setTt(t => ({ ...t, dang: false }))
      } catch (e) {
        if (!huy) setTt({ dang: false, loi: e.message || String(e), soTrang: 0 })
      }
    })()
    return () => { huy = true; doc?.destroy?.() }
  }, [ma])

  return (
    <div className="pdf-nen" onContextMenu={e => e.preventDefault()}>
      <p className="pdf-ghi">
        {tt.loi ? <span style={{ color: '#A50806' }}>⚠ {tt.loi}</span>
          : tt.dang ? (tt.soTrang ? `Đang vẽ ${tt.soTrang} trang…` : 'Đang mở bản PDF ban hành…')
            : `Bản PDF ban hành — ${tt.soTrang} trang · chỉ xem trong app, có dấu chìm tên người xem`}
      </p>
      <div ref={khung} />
    </div>
  )
}
