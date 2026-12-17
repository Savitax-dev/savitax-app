# Nợ thuế — tab "💰 Nợ thuế" của phân hệ Tờ khai

Trạng thái: **ANH DUYỆT LẦN 1 ngày 17/12/2026 ("làm đi em")** — mã xong trên máy 17/12/2026 (bộ kiểm đạt), CHƯA chạy sql/71, CHƯA thử trên cổng thật, chưa đẩy; chờ anh duyệt lần 2 (kết quả).
Nguồn: gói Tờ khai Linh Phong gửi 09/12/2026 (`lib/noThue*.js`, `app/tokhai/no-thue`, sql 33 · 34 · 83a).
Đi cùng: `docs/spec/tu-dong-bo.md` (anh chốt 17/12/2026 "làm trọn bộ").

## 1. Làm gì

Mỗi công ty đã nối tài khoản cổng thuế có thêm một dòng ở tab **💰 Nợ thuế**: còn phải nộp, đã quá hạn, nộp thừa, từng
khoản kèm hạn nộp, lịch sử các lần tra, xuất Excel. Số liệu lấy từ trang "Tra cứu → Thông tin nghĩa vụ thuế" của cổng thuế
điện tử, đi nhờ phiên Dịch vụ công đã đăng nhập (đúng đường Giấy nộp tiền đang dùng) — **không tốn thêm mã captcha**.

Tra ở hai chỗ:

- **Cuối lượt Đồng bộ** (Đồng bộ một công ty, Đồng bộ theo lô, và Tự đồng bộ khi có) — chỉ khi công ty "tới lượt" theo bảng mục 2.
- **Nút "Tra nợ" ở tab Nợ thuế** — lượt chỉ tra nợ: gõ 1 mã đăng nhập → tra → đăng xuất.

## 2. Quy tắc

### 2.1 Khi nào tới lượt tra (hàm thuần `canTraNo`, `lib/noThueLich.js`)

| Tình trạng theo lần tra thành công gần nhất | Tra lại |
|---|---|
| Chưa tra lần nào | tra 1 lần |
| Có khoản đã quá hạn | mỗi ngày 1 lần (ngày theo **giờ Việt Nam**) |
| Chỉ còn khoản chưa tới hạn, hoặc đang trong hạn gia hạn | không tra; qua hạn thì thành "quá hạn" |
| Chỉ còn khoản đã nộp chờ cổng cập nhật (đã nộp tại ngân hàng / đủ tiền nộp thừa để bù / nhân viên báo đã nộp) | sau **3 ngày** |
| Không nợ | khi đã qua một hạn nộp tờ khai của công ty kể từ lần tra; chậm nhất **30 ngày** |
| Lần tra gần nhất bị lỗi | sau **4 giờ** |

Các mốc 3 ngày · 10 ngày · 30 ngày · 4 giờ là hằng số ở đầu `lib/noThueLich.js` (anh chốt 17/12/2026: giữ số của Linh Phong,
chạy thử rồi chỉnh sau).

### 2.2 Tính "còn nợ" của từng khoản

- "Quá hạn" = hạn nộp **<** hôm nay (giờ VN). Đúng ngày hạn vẫn chưa quá hạn.
- Còn nợ của một khoản = số tiền − cột "Đã nộp tại NHTM" của cổng (khoản khách đã nộp qua ngân hàng, cơ quan thuế chưa hạch toán).
- Tiền "Tạm nộp / nộp thừa" (Mục II phần B) bù cho khoản phải nộp **cùng tiểu mục**, khoản hạn sớm bù trước. Khác tiểu mục không bù.
  Phần B có thể chính là tiền đã ghi ở cột NHTM → trừ phần NHTM khỏi phần B trước, không bù hai lần.
- Mục I còn phải nộp > 0 mà Mục II không có khoản nào → vẫn coi là quá hạn để theo dõi (thà tra thừa hơn bỏ sót).
- Tình trạng luôn **tính lại theo hôm nay** từ lần tra gần nhất (khoản "chưa tới hạn" lúc tra có thể nay đã quá hạn).

### 2.3 Hai dấu nhân viên tự đánh

