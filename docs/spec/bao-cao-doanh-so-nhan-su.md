# Spec — Báo cáo KPI: tab "Doanh số nhân sự"

Trạng thái: **ANH ĐÃ DUYỆT SPEC 06/12/2026** (Q1–Q5 theo đề xuất; Q5 = không hiện phòng remote). Bảng ví dụ mục 5 là bộ kiểm — khoá.
Đã làm 06/12/2026, CHỜ ANH DUYỆT KẾT QUẢ: `scripts/test-doanh-so-nhan-su.mjs --that` khớp 100% bảng mục 5 + khớp cột doanh thu bảng
lương T10–T12 (27 người). Thử trên máy bằng tài khoản TP tạm (kiêm TP Grand): chỉ thấy phòng Grand, số trên màn hình = bảng mục 5.
Giao diện theo chuẩn bảng của app (anh nhắc 06/12): thanh tab Báo cáo KPI đổi sang `ThanhTab` dùng chung; bảng một khung cuộn,
tiêu đề + cột tên cố định, dòng liền xen trắng / #F2F6FC có kẻ dọc, dòng tiêu đề phòng, TP đầu.

## 1. Làm gì

Thêm tab **"Doanh số nhân sự"** vào trang Báo cáo KPI (cạnh "Theo nhân viên", "Phí đã thu"…). Trưởng phòng tự chọn
khoảng tháng, xem doanh số từng nhân viên trong phòng theo từng tháng, so với **doanh số tối thiểu** của từng người,
thấy ngay ai đang thiếu bao nhiêu để giao thêm công ty. Có nút **Xuất Excel** (giống file "Doanh thu phòng Grand" em gửi
anh hôm nay, thêm cột tối thiểu / chênh lệch).

## 2. Quy tắc

1. **Doanh số một tháng** = ĐÚNG số doanh thu của bảng lương (`doanhThuTheoNhanVien`, lib/luong/bangLuong.js — một
   hàm, không tính lại kiểu khác): phí dịch vụ kế toán phải thu của các công ty nhân viên phụ trách **chính**, chưa VAT
   (÷ 1,08; công ty không VAT giữ nguyên), công ty khai quý = phí quý ÷ 3 cho từng tháng; công ty ngưng dịch vụ thì từ
   tháng ngưng không tính. Nhân viên phụ không được tính.
   **Hai cột mỗi tháng** (anh yêu cầu 06/12): **gồm VAT** (phí phải thu đúng như hóa đơn; công ty quý ÷ 3) và **chưa
   VAT** (÷ 1,08 — số dùng để so tối thiểu và tính thưởng). Công ty không VAT: hai cột bằng nhau.
2. **Doanh số tối thiểu** = ô "Doanh thu tối thiểu" trong hồ sơ lương của người đó, mức áp dụng ở tháng đang xem
   (lịch sử lương theo tháng). Chưa đặt → hiện "chưa đặt", không tô đỏ.
3. **Chênh lệch** = doanh số − tối thiểu. Âm → đỏ "Thiếu …"; dương → xanh "Vượt …" (phần vượt × 20% là thưởng vượt
   doanh số — có hiện hay không: câu Q1).
4. **Trưởng phòng** không có tối thiểu (thưởng 20% doanh thu tự làm) → dòng của TP chỉ hiện doanh số.
5. **Gợi ý giao thêm** (tháng cuối khoảng chọn): thiếu X đ ≈ N công ty, với N = X ÷ phí bình quân một công ty của phòng
   (chưa VAT, tháng đó), làm tròn LÊN. Chỉ là gợi ý (câu Q4).
6. **Chọn kỳ**: từ tháng … đến tháng … (tối đa 12 tháng), mặc định 6 tháng gần nhất tới tháng đang chọn ở đầu trang.
7. **Bấm vào một người** → danh sách công ty của người đó trong tháng cuối (mã KH, tên, kỳ khai, phí, doanh số).
8. **Excel** qua `lib/excelDep.js`: sheet "Theo nhân sự" (mỗi người một dòng, mỗi tháng một cột, cột tối thiểu, chênh
   lệch tháng cuối, dòng TỔNG PHÒNG) + sheet "Chi tiết công ty".

## 3. Câu hỏi em cần anh trả lời

