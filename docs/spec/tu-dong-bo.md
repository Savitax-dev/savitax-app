# Tự đồng bộ theo lịch — tab "⏰ Tự đồng bộ" của phân hệ Tờ khai

Trạng thái: **ANH DUYỆT LẦN 1 ngày 17/12/2026 ("làm đi em")** — mã xong trên máy 17/12/2026 (bộ kiểm đạt), CHƯA chạy sql/71, CHƯA thử trên cổng thật, chưa đẩy; chờ anh duyệt lần 2 (kết quả).
Nguồn: gói Tờ khai Linh Phong gửi 09/12/2026 (`app/tokhai/tu-dong`, `api/admin/tokhai/tu-dong`, chế độ `dongBo` của `tai-file`,
tiện ích `lich.js`, sql 31). Đi cùng: `docs/spec/no-thue.md`. Anh chốt 17/12/2026: "làm trọn bộ".

## 1. Làm gì

Đến giờ, Chrome hiện thông báo "Đến giờ đồng bộ tờ khai". Bấm vào → mở tab **Tự đồng bộ** đã tick sẵn các công ty CẦN QUÉT của
người đó, kèm lý do. Nhân viên bấm "Bắt đầu đồng bộ" rồi gõ mã liên tục; một lượt làm cả hai việc: cập nhật trạng thái hồ sơ
**và** tải tờ khai + thông báo chấp nhận mới về thư mục công ty (hiện phải chạy Đồng bộ rồi Tải file riêng — 4 mã, còn 2 mã).

⚠ **Không có gì chạy khi không có người ngồi máy.** Tiện ích chỉ nhắc giờ và mở trang; mã captcha do người gõ; máy chủ không gọi cổng.

## 2. Quy tắc

### 2.1 Giờ nhắc (một lịch chung cả công ty, bảng `tax_auto_sync_settings`, một dòng)

| Mục | Mặc định |
|---|---|
| Giờ nhắc mọi ngày làm việc | 08:30 |
| Giờ nhắc thêm các ngày quanh hạn nộp | 14:00 |
| Ngày quanh hạn nộp | 18–22 và 28 → 02 (ngày 31 trong danh sách cũng tính cho ngày cuối tháng ngắn) |
| Thứ Bảy, Chủ nhật | không nhắc |
| "Lâu chưa đồng bộ" | 7 ngày |

- Giờ tính theo **giờ Việt Nam**; cách tính nằm MỘT file dùng chung cho tiện ích và app (`chrome-extension/lich.js`).
- Máy tắt lúc tới giờ: mở Chrome muộn quá **2 giờ** thì không nhắc giờ đã qua; đầu trang app vẫn có dải nhắc + nút "Mở danh sách".
- Sửa lịch: quyền mới `manage_tax_auto_sync`, KHÔNG gán sẵn vai trò nào (quản trị luôn có).

### 2.2 Công ty nào "cần quét"

Công ty đã nối tài khoản cổng, tài khoản đang dùng được, và có ÍT NHẤT một lý do:

| # | Lý do | Loại |
|---|---|---|
| 1 | Có tờ khai hạn nộp trong [hôm nay − 30 ngày, hôm nay + 3 ngày] mà chưa thấy trên cổng | nặng |
| 2 | Quá 7 ngày chưa đồng bộ thành công (hoặc chưa lần nào) | nặng |
| 3 | Có hồ sơ nộp trong 31 ngày qua đang chờ thông báo chấp nhận | nhẹ |
| 4 | Có hồ sơ nộp trong 31 ngày qua chưa tải file | nhẹ |
| 5 | Tới lượt tra nợ thuế (theo `docs/spec/no-thue.md` mục 2.1) | — |

- Lý do **nhẹ** chỉ tính khi hôm nay CHƯA quét thành công (không bắt gõ lại mã lúc 14h cho công ty vừa quét 8h30).
- Chỉ có lý do 5 → lượt **chỉ tra nợ**, 1 mã thay vì 2.
- Tài khoản **sai mật khẩu / bị khoá / chỉ đăng nhập VNeID** KHÔNG vào danh sách (thử lại là cổng khoá tài khoản của khách);
  hiện riêng để nhân viên sửa ở Kết nối cổng.
- "Đợt này xong" = đã quét thành công SAU mốc giờ nhắc gần nhất của hôm nay.

### 2.3 Một lượt quét làm gì

1. Đăng nhập (mã 1) → tra hồ sơ **31 ngày gần nhất** (mã 2) → cập nhật trạng thái → tải tờ khai + thông báo CHẤP NHẬN mới → (tới
   lượt thì) tra nợ thuế → đăng xuất.
2. Tải file theo ĐÚNG luật Savitax đang có: cây `7. BỘ BÁO CÁO`, tên `TK_` / `TBCN_`, PDF đúng mẫu cổng, **không tải thông báo
   tiếp nhận**, file đã có trên đĩa thì bỏ qua. Không lấy luật thư mục của Linh Phong.
