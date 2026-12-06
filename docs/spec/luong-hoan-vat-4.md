# Spec — Lương: Hoàn 4% VAT

Trạng thái: **ANH ĐÃ DUYỆT 06/12/2026** — đã code, bộ kiểm `scripts/test-luong-dieu-chinh.mjs` (khoá theo bảng ví dụ mục 5).

Anh trả lời: Q1 **nhập thẳng số tiền hoàn** (lúc đầu anh chọn nhập giá trị hóa đơn để app tính 4%, anh đổi lại cùng ngày
06/12) · Q2 **không** áp Lương CTV · Q3 thêm thẻ
**"Hoàn 4% VAT"** vào ô trống hàng 2 (không cộng vào chi phí lương) · Q4 cách ẩn **đúng**.

## 1. Làm gì

Nhân viên mang hóa đơn về công ty thì được hoàn 4% VAT. Kế toán nội bộ nhập số tiền hoàn của từng nhân viên vào bảng
lương tháng. Khoản này cộng THẲNG vào thực lĩnh, KHÔNG tính thuế TNCN.

## 2. Quy tắc

1. **Ai nhập**: kế toán nội bộ (quyền `manage_payroll`), ở tab Bảng lương, TRƯỚC khi chốt — cùng hộp nhập với Phụ cấp /
   Điều chỉnh, thêm loại thứ ba **"Hoàn 4% VAT"**. Nhân viên không tự khai.
2. **Mỗi khoản = một hóa đơn**: kế toán nhập thẳng **số tiền hoàn** (số dương, tối đa 1 tỷ); **bắt buộc nội dung** (vd: "HĐ 0001234 ngày 05/11 — Cty ABC"). Một
   người một tháng có thể nhiều hóa đơn, app cộng lại.
3. **Không tính thuế TNCN, không tính BHXH**: hoàn VAT KHÔNG cộng vào "thu nhập" → thuế, BHXH, KPCĐ, Đoàn phí giữ nguyên.
4. **Thực lĩnh** = thu nhập − BHXH − KPCĐ − Đoàn phí − thuế TNCN **+ Hoàn 4% VAT**.
5. **File chuyển khoản ngân hàng**: số tiền = thực lĩnh ở trên (đã gồm hoàn VAT).
6. **Ẩn khi không có**:
   - Bảng lương: cột "Hoàn 4% VAT" chỉ hiện khi tháng đó có ít nhất 1 người có khoản; người không có thì ô trống.
   - Phiếu lương nhân viên: chỉ hiện dòng "Hoàn 4% VAT" nếu người đó có khoản.
   - Excel bảng lương: có cột riêng, người không có để trống.
7. **Chốt / mở chốt**: bản chốt chụp nguyên khoản hoàn như các khoản khác; mở chốt thì sửa được.
8. **Lưu ở đâu**: dùng chung bảng `luong_dieu_chinh` (cột `chi_tiet`, loại mới `hoan_vat`) — **không cần chạy SQL mới**.

## 3. Câu hỏi em cần anh trả lời

| # | Câu hỏi | Em đề xuất |
|---|---|---|
| Q1 | Kế toán nhập **số tiền hoàn** (vd 400.000), hay nhập **giá trị hóa đơn** để app tự tính 4%? | Nhập số tiền hoàn (đúng lời anh), nội dung ghi số hóa đơn |
| Q2 | Có áp cho **Lương CTV** (phòng remote) không? | Không — chỉ bảng lương nhân viên |
| Q3 | Thẻ "Chi phí lương công ty" có cộng khoản hoàn VAT không? | Không — tách riêng, hiện thẻ "Hoàn 4% VAT" tổng tháng |
| Q4 | Ẩn như mục 6 (ẩn cột khi cả tháng không ai có; phiếu chỉ hiện khi người đó có) có đúng ý anh không? | Như mục 6 |

## 4. Ca hiếm đã rà (theo danh sách AGENTS.md)

- **Bấm 2 lần / 2 người cùng lúc**: lưu = ghi đè cả danh sách khoản của người đó (như Phụ cấp hiện nay), không cộng dồn → không trùng.
- **Số âm / quá lớn**: chặn hoàn VAT ≤ 0 và > 1 tỷ.
- **Người không có dòng lương tháng đó** (chưa đặt lương): không nhập được hoàn VAT — hộp nhập ẩn lựa chọn, máy chủ chặn
  (không thì thực lĩnh = khoản hoàn nhưng không vào file chuyển khoản / phiếu → tiền không ai trả). Soát độc lập 06/12 bắt được.
- **Người phòng remote / CTV**: máy chủ chặn hoàn VAT; bảng CTV không nạp dòng hoàn VAT, lưu bên CTV giữ nguyên dòng đó (trước
  khi vá: lưu bên CTV sẽ đổi khoản hoàn thành "điều chỉnh" chịu thuế). Soát độc lập 06/12 bắt được.
- **Người thử việc (thuế 10%) / ô "Không áp dụng thuế TNCN"**: hoàn VAT vẫn KHÔNG chịu thuế, chỉ cộng vào thực lĩnh.
- **Bản chốt cũ** (trước khi có tính năng): không có khoản hoàn → hiện như cũ, không đổi số.
- **Gửi lại phiếu**: thêm hoàn VAT làm thực lĩnh đổi → phiếu đã xác nhận phải xác nhận lại (luật có sẵn).

## 5. Ví dụ bằng số (= bộ kiểm, duyệt xong là khoá)

| Ca | Thu nhập | Tham gia BHXH (lương đóng) | Khấu trừ BHXH+KPCĐ+Đoàn phí | Thuế TNCN | Hoàn 4% VAT | Thực lĩnh |
|---|---:|---|---:|---:|---:|---:|
| A — có BHXH, không hoàn | 20.000.000 | Có (8.000.000) | 920.000 | 183.000 | 0 | 18.897.000 |
| B — như A, hoàn 1.200.000 | 20.000.000 | Có (8.000.000) | 920.000 | **183.000** (không đổi) | 1.200.000 | **20.097.000** |
| C — thử việc, hoàn 400.000 | 10.000.000 | Không | 0 | **1.000.000** (10% của 10tr, không phải 10,4tr) | 400.000 | **9.400.000** |
| D — 2 khoản 250.000 + 150.000 | 10.000.000 | Không | 0 | 1.000.000 | 400.000 | 9.400.000 |
| E — số tiền hoàn âm / 0 / quá 1 tỷ | — | — | — | — | — | **Báo lỗi**, không lưu |
| F — thiếu nội dung | — | — | — | — | 300.000, nội dung trống | **Báo lỗi**, không lưu |

Nếu tính sai (hoàn VAT bị tính thuế), ca C sẽ ra thuế 1.040.000 và thực lĩnh 9.360.000 — bộ kiểm phải bắt được.

## 6. Việc sẽ làm sau khi anh duyệt

`lib/luong/dieuChinh.js` (loại mới + tổng) · `bangLuong.js` (thực lĩnh) · `components/luong/HopDieuChinh.js`,
`BangLuong.js`, `PhieuLuongCuaToi.js` (nhập + hiện/ẩn) · `excel.js` (cột) · route chốt · bộ kiểm
`scripts/test-luong-dieu-chinh.mjs` thêm 6 ca trên · `lib/luong/README.md`.
