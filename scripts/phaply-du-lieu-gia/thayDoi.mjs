// Dữ liệu GIẢ cho bộ kiểm mẫu Word nhóm THAY ĐỔI ĐĂNG KÝ — (G = DU_LIEU_GIA đã có, h = người / hàm giả dùng chung) → { tên bộ: hồ sơ }
// td_* = thay đổi. Chỉ tiêu thay đổi = noi_dung_thay_doi (mã ở lib/phaply/nhom.js NOI_DUNG_THAY_DOI); giá trị mới ở thong_tin.
// Bộ "đủ" bật nhiều chỉ tiêu cùng lúc (mẫu dài nhất → bộ kiểm ngắt trang soi trường hợp xấu nhất); td_1tv_it chỉ đổi ngành.
// Mọi tên / số đều GIẢ (CCCD 0790…, MST 0399…).

// nhóm ô một người trong thong_tin: tien_ho_ten, tien_gioi_tinh ('nam'/'nu'), …, tien_dia_chi { so_nha, xa, tinh }
const ttNguoi = (t, p, them = {}) => ({
  [t + '_ho_ten']: p.ho_ten.toLocaleUpperCase('vi-VN'), [t + '_gioi_tinh']: p.gioi_tinh === 'Nữ' ? 'nu' : 'nam', [t + '_ngay_sinh']: p.ngay_sinh,
  [t + '_so_giay_to']: p.so_giay_to, [t + '_ngay_cap']: p.ngay_cap, [t + '_noi_cap']: p.noi_cap,
  [t + '_dia_chi']: { so_nha: p.thuong_tru.so_nha, xa: p.thuong_tru.xa, tinh: p.thuong_tru.tinh }, [t + '_dien_thoai']: p.dien_thoai, [t + '_email']: '', ...them,
})

