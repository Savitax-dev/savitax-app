# Phân hệ Tiền lương — cấu trúc mã theo 3 bước

Anh yêu cầu 18/10/2026: tách mã theo từng bước để dễ sửa, dễ phát triển. Mỗi bước có SQL, thư viện,
route API và giao diện riêng; bước sau chỉ ĐỌC kết quả của bước trước, không sửa ngược.

| Bước | Việc | SQL | Thư viện (`lib/luong/`) | API (`app/api/admin/luong/`) | Giao diện (`components/luong/`) |
|---|---|---|---|---|---|
| 1 | Cấp bậc, lương từng nhân viên, ngày lễ, chấm công, nhập file máy chấm công, file hồ sơ lương | `sql/31_tien_luong.sql`, `sql/38_…` | `ngayCong.js`, `mayChamCong.js`, `fileHoSoLuong.js` | `route.js` | `ChamCongCuaToi`, `ChamCongPhong`, `NhapChamCong`, `CapBacNgayLe`, `HoSoLuongExcel`, `OLuongNhanVien` (ô ở trang Quản lý nhân viên) |
| 2 | Thưởng KPI, thưởng doanh số, thưởng dịch vụ khác, bảng lương | `sql/32_luong_thuong_dvk.sql` | `thuong.js`, `bangLuong.js` | `thuong/route.js` | `ThuongDvk`, `BangLuong` |
| 3 | Khoản trừ, thuế TNCN, phụ cấp / điều chỉnh, chốt bảng lương, xuất Excel | `sql/33_luong_chot.sql`, `sql/34_…`, `sql/35_luong_thue_ngan_hang.sql` | `khauTru.js`, `thueTncn.js`, `chot.js`, `excel.js` | `chot/route.js` | `ThanhChotLuong` |
| 4 | Gửi phiếu lương, nhân viên xác nhận / báo sai | `sql/34_luong_tac_phong_phieu.sql` | — | `phieu/route.js` | `PhieuLuongCuaToi` |
| 5 | File chuyển khoản chi lương hàng loạt (mẫu ngân hàng) | `sql/36_luong_ma_ngan_hang.sql` | `fileChuyenKhoan.js` | (đọc `?viec=luong_nv`) | nút 🏦 ở `ThanhChotLuong` |

Dùng chung: `lib/luong/api.js` (quyền, đọc ngày lễ, kiểm tham số — chỉ máy chủ), `components/luong/chung.js`
(gọi API, màu, hộp thông báo — trình duyệt). Trang `app/luong/page.js` chỉ còn khung + thanh tab.

## Quy tắc đã chốt (đổi gì thì sửa đúng file của bước đó)
- **Phòng remote** (`rooms.type = 'remote'`: Danxia, Dakshin, CTV Savitax) KHÔNG tính lương trên app: không chấm công,
  không bảng lương, không KPI phòng (anh chốt 23/10/2026).
- **Quản trị (role `admin`) KHÔNG chấm công** (anh chốt 31/10/2026: Nguyễn Hồng Ân, Đinh Thị Huyền, Đặng Thị Huyền Trang) —
  không chấm máy, không tự khai, không hiện ở danh sách chấm công phòng / "không có trong file", TRỪ khi đã đặt lương trên
  app (cùng luật vào bảng lương). `boChamCongQuanTri` ở `api/admin/luong/route.js`. Phòng Pháp lý (NV06, NV10, NV11, NV42
  trong file máy) chưa có trên app — giai đoạn 2 mới thêm, nhập file sẽ báo "Không có trên app" là đúng.
