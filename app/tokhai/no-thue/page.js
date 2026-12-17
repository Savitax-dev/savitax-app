'use client'
// Màn hình "Nợ thuế" — Phân hệ Tờ khai (từ 30/10/2026).
//
// Số liệu lấy từ cổng thuế (Tra cứu > Thông tin nghĩa vụ), qua tiện ích Chrome bản 1.3:
//   - tự động ở cuối lượt đồng bộ tờ khai / Tự đồng bộ, khi TỚI LƯỢT theo lib/noThueLich.js
//     (đang nợ quá hạn: mỗi ngày; không nợ: sau mỗi hạn nộp tờ khai; lỗi: thử lại sau 4 giờ);
//   - hoặc bấm "Tra nợ" ở đây — lượt CHỈ TRA NỢ: đăng nhập (1 mã) → tra → đăng xuất.
//
// Màu LUÔN đi kèm chữ: đỏ "Quá hạn", xanh "Được gia hạn" / "Đã giải quyết", xám "Chưa tới hạn".
import { Fragment, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import AppShell from '@/components/AppShell'
import OMaCaptcha from '@/components/OMaCaptcha'
import TabToKhai from '@/components/TabToKhai'
import { OTong, gioVN } from '@/components/tokhaiUI'
import { soExcelMoi, themSheetMang, taiVeExcel } from '@/lib/excelDep'
// Tìm không dấu trong tên / mã KH / MST.
const boDau = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
const khopTim = (tu, ...cho) => { const t = boDau(tu).trim(); return !t || cho.some(x => boDau(x).includes(t)) }
import { kiemTraTienIch } from '@/lib/portalBridge'
import { chayDongBo } from '@/lib/tokhaiSyncClient'

const tien = n => (Number(n) || 0).toLocaleString('vi-VN')
const ngayVN = s => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '')
// Mở 3 công ty cùng lúc để nhân viên GÕ MÃ LIÊN TỤC (anh báo 17/12/2026: để 1 thì gõ xong một mã phải ngồi chờ công ty đó tra
// hết ~40 giây mới có mã kế). Phần đăng nhập chạy song song; riêng ĐOẠN TRA NỢ vẫn mỗi lúc một công ty nhờ hàng đợi xepHangNo
// (lib/tokhaiSyncClient.js) — đó mới là chỗ cổng cũ từng trả nhầm dữ liệu công ty khác.
const SO_CUNG_LUC = 3

// Tên ngắn theo tiểu mục để nhìn lướt; tên đầy đủ để ở title.
function loaiNgan(ma, ten) {
  const n = +ma
  if (n >= 1701 && n <= 1705) return 'GTGT'
  if (n >= 1051 && n <= 1059) return 'TNDN'
  if (n >= 1001 && n <= 1049) return 'TNCN'
  if (n >= 4911 && n <= 4999) return 'Tiền chậm nộp'
  if (n >= 4250 && n <= 4299) return 'Tiền phạt'
  if (n >= 2860 && n <= 2869) return 'Lệ phí môn bài'
  if (n >= 1751 && n <= 1759) return 'TTĐB'
  return ten || ma
}

// Tình trạng theo dõi — nhãn + màu. "Đã giải quyết" chỉ khi lần trước còn nợ quá hạn, nay hết.
function nhanTinhTrang(c) {
  if (c.tinhTrang === 'qua_han') return { chu: 'Đang nợ quá hạn — theo dõi hằng ngày', mau: 'text-red-700' }
  if (c.tinhTrang === 'gia_han') return { chu: `Đã nộp gia hạn${c.hanGanNhat ? ` đến ${ngayVN(c.hanGanNhat)}` : ''} — tạm không nhắc`, mau: 'text-green-700' }
  if (c.tinhTrang === 'da_bao_nop') return { chu: 'Nhân viên báo đã nộp — chờ cổng cập nhật', mau: 'text-green-700' }
  if (c.tinhTrang === 'cho_bu_tru') return { chu: 'Đủ tiền nộp thừa để bù — chờ cơ quan thuế bù trừ', mau: 'text-green-700' }
  if (c.tinhTrang === 'cho_hach_toan') return { chu: 'Đã nộp qua ngân hàng — chờ cơ quan thuế hạch toán', mau: 'text-green-700' }
  if (c.tinhTrang === 'chua_toi_han') return { chu: `Còn khoản chưa tới hạn${c.hanGanNhat ? ` (hạn ${ngayVN(c.hanGanNhat).slice(0, 5)})` : ''}`, mau: 'text-amber-700' }
  if (c.tinhTrang === 'khong_no' && c.giaiQuyet) return { chu: `Đã giải quyết xong ngày ${ngayVN(c.giaiQuyet.slice(0, 10))}`, mau: 'text-green-700' }
  if (c.tinhTrang === 'khong_no') return { chu: 'Không nợ', mau: 'text-gray-500' }
  return { chu: 'Chưa tra', mau: 'text-gray-400' }
}

