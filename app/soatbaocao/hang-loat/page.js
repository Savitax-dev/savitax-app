'use client'
// Soát xét báo cáo — màn "Kiểm tra hàng loạt" (anh yêu cầu 29/11/2026).
//
// Trỏ MỘT lần vào thư mục của một nhân sự (hoặc cả phòng) → app tự tìm các thư mục công ty bên trong (lib/phanTich/hangLoat.js),
// ghép với danh sách công ty (MST tờ khai → mã KH trong tên file → tên thư mục), rồi kiểm kê từng công ty bằng ĐÚNG bộ máy của
// màn Hồ sơ dữ liệu. Chỉ đọc file nhỏ (tờ khai XML, thông báo, bảng kê Excel) — hóa đơn / PDF chỉ đếm tên. Đọc 4 công ty cùng
// lúc, kết quả đọc file nhớ trên máy (khoMay) nên lần sau nhanh. CHỈ ĐỌC, không ghi gì vào Drive, không đổi thư mục đã trỏ
// của từng công ty (chỗ dùng chung với Tờ khai).
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import AppShell from '@/components/AppShell'
import { createClient } from '@/lib/supabase'
import { TabSoat, KieuBang, ChipMau, O_LUOI } from '@/components/phanTich/phanTichUI'
import { Bao } from '@/components/phanTich/ThanhCongTy'
import { DEM, docExcelBuf } from '@/components/phanTich/useHoSoCty'
import { coHoTro, chonThuMucHangLoat, layThuMucHangLoat, quyenDoc, quyenThuMucTreo, CHU_TREO_QUYEN } from '@/lib/phanTich/khoMay'
import { quetCongTy } from '@/lib/phanTich/thuMuc'
import { docToKhaiCuaNam, docBangKeCuaNam } from '@/lib/phanTich/docHoSo'
import { kiemKeNam } from '@/lib/phanTich/kiemKe'
import { timThuMucCongTy, ghepCongTy, tenTrongBoBaoCao, tomTatKiemKe, chayGioiHan } from '@/lib/phanTich/hangLoat'

const SONG_SONG = 4
const CACH_GHEP = { mst: ['MST tờ khai', 'xanhLa'], ma_kh: ['mã KH trong tên file', 'xanhDuong'], ten: ['tên thư mục', 'hoPhach'] }
// Tên ngắn cho cột lưới
const TEN_COT = { 'Tờ khai 01/GTGT': 'Tờ khai GTGT', 'Thông báo chấp nhận': 'TB chấp nhận', 'Bảng kê cổng HĐĐT — mua vào': 'BK cổng mua vào',
  'Bảng kê cổng HĐĐT — bán ra': 'BK cổng bán ra', 'Bảng kê kèm tờ khai (7. BỘ BÁO CÁO)': 'BK kèm tờ khai', 'HĐ mua vào (file XML)': 'HĐ mua vào XML' }
const tenCot = n => TEN_COT[n] || n

// Giữ kết quả trong phiên: chuyển tab rồi quay lại không phải kiểm lại
let NHO = null

export default function TrangHangLoat() {
  return <Suspense fallback={null}><HangLoat /></Suspense>
}

