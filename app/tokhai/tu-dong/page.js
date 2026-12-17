'use client'
// Tự đồng bộ — Phân hệ Tờ khai (chốt 30/10/2026).
//
// Đến giờ trong lịch (mặc định 8h30 mỗi ngày, thêm 14h00 các ngày quanh hạn nộp), tiện ích Chrome
// hiện thông báo; bấm vào là mở trang này với SẴN danh sách công ty cần quét của chính người đó.
// Nhân viên bấm một nút rồi gõ captcha liên tục — tra, ghi trạng thái, tải tờ khai + thông báo về
// thư mục công ty đều tự chạy, MỖI CÔNG TY MỘT LƯỢT (2 mã), thay vì Đồng bộ rồi Tải file (4 mã).
//
// Captcha VẪN do người gõ, máy chủ VẪN không gọi cổng — xem đầu lib/dvcPortal.js. Không có "chạy
// ngầm lúc không ai ngồi máy": không có người gõ mã thì không có lượt nào.
//
// ⚠ Song song không làm nhanh hơn: tiện ích giữ một hàng đợi chung ~2,2 giây/lượt gọi cổng. Mở
// nhiều công ty chỉ để NGƯỜI gõ mã liên tục, đỡ phải chờ (giống Đồng bộ theo lô / Tải file).
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import AppShell from '@/components/AppShell'
import OMaCaptcha from '@/components/OMaCaptcha'
import TabToKhai from '@/components/TabToKhai'
import { OTong } from '@/components/tokhaiUI'
import { kiemTraTienIch, datLichTienIch } from '@/lib/portalBridge'
import { chayTaiFile } from '@/lib/tokhaiTaiFileClient'
import { chayDongBo } from '@/lib/tokhaiSyncClient'
import { coHoTro, chonThuMucCongTy, layThuMucCongTy } from '@/lib/tokhaiLuuDia'
// Tìm không dấu trong tên / mã KH / MST.
const boDau = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
const khopTim = (tu, ...cho) => { const t = boDau(tu).trim(); return !t || cho.some(x => boDau(x).includes(t)) }

const SO_CUNG_LUC = 2

const gioPhut = iso => iso ? new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }) : ''
const ngayGio = iso => iso ? new Date(iso).toLocaleString('vi-VN', {
  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh',
}) : '—'

// '1,2,18,19,20' → '1–2, 18–20' cho dễ đọc.
function gonNgay(ds) {
  const ra = []
  for (let i = 0; i < ds.length; i++) {
    let j = i
    while (j + 1 < ds.length && ds[j + 1] === ds[j] + 1) j++
    ra.push(j > i ? `${ds[i]}–${ds[j]}` : `${ds[i]}`)
    i = j
  }
  return ra.join(', ')
}

const NHAN_KET_QUA = {
  success: 'thành công', wrong_password: 'sai mật khẩu', portal_error: 'lỗi cổng',
  captcha_timeout: 'bỏ dở', skipped: 'bỏ qua',
}

