# Quy tắc truy cập dữ liệu — app.savitax.vn (áp dụng từ 07/12/2026)

## 1. Quy tắc chung: một luật cho MỌI bảng

App dùng Supabase. Trình duyệt chỉ có khoá công khai (anon key) và phiên đăng nhập của người dùng. Hai vai trò mà
khoá này mang tới database là `anon` (chưa đăng nhập) và `authenticated` (đã đăng nhập).

| Vai trò gọi thẳng database | Đọc (SELECT) | Thêm (INSERT) | Sửa (UPDATE) | Xoá (DELETE) | Gọi hàm (RPC) |
|---|---|---|---|---|---|
| `anon` — chưa đăng nhập | Không | Không | Không | Không | Không |
| `authenticated` — đã đăng nhập, kể cả quản trị, kể cả đã qua 2 lớp | Không | Không | Không | Không | Không |

Luật này áp cho **mọi bảng, view, sequence, hàm trong schema `public`**, không có ngoại lệ (file `sql/67`):

- **Thu hồi toàn bộ quyền** của `anon` và `authenticated` trên mọi bảng, view, sequence, hàm. Bảng tạo sau này cũng
  không tự có quyền: đã đổi `default privileges`.
- **RLS bật trên mọi bảng** và **không còn policy nào**. Lớp này đứng sau lớp thu hồi quyền, nên dù sau này lỡ cấp lại
  quyền bảng thì cũng vẫn 0 dòng.
- **Đăng ký tài khoản công khai đã tắt.** Tài khoản chỉ do quản trị tạo, qua API máy chủ.

## 2. Dữ liệu đi qua đâu

Mọi đọc/ghi nghiệp vụ đi qua API của app (`/api/admin/**`), chạy trên máy chủ. Mỗi route:

1. Kiểm phiên đăng nhập.
2. Nếu tài khoản đã bật 2 lớp thì phiên phải đủ 2 lớp (`aal2`); phiên chỉ có mật khẩu bị trả 401. Hiện 2 lớp đang
   **bắt buộc** với mọi nhân viên.
3. Lấy vai trò từ bảng `staff` ở máy chủ, **không bao giờ** từ `user_metadata`.
4. Kiểm quyền theo bảng phân quyền và phạm vi: nhân viên chỉ thấy công ty mình phụ trách, trưởng phòng chỉ thấy phòng
   mình, quản trị thấy tất cả.

Chỉ máy chủ giữ khoá `service_role`. Trình duyệt không bao giờ nhận khoá này.

Ngoài ra:

- Mọi trang (trừ `/login`) chưa có phiên thì bị chuyển về `/login`.
- Có các header CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy.
- CORS chỉ cho `app.savitax.vn`.

## 3. Danh sách bảng (75 bảng + 4 view)

Cả 79 bảng/view dưới đây đều theo đúng luật ở mục 1:

clients, staff, rooms, roles, permissions, role_permissions, service_fees, task_definitions, task_records,
client_secondary_staff, client_change_log, client_credentials, debt_rollovers, staff_extra_roles, debt_records,
hcns_clients, hcns_service_fees, hcns_service_templates, hcns_service_template_tasks, hcns_case_services,
hcns_case_service_tasks, hcns_case_service_status_log, hcns_case_payments, hcns_case_notes, hcns_case_note_reads,
hcns_recurring_tasks, sales_leads, sales_quotes, sales_lead_activities, sales_channels, bank_transactions,
bank_action_logs, other_services, other_service_payments, debt_writeoffs, kpi_violations, hcns_headcount,
tax_accounts, tax_filing_types, tax_filings, tax_notices, tax_obligations, tax_holidays, tax_client_filings,
tax_sync_jobs, tax_access_logs, checklist_reviews, mail_evidence, hoadon_tai_khoan, hoadon_dau_vao, luong_cap_bac,
luong_nhan_vien, luong_ngay_le, luong_cham_cong, luong_cham_cong_log, luong_dvk_khai, luong_bang_chot,
luong_dieu_chinh, luong_phieu_xac_nhan, luong_ngan_hang, luong_hoa_hong_bac, luong_hoa_hong_so, luong_ctv_chot,
luong_ctv_giu_lai, luong_ctv_phieu, sales_quote_items, sales_contract_payments, sales_bonus_reports,
sales_bonus_settings, sales_staff_bonus, bao_cao_khach, zalo_tin_nhan, zalo_nhom, zalo_mau_anh, zalo_gui;
view: client_change_log_readable, client_credentials_readable, room_kpi, staff_kpi.

## 4. Đã kiểm trên production ngày 07/12/2026

Bộ kiểm cố định `scripts/test-khoa-rls.mjs`, chạy lại sau mọi thay đổi phân quyền. Kết quả **Đạt**:

| Báo cáo | Cách thử | Kết quả |
|---|---|---|
| 1 | Chỉ anon key, đọc 79 bảng/view | 0 dòng ở mọi bảng |
| 3 | Đăng ký tài khoản mới | Đã tắt (`disable_signup = true`) |
| 2 | Tài khoản đăng nhập được nhưng không phải nhân viên | 0 dòng. Thêm / sửa / xoá công ty, tự chèn `staff` role admin, thêm vai trò: đều bị từ chối |
| 2, 2b, 4 | **Nhân viên thật, quyền thấp nhất, đã bật 2 lớp.** Thử 2 phiên: chỉ mật khẩu (`aal1`) và đủ 2 lớp (`aal2`) | Cả hai phiên: 0 dòng ở 79 bảng/view. Tự đổi `staff.role = admin`, sửa / xoá công ty mình phụ trách, tự gán quyền đều bị từ chối (lỗi 42501 *permission denied*). PostgREST không còn mở bảng / hàm nào. Vai trò kiểm lại sau thử vẫn là `staff` |
| 4 | Gọi API app bằng phiên chỉ mật khẩu của tài khoản đã bật 2 lớp | API trả 401. Phiên đủ 2 lớp trả 200 |
| 10 | Đăng nhập sai nhiều lần / dò mật khẩu tự động | Đã bật CAPTCHA (Cloudflare Turnstile) ở Supabase Auth: mọi lượt đăng nhập mật khẩu thiếu mã CAPTCHA bị từ chối (`captcha_failed`), kể cả gọi thẳng API. Giới hạn số lượt đăng nhập theo IP đã hạ. 2 lớp bắt buộc: đoán trúng mật khẩu vẫn không vào được |
| 5 | Mở trang khi chưa đăng nhập | Chuyển về `/login`; đủ các header bảo mật |

Tài khoản và dữ liệu thử đều tạo tạm rồi xoá ngay sau khi kiểm. Đã soát lại: 0 dòng còn sót.

Ai có quyền vào SQL Editor của project có thể tự xác nhận bằng ba câu dưới đây. Cả ba phải trả **0 dòng**:

```sql
select grantee, table_name, privilege_type from information_schema.role_table_grants
 where table_schema = 'public' and grantee in ('anon', 'authenticated');
select schemaname, tablename, policyname from pg_policies where schemaname = 'public';
select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity;
```

## 5. Các bản khác dùng chung bộ mã

Các đơn vị dùng bản sao của bộ mã này đều đã có bản vá tương tự trong mã nguồn. Mỗi bản có database riêng và chỉ an
toàn khi đã đủ ba bước: **(1)** deploy mã mới, **(2)** chạy file khoá SQL trên database của bản đó, **(3)** chạy bộ kiểm
ra Đạt. Bản nào chưa xong bước (3) thì chưa được coi là đã vá.
