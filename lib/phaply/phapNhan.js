// Phân hệ Pháp lý — dữ liệu pháp nhân lưu trong DB (sql/57) → "hồ sơ đầu vào" của mẫu Word (lib/phaply/word/duLieu.js),
// và bước kiểm "Còn thiếu gì". Hàm THUẦN (không đọc DB) để kiểm offline: scripts/test-phaply-phap-nhan.mjs.
// Đổi cột sql/57 thì sửa ở đây; đổi trường mẫu Word thì sửa duLieu.js — hai file nói chuyện qua đúng khuôn đầu vào.

export { LOAI_HINH_TO_CHUC } from './loaiHinhToChuc.js'

export const VAI_TRO = {
  dai_dien: 'Người đại diện theo pháp luật', giam_doc: 'Giám đốc / Tổng giám đốc', chu_so_huu: 'Chủ sở hữu',
  thanh_vien: 'Thành viên góp vốn', co_dong: 'Cổ đông sáng lập', ke_toan: 'Kế toán trưởng / phụ trách kế toán',
  thu_ky: 'Thư ký cuộc họp',
  dai_dien_uy_quyen: 'Người đại diện theo ủy quyền (của tổ chức)',
  chu_so_huu_gian_tiep: 'Chủ sở hữu hưởng lợi gián tiếp (cá nhân sở hữu tổ chức góp vốn — Mẫu 10)',
  nguoi_dung_dau: 'Người đứng đầu đơn vị phụ thuộc', thanh_vien_ho: 'Thành viên hộ gia đình',
}
// Vai trò dùng được theo loại hình (giao diện chỉ hiện các vai trò này)
export const VAI_TRO_THEO_LOAI = {
  '1tv': ['dai_dien', 'giam_doc', 'chu_so_huu', 'dai_dien_uy_quyen', 'chu_so_huu_gian_tiep', 'ke_toan'],
  '2tv': ['dai_dien', 'giam_doc', 'thanh_vien', 'dai_dien_uy_quyen', 'chu_so_huu_gian_tiep', 'ke_toan', 'thu_ky'],
  cp: ['dai_dien', 'giam_doc', 'co_dong', 'dai_dien_uy_quyen', 'chu_so_huu_gian_tiep', 'ke_toan', 'thu_ky'],
  hkd: ['chu_so_huu', 'thanh_vien_ho'],   // chủ hộ = vai trò chu_so_huu
  chi_nhanh: ['nguoi_dung_dau'], vpdd: ['nguoi_dung_dau'], ddkd: ['nguoi_dung_dau'],
}
export const CHUC_DANH = ['Giám đốc', 'Tổng giám đốc', 'Chủ tịch công ty', 'Chủ tịch Hội đồng thành viên', 'Chủ tịch Hội đồng quản trị']
export const THOI_HAN_GOP = 'Trong thời hạn 90 ngày kể từ ngày được cấp Giấy chứng nhận đăng ký doanh nghiệp'

const coChu = v => v != null && String(v).trim() !== ''
const rongObj = o => !o || !Object.values(o).some(coChu)

// Địa chỉ lưu DB { so_nha, ma_xa, xa, ma_tinh, tinh, quoc_gia } → DiaChi của duLieu.js
export const diaChi = d => (rongObj(d) ? undefined : { so_nha: d.so_nha || '', xa: d.xa || '', tinh: d.tinh || '', quoc_gia: d.quoc_gia || '' })

