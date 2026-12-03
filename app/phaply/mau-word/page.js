'use client'
// Phân hệ Pháp lý — MẪU WORD sửa trên app (anh duyệt 03/12/2026, sql/66). Nhân viên sửa thành BẢN NHÁP; TRƯỞNG PHÒNG duyệt mới áp
// dụng (máy chủ kiểm lại: thẻ lạ, điền đủ mọi bộ dữ liệu mẫu, ngắt trang qua PDF VPS). Mẫu viết bằng văn bản nguồn của bộ dựng
// lib/phaply/word/khung.js — CÙNG đường dựng với mẫu trong mã nguồn nên bản in không lệch; khung "Xem nhanh" chỉ để soạn,
// bản in chính xác xem bằng nút PDF. Máy chủ: app/api/admin/phaply/mau-word.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import AppShell from '@/components/AppShell'
import { PageHead, Field, inputCls, btnPrimary, btnGhost, useToast, api, dmyTime, Nhan, ThanhTabNut } from '../_ui'
import { xemNhanh, CSS_XEM_NHANH } from '@/lib/phaply/word/xemNhanh'
import { thuTucLabel, loaiHinhLabel } from '@/lib/phaply/hoSo'

const boDau = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
// tên biến thể thủ tục: tlm_hkd → "Thành lập mới · Hộ kinh doanh"
const TEN_BT = bt => {
  if (bt === 'ban_giao') return 'Bàn giao'
  const hau = bt.endsWith('_hkd') ? '_hkd' : bt.endsWith('_dvpt') ? '_dvpt' : ''
  const p = hau ? bt.slice(0, -hau.length) : bt
  return (thuTucLabel(p) || p) + (hau === '_hkd' ? ' · Hộ kinh doanh' : hau === '_dvpt' ? ' · Đơn vị phụ thuộc' : '')
}
const taiBase64 = (b64, ten, loai) => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: loai }))
  a.download = ten; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

