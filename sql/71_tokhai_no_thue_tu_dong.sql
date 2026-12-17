-- Phân hệ Tờ khai: NỢ THUẾ + TỰ ĐỒNG BỘ THEO LỊCH (anh duyệt 17/12/2026 "làm trọn bộ").
-- Quy tắc: docs/spec/no-thue.md · docs/spec/tu-dong-bo.md. Nguồn: gói Tờ khai Linh Phong gửi 09/12/2026 (sql 31, 33, 34, 83a của họ
-- gộp thành MỘT file này để anh chạy một lần).
--
-- 4 bảng + 1 quyền:
--   tax_debt_checks        mỗi lần tra nợ một công ty là MỘT dòng (giữ lịch sử nợ tăng / giảm). Màn "Nợ thuế" đọc dòng THÀNH CÔNG
--                          mới nhất. muc1 = bảng Mục I của cổng (tổng theo tiểu mục), muc2 = Mục II (từng khoản: kỳ, tiền, hạn nộp).
--   tax_debt_extensions    dấu "đã nộp đơn gia hạn" nhân viên tự đánh — theo ID khoản trên cổng, hoặc theo kỳ (+ nhóm thuế).
--   tax_debt_paid_marks    dấu "báo đã nộp" (cổng chưa hiện) — hiệu lực 10 ngày kể từ ngày nộp (lib/noThueLich.js).
--   tax_auto_sync_settings MỘT dòng (id = 1): giờ nhắc Tự đồng bộ của cả công ty.
--   quyền manage_tax_auto_sync: sửa giờ nhắc — cố ý KHÔNG gán vai trò nào (quản trị luôn có).
--
-- Gỡ dấu = đặt removed_at (giữ lịch sử ai đánh, ai gỡ) — không xoá dòng.
-- Tra nợ đi qua tiện ích Chrome trên máy nhân viên; MÁY CHỦ KHÔNG GỌI CỔNG THUẾ.
--
-- RLS bật, KHÔNG tạo policy, không cấp quyền cho anon / authenticated (luật 07/12/2026, sql/67): chỉ API (service role) đọc / ghi,
-- có kiểm phạm vi công ty. Chạy: dán vào SQL Editor của Supabase. Chạy lại nhiều lần vẫn an toàn.

create table if not exists tax_debt_checks (
  id                uuid primary key default gen_random_uuid(),
  client_id         uuid not null references clients(id) on delete cascade,
  checked_at        timestamptz not null default now(),
  checked_by        uuid references staff(id) on delete set null,
  ok                boolean not null default true,
  error_detail      text,
  mst               text,
  tong_con_phai_nop numeric not null default 0,   -- Σ cột "Còn phải nộp" Mục I
  tong_nop_thua     numeric not null default 0,   -- Σ cột "Nộp thừa/Tạm nộp" Mục I
  tong_qua_han      numeric not null default 0,   -- Σ khoản phần A Mục II đã qua hạn lúc tra (màn hình tính lại theo hôm nay)
  co_gia_han        boolean not null default false,
  muc1              jsonb not null default '[]',
  muc2              jsonb not null default '[]',
  ghi_chu           text                          -- vd "Không đối chiếu được MST" (hộ kinh doanh lưu CCCD 12 số)
);
create index if not exists tax_debt_checks_client_idx on tax_debt_checks (client_id, checked_at desc);

create table if not exists tax_debt_extensions (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references clients(id) on delete cascade,
  id_khoan    text,                                -- "ID khoản phải nộp" trên cổng (Mục II) — khoản đã hiện trên cổng
  ky_thue     text,                                -- 'Q4/2026' | '10/2026' — khoản chưa hiện trên cổng
  nhom_thue   text check (nhom_thue in ('GTGT','TNDN','TNCN')),   -- trống = mọi loại của kỳ đó
  han_moi     date not null,
  ghi_chu     text,
  created_by  uuid references staff(id) on delete set null,
  created_at  timestamptz not null default now(),
  removed_by  uuid references staff(id) on delete set null,
  removed_at  timestamptz,
  check (id_khoan is not null or ky_thue is not null)
);
create index if not exists tax_debt_extensions_client_idx on tax_debt_extensions (client_id) where removed_at is null;

create table if not exists tax_debt_paid_marks (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references clients(id) on delete cascade,
  id_khoan    text not null,
  ngay_nop    date not null,
  ghi_chu     text,
  created_by  uuid references staff(id) on delete set null,
  created_at  timestamptz not null default now(),
  removed_by  uuid references staff(id) on delete set null,
  removed_at  timestamptz
);
-- Mỗi (công ty, khoản) chỉ MỘT dấu chưa gỡ — hai người bấm cùng lúc thì người sau bị từ chối, không sinh hai dấu.
create unique index if not exists tax_debt_paid_marks_khoan on tax_debt_paid_marks (client_id, id_khoan) where removed_at is null;

-- Giờ tính theo giờ Việt Nam.
--   times        : khung giờ nhắc MỌI ngày làm việc
--   extra_times  : khung giờ THÊM vào những ngày quanh hạn nộp (extra_days)
--   extra_days   : các ngày trong tháng được nhắc thêm — 18–22 (hạn ngày 20) và 28 → 02 (hạn cuối tháng / đầu tháng sau)
--   stale_days   : công ty quá chừng này ngày chưa đồng bộ thành công thì vẫn vào danh sách cần quét
create table if not exists tax_auto_sync_settings (
  id           integer primary key default 1 check (id = 1),
  enabled      boolean not null default true,
  times        text[]  not null default '{08:30}',
  extra_times  text[]  not null default '{14:00}',
  extra_days   integer[] not null default '{1,2,18,19,20,21,22,28,29,30,31}',
  skip_weekend boolean not null default true,
  stale_days   integer not null default 7 check (stale_days between 1 and 60),
  updated_by   uuid references staff(id) on delete set null,
  updated_at   timestamptz default now()
);
insert into tax_auto_sync_settings (id) values (1) on conflict (id) do nothing;

alter table tax_debt_checks        enable row level security;
alter table tax_debt_extensions    enable row level security;
alter table tax_debt_paid_marks    enable row level security;
alter table tax_auto_sync_settings enable row level security;
revoke all on table tax_debt_checks, tax_debt_extensions, tax_debt_paid_marks, tax_auto_sync_settings from anon, authenticated;

insert into permissions (key, label, group_name) values
  ('manage_tax_auto_sync', 'Cài lịch tự đồng bộ tờ khai (khung giờ, ngày nhắc thêm)', 'Phân hệ Tờ khai')
on conflict (key) do nothing;
