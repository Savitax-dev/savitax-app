// Phân hệ Pháp lý — mẫu Word nhóm THAY ĐỔI ĐĂNG KÝ (công ty · hộ kinh doanh · đơn vị phụ thuộc), bộ biểu mẫu phòng gửi 25/11/2026.
// Dữ liệu thuần, không import danhMuc / thongTin (hai file đó import file này). Gộp ở lib/phaply/word/mauThuTuc/index.js.
//
// XƯƠNG SỐNG = bảng "CÁC CHỈ TIÊU THAY ĐỔI VÀ THÀNH PHẦN HỒ SƠ" của phòng (5_THAY ĐỔI_…\THAY ĐỔI_CÔNG TY\): mỗi chỉ tiêu thay đổi
// kéo theo một nhóm giấy tờ; nhiều chỉ tiêu thì GỘP thành một bộ. Chỉ tiêu lấy từ danh sách chọn lúc tạo hồ sơ
// (legal_cases.noi_dung_thay_doi → cờ {td_ten} {td_dia_chi} {td_dai_dien} {td_tang_von} {td_giam_von} {td_thanh_vien}
// {td_chu_so_huu} {td_nganh} {td_cap_nhat} {td_khac} — lib/phaply/nhom.js NOI_DUNG_THAY_DOI); chỉ tiêu bảng phòng có mà danh sách
// chưa có (chủ sở hữu hưởng lợi, chi tiết "thành viên" theo cách thay đổi) khai thêm ô ở thongTin dưới đây.
//   Chỉ tiêu (bảng phòng)                    → thành phần hồ sơ
//   Tên · trụ sở · ngành · vốn               → Giấy ủy quyền + Mẫu 12 + Quyết định CSH/HĐTV/ĐHĐCĐ
//   Người đại diện theo pháp luật            → Giấy ủy quyền + Mẫu 13 + Quyết định
//   Chủ sở hữu (1TV)                         → Giấy ủy quyền + Mẫu 15 + Hợp đồng chuyển nhượng
//   Phần vốn góp / tỷ lệ (2TV, không đổi TV) → Giấy ủy quyền + Mẫu 12 + Mẫu 6 + Hợp đồng chuyển nhượng + Mẫu 10
//   Thành viên (2TV)                         → Giấy ủy quyền + Mẫu 12 + Mẫu 6 + Mẫu 10 (+ HĐ chuyển nhượng nếu do chuyển nhượng;
//                                              + Quyết định HĐTV nếu tiếp nhận thành viên mới do tăng vốn)
//   Chủ sở hữu hưởng lợi                     → Giấy ủy quyền + Mẫu 12 + Mẫu 10
// Thay đổi trụ sở làm đổi CƠ QUAN THUẾ quản lý còn có hồ sơ thuế cũ / mới (08-MST, 30-TT90, công văn…) — chưa có bộ thuế cho
// biến thể thay_doi (boHoSo.js) nên chưa soạn.
//
// Giá trị CŨ = dữ liệu doanh nghiệp đang có (ten_cty, trụ sở, von_dieu_le, dd_, csh_…); giá trị MỚI = ô thông tin thủ tục {tt_…}.
// Mẫu 6 / 7 / 10 in danh sách thành viên / cổ đông / người hưởng lợi ĐANG LƯU ở tab Người → nhân viên cập nhật danh sách SAU thay
// đổi trước khi xuất các tờ đó (lưu ý in ký nhắc). Chưa có kiểu ô "người" / "bảng" → người mới khai bằng nhóm ô chữ (dm_, nb_, cn_, ch_).

const NOI_CAP = 'Cục Cảnh sát Quản lý hành chính về trật tự xã hội'
const DN3 = ['1tv', '2tv', 'cp']
const GT = [['nam', 'Nam'], ['nu', 'Nữ']]

// nhóm ô một NGƯỜI (khai tay — chưa có kiểu ô chọn người trong danh bạ): thẻ {tt_<t>_ho_ten} …, danh xưng qua cờ {#tt_<t>_gioi_tinh_nam}
// khi: cờ td_… / ô co mà ô này phục vụ — giao diện CHƯA dùng (đề xuất: chỉ hiện ô khi chỉ tiêu được chọn)
const nguoiO = (t, ai, khi, them = []) => [
  { k: t + '_ho_ten', nhan: `${ai} — họ, chữ đệm và tên (CHỮ IN HOA)`, kieu: 'chu', khi },
  { k: t + '_gioi_tinh', nhan: `${ai} — giới tính`, kieu: 'chon', chon: GT, khi },
  { k: t + '_ngay_sinh', nhan: `${ai} — ngày sinh`, kieu: 'ngay', khi },
  { k: t + '_so_giay_to', nhan: `${ai} — số định danh cá nhân`, kieu: 'chu', khi },
  { k: t + '_ngay_cap', nhan: `${ai} — ngày cấp`, kieu: 'ngay', khi },
  { k: t + '_noi_cap', nhan: `${ai} — nơi cấp`, kieu: 'chu', md: NOI_CAP, khi },
  ...them,
  { k: t + '_dia_chi', nhan: `${ai} — địa chỉ thường trú / liên lạc`, kieu: 'dia_chi', khi },
  { k: t + '_dien_thoai', nhan: `${ai} — điện thoại (nếu có)`, kieu: 'chu', khi },
  { k: t + '_email', nhan: `${ai} — thư điện tử (nếu có)`, kieu: 'chu', khi },
]

const TEN_MOI = [
  { k: 'ten_moi', nhan: 'Tên mới (tiếng Việt, CHỮ IN HOA)', kieu: 'chu', khi: 'td_ten' },
  { k: 'ten_moi_nn', nhan: 'Tên mới bằng tiếng nước ngoài (nếu có)', kieu: 'chu', khi: 'td_ten' },
  { k: 'ten_moi_viet_tat', nhan: 'Tên viết tắt mới (nếu có)', kieu: 'chu', khi: 'td_ten' },
]
const NGANH = [
  { k: 'nganh_them', nhan: 'Ngành, nghề BỔ SUNG', kieu: 'nganh', khi: 'td_nganh' },
  { k: 'nganh_bo', nhan: 'Ngành, nghề BỎ khỏi danh sách đã đăng ký', kieu: 'nganh', khi: 'td_nganh' },
  { k: 'nganh_sua', nhan: 'Ngành, nghề SỬA ĐỔI chi tiết / chọn làm ngành chính', kieu: 'nganh', khi: 'td_nganh' },
]