export default function TrangMauWord() {
  const router = useRouter()
  const [ds, setDs] = useState(null)
  const [chon, setChon] = useState(null)
  const [q, setQ] = useState('')
  const [fBt, setFBt] = useState('')
  const [toastNode, toast] = useToast()
  const load = useCallback(async () => {
    const r = await api('/api/admin/phaply/mau-word')
    if (r.status === 401) return router.push('/login')
    if (r.status === 403) return router.push('/dashboard')
    if (!r.ok) return toast(r.data.error || 'Không tải được danh sách mẫu', true)
    setDs(r.data)
  }, [router]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { (async () => { const { data } = await createClient().auth.getSession(); if (!data.session) return router.push('/login'); load() })() }, [load, router])

  const nhom = useMemo(() => {
    if (!ds?.mau) return []
    const k = boDau(q.trim())
    const g = new Map()
    for (const m of ds.mau) {
      if (k && !boDau(m.ten + ' ' + m.ma).includes(k)) continue
      for (const bt of m.thuTuc) {
        if (fBt && bt !== fBt) continue
        const key = bt + '|' + m.dot
        if (!g.has(key)) g.set(key, { bt, dot: m.dot, ten: TEN_BT(bt) + ' — ' + (ds.bo[bt]?.find(b => b.dot === m.dot)?.ten || (m.dot === 'ban_giao' ? 'Biên bản bàn giao' : m.dot)), ds: [] })
        g.get(key).ds.push(m)
      }
    }
    return [...g.values()]
  }, [ds, q, fBt])

  if (!ds) return <AppShell><div className="pl-ui p-8 text-sm text-gray-400">Đang tải…</div></AppShell>
  if (ds.chua_cai) return <AppShell><div className="pl-ui p-8 text-sm">Chưa chạy <code>sql/66_phap_ly_mau_word.sql</code> trên cơ sở dữ liệu này.</div></AppShell>
  const soNhap = ds.mau.filter(m => m.nhap).length, soSua = ds.mau.filter(m => m.ap_dung).length

  return (
    <AppShell>
      <div className="pl-ui">
        <div className="px-4 md:px-6 py-5 space-y-4">
          <PageHead icon="📄" title="Mẫu Word pháp lý" sub={`${ds.mau.length} mẫu · ${soSua} mẫu đã sửa trên app · ${soNhap} bản nháp chờ trưởng phòng duyệt`} />
          <div className="grid grid-cols-1 xl:grid-cols-[320px_1fr] gap-4 items-start">
            <div className="p-panel">
              <div className="p-3 space-y-2 border-b border-gray-100">
                <input className={inputCls} placeholder="🔎 Tìm mẫu…" value={q} onChange={e => setQ(e.target.value)} />
                <select className={inputCls} value={fBt} onChange={e => setFBt(e.target.value)}>
                  <option value="">Mọi thủ tục</option>
                  {Object.keys(ds.bo).map(bt => <option key={bt} value={bt}>{TEN_BT(bt)}</option>)}
                </select>
              </div>
              <div className="max-h-[calc(100vh-260px)] overflow-y-auto p-2">
                {nhom.map(g => (
                  <div key={g.bt + g.dot} className="mb-2">
                    <div className="text-[11px] font-bold text-[#8B1A1A] uppercase tracking-wide px-2 pt-2 pb-1">{g.ten}</div>
                    {g.ds.map(m => (
                      <button key={g.bt + m.ma} onClick={() => setChon(m.ma)}
                        className={'w-full text-left px-3 py-2 rounded-lg text-sm ' + (chon === m.ma ? 'bg-[#FBEDED] ring-1 ring-[#E9C4C4]' : 'hover:bg-gray-50')}>
                        <div className={chon === m.ma ? 'font-bold text-[#8B1A1A]' : 'font-medium'}>{m.ten}</div>
                        <div className="text-[11px] text-gray-500 flex gap-1 flex-wrap items-center mt-0.5">
                          <span>{m.ma}</span><span>· {m.loaiHinh.map(l => loaiHinhLabel(l, true)).join(' / ')}</span>
                          {m.ap_dung ? <Nhan tone="grn">Bản {m.ap_dung}</Nhan> : null}{m.nhap ? <Nhan tone="amb">Nháp</Nhan> : null}{m.an && <Nhan>mẫu thay thế</Nhan>}
                        </div>
                      </button>
                    ))}
                  </div>
                ))}
                {!nhom.length && <div className="text-sm text-gray-500 p-4">Không có mẫu nào khớp.</div>}
              </div>
            </div>
            {chon ? <SuaMau key={chon} ma={chon} truongTatCa={ds.truong} toast={toast} taiLaiDs={load} />
              : <div className="p-panel p-8 text-sm text-gray-500">Chọn một mẫu bên trái để xem / sửa. Sửa xong bấm <b>Lưu nháp</b> — trưởng phòng bấm <b>Duyệt áp dụng</b> thì hồ sơ xuất Word mới dùng bản này.</div>}
          </div>
        </div>
        {toastNode}
      </div>
    </AppShell>
  )
}

