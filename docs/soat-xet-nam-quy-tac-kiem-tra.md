# Soát xét năm → tab "Kiểm tra": toàn bộ quy tắc

Tài liệu để dò lại bằng tay trên file Excel/XML của khách từng phép kiểm app làm ở màn **Soát xét báo cáo → Soát xét năm → Kiểm tra**.
Viết theo mã nguồn bản đã sửa (B1–B23 đều bật) ở `lib/soatbaocao/boMay.js`, `docThuMuc.js`, `hoaDonNam.js`,
`components/phanTich/soatNamChung.js`, ngày 09/12/2026. Chỗ nào mã không rõ thì ghi **chưa rõ**.

Ký hiệu: **T** = số năm nay (cuối năm), **P** = số năm trước / đầu năm. "Ròng" = dư Nợ − dư Có.
"CĐPS" = bảng cân đối tài khoản (cân đối phát sinh). "Sổ" = sổ nhật ký chung; không có NKC thì sổ chi tiết + sổ quỹ + sổ TGNH gộp lại.

---

## Phần A. App nhận file nào là loại gì (chỗ hay sai nhất)

### A1. File nào được đọc

- Quét mọi thư mục con của thư mục năm. Chỉ đọc **.xml** và **Excel/CSV** (.xlsx .xls .xlsm .xlsb .ods .csv). Bỏ PDF, ảnh, file nén,
  file tạm `~$…`, file ẩn. Bỏ nguyên nhánh thư mục **Hợp đồng** (mua vào/bán ra, khác), **Giấy nộp tiền**, **Hình ảnh**. Tối đa 3.000 file/năm.
- **XML**: chỉ nhận hồ sơ thuế điện tử (có thẻ `HSoThueDTu`). Hóa đơn điện tử XML lẻ, thông báo của CQT → bỏ.
- **Năm của file lấy theo NỘI DUNG**, không theo thư mục: tờ khai theo kỳ khai; Excel theo chữ ở 25 dòng đầu ("Quý n/2026", "năm 2026",
  "31/12/2026", "từ ngày …/2026"); sổ, sao kê, bảng kê, bảng lương: năm xuất hiện nhiều nhất trong cột ngày (cần ≥ 5 lần).
  Không đoán được mới lấy năm của thư mục. → File năm 2025 để nhầm trong thư mục 2026 vẫn được tính vào năm 2025.

### A2. File XML

| Loại | Nhận khi | Lấy số gì |
|---|---|---|
| 05/QTT-TNCN | mã/tên tờ khai chứa "05/QTT" hoặc "quyết toán thuế thu nhập cá nhân" | mọi chỉ tiêu `ct..`; phụ lục: từng cá nhân |
| 05/KK-TNCN | "05/KK-TNCN" hoặc "khấu trừ thuế thu nhập cá nhân" | mọi chỉ tiêu |
| 03/TNDN | "03/TNDN" hoặc "quyết toán thuế thu nhập doanh nghiệp" | chỉ tiêu A1, B1, B8, B12, C4, D, E, G; phụ lục: chỉ tiêu [01] đầu tiên trong phụ lục (03-1A) |
| 01/GTGT | mã 842, hoặc tên có "GTGT", hoặc có cả `ct22` và `ct43` mà không có thẻ BCTC | mọi chỉ tiêu [22], [24], [25], [28], [34]–[43]… |
| BCTC | còn lại, nếu đọc được ≥ 5 chỉ tiêu có mã số | B01/B02/B03 theo tên thẻ cha (cdkt/candoi → BCĐKT; kqkd/kqhd → KQKD; lctt → LCTT) |

- Mỗi kỳ tờ khai chỉ dùng **một bản**: bản bổ sung lần cao nhất (không có bổ sung thì bản chính thức).
- BCTC XML: chế độ **TT133** nếu có mã 500, hoặc có mã 200 + 300 mà không có 270; còn lại TT200 (năm ≥ 2026 coi là TT99, mã như TT200) (B15).

### A3. Bảng kê hóa đơn Excel — tách riêng, đọc bằng bộ đọc của Soát kỳ, gom cả năm

Mỗi sheet Excel được thử đọc như bảng kê hóa đơn TRƯỚC. Nhận mẫu theo tên cột:

| Mẫu | Nhận khi có cột |
|---|---|
| Bảng kê **cổng** HĐĐT | "Trạng thái hóa đơn" hoặc "Kết quả kiểm tra" hoặc "Tổng tiền thanh toán" |
| Bảng kê **phần mềm** (kèm tờ khai) | "Mẫu số" hoặc "Ký hiệu" |
| Phần mềm **mẫu quản trị** / MISA | "Mặt hàng" hoặc "Tài khoản thuế"; hoặc chỉ "Số hóa đơn + Ngày" + MST/tên + tiền |

- **Chiều mua vào / bán ra**: file có cột MST người bán/người mua → so với **MST công ty** (công ty là người bán trên đa số dòng → bán ra).
  Không được thì: tên sheet ("MV", "Mua vào", "Đầu vào" / "BR", "Bán ra"), chữ trong tên cột ("người bán", "mua vào" ↔ "người mua",
  "bán ra", "doanh số bán", "doanh thu"), tên file ("…Mua vào - Chi tiết…", "HDTQMuaVao…", "…mau_quan_tri…"; từ 09/12/2026: tên file chỉ có MỘT trong hai chữ
  "BÁN RA" / "MUA VÀO" — vd "DANH SÁCH HÓA ĐƠN BÁN RA.xlsx" — thì lấy chiều đó; tên có cả hai như "Bảng kê MV-BR" thì không đoán).
  **Không xác định được chiều → bỏ cả bảng** (có cảnh báo nếu file nằm trong thư mục hóa đơn / bộ báo cáo).
- Tên file bắt đầu bằng **MST 10 số khác MST công ty** → bỏ ("mang MST công ty khác").
- Sheet "Bảng kê hóa đơn giảm thuế GTGT theo nghị quyết…" và sheet "Tờ khai thuế GTGT" trong file phần mềm → không phải bảng kê.
- **Gộp cả năm**: năm của một file = năm chiếm đa số hóa đơn trong file. Mỗi **tháng + chiều chỉ lấy một nguồn**: bảng kê cổng;
  tháng nào không có bảng kê cổng mới lấy bảng kê phần mềm. Bỏ hóa đơn trùng (khóa MST + ký hiệu + số; thiếu ký hiệu thì MST + số + ngày),
  bản nằm trong thư mục "2. HÓA ĐƠN" được giữ. Kết quả là một bảng "Bảng kê hóa đơn năm N (gộp)" nạp CUỐI CÙNG (đè mọi bảng kê khác).
- Mọi phép cộng thuế từ bảng kê **loại hóa đơn có trạng thái "hủy" / "bị thay thế"**.

### A4. Excel còn lại — nhận loại theo chữ ở 14 dòng đầu (đã bỏ dấu), từ khóa dài nhất thắng

| Loại (tên trên "Hồ sơ đã đọc") | Từ khóa tiêu đề |
|---|---|
| Bộ BCTC | bảng cân đối kế toán, báo cáo tình hình tài chính, kết quả hoạt động kinh doanh, báo cáo kết quả kinh doanh, lưu chuyển tiền tệ, mẫu số B01/B02/B03 |
| Bảng cân đối phát sinh (cdps) | cân đối phát sinh, cân đối số phát sinh, cân đối tài khoản, bảng cân đối tài khoản |
| Sổ nhật ký chung (nkc) | nhật ký chung |
| Sổ quỹ tiền mặt (quy) | sổ quỹ tiền mặt, chi tiết quỹ tiền mặt, sổ quỹ |
| Sổ tiền gửi ngân hàng (tgnh) | sổ tiền gửi ngân hàng, sổ tiền gửi, sổ chi tiết tiền gửi |
| Sổ chi tiết tài khoản (sct) | sổ chi tiết các tài khoản, sổ chi tiết tài khoản, sổ cái, sổ chi tiết |
| Tổng hợp công nợ phải thu (cn131) | công nợ phải thu, tổng hợp công nợ khách hàng, tổng hợp phải thu, công nợ khách hàng |
| Tổng hợp công nợ phải trả (cn331) | công nợ phải trả, tổng hợp công nợ nhà cung cấp, tổng hợp phải trả, phải trả người bán |
| Nhập – xuất – tồn (nxt) | nhập xuất tồn, tổng hợp tồn kho, báo cáo tồn kho |
| Giá thành (gt) | giá thành, bảng tính giá thành, tổng hợp chi phí sản xuất, chi phí theo công trình, lãi lỗ công trình |
| Bảng kê HĐ bán ra / mua vào (hdr/hdv) | hóa đơn bán ra / mua vào, hàng hóa dịch vụ bán ra / mua vào (chỉ khi A3 không đọc được) |
| Bảng lương (luong) | bảng lương, bảng thanh toán (tiền) lương, bảng tính thuế TNCN, bảng tổng hợp thu nhập, thu nhập cá nhân, bảng kê thu nhập |
| Sao kê ngân hàng (sk) | sao kê, sao kê tài khoản / giao dịch, account statement, lịch sử giao dịch, chi tiết giao dịch, transaction history… |
| Tờ khai Excel (01/GTGT, 05/KK, 05/QTT, 03/TNDN) | tờ khai thuế giá trị gia tăng / mẫu số 01 GTGT; tờ khai khấu trừ thuế TNCN; tờ khai quyết toán thuế TNCN; tờ khai quyết toán thuế TNDN |

