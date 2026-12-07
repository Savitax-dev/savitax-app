-- 67 — KHOÁ TOÀN BỘ truy cập thẳng database từ trình duyệt (anon key / phiên đăng nhập) — 07/12/2026
--
-- Chạy SAU KHI bản mã "trình duyệt không còn đọc/ghi thẳng bảng" (07/12/2026) đã lên production. Từ bản đó mọi
-- đọc/ghi nghiệp vụ đi qua /api/admin/** (service role — KHÔNG bị ảnh hưởng bởi file này), trình duyệt chỉ còn
-- dùng Supabase để ĐĂNG NHẬP (schema auth, không thuộc file này).
--
-- Sau file này, qua REST API (https://<ref>.supabase.co/rest/v1/...):
--   * chưa đăng nhập (anon)            → không đọc / ghi được bảng, view, hàm nào trong schema public;
--   * đã đăng nhập (authenticated, kể cả aal2) → cũng vậy. Quyền thật chỉ còn ở máy chủ (lib/serverAuth.js: phiên
--     hợp lệ + đã qua 2 lớp + còn hồ sơ staff đang làm + vai trò lấy từ bảng staff).
-- Đáp ứng mục 2, 2b, 4, 6 báo cáo bảo mật 07/12/2026: không còn đường REST nào để đọc / thêm / sửa / xoá hay tự
-- nâng quyền, nên 2 lớp cũng không bị vượt qua ở tầng dữ liệu.
--
-- Đã gồm luôn phần của sql/66 (chạy 66 trước hay không đều được). Chạy lại nhiều lần không sao.

begin;

-- 1) Bỏ mọi quyền của anon / authenticated trên schema public (bảng, view, sequence, hàm).
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;

-- 2) Bảng / view / hàm tạo SAU NÀY cũng không tự mở (05_grants.sql cũ đặt mặc định "grant all").
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- 3) Lớp thứ hai: bật RLS cho MỌI bảng public và xoá các policy "mở" (allow_authenticated_* …).
--    Không tạo policy mới = từ chối hết với anon / authenticated; service role bỏ qua RLS nên app không đổi.
do $$
declare t record; p record;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'p') loop
    execute format('alter table public.%I enable row level security', t.relname);
  end loop;
  for p in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy if exists %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

commit;

-- Kiểm sau khi chạy — cả 3 câu phải ra 0 dòng:
select grantee, table_name, privilege_type from information_schema.role_table_grants
 where table_schema = 'public' and grantee in ('anon', 'authenticated');
select schemaname, tablename, policyname from pg_policies where schemaname = 'public';
select c.relname as bang_chua_bat_rls from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity;