3. Công ty chưa trỏ thư mục trên máy này: vẫn đồng bộ trạng thái, chỉ không tải file.
4. **Không tải Giấy nộp tiền** ở Tự đồng bộ (vẫn tải ở tab Tải file).
5. Nhịp gọi cổng: chung MỘT hàng đợi 2,2 giây/lượt của tiện ích. Đoạn tra nợ mỗi lúc một công ty.

### 2.4 Ai thấy gì

- **Nhân viên**: danh sách công ty mình phụ trách CHÍNH. Nhân viên phụ không có trong danh sách tự chọn (mỗi công ty một người gõ
  mã — cổng chỉ cho một phiên một tài khoản); cần làm thay thì vẫn dùng Đồng bộ theo lô như hiện nay.
- **Trưởng phòng** (phòng mình làm trưởng) và **quản trị**: thêm bảng "Theo dõi hôm nay" — mỗi nhân viên: số công ty, cần quét, chưa
  quét đợt này, đã quét hôm nay, lỗi hôm nay, tài khoản sai mật khẩu, lần chạy cuối. Chọn xem danh sách của từng nhân viên.
- Bảng theo dõi KHÔNG có tiền, không có mật khẩu.
- **Không nhắc** người không phụ trách chính công ty nào có tài khoản cổng (quản trị, kế toán nội bộ, Kinh doanh, HCNS, Pháp lý):
  app gửi lịch TẮT xuống tiện ích của người đó, không hiện dải nhắc. (Linh Phong tắt theo danh sách Ban Giám đốc; Savitax dùng luật này.)
- Chạy quét đụng mật khẩu cổng → máy chủ kiểm `canAccessCredentials` từng công ty.

## 3. Tiện ích Chrome — bản 1.5 (mọi máy phải cài lại MỘT lần)

- Thêm quyền `alarms` (hẹn giờ) và `notifications` (hiện thông báo); thêm lệnh `datLich`; `ping` trả thêm `coLich`.
- Mã tiện ích cố định `affcgkipcpdjoiednghajbahjanhlnnn` không đổi (giữ trường `key`).
- Đặt số 1.5 vì 1.4 đã dùng cho bản thử Hóa đơn điện tử trên demo (đang gác).
- App vẫn chạy với máy còn bản 1.3: thiếu `coLich` thì không có thông báo Chrome, chỉ có dải nhắc trong app + dòng "cài bản 1.5 để được nhắc giờ".
- **Đề nghị gom luôn mục II.5 của báo cáo rà soát 15/12** vào bản này (tiện ích chỉ nhận các thao tác đã khai, bỏ `localhost` ở bản
  phát hành) để nhân viên không phải cài lại lần hai — anh duyệt 17/12/2026 (câu 2 dưới).

## 4. Câu hỏi còn mơ hồ

| # | Câu hỏi | Em đề nghị | Anh trả lời |
|---|---|---|---|
| 1 | Giờ nhắc mặc định 8h30, thêm 14h00 ngày 18–22 và 28→02 | Giữ; sửa được trong app | Theo đề nghị — 17/12/2026 |
| 2 | Gom sửa II.5 (siết tiện ích) vào bản 1.5 | Có — một lần cài | Theo đề nghị — 17/12/2026 |
| 3 | Nhân viên phụ có vào danh sách tự chọn không | Không (mỗi công ty một người gõ mã) | Theo đề nghị — 17/12/2026 |
| 4 | Ai không bị nhắc | Người không phụ trách chính công ty nào có tài khoản cổng | Theo đề nghị — 17/12/2026 |
| 5 | Giao quyền sửa lịch cho ai | Chỉ quản trị; anh tick thêm sau nếu cần | Theo đề nghị — 17/12/2026 |

## 5. Ca hiếm

| Ca | Xử lý |
|---|---|
| Quá 1000 dòng | nghĩa vụ, hồ sơ, lượt đồng bộ đọc theo lô 300 công ty, lật trang + `.order('id')` |
| Giờ Việt Nam | giờ nhắc, "hôm nay đã quét", mốc đợt đều theo giờ VN; tiện ích và máy chủ dùng chung một file tính |
| Quyền theo phòng | phòng suy từ nhân viên phụ trách (`lib/clientRoom.js`); trưởng phòng chỉ phòng mình làm trưởng; kiêm nhiệm theo `roomsWithRole` |
| Nhiều trang cùng một số | số "cần quét" ở dải nhắc = số ở tab = số ở bảng theo dõi (một hàm `danhGia`) |
| Tab bị ẩn | lượt quét chờ theo giờ thật; báo thức dùng `chrome.alarms`, không dùng `setTimeout` |
| File xuất ra | file tải về giống hệt tab Tải file (cùng một đoạn mã ghi đĩa) |
| Bản clone / bản HTML riêng | chưa chạy sql/71 → dùng lịch mặc định, tab vẫn chạy; clone không có tiện ích 1.5 thì chỉ mất thông báo; `banRoi/` không liên quan |
| Dữ liệu thật | thử bằng công ty tạm; thử cổng thật cần người gõ mã trên máy |
| Bấm 2 lần / 2 người | một công ty đang có lượt chạy dở (`tax_sync_jobs` chưa kết thúc, dưới 10 phút) thì không mở lượt thứ hai; hai máy cùng quét một công ty → máy sau báo "đang có người quét". (Savitax thêm — em chưa thấy chốt này trong gói Linh Phong, kiểm lại khi ghép) |
| Sai mật khẩu giữa lượt | dừng công ty đó, đánh dấu tài khoản, các công ty khác chạy tiếp; lượt sau không tự chọn lại |
| Service worker của tiện ích bị Chrome tắt | báo thức vẫn còn; mở trình duyệt / cập nhật tiện ích thì hẹn lại |

