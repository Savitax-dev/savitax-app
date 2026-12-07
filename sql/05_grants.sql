-- Cấp quyền cho các role chuẩn của Supabase/PostgREST trên các bảng vừa tạo bằng SQL thô.
-- Khi tạo bảng qua Table Editor (giao diện Dashboard), Supabase tự động GRANT cho anon/
-- authenticated/service_role — nhưng tạo bằng SQL Editor (như 00_bootstrap_core_tables.sql)
-- thì KHÔNG tự động, dẫn tới lỗi "permission denied for table..." kể cả với service_role key
-- (dù service_role bỏ qua RLS, vẫn cần GRANT ở tầng Postgres bên dưới để bắt đầu truy vấn được).
--
-- service_role: toàn quyền (route API dùng key này cho mọi đọc/ghi nghiệp vụ, bỏ qua RLS).
-- anon / authenticated: KHÔNG cấp gì (sửa 07/12/2026 sau báo cáo bảo mật). Trước đây cấp "all" cho authenticated +
-- "select" cho anon, cộng policy allow_authenticated_* → ai tự đăng ký tài khoản cũng đọc / ghi thẳng mọi bảng qua
-- REST và tự nâng mình lên quản trị. Trình duyệt chỉ dùng Supabase để ĐĂNG NHẬP; mọi dữ liệu qua /api/admin/**.
-- Bản clone dựng mới: chạy file này rồi sql/67_khoa_toan_bo_truy_cap_truc_tiep.sql.

grant usage on schema public to anon, authenticated, service_role;

grant all privileges on all tables    in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions        in schema public to service_role;

-- Áp dụng luôn cho bảng/sequence tạo SAU này (không phải chạy lại tay mỗi lần thêm bảng mới).
alter default privileges in schema public grant all privileges on tables    to service_role;
alter default privileges in schema public grant all privileges on sequences to service_role;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