// Một dòng legal_people (+ chức danh của vai trò) → Nguoi của duLieu.js
export function nguoiTuDb(p, them = {}) {
  if (!p) return undefined
  const tt = diaChi(p.thuong_tru)
  return {
    ho_ten: p.ho_ten || '', gioi_tinh: p.gioi_tinh || '', ngay_sinh: p.ngay_sinh || '', dan_toc: p.dan_toc || '',
    quoc_tich: p.quoc_tich || '', loai_giay_to: p.loai_giay_to || '', so_giay_to: p.so_giay_to || '',
    ngay_cap: p.ngay_cap || '', noi_cap: p.noi_cap || '',
    // liên lạc để trống = giống thường trú (duLieu.js tự lấy thường trú)
    thuong_tru: tt, lien_lac: diaChi(p.lien_lac),
    dien_thoai: p.dien_thoai || '', email: p.email || '',
    // người là TỔ CHỨC (sql/61): ho_ten = tên tổ chức, thuong_tru = trụ sở
    la_to_chuc: !!p.la_to_chuc, ma_so_dn: p.ma_so_dn || '', ngay_cap_dn: p.ngay_cap_dn || '', noi_cap_dn: p.noi_cap_dn || '',
    dai_dien_ten: p.dai_dien_ten || '', dai_dien_chuc_danh: p.dai_dien_chuc_danh || '', loai_hinh_tc: p.loai_hinh_tc || '', ...them,
  }
}

const theoThuTu = (a, b) => (a.thu_tu ?? 0) - (b.thu_tu ?? 0)

// entity: dòng legal_entities · vaiTro: [{ ...legal_entity_people, nguoi: legal_people }] · nganh: legal_entity_industries
// uyQuyen: legal_people của nhân viên pháp lý phụ trách · goiY: { phong_dkkd, co_quan_thue } suy từ địa chỉ trụ sở
export function hoSoDauVao({ entity: e = {}, vaiTro = [], nganh = [], uyQuyen = null, goiY = {} }) {
  const theoVai = k => vaiTro.filter(v => v.vai_tro === k && v.nguoi).sort(theoThuTu)
  const mot = k => { const v = theoVai(k)[0]; return v ? nguoiTuDb(v.nguoi, { chuc_danh: v.chuc_danh || '' }) : undefined }
  const daiDien = mot('dai_dien')
  // nhiều người đại diện theo pháp luật (Điều lệ bổ sung 25/11/2026): người 1 = daiDien; người 2+ có quyen_han riêng
  const dsDaiDien = theoVai('dai_dien').map(v => nguoiTuDb(v.nguoi, { chuc_danh: v.chuc_danh || '', quyen_han: v.quyen_han || '' }))
  const tenNguoi = new Map(vaiTro.filter(v => v.nguoi).map(v => [v.person_id, v.nguoi.ho_ten || '']))
  // thành viên / cổ đông kiêm đại diện, giám đốc thì mang theo chức danh đó (ô chức danh trong bảng danh sách)
  const chucDanhCua = new Map(vaiTro.filter(v => ['dai_dien', 'giam_doc'].includes(v.vai_tro) && v.chuc_danh).map(v => [v.person_id, v.chuc_danh]))
  const cd = v => v.chuc_danh || chucDanhCua.get(v.person_id) || ''
  return {
    loai_hinh: e.entity_type,
    cty: {
      ten: e.name || '', ten_nn: e.name_en || '', ten_viet_tat: e.name_short || '', ma_so: e.tax_code || '',
      tru_so: diaChi({ so_nha: e.tru_so_so_nha, xa: e.tru_so_xa, tinh: e.tru_so_tinh }),
      dien_thoai: e.phone || '', fax: e.fax || '', email: e.email || '', website: e.website || '',
      von_dieu_le: e.von_dieu_le == null ? null : Number(e.von_dieu_le),
      menh_gia: e.menh_gia == null ? null : Number(e.menh_gia),
      so_lao_dong: e.so_lao_dong ?? '', mo_hinh: e.mo_hinh || '', csh_la_to_chuc: !!e.csh_la_to_chuc,
      thoi_han_hoat_dong: e.thoi_han_hoat_dong || '', so_lan_hop_hdtv: e.so_lan_hop_hdtv || '', dia_chi_cn_vpdd: e.dia_chi_cn_vpdd || '',
      nganh: [...nganh].sort(theoThuTu).map(n => ({ ma: n.ma, ten: n.ten, chi_tiet: n.chi_tiet || '', chinh: !!n.chinh })),
    },
    phong_dkkd: e.phong_dkkd || goiY.phong_dkkd || '',
    co_quan_thue: e.co_quan_thue || goiY.co_quan_thue || '',
    dien_thue_san: !!e.dien_thue_san, co_ndt_nuoc_ngoai: !!e.co_ndt_nuoc_ngoai,
    dai_dien: daiDien, giam_doc: mot('giam_doc') || daiDien,
    chu_so_huu: theoVai('chu_so_huu')[0] ? { ...mot('chu_so_huu'), person_id: theoVai('chu_so_huu')[0].person_id } : undefined,
    ke_toan: mot('ke_toan'), thu_ky: mot('thu_ky'), ds_dai_dien: dsDaiDien,
    dai_dien_uy_quyen: theoVai('dai_dien_uy_quyen').map(v => ({ ...nguoiTuDb(v.nguoi), von_uy_quyen: Number(v.von_uy_quyen) || 0,
      thoi_diem_dai_dien: v.thoi_diem_dai_dien || '', cua_person_id: v.cua_person_id || null, cua_ten: tenNguoi.get(v.cua_person_id) || '' })),
    // chủ sở hữu hưởng lợi gián tiếp (sql/68): cá nhân sở hữu ty_le_tai_tc % TẠI tổ chức cua_person_id
    chu_so_huu_gian_tiep: theoVai('chu_so_huu_gian_tiep').map(v => ({ ...nguoiTuDb(v.nguoi), person_id: v.person_id, cua_person_id: v.cua_person_id || null,
      cua_ten: tenNguoi.get(v.cua_person_id) || '', ty_le_tai_tc: Number(v.ty_le_tai_tc) || 0 })),
    nguoi_dung_dau: mot('nguoi_dung_dau'), thanh_vien_ho: theoVai('thanh_vien_ho').map(v => nguoiTuDb(v.nguoi)),
    uy_quyen: nguoiTuDb(uyQuyen),
    thanh_vien: theoVai('thanh_vien').map(v => ({ ...nguoiTuDb(v.nguoi, { chuc_danh: cd(v) }), person_id: v.person_id, von_gop: Number(v.von_gop) || 0,
      loai_tai_san: v.loai_tai_san || '', thoi_han_gop: v.thoi_han_gop || '', chu_tich: !!v.chu_tich })),
    co_dong: theoVai('co_dong').map(v => ({ ...nguoiTuDb(v.nguoi, { chuc_danh: cd(v) }), person_id: v.person_id, so_co_phan: Number(v.so_co_phan) || 0,
      loai_co_phan: v.loai_co_phan || '', loai_tai_san: v.loai_tai_san || '', thoi_han_gop: v.thoi_han_gop || '', chu_tich: !!v.chu_tich })),
    thue: e.thue || {}, so_sach: e.so_sach || {}, khau_hao: e.khau_hao || '',
    quy_uoc_phieu: e.quy_uoc_phieu == null ? undefined : Number(e.quy_uoc_phieu),
  }
}