- **Nhập file máy chấm công** (`mayChamCong.js`, sql/38). Từ T10/2026 (anh gửi 31/10) đọc sheet **"Bảng chấm công chi
  tiết_XuLy"** do HCNS xử lý (`mau = 'xuly'`, nhận ra nhờ cột "Tổng"): đi làm = **Tổng − Nghỉ phép** (Tổng = HC + Onl, đã gồm
  thứ Bảy VÀ ngày phép — T10: Tổng + không lương = 27 = công chuẩn, 35/36 người); phép = cột Nghỉ phép (ĐÃ gồm phép đột xuất
  BGĐ duyệt, không cộng lại); không lương = KL + thai sản; vi phạm = **Tổng vi phạm** (đi muộn, về sớm + không chấm công);
  KHÔNG cộng thứ Bảy. Tiền gây quỹ 20.000 đ/lần và sheet Phép KHÔNG đưa vào app (HCNS tự theo dõi / app chấm công lo).
  ⚠ File có sheet ẨN "_30.10" đứng đầu — trước 31/10 app lấy sheet đầu nên đọc nhầm; nay `docFileMayChamCong` ưu tiên sheet
  tên "XuLy"/"Xử lý", không bao giờ lấy sheet ẩn. File thô cũ (`mau = 'tho'`): đi làm = HC + công tác + số thứ Bảy làm việc
  (máy không chấm thứ Bảy online); phép = phép + đột xuất BGĐ duyệt; không lương = KL + thai sản; vi phạm tác phong = lần
  đi muộn + về sớm; nghỉ lễ bỏ qua. Ghép theo `staff.ma_nhan_vien`, chưa có mã thì theo họ tên (mã trên file SẼ ĐỔI — đừng tin mã cũ).
  Ghi vào bảng công ở trạng thái nháp, `nguon = may_cham_cong`: nhân viên KHÔNG sửa số, chỉ Xác nhận / Báo sai; TP sửa
  có lý do. Người `cham_cong_may = false` (online, ban giám đốc) tự khai như cũ, nhập file bỏ qua. Số máy có lẻ
  (15,38) — giữ nguyên tới 2 chữ số thập phân. File phải xuất SAU ngày cuối tháng (tiêu đề luôn ghi cả tháng).
- **Người khác sửa công → nhân viên xác nhận lại** (sql/48, anh yêu cầu 03/11/2026): `sua_cong` của TP / HCNS chấm công
  toàn công ty / quản trị đưa bảng công về `nhap` + ghi `luong_cham_cong.sua_cho_xac_nhan` {boi, ten, ly_do, luc, truoc}.
  "Chấm công của tôi" khoá ô như số máy, hiện ai sửa + trước/sau; nhân viên chỉ Xác nhận đúng (xoá cờ) hoặc Báo sai.
  Quản trị sửa công của chính mình thì khoá luôn như cũ. Chưa chạy sql/48 thì `sua_cong` giữ cách cũ (khoá luôn).
- **Thưởng DVK — dịch vụ HCNS Thời điểm** (`dvkHcns.js`, sql/48): ô chọn hồ sơ có thêm dịch vụ trong hồ sơ Thời điểm /
  Vãng lai có tiền KHÁCH TRẢ TRONG THÁNG của kỳ lương (theo paid_at, đủ hoặc một phần, không cần đã hoàn thành — anh chốt
  03/11/2026; khoản trả tháng trước đã chi kỳ trước). Tiền thu chung chia như trang công nợ HCNS (`lib/hcnsPhanBoThu.js`).
  Mã chọn `hcns:<id>`, lưu `luong_dvk_khai.hcns_case_service_id`. Phạm vi: người phụ trách hồ sơ hoặc người thuộc phòng
  HCNS; TP HCNS (`hcns_leader`) duyệt phòng mình (`phongDuyetDvk`). Kiểm: `node scripts/test-luong-dvk-hcns.mjs [--that]`.
- **File hồ sơ lương** (`fileHoSoLuong.js`): tải mẫu điền sẵn danh sách (trừ remote), nhận người theo EMAIL; ô lương
  trống mà có cấp bậc thì lấy lương theo cấp; ô ngày gõ thành ngày Excel đọc ra số sê-ri — máy chủ tự đổi.