export default (G, h) => {
  const { hcm, nguoi, BINH, CUONG, DUNG, EM } = h
  const GIAU = nguoi('Mai Văn Giàu', 'Nam', '14/02/1987', '079087000888', hcm('5 Đường Mẫu Số 7', 'Phường Gia Định'))
  const HANH = nguoi('Lý Thị Hạnh', 'Nữ', '06/06/1993', '079193000999', hcm('19 Đường Mẫu Số 9', 'Phường Tân Sơn Nhất'))
  const TS = { so_nha: '27 Đường Mẫu Số 11', xa: 'Phường Bình Thạnh', tinh: 'Thành phố Hồ Chí Minh' }
  const NG_THEM = [
    { ma: '4649', ten: 'Bán buôn đồ dùng khác cho gia đình', chi_tiet: 'Bán buôn mỹ phẩm', chinh: false },
    { ma: '8299', ten: 'Hoạt động dịch vụ hỗ trợ kinh doanh khác còn lại chưa được phân vào đâu', chi_tiet: 'Xuất nhập khẩu các mặt hàng công ty kinh doanh', chinh: true },
  ]
  const NG_BO = [{ ma: '7310', ten: 'Quảng cáo', chi_tiet: '', chinh: false }]
  const NG_SUA = [{ ma: '7020', ten: 'Hoạt động tư vấn quản lý', chi_tiet: 'Tư vấn quản lý doanh nghiệp (trừ tư vấn tài chính, kế toán, pháp luật)', chinh: false }]

  const chung = {
    kinh_gui: '', ten_moi: 'CÔNG TY TNHH MẪU THỬ ĐỔI TÊN', ten_moi_nn: 'MAU THU DOI TEN COMPANY LIMITED', ten_moi_viet_tat: '',
    tru_so_moi: TS, ts_dien_thoai: '0284444444', dc_thue_cung: true,
    ...ttNguoi('dm', HANH, { dm_chuc_danh: 'Giám đốc' }),
    thoi_diem_von: 'Kể từ ngày được cấp Giấy chứng nhận đăng ký doanh nghiệp', hinh_thuc_von: 'Góp thêm vốn bằng tiền Việt Nam đồng',
    nganh_them: NG_THEM, nganh_bo: NG_BO, nganh_sua: NG_SUA,
    cap_nhat: 'Cập nhật số định danh cá nhân của người đại diện theo pháp luật.\nCập nhật địa chỉ liên lạc của chủ sở hữu theo địa giới hành chính mới.',
    xac_nhan: true, ngay_gcn: '05/10/2026', cn_hinh_thuc: 'tiền mặt hoặc chuyển khoản',
  }
  const td = (goc, nd, tt) => ({ ...G[goc], thu_tuc: 'thay_doi', bien_the: 'thay_doi', noi_dung_thay_doi: nd, thong_tin: tt })

  const ra = {
    // 1TV: đổi tên + trụ sở + người đại diện + tăng vốn + ngành + chủ sở hữu (chủ sở hữu mới ký)
    td_1tv: td('1tv', ['ten', 'dia_chi', 'dai_dien', 'tang_von', 'nganh', 'chu_so_huu', 'cap_nhat'], {
      ...chung, von_moi: 3000000000,   // người ký: tự động (đổi chủ sở hữu → chủ sở hữu mới)
      ...ttNguoi('nb', GIAU), cn_von: 2000000000, cn_ty_le: '100%', cn_gia: 2000000000 }),
    // 1TV: chỉ bổ sung / bỏ ngành (bộ hồ sơ ngắn nhất)
    td_1tv_it: td('1tv', ['nganh'], { nganh_them: NG_THEM.slice(0, 1), nganh_bo: NG_BO, nganh_sua: NG_SUA }),
    // 2TV: thành viên mới do chuyển nhượng + đổi người đại diện (chủ tịch ký) + tăng vốn + chủ sở hữu hưởng lợi
    td_2tv: td('2tv', ['ten', 'dia_chi', 'dai_dien', 'tang_von', 'nganh', 'thanh_vien', 'cap_nhat'], {
      ...chung, doi_cshhl: true, tv_kieu: 'cn_moi', von_cu: 1000000000, von_moi: 1500000000,   // người ký: tự động (đổi người đại diện → Chủ tịch HĐTV BÌNH)
      ...ttNguoi('cn', CUONG), cn_von_truoc: 250000000, cn_ty_le_truoc: '25%',
      ...ttNguoi('nb', GIAU), cn_von: 250000000, cn_ty_le: '25%', cn_gia: 250000000 }),
    // 2TV: chuyển nhượng giữa thành viên hiện có (chỉ đổi tỷ lệ) — không quyết định
    td_2tv_noi_bo: td('2tv', ['thanh_vien'], {
      tv_kieu: 'cn_noi_bo', ...ttNguoi('cn', CUONG), cn_von_truoc: 250000000, cn_ty_le_truoc: '25%',
      ...ttNguoi('nb', BINH), cn_von: 100000000, cn_ty_le: '10%', cn_gia: 100000000, ngay_gcn: '05/10/2026' }),
    // CP: chuyển nhượng cổ phần cho người mới + đổi trụ sở + người đại diện + tăng vốn + ngành
    td_cp: td('cp', ['dia_chi', 'dai_dien', 'tang_von', 'nganh', 'thanh_vien'], {
      ...chung, tv_kieu: 'cn_moi', von_moi: 600000000, so_cp_moi: 60000,   // người ký: tự động (Chủ tịch HĐQT EM)
      ...ttNguoi('cn', EM), cn_von_truoc: 100000000, cn_cp_truoc: 10000, cn_ty_le_truoc: '25%',
      ...ttNguoi('nb', GIAU), cn_so_cp: 5000, cn_von: 50000000, cn_ty_le: '12,5%', cn_gia: 50000000 }),
    // thành viên / cổ đông là TỔ CHỨC (Mẫu 6 / 7 phần II) — chỉ đổi thành viên do chuyển nhượng giữa thành viên hiện có
    td_2tv_tc: td('2tv_tc', ['thanh_vien'], { tv_kieu: 'cn_noi_bo', ...ttNguoi('cn', BINH), ...ttNguoi('nb', CUONG), cn_von: 50000000, cn_ty_le: '5%', cn_gia: 50000000 }),
    td_cp_tc: td('cp_tc', ['thanh_vien'], { tv_kieu: 'cn_noi_bo', ...ttNguoi('cn', BINH), ...ttNguoi('nb', CUONG), cn_so_cp: 1000, cn_von: 10000000, cn_ty_le: '2,5%', cn_gia: 10000000 }),
  }

  // ─── MẪU 12 (trợ lý M, phòng pháp lý 15/12/2026 nhật ký "Thaydoi" mục 1–9) — mỗi nhánh mới của Mẫu 12 có một bộ soi tới ───
  const THUE_DC = { so_nha: '9 Đường Mẫu Số 15', xa: 'Phường Tân Định', tinh: 'Thành phố Hồ Chí Minh' }
  const nguoiThue = (t, p) => ({ [t + '_ho_ten']: p.ho_ten.toLocaleUpperCase('vi-VN'), [t + '_ngay_sinh']: p.ngay_sinh, [t + '_gioi_tinh']: p.gioi_tinh === 'Nữ' ? 'nu' : 'nam',
    [t + '_so_dinh_danh']: p.so_giay_to, [t + '_dien_thoai']: p.dien_thoai || '0909000333' })
  // 1TV chủ sở hữu là tổ chức: chỉ chỉ tiêu THÔNG BÁO (tên giấy "Thông báo…") — người đại diện theo ủy quyền, thuế (đủ 9 chỉ tiêu), CSHHL mục a)
  ra.td_m12_1tv_tb = td('1tv_tc', ['uq_csh', 'thue', 'cshhl'], {
    ...nguoiThue('thue_gd', HANH), ...nguoiThue('thue_kt', h.KE_TOAN), thue_dc: THUE_DC, thue_dc_dien_thoai: '0283333333', thue_dc_email: 'thue@mauthu.vn',
    thue_ngay_bd: '01/01/2027', thue_hach_toan: 'doc_lap', thue_bctc_hn: true, thue_nam_tc_tu: '01/01', thue_nam_tc_den: '31/12', thue_lao_dong: '12',
    thue_bot: 'khong', thue_pp_gtgt: 'khau_tru', cshhl_kieu: 'thay_doi' })
  // 1TV chỉ mục B + C (tên giấy đủ như mẫu trắng): CCCD, địa chỉ sau sáp nhập, bổ sung GĐ / KTT + địa chỉ nhận thông báo thuế ở mục B,
  // đổi ngành chính, hiệu đính (ngày để trống → chấm)
  ra.td_m12_1tv_bc = td('1tv', ['nganh_chinh', 'cap_nhat', 'hieu_dinh'], {
    b_cccd: 'Ông TRẦN VĂN AN — Người đại diện theo pháp luật, chủ sở hữu: Số định danh cá nhân 079085000111, ngày cấp 10/10/2025, nơi cấp Bộ Công an',
    b_dc_tru_so: { so_nha: '12 Đường Mẫu Số 1', xa: 'Phường Sài Gòn', tinh: 'Thành phố Hồ Chí Minh' },
    b_dc_nguoi: 'Ông TRẦN VĂN AN — Chủ sở hữu, người đại diện theo pháp luật: 12 Lê Lợi, Phường Sài Gòn, Thành phố Hồ Chí Minh, Việt Nam',
    ...nguoiThue('thue_gd', HANH), ...nguoiThue('thue_kt', h.KE_TOAN), thue_dc: THUE_DC, thue_dc_email: 'thue@mauthu.vn',
    nganh_chinh_moi: [{ ma: '7020', ten: 'Hoạt động tư vấn quản lý', chi_tiet: '', chinh: true }],
    cap_nhat: 'Cập nhật số điện thoại liên lạc của doanh nghiệp: 0281234567.',
    hd_sai: 'Tên người đại diện theo pháp luật: TRẦN VĂN ÂN', hd_dung: 'Tên người đại diện theo pháp luật: TRẦN VĂN AN' })
  // 2TV có thành viên là tổ chức: giảm vốn (ô vốn hiện khi giảm, "Hình thức giảm vốn" + câu cam kết) + người đại diện theo ủy quyền + CSHHL mục b)
  ra.td_m12_2tv_giam = td('2tv_tc', ['giam_von', 'uq_csh', 'cshhl'], {
    von_moi: 800000000, hinh_thuc_von: 'Hoàn trả một phần vốn góp cho thành viên', cshhl_kieu: 'bo_sung', xac_nhan: true })
  // CP: chỉ thông báo — cổ đông sáng lập + người quản lý doanh nghiệp (khối chủ sở hữu hưởng lợi mục a)
  ra.td_m12_cp_tb = td('cp', ['co_dong_sl', 'nguoi_quan_ly'], {})

  // ─── NGƯỜI KÝ + QUYẾT ĐỊNH + MẪU 13 / 15 (trợ lý K, phòng pháp lý 15/12/2026 nhật ký "Thaydoi" mục 10–14) ───
  // 1TV: chủ sở hữu mới là TỔ CHỨC do THỪA KẾ + đổi người đại diện → Mẫu 15 mục 2, không có phần ký chủ sở hữu cũ; giấy ủy quyền / giấy đề
  // nghị / Mẫu 13 do người đại diện theo pháp luật của tổ chức chủ sở hữu mới ký
  ra.td_1tv_csh_tc = td('1tv', ['chu_so_huu', 'dai_dien'], {
    ...ttNguoi('dm', HANH, { dm_chuc_danh: 'Giám đốc' }), csh_ly_do: 'thua_ke', nb_la_to_chuc: true,
    nb_tc_ten: 'Công ty TNHH Đầu tư Mẫu Thử Ba', nb_tc_ma_so: '0399000003', nb_tc_ngay_cap: '01/02/2021',
    nb_tc_noi_cap: 'Phòng Đăng ký kinh doanh Thành phố Hồ Chí Minh', nb_tc_dia_chi: TS, nb_tc_dien_thoai: '0286666666', nb_tc_mo_hinh: 'chu_tich',
    nb_tc_dai_dien: 'MAI VĂN GIÀU', ...ttNguoi('nbd', GIAU), nbd_la_dd: false, nbd_von: 2000000000,
    nbd_thoi_diem: 'Kể từ ngày được cấp Giấy chứng nhận đăng ký doanh nghiệp',
    // 17/12/2026: chủ sở hữu mới tổ chức có 2 người đại diện theo ủy quyền
    ...ttNguoi('nbd2', DUNG), nbd2_von: 1000000000, nbd2_thoi_diem: 'Kể từ ngày được cấp Giấy chứng nhận đăng ký doanh nghiệp' })
  // 1TV chủ sở hữu CŨ là tổ chức (người đại diện theo pháp luật của tổ chức ký Mẫu 15 phần chủ sở hữu cũ) → chủ sở hữu mới cá nhân
  ra.td_1tv_tc_doi_csh = td('1tv_tc', ['chu_so_huu'], { csh_ly_do: 'chuyen_nhuong', ...ttNguoi('nb', GIAU), cn_von: 2000000000, cn_gia: 2000000000 })
  // 2TV: Chủ tịch HĐTV (BÌNH) đồng thời là người đại diện bị thay → Chủ tịch MỚI (người đại diện mới HẠNH) ký; tiếp nhận thành viên mới do tăng vốn
  ra.td_2tv_tv_moi = { ...td('2tv', ['dai_dien', 'thanh_vien', 'tang_von'], {
    ...ttNguoi('dm', HANH, { dm_chuc_danh: 'Giám đốc' }), tv_kieu: 'tang_von', ...ttNguoi('nb', GIAU), von_moi: 1300000000,
    hinh_thuc_von: 'Tiếp nhận thành viên mới góp thêm vốn bằng tiền Việt Nam đồng' }),
    dai_dien: { ...BINH, chuc_danh: 'Giám đốc' }, giam_doc: { ...BINH, chuc_danh: 'Giám đốc' } }
  // CP: chỉ đổi người đại diện; Chủ tịch HĐQT (EM) kiêm người đại diện bị thay → Chủ tịch mới ký; sau thay đổi 3 người đại diện (Mẫu 13 ghi đủ)
  ra.td_cp_chi_dd = td('cp_nhieu_dd', ['dai_dien'], { ...ttNguoi('dm', HANH, { dm_chuc_danh: 'Chủ tịch Hội đồng quản trị' }) })
  // 17/12/2026: đổi người đại diện + BẦU LẠI Chủ tịch HĐQT là người thứ ba (DŨNG) → Chủ tịch mới ký giấy ủy quyền, giấy đề nghị, Mẫu 13
  ra.td_cp_ct_moi = td('cp_nhieu_dd', ['dai_dien'], { ...ttNguoi('dm', HANH, { dm_chuc_danh: 'Giám đốc' }), ct_moi_khac: true, ...ttNguoi('ctm', DUNG) })

  // ─── hộ kinh doanh ───
  const hkd =(nd, tt, them = {}) => ({ ...G.hkd, cty: { ...G.hkd.cty, ma_so: '0399000002' }, thu_tuc: 'thay_doi', bien_the: 'thay_doi_hkd', noi_dung_thay_doi: nd, thong_tin: tt, ...them })
  ra.td_hkd = hkd(['ten', 'dia_chi', 'tang_von', 'nganh', 'cap_nhat'], {
    co_quan_dk: 'Ủy ban nhân dân phường Bình Thạnh', ten_moi: 'HỘ KINH DOANH MẪU THỬ ĐỔI TÊN', tru_so_moi: TS, ts_dien_thoai: '0909000222',
    von_moi: 300000000, thoi_diem_von: '01/12/2026', hinh_thuc_von: 'Chủ hộ kinh doanh góp thêm vốn bằng tiền Việt Nam đồng',
    nganh_them: NG_THEM, nganh_bo: NG_BO, nganh_sua: NG_SUA, doi_thue: true,
    thue_chi_tieu: 'Chỉ tiêu 5.1: Địa chỉ nhận thông báo thuế', thue_cu: '15 Đường Mẫu Số 3, Phường Xuân Hòa', thue_moi: '27 Đường Mẫu Số 11, Phường Bình Thạnh',
    cap_nhat: 'Cập nhật địa chỉ thường trú của chủ hộ theo địa giới hành chính mới.', cap_doi: true })
  // đổi chủ hộ + thành viên hộ gia đình, không kê khai Mục C
  ra.td_hkd_chu_ho = hkd(['chu_so_huu', 'thanh_vien'], { chu_ho_do: 'uy_quyen', ...ttNguoi('ch', BINH), cap_doi: false }, { thanh_vien_ho: [{ ...h.AN, chuc_danh: '' }, DUNG] }) // chủ hộ mới BINH; chủ hộ cũ AN ở lại làm thành viên

  // ─── đơn vị phụ thuộc ───
  const dv = (goc, nd, tt) => ({ ...G[goc], thu_tuc: 'thay_doi', bien_the: 'thay_doi_dvpt', noi_dung_thay_doi: nd, thong_tin: tt })
  ra.td_cn_1tv = dv('cn_1tv', ['ten', 'dia_chi', 'nganh', 'dai_dien', 'cap_nhat'], {
    dv_ten: 'CHI NHÁNH CÔNG TY TNHH THƯƠNG MẠI DỊCH VỤ AN PHÁT - BÌNH THẠNH', dv_ma_so: '0319000001-001',
    ten_moi: 'CHI NHÁNH CÔNG TY TNHH THƯƠNG MẠI DỊCH VỤ AN PHÁT - GIA ĐỊNH', dia_chi_moi: TS, dv_dien_thoai: '0285555555',
    nganh_sau: [{ ...h.nganh[0], chinh: true }, h.nganh[1]], doi_thue: true,
    cap_nhat: 'Cập nhật địa chỉ trụ sở chính của doanh nghiệp tại Mục 4 trên Giấy chứng nhận đăng ký hoạt động chi nhánh.' })
  ra.td_ddkd_1tv = dv('ddkd_1tv', ['dia_chi'], {
    dv_ten: 'ĐỊA ĐIỂM KINH DOANH CÔNG TY TNHH THƯƠNG MẠI DỊCH VỤ AN PHÁT', dv_ma_so: '00002', dia_chi_moi: TS,
    doi_cn_chu_quan: true, cn_chu_quan: 'Chi nhánh Mẫu Thử A — 1 Đường Mẫu, Phường Bến Thành — 0319000001-001',
    cn_chu_quan_moi: 'Chi nhánh Mẫu Thử B — 2 Đường Mẫu, Phường Gia Định — 0319000001-002' })
  ra.td_vpdd_2tv = dv('vpdd_2tv', ['ten', 'nganh'], {
    dv_ten: 'VĂN PHÒNG ĐẠI DIỆN CÔNG TY TNHH CÔNG NGHỆ BÌNH MINH', dv_ma_so: '0319000001-003',
    ten_moi: 'VĂN PHÒNG ĐẠI DIỆN CÔNG TY TNHH CÔNG NGHỆ BÌNH MINH TẠI THÀNH PHỐ HỒ CHÍ MINH',
    noi_dung_hd: 'Liên lạc, nghiên cứu thị trường, xúc tiến thương mại cho công ty; không hoạt động kinh doanh.' })
  ra.td_cn_cp = dv('cn_cp', ['dia_chi', 'dai_dien'], {
    dv_ten: 'CHI NHÁNH CÔNG TY CỔ PHẦN THƯƠNG MẠI CỬU LONG - BÌNH THẠNH', dia_chi_moi: TS })
  return ra
}