- **Đã nộp đơn gia hạn**: nhập hạn mới, theo đúng khoản trên cổng hoặc theo kỳ + loại thuế (GTGT / TNDN / TNCN; trống = mọi loại).
  Trong hạn mới: không tính quá hạn, không tra hằng ngày. Qua hạn mới mà khoản vẫn còn → quá hạn, nhắc lại. Hạn mới nhập
  **sớm hơn** hạn cổng thì vô nghĩa, giữ hạn cổng.
- **Báo đã nộp**: kèm ngày nộp, theo đúng khoản. Hiệu lực **10 ngày** kể từ ngày nộp (ngày thứ 10 còn hiệu lực); quá mà cổng
  vẫn còn khoản đó → nợ hiện lại. Khoản đã báo nộp không ăn tiền nộp thừa.
- Gỡ dấu = ghi người gỡ + giờ gỡ, không xoá dòng.

### 2.4 Quyền (anh chốt 17/12/2026)

- **Xem**: mọi nhân viên, chỉ công ty mình phụ trách chính / phụ; trưởng phòng thêm phòng mình làm trưởng; quản trị và vai trò
  xem mọi công ty thấy hết — đúng luật chung `lib/phamViCongTy.js` (khác Linh Phong: đồng nghiệp cùng phòng KHÔNG xem của nhau).
- **Tra nợ**: đụng mật khẩu cổng → kiểm từng công ty bằng `canAccessCredentials`, kể cả trong vòng lặp.
- **Đánh dấu / gỡ dấu**: ai xem được công ty thì đánh được; người đánh lấy từ phiên đăng nhập, không lấy từ trình duyệt gửi.
- Không hiện công ty chỉ Dịch vụ khác, công ty đã ngưng, phòng ngoài nghiệp vụ (KD, HCNS, Pháp lý).

### 2.5 Bất biến giữ nguyên

- Máy chủ KHÔNG gọi cổng thuế; mọi lượt qua tiện ích Chrome, chung một hàng đợi 2,2 giây/lượt.
- Sai mật khẩu → DỪNG, đánh dấu tài khoản, không thử lại.
- Tra nợ hỏng ở bước nào cũng chỉ bỏ phần nợ; lượt đồng bộ tờ khai vẫn hoàn tất.
- Mỗi lần tra thêm 7 lượt gọi cổng (8–9 nếu cổng cũ bắt tạo phiên lại).
- **Chạy với tiện ích 1.3 hiện tại**, không phải cài lại (đổi tên cờ chuyển hướng sang `theoChuyenHuong` của Savitax).

## 3. Khác bản Linh Phong (Savitax sửa)

1. **Tra nợ xếp hàng riêng, mỗi lúc MỘT công ty.** Linh Phong gặp 4 lần cổng cũ trả số của công ty khác khi tra song song.
   Đồng bộ theo lô của Savitax chạy nhiều công ty cùng lúc → phần đồng bộ tờ khai vẫn song song, riêng đoạn tra nợ chờ nhau.
2. **So MST kết quả với MST công ty**; khác thì KHÔNG lưu, ghi lần tra lỗi. Hộ kinh doanh lưu CCCD 12 số (cổng trả MST 10 số)
   thì không so được → chấp nhận kết quả (nhờ mục 1 đã không còn tra song song), ghi chú "không đối chiếu được MST" ở dòng lịch sử.
3. Phạm vi xem theo `lib/phamViCongTy.js` (mục 2.4).
4. Một file SQL `sql/71` cho cả Nợ thuế + Tự đồng bộ; 4 bảng mới thêm vào danh sách sao lưu.
5. Tên công ty + số tiền trong bộ kiểm của Linh Phong là của khách thật của họ → bộ kiểm trong repo Savitax đổi sang tên giả
   (Mẫu A, B…), số tiền đổi thành số tròn cùng tỷ lệ; phép tính giữ nguyên.

## 4. Câu hỏi còn mơ hồ