- **Bảng cấp bậc** (`capBac.js`, 02/11/2026): nhân viên NB tự "+ Thêm cấp bậc" (nhóm Nhân viên / Trưởng phòng) — dòng
  mới không có mã, máy chủ sinh `CAP_<tên>` + thứ tự nối sau cấp cuối cùng nhóm. Tên KHÔNG được trùng (file hồ sơ lương
  nhận cấp theo tên). Chỉ xoá được cấp chưa từng gán trong `luong_nhan_vien` (FK `on delete set null` sẽ lặng lẽ xoá cấp
  khỏi lịch sử lương). Cấp nhân viên ghi mô tả "… dưới X tháng/năm" để báo cáo thâm niên xét lên cấp.
  Kiểm: `node scripts/test-luong-cap-bac.mjs`.
- **Ngày công chuẩn** = số ngày của tháng − chủ nhật − ngày lễ; thứ Bảy đủ công (`ngayCong.js`).
- **Bảng lương tháng N** lấy %-công việc **N**, %-công nợ **N−1** (đúng hàm Báo cáo KPI: `lib/kpiTongQuan.js`),
  doanh thu **N** = phí kế toán phải thu của công ty phụ trách chính, chia 1,08 (tách VAT), quý chia 3.
  (Anh đổi 19/10/2026; trước đó là việc N−1 / nợ N−2 / doanh thu N−1.)
- **Thưởng KPI** công việc / công nợ / phòng: dưới 80% → 0; 80–90% → 300.000; trên 90% → 500.000.
- **Thưởng vượt doanh số**: nhân viên (DT − tối thiểu theo cấp) × 20%; trưởng phòng 20% DT công ty tự làm.
- **Thưởng doanh số phòng** (anh chốt 02/11/2026, `thuongDoanhSoPhong`): trưởng phòng thêm **1% × tổng doanh thu kế toán
  của phòng mình làm trưởng** tháng N (phí phải thu theo kỳ, chưa VAT, quý ÷ 3 — KHÔNG xét đã thu). Phòng của công ty
  suy từ nhân viên phụ trách chính. Phòng làm trưởng = vai trò `leader` chính + dòng kiêm nhiệm `leader`
  (`staff_extra_roles`): **kiêm nhiệm chỉ tính phòng kiêm nhiệm** (Lương Tấn Đức: NV Grand, kiêm TP Danxia → 1% Danxia).
  Excel: cột "DT phòng làm TP" + "Thưởng DS phòng 1%", tỉ lệ ở Tham so **B18** (thêm cuối để không xô B2…B17).
- **Phòng HCNS** (`doanhThuHcns.js`, anh chốt 03/11/2026, từ kỳ lương T10): nhân viên phòng type `hcns` có doanh thu =
  THỜI KỲ (phí HCNS hằng tháng chưa VAT, quý ÷ 3, công ty Thời kỳ mình phụ trách `hcns_clients.assigned_to`, phí phải
  thu) + THỜI ĐIỂM (tiền khách trả TRONG THÁNG cho hồ sơ mình phụ trách, chưa VAT — luật của `dvkHcns.js`). Thưởng:
  **(thời kỳ + thời điểm − mức tối thiểu) × 20%** — thời kỳ vượt cũng được thưởng (anh đổi 04/11/2026). Vẫn
  GIỮ khai thưởng DVK cho HCNS Thời điểm (anh chọn). TP HCNS (`hcns_leader` ở phòng HCNS, kể cả kiêm nhiệm như chị
  Diệu): thưởng DS phòng = **1% × tổng doanh thu thời kỳ** nhân viên phòng HCNS, **tối đa bằng tổng mức tối thiểu** (anh chốt lại 03/11). Excel ghi số
  app tính cho ô thưởng doanh số HCNS (không công thức). Kiểm: `node --env-file=.env.local scripts/test-luong-hcns.mjs --that`.
