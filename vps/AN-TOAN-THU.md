# Cập nhật VPS 15/12/2026 — kiểm người gửi thư + chứng chỉ máy chủ thư

Theo báo cáo rà soát mã nguồn 15/12/2026 (II.1, III.2, III.21). Bốn file phải chép **cùng lúc**:

| File | Đổi gì |
|---|---|
| `an_toan_thu.py` (MỚI) | Hàm dùng chung: kết nối hộp thư CÓ kiểm chứng chỉ; kiểm người gửi theo danh sách + kết quả SPF/DKIM do Gmail ghi |
| `app_sync.py` | Thư ACB và file sao kê Techcombank chỉ nhận từ người gửi được phép và không bị giả danh |
| `mail_sync.py` | Gửi thêm lên app: giờ máy chủ thư nhận (`received_at`) và kết quả kiểm người gửi (`xac_thuc`) |
| `zalo_label.py` | Chỉ đổi cách kết nối (có kiểm chứng chỉ) |

App (`/api/mail/incoming`) đã nhận được cả bản cũ lẫn bản mới của `mail_sync.py`, nên **đẩy app trước, cập nhật VPS sau**
không làm gãy gì. Ngược lại (VPS mới, app cũ) cũng chạy — app cũ bỏ qua hai trường mới.

## 1. Sao lưu rồi chép

```bash
ssh root@103.126.161.187 'cd /root/acb_zalo && mkdir -p _truoc_1215 && cp app_sync.py mail_sync.py zalo_label.py _truoc_1215/'
scp vps/an_toan_thu.py vps/test_an_toan_thu.py vps/app_sync.py vps/mail_sync.py vps/zalo_label.py root@103.126.161.187:/root/acb_zalo/
```

## 2. Chạy thử TRƯỚC KHI để cron chạy — không gửi gì, không ghi file

```bash
cd /root/acb_zalo
python3 test_an_toan_thu.py          # phải ra "DAT"
python3 app_sync.py --dry            # ACB
python3 app_sync.py --tcb --dry      # Techcombank
python3 mail_sync.py --dry           # mail báo cáo: cột thứ ba phải là "dat" với thư nhân viên
tail -30 app_sync.log                # xem các dòng "BO QUA ..."
```

**Nhìn kỹ các dòng `BO QUA`**: nếu thư THẬT của ngân hàng / sao kê nhân viên chuyển tiếp bị bỏ qua thì sửa danh sách ở
bước 3 rồi chạy lại `--dry`. Thư bị bỏ qua ở lần `--dry` KHÔNG bị đánh dấu, lần sau vẫn đọc lại.

⚠ Cron đang chạy mỗi 2 phút: chép file xong là lượt cron kế tiếp dùng bản mới ngay. Muốn chắc thì tạm khoá cron
(`crontab -e`, thêm `#` đầu 4 dòng app_sync / mail_sync), thử xong mở lại. Thư ngân hàng về trong lúc khoá không mất —
script quét lại 7 ngày.

## 3. Danh sách người gửi được phép (tuỳ chọn, trong `app_sync.json`)

```json
{
  "app_url": "https://app.savitax.vn",
  "secret": "...",
  "acb_senders": ["mailalert@acb.com.vn"],
  "tcb_senders": ["@savitax.vn", "@techcombank.com.vn"],
  "kiem_xac_thuc": true
}
```

- Không khai `acb_senders` → dùng `acb_sender` trong `config.json` (địa chỉ đang lọc từ trước).
- Không khai `tcb_senders` → `@savitax.vn`, `@techcombank.com.vn` và chính hộp thư này (tự chuyển tiếp).
  Sao kê do ai chuyển tiếp từ hộp thư cá nhân (gmail…) thì phải thêm ĐÚNG địa chỉ đó vào đây.
- `"@ten.mien"` = mọi địa chỉ của đúng tên miền đó; ghi cả địa chỉ thì chỉ đúng địa chỉ đó.
- `kiem_xac_thuc: false` = chỉ lọc theo danh sách, KHÔNG kiểm giả danh. Chỉ dùng tạm khi thư thật bị từ chối vì tên
  miền người gửi chưa cấu hình SPF/DKIM — và báo lại để sửa SPF/DKIM, vì dòng From ai cũng tự ghi được.

## 4. Thư nào bị từ chối thì sao

- **Ngân hàng** (`app_sync.py`): ghi `BO QUA ... tu <địa chỉ>: lý do` vào `app_sync.log`, không gửi lên app. Thêm người gửi
  vào danh sách xong muốn đọc lại thư đó: xoá UID tương ứng trong `app_scanned_uids.json` (hoặc xoá cả file — chỉ chậm một lượt).
- **Mail báo cáo** (`mail_sync.py`): vẫn gửi lên app kèm kết quả; app KHÔNG tick và ghi lý do ở trang Nhật ký mail báo cáo
  (mục "chưa khớp"): "người gửi không phải nhân viên" hoặc "không qua kiểm xác thực người gửi". Trưởng phòng / quản trị tick hỗ trợ.

## 5. Lùi lại

```bash
ssh root@103.126.161.187 'cd /root/acb_zalo && cp _truoc_1215/*.py .'
```
