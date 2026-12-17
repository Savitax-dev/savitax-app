# Kiểm tra dữ liệu cuối năm (QT.09 mục 3.2 – 20 mục) — kế hoạch đợt BCTC năm 2026

> Trạng thái: **anh duyệt lần 1 ngày 14/12/2026** (trả lời 5/6 câu ở mục 6; hạn tự kiểm / nghiệm thu CHƯA chốt). GĐ 1 đã viết mã
> (sql/70, chờ anh chạy SQL + thử + duyệt lần 2). Bản nháp đầu 08/12/2026. Nguồn: file `Dien_Giai_Chi_Tiet_Doi_Chieu_20_Muc_SVT_QT_08.xlsx`
> anh gửi + QT.09 V3 trên app (`/quy-trinh?qt=QT.09`).

## 1. Làm gì

Đợt kiểm tra dữ liệu trước khi lập BCTC năm 2026 (làm trong quý 1/2027) cho **~259 doanh nghiệp** đang phục vụ (225 khai quý +
34 khai tháng; 59 hộ kinh doanh không lập BCTC → ngoài đợt). Hôm nay QT.09 mục 3.3 theo dõi bằng file SVT.MB14 (nhân viên đánh "Đã
check", TP bôi đỏ / ghi "Nghiệm thu"). Kế hoạch đưa phần theo dõi lên app:

1. **Bảng 20 mục cho từng công ty × năm** — nhân viên đánh trạng thái + ghi bằng chứng; TP nghiệm thu; một trang tổng hợp tiến độ
   theo nhân viên / phòng + Excel (thay sheet MB14).
2. **App gợi ý sẵn** từ Soát xét năm: mục nào app đã tự kiểm được thì hiện luôn số cảnh báo bên cạnh mục đó, nhân viên vẫn là người
   chốt trạng thái.
3. **Checklist** thêm 2 việc có hạn để KPI nhắc đúng lịch.

## 2. Ba chỗ trong file Excel phải sửa TRƯỚC khi phát cho nhân viên

| Chỗ | File đang ghi | Đúng là | Hậu quả nếu để nguyên |
|---|---|---|---|
| Mã quy trình | SVT.QT.08 | **SVT.QT.09** (V3, hiệu lực 01/01/2027; QT.08 V3 là Bàn giao, nghỉ việc) | Nhân viên tra nhầm quy trình |
| Mục 18 | Hóa đơn **≥ 20 triệu** phải thanh toán không dùng tiền mặt | **≥ 5 triệu** từ 01/07/2025 (Luật Thuế GTGT 2024) — năm 2026 áp mốc 5 triệu **cả năm** | Bỏ sót hóa đơn 5–20 triệu trả tiền mặt → bị loại khấu trừ / chi phí |
| Mục 1 | Môn bài: hạch toán 6424/3339, nộp cho chi nhánh | **Lệ phí môn bài bãi bỏ từ 01/01/2026** (NQ 198/2025/QH15) → năm 2026 kiểm ngược lại: **không** còn phát sinh môn bài 2026, số dư 3338/33382 đầu năm (môn bài 2025 còn treo) đã tất toán; lỡ nộp 2026 thì đề nghị hoàn / bù trừ | Nhân viên hạch toán môn bài 2026 không có thật |

Em sửa file Excel (bản mới, giữ bố cục) + đánh dấu ⚠ ở QT.09 trên app (`lib/iso/cauHinh.js`, như ghi chú QT.06) — chờ anh duyệt.
Câu chữ QT.09 Word mục 1 cũng nên sửa theo (anh sửa Word rồi chạy `iso-nap-noi-dung`).

## 3. App đã tự kiểm được mục nào (dò mã Soát xét năm + Rủi ro thuế, 08/12/2026)

Soát xét năm (`lib/soatbaocao/boMay.js`) đọc **Excel / XML** trong thư mục năm của công ty (CĐPS, sổ nhật ký chung, sổ quỹ, sổ
TGNH, sao kê Excel, NXT, công nợ, bảng lương, tờ khai). **Không đọc PDF** (C12, sổ phụ PDF).

| Mục | Nội dung | App | Đã có | Còn thiếu |
|---|---|---|---|---|
| 3 | Quỹ tiền mặt không âm | ✅ tự kiểm | Âm quỹ theo ngày, chi trước thu trong ngày, lệch CĐPS | — |
| 4 | Số dư ngân hàng khớp sổ phụ | ✅ (sao kê Excel) | Số dư từng tài khoản, giao dịch chưa ghi sổ, lệch kỳ | Sao kê PDF |
| 7 | Phải trả 331 | ✅ | Hai bên dư, một NCC nhiều mã, nghiệp vụ trùng, lệch CĐPS | — |
| 9 | Tồn kho khớp 152/155/156, âm kho | ✅ | NXT ↔ CĐPS, âm số lượng, SL=0 còn giá trị | — |
| 10 | Giá xuất kho, có giá vốn | ✅ (theo tháng) | Doanh thu không giá vốn, tỷ lệ GV/DT lệch | Từng chứng từ bán |
| 14 | Khấu trừ GTGT khớp tờ khai cuối năm | ✅ | 1331 cuối năm ↔ [43], 33311 ↔ [40], [22] nối kỳ | Bút toán khấu trừ TỪNG kỳ |
| 18 | Hóa đơn ≥ 5tr thanh toán qua NH | ✅ | Mốc theo ngày (20tr → 5tr từ 01/07/2025), chia nhỏ tiền mặt | — |
| 1 | Môn bài | ◐ | Còn số dư 33382 (từ 2026) | Đã đúng hướng sau khi bãi bỏ |
| 2 | Kết chuyển 4211/4212 | ◐ | Đầu kỳ năm nay = cuối kỳ năm trước | "4212 đầu năm = 0 sau kết chuyển" — **dễ thêm** |
| 5 | Tạm ứng 141 | ◐ | 141 treo > 5% tổng tài sản | Liệt kê mọi dư 141 cuối năm — **dễ thêm** |
| 6 | Phải thu khác / 131 ứng trước | ◐ | 1388 lớn, 131 dư Có | Đối chiếu hợp đồng (không tự động được) |
| 8 | Ký quỹ 244/344 | ◐ | Dư sai bên | Liệt kê dư 244/344 — **dễ thêm** |
| 11 | Giá thành 154 | ◐ | 621/622/627 chưa kết chuyển, 154 lệch bảng giá thành | — |
| 12 | CCDC 242 | ◐ | Tháng thiếu phân bổ | Đọc bảng phân bổ, kiểm ≤ 36 tháng |
| 13 | TSCĐ 211/214 | ◐ | Hao mòn > nguyên giá, tháng thiếu khấu hao | Đọc sổ TSCĐ |
| 15 | Lương ↔ C12 ↔ 05/QTT | ◐ | Bảng lương ↔ 05-1/BK-QTT từng người; Soát kỳ có C12 PDF | C12 cả năm ở Soát xét năm |
| 16 | Phân loại 641/642/632, chi phí không được trừ | ◐ | Từ khoá phạt / cá nhân trên diễn giải | Đúng tài khoản hay không |
| 17 | Lãi vay 635, 341, tỷ giá | ◐ | Có 635 không có vay, tồn quỹ lớn khi vay | Tách ngắn/dài hạn — **dễ thêm phần dư 341** |
| 19 | MST TNCN + người phụ thuộc | ◐ | NV thiếu MST trên bảng lương, số NPT đổi giữa năm | Danh sách NPT đã đăng ký |
| 20 | Kiểm tra dữ liệu của phần mềm KT | ✗ | Cân đối CĐPS, CT không cân (tương đương một phần) | Chỉ làm tay trên phần mềm |

→ **7 mục tự kiểm, 12 mục một phần, 1 mục làm tay.** Không mục nào app "tự đánh Đạt": app chỉ gợi ý, nhân viên chốt.

## 3b. Phương án đọc — nhân viên xuất báo cáo từ phần mềm, app đọc + so (anh chốt 09/12/2026)

Năm 2026 kiểm nguyên năm: nhân viên **xuất toàn bộ báo cáo từ phần mềm kế toán** vào `8. SỔ SÁCH KẾ TOÁN`, app đọc và so 20 mục.

### Khảo sát thư mục năm 2025 (09/12/2026, chỉ đọc tên file + dòng tiêu đề, không lưu dữ liệu)

- 358 thư mục năm 2025 ở các phòng nghiệp vụ (phòng Aoraki quét được một phần). **180 có Excel sổ sách** ở mục 8, 78 chỉ có
  file nén (.rar / .zip), số còn lại chưa có sổ sách (công ty ngưng, mới nhận, hộ kinh doanh…).
- **Phần mềm: MISA (bản ASP)** gần như toàn bộ — tên file mặc định MISA (`So_nhat_ky_chung.xlsx`, `Bang_can_doi_tai_khoan_mau_quan_tri.xlsx`…),
  bố cục giống nhau: 3 dòng tên / địa chỉ / MST, tiêu đề ở dòng 5, năm ở dòng 6, hàng tên cột ở dòng 8. Khác nhau chỉ ở **cột tùy chọn**
  (thêm cột Tài khoản, Tên tài khoản, Mã / Tên đối tượng, Loại tiền) và cách chia file (cả năm / từng tháng / từng quý / từng tài khoản).
- Số công ty có từng loại (trên 180 công ty có Excel):

| Báo cáo MISA | Số cty | App đọc chưa |
|---|---|---|
| Sổ nhật ký chung | 155 | ✅ |
| Bảng cân đối tài khoản (mẫu quản trị) | 154 | ✅ |
| Sổ chi tiết các tài khoản | 148 | ✅ (có công ty chỉ xuất vài TK) |
| Tổng hợp công nợ phải thu / phải trả (+ chi tiết) | 137 / 144 | ✅ |
| Tổng hợp tồn kho + Sổ chi tiết vật tư hàng hóa | 116 | ✅ |
| Sổ theo dõi CCDC | 73 | ✗ |
| Bảng tính phân bổ CCDC / chi phí trả trước | 67 | ✗ (3 bố cục) |
| Sổ quỹ tiền mặt / Sổ tiền gửi ngân hàng | 62 / 59 | ✅ |
| Lãi lỗ theo công trình / Bảng tính giá thành | 52 | ◐ (chỉ đọc số tổng) |
| Sổ tài sản cố định | 37 | ✗ (2 bố cục: dạng bảng MISA và mẫu S21) |
| Bảng kê HĐ mua vào / bán ra (mẫu quản trị) | 34 | ✅ |
| Sổ chi tiết bán hàng / mua hàng | 24 / 12 | ✗ |
| Sổ cái (mẫu nhật ký chung) | 18 | ◐ |
| Ngoài mục 8: sao kê Excel (mục 9) · bảng lương Excel (mục 6) · C12 (mục 5) · người phụ thuộc | 158 · 157 · 124 · 31 | ◐ · ✅ · ✗ (PDF) · ✗ |

- Không công ty nào có báo cáo **công nợ nhân viên (141)**, **ký quỹ theo đối tượng**, **khế ước vay** riêng — các số này chỉ nằm
  trong Sổ chi tiết các tài khoản (công ty có xuất đủ TK) mà phần lớn không bật cột đối tượng.

### Danh mục xuất chuẩn năm 2026 (phát cho nhân viên — "bộ xuất cuối năm")

Mọi báo cáo **Năm 2026, cả năm, MỘT file**, giữ nguyên tên file MISA, đặt vào `8. SỔ SÁCH KẾ TOÁN` (app nhận file theo NỘI DUNG,
thư mục con đặt sao cũng được). Chữ in đậm = báo cáo năm 2025 chưa mấy ai xuất.

| # | Báo cáo MISA | Tùy chọn khi xuất | Dùng cho mục |
|---|---|---|---|
| 1 | Bảng cân đối tài khoản (mẫu quản trị) năm 2026 **và năm 2025** | Bậc chi tiết nhất | 1, 2, 6–9, 12–15, 17, 20 |
| 2 | Sổ nhật ký chung | | 1, 2, 3, 14, 16, 18 |
| 3 | Sổ chi tiết các tài khoản | **TẤT CẢ tài khoản**, **bật cột Mã / Tên đối tượng** | 5, 6, 8, 11, 15, 16, 17 |
| 4 | Sổ quỹ tiền mặt · Sổ tiền gửi ngân hàng (từng tài khoản) | | 3, 4, 18 |
| 5 | Tổng hợp + chi tiết công nợ phải thu / phải trả | | 6, 7 |
| 6 | **Tổng hợp công nợ nhân viên (141)** | | 5 |
| 7 | Tổng hợp tồn kho · Sổ chi tiết vật tư hàng hóa | Tất cả kho | 9, 10 |
| 8 | **Sổ chi tiết bán hàng** (công ty có hàng hóa) | | 10 |
| 9 | Lãi lỗ theo công trình / Bảng tính giá thành (sản xuất, xây dựng, dịch vụ theo công trình) | | 11 |
| 10 | Sổ theo dõi CCDC · Bảng tính phân bổ CCDC · **Bảng phân bổ chi phí trả trước** | | 12 |
| 11 | **Sổ tài sản cố định** (+ bảng tính khấu hao) | | 13 |
| 12 | Bảng kê hóa đơn mua vào / bán ra (mẫu quản trị) | | 14, 18 |
| Ngoài mục 8 | Sao kê Excel từng tài khoản (mục 9) · bảng lương 12 tháng (mục 6) · C12 tháng 12 (mục 5) · 05/QTT XML (mục 7) · danh sách NPT đã đăng ký (mục 6) | | 4, 15, 19 |

### App so gì cho từng mục

| Mục | So | Nguồn | Có chưa |
|---|---|---|---|
| 1 Môn bài | 2026 không còn phát sinh 3338/3339 + 6425 môn bài; 3338/3339 cuối năm = 0 | CĐPS + NKC | ◐ sửa theo luật mới |
| 2 Kết chuyển | 4211/4212 đầu 2026 = cuối 2025; bút toán 01/01 đúng chiều lãi/lỗ; 4212 sau kết chuyển = 0 | CĐPS 2 năm + NKC | ◐ thêm 2 phép |
| 3 Quỹ | Âm quỹ theo ngày, chi trước thu; cuối năm = CĐPS 111 | Sổ quỹ / NKC | ✅ |
| 4 Ngân hàng | Từng tài khoản: đầu kỳ, phát sinh, cuối kỳ từng tháng = sao kê | Sổ TGNH + sao kê | ✅ (sao kê Excel) |
| 5 Tạm ứng | Liệt kê dư 141 cuối năm theo người; người nhận có trên bảng lương không | Công nợ NV / sổ chi tiết 141 + bảng lương | ✗ mới |
| 6 131 / 1388 | 131 dư Có (ứng trước) danh sách; 1388 dư cuối năm; tổng hợp = CĐPS | Công nợ + CĐPS + sổ chi tiết 1388 | ✅ + liệt kê 1388 |
| 7 331 | NCC hai bên dư, 1 NCC nhiều mã; dư Có nhỏ lâu ngày mà sổ quỹ có chi tiền mặt cùng NCC / cùng số tiền | Công nợ + sổ quỹ | ✅ + phép mới |
| 8 Ký quỹ | Liệt kê dư 244/344 (1386/3386 TT133) theo đối tượng, dư sai bên | Sổ chi tiết + CĐPS | ✗ mới (dễ) |
| 9 Tồn kho | NXT = CĐPS 152–156 từng TK; âm SL, SL 0 còn tiền, SL > 0 tiền ≤ 0 | NXT + CĐPS | ✅ |
| 10 Giá vốn | Doanh thu hàng hóa không có giá vốn (theo mặt hàng); tỷ lệ GV/DT từng tháng, từng mặt hàng | Sổ chi tiết bán hàng + NXT | ◐ (đang theo tháng) |
| 11 Giá thành | 621/622/627 cuối năm = 0; 154 cuối năm = tổng dở dang bảng giá thành / công trình; công trình có doanh thu mà còn dở dang | Lãi lỗ công trình + CĐPS | ◐ thêm đối chiếu công trình |
| 12 CCDC | Σ giá trị còn lại = dư 242 (+153); Σ phân bổ trong kỳ = PS Có 242; kỳ phân bổ > 36 tháng; tháng thiếu phân bổ | Sổ CCDC + bảng phân bổ + CĐPS | ✗ bộ đọc mới |
| 13 TSCĐ | Σ nguyên giá = dư 211(+213); Σ hao mòn lũy kế = dư Có 214; Σ hao mòn trong kỳ = PS Có 214; TS mới < 30 triệu; ô tô > 1,6 tỷ | Sổ TSCĐ + CĐPS | ✗ bộ đọc mới |
| 14 GTGT | 1331 ↔ [43], 33311 ↔ [40] cuối năm; bút toán khấu trừ từng kỳ; tổng bảng kê ↔ 511 / 133 / 33311 | CĐPS + NKC + tờ khai XML + bảng kê | ✅ + bút toán từng kỳ |
| 15 Lương | PS Có 334 ↔ bảng lương ↔ 05/QTT [23]; 3383/3384/3386 ↔ C12 tháng 12; 334 cuối năm chỉ còn lương T12 | Sổ chi tiết + bảng lương + 05/QTT + C12 | ◐ thêm C12 năm |
| 16 641/642/632 | Diễn giải lạ tài khoản (gợi ý); khoản phạt, chi cá nhân, không hóa đơn | NKC | ◐ gợi ý |
| 17 Vay | Dư 341 cuối năm theo đối tượng; 635 có mà không có vay; vay cá nhân / bên liên kết; vốn góp thiếu → lãi vay không trừ; 413 cuối năm | Sổ chi tiết + CĐPS + **hồ sơ công ty** | ◐ cần ô nhập |
| 18 HĐ ≥ 5 triệu | Hóa đơn mua vào ≥ 5 triệu (≥ 20 triệu trước 01/07/2025) trả tiền mặt / chưa trả | Bảng kê + NKC | ✅ |
| 19 MST / NPT | NV có thu nhập thiếu MST; số NPT trên bảng lương ↔ danh sách đã đăng ký | Bảng lương + danh sách NPT | ◐ |
| 20 Kiểm tra phần mềm | Tổng Nợ = tổng Có CĐPS; CĐPS ↔ NKC từng TK; chứng từ không cân; NV tick "đã chạy Kiểm tra đối chiếu trên MISA" | CĐPS + NKC + nhân viên | ◐ |

**Thông tin không có trong phần mềm** → thêm vào hồ sơ công ty trên app (nhập một lần): vốn điều lệ + hạn góp + vốn đã góp, danh sách
bên liên kết (cho vay / đi vay), loại hình (thương mại / dịch vụ / sản xuất / xây dựng — quyết định mục 9, 10, 11 có áp dụng không).

### Việc phải làm (thứ tự đề xuất)

1. **Bộ đọc mới** (`lib/soatbaocao`, công tắc `__SUA.B24…`): Sổ theo dõi CCDC + 3 bố cục bảng phân bổ; Sổ TSCĐ (bảng MISA + mẫu S21);
   Tổng hợp công nợ nhân viên; Sổ chi tiết bán hàng; Lãi lỗ công trình theo từng dòng; sổ chi tiết có cột đối tượng; ghép file
   chia tháng / quý / từng tài khoản thành cả năm (hiện file sau ghi đè file trước).
2. **Phép so mới** theo bảng trên (mục 1, 2, 5, 6, 7, 8, 11, 12, 13, 14, 15, 17).
3. **Thử trên 6–8 thư mục 2025 thật** đủ loại hình (thương mại có kho, dịch vụ, xây dựng theo công trình, sản xuất có giá thành,
   công ty có TSCĐ + vay) — chỉ đọc, chép kết quả cho anh soát trước khi bật.
4. Phát **danh mục xuất chuẩn** (bảng trên) cho nhân viên kèm ảnh chụp đường dẫn menu MISA.

## 4. Quy tắc (đề xuất)

- **Một bảng cho một (công ty, năm tài chính).** Trạng thái mỗi mục: `Chưa kiểm` · `Đạt` · `Không đạt` · `Đang xử lý` ·
  `Không áp dụng` (vd công ty dịch vụ không có kho → mục 9, 10, 11). `Không đạt` / `Không áp dụng` **bắt buộc ghi chú**.
- **Nghiệm thu** = TP (đúng phòng của công ty, suy từ nhân viên phụ trách — `lib/clientRoom.js`) bấm khi đủ 20 mục ở `Đạt` hoặc
  `Không áp dụng`. Nghiệm thu xong là **khoá**; mở lại phải ghi lý do (giống mở chốt lương). TP trả về thì ghi chú cho nhân viên.
- **Phạm vi** như mật khẩu khách / Báo cáo KH (`canAccessCredentials`): nhân viên chính/phụ, TP phòng đó, quản trị.
- **Ai được đánh trạng thái**: nhân viên phụ trách chính / phụ + TP. Ghi lại ai đánh, lúc nào (bảng nhật ký nhỏ trong jsonb).
- **Checklist** (`task_definitions`, cả khai tháng lẫn quý, chỉ công ty không phải HKD):
  - T2 hạn **20**: "Kiểm tra dữ liệu 20 mục trước BCTC năm (QT.09) trên app"
  - T3 hạn **05**: "TP nghiệm thu kiểm tra dữ liệu BCTC năm (QT.09)"
  - Trước việc có sẵn "Gửi BCTC năm hoàn thành cho khách hàng" (T3 hạn 10) và "Nộp BCTC năm" (T3 hạn 25).
- Dữ liệu lưu: bảng mới `kiem_tra_cuoi_nam` (**sql/70** — số 68 bỏ trống, 69 đã dùng cho Lương CTV): `client_id, nam, muc jsonb
  {1..20: {tt, ghiChu, ai, ten, luc}}, goi_y jsonb, nghiem_thu_boi / _ten / _luc, mo_lai jsonb, nhat_ky jsonb, phien_ban`, unique
  (client_id, nam). `phien_ban` tăng mỗi lần ghi: hai người sửa cùng lúc thì người ghi sau đọc lại rồi mới ghi (không mất mục của nhau). RLS bật, **không** policy, không grant anon/authenticated (luật
  07/12/2026). Thêm vào `TABLES` backup.

## 5. Các giai đoạn + lịch

Mốc cứng: gửi BCTC cho khách **10/03/2027**, nộp **25–31/03/2027**. Nhân viên kiểm được khi đã khoá sổ T12 / Q4 (tờ khai Q4 nộp
cuối tháng 01/2027).

| GĐ | Việc | Xong trước | Ghi chú |
|---|---|---|---|
| 0 | Sửa file Excel (3 chỗ ở mục 2) + ghi chú ⚠ QT.09 trên app; phát cho nhân viên | **15/12/2026** | Không cần code app |
| 1 | Bảng 20 mục trên thẻ công ty (tab "🧾 Kiểm tra cuối năm") + nghiệm thu + trang tổng hợp tiến độ + Excel + 2 việc checklist | **31/12/2026** | **sql/70** anh chạy. Mã viết xong 14/12; 2 việc checklist CHỜ anh chốt hạn |
| 2 | Gợi ý tự động: chạy Soát xét năm xong thì cạnh mỗi mục hiện số cảnh báo của các quy tắc tương ứng (bảng nối mục ↔ mã quy tắc) | **20/01/2027** | Xem câu hỏi 3 |
| 3 | Bổ sung quy tắc "dễ thêm" trên CĐPS: mục 2 (4212 đầu năm), 5 (dư 141), 8 (dư 244/344), 17 (dư 341 + 635) | **20/01/2027** | Sửa boMay qua công tắc `__SUA.B20…`, ghi `suaLoi.js` + script sinh |
| 4 | Nhân viên tự kiểm | 20/02/2027 | |
| 5 | TP nghiệm thu | 05/03/2027 | |
| — | Để sau đợt này | | Đọc sổ TSCĐ, bảng phân bổ CCDC, bảng vay, danh sách NPT, C12 cả năm, sao kê PDF |

## 6. Câu hỏi cho anh — anh trả lời 14/12/2026

| # | Anh chốt |
|---|---|
| 1 | **Chỉ cảnh báo**, không chặn: nhãn đỏ "⚠ Chưa nghiệm thu 20 mục" cạnh việc Gửi / Nộp BCTC năm + hỏi lại khi tick |
| 2 | **Bỏ sheet MB14**, thống nhất về app hết |
| 3 | **Có lưu** số đếm cảnh báo lên app "để đối chiếu và truy xuất" (cột `goi_y`; phần ghi từ Soát xét năm làm ở GĐ 2) |
| 4 | Công ty **ngưng dịch vụ → loại** khỏi đợt |
| 5 | Công ty chỉ dùng Dịch vụ khác → **loại** |
| 6 | Hạn tự kiểm / nghiệm thu: **chưa chốt** → CHƯA thêm 2 việc vào Checklist |

Câu hỏi gốc:


1. **Chặn cứng hay chỉ nhắc?** QT.09 ghi "chỉ công ty đã nghiệm thu mới được nộp BCTC". App có **chặn tick** việc "Gửi BCTC năm"
   / "Nộp BCTC năm" khi chưa nghiệm thu không, hay chỉ hiện cảnh báo đỏ? (Em đề xuất: chỉ cảnh báo năm đầu.)
2. **Bỏ sheet MB14 "Check các báo cáo trên phần mềm"** khi app có bảng này? (Em đề xuất: bỏ, Excel tổng hợp app xuất thay; sửa
   QT.09 mục 3.3 + 4 theo.)
3. **Lưu kết quả gợi ý lên app?** Phân hệ Soát xét hiện CHỈ ĐỌC, không lưu gì lên Supabase (anh chốt 25/10). GĐ 2 có hai cách:
   (a) chỉ hiện số cảnh báo trên máy đang mở thư mục — TP ở máy khác không thấy; (b) lưu **số đếm** cảnh báo từng mục (không lưu
   nội dung file khách) để TP thấy khi nghiệm thu. Em đề xuất (b).
4. **Công ty ngưng dịch vụ giữa năm 2026** (có `service_end` trong 2026): Savitax có lập BCTC năm 2026 cho họ không? Có thì đưa
   vào đợt, không thì loại.
5. **Công ty chỉ dùng Dịch vụ khác**: loại khỏi đợt (em đề xuất loại — không làm sổ sách).
6. Hạn 20/02 (tự kiểm) và 05/03 (nghiệm thu) anh thấy được chưa?

## 7. Ca hiếm phải xử lý

- **TT133 / TT200** khác số tài khoản (6422 ↔ 6424, 1386 ↔ 244, 3386 ↔ 344) — chữ hướng dẫn từng mục ghi cả hai.
- **Công ty mới thành lập 2026**: không có CĐPS năm trước → mục 2 tự `Không áp dụng`.
- **Đổi nhân viên phụ trách giữa đợt**: bảng gắn với CÔNG TY, không gắn người; người mới thấy luôn phần người cũ đã làm.
- **Kiêm nhiệm phòng**: quyền nghiệm thu theo `roomsWithRole` (chỉ phòng mình làm trưởng).
- **Bấm 2 lần / 2 người cùng sửa**: ghi từng mục (không ghi đè cả bảng) + khoá khi đã nghiệm thu.
- **Bản clone / bản HTML riêng**: module mới tách rời (route + tab + sql riêng); bản HTML riêng không có phần này (chỉ có Soát xét);
  không sửa 3 file `vaChu` thay chữ.
- **Giờ VN**: "năm tài chính" lấy theo kỳ, ngày nghiệm thu ghi giờ VN.

## 8. Bảng ví dụ (sẽ thành bộ kiểm khi anh duyệt)

| Công ty | Trạng thái 20 mục | Được nghiệm thu? | Tổng hợp phòng |
|---|---|---|---|
| A (thương mại) | 18 Đạt, 2 Không áp dụng (11, 17) | ✅ | |
| B (dịch vụ) | 15 Đạt, 3 Không áp dụng (9, 10, 11), 2 Đang xử lý (4, 15) | ❌ còn 2 mục | |
| C | 19 Đạt, 1 Không đạt (18, có ghi chú) | ❌ | |
| D | 20 Chưa kiểm | ❌ | |
| Phòng có A, B, C, D | | | Đã nghiệm thu 1/4 (25%); mục đã xong (Đạt + KAD) = 20+18+19+0 = 57/80 (71%) |
