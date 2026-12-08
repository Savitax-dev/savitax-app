-- ⚠ CHỈ CHẠY TRÊN DATABASE BẢN DEMO (demo.savitax.vn) — KHÔNG BAO GIỜ chạy trên production.
--
-- Anh chốt 08/12/2026: lần làm mới 2h sáng KHÔNG xoá dữ liệu phân hệ Pháp lý nữa (phòng pháp lý thử thật trên demo).
-- Không thể chỉ bỏ bảng legal_* khỏi danh sách truncate của demo_xoa_sach(): bảng Pháp lý có khoá ngoại tới staff / clients
-- nên `truncate staff … cascade` kéo xoá luôn mọi bảng Pháp lý. Cách làm:
--   demo_giu_phap_ly() — gọi TRƯỚC demo_xoa_sach(): chép mọi bảng legal_* (trừ danh mục tĩnh, vốn đã được giữ) sang schema
--                        demo_giu. Lần trước chép ra mà chưa trả về (làm mới hỏng giữa chừng) thì KHÔNG chép đè — bản đang giữ
--                        là bản thật duy nhất.
--   demo_tra_phap_ly() — gọi SAU khi nạp lại nhân viên / công ty (mã cố định qua mỗi lần làm mới — lib/demo/sinhDuLieu.js uid,
--                        tài khoản demo giữ nguyên id): chép trả về theo thứ tự bảng cha trước bảng con. Tham chiếu tới nhân viên
--                        / công ty không còn (khách tự tạo khi thử, đã bị xoá) → để trống (cột bắt buộc thì bỏ dòng). Đặt lại
--                        bộ đếm id. Cột mới / bảng mới thêm giữa hai lần (sql Pháp lý mới) vẫn chạy: chỉ chép cột có ở cả hai bên.
-- Chỉ service_role gọi được (lib/demo/datLai.js, lib/demo/phapLy.js).

create schema if not exists demo_giu;
revoke all on schema demo_giu from public;
create table if not exists demo_giu._trang_thai (id int primary key, cho_tra boolean not null default false, luc timestamptz, ghi_chu text);
insert into demo_giu._trang_thai (id) values (1) on conflict (id) do nothing;

create or replace function demo_giu_phap_ly() returns int
language plpgsql security definer set search_path = public as $$
declare t text; n int := 0; m int;
begin
  if not exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'demo_la_ban_demo') then
    raise exception 'Không phải database bản demo — từ chối';
  end if;
  if (select cho_tra from demo_giu._trang_thai where id = 1) then return -1; end if;
  for t in select table_name from information_schema.tables where table_schema = 'demo_giu' and table_name <> '_trang_thai' loop
    execute format('drop table demo_giu.%I', t);
  end loop;
  for t in select table_name from information_schema.tables
            where table_schema = 'public' and table_type = 'BASE TABLE' and table_name like 'legal\_%'
              and table_name not in ('legal_places', 'legal_tax_offices', 'legal_place_tax', 'legal_registries', 'legal_vsic') loop
    execute format('create table demo_giu.%I as table public.%I', t, t);
    get diagnostics m = row_count; n := n + m;
  end loop;
  update demo_giu._trang_thai set cho_tra = true, luc = now(), ghi_chu = 'Đã chép ' || n || ' dòng, chờ trả về' where id = 1;
  return n;
end $$;

create or replace function demo_tra_phap_ly() returns text
language plpgsql security definer set search_path = public as $$
declare
  fk record; t text; x text; cols text; loc text; ghiDe text; seq record;
  cho text[]; xong text[] := '{}'; m int; n int := 0; loi text := '';