const thongTin = {
  thay_doi: [
    // chỉ tiêu bảng phòng có mà NOI_DUNG_THAY_DOI chưa có
    { k: 'doi_cshhl', nhan: 'Thay đổi / kê khai bổ sung thông tin chủ sở hữu hưởng lợi (Mẫu 10)', kieu: 'co' },
    { k: 'hl_ql_dn', nhan: 'Mẫu 10: KHÔNG xác định được chủ sở hữu hưởng lợi gián tiếp (cá nhân đứng sau tổ chức góp từ 25%) → khai người quản lý doanh nghiệp', kieu: 'co' },
    { k: 'tv_kieu', nhan: 'Thay đổi thành viên / cổ đông do', kieu: 'chon', khi: 'td_thanh_vien', md: 'cn_moi',
      chon: [['cn_moi', 'Chuyển nhượng vốn / cổ phần cho người mới'], ['cn_noi_bo', 'Chuyển nhượng giữa các thành viên / cổ đông hiện có (chỉ đổi tỷ lệ vốn)'],
        ['tang_von', 'Tiếp nhận thành viên / cổ đông mới do tăng vốn'], ['khac', 'Khác (thừa kế, tặng cho, rút vốn…)']] },
    // ─── NGƯỜI KÝ (trợ lý K, phòng pháp lý 15/12/2026 nhật ký "Thaydoi" mục 10, 13, 14) — luật một chỗ ở duLieu.js hoSoThayDoi → thẻ {ky_gdn_*}
    // (Giấy ủy quyền + Giấy đề nghị), {ky_m13_*}, {ky_m15_*}, {ky_ds_*}. Ô này chỉ để GHI ĐÈ TAY; mặc định "tu_dong" = theo luật.
    { k: 'nguoi_ky', nhan: 'Người ký giấy ủy quyền / giấy đề nghị (để “Tự động” — app chọn theo quy định)', kieu: 'chon', md: 'tu_dong',
      chon: [['tu_dong', 'Tự động theo quy định: người đại diện theo pháp luật; đổi người đại diện → Chủ tịch (sau thay đổi); đổi chủ sở hữu → chủ sở hữu mới'],
        ['dd', 'Người đại diện theo pháp luật (hiện tại)'], ['ct', 'Chủ tịch công ty / Chủ tịch HĐTV / Chủ tịch HĐQT (hiện tại)'],
        ['dm', 'Người đại diện MỚI — được bầu làm Chủ tịch công ty / HĐTV / HĐQT mới (khai ở nhóm “Người đại diện mới”)'],
        ['ctm', 'Chủ tịch MỚI được bầu là người khác (khai ở nhóm “Chủ tịch mới”)'],
        ['nb', 'Chủ sở hữu MỚI (khai ở nhóm “Bên nhận chuyển nhượng / chủ sở hữu mới”)']] },
    // phòng chốt 17/12/2026: đổi người đại diện có thể BẦU LẠI Chủ tịch mới là người thứ ba (không phải người đại diện mới) → khai ở đây;
    // Chủ tịch mới ký giấy ủy quyền, giấy đề nghị, Mẫu 13
    { k: 'ct_moi_khac', nhan: 'Bầu Chủ tịch MỚI là người khác (không phải người đại diện mới)', kieu: 'co', khi: 'td_dai_dien' },
    ...nguoiO('ctm', 'Chủ tịch mới', 'ct_moi_khac'),
    // đổi chủ sở hữu 1TV (Mẫu 15): lý do (thừa kế → Mẫu 15 không có phần ký chủ sở hữu cũ) + chủ sở hữu mới là tổ chức (Mẫu 15 mục 2)
    { k: 'csh_ly_do', nhan: 'Thay đổi chủ sở hữu do', kieu: 'chon', khi: 'td_chu_so_huu', md: 'chuyen_nhuong',
      chon: [['chuyen_nhuong', 'Chuyển nhượng toàn bộ vốn điều lệ'], ['tang_cho', 'Tặng cho toàn bộ vốn điều lệ'], ['thua_ke', 'Thừa kế (Mẫu 15 không có phần ký chủ sở hữu cũ)'],
        ['khac', 'Khác (sáp nhập, chia, tách, …)']] },
    { k: 'nb_la_to_chuc', nhan: 'Chủ sở hữu MỚI là TỔ CHỨC (Mẫu 15 mục 2 — bỏ trống nhóm ô cá nhân “chủ sở hữu mới”)', kieu: 'co', khi: 'td_chu_so_huu' },
    { k: 'nb_tc_ten', nhan: 'Chủ sở hữu mới (tổ chức) — tên (CHỮ IN HOA)', kieu: 'chu', khi: 'nb_la_to_chuc' },
    { k: 'nb_tc_ma_so', nhan: 'Chủ sở hữu mới (tổ chức) — mã số doanh nghiệp / số quyết định thành lập', kieu: 'chu', khi: 'nb_la_to_chuc' },
    { k: 'nb_tc_ngay_cap', nhan: 'Chủ sở hữu mới (tổ chức) — ngày cấp', kieu: 'ngay', khi: 'nb_la_to_chuc' },
    { k: 'nb_tc_noi_cap', nhan: 'Chủ sở hữu mới (tổ chức) — nơi cấp', kieu: 'chu', khi: 'nb_la_to_chuc' },
    { k: 'nb_tc_dia_chi', nhan: 'Chủ sở hữu mới (tổ chức) — địa chỉ trụ sở chính', kieu: 'dia_chi', khi: 'nb_la_to_chuc' },
    { k: 'nb_tc_dien_thoai', nhan: 'Chủ sở hữu mới (tổ chức) — điện thoại', kieu: 'chu', khi: 'nb_la_to_chuc' },
    { k: 'nb_tc_email', nhan: 'Chủ sở hữu mới (tổ chức) — thư điện tử (nếu có)', kieu: 'chu', khi: 'nb_la_to_chuc' },
    { k: 'nb_tc_mo_hinh', nhan: 'Mô hình tổ chức công ty sau thay đổi', kieu: 'chon', khi: 'nb_la_to_chuc', md: 'chu_tich',
      chon: [['chu_tich', 'Chủ tịch công ty, Giám đốc hoặc Tổng Giám đốc'], ['hdtv', 'Hội đồng thành viên, Giám đốc hoặc Tổng Giám đốc']] },
    { k: 'nb_tc_dai_dien', nhan: 'Chủ sở hữu mới (tổ chức) — họ tên người đại diện theo pháp luật của tổ chức (người KÝ Mẫu 15, giấy ủy quyền, giấy đề nghị)', kieu: 'chu', khi: 'nb_la_to_chuc' },
    // bảng "Thông tin về người đại diện theo pháp luật / người đại diện theo ủy quyền của chủ sở hữu" (Mẫu 15 mục 2) — một người
    ...nguoiO('nbd', 'Người đại diện của chủ sở hữu mới (tổ chức)', 'nb_la_to_chuc'),
    { k: 'nbd_la_dd', nhan: 'Người này là người đại diện theo PHÁP LUẬT của tổ chức (không kê khai vốn được ủy quyền)', kieu: 'co', khi: 'nb_la_to_chuc' },
    { k: 'nbd_von', nhan: 'Người đại diện theo ủy quyền — tổng giá trị vốn được đại diện (đồng)', kieu: 'so', khi: 'nb_la_to_chuc' },
    { k: 'nbd_thoi_diem', nhan: 'Người đại diện theo ủy quyền — thời điểm đại diện phần vốn', kieu: 'chu', khi: 'nb_la_to_chuc' },
    // phòng chốt 17/12/2026: chủ sở hữu mới (tổ chức) có NHIỀU người đại diện theo ủy quyền phần vốn góp → kê đủ (tối đa 3 người)
    ...nguoiO('nbd2', 'Người đại diện thứ 2 của chủ sở hữu mới', 'nbd_ho_ten'),
    { k: 'nbd2_von', nhan: 'Người đại diện thứ 2 — tổng giá trị vốn được đại diện (đồng)', kieu: 'so', khi: 'nbd_ho_ten' },
    { k: 'nbd2_thoi_diem', nhan: 'Người đại diện thứ 2 — thời điểm đại diện phần vốn', kieu: 'chu', khi: 'nbd_ho_ten' },
    ...nguoiO('nbd3', 'Người đại diện thứ 3 của chủ sở hữu mới', 'nbd2_ho_ten'),
    { k: 'nbd3_von', nhan: 'Người đại diện thứ 3 — tổng giá trị vốn được đại diện (đồng)', kieu: 'so', khi: 'nbd2_ho_ten' },
    { k: 'nbd3_thoi_diem', nhan: 'Người đại diện thứ 3 — thời điểm đại diện phần vốn', kieu: 'chu', khi: 'nbd2_ho_ten' },
    { k: 'kinh_gui', nhan: 'Kính gửi (để trống = Phòng ĐKKD của doanh nghiệp; đổi trụ sở khác tỉnh ghi Phòng ĐKKD nơi đặt trụ sở mới)', kieu: 'chu' },
    // tên
    ...TEN_MOI,
    // trụ sở
    { k: 'tru_so_moi', nhan: 'Địa chỉ trụ sở chính MỚI', kieu: 'dia_chi', khi: 'td_dia_chi' },
    // Mẫu 12 (phòng pháp lý 15/12/2026 mục 2): giữ nguyên số cũ thì để TRỐNG — mẫu in ô trống, không in số cũ
    { k: 'ts_dien_thoai', nhan: 'Điện thoại trụ sở mới (để trống = giữ nguyên, Mẫu 12 để trống)', kieu: 'chu', khi: 'td_dia_chi' },
    { k: 'ts_fax', nhan: 'Số fax trụ sở mới (để trống = giữ nguyên / không có)', kieu: 'chu', khi: 'td_dia_chi' },
    { k: 'ts_email', nhan: 'Thư điện tử (để trống = giữ nguyên, Mẫu 12 để trống)', kieu: 'chu', khi: 'td_dia_chi' },
    { k: 'ts_website', nhan: 'Website (để trống = giữ nguyên / không có)', kieu: 'chu', khi: 'td_dia_chi' },
    { k: 'dc_thue_cung', nhan: 'Đồng thời thay đổi địa chỉ nhận thông báo thuế theo trụ sở mới', kieu: 'co', md: true, khi: 'td_dia_chi' },
    // người đại diện theo pháp luật mới (Mẫu 13)
    ...nguoiO('dm', 'Người đại diện mới', 'td_dai_dien', [{ k: 'dm_chuc_danh', nhan: 'Người đại diện mới — chức danh', kieu: 'chu', md: 'Giám đốc', khi: 'td_dai_dien' }]),
    // vốn
    // (trợ lý M 15/12/2026: trước chỉ khi td_tang_von → giảm vốn không hiện ô) — Mẫu 12 in "Thời điểm thay đổi vốn" để chấm viết tay,
    // ô thoi_diem_von chỉ còn Quyết định dùng
    { k: 'von_cu', nhan: 'Vốn điều lệ đã đăng ký (để trống = vốn đang lưu ở hồ sơ doanh nghiệp)', kieu: 'so', khi: ['td_tang_von', 'td_giam_von'] },
    { k: 'von_moi', nhan: 'Vốn điều lệ SAU khi thay đổi (đồng)', kieu: 'so', khi: ['td_tang_von', 'td_giam_von'] },
    { k: 'so_cp_moi', nhan: 'Tổng số cổ phần sau khi thay đổi (chỉ công ty cổ phần)', kieu: 'so', khi: ['td_tang_von', 'td_giam_von'] },
    { k: 'thoi_diem_von', nhan: 'Thời điểm thay đổi vốn (Quyết định; Mẫu 12 để chấm viết tay)', kieu: 'chu', khi: ['td_tang_von', 'td_giam_von'], goiY: 'Kể từ ngày được cấp Giấy chứng nhận đăng ký doanh nghiệp' },
    { k: 'hinh_thuc_von', nhan: 'Hình thức tăng / giảm vốn (Mẫu 12 in “Hình thức tăng vốn” hoặc “Hình thức giảm vốn”)', kieu: 'chu', khi: ['td_tang_von', 'td_giam_von'], goiY: 'Chủ sở hữu góp thêm vốn bằng tiền Việt Nam đồng' },
    // ngành
    ...NGANH,
    // chuyển nhượng (Hợp đồng chuyển nhượng; 1TV: bên chuyển nhượng = chủ sở hữu hiện tại)
    ...nguoiO('cn', 'Bên chuyển nhượng (2TV / CP)', 'td_thanh_vien'),
    { k: 'cn_von_truoc', nhan: 'Phần vốn góp bên chuyển nhượng đang sở hữu (đồng; CP: giá trị cổ phần)', kieu: 'so', khi: 'td_thanh_vien' },
    { k: 'cn_cp_truoc', nhan: 'Số cổ phần bên chuyển nhượng đang sở hữu (CP)', kieu: 'so', khi: 'td_thanh_vien' },
    { k: 'cn_ty_le_truoc', nhan: 'Tỷ lệ vốn bên chuyển nhượng đang sở hữu (VD 90%)', kieu: 'chu', khi: 'td_thanh_vien' },
    // khi cả td_thanh_vien (trợ lý K 15/12/2026): bên nhận chuyển nhượng / thành viên mới của 2TV, CP cũng khai ở nhóm này (Quyết định
    // HĐTV điều "Thay đổi thành viên", Hợp đồng chuyển nhượng) — trước chỉ hiện khi đổi chủ sở hữu
    ...nguoiO('nb', 'Bên nhận chuyển nhượng / chủ sở hữu mới / thành viên mới', ['td_chu_so_huu', 'td_thanh_vien']),
    { k: 'cn_von', nhan: 'Phần vốn góp chuyển nhượng (đồng; CP: giá trị theo mệnh giá)', kieu: 'so', khi: 'td_thanh_vien' },
    { k: 'cn_so_cp', nhan: 'Số cổ phần chuyển nhượng (CP)', kieu: 'so', khi: 'td_thanh_vien' },
    { k: 'cn_ty_le', nhan: 'Tỷ lệ chuyển nhượng trên vốn điều lệ (VD 60%)', kieu: 'chu', khi: 'td_thanh_vien' },
    { k: 'cn_gia', nhan: 'Giá chuyển nhượng (đồng)', kieu: 'so', khi: 'td_thanh_vien' },
    { k: 'cn_hinh_thuc', nhan: 'Hình thức thanh toán', kieu: 'chu', md: 'tiền mặt hoặc chuyển khoản', khi: 'td_thanh_vien' },
    { k: 'ngay_gcn', nhan: 'Ngày cấp Giấy chứng nhận đăng ký doanh nghiệp (ghi trong hợp đồng)', kieu: 'chu', khi: 'td_thanh_vien' },
    // ─── MẪU 12 (trợ lý M, phòng pháp lý 15/12/2026 nhật ký "Thaydoi" mục 6–9) ───
    // mục 6 — thông tin đăng ký thuế (chỉ tiêu thue): đổi chỉ tiêu nào điền chỉ tiêu đó; để trống = mẫu để chấm, không tích.
    // Nhóm Giám đốc / Kế toán trưởng / địa chỉ nhận thông báo thuế DÙNG CHUNG với mục B (bổ sung GĐ, KTT; đổi địa chỉ nhận thông báo thuế):
    // có chỉ tiêu "Thông tin đăng ký thuế" → in ở khối thuế mục A, chỉ "Bổ sung, cập nhật" → in ở mục B.
    { k: 'thue_gd_ho_ten', nhan: 'Thuế — Giám đốc / Tổng giám đốc: họ, chữ đệm và tên (CHỮ IN HOA; để trống = không đổi / không bổ sung)', kieu: 'chu', khi: ['td_thue', 'td_cap_nhat'] },
    { k: 'thue_gd_ngay_sinh', nhan: 'Thuế — Giám đốc: ngày sinh', kieu: 'ngay', khi: ['td_thue', 'td_cap_nhat'] },
    { k: 'thue_gd_gioi_tinh', nhan: 'Thuế — Giám đốc: giới tính', kieu: 'chon', chon: [['', ''], ...GT], khi: ['td_thue', 'td_cap_nhat'] },
    { k: 'thue_gd_so_dinh_danh', nhan: 'Thuế — Giám đốc: số định danh cá nhân', kieu: 'chu', khi: ['td_thue', 'td_cap_nhat'] },
    { k: 'thue_gd_dien_thoai', nhan: 'Thuế — Giám đốc: điện thoại', kieu: 'chu', khi: ['td_thue', 'td_cap_nhat'] },
    { k: 'thue_kt_ho_ten', nhan: 'Thuế — Kế toán trưởng / phụ trách kế toán: họ, chữ đệm và tên (CHỮ IN HOA; để trống = không đổi / không bổ sung)', kieu: 'chu', khi: ['td_thue', 'td_cap_nhat'] },
    { k: 'thue_kt_ngay_sinh', nhan: 'Thuế — Kế toán trưởng: ngày sinh', kieu: 'ngay', khi: ['td_thue', 'td_cap_nhat'] },
    { k: 'thue_kt_gioi_tinh', nhan: 'Thuế — Kế toán trưởng: giới tính', kieu: 'chon', chon: [['', ''], ...GT], khi: ['td_thue', 'td_cap_nhat'] },
    { k: 'thue_kt_so_dinh_danh', nhan: 'Thuế — Kế toán trưởng: số định danh cá nhân', kieu: 'chu', khi: ['td_thue', 'td_cap_nhat'] },
    { k: 'thue_kt_dien_thoai', nhan: 'Thuế — Kế toán trưởng: điện thoại', kieu: 'chu', khi: ['td_thue', 'td_cap_nhat'] },
    { k: 'thue_dc', nhan: 'Thuế — địa chỉ nhận thông báo thuế MỚI (để trống = không đổi)', kieu: 'dia_chi', khi: ['td_thue', 'td_cap_nhat'] },
    { k: 'thue_dc_dien_thoai', nhan: 'Thuế — địa chỉ nhận thông báo thuế: điện thoại (nếu khách cung cấp)', kieu: 'chu', khi: ['td_thue', 'td_cap_nhat'] },
    { k: 'thue_dc_fax', nhan: 'Thuế — địa chỉ nhận thông báo thuế: số fax (nếu có)', kieu: 'chu', khi: ['td_thue', 'td_cap_nhat'] },
    { k: 'thue_dc_email', nhan: 'Thuế — địa chỉ nhận thông báo thuế: thư điện tử (nếu khách cung cấp)', kieu: 'chu', khi: ['td_thue', 'td_cap_nhat'] },
    { k: 'thue_ngay_bd', nhan: 'Thuế — ngày bắt đầu hoạt động (để trống = không đổi)', kieu: 'ngay', khi: 'td_thue' },
    { k: 'thue_hach_toan', nhan: 'Thuế — hình thức hạch toán', kieu: 'chon', khi: 'td_thue',
      chon: [['', '— không đổi —'], ['doc_lap', 'Hạch toán độc lập'], ['phu_thuoc', 'Hạch toán phụ thuộc']] },
    { k: 'thue_bctc_hn', nhan: 'Thuế — có báo cáo tài chính hợp nhất (chỉ khi hạch toán độc lập)', kieu: 'co', khi: 'td_thue' },
    { k: 'thue_nam_tc_tu', nhan: 'Thuế — năm tài chính áp dụng từ ngày (dd/mm; để trống = không đổi)', kieu: 'chu', khi: 'td_thue', goiY: '01/01' },
    { k: 'thue_nam_tc_den', nhan: 'Thuế — năm tài chính đến ngày (dd/mm)', kieu: 'chu', khi: 'td_thue', goiY: '31/12' },
    { k: 'thue_lao_dong', nhan: 'Thuế — tổng số lao động (để trống = không đổi)', kieu: 'chu', khi: 'td_thue' },
    { k: 'thue_bot', nhan: 'Thuế — có hoạt động theo dự án BOT/BTO/BT/BOO, BLT, BTL, O&M', kieu: 'chon', khi: 'td_thue',
      chon: [['', '— không đổi —'], ['co', 'Có'], ['khong', 'Không']] },
    { k: 'thue_pp_gtgt', nhan: 'Thuế — phương pháp tính thuế GTGT', kieu: 'chon', khi: 'td_thue',
      chon: [['', '— không đổi —'], ['khau_tru', 'Khấu trừ'], ['truc_tiep_gtgt', 'Trực tiếp trên GTGT'], ['truc_tiep_doanh_so', 'Trực tiếp trên doanh số'], ['khong_nop', 'Không phải nộp thuế GTGT']] },
    // mục 7 — chủ sở hữu hưởng lợi (chỉ tiêu cshhl / ô cũ doi_cshhl; khối cũng in khi đổi thành viên / cổ đông, người quản lý — kèm Mẫu 10)
    { k: 'cshhl_kieu', nhan: 'Chủ sở hữu hưởng lợi (Mẫu 12)', kieu: 'chon', md: 'thay_doi', khi: ['td_cshhl', 'doi_cshhl', 'td_thanh_vien', 'td_nguoi_quan_ly'],
      chon: [['thay_doi', 'Doanh nghiệp ĐÃ có chủ sở hữu hưởng lợi — thay đổi / cập nhật (“Thông báo thay đổi thông tin về chủ sở hữu hưởng lợi”, mục a)'],
        ['bo_sung', 'Doanh nghiệp CHƯA có — bổ sung danh sách (“Thông báo thay đổi thông tin để xác định chủ sở hữu hưởng lợi”, mục b)']] },
    // mục 8 — MỤC B (chỉ tiêu cap_nhat; đổi ngành chính: chỉ tiêu nganh_chinh). Ô nào để trống thì không in trường hợp đó.
    { k: 'b_cccd', nhan: 'Mục B — cập nhật căn cước / số định danh cá nhân (mỗi dòng một người: họ tên — vai trò — số định danh, ngày cấp, nơi cấp)', kieu: 'dai', khi: 'td_cap_nhat',
      goiY: 'Ông NGUYỄN VĂN A — Người đại diện theo pháp luật: Số định danh cá nhân 0790…, ngày cấp …, nơi cấp …' },
    { k: 'b_dc_tru_so', nhan: 'Mục B — địa chỉ trụ sở chính theo địa giới hành chính mới (sau sáp nhập; cùng địa điểm)', kieu: 'dia_chi', khi: 'td_cap_nhat' },
    { k: 'b_dc_nguoi', nhan: 'Mục B — địa chỉ của chủ sở hữu / người đại diện / thành viên theo địa giới hành chính mới (mỗi dòng một người: họ tên — vai trò — địa chỉ sau cập nhật)', kieu: 'dai', khi: 'td_cap_nhat' },
    { k: 'nganh_chinh_moi', nhan: 'Mục B — ngành, nghề kinh doanh chính MỚI (một ngành, có trong danh sách đã đăng ký)', kieu: 'nganh', khi: 'td_nganh_chinh' },
    { k: 'cap_nhat', nhan: 'Mục B — nội dung bổ sung, cập nhật KHÁC (ngoài các ô trên; mỗi dòng một nội dung)', kieu: 'dai', khi: 'td_cap_nhat' },
    // mục 9 — MỤC C hiệu đính: gạch 1 = thông tin ĐANG SAI (trên giấy chứng nhận / giấy xác nhận / trang ĐKKD), gạch 2 = thông tin ĐÚNG
    { k: 'hd_ngay_cap', nhan: 'Mục C — ngày cấp Giấy chứng nhận / Giấy xác nhận đang ghi sai (để trống = chấm viết tay)', kieu: 'ngay', khi: 'td_hieu_dinh' },
    { k: 'hd_sai', nhan: 'Mục C — thông tin ĐANG SAI (như trên giấy chứng nhận / giấy xác nhận / trang ĐKKD)', kieu: 'dai', khi: 'td_hieu_dinh' },
    { k: 'hd_ngay_nop', nhan: 'Mục C — ngày nộp hồ sơ đã đăng ký thông tin đúng (để trống = chấm viết tay)', kieu: 'ngay', khi: 'td_hieu_dinh' },
    { k: 'hd_dung', nhan: 'Mục C — thông tin ĐÚNG đã đăng ký trong hồ sơ (cần hiệu đính thành)', kieu: 'dai', khi: 'td_hieu_dinh' },
    // ô cuối Mẫu 12
    { k: 'xac_nhan', nhan: 'Đề nghị cấp Giấy xác nhận thay đổi nội dung đăng ký doanh nghiệp', kieu: 'co' },
    // ─── THEO DÕI (phòng pháp lý 15/12/2026, nhật ký "Thaydoi" mục 9, 15, 16) — chỉ để theo dõi, không mẫu Word nào in ───
    // chuyển nhượng vốn / cổ phần / đổi chủ sở hữu (mục 15)
    { k: 'cn_ngay_ky_hd', nhan: 'Theo dõi chuyển nhượng — ngày ký hợp đồng chuyển nhượng', kieu: 'ngay', khi: ['td_thanh_vien', 'td_chu_so_huu'] },
    { k: 'cn_ngay_bg_kt', nhan: 'Theo dõi chuyển nhượng — ngày bàn giao kế toán làm tờ khai thuế chuyển nhượng', kieu: 'ngay', khi: ['td_thanh_vien', 'td_chu_so_huu'] },
    { k: 'cn_ke_toan', nhan: 'Theo dõi chuyển nhượng — kế toán thực hiện tờ khai', kieu: 'chu', khi: ['td_thanh_vien', 'td_chu_so_huu'] },
    { k: 'cn_da_luu', nhan: 'Đã lưu đủ hồ sơ chuyển nhượng vốn của kế toán (hồ sơ nộp + kết quả)', kieu: 'co', khi: ['td_thanh_vien', 'td_chu_so_huu'] },
    // hiệu đính (mục 9.3)
    { k: 'hd_chup_dkkd', nhan: 'Hiệu đính — đã chụp màn hình thông tin trên trang ĐKKD (không có trên GPKD / giấy xác nhận), lưu thư mục số 7 + gửi khách', kieu: 'co', khi: 'td_hieu_dinh' },
    // đổi trụ sở khác cơ quan thuế (mục 16)
    { k: 'dc_khac_cqt', nhan: 'Trụ sở mới thuộc cơ quan thuế KHÁC', kieu: 'co', khi: 'td_dia_chi' },
    { k: 'dc_ngay_mau09', nhan: 'Ngày có kết quả Mẫu 09 (cơ quan thuế)', kieu: 'ngay', khi: 'dc_khac_cqt' },
    { k: 'dc_da_bao_mst02', nhan: 'Đã báo khách kết quả + lưu ý khoảng thời gian MST trạng thái 02 (không nộp được báo cáo thuế, không xuất được hóa đơn, thủ tục thuế / hải quan)', kieu: 'co', khi: 'dc_khac_cqt' },
  ],
  thay_doi_hkd: [
    { k: 'co_quan_dk', nhan: 'Kính gửi — cơ quan đăng ký kinh doanh cấp xã (đổi trụ sở: nơi đặt trụ sở MỚI)', kieu: 'chu', goiY: 'Ủy ban nhân dân Phường …' },
    ...TEN_MOI,
    { k: 'tru_so_moi', nhan: 'Trụ sở hộ kinh doanh MỚI', kieu: 'dia_chi', khi: 'td_dia_chi' },
    { k: 'ts_dien_thoai', nhan: 'Điện thoại trụ sở mới (để trống = giữ số cũ)', kieu: 'chu', khi: 'td_dia_chi' },
    { k: 'ts_email', nhan: 'Thư điện tử (để trống = giữ như cũ)', kieu: 'chu', khi: 'td_dia_chi' },
    { k: 'khong_tai_tru_so', nhan: 'Không kinh doanh tại trụ sở (không có địa điểm kinh doanh cố định)', kieu: 'co', khi: 'td_dia_chi' },
    { k: 'chu_ho_do', nhan: 'Thay đổi chủ hộ do', kieu: 'chon', khi: 'td_chu_so_huu', md: 'uy_quyen',
      chon: [['uy_quyen', 'Thành viên hộ gia đình ủy quyền cho thành viên khác làm chủ hộ'], ['chet', 'Chủ hộ chết / mất tích / mất năng lực hành vi dân sự…']] },
    ...nguoiO('ch', 'Chủ hộ MỚI', 'td_chu_so_huu'),
    { k: 'von_moi', nhan: 'Vốn kinh doanh SAU khi thay đổi (đồng)', kieu: 'so', khi: 'td_tang_von' },
    { k: 'thoi_diem_von', nhan: 'Thời điểm thay đổi vốn', kieu: 'chu', khi: 'td_tang_von' },
    { k: 'hinh_thuc_von', nhan: 'Hình thức tăng, giảm vốn', kieu: 'chu', khi: 'td_tang_von', goiY: 'Chủ hộ kinh doanh góp thêm vốn bằng tiền Việt Nam đồng' },
    ...NGANH,
    { k: 'doi_thue', nhan: 'Thay đổi nội dung đăng ký thuế', kieu: 'co' },
    { k: 'thue_chi_tieu', nhan: 'Đăng ký thuế — chỉ tiêu thay đổi', kieu: 'chu', khi: 'doi_thue', goiY: 'Chỉ tiêu 5.1: Địa chỉ nhận thông báo thuế' },
    { k: 'thue_cu', nhan: 'Đăng ký thuế — thông tin cũ', kieu: 'chu', khi: 'doi_thue' },
    { k: 'thue_moi', nhan: 'Đăng ký thuế — thông tin mới', kieu: 'chu', khi: 'doi_thue' },
    { k: 'cap_nhat', nhan: 'Mục B — cập nhật, bổ sung, hiệu đính thông tin (mỗi dòng một nội dung)', kieu: 'dai', khi: 'td_cap_nhat' },
    // Mục C: hộ được cấp giấy chứng nhận TRƯỚC 01/07/2025 (NĐ 168/2025) — cả 2 bản phòng làm đều kê khai
    { k: 'cap_doi', nhan: 'Kê khai Mục C — cấp đổi sang Giấy chứng nhận đăng ký hộ kinh doanh (hộ đăng ký trước 01/07/2025)', kieu: 'co', md: true },
  ],
  thay_doi_dvpt: [
    { k: 'dv_ten', nhan: 'Tên đơn vị hiện tại (CHỮ IN HOA)', kieu: 'chu', bat_buoc: true },
    { k: 'dv_ma_so', nhan: 'Mã số đơn vị / mã số thuế của chi nhánh, VPĐD', kieu: 'chu' },
    { k: 'kinh_gui', nhan: 'Kính gửi (để trống = Phòng ĐKKD của doanh nghiệp; ghi Phòng ĐKKD nơi đặt đơn vị nếu khác tỉnh)', kieu: 'chu' },
    { k: 'cn_chu_quan', nhan: 'Chi nhánh chủ quản (chỉ địa điểm kinh doanh trực thuộc chi nhánh: tên — địa chỉ — mã số)', kieu: 'dai' },
    ...TEN_MOI,
    { k: 'dia_chi_moi', nhan: 'Địa chỉ đơn vị MỚI', kieu: 'dia_chi', khi: 'td_dia_chi' },
    { k: 'dv_dien_thoai', nhan: 'Điện thoại đơn vị (nếu có)', kieu: 'chu', khi: 'td_dia_chi' },
    { k: 'dv_email', nhan: 'Thư điện tử đơn vị (nếu có)', kieu: 'chu', khi: 'td_dia_chi' },
    { k: 'nganh_sau', nhan: 'Ngành, nghề kinh doanh của đơn vị SAU khi thay đổi (chi nhánh, địa điểm kinh doanh)', kieu: 'nganh', khi: 'td_nganh' },
    { k: 'noi_dung_hd', nhan: 'Nội dung hoạt động sau khi thay đổi (chỉ văn phòng đại diện)', kieu: 'dai', khi: 'td_nganh' },
    { k: 'doi_cn_chu_quan', nhan: 'Thay đổi chi nhánh chủ quản (địa điểm kinh doanh trực thuộc chi nhánh)', kieu: 'co' },
    { k: 'cn_chu_quan_moi', nhan: 'Chi nhánh chủ quản MỚI (tên — địa chỉ — mã số)', kieu: 'dai', khi: 'doi_cn_chu_quan' },
    { k: 'doi_thue', nhan: 'Thay đổi thông tin đăng ký thuế của đơn vị (in mục để điền tay)', kieu: 'co' },
    { k: 'cap_nhat', nhan: 'Mục B — bổ sung, cập nhật thông tin (mỗi dòng một nội dung)', kieu: 'dai', khi: 'td_cap_nhat' },
  ],
}

