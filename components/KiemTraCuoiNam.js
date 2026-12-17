'use client'
// Tab "🧾 Kiểm tra cuối năm" trên thẻ công ty — bảng 20 mục QT.09 mục 3.2 (thay sheet MB14, anh chốt 14/12/2026).
// Nhân viên đánh trạng thái + ghi bằng chứng từng mục; đủ 20 mục Đạt / Không áp dụng thì trưởng phòng nghiệm thu → khoá.
// Luật ở lib/kiemTraCuoiNam.js, máy chủ kiểm lại ở app/api/admin/kiem-tra-cuoi-nam.
import { useEffect, useState } from 'react'
import {
  MUC, SO_MUC, TRANG_THAI, THU_TU_TT, GHI_CHU_TOI_DA, demTrangThai, coTheNghiemThu, namMacDinh,
} from '@/lib/kiemTraCuoiNam'
import { ngayVN } from '@/lib/deadline'

export const MAU_TT = {
  chua: 'bg-gray-100 text-gray-500 border-gray-300',
  dang_xl: 'bg-amber-100 text-amber-800 border-amber-300',
  dat: 'bg-green-100 text-green-800 border-green-400',
  khong_dat: 'bg-red-100 text-red-700 border-red-400',
  kad: 'bg-slate-200 text-slate-600 border-slate-400',
}
const CAN_GHI_CHU = { khong_dat: true, kad: true }
const gioVN = iso => iso ? new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''
const homNayVN = () => { const d = ngayVN(new Date()); return `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}` }
const VIEC = { 'nghiem-thu': 'nghiệm thu', 'mo-lai': 'mở lại' }