function SuaMau({ ma, truongTatCa, toast, taiLaiDs }) {
  const [d, setD] = useState(null)
  const [nguon, setNguon] = useState('')
  const [ghiChu, setGhiChu] = useState('')
  const [tab, setTab] = useState('xem')
  const [kiem, setKiem] = useState(null)        // { loi, canh_bao, ngat }
  const [pdf, setPdf] = useState(null)          // object URL
  const [bo, setBo] = useState('')
  const [dang, setDang] = useState('')
  const vung = useRef(null)
  const load = useCallback(async () => {
    const r = await api('/api/admin/phaply/mau-word?ma=' + encodeURIComponent(ma))
    if (!r.ok) return toast(r.data.error || 'Không tải được mẫu', true)
    setD(r.data)
    setNguon(r.data.nhap?.nguon ?? r.data.ap_dung?.nguon ?? r.data.goc)
    setGhiChu(r.data.nhap?.ghi_chu || '')
    setBo(b => b || r.data.bo_du_lieu[0] || '')
    setKiem(r.data.nhap?.kiem ? { loi: r.data.nhap.kiem.loi || [], canh_bao: r.data.nhap.kiem.canh_bao || [] } : null)
  }, [ma]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [load])
  useEffect(() => () => { if (pdf) URL.revokeObjectURL(pdf) }, [pdf])

  const nhan = useMemo(() => Object.fromEntries((d?.tu_dien || []).flatMap(t => [[t.the, t.nhan], ...(t.truong || []).map(x => [x.the, x.nhan])])), [d])
  const xn = useMemo(() => xemNhanh(nguon, nhan), [nguon, nhan])
  if (!d) return <div className="p-panel p-6 text-sm text-gray-400">Đang tải mẫu…</div>

  const Q = d.quyen
  const banHienTai = d.nhap?.nguon ?? d.ap_dung?.nguon ?? d.goc
  const doi = nguon !== banHienTai
  const goi = async (body, tb) => {
    setDang(body.action)
    const r = await api('/api/admin/phaply/mau-word', { method: 'POST', body: { ma, ...body } })
    setDang('')
    if (!r.ok) { toast(r.data.error || 'Không thực hiện được', true); if (r.data.loi) setKiem({ loi: r.data.loi, canh_bao: r.data.canh_bao || [] }); return null }
    if (tb) toast(tb)
    return r.data
  }
  const chen = s => {
    const el = vung.current
    if (!el) return setNguon(n => n + s)
    const a = el.selectionStart, b = el.selectionEnd
    const moi = nguon.slice(0, a) + s + nguon.slice(b)
    setNguon(moi)
    requestAnimationFrame(() => { el.focus(); el.selectionStart = el.selectionEnd = a + s.length })
  }
  const luuNhap = async () => {
    const r = await goi({ action: 'luu_nhap', nguon, ghi_chu: ghiChu })
    if (!r) return
    setKiem({ loi: r.loi, canh_bao: r.canh_bao })
    toast(r.loi.length ? `Đã lưu nháp — còn ${r.loi.length} lỗi phải sửa trước khi duyệt` : 'Đã lưu nháp — chờ trưởng phòng duyệt', !!r.loi.length)
    load(); taiLaiDs()
  }
  const xemPdf = async () => {
    const r = await goi({ action: 'xem', nguon, bo, kieu: 'pdf' })
    if (!r) return
    setKiem({ loi: r.loi, canh_bao: r.canh_bao, ngat: r.ngat })
    if (r.pdf) { if (pdf) URL.revokeObjectURL(pdf); setPdf(URL.createObjectURL(new Blob([Uint8Array.from(atob(r.pdf), c => c.charCodeAt(0))], { type: 'application/pdf' }))); setTab('pdf') }
  }
  const taiWord = async () => {
    const r = await goi({ action: 'xem', nguon, bo, kieu: 'word' })
    if (!r) return
    setKiem({ loi: r.loi, canh_bao: r.canh_bao })
    if (r.docx) taiBase64(r.docx, `${ma}_${r.bo}_thu.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
  }
  const duyet = async () => {
    if (doi) return toast('Có thay đổi chưa lưu — bấm Lưu nháp trước khi duyệt', true)
    if (!confirm(`Duyệt áp dụng bản nháp mẫu ${ma}? Từ lúc này mọi hồ sơ xuất Word dùng bản này.`)) return
    const r = await goi({ action: 'duyet' })
    if (!r) return
    toast(`Đã áp dụng bản ${r.ban}${r.pdf ? '' : ' (chưa kiểm ngắt trang — chưa cấu hình dịch vụ PDF)'}`)
    setKiem({ loi: [], canh_bao: r.canh_bao, ngat: r.ngat }); load(); taiLaiDs()
  }
  const boNhap = async () => {
    if (!confirm('Bỏ bản nháp này? Nội dung đang sửa sẽ mất.')) return
    if (await goi({ action: 'bo_nhap' }, 'Đã bỏ bản nháp')) { load(); taiLaiDs() }
  }

  const tabs = [['xem', '👁', 'Xem'], ['pdf', '📄', 'Bản in'], ['truong', '🔤', 'Trường'], ['tu_khai', '➕', 'Tự khai'], ['lich_su', '🕘', 'Lịch sử'], ['cu_phap', '❓', 'Cú pháp']]
  return (
    <div className="space-y-3">
      <style>{CSS_XEM_NHANH}</style>
      <div className="p-panel">
        <div className="p-card-h justify-between flex-wrap">
          <span>{d.ten} <span className="text-xs text-gray-500 font-normal">· {ma}</span></span>
          <span className="flex gap-1 flex-wrap">
            {d.nhap ? <Nhan tone="amb">Bản nháp — {d.nhap.ten_nguoi_sua} {dmyTime(d.nhap.updated_at)}</Nhan>
              : d.ap_dung ? <Nhan tone="grn">Đang dùng bản {d.ap_dung.ban} — duyệt {d.ap_dung.ten_nguoi_duyet} {dmyTime(d.ap_dung.duyet_luc)}</Nhan>
                : <Nhan>Đang dùng mẫu gốc</Nhan>}
          </span>
        </div>
        <div className="px-4 py-2 text-xs text-gray-600 flex gap-x-4 gap-y-1 flex-wrap border-b border-gray-100">
          <span>Thủ tục: <b>{d.thuTuc.map(TEN_BT).join(', ')}</b></span>
          <span>Loại hình: <b>{d.loaiHinh.map(l => loaiHinhLabel(l, true)).join(' / ')}</b></span>
          {Object.values(d.nguoiKy)[0] && <span>Người ký: <b>{[...new Set(Object.values(d.nguoiKy))].join(' · ')}</b></span>}
        </div>
        <div className="px-4 py-2.5 flex gap-2 flex-wrap items-center">
          {Q.sua && <button className={btnPrimary + ' p-btn-sm'} disabled={!!dang || !doi && !!d.nhap} onClick={luuNhap}>{dang === 'luu_nhap' ? 'Đang kiểm…' : '💾 Lưu nháp'}</button>}
          {Q.duyet && d.nhap && <button className="p-btn p-btn-sm" style={{ background: '#15803D', color: '#fff', borderColor: '#15803D' }} disabled={!!dang} onClick={duyet}>{dang === 'duyet' ? 'Đang kiểm + đổi PDF…' : '✓ Duyệt áp dụng'}</button>}
          {d.nhap && (Q.duyet || Q.sua) && <button className={btnGhost + ' p-btn-sm'} disabled={!!dang} onClick={boNhap}>Bỏ nháp</button>}
          {doi && <button className={btnGhost + ' p-btn-sm'} onClick={() => setNguon(banHienTai)}>Hoàn tác thay đổi</button>}
          <span className="flex-1" />
          <select className={inputCls + ' !w-auto !h-7 !text-xs'} value={bo} onChange={e => setBo(e.target.value)} title="Bộ dữ liệu mẫu để dựng thử">
            {d.bo_du_lieu.map(k => <option key={k} value={k}>Dữ liệu mẫu: {k}</option>)}
          </select>
          {d.pdf && <button className="p-btn p-btn-sm p-btn-pdf" disabled={!!dang} onClick={xemPdf}>{dang === 'xem' ? 'Đang dựng…' : '📄 Xem PDF + kiểm ngắt trang'}</button>}
          <button className="p-btn p-btn-sm p-btn-w" disabled={!!dang} onClick={taiWord}>⬇ Word thử</button>
        </div>
        {Q.sua && <div className="px-4 pb-3"><input className={inputCls + ' !h-8 !text-xs'} placeholder="Ghi chú lần sửa (VD: sửa câu căn cứ theo TT 121, phòng chốt 03/12)" value={ghiChu} onChange={e => setGhiChu(e.target.value)} /></div>}
      </div>

      {kiem && (kiem.loi?.length || kiem.canh_bao?.length || kiem.ngat) ? (
        <div className="p-panel px-4 py-3 text-sm space-y-1">
          {kiem.loi?.map(x => <div key={x} className="text-red-700">✗ {x}</div>)}
          {kiem.canh_bao?.map(x => <div key={x} className="text-amber-800">⚠ {x}</div>)}
          {(Array.isArray(kiem.ngat) ? kiem.ngat : kiem.ngat ? [kiem.ngat] : []).map((n, i) => (
            <div key={i} className={n.loi?.length ? 'text-red-700' : n.nhac?.length ? 'text-amber-800' : 'text-green-700'}>
              {n.loi?.length ? '✗' : n.nhac?.length ? '⚠' : '✓'} Ngắt trang{n.bo ? ` [${n.bo}]` : ''}: {n.so_trang} trang{n.loi?.length ? ' · ' + n.loi.join(' · ') : ''}{n.nhac?.length ? ' · ' + n.nhac.join(' · ') : ''}{!n.loi?.length && !n.nhac?.length ? ' — không có trang trống bất thường' : ''}
            </div>
          ))}
          {!kiem.loi?.length && <div className="text-green-700">✓ Thẻ hợp lệ, điền đủ dữ liệu mẫu.</div>}
        </div>
      ) : null}

      <div className="grid grid-cols-1 2xl:grid-cols-2 gap-3 items-start">
        <div className="p-panel">
          <div className="p-panel-h flex justify-between items-center"><span>Văn bản nguồn {Q.sua ? '' : '(chỉ xem)'}</span>
            <span className="text-xs font-normal text-gray-500">{doi ? '● có thay đổi chưa lưu' : ''}</span></div>
          <textarea ref={vung} value={nguon} readOnly={!Q.sua} onChange={e => setNguon(e.target.value)} spellCheck={false}
            className="w-full h-[calc(100vh-330px)] min-h-[420px] p-3 text-[12.5px] leading-[1.55] font-mono outline-none resize-y" style={{ tabSize: 2 }} />
        </div>
        <div className="space-y-2">
          <ThanhTabNut ds={tabs} dang={tab} chon={setTab} gon />
          {tab === 'xem' && (
            <div className="p-panel p-4 bg-gray-100 overflow-auto max-h-[calc(100vh-300px)]">
              <div className="xn-trang" style={{ width: xn.ngang ? '297mm' : '210mm', fontSize: xn.co + 'pt' }} dangerouslySetInnerHTML={{ __html: xn.html }} />
              <div className="text-xs text-gray-500 mt-2 text-center">Xem nhanh để soạn — khoảng cách, ngắt trang CHÍNH XÁC xem ở tab Bản in (PDF).</div>
            </div>
          )}
          {tab === 'pdf' && (pdf ? <iframe title="Bản in" src={pdf} className="w-full h-[calc(100vh-300px)] min-h-[500px] rounded-xl border border-gray-200 bg-white" />
            : <div className="p-panel p-6 text-sm text-gray-500">Bấm <b>📄 Xem PDF + kiểm ngắt trang</b> để dựng bản in đúng như khi xuất hồ sơ (đổi PDF ở máy chủ VPS, vài giây).</div>)}
          {tab === 'truong' && <BangTruong tuDien={d.tu_dien} chen={Q.sua ? chen : null} />}
          {tab === 'tu_khai' && <TruongTuKhai thuTuc={d.thuTuc} truong={truongTatCa} Q={Q} toast={toast} xong={() => { taiLaiDs(); load() }} chen={Q.sua ? chen : null} />}
          {tab === 'lich_su' && <LichSu d={d} Q={Q} goi={goi} xong={() => { load(); taiLaiDs() }} xemNguon={n => setNguon(n)} />}
          {tab === 'cu_phap' && <CuPhap chen={Q.sua ? chen : null} />}
        </div>
      </div>
    </div>
  )
}

// Danh sách trường app tự điền — bấm để chèn ô xanh vào chỗ con trỏ
function BangTruong({ tuDien, chen }) {
  const [q, setQ] = useState('')
  const k = boDau(q.trim())
  const ds = tuDien.filter(t => !k || boDau(t.the + ' ' + t.nhan + ' ' + t.vd).includes(k))
  const nhom = [...new Set(ds.map(t => t.nhom))]
  return (
    <div className="p-panel">
      <div className="p-3 border-b border-gray-100"><input className={inputCls} placeholder="🔎 Tìm trường: họ tên, địa chỉ, vốn, MST…" value={q} onChange={e => setQ(e.target.value)} /></div>
      <div className="max-h-[calc(100vh-360px)] overflow-y-auto p-3 space-y-3">
        {nhom.map(n => (
          <div key={n}>
            <div className="text-xs font-bold text-gray-700 mb-1">{n}</div>
            {ds.filter(t => t.nhom === n).map(t => (
              <div key={t.the} className="py-1 border-b border-dashed border-gray-100">
                <div className="flex items-center gap-2 text-sm">
                  <button disabled={!chen} onClick={() => chen(t.loai === 'lap' ? `{#${t.the}}…{/${t.the}}` : t.loai === 'co' ? `{#${t.the}}…{/${t.the}}` : `{${t.the}}`)}
                    className="xn-the !text-[12px] hover:ring-2 hover:ring-blue-300 disabled:cursor-default" title={chen ? 'Bấm để chèn vào chỗ con trỏ' : ''}>{t.nhan}</button>
                  <code className="text-[11px] text-gray-500">{t.loai === 'lap' || t.loai === 'co' ? `{#${t.the}}` : `{${t.the}}`}</code>
                  <span className="text-[11px] text-gray-400 truncate">VD: {t.vd}</span>
                </div>
                {t.truong?.length > 0 && <div className="pl-4 mt-1 flex gap-1 flex-wrap">{t.truong.map(x => (
                  <button key={x.the} disabled={!chen} onClick={() => chen(`{${x.the}}`)} className="text-[11px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 hover:bg-blue-100" title={'VD: ' + x.vd}>{x.nhan}</button>))}</div>}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="px-3 py-2 text-[11px] text-gray-500 border-t border-gray-100">Danh sách (lặp): chèn <code>{'{#ds}…{/ds}'}</code>, trường con đặt giữa hai dấu đó. Có / không: <code>{'{#co}…{/co}'}</code> in khi đúng, <code>{'{^co}…{/co}'}</code> in khi sai.</div>
    </div>
  )
}

// Ô thông tin tự khai báo: thêm trên app → tự hiện ở tab "Thông tin thủ tục" của hồ sơ, mẫu dùng thẻ {tt_<khoá>}
function TruongTuKhai({ thuTuc, truong, Q, toast, xong, chen }) {
  const [f, setF] = useState({ bien_the: thuTuc[0], nhan: '', kieu: 'chu', chon: '', bat_buoc: false, goi_y: '' })
  const set = (k, v) => setF(o => ({ ...o, [k]: v }))
  const cua = truong.filter(o => thuTuc.includes(o.bien_the))
  const luu = async () => {
    const r = await api('/api/admin/phaply/mau-word', { method: 'POST', body: { action: 'luu_truong', ...f, chon: f.chon.split('\n').map(s => s.trim()).filter(Boolean) } })
    if (!r.ok) return toast(r.data.error || 'Không lưu được', true)
    toast(`Đã thêm trường {${r.data.the}} — nhân viên nhập ở tab Thông tin thủ tục của hồ sơ`); setF(o => ({ ...o, nhan: '', chon: '', goi_y: '' })); xong()
  }
  const an = async id => {
    if (!confirm('Ẩn trường này? Hồ sơ không còn ô nhập, mẫu đang dùng thẻ này sẽ in chỗ chấm.')) return
    const r = await api('/api/admin/phaply/mau-word', { method: 'POST', body: { action: 'an_truong', id } })
    if (!r.ok) return toast(r.data.error || 'Không ẩn được', true)
    xong()
  }
  return (
    <div className="p-panel">
      <div className="p-4 text-sm text-gray-600 border-b border-gray-100">Mẫu cần thông tin app chưa có (số quyết định nội bộ, ngày họp…) → thêm trường ở đây. Trường tự hiện ở tab <b>Thông tin thủ tục</b> của hồ sơ cùng thủ tục để nhân viên nhập; mẫu dùng thẻ <code>{'{tt_<khoá>}'}</code>.</div>
      <div className="p-3 space-y-1">
        {!cua.length && <div className="text-sm text-gray-400 px-1">Thủ tục của mẫu này chưa có trường tự khai báo.</div>}
        {cua.map(o => (
          <div key={o.id} className="flex items-center gap-2 text-sm py-1 border-b border-dashed border-gray-100">
            <button disabled={!chen} onClick={() => chen(o.kieu === 'co' ? `{#tt_${o.k}}…{/tt_${o.k}}` : `{tt_${o.k}}`)} className="xn-the !text-[12px]">{o.nhan}</button>
            <code className="text-[11px] text-gray-500">{`{tt_${o.k}}`}</code><span className="text-[11px] text-gray-400">{TEN_BT(o.bien_the)} · {o.kieu}{o.bat_buoc ? ' · bắt buộc' : ''}</span>
            <span className="flex-1" />{Q.duyet && <button className="text-xs text-red-700" onClick={() => an(o.id)}>Ẩn</button>}
          </div>
        ))}
      </div>
      {Q.sua && (
        <div className="p-3 border-t border-gray-100 grid grid-cols-1 md:grid-cols-2 gap-2">
          <Field label="Thủ tục"><select className={inputCls} value={f.bien_the} onChange={e => set('bien_the', e.target.value)}>{thuTuc.map(bt => <option key={bt} value={bt}>{TEN_BT(bt)}</option>)}</select></Field>
          <Field label="Tên trường (hiện cho nhân viên)"><input className={inputCls} value={f.nhan} onChange={e => set('nhan', e.target.value)} placeholder="VD: Số quyết định giải thể" /></Field>
          <Field label="Kiểu"><select className={inputCls} value={f.kieu} onChange={e => set('kieu', e.target.value)}>
            {[['chu', 'Chữ một dòng'], ['dai', 'Đoạn nhiều dòng'], ['ngay', 'Ngày'], ['so', 'Số / tiền'], ['chon', 'Chọn một trong danh sách'], ['co', 'Có / không (ô tick)']].map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
          <Field label="Gợi ý nhập (không bắt buộc)"><input className={inputCls} value={f.goi_y} onChange={e => set('goi_y', e.target.value)} /></Field>
          {f.kieu === 'chon' && <Field label="Các lựa chọn (mỗi dòng một)" className="md:col-span-2"><textarea className={inputCls} rows={3} value={f.chon} onChange={e => set('chon', e.target.value)} /></Field>}
          <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={f.bat_buoc} onChange={e => set('bat_buoc', e.target.checked)} /> Bắt buộc (thiếu thì báo ở “Còn thiếu”)</label>
          <div className="text-right"><button className={btnPrimary + ' p-btn-sm'} disabled={!f.nhan.trim()} onClick={luu}>＋ Thêm trường</button></div>
        </div>
      )}
    </div>
  )
}

function LichSu({ d, Q, goi, xong, xemNguon }) {
  const quayLai = async r => {
    if (!confirm(`Áp dụng lại bản ${r.ban}? Bản đang dùng chuyển thành bản cũ (vẫn quay lại được).`)) return
    if (await goi({ action: 'quay_lai', id: r.id }, `Đã áp dụng lại bản ${r.ban}`)) xong()
  }
  const veGoc = async () => {
    if (!confirm('Về mẫu gốc trong mã nguồn? Các bản đã sửa vẫn giữ trong lịch sử.')) return
    if (await goi({ action: 've_goc' }, 'Đã về mẫu gốc')) xong()
  }
  return (
    <div className="p-panel">
      <table className="p-tbl"><thead><tr><th className="l">Bản</th><th className="l">Ghi chú</th><th className="l">Người sửa / duyệt</th><th></th></tr></thead>
        <tbody>
          <tr><td className="l"><b>Gốc</b></td><td className="l text-xs">Mẫu trong mã nguồn (phòng pháp lý đã chốt)</td><td className="l text-xs">—</td>
            <td className="r whitespace-nowrap"><button className="p-btn p-btn-sm" onClick={() => xemNguon(d.goc)}>Mở</button>
              {Q.duyet && d.ap_dung && <button className="p-btn p-btn-sm ml-1" onClick={veGoc}>Dùng lại</button>}</td></tr>
          {d.lich_su.map(r => (
            <tr key={r.id}>
              <td className="l whitespace-nowrap"><b>Bản {r.ban}</b> {r.trang_thai === 'ap_dung' && <Nhan tone="grn">đang dùng</Nhan>}</td>
              <td className="l text-xs">{r.ghi_chu || '—'}</td>
              <td className="l text-xs">{r.ten_nguoi_sua} · duyệt {r.ten_nguoi_duyet} {dmyTime(r.duyet_luc)}</td>
              <td className="r whitespace-nowrap">{Q.duyet && r.trang_thai === 'cu' && <button className="p-btn p-btn-sm" onClick={() => quayLai(r)}>Dùng lại</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="px-4 py-2 text-xs text-gray-500">“Mở” bản gốc đưa nội dung vào khung soạn (chưa lưu). Mỗi lần duyệt / dùng lại tạo một phiên bản mới — nhật ký hồ sơ ghi tờ nào xuất theo bản mẫu nào.</div>
    </div>
  )
}

const MAU_CU_PHAP = [
  ['Tiêu đề giữa, đậm', '#cb TIÊU ĐỀ'], ['Giữa nghiêng', '#ci (Ký, ghi rõ họ tên)'], ['Phải nghiêng', '#ri …, ngày … tháng … năm …'], ['Trái đậm', '#b 1. Mục'],
  ['Giữ cùng trang với đoạn sau', '#bk Điều 1. …'], ['Thụt đầu dòng', '#t Nội dung'], ['Khoảng cách nhỏ', '~'], ['Chỗ ký (3 dòng trống)', '~~~~'],
  ['Đậm / nghiêng / gạch chân', '**đậm** *nghiêng* __gạch__'], ['Chấm viết tay tới lề phải', 'Họ tên: [...]'], ['Ô vuông', '[ ] chưa · [X] đã · [x:tt_co] theo dữ liệu'],
  ['Khối 2 cột (chữ ký)', '::cot 50/50\n#cb BÊN A\n~~~~\n#cb {dd_ho_ten}\n||\n#cb BÊN B\n~~~~\n#cb {uq_ho_ten}\n::'],
  ['Bảng', '::bang vien 10^ 60< 30>\n#cb STT | #cb Nội dung | #cb Số tiền\n---\n{#ds}{stt} | {ten} | {so_tien}{/ds}\n::'],
]
function CuPhap({ chen }) {
  return (
    <div className="p-panel">
      <table className="p-tbl"><tbody>{MAU_CU_PHAP.map(([n, m]) => (
        <tr key={n}><td className="l text-sm w-[40%]">{n}</td><td className="l"><pre className="text-[11.5px] whitespace-pre-wrap font-mono">{m}</pre></td>
          <td className="r">{chen && <button className="p-btn p-btn-sm" onClick={() => chen((m.includes('\n') ? '\n' : '') + m + '\n')}>Chèn</button>}</td></tr>
      ))}</tbody></table>
      <div className="px-4 py-2 text-xs text-gray-500">Không dùng đánh số trang và ép sang trang — phòng pháp lý chốt 25/11/2026. Dòng bắt đầu <code>{"//"}</code> là ghi chú, không in.</div>
    </div>
  )
}