// ─── điều kiện từng tờ (d = chuanBiDuLieu: cờ td_…, thẻ tt_…) ───
const coVon = d => d.td_tang_von || d.td_giam_von
const tvCn = d => d.td_thanh_vien && (d.tt_tv_kieu_cn_moi || d.tt_tv_kieu_cn_noi_bo)
// Mẫu 12 (trợ lý M 15/12/2026): mọi chỉ tiêu kê khai trên Mẫu 12 — mục A đăng ký (tên, trụ sở, thành viên, vốn) + thông báo (ngành,
// người đại diện theo ủy quyền, cổ đông sáng lập, người quản lý, thuế, chủ sở hữu hưởng lợi) + mục B (cập nhật, đổi ngành chính) + mục C
// (hiệu đính). KHÔNG gồm chỉ đổi người đại diện (Mẫu 13) / chỉ đổi chủ sở hữu 1TV (Mẫu 15) / chuyển đổi loại hình.
const canMau12 = d => d.td_ten || d.td_dia_chi || coVon(d) || d.td_nganh || d.td_thanh_vien || d.td_uq_csh || d.td_co_dong_sl || d.td_nguoi_quan_ly
  || d.td_thue || d.td_cshhl || d.tt_doi_cshhl || d.td_nganh_chinh || d.td_cap_nhat || d.td_hieu_dinh || d.td_khac