// ─── Còn thiếu gì ────────────────────────────────────────────────────────────────────────────────────────
// Trả [{ nhom, muc, chan }] — chan = true: thiếu thì mẫu in ra chỗ chấm ở chỗ quan trọng (vẫn xuất được, nhân viên tự
// quyết viết tay); false = nhắc nhẹ. dot: 'so' (nộp Phòng ĐKKD) | 'thue' (hồ sơ pháp lý ban đầu) | undefined = cả hai.
const TRUONG_NGUOI = [['ho_ten', 'họ tên'], ['gioi_tinh', 'giới tính'], ['ngay_sinh', 'ngày sinh'], ['so_giay_to', 'số giấy tờ'],
  ['ngay_cap', 'ngày cấp'], ['noi_cap', 'nơi cấp']]

function thieuNguoi(p, ten) {
  if (!p) return [`chưa có ${ten}`]
  if (p.la_to_chuc) {   // tổ chức: mã số doanh nghiệp / QĐ thành lập, ngày + nơi cấp, trụ sở, người đại diện của tổ chức
    const ra = [['ma_so_dn', 'mã số doanh nghiệp'], ['ngay_cap_dn', 'ngày cấp'], ['noi_cap_dn', 'nơi cấp'], ['dai_dien_ten', 'người đại diện của tổ chức']].filter(([k]) => !coChu(p[k])).map(([, n]) => n)
    const ts = p.thuong_tru || {}
    if (!coChu(ts.so_nha) || !coChu(ts.xa) || !coChu(ts.tinh)) ra.push('địa chỉ trụ sở')
    return ra.length ? [`${ten}${p.ho_ten ? ' (' + p.ho_ten + ')' : ''}: thiếu ${ra.join(', ')}`] : []
  }
  const ra = TRUONG_NGUOI.filter(([k]) => !coChu(p[k])).map(([, n]) => n)
  const tt = p.thuong_tru || {}
  if (!coChu(tt.so_nha) || !coChu(tt.xa) || !coChu(tt.tinh)) ra.push('địa chỉ thường trú')
  return ra.length ? [`${ten}${p.ho_ten ? ' (' + p.ho_ten + ')' : ''}: thiếu ${ra.join(', ')}`] : []
}

