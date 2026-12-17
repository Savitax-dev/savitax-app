# Khoá tick tay việc "Gửi mail bộ báo cáo" — tick tự động theo mail

Trạng thái: **anh duyệt lần 1 ngày 14/12/2026** (trả lời 3 câu ở mục 4); mã đã viết + thử trên máy, chờ anh duyệt kết quả. Anh yêu cầu 14/12/2026: "khoá check gửi mail ở checklist công việc,
tick tự động từ mail trả về, TP và admin có quyền tick hỗ trợ cho nhân viên".

## 1. Làm gì

Việc "Gửi mail bộ báo cáo thuế …" trong Checklist công việc chỉ còn được tick theo MAIL THẬT nhân viên gửi khách (có CC hộp
công nợ — đường ống đang chạy từ 15/10/2026). Nhân viên không tự tick ô này nữa. Mail không tự khớp được thì trưởng phòng
hoặc quản trị tick hỗ trợ, có ghi lý do.

Lý do: giờ tick tay không phải giờ việc xong (nhân viên gửi xong 5–30 phút mới tick, hoặc tick theo đợt), và tick tay không
chứng minh đã gửi. Giờ gửi mail mới là mốc đúng để chấm đúng hạn / trễ hạn.

## 2. Số liệu thật (đọc 14/12/2026)

| | |
|---|---|
| Mail về app tháng 10/2026 | 255 lá, tự khớp 225 (88%) |
| Checklist tháng 10/2026 (kỳ Quý 3 + tháng 9): việc gửi mail đã tick | 273 |
| … trong đó có mail khớp | 219 (80%) |
| … tick tay, KHÔNG có mail nào khớp | 54 (45 việc quý, 9 việc tháng) |
| Mail về từ 01/11 | 33 lá, 7 lá chưa khớp (sai tên / thiếu kỳ / công ty đã ngưng) |
| Mail mới nhất app nhận được | 03/12/2026 — đã 11 ngày không có lá nào |

Hệ quả phải biết trước khi khoá: nếu nhân viên giữ thói quen cũ thì khoảng **1/5 việc** sẽ phải nhờ trưởng phòng tick.

## 3. Quy tắc

1. **Việc bị khoá** = việc trong checklist mẫu có tên bắt đầu bằng "Gửi mail bộ báo cáo thuế" (17 việc: tháng 1–12 của công
   ty khai tháng, tháng 1, 4, 7, 10 của công ty khai quý). Nhận theo TÊN việc, một hàm `laViecKhoaTickMail(ten)`.
   - CHƯA khoá "Gửi mail bộ báo cáo tài chính năm" (3 việc): app chưa từng nhận lá mail BCTC năm thật nào để kiểm; công ty
     khai quý có việc này ở cả tháng 3 lẫn tháng 4 mà app chỉ biết tick tháng 3. Khoá sau mùa BCTC 2026.
   - KHÔNG khoá "Gửi mail sổ sách kế toán cho khách hàng" (1 việc): app không đọc loại mail này.
2. **Nhân viên** (kể cả nhân viên phụ trách chính): bấm tick việc bị khoá → máy chủ từ chối, giao diện hiện ổ khoá và câu
   "Tự tick khi mail gửi khách về hộp công nợ — cần hỗ trợ thì báo trưởng phòng".
3. **Tick hỗ trợ**: quản trị, hoặc người đang làm TRƯỞNG đúng phòng của công ty đó (phòng suy từ nhân viên phụ trách). Bắt
   buộc ghi lý do (tối thiểu 5 ký tự). Lưu: ai tick hộ (người làm = người bấm), lúc nào, lý do (cột ghi chú có sẵn của dấu tick,
   "Tick hỗ trợ: …") — hiện ở dòng việc và ở Nhật ký làm việc.
4. **Giờ hoàn thành khi tick hỗ trợ** = giờ trưởng phòng / quản trị bấm. Qua hạn thì tính trễ; ca oan quản trị sửa "trễ → đúng hạn".
5. **Bỏ tick**: không đổi (quyền `uncheck_task` + đúng phạm vi công ty). Bỏ tick xong muốn tick lại thì theo luật trên.
6. **Tự tick theo mail**: không đổi. Bốn luật cũ giữ nguyên (chỉ tick không bỏ tick; việc đã tick giữ nguyên giờ cũ; mơ hồ
   thì không tick; chưa ghi được bằng chứng thì không tick).
