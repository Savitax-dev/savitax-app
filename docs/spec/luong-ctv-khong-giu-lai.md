# Lương CTV — ô tick "Không giữ 20%" cho từng người

*Anh yêu cầu 10/12/2026 (nhân viên lương báo). Trạng thái: ANH ĐÃ DUYỆT SPEC 10/12/2026 — chờ duyệt kết quả.*

## Làm gì

Bảng Lương CTV (`/luong` → tab Lương CTV) đang giữ lại 20% hoa hồng của **mọi** CTV (`GIU_LAI` trong `lib/luong/luongCtv.js`).
Phòng Dakshin chỉ giữ 20% với CTV mới; CTV cũ từ đầu đã không giữ. Thêm ô tick **"Không giữ 20%"** cho từng người.

## Quy tắc

1. Mỗi người có một cờ `staff.khong_giu_lai_ctv` (mặc định KHÔNG tick = giữ 20% như hiện nay). Áp cho mọi phòng remote
   (Dakshin, Danxia, CTV Savitax) — tick theo người, không theo phòng.
2. Người được tick: **giữ lại = 0** → thu nhập = hoa hồng + DVK + trả giữ lại + điều chỉnh; thuế 10% tính trên thu nhập đó.
3. Áp cho cả phần giữ 20% của **thưởng dịch vụ khác** (DVK) của người đó — "không giữ 20% lương" là không giữ khoản nào.
4. Ai tick: người có quyền `manage_payroll` (như nút "Loại khỏi bảng"). Chỉ đổi được khi tháng đang xem **chưa chốt**.
5. Tháng đã chốt KHÔNG đổi (bảng chốt là ảnh chụp). Cờ là trạng thái HIỆN TẠI: mở chốt một tháng cũ rồi chốt lại thì tính theo cờ lúc đó.
6. Người đang có tiền giữ từ trước (sổ `luong_ctv_giu_lai`) mà được tick: tiền cũ vẫn nằm trong sổ, quản trị trả bằng nút
   "Trả giữ lại" như hiện nay — tick không tự trả. *(Hiện sổ trống, chưa tháng nào chốt → không ai có tiền cũ.)*
7. Hiển thị: dưới tên có nhãn "Không giữ 20%"; cột GIỮ LẠI 20% hiện "—". Excel, phiếu lương, file chuyển khoản đi theo số mới.

## Dữ liệu (sql/69 — anh chạy trên Supabase)

`alter table staff add column if not exists khong_giu_lai_ctv boolean not null default false;`
(không grant cho anon / authenticated — đọc ghi qua route `api/admin/luong/ctv`, viec `khong_giu`.)
Chưa chạy SQL thì app đọc như cũ (mọi người giữ 20%), bấm tick báo "Chưa chạy sql/69".

## Câu hỏi còn mơ hồ (anh trả lời ghi vào đây)

1. Có áp cho cả 20% giữ lại của thưởng DVK không? — **Anh chốt: CÓ, không giữ luôn DVK cho đồng bộ** (10/12/2026).
2. Danh sách tick lần đầu: em tick sẵn 6 người Dakshin dưới đây, hay để nhân viên lương tự tick? — **Anh chốt: TICK SẴN** 6 người Dakshin (Mỹ Trang, Lê Thị Hồng, Nguyễn Thị Huệ, Nguyễn Thị Hương, Phùng Thanh Thúy, Trương Thị Thu Hiền) — ghi luôn trong sql/69. Người khác nhân viên lương tự tick.

## Ca hiếm

- Bấm 2 lần / 2 người cùng lúc: cờ là true/false, ghi trùng vô hại.
- Tháng đã chốt: route từ chối như nút "Loại".
- Bản clone: Lương CTV chỉ có ở Savitax (phòng remote) — không ảnh hưởng.

## Bảng ví dụ — số trên màn hình anh gửi (Dakshin), chính là bộ kiểm

| Người | Doanh thu | Hoa hồng 30% | Giữ lại | Thu nhập | Thuế 10% | Thực nhận | Hiện tại thực nhận |
|---|---:|---:|---:|---:|---:|---:|---:|
| Bùi Thị Thu Hằng *(giữ)* | 18.000.000 | 5.400.000 | −1.080.000 | 4.320.000 | −432.000 | **3.888.000** | 3.888.000 |
| Hoàng Minh Huyền *(giữ)* | 2.500.000 | 750.000 | −150.000 | 600.000 | −60.000 | **540.000** | 540.000 |
| Nguyễn Thị Lan *(giữ)* | 40.000.000 | 12.000.000 | −2.400.000 | 9.600.000 | −960.000 | **8.640.000** | 8.640.000 |
| Huỳnh Thị Mỹ Trang *(không giữ)* | 36.000.000 | 10.800.000 | 0 | 10.800.000 | −1.080.000 | **9.720.000** | 7.776.000 |
| Lê Thị Hồng *(không giữ)* | 20.500.000 | 6.150.000 | 0 | 6.150.000 | −615.000 | **5.535.000** | 4.428.000 |
| Nguyễn Thị Huệ *(không giữ)* | 5.000.000 | 1.500.000 | 0 | 1.500.000 | −150.000 | **1.350.000** | 1.080.000 |
| Nguyễn Thị Hương *(không giữ)* | 3.800.000 | 1.140.000 | 0 | 1.140.000 | −114.000 | **1.026.000** | 820.800 |
| Phùng Thanh Thúy *(không giữ)* | 10.500.000 | 3.150.000 | 0 | 3.150.000 | −315.000 | **2.835.000** | 2.268.000 |
| Trương Thị Thu Hiền *(không giữ)* | 7.000.000 | 2.100.000 | 0 | 2.100.000 | −210.000 | **1.890.000** | 1.512.000 |

Thêm ca DVK: người không giữ, thưởng DVK 1.000.000 (hồ sơ còn mở) → giữ DVK = 0 (hiện tại giữ 200.000).