const LOC_TINH_TRANG = [
  ['dang_no', 'Đang nợ (quá hạn, chưa tới hạn, gia hạn)'],
  ['qua_han', 'Đang nợ quá hạn'],
  ['chua_toi_han', 'Còn khoản chưa tới hạn'],
  ['gia_han', 'Đang gia hạn'],
  ['cho_hach_toan', 'Đã nộp, chờ hạch toán'],
  ['cho_bu_tru', 'Đủ tiền thừa, chờ bù trừ'],
  ['da_bao_nop', 'Nhân viên báo đã nộp'],
  ['giai_quyet', 'Đã giải quyết xong'],
  ['khong_no', 'Không nợ'],
  ['chua_tra', 'Chưa tra'],
  ['can_tra', 'Cần tra hôm nay'],
  ['', 'Tất cả'],
]
const khopTinhTrang = (c, loc) => !loc
  || (loc === 'dang_no' && (c.tinhTrang === 'qua_han' || c.tinhTrang === 'chua_toi_han' || c.tinhTrang === 'gia_han'))
  || (loc === 'giai_quyet' && c.tinhTrang === 'khong_no' && !!c.giaiQuyet)
  || (loc === 'can_tra' && c.canTra)
  || c.tinhTrang === loc

export default function TrangNoThue() {
  const router = useRouter()
  const [dl, setDl] = useState(null)
  const [dangTai, setDangTai] = useState(true)
  const [loi, setLoi] = useState('')
  const [timKiem, setTimKiem] = useState('')
  const [locPhong, setLocPhong] = useState('')
  const [locNV, setLocNV] = useState('')
  const [locTT, setLocTT] = useState('dang_no')
  const [mo, setMo] = useState({})

  // Chạy lượt tra nợ
  const [tienIch, setTienIch] = useState(null)
  const [dangChay, setDangChay] = useState(false)
  const [dangLamIds, setDangLamIds] = useState([])
  const [tienDo, setTienDo] = useState({})
  const [ketQua, setKetQua] = useState({})
  const [hangCaptcha, setHangCaptcha] = useState([])
  const [maGo, setMaGo] = useState('')
  // Ô đánh dấu gia hạn đang mở: { clientId, idKhoan } (theo khoản) hoặc { clientId, theoKy: true }
  const [formGH, setFormGH] = useState(null)
  const [dangLuuGH, setDangLuuGH] = useState(false)
  // Ô báo đã nộp đang mở: { clientId, idKhoan, ngayNop, ghiChu }
  const [formDN, setFormDN] = useState(null)
  const [dangLuuDN, setDangLuuDN] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getSession().then(({ data }) => { if (!data.session) router.replace('/login') })
    kiemTraTienIch().then(setTienIch)
  }, [router])

  const taiLai = () => fetch('/api/admin/tokhai/no-thue')
    .then(r => r.json())
    .then(j => { if (j.error) setLoi(j.error); else { setLoi(''); setDl(j) } })
    .catch(e => setLoi(e.message))
    .finally(() => setDangTai(false))
  useEffect(() => { taiLai() }, [])

  // '-' = chưa xếp phòng / chưa giao — không dùng chuỗi rỗng vì trùng với "Tất cả".
  const kp = c => c.roomId || '-'
  const kn = c => c.assignedTo || '-'
  const tatCa = dl?.congTy || []
  const cacPhong = [...new Map(tatCa.map(c => [kp(c), c.phong])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'vi'))
  const cacNV = [...new Map(tatCa.filter(c => !locPhong || kp(c) === locPhong).map(c => [kn(c), c.nhanVien])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1], 'vi'))
  useEffect(() => {
    if (locNV && !cacNV.some(([id]) => id === locNV)) setLocNV('')
  }, [locPhong]) // eslint-disable-line react-hooks/exhaustive-deps

  const theoBoLoc = tatCa.filter(c => (!locPhong || kp(c) === locPhong) && (!locNV || kn(c) === locNV))
  const ds = theoBoLoc.filter(c => khopTinhTrang(c, locTT) && khopTim(timKiem, c.ten, c.maKH, c.mst))
    .sort((a, b) => (b.tongQuaHan - a.tongQuaHan) || (b.tongConPhaiNop - a.tongConPhaiNop) || a.ten.localeCompare(b.ten, 'vi'))

  // Ô tổng theo phòng / nhân viên đang chọn (ô tìm kiếm, ô tình trạng không làm đổi ô tổng).
  const daTra = theoBoLoc.filter(c => c.traLuc)
  const dangNo = daTra.filter(c => c.tongConPhaiNop > 0)
  const coQuaHan = daTra.filter(c => c.tongQuaHan > 0)
  const choHT = daTra.filter(c => c.tongChoHachToan > 0)
  const choBu = daTra.filter(c => c.tongChoBuTru > 0)
  const baoNop = daTra.filter(c => c.tongBaoNop > 0)
  const giaiQuyet = daTra.filter(c => c.tinhTrang === 'khong_no' && c.giaiQuyet)
  const canTra = theoBoLoc.filter(c => c.canTra && c.chayDuoc)
  const tong = (arr, k) => arr.reduce((s, c) => s + c[k], 0)

  // ── Hàng chờ gõ mã (giống Tự đồng bộ) ───────────────────────────────────────
  const themCaptcha = (cty, { anhCaptcha, nhan }) => new Promise(giaiQuyetMa => {
    setHangCaptcha(h => [...h, { khoa: `${cty.id}-${h.length}-${Date.now()}`, cty, anh: anhCaptcha, nhan, giaiQuyet: giaiQuyetMa }])
  })
  const traLoiCaptcha = ma => {
    setHangCaptcha(h => { const [dau, ...con] = h; if (dau) dau.giaiQuyet(ma); return con })
    setMaGo('')
  }
  const captchaDau = hangCaptcha[0] || null

  // Lượt CHỈ TRA NỢ cho danh sách công ty: mỗi công ty 1 mã đăng nhập.
  async function traNo(dsCty) {
    if (!dsCty.length || dangChay) return
    setDangChay(true)
    setKetQua(p => { const m = { ...p }; for (const c of dsCty) delete m[c.id]; return m })
    const hangCho = [...dsCty]
    const dangLam = new Set()
    const chayMot = async c => {
      dangLam.add(c.id); setDangLamIds([...dangLam])
      try {
        const kq = await chayDongBo({
          clientId: c.id, chiTraNo: true,
          onCaptcha: th => themCaptcha(c, th),
          onTienDo: chu => setTienDo(p => ({ ...p, [c.id]: chu })),
        })
        setKetQua(p => ({ ...p, [c.id]: kq }))
      } catch (e) {
        setKetQua(p => ({ ...p, [c.id]: { ket_qua: 'loi', moTa: e.message } }))
      } finally {
        dangLam.delete(c.id); setDangLamIds([...dangLam])
        setTienDo(p => ({ ...p, [c.id]: '' }))
      }
    }
    const soCungLuc = SO_CUNG_LUC
    const dangCho = new Set()
    for (;;) {
      while (hangCho.length && dangCho.size < soCungLuc) {
        const c = hangCho.shift()
        const p = chayMot(c).finally(() => dangCho.delete(p))
        dangCho.add(p)
      }
      if (!dangCho.size) break
      await Promise.race([...dangCho])
    }
    setDangChay(false); setHangCaptcha([])
    await taiLai()
  }

  // ── Đánh dấu / gỡ dấu gia hạn (sql/71) ─────────────────────────────────────
  async function luuGiaHan() {
    if (!formGH?.hanMoi) { alert('Chọn ngày gia hạn đến'); return }
    setDangLuuGH(true)
    try {
      const j = await fetch('/api/admin/tokhai/no-thue/gia-han', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(formGH),
      }).then(r => r.json())
      if (j.error) { alert(j.error); return }
      setFormGH(null)
      await taiLai()
    } finally { setDangLuuGH(false) }
  }
  async function goGiaHan(id) {
    if (!confirm('Gỡ dấu gia hạn này? Khoản nợ sẽ được tính theo hạn gốc của cổng.')) return
    const j = await fetch('/api/admin/tokhai/no-thue/gia-han', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }),
    }).then(r => r.json())
    if (j.error) { alert(j.error); return }
    await taiLai()
  }
  // ── Báo đã nộp / gỡ dấu (sql/71) ───────────────────────────────────────────
  async function luuDaNop() {
    if (!formDN?.ngayNop) { alert('Chọn ngày nộp'); return }
    setDangLuuDN(true)
    try {
      const j = await fetch('/api/admin/tokhai/no-thue/da-nop', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(formDN),
      }).then(r => r.json())
      if (j.error) { alert(j.error); return }
      setFormDN(null)
      await taiLai()
    } finally { setDangLuuDN(false) }
  }
  async function goDaNop(id) {
    if (!confirm('Gỡ dấu đã nộp này? Khoản sẽ được tính nợ theo cổng.')) return
    const j = await fetch('/api/admin/tokhai/no-thue/da-nop', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }),
    }).then(r => r.json())
    if (j.error) { alert(j.error); return }
    await taiLai()
  }
  const oNhapDN = (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="text-gray-600">đã nộp ngày</span>
      <input type="date" value={formDN?.ngayNop || ''} max={dl?.homNay} onChange={e => setFormDN(f => ({ ...f, ngayNop: e.target.value }))}
        className="px-2 py-1 border border-gray-300 rounded-md" />
      <input value={formDN?.ghiChu || ''} onChange={e => setFormDN(f => ({ ...f, ghiChu: e.target.value }))}
        placeholder="Ghi chú (số chứng từ…)" className="px-2 py-1 border border-gray-300 rounded-md w-44" />
      <button onClick={luuDaNop} disabled={dangLuuDN}
        className="px-2.5 py-1 rounded-md bg-[#009444] text-white font-medium disabled:opacity-50">Lưu</button>
      <button onClick={() => setFormDN(null)} className="px-2 py-1 rounded-md border border-gray-300 text-gray-600">Huỷ</button>
    </span>
  )

  const oNhapGH = (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {formGH?.theoKy && (
        <>
          <input value={formGH.kyThue || ''} onChange={e => setFormGH(f => ({ ...f, kyThue: e.target.value }))}
            placeholder="Kỳ: Q4/2026 hoặc 10/2026" className="px-2 py-1 border border-gray-300 rounded-md w-44" />
          <select value={formGH.nhomThue || ''} onChange={e => setFormGH(f => ({ ...f, nhomThue: e.target.value }))}
            className="px-2 py-1 border border-gray-300 rounded-md bg-white">
            <option value="">Mọi loại thuế</option>
            <option value="GTGT">GTGT</option><option value="TNDN">TNDN</option><option value="TNCN">TNCN</option>
          </select>
        </>
      )}
      <span className="text-gray-600">gia hạn đến</span>
      <input type="date" value={formGH?.hanMoi || ''} onChange={e => setFormGH(f => ({ ...f, hanMoi: e.target.value }))}
        className="px-2 py-1 border border-gray-300 rounded-md" />
      <input value={formGH?.ghiChu || ''} onChange={e => setFormGH(f => ({ ...f, ghiChu: e.target.value }))}
        placeholder="Ghi chú (số đơn, ngày nộp…)" className="px-2 py-1 border border-gray-300 rounded-md w-52" />
      <button onClick={luuGiaHan} disabled={dangLuuGH}
        className="px-2.5 py-1 rounded-md bg-[#009444] text-white font-medium disabled:opacity-50">Lưu</button>
      <button onClick={() => setFormGH(null)} className="px-2 py-1 rounded-md border border-gray-300 text-gray-600">Huỷ</button>
    </span>
  )

  async function xuatExcel() {
    const wb = await soExcelMoi()
    const hang = [
      ['NỢ THUẾ THEO CÔNG TY'],
      [`Theo lần tra gần nhất trên cổng thuế — xuất ngày ${ngayVN(dl.homNay)}`],
      ['Công ty', 'Mã KH', 'MST', 'Phòng', 'Nhân viên', 'Còn phải nộp', 'Đã quá hạn', 'Đã nộp NH, chờ hạch toán', 'Tiền thừa chờ bù trừ', 'Nhân viên báo đã nộp', 'Nộp thừa / tạm nộp', 'Theo loại thuế', 'Tình trạng', 'Tra lúc'],
      ...ds.map(c => [
        c.ten, c.maKH || '', c.mst || '', c.phong, c.nhanVien,
        c.tongConPhaiNop, c.tongQuaHan, c.tongChoHachToan, c.tongChoBuTru, c.tongBaoNop, c.tongNopThua,
        c.theoLoai.filter(r => r.conPhaiNop > 0).map(r => `${loaiNgan(r.maTieuMuc, r.tenTieuMuc)}: ${tien(r.conPhaiNop)}`).join('; '),
        nhanTinhTrang(c).chu, c.traLuc ? gioVN(c.traLuc) : 'Chưa tra',
      ]),
      ['TỔNG', '', '', '', '', tong(ds, 'tongConPhaiNop'), tong(ds, 'tongQuaHan'), tong(ds, 'tongChoHachToan'), tong(ds, 'tongChoBuTru'), tong(ds, 'tongBaoNop'), tong(ds, 'tongNopThua')],
    ]
    themSheetMang(wb, 'Tổng hợp', hang, { doRong: [40, 12, 14, 18, 22, 16, 16, 16, 16, 16, 16, 40, 30, 18], cotTien: [5, 6, 7, 8, 9, 10] })
    const chiTiet = [
      ['CHI TIẾT CÁC KHOẢN CÒN PHẢI NỘP'],
      ['Công ty', 'Nhân viên', 'Kỳ thuế', 'Tiểu mục', 'Số tiền', 'Hạn nộp', 'Đã nộp tại NHTM', 'Tình trạng', 'Ghi chú cổng'],
      ...ds.flatMap(c => c.khoan.map(k => [
        c.ten, c.nhanVien, k.kyThue, `${k.maTieuMuc} - ${k.tenTieuMuc}`, k.soTien, ngayVN(k.hanNop), k.daNopNHTM,
        k.daBaoNop ? `Báo đã nộp ${ngayVN(k.daBaoNop)}`
          : k.choHachToan ? 'Đã nộp NH, chờ hạch toán'
          : k.conThat === 0 ? 'Đủ tiền thừa, chờ bù trừ'
          : k.giaHan ? 'Cổng ghi gia hạn'
          : k.giaHanDen && k.hanHieuLuc === k.giaHanDen && !k.quaHan ? `Gia hạn đến ${ngayVN(k.giaHanDen)}`
            : k.quaHan ? 'Quá hạn' : 'Chưa tới hạn',
        k.ghiChu,
      ])),
    ]
    themSheetMang(wb, 'Chi tiết khoản', chiTiet, { doRong: [40, 22, 14, 50, 16, 12, 16, 14, 30], cotTien: [4, 6] })
    await taiVeExcel(wb, `NoThue_${dl.homNay}.xlsx`)
  }

  const tienIchDu = tienIch?.co && tienIch.theoChuyenHuong

  return (
    <AppShell>
      <div className="p-4 md:p-6 w-full">
        <TabToKhai />
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <h1 className="text-lg font-bold text-gray-800">Nợ thuế</h1>
          {cacPhong.length > 1 && (
            <select value={locPhong} onChange={e => setLocPhong(e.target.value)}
              className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm bg-white">
              <option value="">Tất cả phòng</option>
              {cacPhong.map(([id, ten]) => <option key={id} value={id}>{ten}</option>)}
            </select>
          )}
          {cacNV.length > 1 && (
            <select value={locNV} onChange={e => setLocNV(e.target.value)}
              className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm bg-white">
              <option value="">Tất cả nhân viên</option>
              {cacNV.map(([id, ten]) => <option key={id} value={id}>{ten}</option>)}
            </select>
          )}
          <select value={locTT} onChange={e => setLocTT(e.target.value)}
            className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm bg-white">
            {LOC_TINH_TRANG.map(([k, nhan]) => <option key={k} value={k}>{nhan}</option>)}
          </select>
          <input value={timKiem} onChange={e => setTimKiem(e.target.value)}
            placeholder="Tìm tên công ty, mã KH, MST…"
            className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm flex-1 min-w-[200px]" />
          {dl && (
            <button onClick={xuatExcel}
              className="px-3 py-1.5 rounded-lg text-sm font-medium bg-[#009444] text-white hover:bg-green-700">
              Xuất Excel
            </button>
          )}
        </div>

        {loi && <div className="mb-4 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{loi}</div>}
        {dangTai && <p className="text-sm text-gray-400 py-8 text-center">Đang tải…</p>}

        {dl && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 mb-4">
            <OTong mau="do"      so={dangNo.length} nhan="Công ty đang nợ" phu={`trên ${daTra.length} công ty đã tra`} />
            <OTong mau="do"      so={tien(tong(dangNo, 'tongConPhaiNop'))} nhan="Tổng còn phải nộp"
              phu={choHT.length || choBu.length || baoNop.length ? `đã trừ ${tien(tong(choHT, 'tongChoHachToan') + tong(choBu, 'tongChoBuTru') + tong(baoNop, 'tongBaoNop'))}đ đã nộp, chờ cổng cập nhật` : undefined} />
            <OTong mau="hoPhach" so={coQuaHan.length} nhan="Công ty có khoản quá hạn" phu={`${tien(tong(coQuaHan, 'tongQuaHan'))}đ quá hạn`} />
            <OTong mau="xanhLa"  so={giaiQuyet.length} nhan="Đã giải quyết xong" phu="lần trước còn nợ, nay hết" />
            <OTong mau="xanhDuong" so={canTra.length} nhan="Cần tra hôm nay" />
            <OTong mau="xam"     so={theoBoLoc.length - daTra.length} nhan="Chưa tra lần nào" />
          </div>
        )}

        {/* Thanh tra nợ */}
        {dl && (
          <div className="rounded-xl border border-gray-200 bg-white px-4 py-3 mb-4 flex flex-wrap items-center gap-3">
            <button onClick={() => traNo(canTra)} disabled={!canTra.length || dangChay || !tienIchDu}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#BE1E2D] text-white hover:bg-[#961E2A] disabled:opacity-40">
              {dangChay ? 'Đang tra…' : `Tra nợ ${canTra.length} công ty cần tra`}
            </button>
            <span className="text-xs text-gray-500">
              Mỗi công ty gõ <b>1 mã</b> đăng nhập. Đang nợ quá hạn: tra mỗi ngày tới khi hết nợ ·
              không nợ: tra lại sau mỗi hạn nộp tờ khai. Lượt đồng bộ tờ khai / Tự đồng bộ cũng tự tra khi tới lượt.
            </span>
            {tienIch && !tienIch.co && <span className="text-xs text-red-700">Máy này chưa có tiện ích Chrome Savitax — không tra được.</span>}
            {tienIch?.co && !tienIch.theoChuyenHuong && (
              <span className="text-xs text-red-700">Tiện ích Chrome trên máy này là bản {tienIch.phienBan} — cần cập nhật lên 1.3 để tra nợ.</span>
            )}
          </div>
        )}

        {captchaDau && (
          <div className="rounded-2xl border-2 border-blue-300 bg-blue-50/60 p-4 mb-4 shadow-sm">
            <p className="text-sm font-semibold text-blue-900 mb-2">
              {captchaDau.cty.ten} — mã captcha {captchaDau.nhan}
              {hangCaptcha.length > 1 && <span className="ml-2 font-normal text-blue-700">(còn {hangCaptcha.length - 1} mã đang chờ)</span>}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <img src={captchaDau.anh} alt="Mã captcha" key={captchaDau.khoa}
                className="bg-white rounded-lg border border-blue-200" style={{ height: 80 }} />
              <OMaCaptcha value={maGo} onChange={setMaGo} onGui={traLoiCaptcha} anh={captchaDau.anh}
                className="px-3 py-2 border border-blue-300 rounded-xl text-base font-mono w-52" />
              <button onClick={() => maGo.trim() && traLoiCaptcha(maGo.trim())}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-medium">Xác nhận</button>
              <button onClick={() => traLoiCaptcha(null)}
                className="px-3 py-2 rounded-xl border border-gray-300 text-sm text-gray-600">Bỏ qua công ty này</button>
              <span className="text-xs text-gray-500">Dễ nhầm: số 0 ↔ chữ o, số 1 ↔ chữ l</span>
            </div>
          </div>
        )}

        {dl && !ds.length && (
          <div className="rounded-xl border border-gray-200 bg-white px-4 py-8 text-center text-sm text-gray-500">
            {daTra.length ? 'Không có công ty nào khớp bộ lọc.' : 'Chưa có công ty nào được tra nợ thuế.'}
            <p className="text-xs text-gray-400 mt-1">
              Bấm "Tra nợ" ở trên, hoặc chờ lượt đồng bộ tờ khai tự tra (cần tiện ích Chrome bản 1.3).
            </p>
          </div>
        )}

        {ds.length > 0 && (
          <div className="rounded-xl border border-gray-200 bg-white overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-gray-600">
                  <th className="text-left px-3 py-2 font-semibold">Công ty</th>
                  <th className="text-left px-2 py-2 font-semibold">Nhân viên</th>
                  <th className="text-right px-2 py-2 font-semibold whitespace-nowrap">Còn phải nộp</th>
                  <th className="text-right px-2 py-2 font-semibold whitespace-nowrap">Đã quá hạn</th>
                  <th className="text-left px-2 py-2 font-semibold">Theo loại thuế</th>
                  <th className="text-left px-2 py-2 font-semibold">Tình trạng theo dõi</th>
                  <th className="text-left px-2 py-2 font-semibold whitespace-nowrap">Tra lúc</th>
                </tr>
              </thead>
              <tbody>
                {ds.map(c => {
                  const tt = nhanTinhTrang(c)
                  const kq = ketQua[c.id]
                  const dangLam = dangLamIds.includes(c.id)
                  return (
                    <Fragment key={c.id}>
                      <tr className={'border-b border-gray-100 odd:bg-white even:bg-slate-50/60 hover:bg-red-50/40 cursor-pointer align-top '
                        + (dangLam ? 'ring-2 ring-inset ring-blue-300' : '')}
                        onClick={() => setMo(m => ({ ...m, [c.id]: !m[c.id] }))}>
                        <td className="px-3 py-2">
                          <p className="font-medium text-gray-800 leading-tight">
                            <span className={'text-[10px] text-gray-400 mr-1 inline-block transition-transform ' + (mo[c.id] ? 'rotate-90' : '')}>▶</span>
                            {c.ten}
                          </p>
                          <p className="text-xs text-gray-400">{[...new Set([c.maKH, c.mst].filter(Boolean))].join(' · ')}</p>
                          {c.coGiaHan && <span className="text-xs text-green-700 font-medium">● Có khoản được gia hạn</span>}
                          {c.tongChoHachToan > 0 && (
                            <p className="text-xs text-green-700">● Đã nộp NH {tien(c.tongChoHachToan)}đ, chờ cơ quan thuế hạch toán</p>
                          )}
                          {c.tongChoBuTru > 0 && (
                            <p className="text-xs text-green-700">● Có {tien(c.tongChoBuTru)}đ tiền nộp thừa bù được, chờ cơ quan thuế bù trừ</p>
                          )}
                          {c.tongBaoNop > 0 && <p className="text-xs text-green-700">● Nhân viên báo đã nộp {tien(c.tongBaoNop)}đ</p>}
                          {c.loiGanNhat && <p className="text-xs text-amber-700">Lần tra gần nhất lỗi: {c.loiGanNhat}</p>}
                        </td>
                        <td className="px-2 py-2 text-xs text-gray-600">{c.nhanVien}</td>
                        <td className={'px-2 py-2 text-right tabular-nums font-semibold ' + (c.tongConPhaiNop > 0 ? 'text-red-700' : 'text-gray-300')}>
                          {c.traLuc ? tien(c.tongConPhaiNop) : '—'}
                        </td>
                        <td className={'px-2 py-2 text-right tabular-nums ' + (c.tongQuaHan > 0 ? 'text-red-700' + ' font-semibold' : 'text-gray-300')}>
                          {c.traLuc ? tien(c.tongQuaHan) : '—'}
                        </td>
                        <td className="px-2 py-2">
                          <div className="flex flex-wrap gap-1">
                            {c.theoLoai.filter(r => r.conPhaiNop > 0).map((r, i) => (
                              <span key={'n' + i} title={`${r.maTieuMuc} - ${r.tenTieuMuc}`}
                                className="inline-block rounded-lg border border-red-200 bg-red-50 text-red-700 px-1.5 py-0.5 text-xs whitespace-nowrap">
                                {loaiNgan(r.maTieuMuc, r.tenTieuMuc)}: {tien(r.conPhaiNop)}
                              </span>
                            ))}
                            {c.theoLoai.filter(r => r.choHachToan > 0).map((r, i) => (
                              <span key={'nh' + i} title="Đã nộp tại ngân hàng, cơ quan thuế chưa hạch toán — không phải nợ"
                                className="inline-block rounded-lg border border-green-200 bg-green-50 text-green-700 px-1.5 py-0.5 text-xs whitespace-nowrap">
                                {loaiNgan(r.maTieuMuc, r.tenTieuMuc)} đã nộp NH: {tien(r.choHachToan)}
                              </span>
                            ))}
                            {c.theoLoai.filter(r => r.choBuTru > 0).map((r, i) => (
                              <span key={'bt' + i} title="Tiền nộp thừa / tạm nộp cùng tiểu mục đủ bù, chờ cơ quan thuế bù trừ — không phải nợ"
                                className="inline-block rounded-lg border border-green-200 bg-green-50 text-green-700 px-1.5 py-0.5 text-xs whitespace-nowrap">
                                {loaiNgan(r.maTieuMuc, r.tenTieuMuc)} chờ bù trừ: {tien(r.choBuTru)}
                              </span>
                            ))}
                            {c.theoLoai.filter(r => r.baoNop > 0).map((r, i) => (
                              <span key={'bn' + i} title="Nhân viên báo đã nộp, cổng chưa cập nhật"
                                className="inline-block rounded-lg border border-green-200 bg-green-50 text-green-700 px-1.5 py-0.5 text-xs whitespace-nowrap">
                                {loaiNgan(r.maTieuMuc, r.tenTieuMuc)} báo đã nộp: {tien(r.baoNop)}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-2 py-2 text-xs">
                          <p className={'font-medium ' + tt.mau}>{tt.chu}</p>
                          {c.canTra && <p className="text-blue-700">Cần tra: {c.lyDoTra}</p>}
                          {dangLam && <p className="text-blue-700">{tienDo[c.id] || 'đang chạy…'}</p>}
                          {!dangLam && kq?.ket_qua === 'loi' && <p className="text-red-700">{kq.moTa}</p>}
                          {!dangLam && kq?.ket_qua === 'xong' && kq.traNo && !kq.traNo.ok && (
                            <p className="text-amber-700">Chưa tra được: {String(kq.traNo.lyDo || '').split(' [HTTP')[0]}</p>
                          )}
                        </td>
                        <td className="px-2 py-2 text-xs text-gray-500 whitespace-nowrap" onClick={e => e.stopPropagation()}>
                          {c.khongHoTro ? <span title="Cổng chuyển hộ kinh doanh / cá nhân sang cổng thuế cá nhân (canhan.gdt.gov.vn) — app chưa tra được">Hộ KD — chưa hỗ trợ</span>
                            : c.traLuc ? gioVN(c.traLuc) : 'Chưa tra'}
                          {c.chayDuoc && (
                            <button onClick={() => traNo([c])} disabled={dangChay || !tienIchDu}
                              className="block mt-1 px-2 py-0.5 rounded-md border border-gray-300 text-gray-600 hover:border-[#BE1E2D] hover:text-[#BE1E2D] disabled:opacity-40">
                              Tra lại
                            </button>
                          )}
                        </td>
                      </tr>
                      {mo[c.id] && (
                        <tr className="bg-slate-50 border-b border-gray-200">
                          <td colSpan={7} className="px-6 py-3 space-y-3">
                            {!c.khoan.length ? (
                              <p className="text-xs text-gray-500">Cổng không ghi khoản còn phải nộp nào.</p>
                            ) : (
                              <table className="w-full text-xs">
                                <thead>
                                  <tr className="text-gray-500 text-left">
                                    <th className="py-1 pr-2">Kỳ thuế</th>
                                    <th className="py-1 pr-2">Tiểu mục</th>
                                    <th className="py-1 pr-2 text-right">Số tiền</th>
                                    <th className="py-1 pr-2">Hạn nộp</th>
                                    <th className="py-1 pr-2 text-right">Đã nộp tại NHTM</th>
                                    <th className="py-1 pr-2">Tình trạng</th>
                                    <th className="py-1 pr-2">Ghi chú của cổng</th>
                                    <th className="py-1">Xử lý</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {c.khoan.map((k, i) => {
                                    // Dấu gia hạn đang có hiệu lực trên khoản này (hạn mới lùi hạn cổng).
                                    const coDau = k.giaHanDen && k.hanHieuLuc === k.giaHanDen
                                    const dau = coDau ? c.giaHan.find(g => g.id === k.giaHanId) : null
                                    const dangSua = formGH && !formGH.theoKy && formGH.clientId === c.id && formGH.idKhoan === k.idKhoan
                                    const dangBao = formDN && formDN.clientId === c.id && formDN.idKhoan === k.idKhoan
                                    return (
                                      <tr key={i} className="border-t border-gray-200 align-top">
                                        <td className="py-1 pr-2 whitespace-nowrap">{k.kyThue}</td>
                                        <td className="py-1 pr-2 min-w-[220px]">{k.maTieuMuc} - {k.tenTieuMuc}</td>
                                        <td className="py-1 pr-2 text-right tabular-nums">{tien(k.soTien)}</td>
                                        <td className="py-1 pr-2 whitespace-nowrap">{ngayVN(k.hanNop)}</td>
                                        <td className="py-1 pr-2 text-right tabular-nums">{k.daNopNHTM ? tien(k.daNopNHTM) : ''}</td>
                                        <td className="py-1 pr-2 whitespace-nowrap">
                                          {k.daBaoNop ? <span className="text-green-700 font-medium">Báo đã nộp {ngayVN(k.daBaoNop)}</span>
                                            : k.choHachToan ? <span className="text-green-700 font-medium">Đã nộp NH, chờ hạch toán</span>
                                            : k.conThat === 0 ? <span className="text-green-700 font-medium">Đủ tiền thừa, chờ bù trừ</span>
                                            : k.giaHan ? <span className="text-green-700 font-medium">Cổng ghi gia hạn</span>
                                            : coDau && !k.quaHan ? <span className="text-green-700 font-medium">Gia hạn đến {ngayVN(k.giaHanDen)}</span>
                                              : k.quaHan ? <span className={'text-red-700' + ' font-semibold'}>Quá hạn{k.giaHanDen ? ` (hết gia hạn ${ngayVN(k.giaHanDen)})` : ''}{k.baoNopHetHieuLuc ? ` (báo nộp ${ngayVN(k.baoNopHetHieuLuc)}, quá 10 ngày cổng chưa gạch)` : ''}{k.canTru > 0 ? ` — còn ${tien(k.conThat)} sau bù trừ` : ''}</span>
                                                : <span className="text-gray-500">Chưa tới hạn</span>}
                                        </td>
                                        <td className="py-1 pr-2 text-gray-500">{k.ghiChu}</td>
                                        <td className="py-1">
                                          {dangBao ? oNhapDN : k.baoNop ? (
                                            <span className="text-gray-600 block">
                                              {k.baoNop.ghiChu && <span className="block">{k.baoNop.ghiChu}</span>}
                                              <span className="text-gray-400">{k.baoNop.nguoi} · hiệu lực tới {ngayVN(k.baoNop.hieuLucDen)}</span>{' '}
                                              <button onClick={() => goDaNop(k.baoNop.id)} className="text-red-700 hover:underline">Gỡ</button>
                                            </span>
                                          ) : k.idKhoan && k.conThat > 0 && (
                                            <button onClick={() => setFormDN({ clientId: c.id, idKhoan: k.idKhoan, ngayNop: '', ghiChu: '' })}
                                              className="mr-1 mb-0.5 px-2 py-0.5 rounded-md border border-gray-300 text-gray-600 hover:border-[#009444] hover:text-[#009444] whitespace-nowrap">
                                              Đã nộp
                                            </button>
                                          )}
                                          {dangSua ? oNhapGH
                                            : dau ? (
                                              <span className="text-gray-600">
                                                {dau.ghiChu && <span className="block">{dau.ghiChu}</span>}
                                                <span className="text-gray-400">{dau.nguoi}{dau.idKhoan ? '' : ' · theo kỳ'}</span>{' '}
                                                <button onClick={() => goGiaHan(dau.id)} className="text-red-700 hover:underline">Gỡ</button>
                                              </span>
                                            ) : k.idKhoan && k.conThat > 0 && !dangBao && (
                                              <button onClick={() => setFormGH({ clientId: c.id, idKhoan: k.idKhoan, hanMoi: '', ghiChu: '' })}
                                                className="px-2 py-0.5 rounded-md border border-gray-300 text-gray-600 hover:border-[#009444] hover:text-[#009444] whitespace-nowrap">
                                                Đã nộp gia hạn
                                              </button>
                                            )}
                                        </td>
                                      </tr>
                                    )
                                  })}
                                </tbody>
                              </table>
                            )}
                            {/* Gia hạn theo KỲ — cho khoản chưa hiện trên cổng (xin gia hạn trước khi tới hạn). */}
                            <div className="text-xs">
                              <p className="font-semibold text-gray-600 mb-1">Gia hạn theo kỳ (khoản chưa hiện trên cổng)</p>
                              {c.giaHan.filter(g => !g.idKhoan).map(g => (
                                <p key={g.id} className="text-gray-700">
                                  <span className="text-green-700 font-medium">{g.kyThue} · {g.nhomThue || 'mọi loại thuế'}</span>
                                  {' '}— gia hạn đến {ngayVN(g.hanMoi)}{g.ghiChu ? ` · ${g.ghiChu}` : ''}
                                  <span className="text-gray-400"> · {g.nguoi}</span>{' '}
                                  <button onClick={() => goGiaHan(g.id)} className="text-red-700 hover:underline">Gỡ</button>
                                </p>
                              ))}
                              {formGH?.theoKy && formGH.clientId === c.id ? <div className="mt-1">{oNhapGH}</div> : (
                                <button onClick={() => setFormGH({ clientId: c.id, theoKy: true, kyThue: '', nhomThue: '', hanMoi: '', ghiChu: '' })}
                                  className="mt-1 px-2 py-0.5 rounded-md border border-gray-300 text-gray-600 hover:border-[#009444] hover:text-[#009444]">
                                  + Đánh dấu gia hạn theo kỳ
                                </button>
                              )}
                            </div>
                            {c.lichSu.length > 0 && (
                              <div>
                                <p className="text-xs font-semibold text-gray-600 mb-1">Lịch sử tra nợ (90 ngày)</p>
                                <div className="flex flex-wrap gap-1.5">
                                  {[...c.lichSu].reverse().map(h => (
                                    <span key={h.luc} className={'rounded-lg border px-2 py-0.5 text-xs '
                                      + (h.quaHan > 0 ? 'border-orange-300 bg-orange-50 text-orange-800'
                                        : h.conPhaiNop > 0 ? 'border-amber-200 bg-amber-50 text-amber-800'
                                          : 'border-green-200 bg-green-50 text-green-700')}>
                                      {gioVN(h.luc)}: {h.conPhaiNop > 0 ? `còn ${tien(h.conPhaiNop)}` : 'không nợ'}
                                      {h.quaHan > 0 && ` · quá hạn ${tien(h.quaHan)}`}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <p className="text-xs text-gray-400 mt-3 leading-relaxed">
          <b className="text-gray-500">Còn phải nộp</b> = cột "Còn phải nộp" Mục I trên cổng TRỪ phần khách đã nộp tại ngân hàng mà cơ quan thuế chưa hạch toán (cổng vẫn để các khoản này ở mục còn phải nộp, cột "Đã nộp tại NHTM"), phần tiền nộp thừa / tạm nộp cùng tiểu mục bù được, và phần Nhân viên báo đã nộp; gồm cả khoản chưa tới hạn.{' '}
          <b className="text-gray-500">Đã quá hạn</b> = phần chưa nộp của các khoản đã qua hạn nộp (tính lại theo hôm nay), không tính khoản được gia hạn.{' '}
          <b className="text-gray-500">Đã nộp, chờ hạch toán</b> và <b className="text-gray-500">Đủ tiền thừa, chờ bù trừ</b> = không phải nợ; app tra lại sau 3 ngày xem cổng đã gạch khoản chưa. Thừa khác tiểu mục không tự bù.{' '}
          <b className="text-gray-500">Báo đã nộp</b> = Nhân viên đánh dấu khi cổng chưa hiện; có hiệu lực 10 ngày kể từ ngày nộp, quá mà khoản còn trên cổng thì tính nợ lại.{' '}
          <b className="text-gray-500">Đã giải quyết xong</b> = lần tra trước còn nợ quá hạn, lần tra sau hết.{' '}
          Số liệu là của lần tra ghi ở cột cuối — khách nộp sau giờ đó thì bấm "Tra lại".
        </p>
      </div>
    </AppShell>
  )
}