7. **Áp dụng** cho mọi kỳ chưa tick kể từ lúc bật. Việc đã tick trước đó giữ nguyên.
8. Công tắc `KHOA_TICK_MAIL` ở một chỗ (`lib/khoaTickMail.js`) — tắt là về như cũ.
9. Không đổi cách tính KPI. Bản clone không có đường ống mail: công tắc đọc theo biến môi trường `MAIL_WEBHOOK_SECRET` —
   không có thì không khoá.

## 4. Câu hỏi cần anh chốt

| # | Câu hỏi | Em đề nghị | Anh chốt |
|---|---|---|---|
| 1 | Trưởng phòng tick hỗ trợ thì giờ hoàn thành lấy giờ nào? | Giờ TP bấm. Qua hạn thì tính trễ; ca oan thì quản trị sửa "trễ → đúng hạn" như hiện nay. | **Giờ TP bấm** |
| 2 | Đường ống mail hỏng (VPS chết, hộp thư đổi mật khẩu) thì sao? | VPS báo nhịp mỗi lượt chạy; quá 3 giờ không có nhịp thì app tự MỞ khoá và báo đỏ. Cần anh cập nhật một file trên VPS. | **Không làm thêm — đường ống hỏng thì TP / quản trị tick hỗ trợ** |
| 3 | Có khoá luôn việc "Gửi mail bộ báo cáo tài chính năm" không? | Chưa — khoá sau khi mùa BCTC có mail thật để kiểm. | **Chưa khoá** |

## 5. Ca hiếm

- **Hai người bấm cùng lúc / bấm 2 lần**: route tick đọc trạng thái thật rồi mới ghi; đã tick thì trả nguyên dòng cũ.
- **Mail về SAU khi TP đã tick hỗ trợ**: giữ nguyên dấu của TP (luật "đã tick giữ nguyên giờ cũ"), chỉ lưu thêm bằng chứng.
- **Kiêm nhiệm**: trưởng phòng A kiêm nhân viên phòng B không tick hỗ trợ được công ty phòng B.
- **Công ty chưa có nhân viên phụ trách** (không suy ra phòng): chỉ quản trị tick hỗ trợ.
- **Giờ Việt Nam**: đúng hạn / trễ vẫn do `lib/deadline.js` xét theo giờ VN; không thêm phép tính ngày mới.
- **Hộ kinh doanh, công ty chỉ Dịch vụ khác**: không có việc này trong checklist → không ảnh hưởng.
- **Phòng HCNS**: checklist HCNS là bảng khác, không đụng.
- **Trang khác cũng tick được việc** (trang Phòng, Checklist tổng): mọi chỗ đều gọi chung route `task-toggle` → chặn ở máy
  chủ là đủ; giao diện chỉ làm mờ.

## 6. Bảng ví dụ (= bộ kiểm)

Công ty X thuộc phòng P1, nhân viên chính An, trưởng phòng P1 là Bình, trưởng phòng P2 là Cúc. Việc V = "Gửi mail bộ báo
cáo thuế tháng 11 …" của checklist tháng 12/2026, hạn ngày 30.

| # | Ai làm gì | Kết quả |
|---|---|---|
| 1 | An bấm tick V | Từ chối (403), V vẫn chưa tick |
| 2 | An gửi mail đúng tiêu đề lúc 10:05 ngày 28/12, có CC | V tự tick, giờ hoàn thành 10:05 ngày 28/12, người làm = An, đúng hạn |
| 3 | Bình tick hỗ trợ V, không ghi lý do | Từ chối, báo thiếu lý do |
| 4 | Bình tick hỗ trợ V ngày 29/12, lý do "khách nhận qua Zalo, mail lỗi" | V tick, người tick hộ = Bình, có lý do, đúng hạn |
| 5 | Cúc (trưởng phòng khác) tick hỗ trợ V | Từ chối (403) |
| 6 | Quản trị tick hỗ trợ V có lý do | V tick |
| 7 | An bấm tick việc "Nộp báo cáo thuế tháng 11" (không phải việc gửi mail) | Tick bình thường như cũ |
| 8 | An bấm tick "Gửi mail bộ báo cáo tài chính năm" | Tick bình thường (chưa khoá — câu hỏi 3) |
| 9 | Bình đã tick hỗ trợ ngày 29/12; mail của An về ngày 30/12 | Giữ dấu ngày 29/12 của Bình, lưu thêm bằng chứng mail |
| 10 | Công tắc tắt, An bấm tick V | Tick bình thường như cũ |