| # | Câu hỏi | Trả lời |
|---|---|---|
| 1 | Ai xem màn Nợ thuế | Mọi nhân viên, công ty mình phụ trách — anh chốt 17/12/2026 |
| 2 | Các mốc 10 / 3 / 30 ngày | Giữ, chạy thử chỉnh sau — anh chốt 17/12/2026 |
| 3 | Khoản cổng tự ghi "gia hạn" | Chưa có mẫu thật. Tạm dò chữ "gia hạn" trên dòng như Linh Phong; gặp ca thật thì chụp lại để sửa đúng cột |
| 4 | Nhân viên phụ có được bấm "Tra nợ" không | CÓ (như Đồng bộ hiện nay: ai có quyền mật khẩu thì chạy được) — anh duyệt theo đề nghị 17/12/2026 |

## 5. Ca hiếm (theo danh sách của app)

| Ca | Xử lý |
|---|---|
| Quá 1000 dòng | `tax_debt_checks` mỗi lần tra một dòng → mọi truy vấn lật trang + `.order('id')`; màn hình chỉ đọc dòng mới nhất mỗi công ty + lịch sử khi mở |
| Giờ Việt Nam | "hôm nay", "mỗi ngày một lần", "quá hạn" đều theo giờ VN (ca tra 23h đêm = 16h quốc tế vẫn là hôm qua) |
| Quyền theo phòng | mục 2.4; bộ kiểm phạm vi thêm bài cho 3 route nợ thuế |
| Nhiều trang cùng một số | tab Nợ thuế, lý do ở Tự đồng bộ, Excel đều gọi `tinhTrangNo` — không trang nào tự cộng |
| Tab bị ẩn | hàng đợi tra nợ chờ theo giờ thật, không đếm vòng |
| Excel | qua `lib/excelDep.js`; số trên file = số trên màn hình |
| Bản clone / bản HTML riêng | bảng chưa có (chưa chạy sql/71) thì tab báo "chưa cài", Đồng bộ chạy như cũ; `banRoi/` không dùng phân hệ Tờ khai |
| Dữ liệu thật | thử bằng công ty tạm + dòng tra giả rồi xoá; thử cổng thật cần anh / nhân viên gõ mã vài công ty trên máy trước khi đẩy |
| Bấm 2 lần / 2 người | hai người tra cùng công ty: hai dòng lịch sử, màn hình lấy dòng mới nhất — không sai số. Dấu "báo đã nộp" có khoá duy nhất (công ty, khoản) khi chưa gỡ |

## 6. Bảng ví dụ (chính là bộ kiểm `scripts/test-no-thue-lich.mjs`)

Hôm nay = **05/11/2026**, 10h sáng giờ VN. Số tiền đơn vị đồng.

### A. Tình trạng nợ

| # | Lần tra gần nhất thấy | Kết quả |
|---|---|---|
| A1 | chưa tra | `chua_tra` |
| A2 | tra 30/10: một khoản 100, hạn 02/11 | quá hạn 100 (lúc tra chưa tới hạn, nay đã quá) |
| A3 | một khoản 100, hạn 05/11 | chưa tới hạn (đúng ngày hạn chưa quá) |
| A4 | Mục II trống, Mục I còn phải nộp 500 | quá hạn 500 |
| A5 | khoản 74.000.000 hạn 31/07, đã nộp NHTM 74.000.000 | chờ hạch toán, quá hạn 0 |
| A6 | khoản 41.000.000 hạn 02/11 chưa nộp + khoản A5 | quá hạn 41.000.000; chờ hạch toán 74.000.000 |
| A7 | khoản 152.000.000 hạn 31/07, đã nộp NHTM 151.000.000 | quá hạn 1.000.000 |
| A8 | khoản 50 hạn 20/11 + khoản 10 đã nộp NHTM đủ | chưa tới hạn |
| A9 | khoản 57.000.000 hạn 02/11 + nộp thừa cùng tiểu mục 57.000.000 | chờ bù trừ, quá hạn 0 |
| A10 | khoản 100 tiểu mục 1001 + nộp thừa 500 tiểu mục 1052 | quá hạn 100 (khác tiểu mục không bù) |
| A11 | khoản 100 + nộp thừa cùng tiểu mục 30 | quá hạn 70 |
| A12 | 2 khoản 100 (hạn 02/11 và 04/05) + nộp thừa 120 | bù khoản hạn 04/05 đủ 100, khoản 02/11 bù 20 |
| A13 | 4 khoản cùng tiểu mục: 164 (chưa nộp), 2 · 20 · 44 (đã nộp NHTM đủ) + phần B 66 | quá hạn 164 (phần B chính là tiền NHTM, không bù lần hai) |
| A14 | Q1 152 (NHTM 151), Q2 117, Q3 60 + phần B 151 và 1 | quá hạn 177 (phần B dư 1 bù phần thiếu của Q1) |

