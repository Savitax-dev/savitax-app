// Phân hệ Tiền lương — dựng BẢNG LƯƠNG một tháng từ dữ liệu thật (chỉ đọc, không ghi gì).
// Dùng chung cho màn hình Bảng lương và file Excel (bước 3) để hai nơi luôn ra một số.
//
// Bảng lương tháng N lấy:
//   lương cơ bản / lương BHXH đang áp dụng ở tháng N (luong_nhan_vien, lịch sử theo tháng)
//   ngày công tháng N (luong_cham_cong) · ngày công chuẩn tháng N (trừ CN + luong_ngay_le)
//   %-công việc tháng N và %-công nợ tháng N−1 — ĐÚNG hàm của Báo cáo KPI (lib/kpiTongQuan.js)
//   doanh thu thực tế tháng N = phí kế toán phải thu của công ty mình phụ trách CHÍNH, quy về tháng
//   thưởng Dịch vụ khác = các dòng khai ĐÃ được trưởng phòng duyệt cho kỳ lương N
//   thuế TNCN (thueTncn.js): lũy tiến cho người tham gia BHXH, khấu trừ 10% cho người thử việc / học việc
import { tinhKpiToanCty } from '../kpiTongQuan.js'
import { countsForMonth } from '../contractDates.js'
import { hoaHongThang } from './hoaHong.js'
import { resolveFeeForMonth } from '../feeDue.js'
import { ngayCongChuan, luongCuaThang } from './ngayCong.js'
import { thuongTheoKpi, thuongDoanhSo, thuongDoanhSoPhong, doanhThuThangCuaCongTy, luongTheoCong, thangLui, tacPhongNhanVien, diemKpiPhong } from './thuong.js'
import { khauTru, congTyDong } from './khauTru.js'
import { thueTncn } from './thueTncn.js'
import { laPhongNgoaiNghiepVu } from '../loaiPhong.js'
import { docCtyDacThu } from '../ctyDacThu.js'
// Phòng HCNS (anh chốt 03/11/2026, từ kỳ lương T10): doanh thu thời kỳ + thời điểm, thưởng 20% phần thời điểm dư; TP 1% tổng tối thiểu
import { doanhThuHcnsTheoNhanVien, thuongVuotHcns } from './doanhThuHcns.js'
import { dongCuaBanGhi, tongHoanVat } from './dieuChinh.js'
// Phòng Kinh doanh (anh chốt 03/12/2026): (doanh số tháng − mốc 30tr/35tr) × 10% — số của tab "Doanh số & thưởng"
import { thuongKinhDoanhThang } from './thuongKinhDoanh.js'

const pad = n => String(n).padStart(2, '0')

async function docHet(q) {
  const out = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await q().order('id').range(from, from + 999)
    if (error) throw new Error(error.message)
    out.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  return out
}

// Doanh thu thực tế từng nhân viên trong (nam, thang): Map staffId → { tong, soCty, congTy:[…] }.
// Công ty tính nếu đã bắt đầu hợp đồng và chưa ngưng ở tháng đó (countsForMonth tôn trọng
// service_end). Không dựa vào clients.status: đó là trạng thái HÔM NAY, không phải của tháng cũ —
// công ty ngưng mà không ghi tháng ngưng thì không biết ngưng lúc nào nên bỏ qua.
// Hạn chế đã biết: người phụ trách lấy theo HIỆN TẠI (clients.assigned_to), app chưa lưu lịch sử đổi.
export async function doanhThuTheoNhanVien(supabase, nam, thang) {
  return tinhDoanhThuThang(await docDuLieuDoanhThu(supabase), nam, thang)
}