Luật phân xử:
- Vừa "sổ chi tiết" vừa từ khóa sổ quỹ/tiền gửi → sổ quỹ / sổ TGNH. Vừa "phải thu" vừa "phải trả" → chữ nào đứng trước thắng.
  Vừa từ khóa BCTC vừa CĐPS → CĐPS.
- **Sao kê không cần tiêu đề**: 60 dòng đầu có "số dư/balance" VÀ ("ghi nợ/ghi có/debit/credit/tiền vào/tiền ra/rút ra/gửi vào")
  mà KHÔNG có "TK đối ứng / số hiệu TK" → sao kê (điểm 20, thắng mọi từ khóa tiêu đề ngắn hơn 20 ký tự như "sổ quỹ", "sổ chi tiết").
- 60 dòng đầu có "MST/tên người bán" + "số hóa đơn/ký hiệu" → bảng kê mua vào; "người mua" → bán ra.
- **Không có tiêu đề**: ≥ 8 dòng có mã TK (≥ 3 chữ số) kèm ≥ 6 ô số **và** sheet có ≥ 3 tên tài khoản chuẩn (tiền mặt, phải thu của
  khách hàng, phải trả người bán, giá vốn hàng bán…) → CĐPS (B18). Không thì: hàng tiêu đề cột khớp ≥ 4 cột của NKC/quỹ/TGNH/
  công nợ/NXT/giá thành/bảng kê → loại đó; ≥ 8 dòng có mã số 2–3 chữ số → BCTC; còn lại "Chưa nhận diện" (bỏ).

Cách đọc từng loại (để dò số):
- **BCTC Excel**: cột mã số = cột tiêu đề "Mã số"; không có thì ô 2–3 chữ số đầu dòng. **Số đầu tiên sau mã số = T (cuối năm / năm nay),
  số thứ hai = P (đầu năm / năm trước)**; ô thuyết minh dạng "V.1", "(1)" bị bỏ qua. Dòng "Đơn vị tính: nghìn đồng / triệu đồng" → nhân
  về đồng (B6). Chế độ TT133/TT200 như A2.
- **CĐPS**: TK = ô số đầu tiên ≥ 3 chữ số; 6 cột tiền lấy theo hàng tiêu đề "Nợ | Có" lặp 3 lần (đầu kỳ, phát sinh, cuối kỳ) (B17);
  không có hàng đó thì 6 số cuối dòng. Bỏ dòng "Tổng cộng / Cộng" (B20). TK trùng số chỉ lấy dòng đầu.
  Hỏi số một TK mà bảng không có dòng đó → **cộng các TK con cấp gần nhất** (vd hỏi 3331 mà chỉ có 33311, 33312 → cộng hai dòng).
- **Sổ (NKC/sổ chi tiết)**: cột ngày ghi sổ (không có thì ngày chứng từ), số CT, diễn giải, TK, TK đối ứng, PS Nợ, PS Có; hoặc cặp
  "TK Nợ / TK Có / Số tiền". Bỏ dòng số dư đầu, cộng phát sinh, lũy kế, chuyển trang.
- **Sổ quỹ / TGNH**: cột Thu (gửi vào) / Chi (rút ra) / Tồn, TK đối ứng; TK mặc định 111 / 112.
- **Công nợ 131/331**: cột mã, tên, 6 cột dư đầu – phát sinh – dư cuối. **Sổ CHI TIẾT công nợ** (có cột chứng từ / diễn giải / đối ứng /
  ngày hạch toán) **bị bỏ** (B21) — chỉ dùng bảng tổng hợp theo đối tượng.
- **NXT**: 8 cột SL/giá trị đầu – nhập – xuất – cuối. **Giá thành**: dở dang đầu, NVL, nhân công, máy thi công, SXC, dở dang cuối, giá thành.
- **Bảng lương**: mã NV, họ tên, MST, tháng, tổng thu nhập, miễn thuế, TNCT, BH bắt buộc NLĐ, số NPT, thuế TNCN đã khấu trừ, loại HĐ.
  Mẫu lương Savitax (Mau_HDLD_…_BangLuong): BH NLĐ lấy cột **"Khấu trừ vào lương → Tổng BH"** khi không có cột BH NLĐ khác (B23).
- **Tờ khai GTGT xuất Excel** (sheet "TỜ KHAI THUẾ GTGT") mà không đọc được kỳ ("Kỳ ?") → **không tính**, đối chiếu theo tờ khai XML (B22).
  Trước đây nó được cộng như một kỳ riêng, trùng XML cùng kỳ → thuế đầu ra / đầu vào cả năm cộng đôi.
- **Tờ khai Excel**: lấy số ngay sau ô "[mã]".

### A5. Nhiều file cùng loại trong một năm — FILE ĐỌC SAU ĐÈ FILE ĐỌC TRƯỚC

- **Chỉ giữ một bảng**: CĐPS, sổ NKC, sổ quỹ, sổ TGNH, công nợ 131, công nợ 331, NXT, giá thành. Có 4 file CĐPS quý thì chỉ còn 1.
- Gộp: sổ chi tiết (thay theo TK), bảng lương (thay theo tháng), sao kê (theo số tài khoản), BCTC (chỉ tiêu trùng thì file sau thắng),
  tờ khai (mọi kỳ, mỗi kỳ dùng bản cuối). Thứ tự đọc: file trong một thư mục rồi tới thư mục con xếp theo tên.

### A6. Những thứ app KHÔNG có (phép kiểm phụ thuộc thì không bao giờ chạy)

- **Loại hình luôn là "thương mại"** (màn này không cho chọn) → các phép riêng sản xuất / xây dựng / dịch vụ / nhà hàng không chạy.
- Không có ô nhập số bổ sung: **quỹ lương đóng BH (C12), vốn điều lệ, thuế TNDN theo QT nhập tay, thuế TNCN tờ khai nhập tay,
  tiền mặt TK111 nhập tay, dự phòng phải thu, ngày khóa sổ, ý kiến kiểm toán**. Các phép dùng các số này ghi "(không chạy)" bên dưới.
- Kỳ soát mặc định **cả năm**. ⚠ Chưa rõ: nếu file đầu tiên nạp cho năm có dòng "Quý n/năm" thì kỳ soát có thể bị đặt thành quý đó
  (ảnh hưởng phép "chứng từ ngoài kỳ" và các phép theo tháng).

---

## Phần B. Màn hình xếp vào nhóm như thế nào

- **Phép đối chiếu** (bảng bên trái, có "Số cần soát / Số đối chiếu / Chênh lệch / Kết quả") xếp nhóm theo tên nhóm gốc (dòng chữ nhỏ dưới tên):
  "cân đối phát sinh" → Cân đối phát sinh; "tiền mặt / tiền gửi / ngân hàng / sao kê" → Tiền, ngân hàng; "công nợ / tồn kho / giá thành /
  sổ␣" (không có "tờ khai") → Sổ sách, chứng từ; "GTGT" → Thuế GTGT; "TNCN / lương, bảo hiểm" → TNCN; "TNDN" → Thuế TNDN; còn lại →
  Đối chiếu chéo. Phép cân đối BCTC → Cân đối BCTC.
- **Phát hiện** (thẻ bên phải) xếp theo loại app gắn. Phép đối chiếu nào **có chênh lệch** cũng sinh thêm một phát hiện "Lệch <tên phép>"
  — nhưng nhóm của phát hiện này đặt theo luật khác: nhóm gốc bắt đầu "BCTC" → Cân đối BCTC; chứa "TNCN/Lương" hoặc tên bắt đầu "BH" →
  TNCN; "TNDN" → Thuế TNDN; "Liên kết năm" → Đối chiếu chéo; **còn lại (sổ ↔ tờ khai GTGT, CĐPS ↔ sổ, tiền, công nợ, kho, giá thành)
  → Đối chiếu chéo**.
- Kết quả: **Khớp** / **Lệch làm tròn** / **Có chênh lệch**. Phép thiếu số (một trong hai vế không có) **không hiện**.
- Các dòng "Giao thoa chính sách", "Năm đầu áp dụng", "Chọn sai chế độ kế toán" không thuộc tab Kiểm tra.
- ⚠ **Gợi ý nguyên nhân** (cột cuối các bảng dưới) app CÓ tính cho từng phép lệch nhưng **màn hình hiện chưa hiển thị**. Thẻ phát hiện
  chỉ hiện "Hướng xử lý" + "Căn cứ" + danh sách chứng từ.

Gợi ý nguyên nhân chung (app tự dò trên danh sách chứng từ của tài khoản liên quan), dùng cho mọi phép ghi "dò chứng từ":
chênh ≤ max(1.000đ; 0,01%) → làm tròn · một chứng từ bằng đúng số chênh · chứng từ bằng ½ số chênh (ghi ngược Nợ/Có) · chứng từ ghi
trùng · tổ hợp 2 chứng từ bằng số chênh · số chênh chia hết cho 9 và có chứng từ đảo 2 chữ số liền nhau · chứng từ ×9/×99/×999 (thừa/thiếu
số 0) · chênh dồn ở một tháng / hai tháng liền nhau bù trừ nhau (lệch kỳ).

---

## Phần C. Phép đối chiếu (bảng trái) — theo nhóm