export default function KiemTraCuoiNam({ client, namBanDau, onDoi }) {
  const [nam, setNam] = useState(namBanDau || (() => { try { return namMacDinh(homNayVN()) } catch { return new Date().getFullYear() } })())
  const [bang, setBang] = useState(null)
  const [quyen, setQuyen] = useState({ sua: false, nghiemThu: false })
  const [ngoaiDot, setNgoaiDot] = useState(null)
  const [dangTai, setDangTai] = useState(true)
  const [loi, setLoi] = useState('')
  const [nhap, setNhap] = useState({})        // { số mục: { tt, ghiChu } } — phần đang sửa chưa lưu
  const [dangLuu, setDangLuu] = useState(null) // số mục / 'nt'
  const [moCach, setMoCach] = useState(null)
  const [xemNhatKy, setXemNhatKy] = useState(false)

  useEffect(() => { if (namBanDau) setNam(namBanDau) }, [namBanDau])
  useEffect(() => {
    let huy = false
    setDangTai(true); setLoi(''); setNhap({})
    fetch(`/api/admin/kiem-tra-cuoi-nam?clientId=${client.id}&nam=${nam}`).then(r => r.json()).then(j => {
      if (huy) return
      if (j.error) { setLoi(j.error); setBang(null); setQuyen({ sua: false, nghiemThu: false }) }
      else { setBang(j.bang); setQuyen(j.quyen || {}); setNgoaiDot(j.ngoaiDot || null) }
      setDangTai(false)
    }).catch(() => { if (!huy) { setLoi('Không tải được bảng kiểm tra'); setDangTai(false) } })
    return () => { huy = true }
  }, [client.id, nam])

  const muc = bang?.muc || {}
  const daKhoa = !!bang?.nghiemThu
  const suaDuoc = quyen.sua && !daKhoa
  const dem = demTrangThai(muc)
  const nt = coTheNghiemThu(muc)

  const gui = async (than, khoa) => {
    setDangLuu(khoa); setLoi('')
    try {
      const r = await fetch('/api/admin/kiem-tra-cuoi-nam', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId: client.id, nam, ...than }) })
      const j = await r.json()
      if (j.error) { setLoi(j.error); return false }
      setBang(j.bang); if (onDoi) onDoi(j.bang, nam)
      return true
    } catch { setLoi('Lưu thất bại, anh/chị thử lại'); return false }
    finally { setDangLuu(null) }
  }
  const luuMuc = async (so, tt, ghiChu) => {
    if (await gui({ viec: 'muc', so, tt, ghiChu }, so)) setNhap(n => { const m = { ...n }; delete m[so]; return m })
  }
  const doiTt = (so, tt) => {
    const ghiChu = nhap[so]?.ghiChu ?? muc[so]?.ghiChu ?? ''
    if (CAN_GHI_CHU[tt] && !ghiChu.trim()) { setNhap(n => ({ ...n, [so]: { tt, ghiChu } })); return }   // chờ gõ lý do rồi bấm Lưu
    luuMuc(so, tt, ghiChu)
  }
  const nghiemThu = () => { if (confirm(`Nghiệm thu kiểm tra dữ liệu năm ${nam} của ${client.name}?\nNghiệm thu xong bảng sẽ khoá, muốn sửa phải mở lại kèm lý do.`)) gui({ viec: 'nghiem-thu' }, 'nt') }
  const moLai = () => { const lyDo = prompt('Lý do mở lại bảng đã nghiệm thu:'); if (lyDo && lyDo.trim()) gui({ viec: 'mo-lai', lyDo }, 'nt') }

  const namNay = new Date().getFullYear()
  return (
    <div className="mx-3 my-2 bg-white border border-teal-200 rounded-xl overflow-hidden">
      <div className="px-3 py-2 bg-teal-50 border-b border-teal-100 flex items-center gap-2 flex-wrap">
        <p className="text-xs font-bold text-teal-900">🧾 Kiểm tra dữ liệu trước BCTC năm (QT.09 — 20 mục)</p>
        <select value={nam} onChange={e => setNam(Number(e.target.value))} className="text-xs border border-teal-300 rounded-md px-1.5 py-0.5 bg-white">
          {[namNay, namNay - 1, namNay - 2].filter(y => y >= 2024).map(y => <option key={y} value={y}>Năm tài chính {y}</option>)}
        </select>
        {!dangTai && !ngoaiDot && (
          <div className="flex items-center gap-1.5 ml-auto text-[11px]">
            <span className="font-bold text-teal-800">{dem.xong}/{SO_MUC} mục xong</span>
            <div className="w-24 h-2 bg-gray-200 rounded-full overflow-hidden"><div className="h-full bg-teal-500" style={{ width: (dem.xong / SO_MUC * 100) + '%' }} /></div>
            {dem.khong_dat > 0 && <span className="px-1.5 py-0.5 rounded border bg-red-100 text-red-700 border-red-300 font-semibold">{dem.khong_dat} không đạt</span>}
            {dem.dang_xl > 0 && <span className="px-1.5 py-0.5 rounded border bg-amber-100 text-amber-800 border-amber-300">{dem.dang_xl} đang xử lý</span>}
          </div>
        )}
      </div>

      {loi && <p className="px-3 py-2 text-xs text-red-700 bg-red-50 border-b border-red-100">⚠ {loi}</p>}
      {dangTai ? <p className="px-3 py-6 text-xs text-gray-400 text-center">Đang tải…</p>
        : ngoaiDot ? <p className="px-3 py-5 text-xs text-gray-500 text-center">{ngoaiDot} — không thuộc đợt kiểm tra dữ liệu cuối năm.</p>
        : (<>
          {/* Nghiệm thu */}
          <div className={'px-3 py-2 border-b text-xs flex items-center gap-2 flex-wrap ' + (daKhoa ? 'bg-green-50 border-green-200' : 'bg-white border-gray-100')}>
            {daKhoa ? (<>
              <span className="font-bold text-green-800">✔ Đã nghiệm thu</span>
              <span className="text-green-700">{bang.nghiemThu.ten} · {gioVN(bang.nghiemThu.luc)} — bảng đã khoá</span>
              {quyen.nghiemThu && <button type="button" onClick={moLai} disabled={dangLuu === 'nt'} className="ml-auto px-2.5 py-1 rounded-lg border border-orange-300 text-orange-700 bg-orange-50 hover:bg-orange-100 font-medium">Mở lại</button>}
            </>) : nt.duoc ? (<>
              <span className="font-bold text-teal-800">Đủ 20 mục — chờ trưởng phòng nghiệm thu</span>
              {quyen.nghiemThu
                ? <button type="button" onClick={nghiemThu} disabled={dangLuu === 'nt'} className="ml-auto px-3 py-1 rounded-lg bg-green-600 text-white hover:bg-green-700 font-semibold">{dangLuu === 'nt' ? 'Đang ghi…' : '✔ Nghiệm thu'}</button>
                : <span className="ml-auto text-gray-500">Trưởng phòng bấm nghiệm thu ở đây</span>}
            </>) : (
              <span className="text-gray-600">Còn <b>{nt.con.length}</b> mục chưa Đạt / Không áp dụng: {nt.con.join(', ')}. Đủ 20 mục thì trưởng phòng nghiệm thu.
                {quyen.nghiemThu && ' Mục nào chưa đồng ý, trưởng phòng đổi sang "Không đạt" kèm ghi chú cho nhân viên.'}</span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-teal-700 text-white">
                  <th className="px-2 py-1.5 w-8 border-r border-teal-600">#</th>
                  <th className="px-2 py-1.5 text-left border-r border-teal-600">Nội dung kiểm tra</th>
                  <th className="px-2 py-1.5 w-36 border-r border-teal-600">Trạng thái</th>
                  <th className="px-2 py-1.5 text-left w-[34%]">Ghi chú / bằng chứng</th>
                </tr>
              </thead>
              <tbody>
                {MUC.map((m, i) => {
                  const luu = muc[m.so]
                  const dang = nhap[m.so]
                  const tt = dang?.tt ?? luu?.tt ?? 'chua'
                  const ghiChu = dang?.ghiChu ?? luu?.ghiChu ?? ''
                  const coSua = dang && (dang.tt !== (luu?.tt ?? 'chua') || (dang.ghiChu ?? '') !== (luu?.ghiChu ?? ''))
                  const thieuGhiChu = CAN_GHI_CHU[tt] && !ghiChu.trim()
                  return (
                    <tr key={m.so} className={'border-t border-gray-200 align-top ' + (i % 2 ? 'bg-gray-50' : 'bg-white')}>
                      <td className="px-2 py-1.5 text-center font-bold text-teal-800 border-r border-gray-200">{m.so}</td>
                      <td className="px-2 py-1.5 border-r border-gray-200">
                        <button type="button" onClick={() => setMoCach(moCach === m.so ? null : m.so)} className="text-left font-semibold text-gray-800 hover:text-teal-700">
                          {m.ten} <span className="text-[10px] font-normal text-teal-600">{moCach === m.so ? '▲ ẩn' : '▼ cách kiểm'}</span>
                        </button>
                        {moCach === m.so && (
                          <div className="mt-1 text-[11px] text-gray-600 leading-relaxed">
                            <p>{m.kiem}</p>
                            <p className="mt-0.5 text-gray-500"><b>Báo cáo đối chiếu:</b> {m.nguon}</p>
                          </div>
                        )}
                        {luu?.luc && <p className="text-[10px] text-gray-400 mt-0.5">{luu.ten} · {gioVN(luu.luc)}</p>}
                      </td>
                      <td className="px-2 py-1.5 border-r border-gray-200">
                        <select value={tt} disabled={!suaDuoc || dangLuu === m.so} onChange={e => doiTt(m.so, e.target.value)}
                          className={'w-full text-xs font-semibold border rounded-md px-1 py-1 disabled:opacity-80 ' + MAU_TT[tt]}>
                          {THU_TU_TT.map(k => <option key={k} value={k}>{TRANG_THAI[k]}</option>)}
                        </select>
                      </td>
                      <td className="px-2 py-1.5">
                        <div className="flex items-start gap-1">
                          <textarea rows={1} value={ghiChu} disabled={!suaDuoc} maxLength={GHI_CHU_TOI_DA}
                            placeholder={thieuGhiChu ? 'Bắt buộc ghi lý do…' : suaDuoc ? 'Số liệu, file, lý do…' : ''}
                            onChange={e => setNhap(n => ({ ...n, [m.so]: { tt, ghiChu: e.target.value } }))}
                            className={'flex-1 text-xs border rounded-md px-1.5 py-1 resize-y min-h-[26px] disabled:bg-transparent disabled:border-transparent disabled:text-gray-600 ' + (thieuGhiChu ? 'border-red-400 bg-red-50' : 'border-gray-300')} />
                          {coSua && suaDuoc && (
                            <button type="button" disabled={thieuGhiChu || dangLuu === m.so} onClick={() => luuMuc(m.so, tt, ghiChu)}
                              className="px-2 py-1 rounded-md bg-teal-600 text-white font-semibold disabled:opacity-40 hover:bg-teal-700 flex-shrink-0">{dangLuu === m.so ? '…' : 'Lưu'}</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {(bang?.nhatKy?.length > 0 || bang?.moLai?.length > 0) && (
            <div className="px-3 py-2 border-t border-gray-100 text-[11px] text-gray-500">
              <button type="button" onClick={() => setXemNhatKy(!xemNhatKy)} className="text-teal-700 hover:underline">{xemNhatKy ? '▲ Ẩn nhật ký' : `▼ Nhật ký (${bang.nhatKy.length} thao tác gần nhất)`}</button>
              {bang.moLai?.length > 0 && <span className="ml-2 text-orange-700">Đã mở lại {bang.moLai.length} lần — gần nhất: {bang.moLai.at(-1).ten}, “{bang.moLai.at(-1).lyDo}”</span>}
              {xemNhatKy && (
                <ul className="mt-1 space-y-0.5 max-h-40 overflow-y-auto">
                  {[...bang.nhatKy].reverse().map((n, k) => (
                    <li key={k}>{gioVN(n.luc)} · {n.ten || '—'} · {n.viec === 'muc'
                      ? `mục ${n.so}: ${TRANG_THAI[n.tu] || n.tu} → ${TRANG_THAI[n.den] || n.den}`
                      : (VIEC[n.viec] || n.viec) + (n.viec === 'mo-lai' && n.den ? ` (${n.den})` : '')}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>)}
    </div>
  )
}