## 6. Bảng ví dụ (bộ kiểm `scripts/test-tokhai-lich.mjs` + `test-tu-dong-bo.mjs`)

### A. Lần nhắc kế tiếp (lịch mặc định, giờ VN)

| # | Bây giờ | Lần nhắc kế tiếp |
|---|---|---|
| A1 | Thứ Ba 08/12/2026 07:00 | 08/12 08:30 |
| A2 | Thứ Ba 08/12/2026 09:00 | 09/12 08:30 (ngày 8 không thuộc ngày quanh hạn) |
| A3 | Thứ Sáu 18/12/2026 09:00 | 18/12 14:00 |
| A4 | Thứ Sáu 18/12/2026 15:00 | Thứ Hai 21/12 08:30 (bỏ cuối tuần) |
| A5 | Thứ Sáu 26/02/2027 09:00 | Thứ Hai 01/03 08:30 (ngày 26/02 không phải ngày cuối tháng) |
| A6 | Chủ nhật 28/02/2027 bất kỳ | Thứ Hai 01/03 08:30 |
| A7 | lịch tắt | không nhắc |
| A8 | báo thức 08:30 nổ lúc 10:00 (máy vừa bật) | vẫn nhắc (trễ 1,5 giờ) |
| A9 | báo thức 08:30 nổ lúc 11:00 | không nhắc (trễ quá 2 giờ) |

### B. Công ty cần quét không (hôm nay 18/12/2026, mốc 08:30)

| # | Tình huống | Cần quét | Lý do hiện |
|---|---|---|---|
| B1 | 01/GTGT T11 hạn 21/12 chưa thấy; đồng bộ lần cuối 15/12 | có | "Sắp tới hạn, chưa thấy tờ khai: 01/GTGT T11 (hạn 21/12)" |
| B2 | tờ khai hạn 20/11 chưa thấy | có | "Quá hạn, chưa thấy tờ khai…" (ưu tiên cao nhất) |
| B3 | đủ tờ khai; đồng bộ lần cuối 10/12 (8 ngày) | có | "8 ngày chưa đồng bộ" |
| B4 | đủ tờ khai; đồng bộ 16/12; 2 hồ sơ chưa tải file; hôm nay chưa quét | có | "2 hồ sơ chưa tải file" |
| B5 | như B4 nhưng 08:45 hôm nay đã quét thành công | không | — |
| B6 | đủ tờ khai, đồng bộ hôm qua, không nợ, chưa qua hạn nào | không | — |
| B7 | như B6 nhưng đang nợ thuế quá hạn, tra hôm qua | có, **chỉ tra nợ** (1 mã) | "Đang nợ thuế quá hạn — xem đã nộp chưa" |
| B8 | như B1 nhưng tài khoản sai mật khẩu | không | hiện riêng "sai mật khẩu — sửa ở Kết nối cổng" |
| B9 | công ty chưa nối tài khoản cổng | không hiện | — |
| B10 | công ty chỉ Dịch vụ khác / đã ngưng | không hiện | — |

### C. Ai thấy công ty nào

| # | Người gọi | Thấy |
|---|---|---|
| C1 | nhân viên A (chính 12 công ty, phụ 3) | 12 công ty; không có bảng theo dõi |
| C2 | trưởng phòng P (phòng có A, B) | công ty của A, B + bảng theo dõi phòng P |
| C3 | trưởng phòng P xin `?nv=` nhân viên phòng khác | danh sách rỗng |
| C4 | nhân viên A xin `?nv=B` | vẫn là danh sách của A |
| C5 | quản trị không phụ trách công ty nào | mặc định "tất cả"; không bị nhắc |

## 7. Việc làm khi anh duyệt (sau Nợ thuế)

1. Bảng lịch + quyền nằm chung `sql/71` (anh chạy một lần cho cả hai phần).
2. Thêm chế độ `dongBo` vào `tai-file` của Savitax (giữ nguyên PDF đúng mẫu cổng, giấy nộp tiền, cây thư mục) — phần ghép nặng nhất.
3. Route `tu-dong`, trang, dải nhắc, tab; tiện ích 1.5 + cập nhật `CAI-DAT.md`, `test-tokhai-tienich`.
4. Bộ kiểm mục 6; thử cổng thật trên máy → anh duyệt lần 2 → đẩy → hướng dẫn nhân viên cài bản 1.5.
