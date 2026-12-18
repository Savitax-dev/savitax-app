'use client'
// Tiến độ kiểm tra dữ liệu cuối năm — 20 mục QT.09 (thay sheet "Check các báo cáo trên phần mềm" của SVT.MB14, anh chốt 14/12/2026).
// Nhân viên thấy công ty mình phụ trách, trưởng phòng thấy phòng mình, quản trị thấy hết (máy chủ lọc). Đánh trạng thái + nghiệm thu
// làm ở tab "🧾 Kiểm tra cuối năm" trên thẻ công ty; trang này chỉ xem tiến độ + xuất Excel.
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import AppShell from '@/components/AppShell'
import { createClient } from '@/lib/supabase'
import KiemTraCuoiNam, { MAU_TT } from '@/components/KiemTraCuoiNam'
import { MUC, SO_MUC, TRANG_THAI, TEN_TINH_TRANG, tinhTrangBang, tongHop, namMacDinh } from '@/lib/kiemTraCuoiNam'
import { ngayVN } from '@/lib/deadline'

const KY_HIEU = { chua: '', dang_xl: '…', dat: '✓', khong_dat: '✗', kad: '–' }
const MAU_TINH_TRANG = {
  chua: 'bg-gray-100 text-gray-500 border-gray-300', dang: 'bg-amber-100 text-amber-800 border-amber-300',
  cho_nt: 'bg-sky-100 text-sky-800 border-sky-300', da_nt: 'bg-green-100 text-green-800 border-green-400',
}
const ngayGio = iso => iso ? new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''
const bangCua = c => ({ muc: Object.fromEntries(c.tt.map((t, i) => [i + 1, { tt: t }])), nghiem_thu_luc: c.nghiemThu?.luc || null })
const khongDau = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