### B. Cần tra không

| # | Tình huống | Kết quả |
|---|---|---|
| B1 | chưa tra lần nào | tra |
| B2 | lần gần nhất lỗi cách 2 giờ | chưa |
| B3 | lần gần nhất lỗi cách 5 giờ | tra |
| B4 | nợ quá hạn, tra hôm qua | tra |
| B5 | nợ quá hạn, tra 8h30 sáng nay | chưa |
| B6 | nợ quá hạn, tra 23h đêm 04/11 giờ VN | tra (hôm qua theo giờ VN) |
| B7 | chỉ còn khoản hạn 20/11, tra 01/11 | chưa |
| B8 | không nợ, tra 25/10, công ty có hạn nộp 02/11 | tra — "Đã qua hạn nộp 02/11" |
| B9 | không nợ, tra 25/10, hạn kế tiếp 20/11 | chưa |
| B10 | không nợ, tra 01/10, không có hạn nào | tra — "35 ngày chưa tra" |
| B11 | chờ hạch toán / chờ bù trừ, tra 03/11 (2 ngày) | chưa |
| B12 | chờ hạch toán / chờ bù trừ, tra 02/11 (3 ngày) | tra |

### C. Gia hạn và báo đã nộp

| # | Tình huống | Kết quả |
|---|---|---|
| C1 | khoản Q2 hạn 31/07 còn 117, đánh dấu gia hạn tới 31/12 | tình trạng gia hạn, quá hạn 0, xem lại 31/12; không tra hằng ngày |
| C2 | như C1 nhưng hạn mới 01/11 (đã qua) | quá hạn, tra hằng ngày |
| C3 | gia hạn khoản Q2; còn khoản khác 152 hạn 04/05 | quá hạn 152 |
| C4 | khoản hạn 20/11, nhập gia hạn tới 10/11 | giữ hạn cổng 20/11, chưa tới hạn |
| C5 | dấu theo kỳ "Q2/2026" + GTGT với khoản GTGT kỳ `00/Q2/2026` | khớp |
| C6 | dấu theo kỳ "Q2/2026" + TNDN với khoản GTGT | không khớp |
| C7 | khoản 100 hạn 02/11, báo đã nộp ngày 04/11 | `da_bao_nop`, quá hạn 0, báo nộp 100 |
| C8 | báo đã nộp ngày 26/10 (ngày thứ 10) | còn hiệu lực |
| C9 | báo đã nộp ngày 25/10 (ngày thứ 11) | nợ trở lại, quá hạn 100 |
| C10 | dấu báo nộp của khoản khác | không áp, quá hạn |
| C11 | hai khoản 100 (đã báo nộp) và 40, nộp thừa 40 | tiền nộp thừa bù khoản 40, không bù khoản đã báo nộp |

### D. Đúng công ty

| # | MST cổng trả | MST công ty | Kết quả |
|---|---|---|---|
| D1 | 0100000002 | 0100000002 | lưu |
| D2 | 0100000003 | 0100000002 | KHÔNG lưu, ghi lỗi |
| D3 | 0100000002-001 | 0100000002 | lưu (chi nhánh cùng gốc) |
| D4 | (cổng không ghi) | 0100000002 | lưu |
| D5 | 8000000001 | CCCD 12 số của hộ kinh doanh | lưu, ghi chú "không đối chiếu được MST" (Savitax thêm) |

## 7. Việc làm khi anh duyệt

1. `sql/71_tokhai_no_thue_tu_dong.sql` → anh chạy.
2. Ghép `lib/noThue*.js`, 3 route, tab, nối vào `sync-ext`; hàng đợi tra nợ riêng; thêm bảng vào sao lưu.
3. Bộ kiểm: bảng mục 6 + bộ đọc trang cổng (trang giả) + bài phạm vi công ty.
4. Thử cổng thật trên máy với vài công ty (anh / nhân viên gõ mã) → anh duyệt lần 2 → đẩy.
