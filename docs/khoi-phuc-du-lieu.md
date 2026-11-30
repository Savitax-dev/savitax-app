# Sao lưu và khôi phục dữ liệu app Savitax

## 1. Đang sao lưu những gì

Mỗi đêm lúc **2h sáng** (`/api/cron/backup`, lịch ở `vercel.json`), app tự chụp toàn bộ dữ liệu thành một file
`backup-<ngày>.json.gz` (khoảng 2,4 MB):

| Nơi lưu | Khi nào | Giữ bao lâu |
|---|---|---|
| **Google Drive** (thư mục backup riêng) | Mỗi đêm | 30 đêm gần nhất + bản ngày 01 hằng tháng trong 24 tháng |
| **Email quản trị** (kèm file) | Sáng thứ Bảy; đêm nào **có lỗi** thì báo ngay | Theo hộp thư |
| **Supabase Storage** `db-backups` | Mỗi đêm | 14 đêm + các thứ Bảy trong 8 tuần |

File đính kèm hồ sơ khách (mọi kho trong Supabase Storage) được chép sang Drive, thư mục `Tep dinh kem`, mỗi đêm chép phần mới.
Thứ Bảy chép thêm một bản vào `db-backups/files/<ngày>/`.

**Không có trong backup — phải cất riêng:**

- Các biến môi trường trên Vercel. Quan trọng nhất là **`TAX_ENC_KEY`**: mất khoá này thì mật khẩu thuế / ngân hàng / hoá đơn của
  khách **không mở lại được**, dù còn đủ file backup.
- Mật khẩu đăng nhập và xác thực 2 lớp của nhân viên (Supabase không cho xuất).
- Cấu hình trên VPS (đồng bộ ngân hàng), mã tiện ích Chrome.
- Dữ liệu app Pháp lý bản thử (schema `legal`).

## 2. Lỡ xoá nhầm một số dòng (app vẫn chạy)

Tải file backup của đêm gần nhất về máy (để ngoài thư mục mã nguồn), rồi xem trước:

```powershell
node --env-file=.env.local scripts/khoi-phuc-tu-backup.mjs D:\backup\backup-2026-12-05.json.gz --bu-thieu service_fees,debt_rollovers
```

Lệnh chỉ **thêm lại dòng đang thiếu**, không sửa dòng đang có. Xem kỹ số dòng thiếu: có thể người dùng cố ý xoá. Đúng thì thêm
`--ghi`.

## 3. Mất hẳn cơ sở dữ liệu — dựng lại từ đầu

1. **Tạo project Supabase mới** (region Singapore). Lấy URL, anon key, service_role key.
2. **Lấy file**: tải bản backup mới nhất + thư mục `Tep dinh kem` từ Google Drive về máy, ví dụ `D:\backup`.
3. **Xuất cấu trúc bảng**:

   ```powershell
   node scripts/khoi-phuc-tu-backup.mjs D:\backup\backup-2026-12-05.json.gz --xuat-sql D:\backup\sql
   ```

   Mở Supabase → SQL Editor của project **mới**, dán và chạy lần lượt `cau-truc-1.sql`, `cau-truc-2.sql`, `cau-truc-3.sql`.
4. **Tạo `.env.khoiphuc`** ở thư mục mã nguồn (git bỏ qua file này), điền của project **mới**:

   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<project mới>.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=<service_role của project mới>
   KHOIPHUC_MAT_KHAU=<mật khẩu đăng nhập đầu tiên của quản trị>
   ```

5. **Xem trước**, thấy "project đích nhận được bản backup này" mới đi tiếp:

   ```powershell
   node --env-file=.env.khoiphuc scripts/khoi-phuc-tu-backup.mjs D:\backup\backup-2026-12-05.json.gz --tep "D:\backup\Tep dinh kem"
   ```

6. **Khôi phục thật**: lệnh trên thêm `--ghi --quan-tri <email quản trị>`. Cuối lệnh phải hiện **"✅ DỮ LIỆU KHỚP HOÀN TOÀN"**.
7. SQL Editor: chạy `sau-khi-nap.sql`.
8. **Vercel**: đổi `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` sang project mới, **giữ
   nguyên `TAX_ENC_KEY`** và các biến khác → Redeploy.
9. Đăng nhập bằng email quản trị, kiểm vài công ty (phí, nợ tồn, checklist). Ở Quản lý nhân viên, đặt lại mật khẩu cho nhân viên;
   ai dùng 2 lớp thì bật lại.
10. Xoá `.env.khoiphuc` và thư mục `D:\backup`.

Lệnh dừng giữa chừng (mất mạng) thì project mới đã có dữ liệu dở, chạy lại sẽ bị chặn: xoá project đó, tạo project khác, làm lại từ
bước 1.

**Chốt an toàn:** lệnh khôi phục toàn bộ từ chối chạy vào project của app đang dùng, và từ chối project đã có khách hàng.

## 4. Đã thử những gì (30/11/2026)

Dựng lại trên một Postgres trống ở máy, từ chính file do đường backup mới tạo ra: 61 file cấu trúc không lỗi, 67/67 tài khoản giữ
nguyên id, 36.046/36.047 dòng nạp được (dòng còn lại của Zalo Bot đang gác), 368.785 ô so lại khớp hết, 20/20 file đính kèm. Chưa thử
trên một project Supabase mới thật.

Thêm bảng mới: có file trong `sql/` **và** tên trong `TABLES` của `app/api/cron/backup/route.js`. Kiểm: `node scripts/test-sao-luu.mjs`.
