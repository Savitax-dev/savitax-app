'use client'
// Trang "📘 Quy trình ISO" (/quy-trinh) — anh duyệt mockup 06/12/2026 (docs/mockup-quy-trinh-iso/). Mọi nhân viên xem.
// Sơ đồ vòng đời 11 quy trình → bấm một quy trình mở ngăn đọc bên phải: Tóm tắt (mục 1–2) · Các bước (mục 3, cột công cụ là
// link sang đúng trang app) · Biểu mẫu (mục 4–5) · Bản PDF (bản ban hành có ký duyệt, chỉ xem). Nội dung = lib/iso/noiDung.json
// sinh từ file Word gốc — KHÔNG sửa tay ở đây. Liên kết thẳng: /quy-trinh?qt=QT.06#m-3-4
import { Fragment, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { SO_DO, DANG_AP_DUNG, tachCongCu, laCotCongCu } from '@/lib/iso/cauHinh'
import XemPdf from './XemPdf'

const boDau = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
const tenNgan = ten => { const s = ten.replace(/^QUY TRÌNH\s+/i, '').toLocaleLowerCase('vi'); return s.charAt(0).toLocaleUpperCase('vi') + s.slice(1) }
const chuRuns = runs => (runs || []).map(r => r.x).join('')
const chuKhoi = k => k.t === 'h1' || k.t === 'h2' ? k.text
  : k.t === 'p' || k.t === 'li' ? chuRuns(k.runs)
    : k.t === 'pre' ? k.dong.join(' ')
      : k.t === 'hop' ? [k.tieuDe, ...k.dong.map(d => chuRuns(d.runs))].join(' ')
        : k.t === 'bang' ? [...k.dau, ...k.hang.flat().flat().map(d => chuRuns(d.runs))].join(' ')
          : k.t === 'anh' ? k.chuThich || '' : ''

const TAB = [
  { id: 'tom', nhan: '📌 Tóm tắt', muc: ['1', '2'] },
  { id: 'buoc', nhan: '🪜 Các bước', muc: ['3'] },
  { id: 'mau', nhan: '📎 Biểu mẫu', muc: ['4', '5'] },
  { id: 'pdf', nhan: '📄 Bản PDF', muc: [] },
]

// Chia khối theo tiêu đề cấp 1 ("1. …", "2. …") để xếp vào tab
function chiaMuc(khoi) {
  const muc = {}; let hien = '0'
  for (const k of khoi) { if (k.t === 'h1') hien = k.text.match(/^(\d+)/)?.[1] || hien; (muc[hien] ||= []).push(k) }
  return muc
}
const tabCuaNeo = (q, neo) => {
  let hien = '0'
  for (const k of q.khoi) { if (k.t === 'h1') hien = k.text.match(/^(\d+)/)?.[1] || hien; if (k.id === neo) break }
  return TAB.find(t => t.muc.includes(hien))?.id || 'tom'
}

function Runs({ runs }) {
  return (runs || []).map((r, i) => {
    const phan = r.x.split('\n').map((s, j) => <Fragment key={j}>{j > 0 && <br />}{s}</Fragment>)
    return r.b ? <b key={i}>{phan}</b> : <Fragment key={i}>{phan}</Fragment>
  })
}

function CongCu({ chu, moQt }) {
  return tachCongCu(chu).map((m, i) =>
    m.loai === 'app' ? <Link key={i} href={m.href} target="_blank" className="lk" title={'Mở trang ' + m.chu + ' (tab mới)'}>{m.icon} {m.chu} ↗</Link>
      : m.loai === 'mau' ? <span key={i} className="mb">{m.chu}</span>
        : m.loai === 'qt' ? <button key={i} type="button" className="lk-qt" onClick={() => moQt(m.ma)}>📘 {m.ma}</button>
          : <Fragment key={i}>{i > 0 && ' '}{m.chu}{' '}</Fragment>)
}

function DoanO({ doans }) {
  // Đoạn trong một ô bảng / khung: gạch đầu dòng gom thành <ul>
  const nhom = []
  for (const d of doans) { const cuoi = nhom[nhom.length - 1]; if (d.gach && cuoi?.ul) cuoi.ds.push(d); else nhom.push(d.gach ? { ul: true, ds: [d] } : d) }
  return nhom.map((n, i) => n.ul
    ? <ul key={i}>{n.ds.map((d, j) => <li key={j}><Runs runs={d.runs} /></li>)}</ul>
    : n.mono ? <pre key={i} style={{ margin: 0, padding: '0 4px', border: 0, background: 'none' }}>{chuRuns(n.runs)}</pre>
      : <p key={i}><Runs runs={n.runs} /></p>)
}

function Khoi({ ds, moQt }) {
  const out = []
  for (let i = 0; i < ds.length; i++) {
    const k = ds[i]
    if (k.t === 'h1') out.push(<h3 key={i}>{k.text}</h3>)
    else if (k.t === 'h2') out.push(<h4 key={i} id={k.id}>{k.text}</h4>)
    else if (k.t === 'p') {
      const t = chuRuns(k.runs).trim()
      const laTieu = k.runs.length === 1 && k.runs[0].b && (/^\d+\.\d+\.\d+\s/.test(t) || /^[a-d]\)\s/.test(t))
      out.push(laTieu ? <h5 key={i}>{t}</h5> : <p key={i}><Runs runs={k.runs} /></p>)
    } else if (k.t === 'li') {
      const ul = []
      while (i < ds.length && ds[i].t === 'li') { ul.push(<li key={i}><Runs runs={ds[i].runs} /></li>); i++ }
      i--
      out.push(<ul key={'u' + i}>{ul}</ul>)
    } else if (k.t === 'pre') out.push(<pre key={i}>{k.dong.join('\n')}</pre>)
    else if (k.t === 'hop') {
      const mono = k.dong.length && k.dong.every(d => d.mono)
      out.push(
        <div key={i} className={'hop' + (k.mau === 'vang' ? ' vang' : '')}>
          {k.tieuDe && <div className="tieu">{k.tieuDe}</div>}
          {mono ? <pre style={{ margin: '4px 0 0' }}>{k.dong.map(d => chuRuns(d.runs)).join('\n')}</pre> : <DoanO doans={k.dong} />}
        </div>)
    } else if (k.t === 'bang') {
      const cotCC = k.dau.findIndex(laCotCongCu)
      out.push(
        <div key={i} className="bang-k">
          <table>
            <thead><tr>{k.dau.map((h, j) => <th key={j}>{h}</th>)}</tr></thead>
            <tbody>
              {k.hang.map((r, j) => (
                <tr key={j}>
                  {r.map((o, c) => (
                    <td key={c} className={c === 0 && /^Bước|^Mã|^Phiên bản/.test(k.dau[0]) ? 'buoc' : undefined}>
                      {c === cotCC ? <CongCu chu={o.map(d => chuRuns(d.runs)).join(' / ')} moQt={moQt} /> : <DoanO doans={o} />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>)
    } else if (k.t === 'anh') {
      out.push(
        <figure key={i}>
          <a href={'/api/admin/iso/anh/' + k.ten} target="_blank" rel="noreferrer" title="Bấm để xem ảnh cỡ lớn">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={'/api/admin/iso/anh/' + k.ten} alt={k.chuThich || 'Sơ đồ'} loading="lazy" />
          </a>
          {k.chuThich && <figcaption>{k.chuThich}</figcaption>}
        </figure>)
    }
  }
  return out
}

function NganDoc({ q, ds, tab, setTab, neo, dong, moQt }) {
  const viTri = ds.findIndex(x => x.ma === q?.ma)
  const muc = useMemo(() => (q ? chiaMuc(q.khoi) : {}), [q])
  const soTay = !q

  useEffect(() => {
    if (!neo) return
    const t = setTimeout(() => document.getElementById(neo)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60)
    return () => clearTimeout(t)
  }, [neo, tab, q])

  const chepLink = () => {
    const url = location.origin + '/quy-trinh?qt=' + (q?.ma || 'SO-TAY')
    navigator.clipboard?.writeText(url).then(() => alert('Đã chép liên kết:\n' + url), () => prompt('Chép liên kết:', url))
  }

  return (
    <>
      <div className="man" onClick={dong} />
      <aside className="ngan" role="dialog" aria-label={soTay ? 'Sổ tay ISO' : q.ten}>
        <div className="dau-n">
          <span className="ma" style={soTay ? { background: 'linear-gradient(90deg,#B6822F,#D4A24A)' } : undefined}>{soTay ? 'SỔ TAY' : q.ma}</span>
          <h2>{soTay ? 'Sổ tay ISO 9001:2015 Savitax V3' : tenNgan(q.ten)}</h2>
          <button type="button" className="dong" onClick={dong} title="Đóng (Esc)">✕</button>
          <div className="meta">
            {soTay ? 'Sổ tay chất lượng · Phiên bản V3 · Hiệu lực 01/01/2027 · Đã phê duyệt — Giám đốc Đinh Thị Huyền'
              : `SVT.${q.ma} · Tiêu chuẩn ISO 9001:2015 · Phiên bản ${q.phienBan} · ${(q.banHanh || '').split('|')[0].trim()} · Hiệu lực ${q.hieuLuc}`}
          </div>
        </div>
        {!soTay && (
          <div className="the-tab">
            {TAB.map(t => <button key={t.id} type="button" className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>{t.nhan}</button>)}
          </div>
        )}
        <div className="than">
          {soTay || tab === 'pdf' ? <XemPdf ma={soTay ? 'SO-TAY' : q.ma.replace('.', '-')} /> : (
            <div className="nd">
              {(tab === 'tom' || tab === 'buoc') && (DANG_AP_DUNG[q.ma] || []).map((s, i) => <div key={i} className="canh"><b>⚠ Đang áp dụng:</b> {s}</div>)}
              {tab === 'tom' && (
                <>
                  <div className="tom">
                    <div><b>Mã tài liệu</b>SVT.{q.ma}</div>
                    <div><b>Phiên bản</b>{q.phienBan}</div>
                    <div><b>Hiệu lực</b>{q.hieuLuc}</div>
                    <div><b>Phê duyệt</b><span className="duyet">✓ Giám đốc Đinh Thị Huyền</span></div>
                  </div>
                </>
              )}
              {TAB.find(t => t.id === tab).muc.map(m => <Khoi key={m} ds={muc[m] || []} moQt={moQt} />)}
            </div>
          )}
        </div>
        <div className="chan">
          <button type="button" className="nut trang" onClick={chepLink}>🔗 Chép liên kết</button>
          <span style={{ flex: 1 }} />
          {!soTay && <>
            <button type="button" className="nut trang" disabled={viTri <= 0} onClick={() => moQt(ds[viTri - 1].ma)}>← {ds[viTri - 1]?.ma || ''}</button>
            <button type="button" className="nut trang" disabled={viTri >= ds.length - 1} onClick={() => moQt(ds[viTri + 1].ma)}>{ds[viTri + 1]?.ma || ''} →</button>
          </>}
        </div>
      </aside>
    </>
  )
}

export default function TrangQuyTrinh({ noiDung }) {
  const ds = noiDung.quyTrinh
  const theoMa = useMemo(() => Object.fromEntries(ds.map(q => [q.ma, q])), [ds])
  const [mo, setMo] = useState(null)        // { ma: 'QT.06' | 'SO-TAY', tab, neo }
  const [tim, setTim] = useState('')

  // Chỉ mục tìm: mỗi khối một dòng, nhớ tiêu đề mục 2.x gần nhất để nhảy tới
  const chiMuc = useMemo(() => ds.flatMap(q => {
    let neo = null, tieu = ''
    return q.khoi.map(k => {
      if (k.t === 'h2') { neo = k.id; tieu = k.text } else if (k.t === 'h1') { neo = k.id; tieu = k.text }
      const chu = chuKhoi(k)
      return { ma: q.ma, neo, tieu, chu, khong: boDau(chu) }
    }).concat([{ ma: q.ma, neo: null, tieu: '', chu: q.ten, khong: boDau(q.ten) }])
  }), [ds])

  const ketQua = useMemo(() => {
    const tu = boDau(tim.trim()).split(/\s+/).filter(Boolean)
    if (!tu.length) return null
    const cum = tu.join(' ')
    // khớp nguyên cụm lên trước, khớp rời từng chữ xuống sau
    const kq = chiMuc.filter(d => tu.every(t => d.khong.includes(t)))
      .sort((a, b) => (a.khong.includes(cum) ? 0 : 1) - (b.khong.includes(cum) ? 0 : 1))
    const daCo = new Set(), gon = []
    for (const d of kq) { const k = d.ma + '|' + d.neo; if (!daCo.has(k)) { daCo.add(k); gon.push(d) } }
    return gon
  }, [tim, chiMuc])
  const maTrung = ketQua ? new Set(ketQua.map(d => d.ma)) : null

  const moQt = (ma, neo = null) => {
    if (ma === 'SO-TAY') setMo({ ma, tab: 'pdf', neo: null })
    else if (theoMa[ma]) setMo({ ma, tab: neo ? tabCuaNeo(theoMa[ma], neo) : 'tom', neo })
  }

  // Liên kết thẳng ?qt=QT.06#m-3-4 + giữ URL theo quy trình đang mở (chép gửi đồng nghiệp)
  useEffect(() => {
    const p = new URLSearchParams(location.search).get('qt')
    if (p) moQt(p.toUpperCase(), location.hash.slice(1) || null) // eslint-disable-line react-hooks/set-state-in-effect
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const url = mo ? '/quy-trinh?qt=' + mo.ma + (mo.neo ? '#' + mo.neo : '') : '/quy-trinh'
    history.replaceState(null, '', url)
    if (!mo) return
    const esc = e => { if (e.key === 'Escape') setMo(null) }
    window.addEventListener('keydown', esc)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', esc); document.body.style.overflow = '' }
  }, [mo])

  const veThe = ({ ma, phu, lop = '' }) => {
    const q = theoMa[ma]; if (!q) return null
    const lopTim = maTrung ? (maTrung.has(ma) ? ' trung' : ' mo-nhat') : ''
    return (
      <button key={ma} type="button" className={'the ' + lop + lopTim} onClick={() => moQt(ma)}>
        <span className="ma">{ma}</span>
        <div><b>{tenNgan(q.ten)}</b><small>{phu}</small></div>
      </button>
    )
  }

  // Đoạn trích quanh chỗ khớp: ưu tiên khớp NGUYÊN cụm gõ ("no ton" → "nợ tồn"), không có thì lấy từ đầu tiên.
  // boDau giữ nguyên độ dài chuỗi NFC (mỗi chữ có dấu dựng sẵn → 1 chữ) nên vị trí dùng chung được.
  const toDam = (chu) => {
    const cum = boDau(tim.trim()).replace(/\s+/g, ' ')
    const khong = boDau(chu)
    let vt = khong.indexOf(cum), dai = cum.length
    if (vt < 0) { const tu = cum.split(' ')[0]; vt = khong.indexOf(tu); dai = tu.length }
    if (vt < 0) return chu.length > 160 ? chu.slice(0, 160) + '…' : chu
    const dau = Math.max(0, vt - 60), cuoi = Math.min(chu.length, vt + dai + 100)
    return <>{dau > 0 && '…'}{chu.slice(dau, vt)}<mark>{chu.slice(vt, vt + dai)}</mark>{chu.slice(vt + dai, cuoi)}{cuoi < chu.length && '…'}</>
  }

  const q0 = ds[0]
  return (
    <div className="iso-ui">
      <div className="dau">
        <div className="hang">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-savitax.png" alt="Savitax" />
          <div style={{ flex: 1, minWidth: 240 }}>
            <h1>Quy trình ISO 9001:2015</h1>
            <p>11 quy trình làm việc của Savitax theo vòng đời một khách hàng — bấm vào quy trình để đọc, cột “Làm ở đâu” mở thẳng trang app.</p>
          </div>
        </div>
        <div className="cong-cu">
          <button type="button" className="nut do" onClick={() => moQt('SO-TAY')}>📕 Sổ tay ISO</button>
          <input value={tim} onChange={e => setTim(e.target.value)} placeholder="🔍 Tìm trong 11 quy trình — vd: nợ tồn, ĐNTT, thư mục, bàn giao, KPI…" />
          <span className="hieu-luc">Phiên bản {q0?.phienBan} · hiệu lực {q0?.hieuLuc}</span>
        </div>
      </div>

      {ketQua && (
        <div className="ket-qua">
          {ketQua.length === 0 ? <p style={{ padding: 8, fontSize: 13, color: '#6B7280' }}>Không thấy “{tim}” trong 11 quy trình.</p>
            : ketQua.slice(0, 40).map((d, i) => (
              <button key={i} type="button" onClick={() => moQt(d.ma, d.neo)}>
                <span className="ma" style={{ padding: '4px 6px', minWidth: 50 }}>{d.ma}</span>
                <div style={{ minWidth: 0 }}>
                  <b style={{ fontSize: 13 }}>{d.tieu || tenNgan(theoMa[d.ma].ten)}</b>
                  <small>{toDam(d.chu)}</small>
                </div>
              </button>
            ))}
          {ketQua.length > 40 && <p style={{ padding: 8, fontSize: 12, color: '#6B7280' }}>… còn {ketQua.length - 40} chỗ khác — gõ thêm chữ để thu hẹp.</p>}
        </div>
      )}

      <div className="sodo">
        <div className="pha">
          <h3>① TRƯỚC HỢP ĐỒNG</h3>
          {SO_DO.truoc.map((t, i) => <Fragment key={t.ma}>{i > 0 && <div className="xuong">▼</div>}{veThe(t)}</Fragment>)}
        </div>
        <div className="mui">➜</div>
        <div className="pha">
          <h3>② PHỤC VỤ HÀNG THÁNG — lặp lại mỗi kỳ</h3>
          <div className="vong">
            {/* Vòng elip LIỀN MẠCH chạy qua 3 thẻ (tâm 300,150 · bán trục 215×108 trong khung 600×300 — .vong giữ đúng tỉ lệ
                này nên thẻ đặt theo % nằm đúng trên vòng). Mỗi đoạn giữa hai thẻ một đầu mũi tên, theo chiều kim đồng hồ:
                QT.05 (trên) → QT.06 (dưới phải) → QT.04 (dưới trái) → QT.05. */}
            <svg className="mui-vong" viewBox="0 0 600 300" aria-hidden="true">
              <defs>
                <linearGradient id="iso-vong" x1="0" y1="0" x2="600" y2="0" gradientUnits="userSpaceOnUse">
                  <stop offset="0" stopColor="#223E9F" /><stop offset=".5" stopColor="#1B7EB8" /><stop offset="1" stopColor="#1B9668" />
                </linearGradient>
                <marker id="iso-dau" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                  <path d="M0 0 L10 5 L0 10 z" fill="#1B7EB8" />
                </marker>
              </defs>
              <path className="co-dau" d="M300 42 A215 108 0 0 1 494.9 104.3" />
              <path className="co-dau" d="M494.9 104.3 A215 108 0 0 1 300 258" />
              <path className="co-dau" d="M300 258 A215 108 0 0 1 105.1 104.3" />
              <path d="M105.1 104.3 A215 108 0 0 1 300 42" />
            </svg>
            <div className="tron"><div><b>Mỗi tháng / quý</b>theo Checklist<br />mốc ngày 05 → 30</div></div>
            {SO_DO.vong.map((t, i) => veThe({ ...t, lop: 'v' + i }))}
          </div>
        </div>
        <div className="mui">➜</div>
        <div className="pha">
          <h3>③ KẾT THÚC</h3>
          {SO_DO.ketThuc.map(veThe)}
        </div>
      </div>
      {veThe({ ...SO_DO.xuyenSuot, lop: 'xs' })}
      <div className="cl">
        <div className="tieu">⚙ Quản lý chất lượng nội bộ<small>hỗ trợ toàn bộ vòng đời</small></div>
        {SO_DO.chatLuong.map(veThe)}
      </div>

      {mo && (
        <NganDoc q={mo.ma === 'SO-TAY' ? null : theoMa[mo.ma]} ds={ds} tab={mo.tab} neo={mo.neo}
          setTab={tab => setMo(m => ({ ...m, tab, neo: null }))} dong={() => setMo(null)} moQt={moQt} />
      )}
    </div>
  )
}
