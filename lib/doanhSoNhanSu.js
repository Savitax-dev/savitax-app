// Báo cáo KPI → tab "Doanh số nhân sự" (anh duyệt 06/12/2026, spec docs/spec/bao-cao-doanh-so-nhan-su.md).
// Hàm THUẦN — route api/admin/doanh-so-nhan-su đọc dữ liệu rồi gọi đây; bộ kiểm scripts/test-doanh-so-nhan-su.mjs.
//
// Doanh số một tháng = ĐÚNG doanh thu của bảng lương (tinhDoanhThuThang, lib/luong/bangLuong.js): phí kế toán phải thu
// của công ty phụ trách CHÍNH, chưa VAT (÷ 1,08), công ty quý ÷ 3. Hiện thêm cột GỒM VAT (anh yêu cầu 06/12).
// Tối thiểu = "doanh thu tối thiểu" trong hồ sơ lương ở tháng CUỐI khoảng xem; trưởng phòng không có tối thiểu.
// Gợi ý giao thêm = phần thiếu ÷ phí bình quân một công ty của phòng (chưa VAT, tháng cuối), làm tròn LÊN.

import { docDuLieuDoanhThu, tinhDoanhThuThang } from './luong/bangLuong.js'
import { luongCuaThang } from './luong/ngayCong.js'

// Danh sách tháng từ (nam, thang) tới (nam, thang), tối đa `toiDa` tháng — null nếu sai / ngược / quá dài.
export function dsThang(tu, den, toiDa = 12) {
  const so = (x) => x.nam * 12 + (x.thang - 1)
  if (!tu || !den || so(den) < so(tu) || so(den) - so(tu) + 1 > toiDa) return null
  const out = []
  for (let k = so(tu); k <= so(den); k++) out.push({ nam: Math.floor(k / 12), thang: (k % 12) + 1 })
  return out
}

// 'YYYY-MM' → { nam, thang } hoặc null
export function docThang(s) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(s || ''))
  if (!m) return null
  const nam = Number(m[1]), thang = Number(m[2])
  return nam >= 2024 && nam <= 2100 && thang >= 1 && thang <= 12 ? { nam, thang } : null
}

// thangs: [{nam, thang}] · theoThang: [Map staffId → { tong, tongGomVat, soCty, congTy }] (cùng thứ tự)
// phong: [{ id, ten }] · nhanVien: [{ id, ten, roomId, laTruongPhong, nghi }]
// toiThieuCua(staffId) → số | null (mức ở tháng cuối)
export function tongHopDoanhSo({ thangs, theoThang, phong, nhanVien, toiThieuCua }) {
  const cuoi = theoThang.length - 1
  const ketQua = []
  for (const p of phong) {
    const nv = nhanVien.filter(s => s.roomId === p.id)
    const dong = nv.map(s => {
      const thang = theoThang.map(m => {
        const x = m.get(s.id)
        return { chuaVat: Math.round(x?.tong || 0), gomVat: Math.round(x?.tongGomVat || 0), soCty: x?.soCty || 0 }
      })
      return { id: s.id, ten: s.ten, laTruongPhong: !!s.laTruongPhong, nghi: !!s.nghi, thang,
        congTy: (theoThang[cuoi]?.get(s.id)?.congTy || []).filter(c => c.doanhThu > 0 || c.phiThang > 0) }
    })
      // người đã nghỉ mà không còn doanh số trong khoảng xem thì bỏ
      .filter(d => !d.nghi || d.thang.some(t => t.chuaVat || t.gomVat))
    const tong = thangs.map((_, k) => ({
      chuaVat: dong.reduce((a, d) => a + d.thang[k].chuaVat, 0),
      gomVat: dong.reduce((a, d) => a + d.thang[k].gomVat, 0),
      soCty: dong.reduce((a, d) => a + d.thang[k].soCty, 0),
    }))
    const tc = tong[cuoi]
    const phiBinhQuan = tc && tc.soCty > 0 ? Math.round(tc.chuaVat / tc.soCty) : null
    for (const d of dong) {
      const toiThieu = d.laTruongPhong ? null : (toiThieuCua(d.id) ?? null)
      const ds = d.thang[cuoi]?.chuaVat || 0
      d.toiThieu = toiThieu
      d.chenhLech = toiThieu === null ? null : ds - toiThieu
      d.goiYSoCty = d.chenhLech !== null && d.chenhLech < 0 && phiBinhQuan ? Math.ceil(-d.chenhLech / phiBinhQuan) : null
    }
    // TP đầu, rồi theo tên
    dong.sort((a, b) => (b.laTruongPhong - a.laTruongPhong) || a.ten.localeCompare(b.ten, 'vi'))
    if (dong.length) ketQua.push({ id: p.id, ten: p.ten, dong, tong, phiBinhQuan })
  }
  return { thangs, phong: ketQua }
}

