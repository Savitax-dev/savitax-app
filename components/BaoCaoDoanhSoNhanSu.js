'use client'
// Báo cáo KPI → tab "Doanh số nhân sự" (anh duyệt 06/12/2026, spec docs/spec/bao-cao-doanh-so-nhan-su.md).
// Trưởng phòng xem doanh số từng nhân viên theo tháng (gồm VAT / chưa VAT) so với doanh số tối thiểu, để giao thêm
// công ty cho người còn thiếu. Số = đúng doanh thu bảng lương (phí kế toán công ty phụ trách CHÍNH, quý ÷ 3).
// Máy chủ lọc phạm vi phòng (api/admin/doanh-so-nhan-su) — không có lương / cấp bậc / thưởng ở đây.
import { Fragment, useEffect, useMemo, useState } from 'react'
import { soExcelMoi, themSheetMang, taiVeExcel } from '@/lib/excelDep'

const fmt = n => Number(n || 0).toLocaleString('vi-VN')
const pad = n => String(n).padStart(2, '0')
const lui = (nam, thang, k) => { const s = nam * 12 + thang - 1 - k; return Math.floor(s / 12) + '-' + pad((s % 12) + 1) }
const tenThang = t => 'T' + t.thang + '/' + t.nam

export default function BaoCaoDoanhSoNhanSu({ nam, thang }) {
  const [den, setDen] = useState(nam + '-' + pad(thang))
  const [tu, setTu] = useState(lui(nam, thang, 5))
  useEffect(() => { setDen(nam + '-' + pad(thang)); setTu(lui(nam, thang, 5)) }, [nam, thang])
  const [d, setD] = useState(null)
  const [loi, setLoi] = useState(null)
  const [mo, setMo] = useState(null)
  const [locPhong, setLocPhong] = useState('')
  const [chiThieu, setChiThieu] = useState(false)

  useEffect(() => {
    if (!tu || !den) return
    setD(null); setLoi(null); setMo(null)
    // Đổi khoảng tháng khi lượt trước chưa xong: bỏ kết quả lượt cũ, không cho đè lên lượt mới.
    let cu = false
    fetch('/api/admin/doanh-so-nhan-su?tu=' + tu + '&den=' + den, { cache: 'no-store' })
      .then(r => r.json().then(j => ({ j, cam: r.status === 403 })))
      .then(({ j, cam }) => { if (cu) return; j.error ? setLoi({ text: j.error, cam }) : setD(j) })
      .catch(e => { if (!cu) setLoi({ text: String(e.message || e) }) })
    return () => { cu = true }
  }, [tu, den])

  const thangs = d?.thangs || []
  const cuoi = thangs.length - 1
  const tCuoi = thangs[cuoi]
  const dsPhong = useMemo(() => (d?.phong || []).filter(p => !locPhong || p.id === locPhong), [d, locPhong])
  const soThieu = dsPhong.reduce((a, p) => a + p.dong.filter(x => x.chenhLech !== null && x.chenhLech < 0).length, 0)

  const xuatExcel = async () => {
    const wb = await soExcelMoi()
    const dauCot = ['Phòng', 'Nhân sự']
    for (const t of thangs) dauCot.push(tenThang(t) + ' gồm VAT', tenThang(t) + ' chưa VAT')
    dauCot.push('Tối thiểu (' + tenThang(tCuoi) + ')', 'Chênh lệch ' + tenThang(tCuoi), 'Gợi ý giao thêm')
    const hang = [['DOANH SỐ THEO NHÂN SỰ — ' + tenThang(thangs[0]) + ' ĐẾN ' + tenThang(tCuoi)],
      ['Doanh số = phí dịch vụ kế toán phải thu của công ty phụ trách chính (công ty quý chia 3 cho từng tháng), giống cột doanh thu bảng lương. So tối thiểu theo cột CHƯA VAT. Người phụ trách và phòng lấy theo HIỆN TẠI.'],
      [], dauCot]
    for (const p of dsPhong) {
      for (const x of p.dong) {
        const h = [p.ten, x.ten + (x.laTruongPhong ? ' (TP)' : '')]
        for (const t of x.thang) h.push(t.gomVat, t.chuaVat)
        h.push(x.toiThieu ?? (x.laTruongPhong ? '—' : 'chưa đặt'), x.chenhLech ?? '', x.goiYSoCty ? '≈ ' + x.goiYSoCty + ' công ty' : '')
        hang.push(h)
      }
      const t = ['TỔNG ' + p.ten.toUpperCase(), p.dong.length + ' người']
      for (const x of p.tong) t.push(x.gomVat, x.chuaVat)
      t.push('', '', p.phiBinhQuan ? 'Phí BQ ' + fmt(p.phiBinhQuan) + '/cty' : '')
      hang.push(t)
    }
    const cotTien = []
    for (let k = 2; k < 2 + thangs.length * 2 + 2; k++) cotTien.push(k)
    themSheetMang(wb, 'Theo nhân sự', hang, { doRong: [16, 28, ...thangs.flatMap(() => [14, 14]), 14, 15, 18], cotTien })

    const ct = [['CHI TIẾT CÔNG TY — ' + tenThang(tCuoi)], [],
      ['Phòng', 'Nhân sự', 'Mã KH', 'Công ty', 'Kỳ khai', 'Phí kỳ (gồm VAT)', 'Phí tháng gồm VAT', 'Doanh số chưa VAT']]
    for (const p of dsPhong) for (const x of p.dong) {
      for (const c of x.congTy) ct.push([p.ten, x.ten, c.ma || '', c.ten, c.quy ? 'Quý' : 'Tháng', c.phiKy, c.phiThang, Math.round(c.doanhThu)])
      if (x.congTy.length) ct.push(['', 'Tổng ' + x.ten, '', x.congTy.length + ' công ty', '', '', x.thang[cuoi].gomVat, x.thang[cuoi].chuaVat])
    }
    themSheetMang(wb, 'Chi tiết công ty', ct, { doRong: [16, 26, 12, 44, 9, 16, 16, 16], cotTien: [5, 6, 7] })
    await taiVeExcel(wb, 'Doanh_so_nhan_su_' + tu + '_' + den + '.xlsx')
  }

  const soCot = thangs.length * 2 + 4
  return (
    <div className="space-y-3">
      <style>{CSS}</style>
      <div className="flex flex-wrap items-center gap-2 min-h-[40px]">
        <span className="text-sm text-gray-600">Từ</span>
        <input type="month" value={tu} max={den} onChange={e => e.target.value && setTu(e.target.value)} className="border border-gray-200 bg-white rounded-xl px-3 py-1.5 text-sm" />
        <span className="text-sm text-gray-600">đến</span>
        <input type="month" value={den} min={tu} onChange={e => e.target.value && setDen(e.target.value)} className="border border-gray-200 bg-white rounded-xl px-3 py-1.5 text-sm" />
        {(d?.phong?.length || 0) > 1 && <select value={locPhong} onChange={e => setLocPhong(e.target.value)} className="border border-gray-200 bg-white rounded-xl px-3 py-2 text-sm">
          <option value="">Tất cả phòng</option>
          {d.phong.map(p => <option key={p.id} value={p.id}>{p.ten}</option>)}
        </select>}
        <label className="flex items-center gap-1.5 text-sm text-gray-700 ml-1"><input type="checkbox" checked={chiThieu} onChange={e => setChiThieu(e.target.checked)} /> Chỉ người còn thiếu</label>
        <button onClick={xuatExcel} disabled={!d} className="ml-auto text-sm px-4 py-2 rounded-xl bg-emerald-600 text-white font-semibold shadow-sm disabled:opacity-40">⬇ Xuất Excel</button>
      </div>

      {loi && (loi.cam
        // Trưởng phòng remote / phòng ngoài nghiệp vụ: báo nhẹ, không phải lỗi
        ? <div className="rounded-xl border border-gray-200 bg-gray-50 text-gray-600 px-4 py-3 text-sm">Báo cáo này dành cho phòng nghiệp vụ kế toán (trưởng phòng xem phòng mình). Phòng remote / CTV tính hoa hồng theo tỷ lệ, không có doanh số tối thiểu.</div>
        : <div className="rounded-xl border border-rose-200 bg-rose-50 text-rose-800 px-4 py-3 text-sm">{loi.text}</div>)}
      {!d && !loi && <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-400">Đang tính doanh số…</div>}
      {d && <>
        <div className="rounded-xl border border-amber-200 bg-amber-50 text-amber-900 px-4 py-2.5 text-xs leading-relaxed">
          Doanh số = phí dịch vụ kế toán phải thu của công ty <b>phụ trách chính</b> (công ty khai quý chia 3 cho từng tháng) — giống cột doanh thu
          của bảng lương. So <b>tối thiểu</b> theo cột <b>chưa VAT</b> của {tenThang(tCuoi)}. Người phụ trách và phòng lấy theo <b>hiện tại</b>: công ty đã
          chuyển người thì các tháng cũ cũng tính cho người đang giữ. {soThieu > 0 && <b className="text-rose-700">{soThieu} người còn thiếu doanh số {tenThang(tCuoi)}.</b>}
        </div>
        {!dsPhong.length ? <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-400">Không có phòng nào để xem.</div> : (
          <div className="ds-bang overflow-auto max-h-[calc(100vh-290px)]">
            <table>
              <thead>
                <tr className="h1">
                  <th rowSpan={2} className="cot-ten">Nhân sự</th>
                  {thangs.map((t, k) => <th key={k} colSpan={2} className={'text-center' + (k === cuoi ? ' cuoi' : '')}>{tenThang(t)}</th>)}
                  <th rowSpan={2} className="text-right">Tối thiểu</th>
                  <th rowSpan={2} className="text-right">Chênh lệch {tenThang(tCuoi)}</th>
                  <th rowSpan={2}>Gợi ý giao thêm</th>
                </tr>
                <tr className="h2">
                  {thangs.map((_, k) => <Fragment key={k}><th className="text-right phu">gồm VAT</th><th className={'text-right' + (k === cuoi ? ' cuoi' : '')}>chưa VAT</th></Fragment>)}
                </tr>
              </thead>
              <tbody>
                {dsPhong.map(p => {
                  const dong = chiThieu ? p.dong.filter(x => x.chenhLech !== null && x.chenhLech < 0) : p.dong
                  return (
                    <Fragment key={p.id}>
                      <tr className="phong"><td colSpan={soCot}>
                        <span className="cot-ten-dinh"><b>{p.ten}</b>
                          <span className="ml-2 text-xs font-normal text-gray-500">{p.dong.length} người{p.phiBinhQuan ? ' · phí bình quân ' + fmt(p.phiBinhQuan) + ' đ/công ty/tháng (chưa VAT, ' + tenThang(tCuoi) + ')' : ''}</span></span>
                      </td></tr>
                      {!dong.length && <tr className="n0"><td colSpan={soCot} className="text-center text-gray-400">{chiThieu ? 'Không ai thiếu doanh số.' : 'Chưa có nhân viên.'}</td></tr>}
                      {dong.map((x, i) => {
                        const khoa = p.id + ':' + x.id, n = i % 2 ? 'n1' : 'n0'
                        return (
                          <Fragment key={x.id}>
                            <tr onClick={() => setMo(mo === khoa ? null : khoa)} className={n + ' cursor-pointer' + (mo === khoa ? ' mo' : '')}>
                              <td className="cot-ten">
                                <span className="text-gray-400 mr-1">{mo === khoa ? '▾' : '▸'}</span>
                                <span className="font-semibold text-gray-900">{x.ten}</span>
                                {x.laTruongPhong && <span className="ml-1.5 text-[11px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 font-semibold">TP</span>}
                                {x.nghi && <span className="ml-1.5 text-[11px] text-gray-400">đã nghỉ</span>}
                              </td>
                              {x.thang.map((t, k) => <Fragment key={k}>
                                <td className="so text-gray-400">{t.gomVat ? fmt(t.gomVat) : '–'}</td>
                                <td className={'so ' + (k === cuoi ? 'font-bold text-gray-900' : 'text-gray-800')}>{t.chuaVat ? fmt(t.chuaVat) : '–'}</td>
                              </Fragment>)}
                              <td className="so text-sky-800">{x.laTruongPhong ? <span className="text-gray-300">—</span> : x.toiThieu === null ? <span className="text-xs text-gray-400">chưa đặt</span> : fmt(x.toiThieu)}</td>
                              <td className={'so font-semibold ' + (x.chenhLech === null ? 'text-gray-300' : x.chenhLech < 0 ? 'text-rose-700' : 'text-emerald-700')}>
                                {x.chenhLech === null ? '—' : x.chenhLech < 0 ? 'Thiếu ' + fmt(-x.chenhLech) : x.chenhLech === 0 ? 'Đạt' : 'Vượt ' + fmt(x.chenhLech)}
                              </td>
                              <td className="text-xs whitespace-nowrap">{x.goiYSoCty ? <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-semibold">≈ {x.goiYSoCty} công ty</span> : ''}</td>
                            </tr>
                            {mo === khoa && <tr className="con"><td colSpan={soCot}>
                              {!x.congTy.length ? <div className="text-xs text-gray-400 cot-ten-dinh">Không phụ trách chính công ty nào có phí ở {tenThang(tCuoi)}.</div> : (
                                <table className="ds-con cot-ten-dinh">
                                  <thead><tr><th>Mã KH</th><th>Công ty ({tenThang(tCuoi)})</th><th>Kỳ khai</th><th className="text-right">Phí kỳ</th><th className="text-right">Phí tháng gồm VAT</th><th className="text-right">Doanh số chưa VAT</th></tr></thead>
                                  <tbody>
                                    {[...x.congTy].sort((a, b) => b.doanhThu - a.doanhThu).map(c => (
                                      <tr key={c.id}>
                                        <td className="font-mono text-blue-700">{c.ma || ''}</td>
                                        <td>{c.ten}{c.khongVat && <span className="ml-1 text-[10px] text-amber-700">không VAT</span>}</td>
                                        <td>{c.quy ? 'Quý' : 'Tháng'}</td>
                                        <td className="so">{fmt(c.phiKy)}</td>
                                        <td className="so">{fmt(c.phiThang)}</td>
                                        <td className="so font-semibold">{fmt(Math.round(c.doanhThu))}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              )}
                            </td></tr>}
                          </Fragment>
                        )
                      })}
                      <tr className="tong">
                        <td className="cot-ten">TỔNG {p.ten.toUpperCase()}</td>
                        {p.tong.map((t, k) => <Fragment key={k}><td className="so font-normal">{fmt(t.gomVat)}</td><td className="so">{fmt(t.chuaVat)}</td></Fragment>)}
                        <td colSpan={3}></td>
                      </tr>
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-gray-500">Bấm tên một người để xem danh sách công ty {tenThang(tCuoi)}. Gợi ý “≈ N công ty” = phần thiếu ÷ phí bình quân một công ty của phòng ở {tenThang(tCuoi)}, làm tròn lên — chỉ để tham khảo khi giao thêm công ty. Trưởng phòng không có doanh số tối thiểu.</p>
      </>}
    </div>
  )
}

// Kiểu bảng chuẩn của app (như .pt-bang — anh chốt 26/10/2026): tiêu đề đỏ đô cố định, dòng LIỀN NHAU xen trắng / #F2F6FC,
// có kẻ dọc; bảng cuộn trong khung, cột tên cố định khi kéo ngang.
const CSS = `
.ds-bang { border: 1px solid #DCE2EB; border-radius: 12px; background: #fff; }
.ds-bang > table { border-collapse: separate; border-spacing: 0; min-width: 100%; font-size: 13px; }
.ds-bang > table > thead th { background: #8B1A1A; color: #fff; padding: 0 10px; font-weight: 600; font-size: 12px; position: sticky; z-index: 2; border-right: 1px solid rgba(255,255,255,.22); white-space: nowrap; }
.ds-bang > table > thead th:not(.text-right):not(.text-center) { text-align: left; }
.ds-bang > table > thead tr.h1 th { top: 0; height: 30px; }
.ds-bang > table > thead tr.h2 th { top: 30px; height: 26px; font-weight: 500; border-top: 1px solid rgba(255,255,255,.22); }
.ds-bang > table > thead th.phu { color: rgba(255,255,255,.7); }
.ds-bang > table > thead th.cuoi { background: #6E1414; }
.ds-bang > table > thead th.cot-ten { left: 0; z-index: 3; min-width: 230px; }
.ds-bang > table > tbody > tr > td { background: #fff; padding: 8px 10px; border-bottom: 1px solid #E3E8F0; border-right: 1px solid #E3E8F0; vertical-align: middle; }
.ds-bang > table > tbody > tr > td:last-child { border-right: 0; }
.ds-bang > table > tbody > tr.n1 > td { background: #F2F6FC; }
.ds-bang > table > tbody > tr.n0:hover > td, .ds-bang > table > tbody > tr.n1:hover > td { background: #FFF7E8; }
.ds-bang > table > tbody > tr.mo > td { background: #FFFBF2; }
.ds-bang > table > tbody > tr > td.cot-ten { position: sticky; left: 0; z-index: 1; white-space: nowrap; }
.ds-bang td.so { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.ds-bang > table > tbody > tr.phong > td { background: linear-gradient(90deg,#FBEDED,#FFFFFF 65%); box-shadow: inset 4px 0 0 #8B1A1A; color: #8B1A1A; padding: 9px 12px; }
.ds-bang > table > tbody > tr.tong > td { background: #F3E8E8; font-weight: 700; color: #4A1010; border-bottom: 2px solid #8B1A1A; }
.ds-bang > table > tbody > tr.con > td { background: #FAFAFA; padding: 8px 12px 10px 34px; }
.ds-bang .cot-ten-dinh { position: sticky; left: 12px; display: inline-block; }
.ds-con { border-collapse: collapse; font-size: 12px; background: #fff; border: 1px solid #E3E8F0; }
.ds-con th { background: #F3F4F6; color: #4B5563; font-weight: 600; padding: 5px 10px; text-align: left; border-right: 1px solid #E3E8F0; }
.ds-con td { padding: 4px 10px; border-top: 1px solid #EEF1F5; border-right: 1px solid #EEF1F5; }
.ds-con tr:nth-child(even) td { background: #F7F9FC; }
`