// bt = biến thể thủ tục (lib/phaply/boHoSo.js): hộ kinh doanh không có người đại diện theo pháp luật / kế toán trưởng (chủ hộ thay),
// đơn vị phụ thuộc cần người đứng đầu (dữ liệu công ty mẹ vẫn kiểm như thường)
// Thủ tục SAU thành lập (tạm ngừng, hoạt động lại, giải thể, thay đổi… của công ty / đơn vị phụ thuộc / hộ kinh doanh) — phòng pháp lý
// 06/12/2026: "Còn thiếu" và dấu (*) chỉ đòi ĐÚNG thông tin thủ tục cần: tên, mã số, trụ sở, người ký (đại diện / chủ sở hữu / chủ tịch)
// + ô riêng của thủ tục (lý do… — do thieuThongTin lo). KHÔNG đòi vốn, ngành nghề, điện thoại, số lao động, kế toán như thành lập mới.
export const laSauThanhLap = bt => String(bt || 'tlm').replace(/_(hkd|dvpt)$/, '') !== 'tlm'
// Ô BẮT BUỘC ở tab Doanh nghiệp (giao diện gắn dấu *) — cùng luật với conThieu
export function oBatBuoc(bt = 'tlm') {
  return new Set(laSauThanhLap(bt) ? ['name', 'tax_code', 'tru_so'] : ['name', 'tru_so', 'phone', 'von_dieu_le'])
}
function conThieuSauThanhLap(hs, { dot, bt }) {
  const ra = []
  const them = (nhom, muc, chan = true) => ra.push({ nhom, muc, chan })
  const c = hs.cty || {}, lh = hs.loai_hinh
  const hkd = bt.endsWith('_hkd'), dvpt = bt.endsWith('_dvpt')
  const giaiThe = bt.startsWith('giai_the')
  const DN = hkd ? 'Hộ kinh doanh' : 'Doanh nghiệp'
  if (!coChu(c.ten)) them(DN, hkd ? 'Tên hộ kinh doanh' : 'Tên công ty')
  if (!coChu(c.ma_so)) them(DN, hkd ? 'Mã số hộ kinh doanh / mã số thuế' : 'Mã số doanh nghiệp')
  const ts = c.tru_so || {}
  if (!coChu(ts.so_nha) || !coChu(ts.xa) || !coChu(ts.tinh)) them(DN, 'Địa chỉ trụ sở (số nhà + phường/xã + tỉnh)')
  // người ký: chỉ cần HỌ TÊN (chỗ khác thiếu thì mẫu in chấm)
  if (hkd) { if (!coChu(hs.chu_so_huu?.ho_ten)) them('Người', 'chưa có Chủ hộ kinh doanh') }
  else if (!coChu(hs.dai_dien?.ho_ten)) them('Người', 'chưa có Người đại diện theo pháp luật')
  if (dvpt && !coChu(hs.nguoi_dung_dau?.ho_ten)) them('Người', 'chưa có Người đứng đầu đơn vị phụ thuộc', false)
  if (!hkd && lh === '1tv' && !coChu(hs.chu_so_huu?.ho_ten)) them('Người', 'chưa có Chủ sở hữu (quyết định của chủ sở hữu)')
  if (!hkd && (lh === '2tv' || lh === 'cp')) {
    const ds = (lh === '2tv' ? hs.thanh_vien : hs.co_dong) || []
    const ten = lh === '2tv' ? 'Hội đồng thành viên' : 'Hội đồng quản trị'
    if (!ds.some(v => v.chu_tich) && !hs.chu_tich) them('Người', 'Chưa có Chủ tịch ' + ten + ' (người ký quyết định) — thêm ở tab Người, vai trò ' + (lh === '2tv' ? 'Thành viên góp vốn' : 'Cổ đông') + ', tick "Chủ tịch"')
    if (giaiThe && ds.length < (lh === '2tv' ? 2 : 3)) them('Người', 'Biên bản họp giải thể cần danh sách ' + (lh === '2tv' ? 'thành viên' : 'cổ đông') + ' (đang có ' + ds.length + ')', false)
    if (giaiThe && !hs.thu_ky) them('Người', 'Chưa có thư ký cuộc họp (biên bản họp để trống)', false)
  }
  // mọi thủ tục sau thành lập đều có giấy ủy quyền — có khi nằm ở bộ thuế (giải thể hộ kinh doanh, 07/12/2026) → kiểm ở MỌI bộ
  if (!hs.uy_quyen) them('Người', 'chưa có Người được ủy quyền: nhân viên phụ trách hồ sơ chưa nhập CCCD ở trang "Thông tin cá nhân" (thanh chuyển trang Pháp lý → Thông tin cá nhân) — người phụ trách tự nhập, hoặc đổi người phụ trách')
  else for (const m of thieuNguoi(hs.uy_quyen, 'Người được ủy quyền (nhân viên phụ trách — sửa ở trang "Thông tin cá nhân")')) them('Người', m)
  return ra
}