### C1. Cân đối BCTC — 16 phép (mỗi phép chạy cho T và P; P hiện chữ "(đầu năm)" kể cả phép KQKD, thực chất là "năm trước")

Chỉ dùng số **có trong file BCTC** (không tự suy). **Khớp**: |chênh| ≤ 1đ · **Làm tròn**: ≤ 0,1% số lớn hơn · còn lại **Có chênh lệch**.
Mã TT133 khác TT200 ghi trong ngoặc.

| Mã | Phép kiểm | Số cần soát | Số đối chiếu | Chạy khi |
|---|---|---|---|---|
| B1 | TSNH + TSDH = Tổng tài sản | mã 100 + 200 | mã 270 | TT200/TT99, có đủ 3 mã |
| B2 | Nợ phải trả + Vốn chủ = Tổng nguồn vốn | mã 300 + 400 | mã 440 (TT133: 500) | có đủ mã |
| B3 | Tổng tài sản = Tổng nguồn vốn | mã 270 (TT133: 200) | mã 440 (500) | |
| B4 | Chi tiết TSNH cộng đúng tổng | 110 + 120 + 130 + 140 + 150 | mã 100 | TT200/TT99 |
| B5 | Nợ ngắn hạn + Nợ dài hạn = Nợ phải trả | 310 + 330 | 300 | TT200/TT99 |
| K1 | Doanh thu − Giảm trừ = Doanh thu thuần | KQKD 01 − 02 | 10 | có mã 01 |
| K2 | Doanh thu thuần − Giá vốn = Lợi nhuận gộp | 10 − 11 | 20 | |
| K3 | LN gộp + DTTC − CPTC − CPBH − CPQL = LN thuần HĐKD | 20 + 21 − 22 − 25 − 26 (TT133: −24) | 30 | |
| K4 | Thu nhập khác − Chi phí khác = LN khác | 31 − 32 | 40 | có 31 hoặc 32 |
| K5 | LN thuần HĐKD + LN khác = LN trước thuế | 30 + 40 | 50 | |
| K6 | LN trước thuế − Thuế TNDN = LN sau thuế | 50 − (51 + 52) (TT133: 51) | 60 | |
| L1 | CFO + CFI + CFF = Lưu chuyển tiền thuần | LCTT 20 + 30 + 40 | LCTT 50 | có LCTT |
| L2 | Tiền đầu kỳ + Lưu chuyển thuần = Tiền cuối kỳ (chưa tính CL tỷ giá) | LCTT 60 + 50 | LCTT 70 | chỉ T |
| X1 | Tiền cuối kỳ LCTT = Tiền trên BCĐKT cuối kỳ | LCTT 70 | BCĐKT 110 (T) | chỉ T |
| X2 | Tiền đầu kỳ LCTT = Tiền trên BCĐKT đầu năm | LCTT 60 | BCĐKT 110 (P) | chỉ T |
| X3 | Biến động LN chưa phân phối ≈ LNST trong kỳ | mã 421 (TT133: 417) T − P | KQKD 60 | chỉ T |

⚠ X3 chỉ là cảnh báo: lệch vẫn hiện chữ **"Khớp"** và chênh "0" trên màn hình (lỗi hiển thị — mã gán trạng thái "note"); phải tự trừ.
Gợi ý cho mọi phép C1: không có (chỉ có phát hiện "Lệch cân đối" ở Phần D).

### C2. Cân đối phát sinh — 11 phép "BCTC ↔ Bảng cân đối phát sinh"

Chạy khi có **CĐPS và BCTC** (chỉ tiêu đó có số T). Số đối chiếu luôn = **BCTC cột T**. **Khớp** ≤ 1đ · **Làm tròn** ≤ max(1.000đ; 0,05% số BCTC).
Nhãn hiện mã TT200 kể cả khi BCTC theo TT133.

| Phép kiểm | Số cần soát (CĐPS cuối kỳ) | BCTC | Gợi ý nguyên nhân |
|---|---|---|---|
| Tiền và tương đương tiền (110) | ròng 111 + 112 + 113 | 110 | dư 1281; dư 113; dư Có 112 (thấu chi) |
| Phải thu khách hàng (131) | dư Nợ 131 | 131 | tổng dư Có chi tiết 131 chưa tách lưỡng tính; dự phòng 2293 |
| Trả trước cho người bán (132) | dư Nợ 331 | 132 | dư Nợ chi tiết 331 bị bù trừ |
| Hàng tồn kho (140) | ròng 151 → 158 | 140 | dự phòng 2294; dư Có 154 |
| Tài sản cố định (220) | ròng 211 + 212 + 213 + 214 | 220 (TT133: 150) | BĐS đầu tư 217/2147; XDCB 241 |
| Phải trả người bán (311) | dư Có 331 | 311 | dư Nợ chi tiết 331 bị bù trừ |
| Người mua trả tiền trước (312) | dư Có 131 | 312 | dư Có chi tiết 131; DT chưa thực hiện 3387 |
| Vốn góp của chủ sở hữu (411) | dư Có 4111 (không có thì 411) | 411 | — |
| LN sau thuế chưa phân phối (421) | dư Có ròng 421 | 421 (TT133: 417) | chia lợi nhuận / trích quỹ (PS Nợ 421 không đối ứng 911); dò chứng từ 421 |
| Doanh thu bán hàng (01) | PS Có 511 − PS Có 511 đối ứng 911 trên sổ (không có sổ: PS Có 511) | KQKD 01 | PS 521; dò chứng từ Có 511 |
| Giá vốn hàng bán (11) | PS Nợ 632 − PS Nợ 632 đối ứng 911 trên sổ (không có sổ: PS Nợ 632) | KQKD 11 | hoàn nhập dự phòng ghi giảm 632; dò chứng từ Nợ 632 |

Lưu ý: số CĐPS lấy dư Nợ / dư Có **của dòng tổng TK** (CĐPS in ròng thì không tách được lưỡng tính → 4 dòng 131/132/311/312 hay lệch).

### C3. Sổ sách, chứng từ

Dung sai các phép C3a–C3d: **Khớp** ≤ 1đ · **Làm tròn** ≤ max(1.000đ; 0,05% số đối chiếu). C3e dung sai khác (ghi ở dưới).

**C3a. CĐPS ↔ sổ** (nhóm gốc "CĐPS ↔ Sổ nhật ký chung" hoặc "CĐPS ↔ Sổ chi tiết/quỹ/TGNH"). Chạy khi có CĐPS + sổ.
CHỈ HIỆN TK CÓ LỆCH > 1đ.

| Phép kiểm | Số cần soát | Số đối chiếu | Gợi ý |
|---|---|---|---|
| TK xxx <tên> – PS Nợ | Σ PS Nợ của TK trên sổ (đúng số hiệu TK) | PS Nợ TK đó trên CĐPS | bút toán kết chuyển 911; dò chứng từ |
| TK xxx <tên> – PS Có | Σ PS Có trên sổ | PS Có CĐPS | như trên |
| TK xxx – có trên sổ, không có trên CĐPS | PS Nợ sổ | 0 (luôn "Có chênh lệch") | CĐPS lọc thiếu TK, hoặc sổ dùng TK chi tiết khác CĐPS |

TK được so: có sổ NKC → mọi TK cấp cuối trên CĐPS + mọi TK có trên sổ (TK có trên CĐPS mà sổ không có phát sinh cũng bị báo); chỉ có sổ chi tiết
→ chỉ TK có trên sổ.

**C3b. Công nợ** (nhóm gốc "Công nợ 131" / "Công nợ 331"). Chạy khi có bảng tổng hợp công nợ + CĐPS có TK đó. 12 phép:
"Phải thu khách hàng – Dư Nợ đầu kỳ / Dư Có đầu kỳ / PS Nợ / PS Có / Dư Nợ cuối kỳ / Dư Có cuối kỳ" và tương tự "Phải trả người bán – …".
Số cần soát = **cộng cột đó của mọi dòng** bảng tổng hợp; số đối chiếu = cột đó của TK 131 / 331 trên CĐPS.
Gợi ý: số ròng (dư Nợ − dư Có) khớp mà từng bên lệch → CĐPS in số dư ròng chưa tách lưỡng tính; dò chứng từ 131/331.

**C3c. Hàng tồn kho** (nhóm gốc "Hàng tồn kho"). Chạy khi có NXT + CĐPS. Dòng NXT xếp vào TK theo cột TK (3 số đầu); không có cột TK thì
theo tên kho / tên hàng: "thành phẩm" → 155, "nguyên/vật liệu/NVL" → 152, "công cụ/dụng cụ" → 153, còn lại **156**.

| Phép kiểm | Số cần soát (Σ NXT) | Số đối chiếu |
|---|---|---|
| TK xxx – Tồn đầu: NXT ↔ CĐPS | giá trị tồn đầu | ròng đầu kỳ TK |
| TK xxx – Nhập: NXT ↔ CĐPS | giá trị nhập | PS Nợ TK |
| TK xxx – Xuất: NXT ↔ CĐPS | giá trị xuất | PS Có TK |
| TK xxx – Tồn cuối: NXT ↔ CĐPS | giá trị tồn cuối | ròng cuối kỳ TK |
| Giá trị xuất kho 156 (NXT) ↔ giá vốn Nợ 632/Có 156 | giá trị xuất của nhóm 156 | Σ Nợ 632 đối ứng Có 156 trên sổ (cần sổ) |