// Đọc MỘT lần dữ liệu để tính doanh thu nhiều tháng (Báo cáo KPI → tab Doanh số nhân sự, anh duyệt 06/12/2026).
// Lịch sử phí đọc cho mọi công ty CÓ THỂ được tính ở một tháng nào đó — tháng nào tính công ty nào vẫn do
// countsForMonth quyết ở tinhDoanhThuThang, nên số từng tháng y hệt cách đọc riêng từng tháng trước đây.
export async function docDuLieuDoanhThu(supabase) {
  let clients
  try {
    clients = await docHet(() => supabase.from('clients')
      .select('id, name, client_code, monthly_fee, fee_period, assigned_to, contract_start, created_at, status, service_end')
      .not('assigned_to', 'is', null))
  } catch {
    clients = await docHet(() => supabase.from('clients')
      .select('id, name, client_code, monthly_fee, fee_period, assigned_to, contract_start, created_at, status')
      .not('assigned_to', 'is', null))
  }
  const coThe = clients.filter(c => c.status === 'active' || (c.service_end && c.status !== 'active'))
  const ids = coThe.map(c => c.id)
  const feePlan = [], changeLog = []
  for (let i = 0; i < ids.length; i += 200) {
    const lo = ids.slice(i, i + 200)
    feePlan.push(...await docHet(() => supabase.from('service_fees').select('id, client_id, year, month, amount').in('client_id', lo).eq('type', 'fee_plan')))
    changeLog.push(...await docHet(() => supabase.from('client_change_log').select('id, client_id, old_value, changed_at').in('client_id', lo).eq('entity', 'monthly_fee').eq('action', 'update')))
  }
  // Công ty thu phí KHÔNG VAT (lib/ctyDacThu.js): doanh thu không chia 1,08
  const dacThu = await docCtyDacThu(supabase)
  return { clients: coThe, feePlan, changeLog, khongVat: dacThu.khongVat }
}

// Hàm THUẦN: doanh thu từng nhân viên trong (nam, thang) từ dữ liệu docDuLieuDoanhThu.
//   tong / doanhThu = CHƯA VAT (số tính thưởng); tongGomVat / phiThang = phí phải thu của tháng GỒM VAT (quý ÷ 3;
//   công ty không VAT thì hai số bằng nhau).
export function tinhDoanhThuThang({ clients, feePlan, changeLog, khongVat: dsKhongVat }, nam, thang) {
  const theoNv = new Map()
  for (const c of clients) {
    if (!countsForMonth(c, nam, thang)) continue
    const phi = resolveFeeForMonth(feePlan, c.id, nam, thang, c.monthly_fee, changeLog)
    const khongVat = dsKhongVat.has(c.id)
    const quy = c.fee_period === 'quarterly'
    const dt = doanhThuThangCuaCongTy(phi, c.fee_period, khongVat)
    const phiThang = Math.round((Number(phi) || 0) / (quy ? 3 : 1))
    if (!theoNv.has(c.assigned_to)) theoNv.set(c.assigned_to, { tong: 0, tongGomVat: 0, soCty: 0, congTy: [] })
    const x = theoNv.get(c.assigned_to)
    x.tong += dt
    x.tongGomVat += phiThang
    if (dt > 0) x.soCty++
    x.congTy.push({ id: c.id, ten: c.name, ma: c.client_code, phiKy: Number(phi) || 0, quy, doanhThu: dt, phiThang, khongVat })
  }
  return theoNv
}