- **Phòng Kinh doanh** (`thuongKinhDoanh.js`, anh chốt 03/12/2026): nhân viên phòng type `kinhdoanh` có doanh thu = doanh số hợp
  đồng TIỀN VỀ tháng N (Báo giá → Theo dõi hợp đồng, `revenueByStaff` của lib/salesContract.js — chưa VAT, chỉ khoản tính hoa hồng,
  phí tháng chỉ kỳ đầu); thưởng = (doanh số − mốc theo cấp) × tỷ lệ, mốc + tỷ lệ ở Cài đặt thưởng KD (`sales_bonus_settings`,
  `sales_staff_bonus`), không cần đặt lương. Không chờ báo cáo thưởng KD duyệt. KD KHÔNG khai DVK "Ngoài app" (route chặn) —
  khai thêm là cộng trùng. Excel ghi số app tính.
- **Thưởng dịch vụ khác**: nhân viên tự khai (số tiền × tỉ lệ), trưởng phòng duyệt; dịch vụ ngoài app bắt buộc ghi chú.
- **Khoản trừ** (chỉ người tham gia BHXH): BHXH 10,5% + KPCĐ 0,5% × lương đóng BHXH + Đoàn phí 40.000.
- **Công ty đóng** (`congTyDong`, 23/10/2026, KHÔNG trừ lương): BHXH 17,5% + BHYT 3% + BHTN 1% (cùng 10,5% NLĐ = 32% nộp
  cơ quan BHXH) + KPCĐ 2%, trên lương đóng BHXH. Excel: nhóm cột "CÔNG TY ĐÓNG" + sheet "Tong hop BHXH"; tỉ lệ ở Tham so B14:B17.
- **Thuế TNCN** (`thueTncn.js`, anh chốt 20/10/2026 — trước đó không tính): người tham gia BHXH → thu nhập
  tính thuế = tổng thu nhập (lương theo công + mọi thưởng + phụ cấp + điều chỉnh) − 15,5tr − 6,2tr × người phụ
  thuộc − BHXH 10,5% → biểu lũy tiến 5 bậc; người KHÔNG tham gia BHXH (thử việc, học việc) → 10% tổng thu nhập, CỐ Ý không áp mốc 2 triệu của luật (anh
  chốt: khấu trừ mọi khoản cho chắc). Lương từng người do công ty nhập tay theo năng lực, không tự gán.
  Thực lĩnh = thu nhập − BHXH − KPCĐ − Đoàn phí − thuế. Số người phụ thuộc đi theo lịch sử lương
  (`luong_nhan_vien.so_nguoi_phu_thuoc`); tài khoản nhận lương một dòng mỗi người (`luong_ngan_hang`).
  Ô **"Không áp dụng thuế TNCN"** (`luong_nhan_vien.khong_tinh_thue`, sql/50, 03/11/2026 — anh Hiếu) cũng theo lịch sử lương →
  thuế 0 (`cach: 'khong_ap_dung'`); nhập file hồ sơ lương giữ dấu tick của dòng lương gần nhất.
- **Tác phong** (19/10/2026): nhân viên tự khai số lần vi phạm cùng ngày công; % của người = 100 − 20 × số lần
  (sàn 0); % tác phong phòng = trung bình cả phòng. **Điểm KPI phòng** = TB(%-việc, %-nợ, %-tác phong) →
  thưởng phòng 0 / 300k / 500k, MỖI người trong phòng nhận đủ. App tự tính, Excel cũng tự tính lại.
- **Phụ cấp / điều chỉnh ngoại lệ**: kế toán nội bộ nhập trên tab Bảng lương (`luong_dieu_chinh`) TRƯỚC khi chốt.
  **Nhiều khoản** (sql/47, 02/11/2026, `dieuChinh.js`): cột `chi_tiet` jsonb = danh sách {loại, số tiền, nội dung, người
  nhập}; mỗi khoản BẮT BUỘC nội dung; phụ cấp không âm, điều chỉnh ±. Máy chủ tự cộng ra `phu_cap` / `dieu_chinh` / `ly_do`
  (số TỔNG — thuế, Excel, chốt đọc như cũ). Bảng lương hiện tổng, rê chuột hiện từng khoản; phiếu lương liệt kê từng khoản.
  Bản ghi trước sql/47 dựng lại thành khoản từ hai cột tổng (`dongCuaBanGhi`). Bộ kiểm `scripts/test-luong-dieu-chinh.mjs`.
