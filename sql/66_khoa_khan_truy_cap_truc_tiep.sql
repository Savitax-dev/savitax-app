-- 66 — KHOÁ KHẨN truy cập thẳng vào database bằng khoá công khai (anon key) — 07/12/2026
--
-- Lỗ hổng (đã dò thật trên production 07/12/2026):
--   * Không cần đăng nhập, chỉ với anon key (nằm sẵn trong mã JS của trang web) đọc được 7 bảng/view,
--     trong đó có client_credentials (tên đăng nhập + ghi chú tài khoản khách; mật khẩu đã mã hoá).
--   * Tài khoản TỰ ĐĂNG KÝ (không phải nhân viên) đọc được 35 bảng và GHI được: thêm/sửa/xoá công ty,
--     tự tạo hồ sơ staff cho mình, tự đổi vai trò, thêm vai trò, gán quyền → leo lên quản trị.
--   Nguyên nhân: policy kiểu "allow_authenticated_*" (cho mọi người đã đăng nhập) + GRANT rộng ở
--   sql/05_grants.sql. Mọi đọc/ghi nghiệp vụ thật đều đi qua API máy chủ (service role, KHÔNG bị ảnh
--   hưởng bởi file này).
--
-- File này là BƯỚC KHẨN, không làm gãy trang nào: trình duyệt hiện chỉ còn đọc thẳng 4 bảng
-- (staff, rooms, clients, client_secondary_staff) và ghi thẳng 1 bảng (clients — trang Quản lý khách
-- hàng cũ), nên giữ đúng chừng đó cho vai trò authenticated, bỏ HẾT phần còn lại. anon bỏ sạch.
-- Bước sau (sql/67, khi mã trình duyệt đã chuyển hết sang API): bỏ nốt 4 bảng này.
--
-- Chạy trong Supabase SQL Editor (một lần). Chạy lại nhiều lần cũng không sao.

begin;

-- 1) Chưa đăng nhập (anon): không được gì trên schema public.
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon;

-- 2) Đã đăng nhập (authenticated): bỏ hết, chỉ trả lại đúng phần trình duyệt còn dùng.
revoke all on all tables    in schema public from authenticated;
revoke all on all sequences in schema public from authenticated;
grant select on public.staff, public.rooms, public.clients, public.client_secondary_staff to authenticated;
grant insert, update on public.clients to authenticated;

-- 3) Bảng / view tạo SAU này không tự cấp quyền cho anon / authenticated nữa
--    (trước đây 05_grants.sql đặt mặc định "grant all" → bảng mới nào cũng hở).
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon;

commit;

-- Kiểm sau khi chạy: phải chỉ còn 5 dòng (4 select + insert/update clients) cho authenticated, 0 cho anon.
select grantee, table_name, string_agg(privilege_type, ', ' order by privilege_type) as quyen
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
group by grantee, table_name
order by grantee, table_name;