export function conThieu(hs, { dot, bt = 'tlm' } = {}) {
  if (laSauThanhLap(bt)) return conThieuSauThanhLap(hs, { dot, bt })
  const ra = []
  const them = (nhom, muc, chan = true) => ra.push({ nhom, muc, chan })
  const c = hs.cty || {}, lh = hs.loai_hinh
  const vdl = Number(c.von_dieu_le) || 0
  const so = !dot || dot === 'so', thue = !dot || dot === 'thue'
  const hkd = bt.endsWith('_hkd'), dvpt = bt.endsWith('_dvpt')

  // Doanh nghiệp
  const DN = hkd ? 'Hộ kinh doanh' : 'Doanh nghiệp'
  if (!coChu(c.ten)) them(DN, hkd ? 'Tên hộ kinh doanh' : 'Tên công ty')
  const ts = c.tru_so || {}
  if (!coChu(ts.so_nha) || !coChu(ts.xa) || !coChu(ts.tinh)) them(DN, 'Địa chỉ trụ sở (số nhà + phường/xã + tỉnh)')
  if (!coChu(c.dien_thoai)) them(DN, hkd ? 'Điện thoại' : 'Điện thoại công ty')
  if (!vdl) them(DN, hkd ? 'Vốn kinh doanh' : 'Vốn điều lệ')
  if (lh === 'cp' && !Number(c.menh_gia)) them('Doanh nghiệp', 'Mệnh giá cổ phần (thường 10.000 đ)', false)
  if (so && !coChu(c.so_lao_dong)) them('Doanh nghiệp', 'Số lao động dự kiến', false)
  if (so && !hkd && !coChu(hs.phong_dkkd)) them('Doanh nghiệp', 'Phòng Đăng ký kinh doanh (chọn tỉnh của trụ sở)')
  if (thue && !coChu(c.ma_so)) them('Doanh nghiệp', 'Mã số doanh nghiệp (có sau khi được cấp GCN ĐKDN)', !!hs.dien_thue_san)
  if (thue && hs.dien_thue_san && !coChu(hs.co_quan_thue)) them('Doanh nghiệp', 'Cơ quan thuế quản lý (chọn phường/xã của trụ sở)')

  // Ngành nghề
  const ng = c.nganh || []
  if (!ng.length) them('Ngành nghề', 'Chưa có ngành nghề nào')
  else {
    const chinh = ng.filter(n => n.chinh).length
    if (chinh !== 1) them('Ngành nghề', chinh ? `Đang đánh dấu ${chinh} ngành chính — chỉ được 1` : 'Chưa chọn ngành chính')
    const trung = ng.map(n => n.ma).filter((m, i, a) => a.indexOf(m) !== i)
    if (trung.length) them('Ngành nghề', 'Trùng mã ngành ' + [...new Set(trung)].join(', '), false)
  }

  // Người
  if (hkd) for (const m of thieuNguoi(hs.chu_so_huu, 'Chủ hộ kinh doanh')) them('Người', m)
  else for (const m of thieuNguoi(hs.dai_dien, 'Người đại diện theo pháp luật')) them('Người', m)
  if (dvpt) for (const m of thieuNguoi(hs.nguoi_dung_dau, 'Người đứng đầu đơn vị phụ thuộc')) them('Người', m)
  if (lh === '1tv') for (const m of thieuNguoi(hs.chu_so_huu, 'Chủ sở hữu')) them('Người', m)
  // Điều lệ bổ sung (25/11/2026): tổ chức làm chủ sở hữu / thành viên / cổ đông phải có người đại diện theo ủy quyền
  if (lh === '1tv' && c.csh_la_to_chuc && hs.chu_so_huu && !hs.chu_so_huu.la_to_chuc) them('Người', 'Đã chọn "chủ sở hữu là tổ chức" nhưng chủ sở hữu đang nhập là cá nhân — mở chủ sở hữu, tick "Đây là tổ chức"')
  const uq = hs.dai_dien_uy_quyen || []
  for (const tc of [...(lh === '1tv' && hs.chu_so_huu?.la_to_chuc ? [hs.chu_so_huu] : []), ...(hs.thanh_vien || []), ...(hs.co_dong || [])].filter(v => v?.la_to_chuc)) {
    if (!uq.some(u => !u.cua_person_id || u.cua_person_id === tc.person_id)) them('Người', `${tc.ho_ten || 'Tổ chức'} là tổ chức — chưa có người đại diện theo ủy quyền`)
    if (!tc.loai_hinh_tc) them('Người', `${tc.ho_ten || 'Tổ chức'} là tổ chức — chưa chọn loại hình (công ty cổ phần, TNHH…) — dùng để chọn mẫu văn bản cử người đại diện`, false)
  }
  uq.forEach((u, i) => thieuNguoi(u, `Người đại diện theo ủy quyền ${i + 1}`).forEach(m => them('Người', m)))
  // chủ sở hữu hưởng lợi gián tiếp (Mẫu 10, sql/68) — không chặn: thiếu thì Mẫu 10 để chấm / không tính được tỷ lệ
  const soToChuc = [...(lh === '1tv' && hs.chu_so_huu?.la_to_chuc ? [1] : []), ...(hs.thanh_vien || []), ...(hs.co_dong || [])].filter(v => v === 1 || v?.la_to_chuc).length
  ;(hs.chu_so_huu_gian_tiep || []).forEach((g, i) => {
    const ten = `Chủ sở hữu hưởng lợi gián tiếp ${g.ho_ten || i + 1}`
    if (!g.cua_person_id && soToChuc > 1) them('Người', `${ten}: chưa chọn sở hữu tổ chức nào`, false)
    if (!(Number(g.ty_le_tai_tc) > 0)) them('Người', `${ten}: chưa nhập tỷ lệ sở hữu tại tổ chức (Mẫu 10 không tính được tỷ lệ gián tiếp)`, false)
    thieuNguoi(g, ten).forEach(m => them('Người', m, false))
  })
  ;(hs.ds_dai_dien || []).slice(1).forEach((d, i) => {
    if (!/chủ tịch|giám đốc/i.test(d.chuc_danh || '') && !coChu(d.quyen_han)) them('Người', `Người đại diện thứ ${i + 2} (${d.ho_ten || ''}) chưa ghi quyền và nghĩa vụ — Điều lệ để chấm`, false)
  })
  if (so && !hkd && !dvpt && !hs.ke_toan) them('Người', 'Chưa có kế toán trưởng / phụ trách kế toán (Mẫu 2/3/4 để trống)', false)
  if (lh === '2tv') {
    const tv = hs.thanh_vien || []
    if (tv.length < 2) them('Người', `Công ty TNHH 2TV cần ít nhất 2 thành viên (đang có ${tv.length})`)
    tv.forEach((v, i) => thieuNguoi(v, `Thành viên ${i + 1}`).forEach(m => them('Người', m)))
    const tong = tv.reduce((s, v) => s + (Number(v.von_gop) || 0), 0)
    if (vdl && tong !== vdl) them('Vốn', `Tổng vốn góp ${tong.toLocaleString('de-DE')} ≠ vốn điều lệ ${vdl.toLocaleString('de-DE')}`)
    const ct = tv.filter(v => v.chu_tich).length
    if (ct !== 1) them('Người', ct ? `Đang có ${ct} Chủ tịch HĐTV — chỉ được 1` : 'Chưa chọn Chủ tịch Hội đồng thành viên')
    if (thue && !hs.thu_ky) them('Người', 'Chưa có thư ký cuộc họp (biên bản họp HĐTV để trống)', false)
  }
  if (lh === 'cp') {
    const cd = hs.co_dong || []
    if (cd.length < 3) them('Người', `Công ty cổ phần cần ít nhất 3 cổ đông sáng lập (đang có ${cd.length})`)
    cd.forEach((v, i) => thieuNguoi(v, `Cổ đông ${i + 1}`).forEach(m => them('Người', m)))
    const menh = Number(c.menh_gia) || 10000
    const tong = cd.reduce((s, v) => s + (Number(v.so_co_phan) || 0), 0) * menh
    if (vdl && tong !== vdl) them('Vốn', `Tổng giá trị cổ phần ${tong.toLocaleString('de-DE')} ≠ vốn điều lệ ${vdl.toLocaleString('de-DE')}`)
    const ct = cd.filter(v => v.chu_tich).length
    if (ct !== 1) them('Người', ct ? `Đang có ${ct} Chủ tịch HĐQT — chỉ được 1` : 'Chưa chọn Chủ tịch Hội đồng quản trị')
    if (thue && !hs.thu_ky) them('Người', 'Chưa có thư ký cuộc họp (biên bản họp HĐQT để trống)', false)
  }
  // Người được ủy quyền = nhân viên PHỤ TRÁCH hồ sơ, lấy từ trang "Thông tin cá nhân" (menu Pháp lý) của chính người đó
  if (so) {
    if (!hs.uy_quyen) them('Người', 'chưa có Người được ủy quyền: nhân viên phụ trách hồ sơ chưa nhập CCCD ở trang "Thông tin cá nhân" (thanh chuyển trang Pháp lý → Thông tin cá nhân) — người phụ trách tự nhập, hoặc đổi người phụ trách')
    else for (const m of thieuNguoi(hs.uy_quyen, 'Người được ủy quyền (nhân viên phụ trách — sửa ở trang "Thông tin cá nhân")')) them('Người', m)
  }

  // Hồ sơ pháp lý ban đầu
  if (thue) {
    const ss = hs.so_sach || {}
    if (!coChu(ss.phan_mem)) them('Sổ sách kế toán', 'Phần mềm kế toán', false)
    if (!coChu(ss.nien_do_dau_tu)) them('Sổ sách kế toán', 'Niên độ kế toán đầu tiên (từ ngày)', false)
  }
  return ra
}