- **Hoàn 4% VAT** (anh chốt 06/12/2026, spec `docs/spec/luong-hoan-vat-4.md`): loại khoản thứ ba `hoan_vat` trong cùng hộp
  nhập — kế toán nhập thẳng SỐ TIỀN HOÀN (số dương) + nội dung (`chuanHoaDong(..., { choHoanVat: true })`; máy chủ chặn
  người chưa đặt lương tháng đó và người phòng remote). KHÔNG vào thu nhập → không thuế TNCN / BHXH; `tinhThuNhapThucLinh` cộng thẳng vào thực lĩnh (→ file chuyển
  khoản). Tổng lấy từ `chi_tiet` (`tongHoanVat`), không cột mới, không SQL. Bảng lương: thẻ "Hoàn 4% VAT" + cột chỉ hiện khi
  tháng có người được hoàn; phiếu lương chỉ hiện khi người đó có; Excel cột ✎ ngay trước THỰC LĨNH. KHÔNG áp Lương CTV.
- **Phiếu lương**: chốt → "Gửi nhân viên xác nhận" → mỗi người chỉ thấy phiếu mình (tab Phiếu lương của tôi),
  Xác nhận / Báo sai (ghi chú). Mở chốt = thu hồi phiếu. Gửi lại: ai đã xác nhận mà thực lĩnh không đổi thì giữ.

- **File chuyển khoản** (20/10/2026): đúng 12 cột mẫu ngân hàng anh gửi, tiêu đề ở dòng 1, KHÔNG thêm dòng
  tiêu đề / dòng tổng (ngân hàng từ chối file lạ). Chỉ xuất khi đã chốt; số tiền = thực lĩnh bản chốt; tên chủ TK
  HOA không dấu; mã ngân hàng là mã SỐ theo danh mục ngân hàng chi lương (`luong_ngan_hang.ma_ngan_hang`).
  Thiếu số TK / mã NH hoặc thực lĩnh ≤ 0 thì không vào file, app liệt kê để chuyển tay.

- **Hoa hồng giới thiệu** (sql/39, `hoaHong.js`, 3 bước xong 23/10/2026): `clients.gioi_thieu_boi` + `gioi_thieu_tu`
  ghi ở cột "Giới thiệu" trang Quản lý khách hàng (chỉ manage_payroll, có nhật ký); bậc % ở `luong_hoa_hong_bac`
  (tab Cấp bậc & ngày lễ). Quy tắc tính (bước 2): % theo số công ty ĐANG dùng DV × tiền khách trả THÊM từ lần chốt
  trước (KT + HCNS + DVK + nợ tồn, ÷ 1,08 — anh chốt lại 03/11/2026 GIỮ cả phí HCNS, ở tiền thu lẫn doanh số xét bậc), sổ `luong_hoa_hong_so` ghi khi chốt (mở chốt xoá); đã chi = nút
  "Đã chuyển lương". Không còn công ty đang dùng → bậc thấp nhất. Người giới thiệu không có dòng lương (remote…)
  → `hoaHongNgoai`, chi tay, không ghi sổ. Báo cáo: tab "Hoa hồng giới thiệu" ở Báo cáo KPI (`BaoCaoHoaHong.js`).
  **Theo THỜI ĐIỂM KHÁCH TRẢ, không theo kỳ phí** (anh chốt 03/11/2026): khoản thu tính vào kỳ lương N khi THÁNG GHI
  NHẬN THU (created_at giờ VN — cùng quy ước "ngày thu" của báo cáo Phí đã thu) nằm trong [tháng bắt đầu hưởng, N]; ghi
  sau tháng N → kỳ lương sau. Vd tiền vào 02/10 trả phí T9 → hoa hồng T10. Giới hạn: `service_fees` một dòng luỹ kế /
  kỳ, `created_at` đặt lại mỗi lần ghi → sửa số tháng sau cũng kéo dòng sang tháng sửa. Ghi chú có ngày khách trả ("ngày dd/mm/yyyy", "khách trả tháng M/YYYY") thì lấy theo ghi chú; ghi chú có "không tính hoa hồng" thì khoản đó không bao giờ vào hoa hồng (ca Gold Tea 03/11).