// Quyết định CSH / HĐTV / ĐHĐCĐ (phòng pháp lý 15/12/2026 mục 11 — trợ lý K): CHỈ đổi trụ sở, ngành mục A (td_nganh; đổi ngành chính ở mục B
// td_nganh_chinh KHÔNG cần), tên, người đại diện, vốn (tăng / giảm), thay đổi thành viên (2TV); mỗi chỉ tiêu một Điều (duLieu.js qd_dieu_*)
// phòng chốt 17/12/2026: thay đổi thành viên 2TV do CHUYỂN NHƯỢNG vốn không cần quyết định; chỉ ghi vào quyết định khi do TĂNG VỐN
const canQd = d => d.td_ten || d.td_dia_chi || d.td_nganh || d.td_dai_dien || coVon(d) || (d.la_2tv && d.td_thanh_vien && d.tt_tv_kieu_tang_von)

const ky = s => Object.fromEntries(DN3.map(l => [l, s]))
const thu = { '1tv': 'td_1tv', '2tv': ['td_2tv', 'td_2tv_noi_bo'], cp: 'td_cp' }
// bộ dữ liệu người ký (trợ lý K 15/12/2026): chủ sở hữu mới là tổ chức / chủ sở hữu cũ là tổ chức / Chủ tịch kiêm người đại diện bị thay
const thuKy = { '1tv': ['td_1tv', 'td_1tv_csh_tc', 'td_1tv_tc_doi_csh'], '2tv': ['td_2tv', 'td_2tv_noi_bo', 'td_2tv_tv_moi'], cp: ['td_cp', 'td_cp_chi_dd', 'td_cp_ct_moi'] }
// người ký Giấy ủy quyền + Giấy đề nghị (Mẫu 12, 13) — thẻ {ky_gdn_*} (duLieu.js hoSoThayDoi, phòng pháp lý 15/12/2026 mục 10, 14)
const kyGd = 'Người đại diện theo pháp luật ký; có đổi người đại diện → Chủ tịch công ty / Chủ tịch HĐTV / Chủ tịch HĐQT (sau thay đổi) ký; có đổi chủ sở hữu 1TV → chủ sở hữu MỚI ký (tổ chức: người đại diện theo pháp luật của tổ chức). Ô “Người ký” ghi đè tay'
const dvThu = { '1tv': ['td_cn_1tv', 'td_ddkd_1tv'], '2tv': 'td_vpdd_2tv', cp: 'td_cn_cp' }