function HangLoat() {
  const router = useRouter()
  const [dsCty, setDsCty] = useState(null)
  const [loi, setLoi] = useState('')
  const [hoTro, setHoTro] = useState(true)          // biết sau khi chạy trên trình duyệt (máy chủ không có window)
  const [tay, setTay] = useState(null)              // thư mục nhân sự / phòng đã trỏ
  const [coQuyen, setCoQuyen] = useState(false)
  const [nam, setNam] = useState(NHO?.nam || new Date().getFullYear())
  const [dong, setDong] = useState(NHO?.dong || [])  // [{ tm, tt: 'cho'|'dang'|'xong'|'loi', g, kk, tom, loi, giay }]
  const [boQua, setBoQua] = useState(NHO?.boQua || [])
  const [dangChay, setDangChay] = useState(false)
  const [buoc, setBuoc] = useState('')
  const [chiThieu, setChiThieu] = useState(false)
  const [mo, setMo] = useState(null)
  const huy = useRef(false)

  useEffect(() => {
    createClient().auth.getSession().then(({ data }) => { if (!data.session) router.replace('/login') })
    setHoTro(coHoTro())
    fetch('/api/admin/phantich/cong-ty').then(r => r.json())
      .then(j => { if (j.error) setLoi(j.error); else setDsCty(j.congTy || []) })
      .catch(e => setLoi(e.message))
    ;(async () => {
      const t = await layThuMucHangLoat()
      if (!t) return
      setTay(t); setCoQuyen(await quyenDoc(t))
      if (quyenThuMucTreo()) setLoi(CHU_TREO_QUYEN)
    })()
    return () => { huy.current = true }
  }, [router])

  useEffect(() => { if (dong.length) NHO = { nam, dong, boQua } }, [nam, dong, boQua])

  async function chon() {
    try { const t = await chonThuMucHangLoat(); setTay(t); setCoQuyen(true); setDong([]); setBoQua([]); NHO = null; await chay(t) }
    catch (e) { if (e?.name !== 'AbortError') setLoi(e.message) }
  }
  async function choPhep() {
    const ok = await quyenDoc(tay, { xinQuyen: true })
    setCoQuyen(ok)
    if (quyenThuMucTreo()) setLoi(CHU_TREO_QUYEN)
    if (ok) await chay(tay)
  }

  async function chay(t = tay, namChay = nam) {
    if (!t || dangChay || !dsCty) return
    setDangChay(true); setLoi(''); setMo(null); huy.current = false
    try {
      setBuoc('Đang tìm thư mục công ty…')
      const tim = await timThuMucCongTy(t)
      setBoQua(tim.boQua)
      const ds = tim.congTy.map(tm => ({ tm, tt: 'cho' }))
      setDong(ds)
      if (!ds.length) { setLoi(`Không thấy thư mục công ty nào trong "${t.name}" (thư mục công ty là thư mục có "2. HỒ SƠ KẾ TOÁN" hoặc thư mục năm bên trong). Trỏ vào thư mục của MỘT nhân sự hoặc MỘT phòng.`); return }
      let xong = 0
      const capNhat = (i, gt) => setDong(cu => { const m = [...cu]; m[i] = { ...m[i], ...gt }; return m })
      await chayGioiHan(ds, SONG_SONG, async (r, i) => {
        if (huy.current) return
        const t0 = Date.now()
        capNhat(i, { tt: 'dang' })
        try {
          const q = await quetCongTy(r.tm.tay)
          const qn = q.nam[namChay]
          if (!qn) { capNhat(i, { tt: 'loi', loi: `Không có thư mục năm ${namChay}` + (Object.keys(q.nam).length ? ` (có ${Object.keys(q.nam).join(', ')})` : '') }); return }
          const dt = await docToKhaiCuaNam(qn, { dem: DEM })
          const g = ghepCongTy({ tenThuMuc: r.tm.ten, mstTk: dt.toKhai.map(x => x.mst), tenKy: tenTrongBoBaoCao(qn) }, dsCty)
          const bk = await docBangKeCuaNam(qn, { dem: DEM, docExcelBuf, mstCty: g.cty?.mst || dt.toKhai[0]?.mst || '' })
          const kyTk = dt.toKhai.find(x => x.loai === '01/GTGT')?.ky?.loai
          const kk = kiemKeNam(qn, dt.toKhai, {
            kyKhai: g.cty?.kyKhai || (kyTk === 'T' ? 'thang' : 'quy'), laHkd: g.cty?.laHkd, batDau: g.cty?.batDau, ngungTu: g.cty?.ngungTu, mstCty: g.cty?.mst,
            loiDoc: dt.loi.length + bk.loi.length, bangKe: bk.bangKe,
          })
          capNhat(i, { tt: 'xong', g, kk, tom: tomTatKiemKe(kk), canhBao: [...(q.canhBao || []), ...kk.canhBao], giay: (Date.now() - t0) / 1000 })
        } catch (e) {
          capNhat(i, { tt: 'loi', loi: e?.name === 'NotFoundError' ? 'Không mở được thư mục (đã đổi tên / di chuyển, hoặc đường dẫn quá 260 ký tự)' : e?.message || String(e) })
        } finally {
          setBuoc(`Đã kiểm ${++xong}/${ds.length} công ty…`)
        }
      })
      if (quyenThuMucTreo()) setLoi(CHU_TREO_QUYEN)
    } catch (e) {
      setLoi(e?.name === 'NotFoundError' ? `Thư mục "${t.name}" không còn ở chỗ cũ — bấm "Chọn thư mục khác".` : 'Không đọc được thư mục: ' + (e?.message || e))
    } finally {
      setDangChay(false); setBuoc('')
    }
  }

  // Cột lưới: hợp các dòng lưới của mọi công ty, giữ thứ tự xuất hiện
  const cot = useMemo(() => {
    const ra = []
    for (const d of dong) for (const l of d.kk?.luoi || []) if (!ra.includes(l.nhan)) ra.push(l.nhan)
    return ra
  }, [dong])
  const xong = dong.filter(d => d.tt === 'xong')
  const coThieu = xong.filter(d => d.tom?.soThieu)
  const chuaGhep = xong.filter(d => !d.g?.cty)
  const hien = chiThieu ? dong.filter(d => d.tom?.soThieu || d.tt === 'loi' || (d.tt === 'xong' && !d.g?.cty)) : dong

  async function taiExcel() {
    const { soExcelMoi, themSheetMang, taiVeExcel } = await import('@/lib/excelDep')
    const wb = await soExcelMoi()
    const chuO = l => (l ? l.o.map(x => `${x.ma.replace(/^T0/, 'T')} ${x.tt === 'co' ? '✓' : x.tt === 'thieu' ? '✗' : x.tt === 'mot_phan' ? '½' : x.tt === 'cho' ? '…' : x.tt === 'kps' ? 'kps' : '·'}`).join('  ') : '')
    themSheetMang(wb, 'Kiểm tra hàng loạt', [
      [`KIỂM TRA HÀNG LOẠT HỒ SƠ — NĂM ${nam} — thư mục "${tay?.name || ''}"`],
      [`✓ đã có · ✗ thiếu · ½ thiếu một phần · … chưa tới hạn nộp · kps không phát sinh · · kỳ chưa kết thúc. Lập ${new Date().toLocaleString('vi-VN')}`],
      ['STT', 'Thư mục', 'Công ty', 'Mã KH', 'Nhân viên phụ trách', 'Nhận theo', ...cot.map(tenCot), 'Số ô thiếu', 'Thiếu', 'Ghi chú'],
      ...dong.map((d, i) => [i + 1, d.tm.duongDan.slice(1).join(' \\ '), d.g?.cty?.ten || '', d.g?.cty?.maKH || '', d.g?.cty?.nhanVien || '',
        d.g?.cty ? CACH_GHEP[d.g.cach]?.[0] || '' : d.tt === 'xong' ? 'CHƯA NHẬN RA CÔNG TY' : '',
        ...cot.map(n => chuO(d.kk?.luoi.find(l => l.nhan === n))), d.tom?.soThieu ?? '', (d.tom?.thieu || []).join('; '),
        d.loi || (d.canhBao || []).join(' | ')]),
    ], { doRong: [6, 34, 40, 12, 22, 18, ...cot.map(() => 26), 10, 60, 60] })
    await taiVeExcel(wb, `KiemTraHangLoat_${(tay?.name || 'thu-muc').replace(/[^\p{L}\p{N}]+/gu, '_')}_${nam}.xlsx`)
  }

  return (
    <AppShell>
      <KieuBang />
      <div className="p-4 md:p-6 w-full">
        <div className="flex items-center gap-3 mb-3">
          <span className="text-2xl">🔎</span>
          <h1 className="text-xl font-bold text-gray-800">Soát xét báo cáo</h1>
          <span className="ml-auto text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">🔒 Chỉ đọc thư mục — không ghi gì vào Drive</span>
        </div>
        <TabSoat />

        {!hoTro && <Bao mau="red">Trình duyệt này không mở được thư mục trên máy. Dùng Chrome hoặc Edge trên máy tính.</Bao>}
        {loi && <Bao mau="red">{loi}</Bao>}

        <div className="rounded-2xl bg-white border border-gray-100 shadow-sm px-4 py-3 mb-4 flex flex-wrap items-center gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-gray-800">Thư mục kiểm tra</p>
            <p className="text-xs text-gray-500 truncate">{tay ? <>📁 <b className="text-gray-700">{tay.name}</b> — app tự tìm các thư mục công ty bên trong (thư mục nhân sự → các công ty; thư mục phòng → từng nhân sự → các công ty)</> : 'Chưa chọn — trỏ vào thư mục của MỘT nhân sự (vd "3. Nguyễn Minh Ngọc") hoặc MỘT phòng'}</p>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <select value={nam} onChange={e => setNam(Number(e.target.value))} disabled={dangChay} className="px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white font-semibold">
              {[0, 1].map(k => new Date().getFullYear() - k).map(n => <option key={n} value={n}>Năm {n}</option>)}
            </select>
            {tay && !coQuyen && <button type="button" onClick={choPhep} className="px-3 py-2 rounded-xl text-sm font-semibold bg-amber-500 text-white hover:bg-amber-600">🔓 Cho phép đọc “{tay.name}”</button>}
            {tay && coQuyen && <button type="button" onClick={() => chay()} disabled={dangChay || !dsCty} className="px-3 py-2 rounded-xl text-sm font-semibold bg-[#8B1A1A] text-white hover:bg-[#6B1212] disabled:opacity-50">{dangChay ? '⏳ Đang kiểm…' : dong.length ? '↻ Kiểm tra lại' : '▶ Kiểm tra'}</button>}
            <button type="button" onClick={chon} disabled={dangChay || !hoTro} className="px-3 py-2 rounded-xl text-sm font-semibold border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-50">📂 {tay ? 'Chọn thư mục khác' : 'Chọn thư mục nhân sự / phòng'}</button>
            {xong.length > 0 && !dangChay && <button type="button" onClick={taiExcel} className="px-3 py-2 rounded-xl text-sm font-semibold border border-gray-200 bg-white hover:bg-gray-50">⬇ Excel</button>}
          </div>
        </div>

        {buoc && <p className="mb-3 text-sm text-gray-600">⏳ {buoc} <span className="text-gray-400">(lần đầu Google Drive phải tải file về máy nên chậm hơn; lần sau dùng kết quả đã nhớ)</span></p>}

        {dong.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-2 mb-2 text-sm">
              <ChipMau nhan={`${dong.length} thư mục công ty`} mau="xanhDuong" />
              <ChipMau nhan={`${xong.length - coThieu.length} đủ`} mau="xanhLa" />
              <ChipMau nhan={`${coThieu.length} có ô thiếu`} mau="do" />
              {chuaGhep.length > 0 && <ChipMau nhan={`${chuaGhep.length} chưa nhận ra công ty`} mau="hoPhach" />}
              {dong.some(d => d.tt === 'loi') && <ChipMau nhan={`${dong.filter(d => d.tt === 'loi').length} lỗi`} mau="xam" />}
              <label className="ml-auto inline-flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer"><input type="checkbox" checked={chiThieu} onChange={e => setChiThieu(e.target.checked)} /> Chỉ hiện công ty cần xử lý</label>
            </div>
            <div className="pt-bang overflow-x-auto">
              <table className="text-sm">
                <thead>
                  <tr>
                    <th>#</th><th>Thư mục / công ty</th>
                    {cot.map(n => <th key={n} className="text-center whitespace-nowrap">{tenCot(n)}</th>)}
                    <th className="text-center">Thiếu</th>
                  </tr>
                </thead>
                <tbody>
                  {hien.map(d => {
                    const i = dong.indexOf(d)
                    const dangMo = mo === i
                    return [
                      <tr key={i} className={`pt-n${i % 2} ${d.tt === 'xong' ? 'cursor-pointer' : ''} ${dangMo ? 'pt-mo' : ''}`} onClick={() => d.tt === 'xong' && setMo(dangMo ? null : i)}>
                        <td className="text-gray-400 tabular-nums">{i + 1}</td>
                        <td className="min-w-[260px] max-w-[380px]">
                          <p className="text-[13px] font-semibold text-gray-800 leading-snug">{d.g?.cty ? d.g.cty.ten : d.tm.ten}</p>
                          <p className="text-[11px] text-gray-500 leading-snug">
                            📁 {d.tm.duongDan.slice(1).join(' \\ ')}
                            {d.g?.cty && <> · {d.g.cty.maKH}{d.g.cty.nhanVien ? ' · ' + d.g.cty.nhanVien : ''}</>}
                          </p>
                          <p className="mt-0.5">
                            {d.tt === 'cho' && <span className="text-[11px] text-gray-400">chờ kiểm…</span>}
                            {d.tt === 'dang' && <span className="text-[11px] text-blue-600">⏳ đang đọc…</span>}
                            {d.tt === 'loi' && <span className="text-[11px] text-red-600">✗ {d.loi}</span>}
                            {d.tt === 'xong' && (d.g?.cty
                              ? <span className="text-[11px] text-gray-400">nhận theo {CACH_GHEP[d.g.cach]?.[0]} · {d.giay.toFixed(0)} giây</span>
                              : <span className="text-[11px] text-amber-700 font-semibold">⚠ Chưa nhận ra công ty{d.g?.mst ? ` (MST tờ khai ${d.g.mst} không có trong danh sách công ty của bạn)` : ''}</span>)}
                          </p>
                        </td>
                        {cot.map(n => {
                          const l = d.kk?.luoi.find(x => x.nhan === n)
                          return (
                            <td key={n} className="text-center">
                              {l ? (
                                <div className="inline-flex flex-wrap justify-center gap-0.5 max-w-[150px]">
                                  {l.o.map(x => { const m = O_LUOI[x.thay ? 'co_thay' : x.tt] || O_LUOI.chua_toi; return <span key={x.ma} title={`${n} ${x.ma}: ${m.nhan}${x.ghiChu ? ' — ' + x.ghiChu : ''}`} className={`inline-flex items-center justify-center min-w-[26px] px-0.5 py-0.5 rounded border text-[10px] font-semibold tabular-nums ${m.lop}`}>{x.ma.replace(/^T0/, 'T')}</span> })}
                                </div>
                              ) : <span className="text-gray-300">—</span>}
                            </td>
                          )
                        })}
                        <td className="text-center tabular-nums font-bold">{d.tom ? (d.tom.soThieu ? <span className="text-red-600">{d.tom.soThieu}</span> : <span className="text-green-600">✓</span>) : ''}</td>
                      </tr>,
                      dangMo && (
                        <tr key={i + '-mo'} className="pt-con">
                          <td colSpan={cot.length + 3}>
                            <div className="px-2 py-2 text-xs text-gray-700 space-y-1.5">
                              {d.tom?.thieu?.length > 0 && <p><b className="text-red-700">Thiếu:</b> {d.tom.thieu.join(' · ')}</p>}
                              {(d.canhBao || []).map((c, k) => <p key={k} className="text-amber-700">⚠ {c}</p>)}
                              {!d.tom?.thieu?.length && !(d.canhBao || []).length && <p className="text-green-700">✓ Đủ hồ sơ theo các ô đã tới hạn.</p>}
                              {d.g?.cty && <p><Link href={`/soatbaocao/ho-so?cty=${d.g.cty.id}`} className="text-blue-700 underline">Mở Hồ sơ dữ liệu của công ty này →</Link> <span className="text-gray-400">(cần thư mục công ty đã trỏ ở màn đó)</span></p>}
                            </div>
                          </td>
                        </tr>
                      ),
                    ]
                  })}
                </tbody>
              </table>
            </div>
            {boQua.length > 0 && (
              <div className="mt-3 rounded-xl bg-gray-50 border border-gray-200 px-3 py-2 text-xs text-gray-600">
                <p className="font-semibold mb-1">Thư mục không phải thư mục công ty — bỏ qua ({boQua.length}):</p>
                {boQua.map((b, k) => <p key={k}>• {b.ten} — {b.lyDo}</p>)}
              </div>
            )}
            <div className="flex flex-wrap gap-x-3 gap-y-1 mt-3 text-[11px] text-gray-500">
              {['co', 'co_thay', 'mot_phan', 'thieu', 'cho', 'chua_toi', 'kps', 'ngoai_hd'].map(k => (
                <span key={k} className="inline-flex items-center gap-1"><span className={`inline-block w-3 h-3 rounded border ${O_LUOI[k].lop}`} />{O_LUOI[k].nhan}</span>
              ))}
              <span className="ml-auto">Bấm vào một dòng để xem ô thiếu và cảnh báo.</span>
            </div>
          </>
        )}

        {!dong.length && !dangChay && (
          <div className="rounded-2xl bg-white border border-gray-100 shadow-sm px-4 py-3 text-xs text-gray-600 space-y-1 max-w-3xl">
            <p className="text-sm font-bold text-gray-800 mb-1">Cách dùng</p>
            <p>1. Bấm <b>📂 Chọn thư mục nhân sự / phòng</b>, trỏ vào thư mục của một nhân sự trên ổ G: (vd <span className="font-mono">9. … AORAKI\3. Nguyễn Minh Ngọc</span>). Chrome hỏi quyền đọc MỘT lần cho cả thư mục.</p>
            <p>2. App tự tìm các thư mục công ty bên trong và nhận công ty theo <b>MST trên tờ khai</b>, rồi mã KH trong tên file (BAOCAOTHUE_Q1_2026_<b>JVG</b>), cuối cùng là tên thư mục.</p>
            <p>3. Mỗi công ty kiểm như màn Hồ sơ dữ liệu: tờ khai, thông báo, bảng kê cổng, bảng kê kèm tờ khai, hóa đơn mua vào, 05/KK. Chỉ đọc tờ khai XML và bảng kê Excel — hóa đơn, PDF chỉ đếm tên.</p>
            <p>4. Lần đầu chậm (Google Drive tải file về máy, ~3–6 phút / nhân sự 15 công ty); lần sau chỉ đọc file mới. Bấm <b>⬇ Excel</b> để gửi nhân sự danh sách cần bổ sung.</p>
          </div>
        )}
      </div>
    </AppShell>
  )
}