Gợi ý: hàng gửi bán 157 / đi đường 151; xuất kho 156 không vào giá vốn (đối ứng khác 632); dò chứng từ.

**C3d. Giá thành** (nhóm gốc "Giá thành"). Chạy khi có bảng giá thành + CĐPS có 154.
- "Dở dang cuối kỳ: bảng giá thành ↔ dư 154": Σ dở dang cuối ↔ ròng cuối 154. Gợi ý: đối tượng bảng giá thành không cân (đầu + chi phí − cuối − Z ≠ 0).
- "Dở dang đầu kỳ: bảng giá thành ↔ dư đầu 154": Σ dở dang đầu ↔ ròng đầu 154.
- "Tổng giá thành ↔ PS Có 154": Σ giá thành ↔ Σ PS Có 154 trên sổ (cần sổ). Gợi ý: phế liệu / hàng hỏng ghi giảm 154 (đối ứng khác 155, 632).

**C3e. Lương, bảo hiểm – sổ ↔ BCTC** (về TNCN nhưng màn hình xếp vào Sổ sách vì nhóm gốc có chữ "sổ").
Dung sai: **Khớp** ≤ 1.000đ · **Làm tròn** ≤ max(5.000đ; 0,05%).

| Phép kiểm | Số cần soát | Số đối chiếu | Chạy khi | Gợi ý |
|---|---|---|---|---|
| Phải trả người lao động: BCTC (314) ↔ dư Có 334 | BCTC mã 314 | max(0; dư Có − dư Nợ 334 cuối) | CĐPS có 334 + BCTC có 314 | dư Nợ chi tiết 334 bị bù trừ |
| BH khấu trừ NLĐ: bảng lương ↔ PS Nợ 334 đối ứng 338 | Σ cột BH bắt buộc NLĐ (năm đang soát) | Σ Nợ 334 / Có 338x trên sổ | bảng lương + sổ | lệch theo tháng |
| BH, KPCĐ doanh nghiệp đóng ≈ x% quỹ lương đóng BH… | Σ PS Có 3382/3383/3384/3386 trên sổ, đối ứng KHÁC 334 | (Σ BH NLĐ ÷ 10,5%) × tỷ lệ DN đóng bình quân các tháng (từ 07/2025: 23,5%) | bảng lương + sổ | DN áp TNLĐ-BNN 0,3% hoặc không đóng KPCĐ |

### C4. Tiền, ngân hàng — 5 phép (nhóm gốc "Tiền mặt, tiền gửi")

Chạy khi có CĐPS + sổ tương ứng. **Khớp** ≤ 1đ · **Làm tròn** ≤ max(1.000đ; 0,05%). Gợi ý: dò chứng từ trên sổ quỹ / sổ TGNH.

| Phép kiểm | Số cần soát | Số đối chiếu | Cần |
|---|---|---|---|
| Phát sinh thu – Sổ quỹ ↔ PS Nợ 111 | Σ cột thu sổ quỹ | PS Nợ 111 CĐPS | sổ quỹ |
| Phát sinh chi – Sổ quỹ ↔ PS Có 111 | Σ cột chi sổ quỹ | PS Có 111 CĐPS | sổ quỹ |
| Tiền gửi vào – Sổ TGNH ↔ PS Nợ 112 | Σ gửi vào sổ TGNH | PS Nợ 112 CĐPS | sổ TGNH |
| Rút ra – Sổ TGNH ↔ PS Có 112 | Σ rút ra sổ TGNH | PS Có 112 CĐPS | sổ TGNH |
| Rút tiền gửi về quỹ ↔ phiếu thu từ ngân hàng | Σ chi sổ TGNH có TK đối ứng 111x | Σ thu sổ quỹ có TK đối ứng 112x | cả hai sổ |

Sao kê ngân hàng KHÔNG có phép đối chiếu dạng bảng — chỉ có phát hiện (D4).

### C5. Thuế GTGT — 5 phép (nhóm gốc "Sổ ↔ Tờ khai GTGT")

Chạy khi có **tờ khai 01/GTGT và sổ** (cả hai phép bảng kê cũng cần sổ). Tờ khai: mỗi kỳ bản cuối; tháng của sổ = **ngày ghi sổ**.