const mau = [
  // ─── Thay đổi đăng ký DOANH NGHIỆP ───
  { ma: 'TD_UQ', thuTuc: ['thay_doi'], kyBoi: ['ky_gdn_ten'], ten: 'Giấy ủy quyền (nộp hồ sơ thay đổi tại Phòng ĐKKD)', dot: 'so', loaiHinh: DN3, thuTu: 1,
    nguoiKy: ky(kyGd), duLieuThu: thuKy },
  { ma: 'TD_MAU12', thuTuc: ['thay_doi'], kyBoi: ['dd'], ten: 'Mẫu số 12 — Giấy đề nghị đăng ký thay đổi / thông báo thay đổi nội dung đăng ký doanh nghiệp', dot: 'so', loaiHinh: DN3, thuTu: 2,
    nguoiKy: ky(kyGd + ' (trang cuối)'), dieuKien: canMau12,
    duLieuThu: { '1tv': ['td_1tv', 'td_1tv_it', 'td_m12_1tv_tb', 'td_m12_1tv_bc'], '2tv': ['td_2tv', 'td_2tv_noi_bo', 'td_m12_2tv_giam'], cp: ['td_cp', 'td_m12_cp_tb'] } },
  { ma: 'TD_MAU13', thuTuc: ['thay_doi'], kyBoi: ['ky_m13_ten'], ten: 'Mẫu số 13 — Giấy đề nghị đăng ký thay đổi người đại diện theo pháp luật', dot: 'so', loaiHinh: DN3, thuTu: 3,
    nguoiKy: ky('Chỉ đổi người đại diện → Chủ tịch công ty / Chủ tịch HĐTV / Chủ tịch HĐQT CŨ ký; Chủ tịch đồng thời là người đại diện bị thay → Chủ tịch MỚI được bầu ký; đổi cùng chủ sở hữu 1TV → chủ sở hữu mới ký'), dieuKien: d => d.td_dai_dien, duLieuThu: thuKy },
  { ma: 'TD_MAU15', thuTuc: ['thay_doi'], kyBoi: ['ky_m15_moi_ten', 'ky_m15_cu_ten'], ten: 'Mẫu số 15 — Giấy đề nghị đăng ký thay đổi chủ sở hữu công ty TNHH một thành viên', dot: 'so', loaiHinh: ['1tv'], thuTu: 3,
    nguoiKy: { '1tv': 'Chủ sở hữu MỚI + chủ sở hữu CŨ ký tên (trang cuối; tổ chức → người đại diện theo pháp luật của tổ chức ký); thừa kế → chỉ chủ sở hữu mới ký' }, dieuKien: d => d.td_chu_so_huu, duLieuThu: { '1tv': ['td_1tv', 'td_1tv_csh_tc', 'td_1tv_tc_doi_csh'] } },
  { ma: 'TD_QD_CSH', thuTuc: ['thay_doi'], kyBoi: ['kycsh'], ten: 'Quyết định của Chủ sở hữu về việc thay đổi nội dung đăng ký doanh nghiệp', dot: 'so', loaiHinh: ['1tv'], thuTu: 4,
    nguoiKy: { '1tv': 'Chủ sở hữu ký tên (chủ sở hữu là tổ chức: người đại diện theo pháp luật của tổ chức ký, đóng dấu)' }, dieuKien: canQd, duLieuThu: { '1tv': ['td_1tv', 'td_1tv_it', 'td_1tv_csh_tc'] } },
  { ma: 'TD_QD_HDTV', thuTuc: ['thay_doi'], kyBoi: ['ct'], ten: 'Quyết định của Hội đồng thành viên về việc thay đổi nội dung đăng ký doanh nghiệp', dot: 'so', loaiHinh: ['2tv'], thuTu: 4,
    nguoiKy: { '2tv': 'Chủ tịch Hội đồng thành viên ký tên' }, dieuKien: canQd, duLieuThu: { '2tv': ['td_2tv', 'td_2tv_tv_moi'] } },
  { ma: 'TD_QD_DHDCD', thuTuc: ['thay_doi'], kyBoi: ['ct'], ten: 'Quyết định của Đại hội đồng cổ đông về việc thay đổi nội dung đăng ký doanh nghiệp', dot: 'so', loaiHinh: ['cp'], thuTu: 4,
    nguoiKy: { cp: 'Chủ tịch Hội đồng quản trị ký tên (TM. Đại hội đồng cổ đông)' }, dieuKien: canQd, duLieuThu: { cp: ['td_cp', 'td_cp_chi_dd'] } },
  { ma: 'TD_MAU6', thuTuc: ['thay_doi'], kyBoi: ['tv', 'ky_ds_ten'], ten: 'Mẫu số 6 — Danh sách thành viên công ty TNHH hai thành viên trở lên (sau thay đổi)', dot: 'so', loaiHinh: ['2tv'], thuTu: 5,
    nguoiKy: { '2tv': 'Thành viên có phần vốn góp thay đổi ký ở cột 13 (thành viên có phần vốn góp không đổi không bắt buộc ký); người đại diện theo pháp luật (CŨ) ký cuối trang — chuyển đổi loại hình + đổi người đại diện: Chủ tịch HĐTV sau chuyển đổi ký' }, dieuKien: d => d.td_thanh_vien, duLieuThu: { '2tv': ['td_2tv', 'td_2tv_tc', 'td_2tv_tv_moi'] } },
  { ma: 'TD_MAU7', thuTuc: ['thay_doi'], kyBoi: ['cd', 'ky_ds_ten'], ten: 'Mẫu số 7 — Danh sách cổ đông sáng lập (sau thay đổi)', dot: 'so', loaiHinh: ['cp'], thuTu: 5,
    nguoiKy: { cp: 'Cổ đông sáng lập có cổ phần thay đổi ký ở cột 18; người đại diện theo pháp luật (CŨ) ký cuối trang — chuyển đổi loại hình + đổi người đại diện: Chủ tịch HĐQT sau chuyển đổi ký' }, dieuKien: d => d.td_thanh_vien, duLieuThu: { cp: ['td_cp', 'td_cp_tc'] } },
  { ma: 'TD_MAU10', thuTuc: ['thay_doi'], kyBoi: ['dd'], ten: 'Mẫu số 10 — Danh sách chủ sở hữu hưởng lợi của doanh nghiệp (sau thay đổi)', dot: 'so', loaiHinh: DN3, thuTu: 6,
    nguoiKy: ky('Người đại diện theo pháp luật (CŨ) ký tên (trang cuối)'), dieuKien: d => d.td_thanh_vien || d.tt_doi_cshhl || d.td_cshhl || d.td_nguoi_quan_ly, duLieuThu: thu },
  { ma: 'TD_HDCN_VON', thuTuc: ['thay_doi'], kyBoi: ['dd'], ten: 'Hợp đồng chuyển nhượng phần vốn góp', dot: 'so', loaiHinh: ['1tv', '2tv'], thuTu: 7,
    nguoiKy: { '1tv': 'Chủ sở hữu cũ (Bên A) + chủ sở hữu mới (Bên B) ký tên; người đại diện theo pháp luật ký xác nhận, đóng dấu', '2tv': 'Bên chuyển nhượng + bên nhận chuyển nhượng ký tên; người đại diện theo pháp luật ký xác nhận, đóng dấu' },
    // đổi chủ sở hữu do THỪA KẾ / TẶNG CHO / khác → không có hợp đồng chuyển nhượng (chỉ khi chuyển nhượng — tt_csh_ly_do, mặc định chuyển nhượng)
    dieuKien: d => (d.la_1tv && d.td_chu_so_huu && (!d.tt_csh_ly_do || d.tt_csh_ly_do_chuyen_nhuong)) || (d.la_2tv && tvCn(d)), duLieuThu: { '1tv': 'td_1tv', '2tv': ['td_2tv', 'td_2tv_noi_bo'] } },
  { ma: 'TD_HDCN_CP', thuTuc: ['thay_doi'], kyBoi: ['dd'], ten: 'Hợp đồng chuyển nhượng cổ phần', dot: 'so', loaiHinh: ['cp'], thuTu: 7,
    nguoiKy: { cp: 'Bên chuyển nhượng + bên nhận chuyển nhượng ký tên; người đại diện theo pháp luật ký xác nhận, đóng dấu' }, dieuKien: tvCn, duLieuThu: { cp: 'td_cp' } },

  // ─── Thay đổi đăng ký HỘ KINH DOANH ───
  { ma: 'TD_UQ_HKD', thuTuc: ['thay_doi_hkd'], kyBoi: ['csh'], ten: 'Giấy ủy quyền (nộp hồ sơ thay đổi hộ kinh doanh)', dot: 'so', loaiHinh: ['hkd'], thuTu: 1,
    nguoiKy: { hkd: 'Chủ hộ kinh doanh ký tên' }, duLieuThu: { hkd: 'td_hkd' } },
  { ma: 'TD_MAU2_HKD', thuTuc: ['thay_doi_hkd'], kyBoi: ['csh'], ten: 'Mẫu số 2 — Giấy đề nghị đăng ký thay đổi nội dung đăng ký hộ kinh doanh', dot: 'so', loaiHinh: ['hkd'], thuTu: 2,
    nguoiKy: { hkd: 'Chủ hộ kinh doanh ký tên (trang cuối); đổi chủ hộ thì chủ hộ MỚI ký' }, duLieuThu: { hkd: ['td_hkd', 'td_hkd_chu_ho'] } },

  // ─── Thay đổi ĐƠN VỊ PHỤ THUỘC (loại hình = loại hình công ty mẹ) ───
  { ma: 'TD_UQ_DVPT', thuTuc: ['thay_doi_dvpt'], kyBoi: ['dd'], ten: 'Giấy ủy quyền (nộp hồ sơ thay đổi đơn vị phụ thuộc)', dot: 'so', loaiHinh: DN3, thuTu: 1,
    nguoiKy: ky('Người đại diện theo pháp luật ký tên'), duLieuThu: dvThu },
  { ma: 'TD_MAU19', thuTuc: ['thay_doi_dvpt'], kyBoi: ['dd'], ten: 'Mẫu số 19 — Giấy đề nghị đăng ký thay đổi nội dung đăng ký hoạt động chi nhánh / văn phòng đại diện / địa điểm kinh doanh', dot: 'so', loaiHinh: DN3, thuTu: 2,
    nguoiKy: ky('Người đại diện theo pháp luật ký tên (trang cuối)'), duLieuThu: dvThu },
]