| # | Câu hỏi | Em đề xuất |
|---|---|---|
| Q1 | **Trưởng phòng có được thấy mức tối thiểu của nhân viên không?** Hiện mức này nằm trong hồ sơ lương, TP KHÔNG xem được lương (tab Thâm niên cũng ẩn vì lộ cấp bậc). | ✅ **ANH CHỐT 06/12: CÓ** — TP thấy mức tối thiểu + thiếu/vượt, KHÔNG thấy lương cơ bản, cấp bậc, tiền thưởng |
| Q2 | Ai xem được? | ✅ **ANH CHỐT 06/12: theo đề xuất** — Quản trị + người có `view_payroll`: mọi phòng. TP: chỉ phòng mình làm trưởng (kiêm nhiệm: thêm phòng kiêm nhiệm trưởng). Nhân viên: không có tab |
| Q3 | Doanh số có cộng phí **HCNS / dịch vụ khác** không? | ✅ **ANH CHỐT 06/12: theo đề xuất** — Không — giữ đúng như bảng lương (chỉ phí kế toán), để số trên báo cáo = số tính thưởng |
| Q4 | Có cần dòng gợi ý "≈ N công ty" không? | ✅ **ANH CHỐT 06/12: theo đề xuất** — Có, chỉ ở tháng cuối, ghi rõ "phí bình quân phòng …" |
| Q5 | Phòng remote (CTV) có hiện không? | ✅ **ANH CHỐT 06/12: theo đề xuất** — Không — CTV ăn hoa hồng theo tỷ lệ, không có tối thiểu |

## 4. Ca hiếm (theo danh sách AGENTS.md)

- **Người phụ trách theo HIỆN TẠI**: app chưa lưu lịch sử đổi người phụ trách → xem tháng cũ thì công ty đã chuyển người
  được tính cho người đang giữ (bảng lương tháng đó đã chốt có thể khác). Ghi chú rõ trên báo cáo.
- **Phòng theo hiện tại**: người chuyển phòng giữa năm hiện ở phòng mới cho cả khoảng (anh đã chấp nhận 03/12).
- **Quá 1000 dòng**: hàm doanh thu đã lật trang + `.order('id')`. 12 tháng gọi hàm 12 lần sẽ chậm → tách đọc dữ liệu
  MỘT lần rồi tính từng tháng bằng hàm thuần (số phải ra y hệt hàm cũ — bộ kiểm so cả hai).
- **Nhiều trang cùng một số**: doanh số tháng N ở tab này = cột doanh thu bảng lương tháng N (khi chưa chốt) — bộ kiểm so.
- **Quyền theo phòng / kiêm nhiệm**: dùng `roomsWithRole`, không đọc `clients.room_id`.
- **Công ty quý / không VAT / ngưng dịch vụ / hợp đồng bắt đầu giữa kỳ**: như bảng lương.

## 5. Ví dụ bằng số (phòng Grand, số thật hôm nay — duyệt xong là bộ kiểm)

Doanh số tháng 12/2026 (chưa VAT) so với tối thiểu trong hồ sơ lương:

| Nhân sự | Doanh số T12 | Tối thiểu | Chênh lệch |
|---|---:|---:|---:|
| Nguyễn Thị Mỹ Hạnh (TP) | 17.000.000 | — | — |
| Huỳnh Thị Mỹ Lệ | 63.000.000 | 35.200.000 | Vượt 27.800.000 |
| Lương Tấn Đức | 48.962.963 | 32.000.000 | Vượt 16.962.963 |
| Nguyễn Thị Kim Quý | 30.055.556 | 27.000.000 | Vượt 3.055.556 |
| Dương Thúy An | 29.500.000 | 27.000.000 | Vượt 2.500.000 |
| Lê Thị Thu Trang | 25.500.000 | 27.000.000 | **Thiếu 1.500.000** |
| Lương Thị Bảo Hương | 24.900.000 | 27.000.000 | **Thiếu 2.100.000** |
| Lê Thị Mai Hương | 24.300.000 | 27.000.000 | **Thiếu 2.700.000** |
| Cao Nguyễn Thanh Thi | 16.000.000 | 27.000.000 | **Thiếu 11.000.000** |
| **Tổng phòng Grand** | **279.218.519** | | |

Cột gồm VAT tháng 12 của cả phòng: **301.076.000** (chưa VAT 279.218.519).

Mai Hương T11 = 25.800.000, T12 = 24.300.000 (giảm 1.500.000) — tab phải hiện đúng hai số này ở hai cột tháng.

## 6. Việc sẽ làm sau khi anh duyệt

`lib/doanhSoNhanSu.js` (hàm thuần: nhiều tháng một lần đọc, gợi ý N công ty) · route `api/admin/doanh-so-nhan-su`
(phạm vi theo quyền, KHÔNG trả lương / cấp bậc) · tab trong `app/report/page.js` + Excel · bộ kiểm
`scripts/test-doanh-so-nhan-su.mjs` (bảng mục 5 + so với bảng lương).