export async function tinhBangLuong(supabase, nam, thang) {
  // Kỳ số liệu (anh chốt lại 19/10/2026): %-công việc CÙNG tháng N, %-công nợ tháng N−1, doanh thu
  // tháng N (phí phải thu của tháng, quý chia 3). Trước đó là việc N−1 / nợ N−2 / doanh thu N−1.
  const kyViec = thangLui(nam, thang, 0), kyNo = thangLui(nam, thang, 1), kyDt = thangLui(nam, thang, 0)
  const moc = nam + '-' + pad(thang)

  const [{ data: staff, error: e1 }, { data: rooms }, { data: capBac }, lichSuLuong, { data: cong }, { data: le }, dvk] = await Promise.all([
    supabase.from('staff').select('id, full_name, room_id, role, is_active').eq('is_active', true).order('full_name'),
    supabase.from('rooms').select('id, name, type'),
    supabase.from('luong_cap_bac').select('ma, ten, nhom'),
    // Cột so_nguoi_phu_thuoc có từ sql/35 — chưa chạy thì đọc như cũ (0 người phụ thuộc).
    // Cột khong_tinh_thue có từ sql/50 — chưa chạy thì đọc như cũ (ai cũng tính thuế).
    docHet(() => supabase.from('luong_nhan_vien').select('id, staff_id, ap_dung_tu, cap_bac, luong_co_ban, doanh_thu_toi_thieu, luong_bhxh, tham_gia_bhxh, so_nguoi_phu_thuoc, khong_tinh_thue').lte('ap_dung_tu', moc + '-01'))
      .catch(() => docHet(() => supabase.from('luong_nhan_vien').select('id, staff_id, ap_dung_tu, cap_bac, luong_co_ban, doanh_thu_toi_thieu, luong_bhxh, tham_gia_bhxh, so_nguoi_phu_thuoc').lte('ap_dung_tu', moc + '-01')))
      .catch(() => docHet(() => supabase.from('luong_nhan_vien').select('id, staff_id, ap_dung_tu, cap_bac, luong_co_ban, doanh_thu_toi_thieu, luong_bhxh, tham_gia_bhxh').lte('ap_dung_tu', moc + '-01'))),
    supabase.from('luong_cham_cong').select('*').eq('nam', nam).eq('thang', thang),
    supabase.from('luong_ngay_le').select('ngay').gte('ngay', moc + '-01').lte('ngay', moc + '-' + pad(new Date(Date.UTC(nam, thang, 0)).getUTCDate())),
    supabase.from('luong_dvk_khai').select('staff_id, ten_dv, so_tien, ty_le, tien_thuong, trang_thai, ghi_chu, service_id').eq('nam', nam).eq('thang', thang),
  ])
  // Phụ cấp / điều chỉnh ngoại lệ do kế toán nội bộ nhập (sql/34). Chưa chạy SQL thì coi như không có.
  // Nhiều dòng (sql/47, cột chi_tiet) — chưa chạy SQL thì đọc như cũ, dongCuaBanGhi dựng lại từ hai cột tổng.
  let dc = await supabase.from('luong_dieu_chinh').select('staff_id, phu_cap, dieu_chinh, ly_do, sua_boi, sua_luc, chi_tiet').eq('nam', nam).eq('thang', thang)
  if (dc.error) dc = await supabase.from('luong_dieu_chinh').select('staff_id, phu_cap, dieu_chinh, ly_do, sua_boi, sua_luc').eq('nam', nam).eq('thang', thang)
  const dcNv = new Map((dc.error ? [] : dc.data || []).map(x => [x.staff_id, x]))
  // Tài khoản nhận lương (sql/35). Chưa chạy SQL thì để trống.
  const nh = await supabase.from('luong_ngan_hang').select('staff_id, ngan_hang, so_tai_khoan, chu_tai_khoan')
  const nhNv = new Map((nh.error ? [] : nh.data || []).map(x => [x.staff_id, x]))
  if (e1) throw new Error(e1.message)

  const [kpiViec, kpiNo, dtTheoNv, hoaHong, dtHcns, thuongKd] = await Promise.all([
    tinhKpiToanCty(supabase, kyViec.nam, kyViec.thang),
    tinhKpiToanCty(supabase, kyNo.nam, kyNo.thang),
    doanhThuTheoNhanVien(supabase, kyDt.nam, kyDt.thang),
    // Hoa hồng giới thiệu (sql/39) — phần khách trả thêm từ lần chốt trước × % bậc. Chưa có SQL → rỗng.
    hoaHongThang(supabase, nam, thang, { countsForMonth }),
    doanhThuHcnsTheoNhanVien(supabase, kyDt.nam, kyDt.thang).catch(() => new Map()),
    thuongKinhDoanhThang(supabase, kyDt.nam, kyDt.thang).catch(() => new Map()),
  ])
  // Thưởng doanh số PHÒNG của trưởng phòng (1%, thuong.js): doanh thu phòng = doanh thu các công ty có nhân viên
  // phụ trách chính thuộc phòng (lib/clientRoom.js — kể cả nhân viên đã nghỉ còn giữ công ty). Phòng làm trưởng
  // = vai trò leader CHÍNH + dòng kiêm nhiệm leader (staff_extra_roles) — đúng luật roomsWithRole.
  const [{ data: nvPhong }, { data: kiemNhiem }] = await Promise.all([
    supabase.from('staff').select('id, room_id'),
    supabase.from('staff_extra_roles').select('staff_id, room_id, role'),
  ])
  const phongCuaNv = new Map((nvPhong || []).map(s => [s.id, s.room_id]))
  const dtPhong = new Map()
  for (const [id, x] of dtTheoNv) {
    const r = phongCuaNv.get(id)
    if (r) dtPhong.set(r, (dtPhong.get(r) || 0) + x.tong)
  }
  // Trưởng phòng HCNS (hcns_leader ở phòng type 'hcns', kể cả kiêm nhiệm — vd chị Diệu): 1% × doanh thu thời kỳ phòng,
  // tối đa bằng tổng mức tối thiểu nhân viên HCNS (xem dưới).
  const loaiPhong = new Map((rooms || []).map(r => [r.id, r.type]))
  const laTpHcns = (role, roomId) => role === 'hcns_leader' && loaiPhong.get(roomId) === 'hcns'
  // Anh chốt lại 03/11/2026: nền 1% = TỔNG DOANH THU THỜI KỲ của nhân viên phòng HCNS, tối đa bằng tổng mức tối thiểu
  // (chưa đạt tối thiểu thì lấy đúng doanh thu thời kỳ; đạt / vượt thì tính trên tổng mức tối thiểu).
  const hcnsPhong = new Map()
  for (const r of (rooms || []).filter(r => r.type === 'hcns')) {
    const nvPhongHcns = (staff || []).filter(n => n.room_id === r.id && !laTpHcns(n.role, r.id))
    const tongToiThieu = nvPhongHcns.reduce((a, n) => a + (Number(luongCuaThang(lichSuLuong.filter(l => l.staff_id === n.id), nam, thang)?.doanh_thu_toi_thieu) || 0), 0)
    const tongThoiKy = nvPhongHcns.reduce((a, n) => a + (dtHcns.get(n.id)?.thoiKy || 0), 0)
    hcnsPhong.set(r.id, { tongToiThieu, tongThoiKy })
    dtPhong.set(r.id, Math.min(tongThoiKy, tongToiThieu))
  }
  const phongTruongCua = s => [...new Set([
    ...((s.role === 'leader' || laTpHcns(s.role, s.room_id)) && s.room_id ? [s.room_id] : []),
    ...(kiemNhiem || []).filter(e => e.staff_id === s.id && e.room_id && (e.role === 'leader' || laTpHcns(e.role, e.room_id))).map(e => e.room_id),
  ])]

  const viecNv = new Map(kpiViec.staff.map(s => [s.staff_id, s]))
  const noNv = new Map(kpiNo.staff.map(s => [s.staff_id, s]))
  const viecPhong = new Map(kpiViec.rooms.map(r => [r.room_id, r]))
  const noPhong = new Map(kpiNo.rooms.map(r => [r.room_id, r]))
  const phong = new Map((rooms || []).map(r => [r.id, r]))
  const cap = new Map((capBac || []).map(c => [c.ma, c]))
  const congNv = new Map((cong || []).map(c => [c.staff_id, c]))
  const chuan = ngayCongChuan(nam, thang, (le || []).map(x => x.ngay)).chuan
  const dvkNv = new Map()
  if (!dvk.error) for (const d of dvk.data || []) {
    if (!dvkNv.has(d.staff_id)) dvkNv.set(d.staff_id, { duyet: 0, choDuyet: 0 })
    const x = dvkNv.get(d.staff_id)
    if (d.trang_thai === 'da_duyet') { x.duyet += Number(d.tien_thuong) || 0; (x.dong ||= []).push(d) }
    else if (d.trang_thai === 'cho_duyet') x.choDuyet++
  }

  // Phòng remote KHÔNG tính lương trên app (anh chốt 23/10/2026).
  const dong = (staff || []).filter(s => phong.get(s.room_id)?.type !== 'remote')
    .filter(s => s.role !== 'admin' || lichSuLuong.some(l => l.staff_id === s.id)).map(s => {
    const p = phong.get(s.room_id)
    const luong = luongCuaThang(lichSuLuong.filter(l => l.staff_id === s.id), nam, thang)
    const capNv = luong?.cap_bac ? cap.get(luong.cap_bac) : null
    const laTruongPhong = capNv ? capNv.nhom === 'truong_phong' : ['leader', 'hcns_leader', 'sales_leader', 'phaply_leader'].includes(s.role)
    // Phòng HCNS / Kinh doanh không có %-công việc, %-công nợ kiểu kế toán → không tự tính thưởng KPI.
    const kpiApDung = !!p && !laPhongNgoaiNghiepVu(p.type)
    const c = congNv.get(s.id)
    const ngayTinh = c ? Number(c.ngay_di_lam) + Number(c.nghi_phep) : null
    const soLanViPham = c ? Number(c.so_lan_vi_pham) || 0 : 0
    const chuanDung = c?.ngay_cong_chuan ? Number(c.ngay_cong_chuan) : chuan
    const pctViec = kpiApDung ? (viecNv.get(s.id)?.task_pct ?? null) : null
    const pctNo = kpiApDung ? (noNv.get(s.id)?.debt_pct ?? null) : null
    const dt = dtTheoNv.get(s.id) || { tong: 0, soCty: 0, congTy: [] }
    const thuongViec = kpiApDung ? thuongTheoKpi(pctViec) : 0
    const thuongNo = kpiApDung ? thuongTheoKpi(pctNo) : 0
    // Trưởng phòng: 20% doanh thu công ty tự làm — KHÔNG cần mức lương / doanh thu tối thiểu nên tính
    // được cả khi chưa đặt lương. Nhân viên thì cần mức tối thiểu theo cấp (chưa đặt lương → 0).
    // Nhân viên phòng HCNS: doanh thu = thời kỳ + thời điểm, thưởng chỉ phần THỜI ĐIỂM dư sau khi lấp mức tối thiểu
    const hc = p?.type === 'hcns' ? (dtHcns.get(s.id) || { thoiKy: 0, soCtyThoiKy: 0, thoiDiem: 0, soDvThoiDiem: 0, congTy: [], hoSo: [] }) : null
    const vuotHcns = hc ? thuongVuotHcns({ thoiKy: hc.thoiKy, thoiDiem: hc.thoiDiem, toiThieu: luong?.doanh_thu_toi_thieu ?? null }) : null
    // Phòng Kinh doanh: thưởng = (doanh số hợp đồng tiền về trong tháng − mốc theo cấp) × tỷ lệ, KHÔNG cần đặt lương
    // (mốc ở "Cài đặt thưởng" của Phòng KD, không phải doanh_thu_toi_thieu). Không có lần thu nào → 0.
    const kd = p?.type === 'kinhdoanh' ? (thuongKd.get(s.id) || { doanhSo: 0, nguong: null, vuot: 0, thuong: 0, tyLe: 0, hopDong: [], trangThai: 'Chưa có lần thu', lech: false }) : null
    const thuongDs = kd ? kd.thuong : hc ? (luong ? vuotHcns.thuong : 0)
      : (luong || laTruongPhong) ? thuongDoanhSo({ doanhThu: dt.tong, toiThieu: luong?.doanh_thu_toi_thieu ?? null, laTruongPhong }) : 0
    const thuongDvk = dvkNv.get(s.id)?.duyet || 0
    const dsPhongTp = phongTruongCua(s).map(r => ({ room_id: r, ten: phong.get(r)?.name || '', doanhThu: dtPhong.get(r) || 0, theoToiThieu: phong.get(r)?.type === 'hcns', ...(hcnsPhong.get(r) || {}) }))
    const doanhThuPhongTp = dsPhongTp.reduce((a, r) => a + r.doanhThu, 0)
    const thuongDsPhong = dsPhongTp.length ? thuongDoanhSoPhong(doanhThuPhongTp) : 0
    const canhBao = []
    if (!luong) canhBao.push('Chưa đặt lương')
    if (!c) canhBao.push('Chưa khai công')
    else if (c.trang_thai !== 'da_xac_nhan') canhBao.push('Công chưa xác nhận')
    if (dvkNv.get(s.id)?.choDuyet) canhBao.push(dvkNv.get(s.id).choDuyet + ' dòng DVK chờ duyệt')
    if (kd && (dvkNv.get(s.id)?.dong || []).some(d => /^\[Ngoài app\]/.test(d.ten_dv || ''))) canhBao.push('Phòng KD đã tự tính thưởng doanh số — kiểm dòng DVK "Ngoài app" có trùng hợp đồng không')
    return {
      staff_id: s.id, ten: s.full_name, room_id: s.room_id, phong: p?.name || '', role: s.role,
      capBac: capNv?.ten || null, laTruongPhong, kpiApDung,
      luongCoBan: luong ? Number(luong.luong_co_ban) : null,
      toiThieu: kd ? kd.nguong : luong?.doanh_thu_toi_thieu === null || luong?.doanh_thu_toi_thieu === undefined ? null : Number(luong.doanh_thu_toi_thieu),
      luongBhxh: luong?.luong_bhxh === null || luong?.luong_bhxh === undefined ? null : Number(luong.luong_bhxh),
      thamGiaBhxh: !!luong?.tham_gia_bhxh,
      soNguoiPhuThuoc: Number(luong?.so_nguoi_phu_thuoc) || 0,
      khongTinhThue: luong?.khong_tinh_thue === true,
      nganHang: nhNv.has(s.id) ? { ten: nhNv.get(s.id).ngan_hang || '', stk: nhNv.get(s.id).so_tai_khoan || '', chu: nhNv.get(s.id).chu_tai_khoan || '' } : null,
      cong: c ? { di_lam: Number(c.ngay_di_lam), phep: Number(c.nghi_phep), khong_luong: Number(c.nghi_khong_luong), trang_thai: c.trang_thai } : null,
      soLanViPham, pctTacPhong: tacPhongNhanVien(soLanViPham),
      phuCap: Number(dcNv.get(s.id)?.phu_cap) || 0, dieuChinh: Number(dcNv.get(s.id)?.dieu_chinh) || 0, lyDoDieuChinh: dcNv.get(s.id)?.ly_do || '',
      // Hoàn 4% VAT (anh chốt 06/12/2026): tổng lấy từ chi_tiet; KHÔNG vào thu nhập / thuế, cộng thẳng vào thực lĩnh
      hoanVat: tongHoanVat(dongCuaBanGhi(dcNv.get(s.id))),
      // Ai nhập phụ cấp / điều chỉnh, lúc nào (anh hỏi 01/11/2026) — hiện dưới khoản trên Bảng lương
      nguoiNhapDieuChinh: dcNv.get(s.id)?.sua_boi ? ((staff || []).find(n => n.id === dcNv.get(s.id).sua_boi)?.full_name || 'người đã nghỉ') : '', lucNhapDieuChinh: dcNv.get(s.id)?.sua_luc || null,
      // Từng khoản (sql/47): bảng lương hiện TỔNG, rê chuột hiện từng dòng kèm người nhập (anh yêu cầu 02/11/2026)
      dongDieuChinh: dongCuaBanGhi(dcNv.get(s.id)).map(d => ({ ...d, tenNguoi: d.nguoi ? ((staff || []).find(n => n.id === d.nguoi)?.full_name || 'người đã nghỉ') : '' })),
      ngayCongChuan: chuanDung, ngayTinhLuong: ngayTinh,
      luongTheoCong: luong && ngayTinh !== null ? luongTheoCong(luong.luong_co_ban, ngayTinh, chuanDung) : null,
      pctViec, thuongViec, pctNo, thuongNo,
      doanhThu: kd ? kd.doanhSo : hc ? hc.thoiKy + hc.thoiDiem : dt.tong, soCtyDoanhThu: kd ? kd.hopDong.length : hc ? hc.soCtyThoiKy : dt.soCty, congTyDoanhThu: kd ? [] : hc ? hc.congTy : dt.congTy,
      // Phòng Kinh doanh: từng lần tiền về của hợp đồng (Báo giá → Theo dõi hợp đồng) + trạng thái báo cáo thưởng bên KD
      kinhDoanh: kd,
      // Phòng HCNS: tách thời kỳ / thời điểm để bảng lương, phiếu lương, Excel giải thích được thưởng
      hcns: hc ? { thoiKy: hc.thoiKy, thoiDiem: hc.thoiDiem, soDvThoiDiem: hc.soDvThoiDiem, hoSo: hc.hoSo, thieu: vuotHcns.thieu, vuot: vuotHcns.vuot } : null,
      thuongDoanhSo: thuongDs, thuongDvk,
      // Thưởng doanh số phòng 1% (trưởng phòng / kiêm nhiệm trưởng phòng) — 02/11/2026
      phongTp: dsPhongTp, doanhThuPhongTp, thuongDsPhong,
      hoaHongGt: hoaHong.get(s.id) || null, thuongHoaHong: hoaHong.get(s.id)?.hoaHong || 0,
      tongThuong: thuongViec + thuongNo + thuongDs + thuongDsPhong + thuongDvk + (hoaHong.get(s.id)?.hoaHong || 0),
      dvkDong: (dvkNv.get(s.id)?.dong || []).map(d => ({ ten: d.ten_dv, soTien: Number(d.so_tien), tyLe: Number(d.ty_le), thuong: Number(d.tien_thuong), ghiChu: d.ghi_chu || '', ngoaiApp: /^\[Ngoài app\]/.test(d.ten_dv || '') })),   // dòng HCNS Thời điểm cũng không có service_id
      khauTru: luong ? khauTru(luong.luong_bhxh, luong.tham_gia_bhxh) : khauTru(0, false),
      // Phần công ty đóng BHXH / BHYT / BHTN / KPCĐ — không trừ lương, để xuất tổng số tiền đóng (23/10/2026).
      congTyDong: luong ? congTyDong(luong.luong_bhxh, luong.tham_gia_bhxh) : congTyDong(0, false),
      canhBao,
    }
  })

  // KPI phòng = trung bình 3 tiêu chí: %-công việc, %-công nợ (như Báo cáo KPI) và %-TÁC PHONG = trung
  // bình % tác phong của mọi người trong phòng (mỗi người 100 − 20 × số lần vi phạm tự khai).
  const phongKpi = (rooms || []).filter(r => !laPhongNgoaiNghiepVu(r.type) && r.type !== 'remote').map(r => {
    const nguoi = dong.filter(x => x.room_id === r.id)
    const pctViec = viecPhong.get(r.id)?.staff_count ? viecPhong.get(r.id).avg_task_pct : null
    const pctNo = noPhong.get(r.id)?.staff_count ? noPhong.get(r.id).avg_debt_pct : null
    const pctTacPhong = nguoi.length ? Math.round(nguoi.reduce((a, x) => a + x.pctTacPhong, 0) / nguoi.length) : null
    const diem = diemKpiPhong(pctViec, pctNo, pctTacPhong)
    return { room_id: r.id, ten: r.name, pctViec, pctNo, pctTacPhong, soNguoi: nguoi.length, soLanViPham: nguoi.reduce((a, x) => a + x.soLanViPham, 0), diem, thuongMoiNguoi: thuongTheoKpi(diem) }
  }).filter(r => r.pctViec !== null || r.pctNo !== null)
  const kpiPhong = new Map(phongKpi.map(r => [r.room_id, r]))

  // Thưởng phòng (mỗi người nhận đủ mức) + phụ cấp + điều chỉnh → thu nhập → thuế TNCN → thực lĩnh.
  for (const x of dong) {
    x.diemKpiPhong = x.kpiApDung ? (kpiPhong.get(x.room_id)?.diem ?? null) : null
    x.thuongPhong = x.kpiApDung ? (kpiPhong.get(x.room_id)?.thuongMoiNguoi || 0) : 0
    x.tongThuong += x.thuongPhong
    tinhThuNhapThucLinh(x)
  }

  // Hoa hồng của người KHÔNG có dòng trong bảng lương (phòng remote, quản trị chưa đặt lương…) — không trả qua bảng
  // lương, không ghi sổ; liệt kê để kế toán xử lý tay thay vì mất lặng lẽ.
  const coDong = new Set(dong.map(x => x.staff_id))
  const hoaHongNgoai = [...hoaHong].filter(([id, h]) => !coDong.has(id) && h.hoaHong).map(([id, h]) => ({ staff_id: id, ten: (staff || []).find(s => s.id === id)?.full_name || 'Nhân viên đã nghỉ / phòng remote', soCty: h.soCty, tyLe: h.tyLe, hoaHong: h.hoaHong }))
  return { nam, thang, kyViec, kyNo, kyDoanhThu: kyDt, ngayCongChuan: chuan, dong, phong: phongKpi, hoaHongNgoai }
}

// Thu nhập → thuế TNCN → thực lĩnh của MỘT dòng (hàm thuần — bộ kiểm scripts/test-luong-dieu-chinh.mjs gọi thẳng).
// Hoàn 4% VAT (anh chốt 06/12/2026) KHÔNG nằm trong thu nhập (không chịu thuế, không tính BHXH) — chỉ cộng vào thực lĩnh;
// chi phí lương công ty cũng không gồm khoản này (thẻ "Hoàn 4% VAT" hiện riêng).
export function tinhThuNhapThucLinh(x) {
  x.thuNhap = (x.luongTheoCong || 0) + (x.tongThuong || 0) + (x.phuCap || 0) + (x.dieuChinh || 0)
  x.thueTncn = thueTncn({ thuNhap: x.thuNhap, thamGiaBhxh: x.thamGiaBhxh, soNguoiPhuThuoc: x.soNguoiPhuThuoc, bhxh: x.khauTru.bhxh, khongApDung: x.khongTinhThue })
  x.thucLinh = x.thuNhap - x.khauTru.tong - x.thueTncn.thue + (x.hoanVat || 0)
  x.chiPhiLuong = x.thuNhap + x.congTyDong.tong   // tổng công ty bỏ ra cho người này
  return x
}