Ba phép sổ ↔ tờ khai — so **từng kỳ khai**: kỳ nào lệch > 1.000đ thì hiện một dòng riêng "… kỳ Q1/2026: sổ ↔ tờ khai [..]" (luôn "Có chênh
lệch"); không kỳ nào lệch thì hiện một dòng tổng "…: tổng các kỳ sổ ↔ tờ khai [..]" (Khớp ≤ 1đ, Làm tròn ≤ max(1.000đ; 0,05%)).

| Phép kiểm | Số cần soát (sổ, tháng thuộc kỳ) | Số đối chiếu (tờ khai) | Gợi ý |
|---|---|---|---|
| Thuế GTGT đầu ra … sổ ↔ tờ khai [35] | PS Có 3331x, bỏ đối ứng 1331 | [35] (không có thì [28]) | HĐ bán ra có trên bảng kê mà không có trên sổ; HĐ kê khai kỳ này ghi sổ kỳ khác; dò chứng từ |
| Thuế GTGT đầu vào … sổ ↔ tờ khai [24] | PS Nợ 133x (cả 1331 + 1332) | [24] | như trên, phía mua vào |
| Doanh thu … sổ ↔ tờ khai [34] | PS Có 511, bỏ đối ứng 911 | [34] | như trên |

| Phép kiểm | Số cần soát | Số đối chiếu | Chạy khi | Gợi ý |
|---|---|---|---|---|
| Thuế đầu ra: bảng kê HĐ ↔ tờ khai | Σ thuế HĐ bán ra (bỏ hủy/bị thay thế), theo tháng ngày lập, chỉ các kỳ có tờ khai | Σ [35] (không có thì [28]) các kỳ | có bảng kê bán ra | lệch theo tháng; dò từng HĐ |
| Thuế đầu vào: bảng kê HĐ ↔ tờ khai | Σ thuế HĐ mua vào, như trên | Σ [24] | có bảng kê mua vào, **mọi** tờ khai có [24] (B14) | như trên |

Ghép HĐ ↔ sổ (dùng cho gợi ý và phát hiện D5): bút toán thuế (Có 3331 / Nợ 1331) có số HĐ trong cột HĐ hoặc diễn giải "HĐ số N" và tiền thuế
lệch ≤ max(2đ; 0,1%); không có số HĐ thì cùng tiền thuế (±1đ) và cách ngày lập ≤ 31 ngày.

### C6. Thuế TNDN — tối đa 5 phép

| Nhóm gốc · Phép kiểm | Số cần soát | Số đối chiếu | Khớp | Chạy khi | Gợi ý |
|---|---|---|---|---|---|
| Thuế TNDN, BHXH · Thuế TNDN: PS Có 3334 ↔ PS Nợ 8211 | PS Có 3334 CĐPS | PS Nợ 8211 (không có thì 821) CĐPS | ≤ 1đ; làm tròn ≤ max(1.000đ; 0,05%) | CĐPS có cả hai TK | dò chứng từ 3334/821 |
| Quyết toán TNDN 03/TNDN · Lợi nhuận kế toán trước thuế: tờ khai [A1] ↔ BCTC (50) | [A1] | KQKD 50 | ≤ 1.000đ; làm tròn ≤ max(5.000đ; 0,05%) | có 03/TNDN của năm | BCTC sửa sau khi nộp QT |
| · Doanh thu: phụ lục 03-1A [01] ↔ BCTC (01) | phụ lục 03-1A [01] | KQKD 01 | như trên | | — |
| · Thuế TNDN phải nộp [D] ↔ chi phí thuế TNDN trên BCTC (51+52) | [D] | KQKD 51+52 (TT133: 51) | như trên | | chênh ÷ thuế suất = thu nhập tính thuế lệch; thuế hoãn lại / thuế năm trước ghi 8211 năm nay |
| · Thuế TNDN phải nộp [D] ↔ PS Có 3334 | [D] | PS Có 3334 (CĐPS; không có thì sổ), chỉ khi > 0 | như trên | | như trên |

(không chạy) 3 phép "BHXH / BHYT / BHTN: PS Có 338x ↔ quỹ lương đóng BH × 25,5% / 4,5% / 2%" — cần quỹ lương C12 nhập tay.

### C7. TNCN, bảo hiểm — 9 phép (nhóm gốc "Thuế TNCN – bảng lương, sổ, tờ khai")

**Khớp** ≤ 1.000đ · **Làm tròn** ≤ max(5.000đ; 0,05%). Bảng lương chỉ lấy các tháng của năm đang soát; 05/KK chỉ tờ khai của năm, mỗi kỳ bản cuối.
**Chỉ tiêu 05/KK** (B2): mẫu TT80 (có [16] [21] [29]) → thu nhập chịu thuế = **[21]**, thuế đã khấu trừ = **[29]**; mẫu TT156 (có [33] hoặc [34])
→ **[26]**, **[32]**; không rõ mẫu → app tự đoán bộ ba chỉ tiêu [a] = [a+1] + [a+2] (**chưa rõ**, dò tay kỹ).
**Chỉ tiêu 05/QTT**: app tự đoán bằng quan hệ cộng [a] = [a+1] + [a+2]: số lớn nhất là thu nhập chịu thuế, bộ nhỏ nhất < 45% thu nhập là thuế
(mã chỉ tiêu hiện trong tên phép) — **chưa rõ**, nên đối chiếu lại đúng mã trên tờ khai.

| Phép kiểm | Số cần soát | Số đối chiếu | Chạy khi |
|---|---|---|---|
| Thuế TNCN khấu trừ: bảng lương ↔ PS Có 3335 (theo tháng) | Σ thuế đã khấu trừ trên bảng lương các tháng trong kỳ | Σ PS Có 3335 trên sổ cùng các tháng | bảng lương + sổ |
| Thuế TNCN: Σ tờ khai 05/KK (n kỳ) ↔ PS Có 3335 | Σ thuế đã khấu trừ 05/KK | PS Có 3335 trên sổ các tháng thuộc kỳ khai (không có sổ: PS Có 3335 CĐPS cả năm) | 05/KK + (sổ hoặc CĐPS) |
| Thuế TNCN: Σ tờ khai 05/KK ↔ bảng lương | như trên | Σ thuế bảng lương các tháng thuộc kỳ khai | 05/KK + bảng lương |
| Thu nhập chịu thuế: Σ tờ khai 05/KK ↔ bảng lương | Σ thu nhập chịu thuế 05/KK | Σ TNCT bảng lương (cột TNCT; không có thì tổng thu nhập − miễn thuế), cả vãng lai | 05/KK + bảng lương |
| Thu nhập chịu thuế: Σ tờ khai 05/KK ↔ PS Có 334 (trừ khoản miễn thuế, cộng thu nhập vãng lai) | như trên | PS Có 334 trên sổ các tháng thuộc kỳ + (nếu có bảng lương) TNCT của người vãng lai − khoản miễn thuế của người còn lại | 05/KK + sổ |
| Thuế đã khấu trừ: quyết toán 05/QTT [x] ↔ Σ tờ khai 05/KK | thuế trên QT | Σ thuế 05/KK | QT + 05/KK |
| Thu nhập chịu thuế: quyết toán [x] ↔ Σ tờ khai 05/KK | TNCT trên QT | Σ TNCT 05/KK | QT + 05/KK |
| Thu nhập chịu thuế: quyết toán ↔ bảng lương cả năm | TNCT trên QT | Σ TNCT bảng lương cả năm | QT + bảng lương |
| Thuế đã khấu trừ: quyết toán ↔ PS Có 3335 cả năm | thuế trên QT | PS Có 3335 CĐPS (không có thì sổ) | QT + (CĐPS hoặc sổ) |

Người "vãng lai" = cột loại HĐ chứa: vãng lai, thời vụ, dưới 3 tháng, cộng tác viên/CTV, khoán việc, thử việc, dịch vụ cá nhân.
Gợi ý: các phép có kỳ chỉ ra kỳ lệch / hai kỳ lệch bù nhau; phép 334 thêm "do khoản miễn thuế (ăn ca, làm thêm giờ…)".

### C8. Đối chiếu chéo, liên kết năm (nhóm gốc "Liên kết năm N−1 → N")

Chạy khi trong cùng lượt đọc có dữ liệu **năm trước**. **Khớp** ≤ 1đ · **Làm tròn** ≤ 1.000đ.

| Phép kiểm | Số cần soát | Số đối chiếu | Gợi ý |
|---|---|---|---|
| <Tên chỉ tiêu> (<mã>): số đầu năm ↔ BCTC N−1 (mọi chỉ tiêu BCĐKT không phải dòng tổng: 110, 120, 130, 131, 132, 140, 150, 220, 240, 311, 312, 313, 314, 320, 338, 411, 421 — mã TT133 tương ứng) | BCTC năm N cột P | BCTC năm N−1 cột T | BCTC năm trước sửa sau khi nộp; năm 2026 chuyển TT200 → TT99 |
| <Tên chỉ tiêu> (<mã>): năm trước ↔ BCTC N−1 (KQKD: 01, 02, 11, 21, 22, 23, 25, 26, 31, 32, 51+52) | BCTC năm N cột "năm trước" | BCTC N−1 cột "năm nay" | số năm trước được trình bày lại (VAS 29) |
| CĐPS: dư đầu kỳ N ↔ dư cuối kỳ N−1 (k tài khoản) | **tổng |lệch|** của mọi TK loại 1–4, số hiệu ≤ 4 chữ số, trừ 421x: ròng đầu năm N so ròng cuối N−1 (TK năm trước không có → 0) | 0 | danh sách TK lệch |
| LN chưa phân phối: dư đầu 4211 + 4212 năm nay ↔ dư cuối 4211 + 4212 năm trước | ròng đầu 4211+4212 năm N (đúng số hiệu) | ròng cuối năm N−1 | kết chuyển 4212 → 4211 sai |
| Thuế GTGT còn được khấu trừ: [22] <kỳ đầu năm N> ↔ [43] <kỳ cuối năm N−1> | [22] tờ khai đầu tiên năm N | [43] tờ khai cuối năm N−1 (thiếu chỉ tiêu → 0) | tờ khai cuối năm trước đã bổ sung |

Nhóm Đối chiếu chéo còn chứa các phát hiện "Lệch …" sinh từ phép C3, C4, C5 có chênh lệch (Phần B).

### C9. Tài chính, doanh thu — không có phép đối chiếu, chỉ có phát hiện (D9).

---

## Phần D. Phát hiện (thẻ bên phải) — theo nhóm

Cột "Báo khi" là điều kiện app tự kiểm. Mọi phát hiện cần file ghi ở cột cuối; thiếu file thì không xét.

### D1. Cân đối BCTC

| Phát hiện | Báo khi | Cần |
|---|---|---|
| Lệch cân đối: <tên phép> (kỳ này / kỳ trước) | phép C1 nào "Có chênh lệch" | BCTC |
| Số dư âm: <chỉ tiêu> | cuối năm < 0 ở: 110, 130, 140, 220, 270, 311, 312 | BCTC |
| Lệch <tên phép> | phép C2 nào "Có chênh lệch" | BCTC + CĐPS |

### D2. Cân đối phát sinh (luật tài khoản trên CĐPS — cần CĐPS; "≠" nghĩa là lệch > 1đ)

| Phát hiện | Báo khi |
|---|---|
| CĐPS không cân: Số dư đầu kỳ / Số phát sinh / Số dư cuối kỳ | trên TK gốc (không có TK cha trên bảng): Σ cột Nợ ≠ Σ cột Có |
| n tài khoản có số dư cuối không khớp số dư đầu + phát sinh | (dư Nợ cuối − dư Có cuối) ≠ (dư Nợ đầu − dư Có đầu + PS Nợ − PS Có), từng dòng |
| Tài khoản cấp 1 khác tổng tài khoản cấp 2 | TK cha ≠ Σ TK con trực tiếp (theo số dư ròng cuối, PS Nợ, PS Có) |
| TK <xxx> có số dư Có cuối kỳ | dư Có > 1đ ở 111, 112, 113, 121, 128, 136, 141, 151, 1331, 1332, 152–158, 211–217, 241, 221, 222, 228, 242, 244 |
| TK <xxx> có số dư Nợ cuối kỳ | dư Nợ > 1đ ở 214, 229, 334, 335, 341, 343, 344, 347, 352, 353, 356, 3382–3387, 411 |
| Tài khoản doanh thu, chi phí chưa kết chuyển hết cuối kỳ | còn dư ở 511, 515, 521, 611, 621–632, 635, 641, 642, 711, 811, 821, 911 |
| Hao mòn lũy kế vượt nguyên giá | dư Có 214 > dư Nợ 211 + 213 + 217 |
| Có TSCĐ nhưng không trích khấu hao trong kỳ | dư Nợ 211 > 0, có TK 214, PS Có 214 = 0 |
| Thuế GTGT đầu ra (33311) dư Nợ | dư Nợ 33311 (không có thì 3331) > 1đ |
| Đồng thời còn thuế GTGT được khấu trừ và còn thuế đầu ra phải nộp | dư Nợ 1331 > 1 và dư Có 33311 > 1 |
| Dư đầu 1331 lệch chỉ tiêu [22] tờ khai kỳ đầu năm | dư Nợ đầu 1331 ≠ [22] tờ khai đầu năm (lệch > max(1đ; 0,1%)) — cần tờ khai |
| Dư cuối 1331 lệch chỉ tiêu [43] tờ khai kỳ cuối | dư Nợ cuối 1331 ≠ [43] tờ khai cuối năm |
| Thuế GTGT đầu vào trên sổ lệch tờ khai | PS Nợ 1331 ≠ Σ [24] mọi kỳ (kỳ nào thiếu [24] thì không xét — B14) |
| Thuế GTGT đầu ra trên sổ lệch tờ khai | PS Có 33311 ≠ Σ [35] (không có thì [28]) |
| Thuế GTGT còn phải nộp trên sổ lệch tờ khai kỳ cuối | dư Có 33311 ≠ [40] kỳ cuối |
| Thuế GTGT đầu ra lớn hơn 10% doanh thu | PS Có 33311 > 10,05% × (PS Có 511 + PS Có 711) |
| Có doanh thu nhưng không phát sinh thuế GTGT đầu ra | PS Có 511 > 0, có TK 3331, PS Có 3331 = 0 |
| Doanh thu sổ (511 sau giảm trừ) lệch doanh thu tờ khai GTGT | CHỈ khi BCTC không có mã 01: PS Có 511 − PS Có 521 ≠ Σ [34] |
| Thuế TNDN phải nộp (3334) lệch chi phí thuế (8211) | PS Có 3334 ≠ PS Nợ 8211 (lệch > max(1đ; 0,1%)) |
| Thuế TNDN tạm nộp thừa | dư Nợ 3334 > 1đ |
| Thuế TNCN nộp thừa | dư Nợ 3335 > 1đ |
| Có chi lương nhưng không trích BHXH | PS Có 334 > 0 và (không có 3383 hoặc PS Có 3383 = 0) |
| Quỹ lương đóng BHXH thấp so với tổng lương | PS Có 3383 ÷ PS Có 334 < 12% |
| Trích <BHXH/BHYT/BHTN> nhưng không phát sinh lương | PS Có 3383/3384/3386 > 0, có TK 334, PS Có 334 = 0 |
| Giá vốn lớn hơn doanh thu (lỗ gộp) | PS Nợ 632 > PS Có 511 > 0 |
| Có doanh thu nhưng không có giá vốn | PS Có 511 > 0, PS Nợ 632 = 0 |
| Luồng giá vốn thương mại bất thường | \|PS Nợ 632 − PS Có 156\| > 5% PS Nợ 632 |
| Lợi nhuận tính từ CĐPS khác LNST trên BCTC | (511 − 521 + 515 + 711 theo PS Có) − (632 + 635 + 641 + 642 + 811 + 821 theo PS Nợ) ≠ KQKD 60 (lệch > 1%) |
| Biến động 4212 khác lợi nhuận trong kỳ | có TK 4212: (ròng Có cuối − ròng Có đầu) 4212 ≠ LN tính như dòng trên (lệch > 1%) |
| Tồn quỹ tiền mặt lớn trong khi đi vay | dư Nợ 111 > 20% tổng tài sản (BCTC 270; không có thì Σ ròng TK loại 1–2) và (dư Có 341 > 0 hoặc PS Nợ 635 > 0) |
| Có chi phí tài chính nhưng không có khoản vay | PS Nợ 635 > 0, không có TK 341, 3388, 343 |
| Tạm ứng treo lớn | dư Nợ 141 > 5% tổng tài sản |
| Khách hàng ứng trước (dư Có 131) | dư Có 131 > 0 |
| Trả trước người bán (dư Nợ 331) | dư Nợ 331 > 0 |
| Công nợ phải trả treo, gần như không thanh toán trong kỳ | dư Có 331 cuối > 0, PS Nợ 331 < 2% dư Có cuối, dư cuối chênh dư đầu < 5% |
| Phát sinh phải thu lớn hơn doanh thu + thuế đầu ra | PS Nợ 131 > PS Có 511 + PS Có 33311 + PS Có 711 |
| Phát sinh phải trả lớn hơn tổng mua vào | PS Có 331 > Σ PS Nợ 152, 153, 154, 156, 211, 241, 242, 621, 622, 623, 627, 641, 642, 1331 |
| Chi phí trả trước không được phân bổ trong kỳ | dư Nợ 242 > 0, PS Có 242 = 0 |
| Công cụ dụng cụ tồn không luân chuyển cả kỳ | dư Nợ 153 > 0, PS Nợ = PS Có = 0 |
| Số dư 1388 lớn / Số dư 3388 lớn | dư 1388 (hoặc 3388) > 5% tổng tài sản |
| Chênh lệch tỷ giá (413) chưa kết chuyển | chỉ TT133: 413 còn dư |
| Còn số dư lệ phí môn bài | năm ≥ 2026, TK 33382 còn dư |

(không chạy) "Thuế TNDN trên sổ lệch tờ khai quyết toán", "Thuế TNCN trên sổ lệch tờ khai", "Trích BHXH/BHYT/BHTN/KPCĐ lệch tỷ lệ quy định",
"Vốn góp trên sổ khác vốn điều lệ đăng ký" (cần số nhập tay); "Kết chuyển giá thành từ 154 lệch" (chỉ loại hình không phải thương mại).

### D3. Sổ sách, chứng từ (cần sổ, trừ khi ghi khác)

| Phát hiện | Báo khi |
|---|---|
| n chứng từ không cân Nợ – Có | chỉ khi có NKC: cùng ngày + số CT, Σ Nợ ≠ Σ Có (> 1đ) |
| Sổ nhật ký chung không cân | Σ PS Nợ ≠ Σ PS Có toàn sổ |
| n chứng từ ngoài kỳ kiểm tra | ngày ghi sổ ngoài 01/01–31/12 năm đang soát |
| n dòng phát sinh bị ghi trùng | trùng cả ngày, số CT, TK, TK đối ứng, số tiền Nợ, diễn giải, đối tượng |
| n nghiệp vụ nghi ghi trùng (khác số chứng từ) | PS Nợ ≥ 1 triệu, TK 6xx/15x/211/242/1331/331, cùng đối tượng + cặp TK + số tiền, khác số CT, cách nhau ≤ 7 ngày |
| Đối ứng bất thường: Nợ X / Có Y – <tên> | có bút toán Nợ/Có thuộc 32 cặp: 411/111, 411/112, 421/111, 111/411, 111/341, 111/3388, 131/111, 642/131, 811/131, 635/131, 1331/141, 1331/334, 1331/33311, 33311/511, 511/33311, 156/511, 635/15x, 811/15x, 641/15x, 642/15x, 154/632, 214/711, 8211/111, 8211/112, 642/411, 642/421, 622/111, 622/112, 632/111, 632/331, 156/411, 811/333 (chỉ khi diễn giải có "phạt/chậm nộp/truy thu") |
| n khoản chi tiền mặt ≥ 5 triệu (phải thanh toán không dùng tiền mặt) | chứng từ có Có 111 đối ứng 15x/211/213/241/242/6xx/811/1331/331, có dấu hiệu hóa đơn, tổng ≥ ngưỡng theo ngày: GTGT 20 tr (tới 30/06/2025) → 5 tr; TNDN 20 tr (tới 14/12/2025) → 5 tr |
| Chi tiền mặt chia nhỏ cho cùng đối tượng trong ngày | ≥ 2 phiếu chi TM (đối ứng 6xx/15x/331) cùng đối tượng cùng ngày, từng phiếu < ngưỡng, tổng ≥ ngưỡng |
| Diễn giải nhạy cảm: <nhóm> | bút toán Nợ 6xx/811/242/1331/141/1388/331/154/627 có diễn giải chứa từ khóa: phạt/chậm nộp/truy thu; quà tặng/biếu/hiếu hỉ/từ thiện; karaoke/massage/golf…; đồ hiệu/iphone/học phí; nhà riêng/gia đình/chi hộ; du lịch/nghỉ dưỡng/team building; không hóa đơn/tạm tính/chi khác; xe sang; điều chỉnh số dư/làm tròn; booking/agoda/google ads/facebook ads; thuê xe/nhà của cá nhân (B8, B9: chỉ bắt đúng cụm từ, bỏ trùng do mất dấu) |
| Chi lương, thưởng, thù lao không qua TK 334 | Nợ 622/627/641/642/154 đối ứng 111/112, diễn giải có lương/thưởng/thù lao/công nhật/bồi dưỡng/phụ cấp |
| n bút toán số tròn lớn | ≥ 50 triệu, chẵn triệu, ở 6xx/811/1388/141/3388 hoặc đối ứng 711/3388/1388, không phải lương/khấu hao/phân bổ/kết chuyển/nộp thuế/vay |
| Tháng không trích khấu hao | có TSCĐ, có tháng không có PS Có 214 (không phải mọi tháng) |
| Tháng không có hoặc rất thấp chi phí lương | tháng PS Có 334 = 0 hoặc < 50% trung vị các tháng |
| Tháng có lương nhưng không trích BHXH | tháng có PS Có 334, không có PS Có 3383 |
| Tháng không phân bổ chi phí trả trước | còn dư/phát sinh 242, có tháng không có PS Có 242 |
| Quỹ tiền mặt âm n ngày | chạy tồn quỹ từng ngày (tồn đầu = ròng đầu 111 trên CĐPS, không có thì dòng số dư đầu của sổ quỹ) < −1đ. Dùng sổ quỹ; không có thì dòng TK 111 trên sổ |
| Quỹ âm tạm thời trong ngày (chi trước thu) | không âm cuối ngày nhưng chi trước thu |
| Tồn cuối sổ quỹ lệch số dư TK 111 trên CĐPS | có sổ quỹ + CĐPS: tồn đầu + Σ thu − Σ chi ≠ ròng cuối 111 (lệch > 1.000đ) |
| n lần rút tiền ngân hàng không nhập quỹ tiền mặt | Có 112, diễn giải "rút tiền/rút TM", đối ứng không phải 111/113 |
| Tài khoản ngân hàng <x> có số dư âm | chạy số dư từng ngày theo sổ TGNH (đầu = ròng đầu TK trên CĐPS) < −1đ |
| n khoản chuyển tiền lớn cho cá nhân | Có 112 ≥ 20 triệu đối ứng 141/1388/3388/334 (trừ lương), diễn giải không chứa công ty/ngân hàng/kho bạc/BHXH |
| n <khách hàng/nhà cung cấp> có số dư cuối không khớp đầu kỳ + phát sinh | bảng công nợ: từng dòng lệch > 1đ (cần bảng công nợ, không cần sổ — đúng cho mọi dòng cn dưới đây) |
| n … vừa có dư Nợ vừa có dư Có | cùng dòng dư Nợ cuối > 0 và dư Có cuối > 0 |
| n … còn số dư nhưng cả kỳ không phát sinh | không PS, \|dư cuối\| ≥ 1 triệu |
| n đối tượng có nhiều mã | tên (bỏ "công ty, TNHH, cổ phần…") trùng nhau |
| Phụ thuộc một <khách hàng/nhà cung cấp> | một đối tượng > 50% PS Nợ 131 (hoặc PS Có 331) |
| n mã hàng không cân nhập – xuất – tồn | NXT: SL hoặc giá trị đầu + nhập − xuất ≠ cuối (giá trị lệch > 1đ) — cần NXT |
| n mã hàng tồn kho âm | SL cuối < 0 hoặc giá trị cuối < −1đ |
| n mã hàng số lượng và giá trị không tương ứng | SL 0 mà giá trị > 1.000đ, hoặc SL > 0 mà giá trị 0 |
| n mã hàng có đơn giá xuất lệch quá 5% so với giá bình quân | giá xuất ÷ SL xuất lệch > 5% so với (giá trị đầu + nhập) ÷ (SL đầu + nhập) |
| n mã hàng không xuất trong kỳ | SL xuất 0, còn tồn |
| n đối tượng giá thành không cân | bảng giá thành: đầu + NVL + NC + MTC + SXC − cuối − Z lệch > max(1.000đ; 0,01% Z) |
| n đối tượng dở dang cuối kỳ âm | dở dang cuối < −1đ |
| n hóa đơn <bán ra/mua vào> đã hủy hoặc đã bị thay thế | bảng kê có trạng thái hủy / bị thay thế (cần bảng kê, không cần sổ) |
| n hóa đơn <bán ra/mua vào> trùng trong bảng kê | trùng MST + ký hiệu + số |

(không chạy) "Chứng từ ngày sau ngày khóa sổ" (không có ngày khóa sổ); "… còn dở dang nhưng cả kỳ không phát sinh chi phí" (không phải thương mại).

### D4. Tiền, ngân hàng (cần sao kê; mỗi tài khoản ngân hàng một lượt)

Sao kê ↔ sổ: ghép cùng chiều, cùng số tiền, lệch ngày ≤ 5 ngày (lượt 2: ≤ 31 ngày); sau đó một dòng sao kê = tổng tối đa 6 dòng sổ (±2 ngày)
và ngược lại. Sổ dùng: sổ TGNH; không có thì dòng TK 112 trên sổ.

| Phát hiện | Báo khi |
|---|---|
| Sao kê <NH – TK>: số dư không liên tục n chỗ | số dư dòng sau ≠ số dư trước ± tiền vào/ra |
| Sao kê <…>: n giao dịch chưa hạch toán trên sổ | dòng sao kê không ghép được (chia nhóm phí NH, lãi, thuế, BHXH, lương, rút TM, vay) |
| Sổ TGNH <…>: n bút toán không có trên sao kê | dòng sổ không ghép được |
| <…>: n giao dịch ghi sổ khác tháng với ngày trên sao kê | cặp ghép khác tháng |
| <…>: số dư cuối sổ ≠ sao kê | ròng đầu TK trên CĐPS + vào − ra theo sổ ≠ số dư cuối sao kê (lấy "số dư cuối kỳ" in trên sao kê, không có thì số dư dòng cuối) — cần CĐPS |
| n lần rút tiền mặt trên sao kê không có phiếu thu tương ứng | dòng ra có "rút tiền/ATM" không có phiếu thu sổ quỹ cùng tiền (±1đ) trong ±3 ngày — cần sổ quỹ |
| Tổng số dư sao kê khác dư TK 112 trên CĐPS | Σ số dư cuối mọi tài khoản sao kê (kể cả TK chỉ có số dư — B10) ≠ ròng cuối 112 |
| n hóa đơn đầu vào từ ngưỡng chưa thấy thanh toán qua ngân hàng trên sao kê | HĐ mua vào tổng tiền ≥ 5 tr (20 tr trước 07/2025), không hủy; không thấy tên (3 chữ đầu, bỏ "công ty…") hoặc MST người bán trong nội dung chuyển khoản; HĐ đã ghép được với bút toán chi qua 112 mà bút toán đó ghép được sao kê thì coi là đã trả (B11, B13) — cần bảng kê mua vào |

### D5. Thuế GTGT

| Phát hiện | Báo khi | Cần |
|---|---|---|
| Tồn quỹ tiền mặt bình quân lớn trong khi đi vay | tồn quỹ bình quân theo ngày > max(200 tr; 5% tổng TS) và (dư Có 341 > 0 hoặc có lãi vay 635) | sổ |
| Thuế GTGT đầu ra > 10% doanh thu ở Tn… | tháng: PS Có 3331 (bỏ đối ứng 1331) ÷ PS Có 511 > 10,05% | sổ |
| n hóa đơn <bán ra/mua vào> có trên bảng kê nhưng không tìm thấy trên sổ | HĐ (không hủy) không ghép được bút toán thuế (cách ghép ở C5) | bảng kê + sổ |
| n bút toán thuế GTGT <bán ra/mua vào> không ghép được hóa đơn trên bảng kê | bút toán Có 3331 / Nợ 1331 không ghép được HĐ | bảng kê + sổ |
| n hóa đơn đầu vào ≥ 5 triệu thanh toán bằng tiền mặt | HĐ mua vào ≥ ngưỡng, ghép được chứng từ có Có 111 | bảng kê + sổ |
| n kỳ có chỉ tiêu [22] không khớp [43] kỳ trước | tờ khai liền kề trong năm: [22] kỳ sau ≠ [43] kỳ trước (> 1đ) | tờ khai |
| n lỗi công thức trên tờ khai GTGT | lệch > 2đ: [36] = [35] − [25]; X = [36] − [22] + [37] − [38] − [39a]; [40a] = max(0, X); [41] = max(0, −X); [43] = [41] − [42] | tờ khai |
| n hóa đơn bán ra áp thuế suất 8% ngoài thời gian được giảm thuế | thuế suất 8% mà ngày lập ngoài các đợt giảm (đợt hiện hành 01/07/2025–31/12/2026; không giảm 01/2023–06/2023, từ 2027) | bảng kê bán ra |
| n hóa đơn mua vào ghi thuế suất 8% ngoài thời gian được giảm | như trên, mua vào | bảng kê mua vào |
| Doanh thu BCTC lệch doanh thu tờ khai GTGT | \|KQKD 01 − Σ [34]\| > 1% | BCTC + tờ khai |
| Thuế GTGT đầu vào còn khấu trừ lớn | [43] kỳ cuối > 10% giá vốn (mã 11) | BCTC + tờ khai |
| Giá vốn lớn hơn doanh thu | mã 11 ÷ mã 10 > 100% | BCTC |
| Chi phí lãi vay vượt 30% EBITDA | lãi vay (LCTT 06, không có thì KQKD 23) > 30% × (LN trước thuế 50 + lãi vay + khấu hao LCTT 02), hoặc EBITDA ≤ 0 | BCTC |
| Hàng tồn kho tăng mạnh khi doanh thu giảm | HTK (140) tăng > 50% và DT thuần (10) giảm | BCTC 2 cột |

### D6. Thuế TNDN

| Phát hiện | Báo khi | Cần |
|---|---|---|
| Có lợi nhuận nhưng không ghi nhận chi phí thuế TNDN | mã 50 > 0, thuế (51+52) = 0, trừ DN miễn thuế (năm ≥ 2026 và DT thuần năm trước ≤ 1 tỷ — B7) | BCTC |
| Thuế suất TNDN hiệu dụng thấp hơn / cao hơn thuế suất áp dụng | CHỈ khi chưa có 03/TNDN: thuế ÷ mã 50 thấp hơn mức tham chiếu − 2 điểm, hoặc cao hơn + 5 điểm. Mức tham chiếu từ 2025 theo DT năm trước: ≤ 3 tỷ 15%, ≤ 50 tỷ 17%, còn lại 20% | BCTC |
| Lương còn phải trả cuối kỳ … ≈ n tháng lương | dư Có ròng 334 cuối > 1,8 × lương bình quân tháng (bảng lương; không có thì PS Có 334 ÷ số tháng) | CĐPS |
| Trích trước lương/thưởng qua 335 | bút toán Có 335 diễn giải lương/thưởng/tiền công, dư Có 335 cuối > 0 | sổ + CĐPS |
| Tờ khai 03/TNDN: [B12] ≠ [A1] + [B1] − [B8] | lệch > 1.000đ | 03/TNDN |
| Tờ khai 03/TNDN: [G] ≠ [D] − [E] | lệch > 1.000đ | 03/TNDN |
| Thuế suất TNDN hiệu dụng x% khác mức dự kiến | \|[D] ÷ [C4] − mức dự kiến\| > 0,6 điểm. Mức dự kiến: 20%; từ 2025 theo DT thuần năm trước (BCTC cột P): ≤ 3 tỷ 15%, ≤ 50 tỷ 17%; từ 2026 ≤ 1 tỷ miễn (0%) | 03/TNDN + BCTC |
| Tạm nộp thuế TNDN 4 quý … < 80% số phải nộp | [E] < 80% × [D] − 1.000đ | 03/TNDN |
| Chi phí không được trừ … lớn hơn tổng điều chỉnh tăng [B1] | (Σ Nợ 6xx/8xx trừ 821 đối ứng 111, từng dòng ≥ ngưỡng TNDN) + (Σ Nợ 811 diễn giải phạt vi phạm/nộp phạt/xử phạt/tiền phạt/chậm nộp) > [B1] + 1.000đ | 03/TNDN + sổ |
| Chưa nạp tờ khai quyết toán thuế TNDN 03/TNDN | soát cả năm, có BCTC (mã 50), không có 03/TNDN | |
| Lệch <tên phép C6> | phép C6 có chênh lệch | |

(không chạy) "Thuế TNDN trên BCTC khác tờ khai quyết toán" (cần số QT nhập tay).

### D7. TNCN, bảo hiểm (cần bảng lương, trừ khi ghi khác)

Tính lại thuế từng tháng: gộp mọi dòng cùng người cùng tháng (B12); TNCT = cột TNCT (không có thì tổng thu nhập − miễn thuế);
TNTT = TNCT − BH NLĐ − giảm trừ bản thân − NPT × giảm trừ NPT (11 tr / 4,4 tr tới 2025; 15,5 tr / 6,2 tr từ 2026); biểu lũy tiến của tháng chi trả.

| Phát hiện | Báo khi |
|---|---|
| n dòng lương khấu trừ thuế TNCN khác số tính lại | \|thuế bảng lương − thuế tính lại\| > 1.000đ (người không vãng lai). Gợi ý trong dòng: khớp cách tính theo mức cũ / thiếu–thừa 1 NPT / chưa trừ BH |
| n dòng lương tháng 1–6/2026 khấu trừ theo giảm trừ/biểu thuế cũ | như trên nhưng khớp cách tính cũ, tháng 01–06/2026 (được phép) |
| n khoản chi cho lao động vãng lai/thời vụ chưa khấu trừ 10% | vãng lai, thu nhập ≥ 2 tr (từ 07/2026: 5 tr), thuế < 10% thu nhập − 1.000đ |
| n người có thu nhập chịu thuế nhưng chưa có MST | không MST và (có thuế hoặc TNTT > 0) |
| n người lao động có hợp đồng nhưng không trích BH bắt buộc | người không vãng lai có ≥ 2 tháng BH = 0 (bỏ tháng mà cả bảng đều 0) |
| Bảng lương tháng … không khấu trừ BH cho toàn bộ người lao động | tháng có > 1 người, tất cả BH = 0 |
| n người có lương đóng BH thấp hơn lương tối thiểu vùng I | BH NLĐ ÷ 10,5% < lương tối thiểu vùng I (4,96 tr; từ 2026: 5,31 tr) − 1.000đ |
| Quyết toán năm (ước tính): n người phải nộp thêm, m người được hoàn | thuế cả năm (biểu năm, cộng giảm trừ từng tháng) − thuế đã khấu trừ lệch > 1.000đ |
| n người thay đổi số người phụ thuộc trong năm | số NPT khác nhau giữa các tháng |
| n tờ khai 05/KK theo tháng từ tháng 7/2026 | có 05/KK kỳ tháng 07–12/2026 (cần 05/KK) |
| Thiếu tờ khai 05/KK cho tháng … | tháng bảng lương có thuế > 0 mà không kỳ 05/KK nào chứa (cần 05/KK) |
| Dư Có 3335 cuối kỳ … lớn hơn số thuế kỳ cuối | dư Có ròng 3335 > thuế 05/KK kỳ cuối + 1.000đ (cần 05/KK + CĐPS) |
| TK 3335 dư Nợ cuối kỳ | dư ròng 3335 < −1.000đ (cần 05/KK + CĐPS) |
| Chưa xác định được chỉ tiêu tổng trên tờ khai 05/QTT-TNCN | có 05/QTT mà không đoán được chỉ tiêu |
| n người có trên bảng lương nhưng thiếu trên phụ lục 05-1/BK-QTT | người có TNCT > 0 trên bảng lương không có trên phụ lục (ghép theo MST, không có thì tên) — cần 05/QTT XML có phụ lục |
| n người trên phụ lục quyết toán không có trên bảng lương | ngược lại |
| n người có số liệu quyết toán khác bảng lương | trên phụ lục không có ô nào bằng TNCT cả năm của người đó (±1.000đ), hoặc (thuế > 0 và không ô nào bằng thuế) |
| Chưa nạp tờ khai quyết toán thuế TNCN 05/QTT-TNCN | soát cả năm, có bảng lương hoặc 05/KK, không có 05/QTT |
| Lệch <tên phép C7 / C3e> | phép đó có chênh lệch |

### D8. Đối chiếu chéo, liên kết năm

Chỉ có phát hiện "Lệch <tên phép>" sinh từ phép C3a–C3d, C4, C5, C8 có chênh lệch (Phần B).

### D9. Tài chính, doanh thu (cần BCTC, trừ khi ghi khác; "tăng/giảm" = cột T so cột P)

| Phát hiện | Báo khi |
|---|---|
| Vốn chủ sở hữu âm | mã 400 < 0 |
| Lỗ lũy kế vượt vốn góp / Lỗ lũy kế trên 50% vốn góp | mã 421 < 0 và \|421\| ≥ 100% / ≥ 50% mã 411 |
| Lỗ 2 kỳ liên tiếp / Kết quả kinh doanh lỗ | mã 60 < 0 cả hai cột / chỉ năm nay |
| Có lãi nhưng dòng tiền kinh doanh âm | LCTT 20 < 0, mã 60 > 0 |
| Thanh khoản ngắn hạn yếu | mã 100 ÷ 310 < 1 |
| Khả năng trả lãi vay thấp | (mã 50 + lãi vay) ÷ lãi vay < 1,5 |
| Đòn bẩy tài chính cao | mã 300 ÷ 400 > 2 |
| Biên lợi nhuận gộp cao bất thường so với ngành | mã 20 ÷ 10 ≥ 25% (ngưỡng ngành thương mại) |
| Phải thu tồn lâu nhưng chưa trích dự phòng | 365 ÷ (mã 10 ÷ bình quân mã 130 đầu-cuối) > 180 ngày (app không đọc dự phòng → luôn coi như chưa trích) |
| Phải thu tăng nhanh hơn doanh thu | tăng % mã 130 − tăng % mã 10 > 30 điểm và mã 130 > 10% tổng TS |
| Quy mô tài sản tăng đột biến | mã 270 tăng > 50% |
| Doanh thu biến động tăng / giảm trên 20% | mã 10 thay đổi > 20% |
| Số ngày trả tiền người bán (DPO): Chiếm dụng lâu / Nợ NCC quá dài | bình quân mã 311 ÷ mã 11 × 365: 90–180 ngày / ≥ 180 ngày |
| Chu kỳ chuyển đổi tiền (CCC): Dài – cần vốn lưu động lớn | DIO + DSO − DPO ≥ 120 ngày (DIO = bq 140 ÷ 11 × 365; DSO = bq 130 ÷ 10 × 365) |
| Tháng có doanh thu nhưng không có giá vốn | (cần sổ) tháng PS Có 511 > 0, PS Nợ 632 = 0 (bỏ kết chuyển 911) |
| Tỷ lệ giá vốn/doanh thu bất thường ở Tn… | (sổ) tháng có tỷ lệ 632 ÷ 511 lệch trung vị > 20 điểm (B5) |
| Tháng có giá vốn nhưng không có doanh thu | (sổ) |
| Doanh thu tháng 12 đột biến | (sổ, soát 12 tháng) DT T12 > 2,5 × bình quân T1–T11 |
| Biên lãi gộp biến động mạnh ở Tn… | (sổ) biên gộp tháng lệch trung vị > 6 điểm (thương mại) |
| n hợp đồng/sản phẩm có giá vốn lớn hơn doanh thu | (bảng giá thành có cột doanh thu) Z > doanh thu |

(không chạy) "Ý kiến kiểm toán…", "Tồn quỹ tiền mặt lớn / tương đối cao" (cần số TK111 nhập tay); các chỉ tiêu đặc thù nhà hàng, khách sạn,
sản xuất, xây dựng, vận tải, du lịch (loại hình luôn là thương mại).

---

## Phần E. Đếm số phép

| Nhóm | Phép đối chiếu (kiểu) | Phát hiện (kiểu) chạy được |
|---|---|---|
| Cân đối BCTC | 16 (×2 kỳ) | 3 |
| Cân đối phát sinh | 11 | 42 (+ 5 không chạy) |
| Sổ sách, chứng từ | 3 (C3a) + 12 (C3b) + 5 (C3c) + 3 (C3d) + 3 (C3e) = 26 kiểu | 35 (+ 2 không chạy) |
| Tiền, ngân hàng | 5 | 8 |
| Thuế GTGT | 5 | 14 |
| Thuế TNDN | 5 (+ 3 không chạy) | 10 + "Lệch …" (+ 1 không chạy) |
| TNCN, bảo hiểm | 9 | 18 + "Lệch …" |
| Đối chiếu chéo, liên kết năm | 5 kiểu (BCTC BCĐKT, BCTC KQKD, CĐPS, 421, [22]↔[43]) | (sinh từ phép lệch) |
| Tài chính, doanh thu | 0 | 20 (+ 2 nhóm không chạy) |