const IN = ['In trên 1 mặt giấy.', 'Mỗi file 2 bản.', 'Ký bằng bút mực xanh, không điền ngày tháng.']
const luuY = {
  'thay_doi|so': [...IN, 'Mẫu 6 / 7 / 10 in danh sách thành viên / cổ đông / chủ sở hữu hưởng lợi đang lưu ở tab Người — cập nhật danh sách SAU thay đổi trước khi xuất.',
    'Mẫu 12 — thay đổi người đại diện theo ủy quyền của chủ sở hữu / thành viên là tổ chức: bảng in danh sách người đại diện theo ủy quyền đang lưu ở tab Người — cập nhật SAU thay đổi trước khi xuất.',
    'Tăng vốn: kèm phiếu thu (góp tiền mặt) hoặc giấy báo có ngân hàng (chuyển khoản).',
    'Đổi tên / đổi địa chỉ hành chính (phường, tỉnh): nhắc khách khắc lại con dấu.',
    'Đổi trụ sở làm đổi cơ quan thuế quản lý: làm thêm hồ sơ thuế nơi cũ (trước) và nơi mới (sau khi có giấy phép).'],
  'thay_doi_hkd|so': [...IN, 'Kèm bản photo căn cước của chủ hộ (2 bản).'],
  'thay_doi_dvpt|so': [...IN],
}

export default { mau, thongTin, luuY }