export default function TrangTuDong() {
  const router = useRouter()
  // Mở từ thông báo của tiện ích (?tu-lich=1). Đọc thẳng location — useSearchParams bắt bọc
  // Suspense mới build được, chỉ vì một cờ hiện dải chữ.
  const [moTuLich, setMoTuLich] = useState(false)

  const [duLieu, setDuLieu] = useState(null)
  const [nv, setNv] = useState('')
  const [timKiem, setTimKiem] = useState('')
  const [dangTai, setDangTai] = useState(true)
  const [loi, setLoi] = useState('')
  const [tienIch, setTienIch] = useState(null)
  const [hoTro, setHoTro] = useState(true)
  const [chon, setChon] = useState({})
  const [thuMuc, setThuMuc] = useState({})        // id → { tay, trangThai, ten }
  const [suaLich, setSuaLich] = useState(null)    // bản nháp khi đang sửa

  // Lượt chạy
  const [dangChay, setDangChay] = useState(false)
  const [tongViec, setTongViec] = useState(0)
  const [soXong, setSoXong] = useState(0)
  const [ketQua, setKetQua] = useState({})
  const [tienDo, setTienDo] = useState({})
  const [dangLamIds, setDangLamIds] = useState([])
  const [hangCaptcha, setHangCaptcha] = useState([])
  const [maGo, setMaGo] = useState('')
  const [canhBaoLo, setCanhBaoLo] = useState('')
  const dungLai = useRef(false)
  const dungCaLo = useRef(false)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getSession().then(({ data }) => { if (!data.session) router.replace('/login') })
    kiemTraTienIch().then(setTienIch)
    setHoTro(coHoTro())
    setMoTuLich(new URLSearchParams(window.location.search).get('tu-lich') === '1')
  }, [router])

  const taiDuLieu = useCallback(async (nvChon) => {
    setDangTai(true)
    try {
      const j = await fetch('/api/admin/tokhai/tu-dong' + (nvChon ? `?nv=${encodeURIComponent(nvChon)}` : ''))
        .then(r => r.json())
      if (j.error) { setLoi(j.error); return }
      setLoi('')
      setDuLieu(j)
      setNv(j.nv)
      // Mặc định tick sẵn đúng các công ty CẦN QUÉT mà đợt này chưa quét.
      setChon(Object.fromEntries((j.congTy || []).filter(c => c.canQuet && !c.daQuetDotNay).map(c => [c.id, true])))
      // Nhắc lại lịch cho tiện ích mỗi lần mở trang — lịch vừa sửa cũng tới tiện ích ngay.
      // Người không phụ trách chính công ty nào (khongNhac) không nhận nhắc — gửi lịch TẮT.
      datLichTienIch(j.khongNhac ? { ...j.lich, batTat: false } : j.lich)
    } catch (e) {
      setLoi(e.message)
    } finally {
      setDangTai(false)
    }
  }, [])

  useEffect(() => { taiDuLieu('') }, [taiDuLieu])

  const dsCty = duLieu?.congTy || []
  const dsIdHien = dsCty.map(c => c.id).join(',')

  // Thư mục đã nhớ trên máy này (IndexedDB, không gọi mạng).
  useEffect(() => {
    if (!hoTro || !dsIdHien) return
    let huy = false
    ;(async () => {
      const ra = {}
      for (const id of dsIdHien.split(',')) {
        if (huy) return
        ra[id] = await layThuMucCongTy(id)
      }
      if (!huy) setThuMuc(ra)
    })()
    return () => { huy = true }
  }, [dsIdHien, hoTro])

  const dsChon = dsCty.filter(c => chon[c.id])
  // Ô tìm chỉ ẨN BỚT dòng trên bảng — công ty đã tick mà bị ẩn vẫn nằm trong lượt chạy.
  const dsBang = dsCty.filter(c => khopTim(timKiem, c.ten, c.maKH, c.mst))
  const daChonHetBang = dsBang.length > 0 && dsBang.every(c => chon[c.id])
  const chonCaBang = (co) => setChon(p => ({ ...p, ...Object.fromEntries(dsBang.map(c => [c.id, co])) }))
  const coTay = c => thuMuc[c.id]?.tay && thuMuc[c.id]?.trangThai !== 'bi_tu_choi'
  const chuaTroThuMuc = dsChon.filter(c => !coTay(c)).length
  const coPhienAo = !!tienIch?.coPhienAo

  async function bamChonThuMuc(c) {
    try {
      await chonThuMucCongTy(c.id)
      const kq = await layThuMucCongTy(c.id)
      setThuMuc(p => ({ ...p, [c.id]: kq }))
    } catch (e) {
      if (e?.name !== 'AbortError') setLoi(e.message)
    }
  }

  // ── Hàng chờ gõ mã (giống Đồng bộ theo lô) ───────────────────────────────
  const themCaptcha = (cty, { anhCaptcha, nhan }) => new Promise(giaiQuyet => {
    setHangCaptcha(h => [...h, { khoa: `${cty.id}-${h.length}-${Date.now()}`, cty, anh: anhCaptcha, nhan, giaiQuyet }])
  })
  const traLoiCaptcha = ma => {
    setHangCaptcha(h => { const [dau, ...con] = h; if (dau) dau.giaiQuyet(ma); return con })
    setMaGo('')
  }
  const boHetCaptcha = () => {
    setHangCaptcha(h => { for (const x of h) x.giaiQuyet(null); return [] })
    setMaGo('')
  }

  async function chay() {
    // Xin lại quyền ghi thư mục NGAY TRONG cú bấm này — trình duyệt chỉ cho xin trong cú bấm.
    // Công ty nào không xin được thì vẫn đồng bộ, chỉ không tải file (báo rõ ở cột Kết quả).
    const tayTheo = {}
    for (const c of dsChon) {
      if (!thuMuc[c.id]?.tay) continue
      let kq = thuMuc[c.id]
      if (kq.trangThai !== 'san_sang') {
        kq = await layThuMucCongTy(c.id, { xinQuyen: true })
        setThuMuc(p => ({ ...p, [c.id]: kq }))
      }
      if (kq.trangThai === 'san_sang') tayTheo[c.id] = kq.tay
    }

    dungLai.current = false
    dungCaLo.current = false
    setDangChay(true)
    setKetQua({}); setTienDo({}); setHangCaptcha([]); setCanhBaoLo('')
    setSoXong(0); setTongViec(dsChon.length)

    const { tuNgay, denNgay } = duLieu.cuaSo
    const hangCho = [...dsChon]
    const dangLam = new Set()
    const capNhatDangLam = () => setDangLamIds([...dangLam])

    const chayMot = async c => {
      dangLam.add(c.id); capNhatDangLam()
      try {
        // Công ty chỉ cần tra nợ thuế (tờ khai đã đủ): lượt chỉ tra nợ, 1 mã thay vì 2, không tải file.
        const kq = c.chiTraNo
          ? await chayDongBo({
            clientId: c.id, chiTraNo: true,
            onCaptcha: th => themCaptcha(c, th),
            onTienDo: chu => setTienDo(p => ({ ...p, [c.id]: chu })),
          })
          : await chayTaiFile({
            clientId: c.id, tuNgay, denNgay, dongBo: true, tayCty: tayTheo[c.id] || null,
            onCaptcha: th => themCaptcha(c, th),
            onTienDo: chu => setTienDo(p => ({ ...p, [c.id]: chu })),
          })
        setKetQua(p => ({ ...p, [c.id]: { ...kq, khongTai: !tayTheo[c.id], chiTraNo: !!c.chiTraNo } }))
        if (kq.ket_qua === 'loi' && /429|quá dày/i.test(kq.moTa || '')) {
          dungCaLo.current = true
          setCanhBaoLo('⚠ Cổng thuế đang chặn vì gọi quá dày — đã DỪNG nhận công ty mới. Nghỉ 10–15 phút rồi bấm chạy lại.')
          boHetCaptcha()
        }
      } catch (e) {
        setKetQua(p => ({ ...p, [c.id]: { ket_qua: 'loi', moTa: e.message } }))
      } finally {
        dangLam.delete(c.id); capNhatDangLam()
        setTienDo(p => ({ ...p, [c.id]: '' }))
        setSoXong(n => n + 1)
      }
    }

    const soCungLuc = coPhienAo ? SO_CUNG_LUC : 1
    const dangCho = new Set()
    for (;;) {
      while (hangCho.length && dangCho.size < soCungLuc && !dungLai.current && !dungCaLo.current) {
        const c = hangCho.shift()
        const p = chayMot(c).finally(() => dangCho.delete(p))
        dangCho.add(p)
      }
      if (!dangCho.size) break
      await Promise.race([...dangCho])
    }
    setDangChay(false); setHangCaptcha([]); setDangLamIds([])
    // Đọc lại để cột "Lần cuối" và bảng theo dõi khớp với lượt vừa chạy (giữ kết quả trên màn hình).
    const j = await fetch('/api/admin/tokhai/tu-dong' + (nv ? `?nv=${encodeURIComponent(nv)}` : '')).then(r => r.json()).catch(() => null)
    if (j && !j.error) setDuLieu(j)
  }

  function bamDung() { dungLai.current = true; boHetCaptcha() }

  async function luuLich() {
    const r = await fetch('/api/admin/tokhai/tu-dong', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lich: {
        batTat: suaLich.batTat,
        gio: suaLich.gio.split(/[,\s]+/).filter(Boolean),
        gioThem: suaLich.gioThem.split(/[,\s]+/).filter(Boolean),
        ngayThem: suaLich.ngayThem.split(/[,\s]+/).filter(Boolean).flatMap(x => {
          const m = x.match(/^(\d+)[-–](\d+)$/)
          if (!m) return [+x]
          // '28-2' = 28 tới hết tháng rồi 1–2
          const [a, b] = [+m[1], +m[2]]
          return a <= b ? Array.from({ length: b - a + 1 }, (_, i) => a + i)
            : [...Array.from({ length: 31 - a + 1 }, (_, i) => a + i), ...Array.from({ length: b }, (_, i) => i + 1)]
        }),
        boCuoiTuan: suaLich.boCuoiTuan,
        ngayCu: +suaLich.ngayCu,
      } }),
    }).then(x => x.json())
    if (r.error) { setLoi(r.error); return }
    setSuaLich(null)
    taiDuLieu(nv)
  }

  const captchaDau = hangCaptcha[0] || null
  const lich = duLieu?.lich
  const dem = tt => Object.values(ketQua).filter(k => k.ket_qua === tt).length
  const tongFile = Object.values(ketQua).reduce((t, k) => t + (k.soFile || 0), 0)
  const tongMoi = Object.values(ketQua).reduce((t, k) => t + (k.themMoi || 0), 0)
  const soCanQuet = dsCty.filter(c => c.canQuet).length

  return (
    <AppShell>
      <div className="p-4 md:p-6 w-full">
        <TabToKhai />
        <h1 className="text-xl font-bold text-gray-900 mb-3">Tự đồng bộ</h1>

        {moTuLich && !dangChay && (
          <div className="mb-4 px-4 py-3 rounded-xl bg-green-50 border border-green-200 text-sm text-green-900">
            <b>Đến giờ đồng bộ tờ khai.</b> Danh sách bên dưới đã chọn sẵn công ty cần quét — bấm
            <b> Bắt đầu đồng bộ</b> rồi gõ mã captcha liên tục, phần còn lại máy tự làm.
          </div>
        )}

        {!tienIch?.co && tienIch && (
          <div className="mb-4 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
            <b>Chưa có tiện ích Chrome</b> — tự đồng bộ chỉ chạy khi máy đã cài tiện ích
            <b> Savitax — Cầu nối cổng thuế</b> (xem hướng dẫn cài).
          </div>
        )}
        {tienIch?.co && !tienIch.coLich && (
          <div className="mb-4 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
            Tiện ích Chrome trên máy này là bản {tienIch.phienBan} — chạy được, nhưng <b>chưa biết nhắc giờ</b>.
            Cập nhật lên bản 1.5 để đến giờ Chrome tự hiện thông báo.
          </div>
        )}
        {!hoTro && (
          <div className="mb-4 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
            Trình duyệt này không ghi được vào thư mục → chỉ đồng bộ trạng thái, không tải file. Dùng Chrome / Edge trên máy tính.
          </div>
        )}
        {duLieu?.chuaCaiSQL && (
          <div className="mb-4 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
            Chưa cài bảng lịch (sql/71_tokhai_no_thue_tu_dong.sql) — đang dùng lịch mặc định, chưa sửa được lịch.
          </div>
        )}
        {loi && <div className="mb-4 px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{loi}</div>}

        {/* ── Lịch ── */}
        {lich && (
          <div className="rounded-2xl border border-gray-200 bg-white shadow-sm p-3 mb-4 text-sm">
            {!suaLich ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-semibold text-gray-800">⏰ Lịch</span>
                {lich.batTat ? (
                  <>
                    <span>Hằng ngày lúc <b>{lich.gio.join(', ')}</b></span>
                    {lich.gioThem.length > 0 && lich.ngayThem.length > 0 && (
                      <span>· thêm <b>{lich.gioThem.join(', ')}</b> các ngày {gonNgay(lich.ngayThem)}</span>
                    )}
                    {lich.boCuoiTuan && <span className="text-gray-500">· nghỉ thứ Bảy, Chủ nhật</span>}
                    <span className="text-gray-500">· lần nhắc kế tiếp: <b>{ngayGio(duLieu.keTiep)}</b></span>
                  </>
                ) : <span className="text-red-700 font-medium">Đang TẮT — tiện ích không nhắc</span>}
                <div className="flex-1" />
                <span className="text-xs text-gray-400">Tra 31 ngày gần nhất: {duLieu.cuaSo.tuNgay} → {duLieu.cuaSo.denNgay}</span>
                {duLieu.quyenSuaLich && !duLieu.chuaCaiSQL && (
                  <button onClick={() => setSuaLich({
                    batTat: lich.batTat, gio: lich.gio.join(', '), gioThem: lich.gioThem.join(', '),
                    ngayThem: gonNgay(lich.ngayThem).replace(/–/g, '-'), boCuoiTuan: lich.boCuoiTuan, ngayCu: lich.ngayCu,
                  })} className="px-3 py-1 rounded-lg border border-gray-200 text-xs text-gray-600 hover:bg-gray-50">
                    Sửa lịch
                  </button>
                )}
              </div>
            ) : (
              <div className="grid gap-2 md:grid-cols-2">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={suaLich.batTat} onChange={e => setSuaLich(s => ({ ...s, batTat: e.target.checked }))} />
                  Bật nhắc tự đồng bộ
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={suaLich.boCuoiTuan} onChange={e => setSuaLich(s => ({ ...s, boCuoiTuan: e.target.checked }))} />
                  Nghỉ thứ Bảy, Chủ nhật
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-gray-600">Giờ chạy mọi ngày (cách nhau dấu phẩy)</span>
                  <input value={suaLich.gio} onChange={e => setSuaLich(s => ({ ...s, gio: e.target.value }))}
                    placeholder="08:30" className="px-2 py-1.5 border border-gray-200 rounded-lg font-mono" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-gray-600">Giờ chạy THÊM vào ngày quanh hạn nộp</span>
                  <input value={suaLich.gioThem} onChange={e => setSuaLich(s => ({ ...s, gioThem: e.target.value }))}
                    placeholder="14:00" className="px-2 py-1.5 border border-gray-200 rounded-lg font-mono" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-gray-600">Ngày quanh hạn nộp (VD: 18-22, 28-2)</span>
                  <input value={suaLich.ngayThem} onChange={e => setSuaLich(s => ({ ...s, ngayThem: e.target.value }))}
                    className="px-2 py-1.5 border border-gray-200 rounded-lg font-mono" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-gray-600">Công ty quá bao nhiêu ngày chưa đồng bộ thì vẫn quét</span>
                  <input type="number" min={1} max={60} value={suaLich.ngayCu}
                    onChange={e => setSuaLich(s => ({ ...s, ngayCu: e.target.value }))}
                    className="px-2 py-1.5 border border-gray-200 rounded-lg w-24" />
                </label>
                <div className="md:col-span-2 flex gap-2">
                  <button onClick={luuLich} className="px-4 py-1.5 rounded-lg bg-green-600 text-white text-sm font-medium">Lưu lịch</button>
                  <button onClick={() => setSuaLich(null)} className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm text-gray-600">Huỷ</button>
                  <span className="text-xs text-gray-500 self-center">Giờ theo giờ Việt Nam. Máy nhân viên nhận lịch mới ở lần mở app kế tiếp.</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Theo dõi (trưởng phòng / quản trị) ── */}
        {duLieu?.theoDoi?.length > 0 && (
          <details className="rounded-2xl border border-gray-200 bg-white shadow-sm mb-4" open={!dsCty.length}>
            <summary className="px-3 py-2.5 cursor-pointer text-sm font-semibold text-gray-800">
              Theo dõi hôm nay — {duLieu.theoDoi.filter(t => t.soChuaQuetDotNay > 0).length}/{duLieu.theoDoi.length} nhân viên còn công ty chưa quét đợt này
              {duLieu.moc && <span className="font-normal text-gray-500"> (đợt {gioPhut(duLieu.moc)})</span>}
            </summary>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-y border-gray-200 text-gray-500 text-[11px] uppercase tracking-wide">
                  <th className="text-left px-3 py-2">Nhân viên</th>
                  <th className="text-right px-2 py-2">Công ty</th>
                  <th className="text-right px-2 py-2">Cần quét</th>
                  <th className="text-right px-2 py-2">Chưa quét đợt này</th>
                  <th className="text-right px-2 py-2">Đã quét hôm nay</th>
                  <th className="text-right px-2 py-2">Lỗi hôm nay</th>
                  <th className="text-right px-2 py-2">Sai mật khẩu</th>
                  <th className="text-left px-3 py-2">Lần chạy cuối</th>
                </tr>
              </thead>
              <tbody>
                {duLieu.theoDoi.map(t => (
                  <tr key={t.staffId} onClick={() => !dangChay && taiDuLieu(t.staffId)}
                    className={'border-b border-gray-100 cursor-pointer hover:bg-blue-50/40 ' + (nv === t.staffId ? 'bg-blue-50/60' : '')}>
                    <td className="px-3 py-2"><b className="text-gray-800">{t.ten}</b> <span className="text-xs text-gray-400">{t.phong}</span></td>
                    <td className="px-2 py-2 text-right tabular-nums">{t.soCty}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{t.soCanQuet}</td>
                    <td className={'px-2 py-2 text-right tabular-nums ' + (t.soChuaQuetDotNay ? 'text-orange-700 font-bold' : 'text-green-700')}>{t.soChuaQuetDotNay}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{t.soQuetHomNay}</td>
                    <td className={'px-2 py-2 text-right tabular-nums ' + (t.soLoiHomNay ? 'text-red-700' : '')}>{t.soLoiHomNay}</td>
                    <td className={'px-2 py-2 text-right tabular-nums ' + (t.soSaiMatKhau ? 'text-red-700' : '')}>{t.soSaiMatKhau}</td>
                    <td className="px-3 py-2 text-xs text-gray-500">{ngayGio(t.lanCuoi)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="px-3 py-2 text-xs text-gray-400">Bấm vào một nhân viên để xem danh sách công ty của người đó.</p>
          </details>
        )}

        {/* ── Thanh chạy ── */}
        <div className="rounded-2xl border border-gray-200 bg-white shadow-sm p-3 mb-4">
          <div className="flex flex-wrap items-center gap-3">
            {duLieu?.quanLy && (
              <select value={nv} disabled={dangChay} onChange={e => taiDuLieu(e.target.value)}
                className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm bg-white">
                <option value="tat-ca">— Tất cả nhân viên —</option>
                {(duLieu.theoDoi || []).map(t => <option key={t.staffId} value={t.staffId}>{t.ten}</option>)}
                {!(duLieu.theoDoi || []).some(t => t.staffId === nv) && nv !== 'tat-ca' && <option value={nv}>(tôi)</option>}
              </select>
            )}
            <input value={timKiem} onChange={e => setTimKiem(e.target.value)}
              placeholder="Tìm tên công ty, mã KH, MST…"
              className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm w-64" />
            <span className="text-sm text-gray-600">
              <b>{soCanQuet}</b>/{dsCty.length} công ty cần quét · đã chọn <b>{dsChon.length}</b> ·
              cần gõ khoảng <b>{dsChon.length * 2}</b> mã captcha
              {chuaTroThuMuc > 0 && <span className="text-amber-700"> · {chuaTroThuMuc} công ty chưa trỏ thư mục (chỉ đồng bộ, không tải file)</span>}
            </span>
            <div className="flex-1" />
            {!dangChay ? (
              <button onClick={chay} disabled={!dsChon.length || !tienIch?.co}
                className="px-4 py-2 rounded-xl bg-green-600 text-white text-sm font-medium disabled:opacity-40 shadow-sm">
                Bắt đầu đồng bộ
              </button>
            ) : (
              <button onClick={bamDung} className="px-4 py-2 rounded-xl bg-gray-700 text-white text-sm font-medium shadow-sm">
                Dừng nhận công ty mới
              </button>
            )}
          </div>

          {dangChay && (
            <div className="mt-3 pt-3 border-t border-gray-100">
              <div className="flex items-center gap-3">
                <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full bg-green-500 rounded-full transition-all"
                    style={{ width: (tongViec ? (soXong / tongViec) * 100 : 0) + '%' }} />
                </div>
                <span className="text-sm font-medium text-gray-700 tabular-nums">{soXong}/{tongViec}</span>
              </div>
              {dangLamIds.map(id => {
                const c = dsCty.find(x => x.id === id)
                return c ? <p key={id} className="text-xs text-gray-500 mt-1.5"><b className="text-gray-700">{c.ten}</b> — {tienDo[id] || 'đang chạy…'}</p> : null
              })}
            </div>
          )}
          {canhBaoLo && <div className="mt-3 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{canhBaoLo}</div>}
        </div>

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

        {Object.keys(ketQua).length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-4">
            <OTong mau="xanhLa" so={dem('xong')} nhan="Xong" />
            <OTong mau="do" so={dem('loi')} nhan="Lỗi" />
            <OTong mau="xam" so={dem('bo_qua')} nhan="Bỏ qua" />
            <OTong mau="xanhDuong" so={tongFile} nhan="File đã tải" phu={`${tongMoi} hồ sơ mới`} />
          </div>
        )}

        {dangTai && <p className="text-sm text-gray-400 py-10 text-center">Đang tải…</p>}

        {!dangTai && (
          <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gradient-to-r from-gray-50 to-white border-b-2 border-gray-200 text-gray-500">
                  <th className="px-3 py-2.5 w-10">
                    <input type="checkbox" disabled={dangChay}
                      checked={daChonHetBang} onChange={e => chonCaBang(e.target.checked)} />
                  </th>
                  <th className="text-left px-2 py-2.5 font-semibold uppercase text-[11px] tracking-wide">Công ty</th>
                  <th className="text-left px-2 py-2.5 font-semibold uppercase text-[11px] tracking-wide">Vì sao cần quét</th>
                  <th className="text-left px-2 py-2.5 font-semibold uppercase text-[11px] tracking-wide">Thư mục</th>
                  <th className="text-left px-2 py-2.5 font-semibold uppercase text-[11px] tracking-wide">Lần cuối</th>
                  <th className="text-left px-2 py-2.5 font-semibold uppercase text-[11px] tracking-wide">Kết quả</th>
                </tr>
              </thead>
              <tbody>
                {dsBang.map(c => {
                  const kq = ketQua[c.id]
                  const dangLam = dangLamIds.includes(c.id)
                  const tm = thuMuc[c.id]
                  const chanChay = c.trangThaiTaiKhoan !== 'active' && c.trangThaiTaiKhoan !== 'portal_error'
                  return (
                    <tr key={c.id} className={'border-b border-gray-100 odd:bg-white even:bg-slate-50/60 align-top '
                      + (dangLam ? 'ring-2 ring-inset ring-blue-300' : '') + (!c.canQuet ? ' opacity-60' : '')}>
                      <td className="px-3 py-2.5">
                        <input type="checkbox" disabled={dangChay || chanChay} checked={!!chon[c.id]}
                          onChange={e => setChon(p => ({ ...p, [c.id]: e.target.checked }))} />
                      </td>
                      <td className="px-2 py-2.5">
                        <p className="font-medium text-gray-900 leading-tight">{c.ten}</p>
                        <p className="text-xs text-gray-400">{c.maKH || '—'} · MST {c.mst || '—'}{c.laHKD ? ' · HKD' : ''}
                          {nv === 'tat-ca' && <> · {c.nhanVien}</>}</p>
                      </td>
                      <td className="px-2 py-2.5 text-xs">
                        {chanChay
                          ? <span className="text-red-700">Tài khoản cổng: {c.trangThaiTaiKhoan === 'wrong_password' ? 'sai mật khẩu' : c.trangThaiTaiKhoan} — sửa ở tab Kết nối cổng</span>
                          : c.lyDo?.length
                            ? <ul className="list-disc pl-4 text-gray-700">{c.lyDo.map((l, i) => <li key={i}>{l}</li>)}</ul>
                            : <span className="text-green-700">Đủ hồ sơ — không cần quét</span>}
                        {c.daQuetDotNay
                          ? <p className="text-green-700 mt-0.5">✓ Đã quét đợt này</p>
                          : c.quetHomNay && !c.canQuet && c.lyDo?.length > 0 && <p className="text-gray-500 mt-0.5">✓ Đã quét hôm nay — mai quét lại</p>}
                      </td>
                      <td className="px-2 py-2.5 text-xs">
                        {tm?.tay
                          ? <span className={tm.trangThai === 'san_sang' ? 'text-green-700' : 'text-amber-700'}
                              title={tm.trangThai === 'san_sang' ? '' : 'Bấm Bắt đầu để trình duyệt xin lại quyền ghi'}>
                              📁 {tm.ten}{tm.trangThai !== 'san_sang' ? ' (cần cho phép lại)' : ''}
                            </span>
                          : hoTro && <button disabled={dangChay} onClick={() => bamChonThuMuc(c)}
                              className="px-2 py-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50">Chọn thư mục</button>}
                      </td>
                      <td className="px-2 py-2.5 text-xs text-gray-500">
                        {c.lanCuoi ? <>{ngayGio(c.lanCuoi.luc)}<br />{NHAN_KET_QUA[c.lanCuoi.ketQua] || c.lanCuoi.ketQua}</> : '—'}
                      </td>
                      <td className="px-2 py-2.5 text-xs">
                        {dangLam && <span className="text-blue-700 font-medium">đang chạy…</span>}
                        {!dangLam && kq?.ket_qua === 'xong' && (
                          <span className="text-green-700">
                            {kq.chiTraNo ? '✓ Chỉ tra nợ thuế' : <>✓ {kq.soHoSo || 0} hồ sơ · {kq.themMoi || 0} mới · {kq.soFile || 0} file</>}
                            {!kq.chiTraNo && kq.khongTai && <span className="text-amber-700"> · không tải file (chưa có thư mục)</span>}
                            {kq.traNo && (kq.traNo.ok
                              ? <span className={'block ' + (kq.traNo.tongQuaHan > 0 ? 'text-orange-700' : 'text-green-700')}>
                                  Nợ thuế: {kq.traNo.tongConPhaiNop > 0
                                    ? `còn ${kq.traNo.tongConPhaiNop.toLocaleString('vi-VN')}đ`
                                      + (kq.traNo.tongQuaHan > 0 ? `, quá hạn ${kq.traNo.tongQuaHan.toLocaleString('vi-VN')}đ` : '')
                                    : 'không nợ'}
                                </span>
                              : <span className="text-amber-700 block">Chưa tra được nợ thuế: {String(kq.traNo.lyDo || '').split(' [HTTP')[0]}</span>)}
                            {kq.loiGhi?.length > 0 && <span className="text-red-700 block">{kq.loiGhi.length} file ghi hỏng: {kq.loiGhi[0]}</span>}
                            {kq.loi?.length > 0 && <span className="text-amber-700 block">{kq.loi[0]}</span>}
                          </span>
                        )}
                        {!dangLam && kq?.ket_qua === 'loi' && <span className="text-red-700">{kq.moTa}</span>}
                        {!dangLam && kq?.ket_qua === 'bo_qua' && <span className="text-gray-400">bỏ qua</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!!dsCty.length && !dsBang.length && (
              <p className="px-4 py-10 text-center text-sm text-gray-500">
                Không có công ty nào khớp “{timKiem.trim()}”.
              </p>
            )}
            {!dsCty.length && (
              <p className="px-4 py-10 text-center text-sm text-gray-500">
                Không có công ty nào đã nối tài khoản cổng thuế trong danh sách này.
                <span className="block text-xs text-gray-400 mt-1">Nhập tài khoản ở tab <b>Kết nối cổng</b>.</span>
              </p>
            )}
          </div>
        )}
      </div>
    </AppShell>
  )
}