begin
  if not exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'demo_la_ban_demo') then
    raise exception 'Không phải database bản demo — từ chối';
  end if;
  if not (select cho_tra from demo_giu._trang_thai where id = 1) then return 'không có gì chờ trả'; end if;

  -- Bảng đã chép VÀ vẫn còn ở public
  select array_agg(g.table_name::text) into cho from information_schema.tables g
   where g.table_schema = 'demo_giu' and g.table_name <> '_trang_thai'
     and exists (select 1 from information_schema.tables p where p.table_schema = 'public' and p.table_name = g.table_name);
  cho := coalesce(cho, '{}');

  -- 1. Tham chiếu ra NGOÀI Pháp lý (staff, clients…) không còn sau khi nạp lại → để trống / bỏ dòng (cột bắt buộc)
  for fk in
    select c.conrelid::regclass::text as bang, a.attname::text as cot, a.attnotnull as bat_buoc,
           c.confrelid::regclass::text as dich, af.attname::text as cot_dich
      from pg_constraint c
      join pg_attribute a  on a.attrelid  = c.conrelid  and a.attnum  = c.conkey[1]
      join pg_attribute af on af.attrelid = c.confrelid and af.attnum = c.confkey[1]
     where c.contype = 'f' and c.connamespace = 'public'::regnamespace and cardinality(c.conkey) = 1
       and c.conrelid::regclass::text like 'legal\_%' and c.confrelid::regclass::text not like 'legal\_%'
  loop
    if not (fk.bang = any(cho)) then continue; end if;
    if not exists (select 1 from information_schema.columns where table_schema = 'demo_giu' and table_name = fk.bang and column_name = fk.cot) then continue; end if;
    if fk.bat_buoc then
      execute format('delete from demo_giu.%I g where g.%I is not null and not exists (select 1 from public.%I d where d.%I = g.%I)', fk.bang, fk.cot, fk.dich, fk.cot_dich, fk.cot);
    else
      execute format('update demo_giu.%I g set %I = null where g.%I is not null and not exists (select 1 from public.%I d where d.%I = g.%I)', fk.bang, fk.cot, fk.cot, fk.dich, fk.cot_dich, fk.cot);
    end if;
  end loop;

  -- 2. Trả về: mỗi vòng chọn một bảng không còn bảng cha (Pháp lý) nào đang chờ; không có (vòng tròn khoá ngoại) thì lấy
  --    bảng đầu danh sách và chép không lọc — lỗi thì ghi lại, không dừng cả lần làm mới.
  while cardinality(cho) > 0 loop
    t := null;
    foreach x in array cho loop
      if not exists (select 1 from pg_constraint c
                      where c.contype = 'f' and c.conrelid::regclass::text = x and c.confrelid <> c.conrelid
                        and c.confrelid::regclass::text = any(cho)) then t := x; exit; end if;
    end loop;
    if t is null then t := cho[1]; end if;
    cho := array_remove(cho, t); xong := xong || t;

    select string_agg(format('%I', p.column_name), ', ' order by p.ordinal_position) into cols
      from information_schema.columns p
     where p.table_schema = 'public' and p.table_name = t and p.is_generated = 'NEVER'
       and exists (select 1 from information_schema.columns g where g.table_schema = 'demo_giu' and g.table_name = t and g.column_name = p.column_name);
    -- dòng con trỏ tới dòng cha (bảng khác) đã bị bỏ → bỏ theo, không làm hỏng cả bảng. Tự trỏ (case_goc_id) không lọc:
    -- Postgres kiểm khoá ngoại cuối câu lệnh nên cha + con trong cùng bảng vào cùng lúc vẫn hợp lệ.
    select string_agg(format('(g.%I is null or exists (select 1 from public.%I d where d.%I = g.%I))',
                             a.attname, c.confrelid::regclass::text, af.attname, a.attname), ' and ')
      into loc
      from pg_constraint c
      join pg_attribute a  on a.attrelid  = c.conrelid  and a.attnum  = c.conkey[1]
      join pg_attribute af on af.attrelid = c.confrelid and af.attnum = c.confkey[1]
     where c.contype = 'f' and c.conrelid::regclass::text = t and c.confrelid <> c.conrelid and cardinality(c.conkey) = 1
       and exists (select 1 from information_schema.columns g where g.table_schema = 'demo_giu' and g.table_name = t and g.column_name = a.attname);
    ghiDe := case when exists (select 1 from pg_attribute where attrelid = ('public.' || quote_ident(t))::regclass and attidentity = 'a')
                  then ' overriding system value' else '' end;
    begin
      execute format('insert into public.%I (%s)%s select %s from demo_giu.%I g%s on conflict do nothing',
                     t, cols, ghiDe, cols, t, coalesce(' where ' || loc, ''));
      get diagnostics m = row_count; n := n + m;
    exception when others then
      loi := loi || t || ': ' || sqlerrm || '; ';
    end;
    for seq in select p.column_name::text as cot from information_schema.columns p
                where p.table_schema = 'public' and p.table_name = t
                  and pg_get_serial_sequence('public.' || quote_ident(t), p.column_name) is not null loop
      execute format('select setval(pg_get_serial_sequence(%L, %L), coalesce((select max(%I) from public.%I), 0) + 1, false)',
                     'public.' || quote_ident(t), seq.cot, seq.cot, t);
    end loop;
  end loop;

  update demo_giu._trang_thai set cho_tra = false, luc = now(),
         ghi_chu = 'Đã trả ' || n || ' dòng / ' || cardinality(xong) || ' bảng' || case when loi <> '' then ' — LỖI: ' || loi else '' end where id = 1;
  return 'trả ' || n || ' dòng / ' || cardinality(xong) || ' bảng' || case when loi <> '' then ' — LỖI: ' || loi else '' end;
end $$;

revoke all on function demo_giu_phap_ly() from public, anon, authenticated;
revoke all on function demo_tra_phap_ly() from public, anon, authenticated;
grant execute on function demo_giu_phap_ly() to service_role;
grant execute on function demo_tra_phap_ly() to service_role;