- **Báo cáo thâm niên** (`thamNien.js` + `components/BaoCaoThamNien.js`, tab ở trang Báo cáo KPI, chỉ view_payroll):
  thâm niên = số tháng tròn từ `staff.ngay_vao_lam`; cấp theo thâm niên đọc mốc "dưới X tháng/năm" trong MÔ TẢ cấp bậc
  (sửa mô tả là báo cáo đổi theo); cấp trưởng phòng không xét. Đánh dấu đến hạn lên cấp, sắp đủ mốc 1–6 tháng.

## Bộ kiểm
`node scripts/test-luong-ngay-cong.mjs` · `node scripts/test-luong-may-cham-cong.mjs [file.xlsx]` · `node scripts/test-luong-tham-nien.mjs` · `node scripts/test-luong-hoa-hong.mjs` · `node --env-file=.env.local scripts/test-luong-thuong.mjs --that`

## Lương CTV — phòng remote (06/11/2026)

Tab riêng "Lương CTV", không đụng bảng lương nhân viên. Mọi luật ở `luongCtv.js` (hàm thuần `tinhDongCtv` + `tinhBangLuongCtv`),
API `app/api/admin/luong/ctv/route.js`, SQL `sql/51_luong_ctv.sql`. Doanh thu = phí kế toán phải thu theo kỳ, chưa VAT (dùng lại
`doanhThuTheoNhanVien`) × tỷ lệ phòng → giữ lại 20% → + trả giữ lại → thuế 10% → thực nhận. Bộ kiểm `scripts/test-luong-ctv.mjs`.

**Dịch vụ khác + Điều chỉnh** (anh chốt 18/11/2026, áp từ T11/2026 — không cần SQL mới):
- Cột **Dịch vụ khác** = thưởng DVK CTV TỰ KHAI ở tab "Thưởng dịch vụ khác" (mở cho CTV), ĐÃ DUYỆT — dùng nguyên bảng
  `luong_dvk_khai` + luồng duyệt của nhân viên (`dvkCuaCtv`). Dòng chờ duyệt chưa tính, chỉ báo số dòng.
- **Giữ lại 20% với DVK theo hồ sơ**: hồ sơ Dịch vụ khác đã THANH LÝ (`other_services.status = 'done'`) → không giữ; còn mở → giữ
  20% như hoa hồng; dòng HCNS Thời điểm (chỉ khai được khi đã xong + đã thu) coi như thanh lý; dịch vụ ngoài app → giữ 20%.
  Xét lúc tính / lúc chốt; hồ sơ thanh lý sau đó thì trả phần đã giữ bằng nút "Trả" như hoa hồng.
- Cột **Điều chỉnh** = khoản tăng / giảm nhiều dòng, bắt buộc nội dung — cùng bảng `luong_dieu_chinh` + cùng hộp nhập
  `components/luong/HopDieuChinh.js` với nhân viên (chỉ loại Điều chỉnh), lưu qua `viec:'dieu_chinh'` của API CTV (chặn theo
  chốt CTV, chỉ người phòng remote). Không giữ lại.
- Thu nhập = hoa hồng + DVK − giữ lại + trả giữ lại + điều chỉnh; thuế 10% thu nhập (âm thì 0). Bản chốt cũ (T10) không có
  hai cột này → hiện "—".