// ── Phần đọc dữ liệu (máy chủ) ── route api/admin/doanh-so-nhan-su lo PHẠM VI phòng, hàm này lo số.
// phong: [{ id, name }] các phòng được xem. KHÔNG trả lương / cấp bậc — cấp bậc chỉ dùng để biết ai là trưởng phòng.
const VAI_TRO_TP = ['leader', 'hcns_leader', 'sales_leader', 'phaply_leader']

export async function docBaoCaoDoanhSo(supabase, { thangs, phong }) {
  const pad = n => String(n).padStart(2, '0')
  const idPhong = new Set(phong.map(r => r.id))
  const [{ data: staff, error: eS }, { data: capBac }, du] = await Promise.all([
    supabase.from('staff').select('id, full_name, room_id, role, is_active').order('id'),
    supabase.from('luong_cap_bac').select('ma, nhom'),
    docDuLieuDoanhThu(supabase),
  ])
  if (eS) throw new Error(eS.message)
  const nv = (staff || []).filter(s => idPhong.has(s.room_id))
  const ids = nv.map(s => s.id)

  const cuoi = thangs[thangs.length - 1]
  const moc = cuoi.nam + '-' + pad(cuoi.thang) + '-01'
  const lichSu = []
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from('luong_nhan_vien').select('id, staff_id, ap_dung_tu, cap_bac, doanh_thu_toi_thieu')
      .in('staff_id', ids.slice(i, i + 200)).lte('ap_dung_tu', moc).order('id')
    if (error) throw new Error(error.message)
    lichSu.push(...(data || []))
  }
  const cap = new Map((capBac || []).map(c => [c.ma, c]))
  const luongCua = id => luongCuaThang(lichSu.filter(l => l.staff_id === id), cuoi.nam, cuoi.thang)

  const theoThang = thangs.map(t => tinhDoanhThuThang(du, t.nam, t.thang))
  const nhanVien = nv
    // Quản trị nằm trong phòng mà không phụ trách công ty nào thì không hiện
    .filter(s => s.role !== 'admin' || theoThang.some(m => m.has(s.id)))
    .map(s => {
      const luong = luongCua(s.id)
      const c = luong?.cap_bac ? cap.get(luong.cap_bac) : null
      // Cùng luật bảng lương (tinhBangLuong): có cấp bậc thì theo nhóm cấp bậc, không thì theo vai trò chính.
      const laTruongPhong = c ? c.nhom === 'truong_phong' : VAI_TRO_TP.includes(s.role)
      return { id: s.id, ten: s.full_name || '(không tên)', roomId: s.room_id, laTruongPhong, nghi: s.is_active === false }
    })
  return tongHopDoanhSo({
    thangs, theoThang, phong: phong.map(r => ({ id: r.id, ten: r.name })), nhanVien,
    toiThieuCua: id => {
      const v = luongCua(id)?.doanh_thu_toi_thieu
      return v === null || v === undefined || v === '' ? null : Number(v)
    },
  })
}
