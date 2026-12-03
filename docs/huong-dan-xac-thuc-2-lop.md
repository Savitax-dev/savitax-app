# Xác thực 2 lớp — Hướng dẫn cho nhân viên

Từ nay **mọi tài khoản app Savitax phải bật xác thực 2 lớp**. Đăng nhập cần **mật khẩu** và **mã 6 số** hiện trên
ứng dụng **Google Authenticator** trong điện thoại của chính mình. Lộ mật khẩu thì người khác cũng không vào được app,
vì không có điện thoại của mình. App giữ mật khẩu thuế, hóa đơn, ngân hàng của khách, nên đây là quy định bắt buộc.

Chỉ làm **một lần**, mất khoảng **3 phút**. Làm trên **máy tính** (mở app như mọi ngày) và **điện thoại** cùng lúc.

Các phần: [cài ứng dụng](#bước-1--cài-google-authenticator-trên-điện-thoại) · [bật 2 lớp](#bước-2--bật-2-lớp-lần-đầu)
· [đăng nhập hằng ngày](#bước-3--đăng-nhập-những-lần-sau) · [đổi / mất điện thoại](#đổi-hoặc-mất-điện-thoại) · [hỏi đáp](#hỏi-đáp)
· [dành cho quản trị](#dành-cho-quản-trị).

---

## Bước 1 — Cài Google Authenticator trên điện thoại

| Điện thoại | Cách cài |
|---|---|
| iPhone | Mở **App Store** → tìm **Google Authenticator** → bấm **Nhận** |
| Android | Mở **CH Play** → tìm **Google Authenticator** → bấm **Cài đặt** |

Cài **đúng ứng dụng của Google** (biểu tượng hình bông hoa nhiều màu, nhà phát triển *Google LLC*). Ứng dụng miễn phí,
không cần đăng nhập Gmail. Mở lần đầu, ứng dụng hỏi đăng nhập tài khoản Google: có thể chọn **Sử dụng mà không cần
tài khoản**. Đăng nhập Google thì mã được sao lưu, đổi điện thoại đỡ phiền hơn (xem [đổi điện thoại](#đổi-hoặc-mất-điện-thoại)).

> Đã quen **Microsoft Authenticator** thì dùng cũng được — cách làm y hệt.

---

## Bước 2 — Bật 2 lớp (lần đầu)

**① Đăng nhập app như mọi ngày** (email + mật khẩu) trên máy tính.

![Đăng nhập bằng email và mật khẩu](img/2lop-01-dang-nhap.png)

**② App hiện khung "Bật xác thực 2 lớp"** có một **mã QR** (ô vuông đen trắng). Chưa bật xong thì chưa vào được app.

![Khung bật xác thực 2 lớp — mã QR (trong ảnh đã làm mờ)](img/2lop-02-quet-qr.png)

**③ Trên điện thoại**, mở **Google Authenticator**:

- Lần đầu dùng: bấm **Bắt đầu** → **Quét mã QR**.
- Đã có mã khác trong ứng dụng: bấm dấu **＋** (góc dưới bên phải) → **Quét mã QR**.

Đưa camera điện thoại vào **mã QR trên màn hình máy tính**. Ứng dụng hiện thêm một dòng **Savitax** kèm email của mình,
dưới là **6 chữ số đổi mỗi 30 giây** (có vòng tròn đếm ngược bên cạnh).

> Camera không quét được (màn hình lóa, điện thoại không cho dùng camera): bấm **＋** → **Nhập khóa thiết lập**. Ô
> *Tài khoản* gõ `Savitax`, ô *Khóa* gõ dãy chữ ở dòng **"Không quét được? Nhập tay khoá: …"** ngay dưới mã QR, loại khóa
> để **Dựa trên thời gian** → **Thêm**.

**④ Gõ 6 số** đang hiện trên điện thoại vào ô `••••••` trên máy tính → bấm **Bật 2 lớp**.

- Gõ kịp trước khi vòng tròn chạy hết. Số vừa đổi thì gõ **số mới**.
- Báo sai mã: chờ số mới rồi gõ lại. Thường do gõ số cũ vừa hết hạn.

Xong là vào thẳng app. Từ giờ **không xóa dòng Savitax** trong Google Authenticator.

---

## Bước 3 — Đăng nhập những lần sau

Sau email + mật khẩu, app hỏi thêm **mã 6 số**: mở Google Authenticator, gõ 6 số của dòng **Savitax** → **Xác nhận**.

![Nhập mã 6 số khi đăng nhập](img/2lop-03-nhap-ma.png)

- Ô **"Không hỏi lại trên máy này trong 30 ngày"** tick sẵn: máy tính ở công ty của mình thì **để nguyên**, 30 ngày mới
  hỏi mã lại một lần (vẫn phải gõ mật khẩu như cũ khi đăng xuất).
- **Máy dùng chung / máy lạ / máy ở quán**: **bỏ tick** ô đó, và nhớ **Đăng xuất** khi xong việc.

Xem tình trạng ở mục **🔐 Bảo mật** (dưới tên mình, góc trên menu trái): khung **Xác thực 2 lớp** hiện **Đang bật**.
Nút **Quên máy này** dùng khi lỡ tick "không hỏi lại" trên máy không phải của mình — lần đăng nhập sau máy đó lại hỏi mã.

![Mục Bảo mật — Xác thực 2 lớp đang bật](img/2lop-04-bao-mat.png)

---

## Đổi hoặc mất điện thoại

Mã 6 số **chỉ nằm trong điện thoại đã quét**. Đổi / mất / cài lại điện thoại mà không chuyển mã thì không đăng nhập được.

| Trường hợp | Làm gì |
|---|---|
| **Đổi điện thoại, máy cũ còn dùng được** | Google Authenticator máy cũ: **☰ / ⋮ → Chuyển tài khoản → Xuất tài khoản** → máy mới mở Google Authenticator → **Nhập tài khoản** → quét mã QR máy cũ hiện. Hoặc: đã đăng nhập tài khoản Google trong ứng dụng thì máy mới đăng nhập đúng tài khoản Google đó, mã tự về. |
| **Mất điện thoại / máy hỏng / lỡ xóa dòng Savitax** | Báo **quản trị** bấm **Đặt lại 2 lớp** cho tài khoản mình. Lần đăng nhập sau app hiện lại mã QR → làm lại [Bước 2](#bước-2--bật-2-lớp-lần-đầu) trên điện thoại mới. |

---

## Hỏi đáp

**Mã báo sai dù gõ đúng số trên điện thoại?**
Giờ trên điện thoại bị lệch. Vào **Cài đặt** điện thoại → **Ngày & giờ** → bật **Tự động**. Android: trong Google
Authenticator → **⋮ → Cài đặt → Hiệu chỉnh thời gian cho mã → Đồng bộ hóa ngay**.

**Có tốn tiền / cần mạng không?**
Không. Ứng dụng miễn phí, tạo mã **không cần mạng hay sóng điện thoại**.

**Mỗi lần mở app đều phải gõ mã?**
Không. Máy đã tick "Không hỏi lại trên máy này" thì 30 ngày mới hỏi một lần. Đăng nhập máy khác mới phải gõ mã.

**Tài khoản dùng chung nhiều người (vd TP Dakshin, TP Danxia)?**
Lúc bật lần đầu, **mọi người dùng chung cùng quét một mã QR** trên điện thoại của mình (ngồi cùng lúc, trước khi bấm
**Bật 2 lớp**). Ai quét rồi đều có mã giống nhau. Bật xong mã QR không hiện lại nữa — người sau muốn thêm thì phải nhờ
quản trị đặt lại rồi cả nhóm quét lại.

**Có lấy mã qua tin nhắn SMS được không?**
Chưa. Công ty sẽ thêm SMS sau. Hiện chỉ dùng Google / Microsoft Authenticator.

**Ứng dụng có đọc dữ liệu điện thoại hay biết mật khẩu app không?**
Không. Ứng dụng chỉ giữ một khóa bí mật để tính ra 6 số theo giờ; không biết mật khẩu, không gửi gì về Savitax.

---

## Dành cho quản trị

- Bật bắt buộc từ 03/12/2026 (`BAT_BUOC_HAI_LOP` trong `lib/haiLop.js`). Ai chưa bật: đăng nhập xong app chỉ hiện mã QR,
  máy chủ từ chối mọi yêu cầu tới khi bật xong — kể cả phiên đang mở sẵn (tải lại trang là về màn quét QR).
- **Quản lý nhân viên**: cột cạnh tên có biểu tượng 🔐 xanh = đã bật, 🔓 xám = chưa bật. Bấm 🔐 = **Đặt lại 2 lớp** (nhân
  viên mất / đổi điện thoại). Đặt lại xong nhân viên tự quét lại ở lần đăng nhập sau.
- Tài khoản quản trị cũng bắt buộc. Nên quét mã QR của tài khoản quản trị trên **2 điện thoại** lúc bật (một cái cất dự
  phòng) — mất điện thoại mà không còn quản trị nào khác đăng nhập được thì phải nhờ kỹ thuật gỡ trong Supabase.