export default function TrangKiemTraCuoiNam() {
  const router = useRouter()
  const [san, setSan] = useState(false)
  const [nam, setNam] = useState(() => { const d = ngayVN(new Date()); return namMacDinh(`${d.year}-${String(d.month).padStart(2, '0')}-01`) })
  const [ds, setDs] = useState(null)
  const [loi, setLoi] = useState('')
  const [locPhong, setLocPhong] = useState('')
  const [locNV, setLocNV] = useState('')
  const [locTT, setLocTT] = useState('')
  const [tim, setTim] = useState('')
  const [laIso, setLaIso] = useState(false)
  const [moCty, setMoCty] = useState(null)   // Ban ISO: công ty đang mở bảng 20 mục để xem / đọc đối chứng
  const [lanTai, setLanTai] = useState(0)

  useEffect(() => {
    ;(async () => {
      const { data: sd } = await createClient().auth.getSession()
      if (!sd.session) { router.push('/login'); return }
      setSan(true)
    })()
  }, [router])

  useEffect(() => {
    if (!san) return
    let huy = false
    setDs(null); setLoi('')
    fetch(`/api/admin/kiem-tra-cuoi-nam?tongHop=1&nam=${nam}`).then(r => r.json()).then(j => {
      if (huy) return
      if (j.error) { setLoi(j.error); setDs([]) } else { setLaIso(!!j.iso); setDs((j.congTy || []).map(c => ({ ...c, tinhTrang: tinhTrangBang(bangCua(c)) }))) }
    }).catch(() => { if (!huy) { setLoi('Không tải được dữ liệu'); setDs([]) } })
    return () => { huy = true }
  }, [san, nam, lanTai])

  const dsPhong = useMemo(() => [...new Set((ds || []).map(c => c.phong))].sort((a, b) => a.localeCompare(b, 'vi')), [ds])
  const dsNV = useMemo(() => [...new Set((ds || []).filter(c => !locPhong || c.phong === locPhong).map(c => c.nhanVien))].sort((a, b) => a.localeCompare(b, 'vi')), [ds, locPhong])
  const loc = useMemo(() => {
    const t = khongDau(tim.trim())
    return (ds || []).filter(c => (!locPhong || c.phong === locPhong) && (!locNV || c.nhanVien === locNV) && (!locTT || c.tinhTrang === locTT)
      && (!t || khongDau(c.ten).includes(t) || khongDau(c.maKH).includes(t)))
  }, [ds, locPhong, locNV, locTT, tim])
  const tong = useMemo(() => tongHop(loc.map(bangCua)), [loc])
  // Tiến độ theo phòng → nhân viên (tính trên danh sách đã lọc phòng / nhân viên, KHÔNG lọc theo tình trạng để mẫu số đúng)
  const theoNV = useMemo(() => {
    const nhom = new Map()
    for (const c of (ds || []).filter(c => (!locPhong || c.phong === locPhong) && (!locNV || c.nhanVien === locNV))) {
      const k = c.phong + '|' + c.nhanVien
      if (!nhom.has(k)) nhom.set(k, { phong: c.phong, nhanVien: c.nhanVien, ds: [] })
      nhom.get(k).ds.push(bangCua(c))
    }
    return [...nhom.values()].map(n => ({ ...n, t: tongHop(n.ds) }))
  }, [ds, locPhong, locNV])

  const xuatExcel = async () => {
    const { soExcelMoi, themSheetMang, taiVeExcel } = await import('@/lib/excelDep')
    const wb = await soExcelMoi()
    const all = tongHop((ds || []).map(bangCua))
    themSheetMang(wb, 'Tiến độ', [
      [`KIỂM TRA DỮ LIỆU TRƯỚC BCTC NĂM ${nam} — TIẾN ĐỘ 20 MỤC (SVT.QT.09)`],
      [`Lập ${new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })} · ${all.soCty} công ty · đã nghiệm thu ${all.daNghiemThu} (${all.pctNghiemThu}%) · mục đã xong ${all.mucXong}/${all.tongMuc} (${all.pctMuc}%)`],
      ['Phòng', 'Nhân viên phụ trách', 'Số công ty', 'Đã nghiệm thu', 'Chờ nghiệm thu', 'Đang kiểm', 'Chưa làm', 'Mục không đạt', 'Mục đã xong', 'Tổng mục', '% mục xong', '% nghiệm thu'],
      ...theoNV.map(n => [n.phong, n.nhanVien, n.t.soCty, n.t.daNghiemThu, n.t.choNghiemThu, n.t.dangKiem, n.t.chuaLam, n.t.khongDat, n.t.mucXong, n.t.tongMuc, n.t.pctMuc / 100, n.t.pctNghiemThu / 100]),
      ['TỔNG CỘNG', '', all.soCty, all.daNghiemThu, all.choNghiemThu, all.dangKiem, all.chuaLam, all.khongDat, all.mucXong, all.tongMuc, all.pctMuc / 100, all.pctNghiemThu / 100],
    ], { doRong: [22, 28, 11, 13, 13, 11, 10, 13, 12, 10, 11, 12], cotPhanTram: [10, 11] })
    themSheetMang(wb, 'Từng công ty', [
      [`KIỂM TRA DỮ LIỆU TRƯỚC BCTC NĂM ${nam} — TỪNG CÔNG TY`],
      ['✓ Đạt · ✗ Không đạt · … Đang xử lý · – Không áp dụng · (trống) Chưa kiểm'],
      ['STT', 'Mã KH', 'Công ty', 'Phòng', 'Nhân viên phụ trách', ...MUC.map(m => String(m.so)), 'Mục xong', 'Tình trạng', 'Người nghiệm thu', 'Ngày nghiệm thu', 'Mục không đạt / đang xử lý (ghi chú)'],
      ...(ds || []).map((c, i) => [i + 1, c.maKH, c.ten, c.phong, c.nhanVien, ...c.tt.map(t => KY_HIEU[t]),
        c.tt.filter(t => t === 'dat' || t === 'kad').length, TEN_TINH_TRANG[c.tinhTrang], c.nghiemThu?.ten || '', ngayGio(c.nghiemThu?.luc),
        c.tt.map((t, k) => (t === 'khong_dat' || t === 'dang_xl') ? `${k + 1}: ${c.ghiChu?.[k + 1] || TRANG_THAI[t]}` : '').filter(Boolean).join(' | ')]),
    ], { doRong: [5, 10, 38, 18, 24, ...MUC.map(() => 3.6), 9, 16, 22, 15, 60] })
    themSheetMang(wb, '20 mục', [
      ['20 MỤC KIỂM TRA DỮ LIỆU TRƯỚC BCTC NĂM (SVT.QT.09 mục 3.2)'],
      ['STT', 'Nội dung', 'Cách kiểm', 'Báo cáo đối chiếu'],
      ...MUC.map(m => [m.so, m.ten, m.kiem, m.nguon]),
    ], { doRong: [5, 34, 90, 60] })
    await taiVeExcel(wb, `KiemTraCuoiNam_${nam}.xlsx`)
  }

  const namNay = new Date().getFullYear()
  const the = (nhan, so, phu, mau) => (
    <div className={'rounded-xl border px-3 py-2 ' + mau}>
      <p className="text-[11px] font-medium opacity-80">{nhan}</p>
      <p className="text-xl font-bold leading-tight">{so}</p>
      {phu && <p className="text-[11px] opacity-80">{phu}</p>}
    </div>
  )

  return (
    <AppShell>
      <div className="p-4 md:p-6 w-full">
        <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Kiểm tra dữ liệu cuối năm</h1>
            <p className="text-xs text-gray-500 mt-0.5">Tiến độ 20 mục trước BCTC năm (QT.09). Đánh trạng thái và nghiệm thu ở tab “🧾 Kiểm tra cuối năm” trên thẻ từng công ty.</p>
          </div>
          <div className="flex items-center gap-2">
            <select value={nam} onChange={e => setNam(Number(e.target.value))} className="text-sm border border-gray-300 rounded-lg px-2 py-1.5 bg-white font-semibold">
              {[namNay, namNay - 1, namNay - 2].filter(y => y >= 2024).map(y => <option key={y} value={y}>Năm tài chính {y}</option>)}
            </select>
            <button type="button" onClick={xuatExcel} disabled={!ds?.length} className="text-sm px-3 py-1.5 rounded-lg bg-green-600 text-white font-semibold hover:bg-green-700 disabled:opacity-40">⬇ Excel</button>
          </div>
        </div>

        {loi && <p className="mb-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">⚠ {loi}</p>}
        {ds === null ? <p className="text-sm text-gray-400 py-10 text-center">Đang tải…</p> : (<>
          <div className="grid grid-cols-2 md:grid-cols-6 gap-2 mb-3">
            {the('Công ty trong đợt', tong.soCty, 'đang lọc', 'bg-white border-gray-200 text-gray-800')}
            {the('Đã nghiệm thu', tong.daNghiemThu, tong.pctNghiemThu + '%', 'bg-green-50 border-green-300 text-green-800')}
            {the('Chờ nghiệm thu', tong.choNghiemThu, 'đủ 20 mục', 'bg-sky-50 border-sky-300 text-sky-800')}
            {the('Đang kiểm', tong.dangKiem, null, 'bg-amber-50 border-amber-300 text-amber-800')}
            {the('Chưa làm', tong.chuaLam, null, 'bg-gray-50 border-gray-300 text-gray-600')}
            {the('Mục đã xong', `${tong.mucXong}/${tong.tongMuc}`, `${tong.pctMuc}% · ${tong.khongDat} không đạt`, 'bg-teal-50 border-teal-300 text-teal-800')}
          </div>

          <div className="flex items-center gap-2 flex-wrap mb-3 text-sm">
            {dsPhong.length > 1 && (
              <select value={locPhong} onChange={e => { setLocPhong(e.target.value); setLocNV('') }} className="border border-gray-300 rounded-lg px-2 py-1.5 bg-white">
                <option value="">Tất cả phòng</option>{dsPhong.map(p => <option key={p}>{p}</option>)}
              </select>
            )}
            {dsNV.length > 1 && (
              <select value={locNV} onChange={e => setLocNV(e.target.value)} className="border border-gray-300 rounded-lg px-2 py-1.5 bg-white">
                <option value="">Tất cả nhân viên</option>{dsNV.map(p => <option key={p}>{p}</option>)}
              </select>
            )}
            <select value={locTT} onChange={e => setLocTT(e.target.value)} className="border border-gray-300 rounded-lg px-2 py-1.5 bg-white">
              <option value="">Mọi tình trạng</option>{Object.entries(TEN_TINH_TRANG).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input value={tim} onChange={e => setTim(e.target.value)} placeholder="Tìm tên / mã KH…" className="border border-gray-300 rounded-lg px-2 py-1.5 w-52" />
            <span className="text-xs text-gray-500 ml-auto">
              {Object.entries(KY_HIEU).map(([k, v]) => <span key={k} className={'inline-block mr-1 px-1.5 py-0.5 rounded border text-[11px] ' + MAU_TT[k]}>{v || '·'} {TRANG_THAI[k]}</span>)}
            </span>
          </div>

          {theoNV.length > 1 && (
            <div className="mb-4 overflow-x-auto border border-gray-300 rounded-xl">
              <table className="w-full text-xs border-collapse">
                <thead><tr className="bg-[#8B1A1A] text-white">
                  {['Phòng', 'Nhân viên phụ trách', 'Số công ty', 'Đã nghiệm thu', 'Chờ nghiệm thu', 'Đang kiểm', 'Chưa làm', 'Mục không đạt', 'Mục đã xong'].map(h => <th key={h} className="px-2 py-1.5 border-r border-[#a33] last:border-r-0 text-left whitespace-nowrap">{h}</th>)}
                </tr></thead>
                <tbody>
                  {theoNV.map((n, i) => (
                    <tr key={n.phong + n.nhanVien} className={'border-t border-gray-200 ' + (i % 2 ? 'bg-amber-50/40' : 'bg-white')}>
                      <td className="px-2 py-1 border-r border-gray-200 font-medium">{n.phong}</td>
                      <td className="px-2 py-1 border-r border-gray-200">
                        <button type="button" className="hover:underline text-left" onClick={() => { setLocPhong(n.phong); setLocNV(n.nhanVien) }}>{n.nhanVien}</button></td>
                      <td className="px-2 py-1 border-r border-gray-200 text-center">{n.t.soCty}</td>
                      <td className="px-2 py-1 border-r border-gray-200 text-center font-semibold text-green-700">{n.t.daNghiemThu} <span className="font-normal text-gray-400">({n.t.pctNghiemThu}%)</span></td>
                      <td className="px-2 py-1 border-r border-gray-200 text-center text-sky-700">{n.t.choNghiemThu || ''}</td>
                      <td className="px-2 py-1 border-r border-gray-200 text-center text-amber-700">{n.t.dangKiem || ''}</td>
                      <td className="px-2 py-1 border-r border-gray-200 text-center text-gray-500">{n.t.chuaLam || ''}</td>
                      <td className="px-2 py-1 border-r border-gray-200 text-center font-semibold text-red-600">{n.t.khongDat || ''}</td>
                      <td className="px-2 py-1">
                        <div className="flex items-center gap-1.5">
                          <div className="w-28 h-2 bg-gray-200 rounded-full overflow-hidden"><div className="h-full bg-teal-500" style={{ width: n.t.pctMuc + '%' }} /></div>
                          <span>{n.t.mucXong}/{n.t.tongMuc} ({n.t.pctMuc}%)</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="overflow-auto border border-gray-300 rounded-xl max-h-[70vh]">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-teal-700 text-white">
                  <th className="px-1.5 py-1.5 border-r border-teal-600 w-8">#</th>
                  <th className="px-2 py-1.5 border-r border-teal-600 text-left">Mã KH</th>
                  <th className="px-2 py-1.5 border-r border-teal-600 text-left min-w-[220px]">Công ty</th>
                  <th className="px-2 py-1.5 border-r border-teal-600 text-left">Nhân viên</th>
                  {MUC.map(m => <th key={m.so} title={m.ten} className="px-0 py-1.5 border-r border-teal-600 w-7 text-center cursor-help">{m.so}</th>)}
                  <th className="px-2 py-1.5 border-r border-teal-600">Xong</th>
                  <th className="px-2 py-1.5 text-left">Tình trạng</th>
                </tr>
              </thead>
              <tbody>
                {loc.length === 0 && <tr><td colSpan={SO_MUC + 6} className="px-3 py-8 text-center text-gray-400">Không có công ty nào</td></tr>}
                {loc.map((c, i) => (
                  <tr key={c.id} className={'border-t border-gray-200 ' + (i % 2 ? 'bg-gray-50' : 'bg-white')}>
                    <td className="px-1.5 py-1 border-r border-gray-200 text-center text-gray-400">{i + 1}</td>
                    <td className="px-2 py-1 border-r border-gray-200 whitespace-nowrap">{c.maKH}</td>
                    <td className="px-2 py-1 border-r border-gray-200 font-medium text-gray-800">
                      {laIso ? <button type="button" onClick={() => setMoCty(c)} title="Ban ISO: mở bảng 20 mục để xem / đọc đối chứng" className="text-left text-indigo-800 hover:underline">{c.ten}</button> : c.ten}
                    </td>
                    <td className="px-2 py-1 border-r border-gray-200 whitespace-nowrap">{c.nhanVien}</td>
                    {c.tt.map((t, k) => (
                      <td key={k} title={`${k + 1}. ${MUC[k].ten} — ${TRANG_THAI[t]}${c.ghiChu?.[k + 1] ? ': ' + c.ghiChu[k + 1] : ''}`}
                        className={'border-r border-gray-200 text-center font-bold ' + MAU_TT[t].replace(/border-\S+/, '')}>{KY_HIEU[t]}</td>
                    ))}
                    <td className="px-2 py-1 border-r border-gray-200 text-center font-semibold">{c.tt.filter(t => t === 'dat' || t === 'kad').length}/{SO_MUC}</td>
                    <td className="px-2 py-1 whitespace-nowrap">
                      <span className={'px-1.5 py-0.5 rounded border font-medium ' + MAU_TINH_TRANG[c.tinhTrang]}>{TEN_TINH_TRANG[c.tinhTrang]}</span>
                      {c.nghiemThu && <span className="ml-1 text-gray-500">{c.nghiemThu.ten} · {ngayGio(c.nghiemThu.luc)}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>)}

        {/* Ban ISO: xem bảng 20 mục của một công ty + trỏ thư mục riêng để đọc đối chứng (chỉ xem — máy chủ không cho sửa) */}
        {moCty && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center p-4 overflow-y-auto" onClick={() => { setMoCty(null); setLanTai(n => n + 1) }}>
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl my-4" onClick={e => e.stopPropagation()}>
              <div className="px-4 py-2.5 border-b border-gray-200 flex items-center gap-2">
                <p className="font-bold text-gray-800">{moCty.ten}</p>
                <span className="text-xs text-gray-500">{moCty.maKH} · {moCty.mst} · {moCty.nhanVien}</span>
                <span className="px-1.5 py-0.5 rounded border border-indigo-300 bg-indigo-50 text-indigo-800 text-[11px] font-medium">Ban ISO — chỉ xem</span>
                <button type="button" onClick={() => { setMoCty(null); setLanTai(n => n + 1) }} className="ml-auto px-3 py-1 rounded-lg border border-gray-300 text-sm text-gray-600 hover:bg-gray-50">Đóng</button>
              </div>
              <KiemTraCuoiNam client={{ id: moCty.id, name: moCty.ten, tax_code: moCty.mst }} namBanDau={nam} />
            </div>
          </div>
        )}
      </div>
    </AppShell>
  )
}
